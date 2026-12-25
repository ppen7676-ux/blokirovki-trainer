const testStorageKey = 'practice.pp.1';
const storedTests = readLocal(testStorageKey, {});
const own = (object, key) => Object.hasOwn(object, key);
const questionBank = new Map(Object.entries(bank).map(([id, questions]) => [id, [...questions]]));
const sectionTitles = new Map([...questionBank.keys()].map(id => [id, id.includes('PK') ? id : 'Секция ' + id]));

function isQuestion(value) {
  return Array.isArray(value) && typeof value[0] === 'string'
    && Array.isArray(value[1]) && value[1].length === 4
    && value[1].every(option => typeof option === 'string')
    && Number.isInteger(value[2]) && Boolean(value[1][value[2]]);
}

for (const definition of Array.isArray(storedTests?.sections) ? storedTests.sections : []) {
  const {id, title} = definition || {};
  if (typeof title !== 'string' || !title.trim() || typeof id !== 'string') continue;
  if (!questionBank.has(id) && /^custom-[a-z0-9-]+$/.test(id)) questionBank.set(id, []);
  if (questionBank.has(id)) sectionTitles.set(id, title);
}
const changedQuestions = Object.create(null);
for (const [id, questions] of Object.entries(storedTests?.changedQuestions || {})) {
  if (!questionBank.has(id) || !questions || typeof questions !== 'object') continue;
  const entries = questionBank.get(id);
  for (const [index, question] of Object.entries(questions)) {
    const position = Number(index);
    if (!Number.isInteger(position) || position < 0 || position > entries.length || !isQuestion(question)) continue;
    entries[position] = question;
    (changedQuestions[id] ||= {})[position] = question;
  }
}

const questionAt = ([id, index]) => questionBank.get(id)?.[index];
const allQuestions = () => [...questionBank].flatMap(([id, entries]) => entries.map((_, index) => [id, index]));
const sectionAttempt = id => 'section:' + id;
const attemptTitle = id => id === 'random' ? 'Случайные вопросы'
  : id === 'mistakes' ? 'Работа над ошибками' : sectionTitles.get(id.slice(8));

function restoreAttempt(id, run) {
  if (!attemptTitle(id) || !Array.isArray(run?.list) || !run.list.length
    || !run.list.every(ref => Array.isArray(ref) && ref.length === 2
      && Number.isInteger(ref[1]) && questionAt(ref)
      && (!id.startsWith('section:') || sectionAttempt(ref[0]) === id))
    || !Number.isInteger(run.i) || run.i < 0 || run.i >= run.list.length
    || !Number.isInteger(run.score) || run.score < 0 || run.score > run.list.length
    || ![null, 0, 1, 2, 3].includes(run.choice) || !Array.isArray(run.order)
    || run.order.length !== 4 || ![0, 1, 2, 3].every(value => run.order.includes(value))) return null;
  const questions = Array.isArray(run.questions) && run.questions.length === run.list.length
    && run.questions.every(isQuestion) ? run.questions : run.list.map(questionAt);
  if (run.choice !== null && !questions[run.i][1][run.choice]) return null;
  return {...run, questions};
}

const testHistory = Object.fromEntries(allQuestions()
  .filter(ref => typeof storedTests?.history?.[ref] === 'boolean')
  .map(ref => [ref, storedTests.history[ref]]));
const attempts = Object.create(null);
for (const [id, saved] of Object.entries(storedTests?.attempts || {})) {
  const attempt = restoreAttempt(id, saved);
  if (attempt) attempts[id] = attempt;
}
const previousRun = storedTests?.run;
if (previousRun) {
  const id = previousRun.title === 'Случайные вопросы' ? 'random'
    : previousRun.title === 'Работа над ошибками' ? 'mistakes' : sectionAttempt(previousRun.title);
  const attempt = restoreAttempt(id, previousRun);
  if (attempt && !own(attempts, id)) attempts[id] = attempt;
}

function saveTests() {
  return writeLocal(testStorageKey, {
    history: testHistory,
    attempts,
    sections: [...sectionTitles].map(([id, title]) => ({id, title})),
    changedQuestions
  });
}
