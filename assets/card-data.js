const cardText = value => typeof value === 'string' ? value.trim() : '';
const answerKey = value => cardText(value).replace(/\s+/g, ' ').toLocaleLowerCase('ru');
const timeValue = value => Number.isFinite(value) && value >= 0 && value <= 8.64e15;

function normalizeCards(records) {
  const ids = new Set();
  const cards = [];
  let invalid = 0;
  for (const record of records) {
    const name = cardText(record?.name);
    const reason = cardText(record?.reason);
    const action = cardText(record?.action);
    if (!name || !reason || !action) {
      invalid++;
      continue;
    }
    let id = record.id;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id) || ids.has(id)) id = uid();
    ids.add(id);
    const reviews = Array.isArray(record.reviews) ? record.reviews : [];
    const quizHistory = Array.isArray(record.quizHistory) ? record.quizHistory : [];
    cards.push({
      id, name, reason, action,
      section: cardText(record.section) || cardText(record.tags) || 'Без секции',
      tags: cardText(record.tags),
      enabled: record.enabled !== false,
      created: timeValue(record.created) ? record.created : Date.now(),
      streak: Number.isSafeInteger(record.streak) ? Math.max(0, record.streak) : 0,
      step: Number.isInteger(record.step) ? Math.max(0, Math.min(5, record.step)) : 0,
      nextReview: timeValue(record.nextReview) ? record.nextReview : 0,
      reviews: reviews.filter(entry => timeValue(entry?.at) && ['forgot','hard','good'].includes(entry.rating)),
      quizHistory: quizHistory.filter(entry => timeValue(entry?.at)
        && ['reason','action'].includes(entry.mode) && typeof entry.correct === 'boolean').slice(-500)
    });
  }
  return {cards, invalid};
}

function shuffleCards(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const fieldLabels = {
  name: ['название','блокировка','name'],
  reason: ['причина','reason'],
  action: ['действия','действие','шаги','action'],
  section: ['секция','раздел','section'],
  tags: ['метки','теги','tags']
};
const fieldFor = label => Object.keys(fieldLabels).find(field => fieldLabels[field].includes(answerKey(label)));

function parseCardText(text) {
  const records = [];
  let entry = {};
  let field;
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([^:：]+)[:：]\s*(.*)$/);
    const next = match && fieldFor(match[1]);
    if (!next) {
      if (field) entry[field] += '\n' + line;
      continue;
    }
    if (next === 'name' && Object.keys(entry).length) {
      records.push(entry);
      entry = {};
    }
    field = next;
    entry[field] = match[2];
  }
  if (Object.keys(entry).length) records.push(entry);
  return records;
}

function readCsvRows(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {field += '"'; i++;}
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"' && field === '') quoted = true;
    else if (char === delimiter) {row.push(field);field = '';}
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      if (row.some(cardText)) rows.push(row);
      row = [];
      field = '';
    } else field += char;
  }
  if (quoted) throw new Error('В таблице есть незакрытая кавычка.');
  row.push(field);
  if (row.some(cardText)) rows.push(row);
  return rows;
}

function parseCardCsv(text) {
  const header = text.split(/\r?\n/, 1)[0].replace(/"([^"]|"")*"/g, '');
  const delimiter = header.includes(';') ? ';' : header.includes('\t') ? '\t' : ',';
  const [headerRow = [], ...rows] = readCsvRows(text, delimiter);
  const fields = headerRow.map(fieldFor);
  if (!['name','reason','action'].every(field => fields.includes(field))) {
    throw new Error('В CSV нужны столбцы «Название», «Причина» и «Действия».');
  }
  return rows.map(row => Object.fromEntries(fields.flatMap((field, index) => field ? [[field, row[index]]] : [])));
}

function parseCardJson(text) {
  const payload = JSON.parse(text);
  if (Array.isArray(payload)) return {cards: payload, excludedSections: []};
  if (Array.isArray(payload?.cards) && [undefined, 1, 2].includes(payload.version)) {
    return {cards: payload.cards, excludedSections: Array.isArray(payload.excludedSections)
      ? payload.excludedSections.filter(value => typeof value === 'string') : []};
  }
  throw new Error('Файл не похож на резервную копию карточек.');
}

function cardIdentity(card) {
  return JSON.stringify([card.section, card.name, card.reason, card.action].map(answerKey));
}

function replaceCards(next) {
  const previous = cards;
  cards = next;
  if (!save()) {
    cards = previous;
    updateStats();
    throw new Error('Браузер не смог сохранить изменения.');
  }
  current = null;
  revealed = false;
  quizCard = null;
  renderSectionFilters();
}

function exportJSON() {
  download('резервная-копия-блокировок.json',
    JSON.stringify({version: 2, savedAt: new Date().toISOString(), cards}, null, 2),
    'application/json');
  document.getElementById('backupMsg').textContent = 'Резервная копия подготовлена.';
}

function downloadTemplate() {
  download('шаблон-блокировок.txt',
    'Название: Блокировка № 101\nСекция: Пример\nПричина: Опишите условие срабатывания.\nДействия:\n1. Первый шаг.\n2. Второй шаг.\n',
    'text/plain;charset=utf-8');
}

function clearAll() {
  if (!confirm('Удалить все карточки и историю? При необходимости сначала скачайте резервную копию.')) return;
  const status = document.getElementById('backupMsg');
  try {
    replaceCards([]);
    status.textContent = 'База очищена.';
  } catch (error) {
    status.textContent = error.message;
  }
}

function registerCardFiles() {
  const fileHandler = (inputId, statusId, restore) => {
    const input = document.getElementById(inputId);
    const status = document.getElementById(statusId);
    input.addEventListener('change', async () => {
      const file = input.files[0];
      if (!file) return;
      input.disabled = true;
      status.textContent = 'Читаем файл…';
      try {
        const text = (await file.text()).replace(/^\uFEFF/, '');
        const extension = file.name.split('.').pop().toLowerCase();
        const payload = restore || extension === 'json' ? parseCardJson(text) : {
          cards: extension === 'csv' ? parseCardCsv(text) : parseCardText(text),
          excludedSections: []
        };
        if (!restore && !['csv','txt','json'].includes(extension)) throw new Error('Выберите TXT, CSV или JSON.');
        const {cards: incoming, invalid} = normalizeCards(payload.cards);
        for (const card of incoming) {
          if (payload.excludedSections.includes(card.section)) card.enabled = false;
        }
        if (!incoming.length) throw new Error(`Нет корректных карточек. Пропущено: ${invalid}.`);
        const seen = new Set(cards.map(cardIdentity));
        const additions = restore ? incoming : incoming.filter(card => {
          const identity = cardIdentity(card);
          if (seen.has(identity)) return false;
          seen.add(identity);
          card.id = uid();
          return true;
        });
        const duplicates = incoming.length - additions.length;
        const summary = restore
          ? `Заменить текущую базу (${cards.length}) карточками из файла (${additions.length})? Некорректных записей: ${invalid}.`
          : `Добавить карточек: ${additions.length}? Дубликатов: ${duplicates}. Некорректных записей: ${invalid}.`;
        if (!additions.length || !confirm(summary)) {
          status.textContent = summary + ' База осталась прежней.';
          return;
        }
        replaceCards(restore ? additions : [...cards, ...additions]);
        status.textContent = (restore ? 'Восстановлено: ' : 'Добавлено: ') + additions.length
          + `. Пропущено: ${duplicates + invalid}.`;
      } catch (error) {
        status.textContent = 'Не удалось прочитать или сохранить файл. ' + error.message;
      } finally {
        input.value = '';
        input.disabled = false;
      }
    });
  };
  fileHandler('fileInput', 'importMsg', false);
  fileHandler('restoreInput', 'backupMsg', true);
}
