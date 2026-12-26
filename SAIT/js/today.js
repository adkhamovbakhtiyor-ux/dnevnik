'use strict';
// ===== Сегодня =====
const WINDOW = 30; // сколько прошлых дней держим для трекера и статистики
async function loadDays() {
  const hub = await readNote(P.hub); if (hub) { state.habits = fmList(splitFM(hub.text).fm, 'habits'); LS.set('c_habits', state.habits); }
  const days = last(WINDOW); const today = iso(new Date()), from = iso(days[0]);
  const dayOf = (p) => { const d = parseDate(p.split('/').pop().replace(/\.md$/i, '')); return d ? iso(d) : ''; };
  const notes = await readFolder(P.daily, { only: (p) => dayOf(p) >= from }, (text, p) => ({ day: dayOf(p), done: fmList(splitFM(text).fm, 'habits_done'), text }));
  const texts = {}; for (const n of notes) texts[n.day] = n.text;
  if (!(today in texts)) texts[today] = await dailyFromTemplate(days[days.length - 1]);
  for (const o of queue.all()) if (dayEdit(o) && o.date >= from) texts[o.date] ??= '';
  state.done = {}; state.days = {}; for (const d of days) state.done[iso(d)] = [];
  for (const [day, raw] of Object.entries(texts)) {
    const text = pendingFor(day, raw); state.days[day] = dayInfo(text);
    if (day <= today) state.done[day] = fmList(splitFM(text).fm, 'habits_done'); if (day === today) state.dayText = text;
  }
  saveDays(); LS.set('c_day', state.dayText);
}
async function loadSchedule() {
  const f = await readNote(P.schedule); if (!f) return;
  const { fm, body } = splitFM(f.text); const part = (name) => { const m = body.split(/^## /m).find((x) => x.startsWith(name)); const t = m ? tables(m)[0] : null; return t ? t.rows.map((r) => ({ name: r[1], start: r[2], end: r[3] })).filter((r) => /\d/.test(r.start)) : []; };
  state.sched = { weekend: fmList(fm, 'weekend'), work: part('Будни'), rest: part('Выходные') }; LS.set('c_sched', state.sched);
}
// Строка ввода остаётся на месте при перерисовке, чтобы не терялся начатый текст
function listWithInput(box, items, ph, onAdd) {
  const old = box.querySelector('input')?.parentElement;
  for (const child of [...box.children]) if (child !== old) child.remove();
  if (!old) box.append(inputRow(ph, onAdd));
  box.prepend(...items);
}
// Поле новой задачи: по умолчанию на сегодня, можно выбрать завтра или любой день
function taskForm(after) {
  const text = el('input', { placeholder: 'Новая задача', 'aria-label': 'Новая задача', autocomplete: 'off' });
  const date = el('input', { type: 'date', 'aria-label': 'День задачи', hidden: '' });
  const plus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const pick = chips(['Сегодня', 'Завтра', 'Другой день'], 'Сегодня', (v) => { date.hidden = v !== 'Другой день'; if (!date.hidden) { date.min = plus(0); date.value ||= plus(2); } });
  return el('form', { class: 'task-form', on: { submit: (e) => {
    e.preventDefault(); const v = text.value.trim(); if (!v) { text.focus(); return; }
    const day = pick.value === 'Сегодня' ? plus(0) : pick.value === 'Завтра' ? plus(1) : date.value; if (!day || day < plus(0)) { toast('Выберите день'); return; }
    dayOp({ type: 'task', text: v }, day); text.value = ''; pick.children[0].click();
    if (after) after(); toast(day === plus(0) ? 'Задача записана' : 'Задача записана на ' + fmtDate(parseDate(day), 'D MMMM'));
  } } }, el('div', { class: 'row line' }, text, el('button', {}, 'Добавить')), pick, date);
}
const taskRow = (t, date, label) => el('button', { type: 'button', 'aria-pressed': String(t.done), class: 'task' + (t.done ? ' done' : ''), on: { click: () => dayOp({ type: 'taskToggle', text: t.text, done: !t.done }, date) } }, el('span', { class: 'tick' }), el('span', {}, t.text, ...(label ? [el('small', {}, label)] : [])));
function renderToday() {
  const today = iso(new Date()); const text = state.dayText || ''; const tasks = sectionItems(text, TASKS_RE, true), notes = sectionItems(text, NOTES_RE, false);
  $('#task-count').textContent = tasks.length ? `${tasks.filter((t) => t.done).length} из ${tasks.length}` : '';
  $('#tasks').replaceChildren(...tasks.map((t) => taskRow(t, today)));
  if (!tasks.length) $('#tasks').append(el('p', { class: 'muted' }, 'На сегодня задач нет.'));
  // невыполненное за последнюю неделю и задачи на следующие дни
  const week = iso(last(8)[0]); const open = Object.keys(state.days).sort().flatMap((d) => state.days[d].tasks.filter((t) => !t.done).map((t) => ({ d, t })));
  const fill = (id, title, rows) => { const box = $(id); box.hidden = !rows.length; box.replaceChildren(el('summary', {}, `${title}: ${rows.length}`), ...rows.map(({ d, t }) => taskRow(t, d, fmtDate(parseDate(d), 'dddd, D MMMM')))); };
  fill('#tasks-late', 'Не сделано раньше', open.filter((x) => x.d < today && x.d >= week)); fill('#tasks-next', 'На другие дни', open.filter((x) => x.d > today));
  const done = state.habits.filter((h) => habitDone(h, today)).length;
  $('#habit-line').textContent = state.habits.length ? `Отмечено ${done} из ${state.habits.length}` : 'Привычек пока нет';
  $('#habit-bar').style.width = state.habits.length ? done / state.habits.length * 100 + '%' : 0;
  listWithInput($('#notes'), notes.map((n) => el('div', { class: 'item' }, n)), 'Что запомнилось', (v) => dayOp({ type: 'note', text: v }));
  renderSchedule();
}
const DAY_KEYS = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
// Дела вчера, сегодня и завтра с точным временем: дело, которое идёт через полночь, видно и ночью, и утром
function dayPlan(now = Date.now()) {
  const s = state.sched; const items = []; let today = [];
  if (s) for (const shift of [-1, 0, 1]) {
    const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + shift);
    const list = s.weekend.includes(DAY_KEYS[d.getDay()]) && s.rest.length ? s.rest : s.work;
    const at = (min) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, min).getTime();
    const rows = list.map((r) => { const a = toMin(r.start); let b = toMin(r.end); if (a == null || b == null) return null; if (b <= a) b += 1440; return { ...r, a: at(a), b: at(b) }; }).filter(Boolean);
    if (!shift) today = rows; items.push(...rows);
  }
  items.sort((x, y) => x.a - y.a);
  return { items, today, current: items.filter((r) => r.a <= now && now < r.b).pop(), next: items.find((r) => r.a > now), rest: !!s && s.rest.length > 0 && s.weekend.includes(DAY_KEYS[new Date(now).getDay()]) };
}
function renderSchedule() {
  const box = $('#schedule'); if (!state.sched) { box.replaceChildren(noData()); return; }
  const now = Date.now(); const { today, current, next, rest } = dayPlan(now);
  const line = (label, name, time) => el('div', { class: 'next-line' }, el('small', {}, label), el('b', {}, name), el('span', {}, time));
  $('#now-next').replaceChildren(line('Сейчас', current ? current.name : 'Свободное время', current ? 'до ' + current.end : ''), ...(next ? [line('Дальше', next.name, 'в ' + next.start)] : []));
  $('#day-kind').textContent = rest ? 'Выходной' : 'Будний день';
  box.replaceChildren(...today.map((r) => el('div', { class: 'sched' + (r === current ? ' now' : now >= r.b ? ' past' : '') }, el('b', {}, `${r.start}–${r.end}`), el('span', {}, r.name))));
  if (!today.length) box.append(el('p', { class: 'muted' }, 'Расписания пока нет: добавьте его в разделе «Настройки».'));
}
setInterval(() => { if (!document.hidden) renderSchedule(); }, 60000);
