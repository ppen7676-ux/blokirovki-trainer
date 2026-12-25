(() => {
  const activeKey = 'trainer.supabase.account';
  const kinds = new Map([['practice.pp.1', 'tests'], ['blockTrainer_v1', 'cards'], ['blockTrainer_v1_excludedSections', 'sections']]);
  const labels = {tests: 'Тесты и вопросы', cards: 'Карточки', sections: 'Настройки карточек'};
  const emptyData = {tests: {sections: [], changedQuestions: {}, history: {}, attempts: {}}, cards: [], sections: []};
  const scope = (account, kind) => 'trainer.account.' + account + '.' + kind;
  const parse = key => JSON.parse(localStorage.getItem(key) ?? 'null');
  const put = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const get = key => {
    try { return parse(key); } catch { return null; }
  };
  const config = {url: 'https://kjesanzypazduqohdsfz.supabase.co', key: 'sb_publishable_KTyWSx75cDy-EIwHPYgIYg_EX5yq-mF'};
  const enabled = ['http:', 'https:'].includes(location.protocol);
  const account = enabled && config ? get(activeKey) : null;
  const loaded = new Map();
  let firstSync = true, interacted = false;
  document.addEventListener('pointerdown', () => { interacted = true; }, {once: true});
  document.addEventListener('keydown', () => { interacted = true; }, {once: true});
  let client, session, connecting, working, timer;
  let status = account ? 'Проверяем подключение…' : 'Данные хранятся в этом браузере.';
  let conflicts = new Map();
  let dialog;

  window.trainerCloud = {
    read(key, fallback) {
      if (!kinds.has(key)) return undefined;
      const kind = kinds.get(key);
      if (!account) return parse('trainer.guest.' + kind) ?? fallback;
      const record = parse(scope(account, kind));
      loaded.set(kind, record ? structuredClone(record) : null);
      return record?.value ?? fallback;
    },
    write(key, value) {
      if (!kinds.has(key)) return false;
      if (!account) { put('trainer.guest.' + kinds.get(key), value); return true; }
      const id = scope(account, kinds.get(key));
      const previous = parse(id);
      const kind = kinds.get(key);
      if (get('trainer.account.refresh.' + account)
        || !equal(previous?.value ?? null, loaded.get(kind)?.value ?? null)) {
        put('trainer.account.refresh.' + account, true);
        report('Открой «Аккаунт → Применить данные», чтобы продолжить с актуальной копией.');
        throw new Error('Refresh required');
      }
      put(id, {revision: previous?.revision ?? 0, value, dirty: true});
      loaded.set(kind, parse(id));
      queue();
      return true;
    }
  };

  function report(message) {
    status = message;
    render();
  }

  async function getClient() {
    if (client) return client;
    if (connecting) return connecting;
    connecting = (async () => {
      if (!window.supabase) {
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
          script.onload = resolve;
          script.onerror = () => { script.remove(); reject(new Error('Не удалось загрузить библиотеку Supabase.')); };
          document.head.append(script);
        });
      }
      client = window.supabase.createClient(config.url, config.key);
      return client;
    })();
    try { return await connecting; } finally { connecting = null; }
  }

  function queue() {
    if (!session || session.user.id !== account) return;
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 500);
  }

  const canonical = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
  const equal = (a, b) => canonical(a) === canonical(b);

  const fields = {cards: 'cards', sections: 'excludedSections', tests: 'tests'};

  async function fetchRecord() {
    const {data, error} = await client.from('trainer_data')
      .select('payload,updated_at').eq('user_id', account).maybeSingle();
    if (error) throw error;
    return data;
  }

  function recordParts(row) {
    const rows = new Map();
    for (const [kind, field] of Object.entries(fields)) {
      if (row?.payload?.[field] != null) rows.set(kind, {
        revision: row.payload.trainerRevisions?.[kind] ?? row.updated_at ?? 'legacy',
        payload: row.payload[field]
      });
    }
    return rows;
  }

  async function fetchRows() {
    return recordParts(await fetchRecord());
  }

  async function saveKind(kind, expected, value) {
    const before = await fetchRecord();
    const parts = recordParts(before);
    if ((parts.get(kind)?.revision ?? 0) !== expected) return null;
    const stamp = new Date(Math.max(Date.now(), (Date.parse(before?.updated_at) || 0) + 1)).toISOString();
    const revisions = Object.fromEntries([...parts].map(([key, part]) => [key, part.revision]));
    const payload = {version: 1, ...before?.payload, [fields[kind]]: value,
      trainerRevisions: {...revisions, [kind]: stamp}};
    const table = client.from('trainer_data');
    let query;
    if (before) {
      query = table.update({payload, updated_at: stamp}).eq('user_id', account);
      query = before.updated_at == null ? query.is('updated_at', null) : query.eq('updated_at', before.updated_at);
    } else {
      query = table.insert({user_id: account, payload, updated_at: stamp});
    }
    const {data, error} = await query.select('updated_at').maybeSingle();
    if (error?.code === '23505') return null;
    if (error) throw error;
    return data ? stamp : null;
  }

  async function sync() {
    if (!session || session.user.id !== account) return;
    if (working) return working;
    working = syncData();
    try { await working; } finally { working = null; }
  }

  async function syncData() {
    let updated = false;
    let anotherPass = false;
    try {
      const rows = await fetchRows();
      for (const kind of kinds.values()) {
        const key = scope(account, kind);
        const local = parse(key);
        const remote = rows.get(kind);
        const revision = remote?.revision ?? 0;
        if (!local?.dirty) {
          if (remote && local?.revision !== revision) {
            put(key, {value: remote.payload, revision, dirty: false});
            updated = true;
          }
          conflicts.delete(kind);
          continue;
        }
        if (remote && equal(remote.payload, local.value)) {
          put(key, {...local, revision, dirty: false});
          conflicts.delete(kind);
          continue;
        }
        if (revision !== local.revision) {
          conflicts.set(kind, {remote, revision});
          continue;
        }
        conflicts.delete(kind);
        const data = await saveKind(kind, revision, local.value);
        if (data === null) {
          anotherPass = true;
          continue;
        }
        const latest = parse(key);
        const dirty = !equal(latest.value, local.value);
        if (latest.revision === local.revision) put(key, {...latest, revision: data, dirty});
        if (dirty) anotherPass = true;
      }
      if (updated) put('trainer.account.refresh.' + account, true);
      if (firstSync && updated && !interacted && !conflicts.size && !anotherPass) {
        location.reload();
        return;
      }
      firstSync = false;
      report(conflicts.size ? 'На двух устройствах есть разные изменения. Выбери копию в разделе «Аккаунт».'
        : get('trainer.account.refresh.' + account) ? 'Получены данные из облака. Нажми «Применить данные», чтобы открыть их.'
        : 'Данные синхронизированы.');
      if (anotherPass) queue();
    } catch (error) {
      report('Синхронизация недоступна. Изменения сохранены в браузере. ' + error.message);
    }
  }

  async function resolve(kind, useRemote) {
    const conflict = conflicts.get(kind);
    if (!conflict) return;
    const key = scope(account, kind);
    const local = parse(key);
    if (useRemote) {
      put(key + '.backup', local);
      if (conflict.remote) put(key, {value: conflict.remote.payload, revision: conflict.revision, dirty: false});
      else localStorage.removeItem(key);
      put('trainer.account.refresh.' + account, true);
    } else put(key, {...local, revision: conflict.revision, dirty: true});
    conflicts.delete(kind);
    await sync();
  }

  async function auth(action, values) {
    const sdk = await getClient();
    const credentials = {email: values.get('email').trim(), password: values.get('password')};
    const result = action === 'register'
      ? await sdk.auth.signUp({...credentials, options: {emailRedirectTo: new URL('index.html', location.href).href}})
      : await sdk.auth.signInWithPassword(credentials);
    if (result.error) throw result.error;
    if (!result.data.session) {
      report('Проверь почту. После подтверждения адреса войди с тем же email и паролем.');
      return;
    }
    put(activeKey, result.data.session.user.id);
    location.reload();
  }

  async function restoreSession() {
    if (!config || !enabled) return;
    try {
      const sdk = await getClient();
      const {data, error} = await sdk.auth.getSession();
      if (error) throw error;
      session = data.session;
      if (session && session.user.id !== account) {
        put(activeKey, session.user.id);
        location.reload();
      } else if (session) await sync();
      else if (account) { localStorage.removeItem(activeKey); location.reload(); }
    } catch (error) {
      report('Нет подключения к аккаунту. ' + error.message);
    }
  }

  function render() {
    const refresh = Boolean(account && get('trainer.account.refresh.' + account));
    const badge = document.getElementById('trainer-account-button');
    if (badge) badge.textContent = refresh ? 'Аккаунт · новые данные' : conflicts.size ? 'Аккаунт · конфликт' : account ? 'Мой аккаунт' : 'Аккаунт';
    document.querySelectorAll('#view, .app .view, #editModal').forEach(element => { element.inert = refresh; });
    if (!dialog) return;
    const backupMode = dialog.dataset.mode === 'backup';
    dialog.querySelector('#trainer-account-title').textContent = backupMode ? 'Синхронизация' : 'Аккаунт Supabase';
    dialog.querySelector('[data-portable]').hidden = !backupMode;
    dialog.querySelector('[role=status]').textContent = status;
    dialog.querySelector('[data-auth]').hidden = backupMode || !enabled || !config || Boolean(session);
    dialog.querySelector('[data-tools]').hidden = backupMode || !account || !session;
    dialog.querySelector('[data-refresh]').hidden = !refresh;
    dialog.querySelector('[data-email]').textContent = session?.user.email ?? '';
    const list = dialog.querySelector('[data-conflicts]');
    list.replaceChildren();
    for (const [kind] of conflicts) {
      const row = document.createElement('div');
      row.className = 'account-conflict';
      row.textContent = labels[kind];
      for (const [label, remote] of [['Оставить данные устройства', false], ['Загрузить из облака', true]]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn secondary';
        button.textContent = label;
        button.onclick = () => execute(() => resolve(kind, remote));
        row.append(button);
      }
      list.append(row);
    }
  }

  async function execute(action) {
    if (dialog.dataset.busy) return;
    dialog.dataset.busy = 'true';
    try { await action(); } catch (error) { report(error.message); }
    finally { delete dialog.dataset.busy; render(); }
  }

  function init() {
    dialog = document.createElement('dialog');
    dialog.className = 'trainer-account';
    dialog.setAttribute('aria-labelledby', 'trainer-account-title');
    dialog.innerHTML = `
      <div class="row"><h2 id="trainer-account-title">Аккаунт Supabase</h2><button class="btn secondary" type="button" data-close>Закрыть</button></div>
      <p role="status"></p><p data-email></p>
<form data-auth class="test-editor-form">
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Пароль<input name="password" type="password" autocomplete="current-password" required></label>
        <div class="tools"><button class="btn" type="submit" value="login">Войти</button>
        <button class="btn secondary" type="submit" value="register">Создать аккаунт</button></div>
      </form>
      <div data-conflicts></div>
      <div class="tools" data-tools>
        <button class="btn" type="button" data-sync>Синхронизировать</button>
        <button class="btn secondary" type="button" data-import>Перенести данные этого браузера</button>
        <button class="btn secondary" type="button" data-signout>Выйти</button>
      </div>
      <button class="btn" type="button" data-refresh>Применить данные</button>
      <div class="tools" data-portable>
        <button class="btn secondary" type="button" data-export>Скачать все данные</button>
        <button class="btn secondary" type="button" data-upload>Перенести данные из файла</button>
        <button class="btn secondary" type="button" data-clear>Очистить все данные</button>
        <input type="file" accept=".json,application/json" data-file hidden>
      </div>
`;
    document.body.append(dialog);
    const node = selector => dialog.querySelector(selector);
    function openBackup() {
      dialog.dataset.mode = 'backup';
      render();
      if (!dialog.open) dialog.showModal();
    }
    const backupButton = document.getElementById('trainer-sync-button');
    if (backupButton) backupButton.onclick = openBackup;
    document.getElementById('trainer-account-button').onclick = () => {
      dialog.dataset.mode = 'account';
      if (!enabled) report('Для входа открой сайт по HTTP или HTTPS. Страницы, открытые как файлы, работают локально.');
      render();
      dialog.showModal();
    };
    node('[data-close]').onclick = () => dialog.close();
    node('[data-auth]').onsubmit = event => {
      event.preventDefault();
      const form = new FormData(event.target);
      event.target.elements.password.value = '';
      execute(() => auth(event.submitter?.value, form));
    };
    node('[data-sync]').onclick = () => execute(sync);
    node('[data-refresh]').onclick = () => location.reload();
    node('[data-signout]').onclick = () => execute(async () => {
      await sync();
      const {error} = await client.auth.signOut({scope: 'local'});
      if (error) throw error;
      localStorage.removeItem(activeKey);
      location.reload();
    });
    async function importData(source, restore = false, clearing = false) {
      if (account) await sync();
      const rows = account ? await fetchRows() : new Map();
      const entries = [];
      for (const [oldKey, kind] of kinds) {
        const value = source(kind, oldKey);
        if (value == null) continue;
        const valid = kind === 'tests' ? Array.isArray(value.sections) && value.changedQuestions && typeof value.changedQuestions === 'object' : Array.isArray(value);
        if (!valid) throw new Error('В файле неверный формат данных: ' + labels[kind]);
        const key = account ? scope(account, kind) : 'trainer.guest.' + kind;
        const previous = get(key);
        if (!restore && (rows.has(kind) || previous)) continue;
        entries.push({kind, key, previous, value});
      }
      if (!entries.length) return report('В файле нет данных для загрузки.');
      const replaced = entries.filter(({kind, previous}) => previous || rows.has(kind));
      if (restore && !clearing && replaced.length && !confirm('Заменить текущие данные копией из файла? Будут заменены: ' + replaced.map(({kind}) => labels[kind]).join(', ') + '.')) return;
      const written = [];
      try {
        for (const {kind, key, previous, value} of entries) {
          if (account) put(key, {value, revision: rows.get(kind)?.revision ?? 0, dirty: true});
          else put(key, value);
          written.push({key, previous});
        }
      } catch (error) {
        for (const {key, previous} of written.reverse()) {
          if (previous === null) localStorage.removeItem(key);
          else put(key, previous);
        }
        throw error;
      }
      if (!account) return location.reload();
      put('trainer.account.refresh.' + account, true);
      await sync();
      if (!conflicts.size && entries.every(({key}) => !get(key)?.dirty)) location.reload();
    }
    node('[data-import]').onclick = () => execute(() => importData((kind, key) => get('trainer.guest.' + kind) ?? get(key)));
    node('[data-clear]').onclick = () => execute(async () => {
      if (account && !session) throw new Error('Войди через «Аккаунт», чтобы очистить данные аккаунта.');
      const where = account ? 'в аккаунте и на синхронизированных устройствах' : 'в этом браузере';
      if (!confirm('Удалить все тесты, карточки и прогресс ' + where + '?')) return;
      await importData(kind => emptyData[kind], true, true);
    });
    node('[data-export]').onclick = () => execute(async () => {
      interacted = true;
      if (account && !session) throw new Error('Войди через «Аккаунт», чтобы скачать полную копию.');
      const rows = account ? await fetchRows() : new Map();
      const data = Object.fromEntries([...kinds].map(([key, kind]) =>
        [kind, account
          ? (get(scope(account, kind))?.dirty ? get(scope(account, kind)).value : rows.get(kind)?.payload ?? emptyData[kind])
          : get('trainer.guest.' + kind) ?? get(key) ?? emptyData[kind]]));
      const url = URL.createObjectURL(new Blob([JSON.stringify({format: 'trainer-backup', version: 1, data}, null, 2)], {type: 'application/json'}));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'тренажёр-данные.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    const input = node('[data-file]');
    node('[data-upload]').onclick = () => input.click();
    input.onchange = () => execute(async () => {
      const file = input.files[0];
      input.value = '';
      if (!file) return;
      const payload = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
      if (account && !session) throw new Error('Сначала войди в аккаунт.');
      if (payload?.format === 'trainer-backup' && payload.version === 1) {
        await importData(kind => payload.data?.[kind], true);
      } else if (Array.isArray(payload) || Array.isArray(payload?.cards)) {
        await importData(kind => kind === 'cards' ? (payload.cards ?? payload) : kind === 'sections' ? (payload.excludedSections ?? []) : null, true);
      } else throw new Error('Выбери общую копию или резервную копию блокировок в JSON.');
    });
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-trainer-backup]');
      if (!button) return;
      openBackup();
      node(button.dataset.trainerBackup === 'export' ? '[data-export]' : '[data-upload]').click();
    });
    render();
    restoreSession();
  }

  if (account && get('trainer.account.refresh.' + account)) localStorage.removeItem('trainer.account.refresh.' + account);
  window.addEventListener('online', restoreSession);
  window.addEventListener('focus', () => session ? sync() : restoreSession());
  window.addEventListener('storage', event => {
    if (event.key === activeKey && config && enabled) location.reload();
    else if (account && event.key === 'trainer.account.refresh.' + account) render();
  });
  if (config && enabled) setInterval(() => { if (!document.hidden && session) sync(); }, 30_000);
  document.addEventListener('DOMContentLoaded', init);
  if (enabled && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})();
