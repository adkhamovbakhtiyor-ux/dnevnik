'use strict';
// ===== Спорт =====
async function loadSport() {
  const hub = await readNote(P.sportHub); const fm = hub ? splitFM(hub.text).fm : null;
  const list = (await readFolder(P.trainings, {}, (text, p) => { const x = splitFM(text).fm;
    return { path: p, name: p.split('/').pop().replace(/\.md$/, ''), day: fmVal(x, 'day'), sport: fmVal(x, 'sport'), km: num(fmVal(x, 'km')), m: num(fmVal(x, 'm')), min: num(fmVal(x, 'min')), feeling: fmVal(x, 'feeling') }; })).filter((x) => x.day);
  for (const op of queue.all()) if (op.type === 'training') list.push({ name: op.date + ' ' + op.sport, day: op.date, sport: op.sport, km: num(op.km), m: num(op.m), min: num(op.min), feeling: op.feeling });
  state.sport = { goals: { run: num(fmVal(fm, 'goal_run_km_week')), swim: num(fmVal(fm, 'goal_swim_m_week')), gym: num(fmVal(fm, 'goal_gym_week')) }, list: list.sort((a, b) => b.day.localeCompare(a.day)) };
  LS.set('c_sport', state.sport);
}
function renderSportForm() {
  let sport = 'бег'; const box = $('#sport-form');
  const date = el('input', { type: 'date', value: iso(new Date()) }); const km = el('input', { type: 'number', step: 'any', placeholder: 'Дистанция, км' }); const mm = el('input', { type: 'number', placeholder: 'Дистанция, м' });
  const min = el('input', { type: 'number', placeholder: 'Минут' }); const feel = el('select'); feel.append(el('option', { value: '' }, 'Самочувствие')); for (let i = 10; i >= 1; i--) feel.append(el('option', { value: String(i) }, String(i)));
  const note = el('input', { placeholder: 'Как прошло' }); const exBox = el('div'); const exRow = () => exBox.append(el('div', { class: 'row', style: 'flex-wrap:nowrap;margin-top:6px' }, el('input', { placeholder: 'Упражнение' }), el('input', { placeholder: '3×10', style: 'max-width:90px' }), el('input', { placeholder: 'кг', style: 'max-width:70px' })));
  const addEx = el('button', { class: 'ghost', type: 'button', style: 'margin-top:6px', on: { click: exRow } }, '＋ упражнение');
  const seg = el('div', { class: 'seg', style: 'margin-bottom:8px' }); const fields = el('div');
  const draw = () => { seg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.s === sport)); fields.replaceChildren(el('div', { class: 'grid2' }, date, sport === 'бег' ? km : sport === 'плавание' ? mm : min), el('div', { class: 'grid2', style: 'margin-top:8px' }, sport === 'зал' ? feel : min, sport === 'зал' ? note : feel), sport === 'зал' ? el('div', {}, exBox, addEx) : el('div', { style: 'margin-top:8px' }, note)); if (sport === 'зал' && !exBox.children.length) exRow(); };
  for (const [k, l] of SPORTS) seg.append(el('button', { type: 'button', 'data-s': k, on: { click: () => { sport = k; draw(); } } }, l));
  const save = el('button', { type: 'button', style: 'margin-top:10px', on: { click: () => {
    const ex = [...exBox.children].map((r) => [...r.querySelectorAll('input')].map((i) => i.value.trim()));
    const op = { type: 'training', date: date.value || iso(new Date()), sport, km: sport === 'бег' ? km.value : '', m: sport === 'плавание' ? mm.value : '', min: min.value, feeling: feel.value, note: note.value.trim(), ex: sport === 'зал' ? ex : [] };
    if (!op.min && !op.km && !op.m && !ex.some((r) => r[0])) { toast('Впишите дистанцию, время или упражнения'); return; }
    push(op); (state.sport ||= { goals: {}, list: [] }).list.unshift({ name: '', day: op.date, sport, km: num(op.km), m: num(op.m), min: num(op.min), feeling: op.feeling }); LS.set('c_sport', state.sport);
    [km, mm, min, note].forEach((i) => (i.value = '')); feel.value = ''; exBox.replaceChildren(); draw(); renderSport(); renderTodaySport(); toast('Тренировка записана');
  } } }, 'Записать');
  draw(); box.replaceChildren(seg, fields, save);
}
function renderSport() {
  const s = state.sport; if (!s) { $('#sport-goals').replaceChildren(noData()); return; }
  const wk = iso(monday(new Date())); const thisWeek = s.list.filter((x) => x.day >= wk);
  const run = thisWeek.filter((x) => x.sport === 'бег').reduce((a, x) => a + x.km, 0), swim = thisWeek.filter((x) => x.sport === 'плавание').reduce((a, x) => a + x.m, 0), gym = thisWeek.filter((x) => x.sport === 'зал').length;
  const goal = (name, v, g, unit) => el('div', { style: 'margin:8px 0' }, el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', {}, name), el('span', { class: 'muted' }, `${Math.round(v * 10) / 10}${g ? ' из ' + g : ''} ${unit}`)), el('div', { class: 'bar' }, el('i', { style: `width:${g ? Math.min(100, v / g * 100) : 0}%;background:var(--acc2)` })));
  $('#sport-goals').replaceChildren(goal('🏃 Бег', run, s.goals.run, 'км'), goal('🏊 Плавание', swim, s.goals.swim, 'м'), goal('🏋️ Зал', gym, s.goals.gym, 'раз'), el('p', { class: 'muted' }, 'Цели меняются в разделе «Настройки» или в Obsidian (заметка «Спорт»).'));
  const weeks = []; for (let i = 7; i >= 0; i--) { const d = monday(new Date()); d.setDate(d.getDate() - 7 * i); weeks.push(iso(d)); }
  const inWeek = (x, w, j) => x.day >= w && (j === 7 || x.day < weeks[j + 1]); const lbl = weeks.map((w) => w.slice(8) + '.' + w.slice(5, 7));
  const series = (fn) => weeks.map((w, j) => s.list.filter((x) => inWeek(x, w, j)).reduce((a, x) => a + fn(x), 0));
  const r = series((x) => x.sport === 'бег' ? x.km : 0), sw = series((x) => x.sport === 'плавание' ? x.m : 0), g = series((x) => x.sport === 'зал' ? 1 : 0), mins = series((x) => x.min);
  $('#sport-growth').replaceChildren(el('div', { class: 'muted' }, 'Бег, км'), cols(r, lbl, '', (v) => String(Math.round(v * 10) / 10)), el('div', { class: 'muted', style: 'margin-top:8px' }, 'Плавание, м'), cols(sw, lbl), el('div', { class: 'muted', style: 'margin-top:8px' }, 'Зал, раз'), cols(g, lbl), el('div', { class: 'muted', style: 'margin-top:8px' }, 'Всего минут'), cols(mins, lbl));
  const lb = $('#sport-list'); lb.replaceChildren(...s.list.slice(0, 20).map((x) => el('div', { class: 'item' }, el('span', { class: 'muted' }, x.day.slice(8) + '.' + x.day.slice(5, 7) + '  '), sportLine(x))));
  if (!s.list.length) lb.append(el('p', { class: 'muted' }, 'Тренировок пока нет.'));
}
