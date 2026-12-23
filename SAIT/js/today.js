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
  const d = new Date(); const key = iso(d); const done = new Set(state.done[key] || []); const box = $('#habits'); box.replaceChildren();
  if (!state.habits.length) box.append(noData());
  for (const h of state.habits) {
    const on = done.has(h);
    box.append(el('button', { type: 'button', 'aria-pressed': String(on), class: 'habit' + (on ? ' on' : ''), on: { click: () => { on ? done.delete(h) : done.add(h); const list = state.habits.filter((x) => done.has(x)); state.done[key] = list; LS.set('c_done', state.done); dayOp({ type: 'habits', list }); renderToday(); renderHabitGrid(); } } }, el('span', { class: 'tick' }), el('span', {}, h)));
  }
  $('#habit-count').textContent = state.habits.length ? `${state.habits.filter((x) => done.has(x)).length} из ${state.habits.length}` : '';
  renderDay(); renderSchedule();
}
const MOODS = ['Плохо', 'Так себе', 'Нормально', 'Хорошо', 'Отлично'];
// Строка ввода остаётся на месте при перерисовке, чтобы не терялся начатый текст
function listWithInput(box, items, ph, onAdd) {
  const old = box.querySelector('input')?.parentElement;
  for (const child of [...box.children]) if (child !== old) child.remove();
  if (!old) box.append(inputRow(ph, onAdd));
  box.prepend(...items);
}
function renderDay() {
  const text = state.dayText || ''; const tasks = sectionItems(text, TASKS_RE, true); const notes = sectionItems(text, NOTES_RE, false);
  $('#task-count').textContent = tasks.length ? `${tasks.filter((t) => t.done).length} из ${tasks.length}` : '';
  listWithInput($('#tasks'), tasks.map((t) => el('button', { type: 'button', 'aria-pressed': String(t.done), class: 'task' + (t.done ? ' done' : ''), on: { click: () => dayOp({ type: 'taskToggle', text: t.text, done: !t.done }) } }, el('span', { class: 'tick' }), el('span', {}, t.text))), 'Новая задача', (v) => dayOp({ type: 'task', text: v }));
  $('#mood').replaceChildren(el('div', {}, 'Как прошёл день?'), chips(MOODS, fmVal(splitFM(text).fm, 'mood'), (value) => dayOp({ type: 'mood', value })));
  listWithInput($('#notes'), notes.map((n) => el('div', { class: 'item' }, n)), 'Что запомнилось сегодня', (v) => dayOp({ type: 'note', text: v }));
}
const DAY_KEYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
function renderSchedule() {
  const box = $('#schedule'), nowBox = $('#now'); const s = state.sched; nowBox.replaceChildren(); if (!s) { box.replaceChildren(noData()); return; }
  const now = new Date(); const cur = now.getHours() * 60 + now.getMinutes();
  const kind = (shift) => s.weekend.includes(DAY_KEYS[(now.getDay() + shift + 7) % 7]) && s.rest.length ? s.rest : s.work;
  // дело, которое идёт через полночь, утром ещё относится ко вчерашнему дню
  const span = (r) => { const a = toMin(r.start); let b = toMin(r.end); if (a != null && b != null && b <= a) b += 1440; return [a, b]; };
  const list = kind(0), over = kind(-1).find((r) => { const [a, b] = span(r); return a != null && b != null && cur + 1440 >= a && cur + 1440 < b; });
  const active = (r) => { const [a, b] = span(r); return a != null && b != null && cur >= a && cur < b; };
  const current = list.find(active) || over, next = list.find((r) => toMin(r.start) > cur);
  $('#day-kind').textContent = list === s.rest ? 'Выходной' : 'Будний день';
  box.replaceChildren(...list.map((r) => { const on = active(r); const [, b] = span(r); return el('div', { class: 'sched' + (on ? ' now' : b != null && cur >= b ? ' past' : '') }, el('b', {}, `${r.start}–${r.end}`), el('span', {}, r.name)); }));
  if (!list.length) { box.replaceChildren(el('p', { class: 'muted' }, 'Расписания пока нет: добавьте его в разделе «Настройки».')); return; }
  nowBox.append(...(current ? [el('strong', {}, `Сейчас: ${current.name} до ${current.end}`)] : [el('strong', {}, 'Сейчас свободное время')]), el('div', {}, next ? `Дальше: ${next.name} в ${next.start}` : 'На сегодня больше дел нет'));
}
setInterval(() => { if (!document.hidden) renderSchedule(); }, 60000);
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


