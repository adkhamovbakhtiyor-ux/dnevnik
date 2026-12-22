'use strict';
// ===== Сегодня =====
async function loadHabits() {
  const hub = await readNote(P.hub); if (hub) { state.habits = fmList(splitFM(hub.text).fm, 'habits'); LS.set('c_habits', state.habits); }
  const days = last(14); const byPath = new Map(days.map((d) => [`${P.daily}/${dmy(d)}.md`, iso(d)])); const today = iso(new Date());
  const notes = await readFolder(P.daily, { only: (p) => byPath.has(p) }, (text, p) => ({ day: byPath.get(p), done: fmList(splitFM(text).fm, 'habits_done'), text }));
  for (const d of days) state.done[iso(d)] = [];
  for (const n of notes) state.done[n.day] = n.done;
  const t = notes.find((n) => n.day === today);
  state.dayText = pendingFor(today, t ? t.text : await dailyFromTemplate(days[days.length - 1]));
  for (const k of Object.keys(state.done)) if (!byPath.has(`${P.daily}/${dmy(parseDate(k))}.md`)) delete state.done[k]; // старше 14 дней не храним
  for (const op of queue.all()) if (op.type === 'habits') state.done[op.date] = op.list;
  LS.set('c_done', state.done); LS.set('c_day', state.dayText);
}
async function loadSchedule() {
  const f = await readNote(P.schedule); if (!f) return;
  const { fm, body } = splitFM(f.text); const part = (name) => { const m = body.split(/^## /m).find((x) => x.startsWith(name)); const t = m ? tables(m)[0] : null; return t ? t.rows.map((r) => ({ name: r[1], start: r[2], end: r[3] })).filter((r) => /\d/.test(r.start)) : []; };
  state.sched = { weekend: fmList(fm, 'weekend'), work: part('Будни'), rest: part('Выходные') }; LS.set('c_sched', state.sched);
}
function renderToday() {
  const d = new Date(); $('#today-date').textContent = 'Привычки'; $('#title').dataset.date=fmtDate(d,'D MMMM');
  const key = iso(d); const done = new Set(state.done[key] || []); const box = $('#habits'); box.replaceChildren();
  if (!state.habits.length) box.append(noData());
  for (const h of state.habits) {
    const on = done.has(h);
    box.append(el('button', { class: 'habit' + (on ? ' on' : ''), on: { click: () => { on ? done.delete(h) : done.add(h); const list = state.habits.filter((x) => done.has(x)); state.done[key] = list; LS.set('c_done', state.done); dayOp({ type: 'habits', list }); renderToday(); renderHabitGrid(); } } }, el('span', { class: 'box' }, on ? '✓' : '○'), h));
  }
  $('#habit-progress').style.width=(100*state.habits.filter(h=>done.has(h)).length/(state.habits.length||1))+'%';
  $('#habit-count').textContent = state.habits.length ? `${state.habits.filter((x) => done.has(x)).length}/${state.habits.length}` : '';
  renderDay(); renderSchedule(); renderTodaySport();
}
function renderDay() {
  bookDate();
  const oldTask=$('#tasks input'),oldNote=$('#notes input');
  const text = state.dayText || ''; const tasks = sectionItems(text, TASKS_RE, true); const notes = sectionItems(text, NOTES_RE, false);
  const tb = $('#tasks'); for(const child of [...tb.children])if(child!==oldTask?.parentElement)child.remove();
  for (const t of tasks) tb.append(el('button', { type:'button','aria-pressed':String(t.done),class: 'task' + (t.done ? ' done' : ''), on: { click: () => dayOp({ type: 'taskToggle', text: t.text, done: !t.done }) } }, el('b', {}, t.done ? '☑' : '☐'), el('span', {}, t.text)));
  if (!tasks.length) tb.append(el('p', { class: 'muted' }, 'Задач пока нет.'));
  $('#task-count').textContent=tasks.length?tasks.filter(t=>t.done).length+' из '+tasks.length:'';
  if(!oldTask)tb.prepend(inputRow('Новая задача',v=>dayOp({type:'task',text:v})));
  const nb = $('#notes'); for(const child of [...nb.children])if(child!==oldNote?.parentElement)child.remove();
  for (const n of notes) nb.append(el('div', { class: 'item' }, n, el('button',{class:'link-note',on:{click:()=>newThought(n)}},'В идеи →')));
  if (!notes.length) nb.append(el('p', { class: 'muted' }, 'Заметок пока нет.'));
  if(!oldNote)nb.prepend(inputRow('Мысль, событие, идея…', (v) => dayOp({ type: 'note', text: v })));
}
let schedAll = false;
function renderSchedule() {
  const box = $('#schedule'); const s = state.sched; if (!s) { box.replaceChildren(noData()); return; }
  const now = new Date(); const wd = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][now.getDay()]; const list = s.weekend.includes(wd) && s.rest.length ? s.rest : s.work;
  const mins = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; }; const cur = now.getHours() * 60 + now.getMinutes();
  const rows = list.map((r) => { let a = mins(r.start), b = mins(r.end); if (b != null && a != null && b < a) b += 1440; const c = cur < a && cur + 1440 <= (b || 0) ? cur + 1440 : cur;
    const cls = a != null && b != null && c >= a && c < b ? 'now' : b != null && c >= b ? 'past' : ''; return el('div', { class: 'sched ' + cls }, el('b', {}, `${r.start}–${r.end}`), el('span', {}, (cls === 'now' ? '▶ ' : '') + r.name)); });
  let i0 = rows.findIndex((r) => !r.classList.contains('past')); if (i0 < 0) i0 = rows.length; const from = Math.max(0, i0 - 1);
  const short = rows.slice(from, from + 6); box.replaceChildren(...(schedAll ? rows : short));
  if (rows.length > short.length) box.append(el('button', { class: 'ghost', type: 'button', style: 'margin-top:8px', on: { click: () => { schedAll = !schedAll; renderSchedule(); } } }, schedAll ? 'Свернуть' : 'Весь день'));
  if (!list.length) box.replaceChildren(el('p', { class: 'muted' }, 'Расписания пока нет: добавьте его в разделе «Настройки».'));
}
function renderTodaySport() {
  const box = $('#today-sport'); const today = iso(new Date()); const t = (state.sport?.list || []).filter((x) => x.day === today);
  box.replaceChildren(...t.map((x) => el('div', { class: 'item' }, sportLine(x))));
  if (!t.length) box.append(el('p', { class: 'muted' }, 'Сегодня тренировок ещё не было.'));
  box.append(el('button', { class: 'ghost', type: 'button', on: { click: () => show('sport') } }, '＋ Тренировка'));
}
const sportLine = (x) => `${(SPORTS.find((s) => s[0] === x.sport) || ['', x.sport])[1]}${x.km ? ' · ' + x.km + ' км' : ''}${x.m ? ' · ' + x.m + ' м' : ''}${x.min ? ' · ' + x.min + ' мин' : ''}${x.feeling ? ' · самочувствие ' + x.feeling : ''}`;
function renderHabitGrid() {
  const g = $('#habit-grid'); if (!state.habits.length) { g.textContent = 'Нет привычек.'; return; }
  const days = last(14); const t = el('table'); const hr = el('tr', {}, el('th', {}, ''));
  days.forEach((d) => hr.append(el('th', { class: 'muted', style: 'font-size:11px;text-align:center' }, String(d.getDate())))); hr.append(el('th', { class: 'n' }, '%')); t.append(hr);
  for (const h of state.habits) { const tr = el('tr', {}, el('td', { style: 'font-size:13px' }, h)); let n = 0;
    for (const d of days) { const on = (state.done[iso(d)] || []).includes(h); if (on) n++; tr.append(el('td', { style: 'text-align:center;padding:2px' }, el('span', { class: 'dot' + (on ? ' on' : '') }))); }
    tr.append(el('td', { class: 'n' }, Math.round(n / days.length * 100) + '%')); t.append(tr); }
  g.replaceChildren(el('div', { style: 'overflow-x:auto' }, t));
}


