
const KEY='blockTrainer_v1';
let cards=load(), current=null, revealed=false, quizCard=null, quizMode='reason', lastQuizCardId=null, lastCardId=null, quizSelections={}, excludedSections=loadExcludedSections(), editingId=null, practiceMode=false, expandedSections=new Set();
function loadExcludedSections() {
  const sections = readLocal(KEY + '_excludedSections', []);
  return Array.isArray(sections) ? sections.filter(value => typeof value === 'string') : [];
}
function saveExcludedSections(){writeLocal(KEY+'_excludedSections',excludedSections)}
// Переносим старый выбор секций в единый список включённых карточек.
if(excludedSections.length){cards.forEach(c=>{if(excludedSections.includes(sectionOf(c)))c.enabled=false});excludedSections=[];save();saveExcludedSections()}
function sectionOf(c){return String(c.section||c.tags||'Без секции').trim()||'Без секции'}
function isEnabled(c){return c.enabled!==false}
function pool(){return cards.filter(isEnabled)}
function pickRandom(list,avoidId=null){if(!list.length)return null;let choices=list.filter(c=>c.id!==avoidId);if(!choices.length)choices=list;return choices[Math.floor(Math.random()*choices.length)]}
function renderSectionFilters(){let sections=[...new Set(cards.map(sectionOf))].sort((a,b)=>a.localeCompare(b,'ru'));document.getElementById('sectionOptions').innerHTML=sections.map(x=>`<option value="${esc(x)}"></option>`).join('');document.getElementById('editSectionOptions').innerHTML=sections.map(x=>`<option value="${esc(x)}"></option>`).join('');renderLibrary()}
function toggleSection(sec,checked){let group=cards.filter(c=>sectionOf(c)===sec);group.forEach(c=>c.enabled=checked);if(current&&!isEnabled(current))current=null;save();renderLibrary();if(!document.getElementById('study').classList.contains('hidden'))renderStudy();if(!document.getElementById('quiz').classList.contains('hidden'))renderQuiz()}
function toggleCard(id){let c=cards.find(x=>x.id===id);if(!c)return;c.enabled=!isEnabled(c);if(current&&current.id===id)current=null;save();renderLibrary();if(!document.getElementById('study').classList.contains('hidden'))renderStudy();if(!document.getElementById('quiz').classList.contains('hidden'))renderQuiz()}
function uid(){return 'b'+Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function load() {
  const stored = readLocal(KEY, []);
  return Array.isArray(stored) ? normalizeCards(stored).cards : [];
}
function save(){const saved = writeLocal(KEY, cards);updateStats();return saved}
function day(n){return 86400000*n}
function dueNow(c){return !c.nextReview||c.nextReview<=Date.now()}
function updateStats(){document.getElementById("localInfo").hidden=!!cards.length;
 const active=pool(), now=Date.now(), week=day(7);
 const mastered=active.filter(c=>(c.streak||0)>=3), learning=active.filter(c=>(c.streak||0)<3&&(c.reviews||[]).length>0), fresh=active.filter(c=>!(c.reviews||[]).length), due=active.filter(dueNow), upcoming=active.filter(c=>c.nextReview>now&&c.nextReview<=now+week), excluded=cards.length-active.length;
 document.getElementById('total').textContent=active.length;document.getElementById('enabledSub').textContent=`из ${cards.length} в общей базе`;
 document.getElementById('due').textContent=due.length;document.getElementById('learned').textContent=mastered.length;document.getElementById('learnedSub').textContent=active.length?`${Math.round(mastered.length/active.length*100)}% выбранных карточек`:'пока нет выбранных карточек';document.getElementById('upcoming').textContent=upcoming.length;
 const pct=active.length?Math.round(mastered.length/active.length*100):0;
 document.getElementById('masteryPercent').textContent=pct+'% освоено';document.getElementById('donutPct').textContent=pct+'%';document.getElementById('masteredCount').textContent=mastered.length;document.getElementById('learningCount').textContent=learning.length;document.getElementById('newCount').textContent=fresh.length;document.getElementById('excludedCount').textContent=excluded;
 const m=active.length?mastered.length/active.length*100:0,l=active.length?learning.length/active.length*100:0,n=active.length?fresh.length/active.length*100:0;
 document.getElementById('masteryDonut').style.background=`conic-gradient(#284b39 0% ${m}%,#c18052 ${m}% ${m+l}%,#a7b29b ${m+l}% ${m+l+n}%,#e6e9dc ${m+l+n}% 100%)`;
 document.getElementById('masteryHint').textContent=active.length?`В обучение включено ${active.length} из ${cards.length} блокировок. Освоенной считается карточка после трёх успешных ответов подряд.`:'В «Моей базе» включи секцию или отдельные блокировки, чтобы начать отслеживать прогресс.';

 const dayNames=['Вс','Пн','Вт','Ср','Чт','Пт','Сб'], today=new Date(), days=[];
 for(let i=6;i>=0;i--){const d=new Date(today.getFullYear(),today.getMonth(),today.getDate()-i), start=d.getTime(), end=start+day(1);let count=active.reduce((sum,c)=>sum+(c.reviews||[]).filter(r=>r.at>=start&&r.at<end).length,0);days.push({label:dayNames[d.getDay()],count,isToday:i===0})}
 const max=Math.max(1,...days.map(d=>d.count));document.getElementById('activityChart').innerHTML=days.map(d=>`<div class="activity-day ${d.isToday?'today':''}"><strong>${d.count}</strong><div class="activity-bar-area"><div class="activity-bar" style="height:${Math.max(d.count?7:3,d.count/max*100)}%"></div></div><label>${d.label}</label></div>`).join('');
 document.getElementById('activityHint').textContent=days.reduce((a,d)=>a+d.count,0)?`За неделю дано ответов: ${days.reduce((a,d)=>a+d.count,0)}. Учитываются оценки «Забыл», «С трудом» и «Знал».`:'Ответь хотя бы на одну карточку — здесь появится история активности за неделю.';
 const secs=[...new Set(active.map(sectionOf))].map(sec=>{const g=active.filter(c=>sectionOf(c)===sec), done=g.filter(c=>(c.streak||0)>=3).length;return {sec,total:g.length,done,pct:g.length?Math.round(done/g.length*100):0}}).sort((a,b)=>b.total-a.total||a.sec.localeCompare(b.sec,'ru')).slice(0,6);
 document.getElementById('sectionProgress').innerHTML=secs.length?secs.map(x=>`<div class="section-progress-row"><div class="section-progress-head"><span class="section-progress-name" title="${esc(x.sec)}">${esc(x.sec)}</span><span class="section-progress-numbers">${x.done}/${x.total} · ${x.pct}%</span></div><div class="mini-progress"><span style="width:${x.pct}%"></span></div></div>`).join(''):'<p class="small muted">Добавь блокировки и включи их в обучение — прогресс по секциям появится здесь.</p>';
}
function toggleSide(init=false){
let narrow=matchMedia('(max-width:760px)').matches,k='blocks.nav.'+narrow
let mini=init?(String(readLocal(k, narrow)))==='true':!document.body.classList.contains('mini')
document.body.classList.toggle('mini',mini)
if(!init)writeLocal(k,mini)
let el=document.getElementById('fold')
el.title=mini?'Развернуть меню':'Свернуть меню'
el.setAttribute('aria-label',el.title);el.setAttribute('aria-expanded',!mini)
}
toggleSide(true);matchMedia('(max-width:760px)').addEventListener('change',()=>toggleSide(true))
function showTab(id){window.scrollTo(0,0);if(innerWidth<=760&&!document.body.classList.contains('mini'))toggleSide();document.querySelectorAll('.view').forEach(x=>x.classList.add('hidden'));document.getElementById(id).classList.remove('hidden');document.querySelectorAll('.tab').forEach(x=>{const active=x.dataset.tab===id;x.classList.toggle('active',active);if(active)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current')});if(id==='study')renderStudy();if(id==='library')renderLibrary();if(id==='quiz')renderQuiz();if(id==='quizStats')renderQuizStats()}
document.getElementById('entryForm').addEventListener('submit',e=>{e.preventDefault();cards.push({id:uid(),name:val('name'),reason:val('reason'),action:val('action'),section:val('section')||'Без секции',tags:val('tags'),enabled:true,created:Date.now(),streak:0,step:0,nextReview:Date.now(),reviews:[]});save();e.target.reset();renderSectionFilters();showTab('library')});
document.getElementById('editForm').addEventListener('submit',e=>{e.preventDefault();let c=cards.find(x=>x.id===document.getElementById('editId').value);if(!c)return;c.name=document.getElementById('editName').value.trim();c.reason=document.getElementById('editReason').value.trim();c.action=document.getElementById('editAction').value.trim();c.section=document.getElementById('editSection').value.trim()||'Без секции';c.tags=document.getElementById('editTags').value.trim();save();closeEdit();renderSectionFilters();renderLibrary();if(current&&current.id===c.id)renderStudy()});
function val(id){return document.getElementById(id).value.trim()}
function blockNameParts(c){const raw=String(c?.name||'').trim();const i=raw.search(/[:：]/);return i<0?{shortName:raw,comment:''}:{shortName:raw.slice(0,i).trim()||raw,comment:raw.slice(i+1).trim()}}
function renderStudy(){const area=document.getElementById('studyArea');let active=pool(), due=active.filter(dueNow);if(!cards.length){area.innerHTML='<div class="panel empty"><h2>Пока нет карточек</h2><p>Добавь блокировку вручную или импортируй данные.</p><button onclick="showTab(\'add\')">Добавить блокировку</button></div>';return}if(!active.length){current=null;area.innerHTML='<div class="panel empty"><h2>Пока нечего учить</h2><p>В разделе «Моя база» отметь секцию или отдельные блокировки для обучения.</p><button class="outline" onclick="showTab(\'library\')">Настроить обучение в моей базе</button></div>';return}if(!due.length&&!practiceMode){current=null;area.innerHTML=`<div class="panel empty"><h2>На сегодня всё повторено 🎉</h2><p>Среди блокировок, отмеченных в «Моей базе», нет карточек, срок повторения которых наступил.</p><button onclick="practiceMode=true;current=pickRandom(pool());revealed=false;renderStudy()">Дополнительная случайная практика</button></div>`;return}if(practiceMode&&!due.length){if(!current||!active.some(c=>c.id===current.id)){current=pickRandom(active,lastCardId);revealed=false}}else if(!current||!active.some(c=>c.id===current.id)||!due.some(c=>c.id===current.id)){current=pickRandom(due,lastCardId);revealed=false}
let idx=due.findIndex(c=>c.id===current.id);area.innerHTML=`<div class="card"><div class="cardtop"><span>${idx>=0?'НА ПОВТОРЕНИЕ':'ДОПОЛНИТЕЛЬНАЯ ПРАКТИКА'}</span><span>${Math.max(0,idx+1)} из ${due.length} на повторение</span></div><div class="small muted">Секция: ${esc(sectionOf(current))}</div><div class="question">${esc(blockNameParts(current).shortName)}</div><p class="muted">Вспомни причину срабатывания и алгоритм действий. Постарайся ответить до открытия.</p>${revealed?`<div class="answerpart"><h3>Причина срабатывания</h3><p>${esc(current.reason)}</p></div><div class="answerpart"><h3>Действие / шаги</h3><p>${esc(current.action)}</p></div>${blockNameParts(current).comment?`<div class="answerpart"><h3>Комментарий / полное название</h3><p>${esc(blockNameParts(current).comment)}</p></div>`:'' }<p class="small muted">Оцени, насколько точно вспомнил обе части.</p><div class="ratings"><button class="bad" onclick="rate('forgot')">Забыл<br><small>10 минут</small></button><button class="hard" onclick="rate('hard')">С трудом<br><small>${hardLabel(current)}</small></button><button class="good" onclick="rate('good')">Знал<br><small>${goodLabel(current)}</small></button></div>`:`<button onclick="revealed=true;renderStudy()">Показать ответ</button>`}</div>`}
function hardLabel(c){return [ '1 день','1 день','2 дня','4 дня','7 дней','14 дней'][Math.min(c.step||0,5)]}
function goodLabel(c){return ['1 день','3 дня','7 дней','14 дней','30 дней','60 дней'][Math.min(c.step||0,5)]}
function rate(kind){if(!current)return;let c=current,now=Date.now();c.reviews=c.reviews||[];c.reviews.push({at:now,rating:kind});if(kind==='forgot'){c.streak=0;c.step=0;c.nextReview=now+10*60*1000}else if(kind==='hard'){c.streak=0;let days=[1,1,2,4,7,14][Math.min(c.step||0,5)];c.nextReview=now+day(days);c.step=Math.max(0,(c.step||0)-1)}else{c.streak=(c.streak||0)+1;let days=[1,3,7,14,30,60][Math.min(c.step||0,5)];c.nextReview=now+day(days);c.step=Math.min(5,(c.step||0)+1)}save();lastCardId=c.id;current=null;revealed=false;practiceMode=false;renderStudy()}
function renderLibrary(){
 let q=(document.getElementById('search')?.value||'').toLowerCase();
 let filtered=cards.filter(c=>(c.name+' '+c.reason+' '+c.action+' '+sectionOf(c)+' '+(c.tags||'')).toLowerCase().includes(q));
 let sections=[...new Set(filtered.map(sectionOf))].sort((a,b)=>a.localeCompare(b,'ru'));
 let el=document.getElementById('libraryList');
 if(!sections.length){el.innerHTML='<div class="empty">Ничего не найдено. Добавь первую блокировку.</div>';return}
 el.innerHTML=sections.map(sec=>{
  let group=filtered.filter(c=>sectionOf(c)===sec).sort((a,b)=>a.name.localeCompare(b.name,'ru'));
  let enabledCount=group.filter(isEnabled).length, allChecked=enabledCount===group.length;
  return `<details class="sectiongroup" ${expandedSections.has(sec)?'open':''} data-section="${esc(sec)}" ontoggle="if(this.open)expandedSections.add(this.dataset.section);else expandedSections.delete(this.dataset.section)"><summary><span>${esc(sec)}</span><span class="grow"></span><span class="pill">${enabledCount} из ${group.length} учить</span><label class="sectioncheck" onclick="event.stopPropagation()"><input aria-label="Учить всю секцию ${esc(sec)}" type="checkbox" onclick="event.stopPropagation()" ${allChecked?'checked':''} onchange="toggleSection(this.closest('.sectiongroup').dataset.section,this.checked)"><span>Учить секцию</span></label></summary><div class="sectioncards">${group.map(c=>`<div class="sectioncard"><input aria-label="Учить блокировку ${esc(c.name)}" type="checkbox" ${isEnabled(c)?'checked':''} onchange="toggleCard('${c.id}')"><span class="grow"><span class="scname">${esc(c.name)}</span><span class="scmeta">${esc((c.reason||'').slice(0,180))}${(c.reason||'').length>180?'…':''}</span><span class="small muted">${!isEnabled(c)?'Исключена из обучения':dueNow(c)?'На повторение':'Запланировано'}</span></span><button type="button" class="secondary" onclick="event.preventDefault();event.stopPropagation();editCard('${c.id}')">Изменить</button><button type="button" class="outline danger" onclick="event.preventDefault();event.stopPropagation();deleteCard('${c.id}')">Удалить</button></div>`).join('')}</div></details>`
 }).join('');
 el.querySelectorAll('.sectiongroup').forEach(details=>{let sec=details.dataset.section, group=filtered.filter(c=>sectionOf(c)===sec), n=group.filter(isEnabled).length, cb=details.querySelector('summary input[type=checkbox]');if(cb)cb.indeterminate=n>0&&n<group.length});
}
function editCard(id){let c=cards.find(x=>x.id===id);if(!c)return;editingId=id;document.getElementById('editId').value=id;document.getElementById('editName').value=c.name||'';document.getElementById('editReason').value=c.reason||'';document.getElementById('editAction').value=c.action||'';document.getElementById('editSection').value=sectionOf(c);document.getElementById('editTags').value=c.tags||'';document.getElementById('editModal').showModal();document.getElementById('editName').focus()}
function closeEdit(){document.getElementById('editModal').close();editingId=null}
function deleteCard(id){if(confirm('Удалить эту блокировку?')){cards=cards.filter(c=>c.id!==id);if(current&&current.id===id)current=null;save();renderSectionFilters();renderLibrary();if(!document.getElementById('study').classList.contains('hidden'))renderStudy()}}
function quizHistory(c){if(!Array.isArray(c.quizHistory))c.quizHistory=[];return c.quizHistory}
function quizWeight(c,mode){const h=quizHistory(c).filter(a=>a.mode===mode).slice(-10);if(!h.length)return 1;const recent=h.slice(-5),wrong=recent.filter(a=>!a.correct).length,accuracy=h.filter(a=>a.correct).length/h.length;let streak=0;for(let i=h.length-1;i>=0&&h[i].correct;i--)streak++;let weight=1+wrong*1.8+(h.length>=3?(1-accuracy)*4:0)-Math.min(streak,4)*0.14;return Math.max(0.45,Math.min(12,weight))}
function quizCombinedWeight(c){return Math.max(quizWeight(c,'reason'),quizWeight(c,'action'))}
function weightedQuizCard(list,mode,avoidId=null){let choices=list.filter(c=>c.id!==avoidId);if(!choices.length)choices=list;const weights=choices.map(c=>mode==='both'?quizCombinedWeight(c):quizWeight(c,mode)),total=weights.reduce((a,b)=>a+b,0);let r=Math.random()*total;for(let i=0;i<choices.length;i++){r-=weights[i];if(r<=0)return choices[i]}return choices[choices.length-1]}
function renderQuiz(){let area=document.getElementById('quizArea');if(!pool().length){area.innerHTML='<p class="muted">Включи хотя бы одну карточку в разделе «Моя база».</p>';return}if(!quizCard||!pool().some(c=>c.id===quizCard.id))newQuiz();drawQuiz()}
function newQuiz(){let p=pool();if(!p.length)return;quizCard=weightedQuizCard(p,'both',lastQuizCardId);lastQuizCardId=quizCard?.id||null;quizSelections={}}
function quizOptionSet(field) {
  const seen = new Set([answerKey(quizCard[field])]);
  const options = [quizCard];
  for (const card of shuffleCards(pool())) {
    const key = answerKey(card[field]);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    options.push(card);
    if (options.length === 4) break;
  }
  if (options.length < 2) {
    return `<p class="muted">В базе нет другого варианта для сравнения.</p>
      <button class="outline quiz-answer" data-part="${field}" type="button"
        onclick="answerQuizPart('${field}', '${quizCard.id}', this, true)">Показать ответ</button>`;
  }
  return shuffleCards(options).map(card => `<button class="outline quiz-answer" data-part="${field}" data-card-id="${card.id}"
    type="button" onclick="answerQuizPart('${field}', '${card.id}', this)">${esc(card[field])}</button>`).join('');
}
function drawQuiz(){if(!quizCard)return;quizSelections={};let c=quizCard;document.getElementById('quizArea').innerHTML=`<p class="small muted">Блокировка №:</p><h3 class="question">${esc(blockNameParts(c).shortName)}</h3><div class="quiz-part"><h3>1. Выберите причину срабатывания</h3><div class="list quiz-options" id="quizReasonOptions">${quizOptionSet('reason')}</div><div class="small muted" id="quizReasonResult" role="status"></div></div><div class="quiz-part"><h3>2. Выберите действие блокировки</h3><div class="list quiz-options" id="quizActionOptions">${quizOptionSet('action')}</div><div class="small muted" id="quizActionResult" role="status"></div></div><div id="quizFeedback"></div><button class="secondary" style="margin-top:14px" id="nextQuizButton" disabled onclick="newQuiz();drawQuiz()">Следующая блокировка</button>`}

function answerQuizPart(part, id, button, revealOnly = false) {
  if (!quizCard || Object.hasOwn(quizSelections, part)) return;
  const card = quizCard;
  const correct = id === card.id;
  quizSelections[part] = revealOnly ? null : correct;
  const options = document.querySelectorAll(`#quizArea [data-part="${part}"]`);
  options.forEach(option => {
    option.disabled = true;
    if (!revealOnly && option.dataset.cardId === card.id) option.classList.add('quiz-correct');
  });
  if (!revealOnly) {
    if (!correct) button.classList.add('quiz-wrong');
    const history = quizHistory(card);
    history.push({mode: part, correct, at: Date.now()});
    if (history.length > 500) history.splice(0, history.length - 500);
    save();
  }
  const feedback = document.getElementById(part === 'reason' ? 'quizReasonResult' : 'quizActionResult');
  feedback.textContent = revealOnly ? card[part] : correct ? 'Верно!' : 'Ошибка. Правильный ответ: ' + card[part];
  if (!Object.hasOwn(quizSelections, 'reason') || !Object.hasOwn(quizSelections, 'action')) return;
  const graded = Object.values(quizSelections).filter(value => value !== null);
  const count = graded.filter(Boolean).length;
  const result = graded.length ? `Верных ответов: ${count} из ${graded.length}.` : 'Ответы показаны. Оценка не выставлена.';
  const comment = blockNameParts(card).comment;
  document.getElementById('quizFeedback').innerHTML = `<p><strong>${result}</strong></p>${
    comment ? `<div class="answerpart"><h3>Комментарий / полное название</h3><p>${esc(comment)}</p></div>` : ''
  }`;
  document.getElementById('nextQuizButton').disabled = false;
}

function renderQuizStats(){const area=document.getElementById('quizStatsArea');const all=cards.flatMap(c=>quizHistory(c).map(a=>({...a,cardId:c.id,cardName:c.name,section:sectionOf(c)})));const total=all.length,correct=all.filter(a=>a.correct).length,wrong=total-correct,pct=total?Math.round(correct/total*100):0;const perCard=cards.map(c=>{const h=quizHistory(c),n=h.length,w=h.filter(a=>!a.correct).length,r=h.filter(a=>a.correct).length;return {...c,n,w,r,pct:n?Math.round(r/n*100):0,last:h.length?Math.max(...h.map(a=>a.at||0)):0}}).filter(c=>c.n).sort((a,b)=>b.w-a.w||a.pct-b.pct);const dayCounts=[];for(let i=6;i>=0;i--){const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-i);const end=d.getTime()+86400000;dayCounts.push({label:['Вс','Пн','Вт','Ср','Чт','Пт','Сб'][d.getDay()],n:all.filter(a=>a.at>=d.getTime()&&a.at<end).length})}const max=Math.max(1,...dayCounts.map(d=>d.n));area.innerHTML=`<div class="stats"><div class="stat"><span>Ответов всего</span><strong>${total}</strong></div><div class="stat"><span>Правильных</span><strong>${total?pct+'%':'—'}</strong></div><div class="stat"><span>Ошибок</span><strong>${wrong}</strong></div></div><div class="panel" style="margin-bottom:14px"><h3 style="margin-top:0">Активность за 7 дней</h3><div class="activity-chart">${dayCounts.map(d=>`<div class="activity-day"><strong>${d.n}</strong><div class="activity-bar-area"><div class="activity-bar" style="height:${Math.max(d.n?7:3,d.n/max*100)}%"></div></div><label>${d.label}</label></div>`).join('')}</div></div><h3>Блокировки, требующие внимания</h3>${perCard.length?`<div class="list">${perCard.slice(0,20).map(c=>`<div class="item"><div class="name">${esc(c.name)}<div class="small muted">${esc(c.section)} · ${c.n} ответов · ${c.last?new Date(c.last).toLocaleDateString('ru-RU'):'нет даты'}</div></div><span class="pill">${c.w} ошибок</span><span class="pill">${c.pct}% верно</span></div>`).join('')}</div>`:'<p class="muted">Пока нет ответов в тестах. Пройди несколько вопросов — здесь появится статистика по каждой блокировке.</p>'}<p class="small muted" style="margin-top:14px">Алгоритм адаптации учитывает последние ответы отдельно для причин и действий. Ошибки повышают вероятность повторения; серия правильных ответов снижает её, но вероятность не становится нулевой.</p><button class="outline" onclick="renderQuizStats()">Обновить статистику</button>`}
function esc(s){return String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function download(name,data,type){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
updateStats();renderSectionFilters();



registerCardFiles();
