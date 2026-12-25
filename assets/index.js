
const v = document.getElementById('view');
let activeAttempt = null;
const esc = value => String(value).replace(/[&<>"']/g, char => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
}[char]));
function draw(html){v.innerHTML=html;scrollTo(0,0)}
function home(){draw(`<section class="hero welcome-hero">
<div class="welcome-copy"><h1>Тренажёр<br>установки</h1><p>Повторяй блокировки и проверяй себя в тестах по установке.</p></div>
<div class="plant-scene" aria-hidden="true">
<span class="plant-spark">✦</span><span class="plant-spark plant-spark-small">✧</span>
<span class="plant-helmet"></span>
<svg viewBox="0 0 380 250" fill="none" aria-hidden="true">
<circle class="plant-orbit" cx="208" cy="127" r="101" stroke="#f5bc80" stroke-width="33"/>
<circle class="plant-dot" cx="343" cy="45" r="11" fill="#efb68a"/>
<g class="plant-towers" stroke="#192e26" stroke-width="4" stroke-linejoin="round" fill="#f4f3df">
<path d="M56 222V113a16 16 0 0 1 32 0v109M120 222V51a19 19 0 0 1 38 0v171M199 222V102a17 17 0 0 1 34 0v120M38 222h304"/>
<path d="M47 132h50m-50 37h50m14-105h56m-56 34h56m-56 34h56m-56 37h56m23-50h52m-52 38h52M139 32V15h44v152h16M72 97V78h48M216 85V69h45v128" fill="none"/>
<path d="M93 222v-34h71v34m90 0v-47a29 18 0 0 1 58 0v47zM254 178h58M21 222h7"/><path d="M65 143h14m-14 8h14m64-41h-10m10 9h-10M208 137h16M265 189h36"/></g><circle cx="38" cy="48" r="6" fill="#c6d9a2"/></svg></div></section>
<div class="grid welcome-cards"><a class="tile" href="blocks.html"><span class="arrow" aria-hidden="true">↗</span><div><h2>Блокировки</h2><p>Причины, действия и повторение по графику</p></div></a>
<button class="tile dark" onclick="topics()"><span class="arrow" aria-hidden="true">↗</span><div><h2>Тесты по установке</h2><p>${questionBank.size ? `${questionBank.size} разделов · ${allQuestions().length} вопросов` : 'Добавляй вопросы и тренируйся по секциям'}</p></div></button></div>`)}
const back = '<button class="back" onclick="home()">← Главное меню</button>';
const toTests = '<button class="back" onclick="topics()">← К разделам</button>';
const hasMistakes = () => Object.values(testHistory).includes(false);

function topics() {
  const history = Object.values(testHistory);
  draw(back + ` <a class="back" href="blocks.html">К блокировкам →</a><h1 class="title">Тесты по установке</h1>
    <p>Отвечено ${history.length} из ${allQuestions().length} · Верно с последней попытки — ${history.filter(Boolean).length}</p>
    <div class="tools">
      ${allQuestions().length ? `<button class="btn" data-attempt="random">${attempts.random ? 'Продолжить случайный тест' : 'Случайные вопросы'}</button>` : '<p>Создай секцию и добавь первый вопрос в редакторе.</p>'}
      ${attempts.mistakes || hasMistakes() ? `<button class="btn secondary" data-attempt="mistakes">${attempts.mistakes ? 'Продолжить работу над ошибками' : 'Разобрать ошибки'}</button>` : ''}
      <button class="btn secondary" onclick="testEditor()">Редактор тестов</button>
    </div>
    <div class="grid">${[...questionBank].map(([id, entries]) => {
      const attempt = attempts[sectionAttempt(id)];
      const correct = entries.filter((_, index) => testHistory[[id, index]]).length;
      const detail = attempt ? `Продолжить · вопрос ${attempt.i + 1} из ${attempt.list.length}`
        : entries.length ? `Верно ${correct} из ${entries.length}` : 'Пока нет вопросов';
      return `<button class="topic" data-attempt="${esc(sectionAttempt(id))}" ${entries.length ? '' : 'disabled'}>
        <strong>${esc(sectionTitles.get(id))}</strong><span>${detail}</span></button>`;
    }).join('')}</div>`);
}

function shuffle(items) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function start(id) {
  if (!attempts[id]) {
    let list = allQuestions();
    if (id === 'mistakes') list = list.filter(ref => testHistory[ref] === false);
    else if (id !== 'random') list = list.filter(ref => sectionAttempt(ref[0]) === id);
    shuffle(list);
    if (id === 'random') list = list.slice(0, 20);
    if (!list.length) return topics();
    attempts[id] = {list, questions: list.map(questionAt), i: 0, score: 0, choice: null, order: shuffle([0, 1, 2, 3])};
    saveTests();
  }
  activeAttempt = id;
  play();
  document.querySelector('#view .question')?.focus();
}

function play() {
  const run = attempts[activeAttempt];
  const [section] = run.list[run.i];
  const [question, options, correct] = run.questions[run.i];
  const done = run.choice !== null;
  draw(toTests + `<div class="panel"><div class="row"><b>${esc(sectionTitles.get(section))}</b><span>Вопрос ${run.i + 1} из ${run.list.length}</span></div>
    <progress aria-label="Прогресс теста" value="${run.i + Number(done)}" max="${run.list.length}"></progress>
    <h2 class="question" tabindex="-1">${esc(question)}</h2>
    ${run.order.filter(index => options[index]).map((index, displayIndex) => {
      const status = done ? index === correct ? 'good' : index === run.choice ? 'bad' : '' : '';
      const marker = status === 'good' ? '✓' : status === 'bad' ? '×' : 'АБВГ'[displayIndex];
      return `<button class="option ${status}" ${done ? 'disabled' : ''} onclick="answer(${index})"><b>${marker}</b>${esc(options[index])}</button>`;
    }).join('')}
    <div class="row" style="margin-top:22px"><strong aria-live="polite">${done ? run.choice === correct ? 'Верно' : 'Ошибка. Правильный ответ отмечен ✓' : 'Выберите ответ'}</strong>
      <button class="btn" ${done ? '' : 'disabled'} onclick="nextQuestion()">${run.i + 1 === run.list.length ? 'Результат' : 'Далее →'}</button></div></div>`);
}

function answer(choice) {
  const run = attempts[activeAttempt];
  const question = run.questions[run.i];
  if (run.choice !== null || !question[1][choice]) return;
  const ref = run.list[run.i];
  run.choice = choice;
  const correct = choice === question[2];
  if (JSON.stringify(questionAt(ref)) === JSON.stringify(question)) testHistory[ref] = correct;
  run.score += Number(correct);
  saveTests();
  play();
  document.querySelector('#view .btn:not(:disabled)')?.focus();
}

function nextQuestion() {
  const run = attempts[activeAttempt];
  if (run.choice === null) return;
  if (run.i + 1 < run.list.length) {
    run.i++;
    run.choice = null;
    run.order = shuffle([0, 1, 2, 3]);
    saveTests();
    play();
    document.querySelector('#view .question')?.focus();
    return;
  }
  const title = attemptTitle(activeAttempt);
  delete attempts[activeAttempt];
  activeAttempt = null;
  saveTests();
  draw(toTests + `<div class="panel"><small>${esc(title)}</small><h1>${run.score} из ${run.list.length}</h1>
    <p>Правильных ответов — ${Math.round(100 * run.score / run.list.length)}%</p>
    <div class="tools"><button class="btn" onclick="topics()">Все разделы</button>
    ${attempts.mistakes || hasMistakes() ? '<button class="btn secondary" data-attempt="mistakes">Мои ошибки</button>' : ''}</div></div>`);
}

v.addEventListener('click', event => {
  const button = event.target.closest('button[data-attempt]');
  if (button) start(button.dataset.attempt);
});
function openTestLink() {
  if (location.hash === '#tests') topics();
  else home();
}
window.addEventListener('hashchange', openTestLink);
openTestLink();
