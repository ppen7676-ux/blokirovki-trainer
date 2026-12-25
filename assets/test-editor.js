const editorBack = '<button class="back" onclick="testEditor()">← Редактор тестов</button>';
let editorSection = null;
let editorQuestion = null;

function testEditor() {
  draw(toTests + `<h1 class="title">Редактор тестов</h1>
    <div class="tools">
      <button class="btn secondary" type="button" data-trainer-backup="import">Импорт из JSON</button>
      <button class="btn secondary" type="button" data-trainer-backup="export">Скачать общую копию</button>
    </div>
    <form class="panel test-editor-form" id="new-test-section">
      <label for="new-section-name">Название новой секции</label>
      <div class="editor-actions"><input id="new-section-name" name="title" maxlength="100" required placeholder="Например, Секция 5200">
      <button class="btn" type="submit">Добавить секцию</button></div>
      <p class="editor-status" role="status"></p>
    </form>
    ${sectionTitles.size ? '<div class="tools"><button class="btn secondary" onclick="deleteMode()">Режим удаления</button></div>' : ''}
    <h2 class="editor-list-title">Секции</h2>
    <div class="grid">${[...sectionTitles].map(([id, title]) =>
      `<button class="topic" data-edit-section="${esc(id)}"><strong>${esc(title)}</strong>
        <span>Вопросов: ${questionBank.get(id).length}</span></button>`).join('')}</div>`);
}

function sectionEditor(id, message = '') {
  editorSection = id;
  const entries = questionBank.get(id);
  draw(editorBack + `<h1 class="title">${esc(sectionTitles.get(id))}</h1>
    ${message ? `<p class="editor-status" role="status">${esc(message)}</p>` : ''}
    <form class="panel test-editor-form" id="rename-test-section">
      <label for="section-name">Название секции</label>
      <div class="editor-actions"><input id="section-name" name="title" maxlength="100" required value="${esc(sectionTitles.get(id))}">
      <button class="btn secondary" type="submit">Сохранить название</button></div>
      <p class="editor-status" role="status"></p>
    </form>
    <div class="tools"><button class="btn" onclick="questionEditor()">Добавить вопрос</button>
      <button class="btn secondary" onclick="deleteMode(editorSection)">Режим удаления</button>
      ${entries.length ? `<button class="btn secondary" data-attempt="${esc(sectionAttempt(id))}">${attempts[sectionAttempt(id)] ? 'Продолжить тест' : 'Пройти тест'}</button>` : ''}</div>
    ${entries.length ? `<div class="test-editor-form"><label for="question-search">Поиск по вопросам и ответам</label>
      <input id="question-search" type="search"></div>
      <p id="question-search-count" class="editor-list-title" role="status">Вопросов: ${entries.length}</p>
      <div class="editor-questions">${entries.map(([question, options, correct], index) =>
        `<button class="topic" data-edit-question="${index}" data-search="${esc([question, ...options].join(' '))}">
          <strong>${esc(question)}</strong><span>Правильный ответ: ${esc(options[correct])}</span></button>`).join('')}</div>`
      : '<p>Здесь появятся вопросы после добавления.</p>'}`);
}

function questionEditor(index = null) {
  editorQuestion = index;
  const [question, options, correct] = questionBank.get(editorSection)[index] || ['', ['', '', '', ''], 0];
  const inProgress = index !== null && Object.values(attempts).some(attempt =>
    attempt.list.some(([id, position]) => id === editorSection && position === index));
  draw(`<button class="back" onclick="sectionEditor(editorSection)">← К вопросам секции</button>
    <h1 class="title">${index === null ? 'Новый вопрос' : 'Редактировать вопрос'}</h1>
    <p>${esc(sectionTitles.get(editorSection))}</p>
    ${inProgress ? '<p>Изменения вступят в силу в следующей попытке. Начатый тест продолжится с прежней версией вопроса.</p>' : ''}
    <form class="panel test-editor-form" id="save-test-question">
      <label for="question-text">Вопрос</label>
      <textarea id="question-text" name="question" rows="3" required>${esc(question)}</textarea>
      <fieldset><legend>Варианты ответа</legend><p>Заполни хотя бы два варианта и отметь правильный.</p>
        ${options.map((option, i) => `<div class="editor-option">
          <input type="radio" name="correct" value="${i}" aria-label="Вариант ${i + 1} правильный" ${i === correct ? 'checked' : ''}>
          <label for="option-${i}">${'АБВГ'[i]}</label>
          <textarea id="option-${i}" name="option-${i}" rows="2" aria-label="Вариант ${i + 1}">${esc(option)}</textarea>
        </div>`).join('')}
      </fieldset>
      <div class="tools">
        <button class="btn" type="submit">Сохранить вопрос</button>
        <button class="btn secondary" type="button" onclick="sectionEditor(editorSection)">Отмена</button>
        ${index !== null ? '<button class="btn secondary" type="button" onclick="deleteMode(editorSection, editorQuestion)">Удалить вопрос…</button>' : ''}
      </div>
      <p class="editor-status" role="status"></p>
    </form>`);
  document.getElementById('question-text').focus();
}

function deleteMode(section = null, selected = null) {
  const entries = section === null ? [] : questionBank.get(section);
  draw(`${section === null ? editorBack : '<button class="back" onclick="sectionEditor(editorSection)">← К вопросам</button>'}
    <h1 class="title">Режим удаления</h1>
    <form class="panel test-editor-form" id="delete-tests">
      <h2>${section === null ? 'Все тесты по установке' : esc(sectionTitles.get(section))}</h2>
      ${section === null ? '<p>Можно очистить все секции или выбрать одну.</p>' : ''}
      ${entries.map(([question], index) => `<label class="delete-choice">
        <input type="checkbox" name="position" value="${index}" ${index === selected ? 'checked' : ''}>
        <span>${index + 1}. ${esc(question)}</span></label>`).join('')}
      <div class="tools">
        ${entries.length ? '<button class="btn secondary" value="selected">Удалить отмеченные</button><button class="btn secondary" value="questions">Очистить вопросы секции</button>' : ''}
        <button class="btn secondary" value="${section === null ? 'all' : 'section'}">${section === null ? 'Удалить все тесты' : 'Удалить секцию целиком'}</button>
      </div>
      <p role="status"></p>
    </form>
    ${section === null ? `<div class="grid">${[...sectionTitles].map(([id, title]) =>
      `<button class="topic" data-delete-section="${esc(id)}"><strong>${esc(title)}</strong><span>Выбрать вопросы →</span></button>`).join('')}</div>` : ''}`);
  const form = document.getElementById('delete-tests');
  form.onsubmit = event => {
    event.preventDefault();
    const mode = event.submitter?.value;
    if (!['all','section','questions','selected'].includes(mode)) return;
    const positions = new Set(new FormData(form).getAll('position').map(Number));
    if (mode === 'selected' && !positions.size) {
      form.querySelector('[role=status]').textContent = 'Отметь вопросы для удаления.';
      return;
    }
    const target = mode === 'all' ? 'все тесты, секции и их прогресс' : mode === 'section'
      ? 'секцию «' + sectionTitles.get(section) + '» со всеми вопросами' : mode === 'questions'
      ? 'все вопросы этой секции' : 'отмеченные вопросы (' + positions.size + ')';
    if (!confirm('Удалить ' + target + '? Попытки, содержащие удалённые вопросы, завершатся.')) return;
    if (!removeTestData(mode, section, positions)) {
      form.querySelector('[role=status]').textContent = 'Не удалось сохранить удаление.';
      return;
    }
    if (mode === 'all' || mode === 'section') testEditor();
    else sectionEditor(section, 'Вопросы удалены.');
  };
}

function removeTestData(mode, section, positions) {
  const sections = [];
  const changes = Object.create(null);
  const history = {};
  const refs = new Map();
  for (const [id, entries] of questionBank) {
    if (mode === 'all' || (id === section && mode === 'section')) continue;
    sections.push({id, title: sectionTitles.get(id)});
    const kept = [];
    entries.forEach((question, oldIndex) => {
      if (id === section && (mode === 'questions' || positions.has(oldIndex))) return;
      const oldRef = [id, oldIndex];
      const newRef = [id, kept.length];
      refs.set(String(oldRef), newRef);
      if (own(testHistory, oldRef)) history[newRef] = testHistory[oldRef];
      kept.push(question);
    });
    changes[id] = Object.fromEntries(kept.entries());
  }
  const remainingAttempts = {};
  for (const [id, attempt] of Object.entries(attempts)) {
    const list = attempt.list.map(ref => refs.get(String(ref)));
    if (list.every(Boolean)) remainingAttempts[id] = {...attempt, list};
  }
  if (!writeLocal(testStorageKey, {sections, changedQuestions: changes, history, attempts: remainingAttempts})) return false;
  sectionTitles.clear();
  questionBank.clear();
  for (const {id, title} of sections) {
    sectionTitles.set(id, title);
    questionBank.set(id, Object.values(changes[id]));
  }
  for (const [current, next] of [[attempts, remainingAttempts], [testHistory, history], [changedQuestions, changes]]) {
    for (const key of Object.keys(current)) delete current[key];
    Object.assign(current, next);
  }
  return true;
}

function saveSectionName(form, title, create) {
  const status = form.querySelector('[role="status"]');
  if (!title) {
    status.textContent = 'Введи название секции.';
    return;
  }
  const duplicate = [...sectionTitles].some(([id, existing]) =>
    (create || id !== editorSection) && existing.toLocaleLowerCase('ru') === title.toLocaleLowerCase('ru'));
  if (duplicate) {
    status.textContent = 'Секция с таким названием уже есть.';
    return;
  }
  const id = create ? 'custom-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9) : editorSection;
  const previous = sectionTitles.get(id);
  if (create) questionBank.set(id, []);
  sectionTitles.set(id, title);
  if (!saveTests()) {
    if (create) {
      sectionTitles.delete(id);
      questionBank.delete(id);
    } else sectionTitles.set(id, previous);
    status.textContent = 'Не удалось сохранить секцию.';
    return;
  }
  sectionEditor(id, create ? 'Секция создана. Теперь можно добавить вопросы.' : 'Название сохранено.');
}

function saveEditedQuestion(form, values) {
  const status = form.querySelector('[role="status"]');
  const question = values.get('question').trim();
  const options = [0, 1, 2, 3].map(index => values.get('option-' + index).trim());
  const correct = Number(values.get('correct') ?? -1);
  if (!question || options.filter(Boolean).length < 2 || !options[correct]) {
    status.textContent = 'Введи вопрос, заполни хотя бы два варианта и отметь заполненный правильный ответ.';
    return;
  }
  const normalized = options.filter(Boolean).map(option => option.replace(/\s+/g, ' ').toLocaleLowerCase('ru'));
  if (new Set(normalized).size !== normalized.length) {
    status.textContent = 'Варианты ответа должны отличаться.';
    return;
  }
  const entries = questionBank.get(editorSection);
  const index = editorQuestion ?? entries.length;
  const ref = [editorSection, index];
  const previous = entries[index];
  const next = [question, options, correct];
  if (JSON.stringify(previous) === JSON.stringify(next)) {
    sectionEditor(editorSection);
    return;
  }
  const edits = changedQuestions[editorSection] ||= {};
  const previousEdit = edits[index];
  const previousAnswer = testHistory[ref];
  entries[index] = next;
  edits[index] = next;
  delete testHistory[ref];
  if (!saveTests()) {
    if (previous) entries[index] = previous;
    else entries.pop();
    if (previousEdit) edits[index] = previousEdit;
    else delete edits[index];
    if (previousAnswer !== undefined) testHistory[ref] = previousAnswer;
    status.textContent = 'Не удалось сохранить вопрос.';
    return;
  }
  sectionEditor(editorSection, editorQuestion === null ? 'Вопрос добавлен.' : 'Изменения сохранены.');
}

v.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.deleteSection !== undefined) {
    editorSection = button.dataset.deleteSection;
    deleteMode(editorSection);
    return;
  }
  if (button.dataset.editSection !== undefined) sectionEditor(button.dataset.editSection);
  if (button.dataset.editQuestion !== undefined) questionEditor(Number(button.dataset.editQuestion));
});

v.addEventListener('submit', event => {
  const form = event.target;
  if (!['new-test-section', 'rename-test-section', 'save-test-question'].includes(form.id)) return;
  event.preventDefault();
  const values = new FormData(form);
  if (form.id === 'save-test-question') saveEditedQuestion(form, values);
  else saveSectionName(form, values.get('title').trim(), form.id === 'new-test-section');
});

v.addEventListener('input', event => {
  if (event.target.id !== 'question-search') return;
  const query = event.target.value.trim().toLocaleLowerCase('ru');
  let visible = 0;
  for (const button of v.querySelectorAll('[data-edit-question]')) {
    button.hidden = !button.dataset.search.toLocaleLowerCase('ru').includes(query);
    if (!button.hidden) visible++;
  }
  document.getElementById('question-search-count').textContent = 'Вопросов: ' + visible;
});
