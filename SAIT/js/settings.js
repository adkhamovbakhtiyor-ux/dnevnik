'use strict';
// ===== Настройки: правятся здесь и записываются в те же заметки Obsidian =====
const WD = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
const toMin = (t) => { const m = /(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
function duration(a, b) {
  let x = toMin(a), y = toMin(b); if (x == null || y == null) return '';
  if (y <= x) y += 1440; const d = y - x, h = Math.floor(d / 60), m = d % 60;
  return h && m ? `${h} ч ${m} мин` : h ? `${h} ч` : `${m} мин`;
}

// Список строк с полями, удалением и порядком. fields: [{ph, type, width, options}]
function rowsEditor(rows, fields, addLabel) {
  const box = el('div');
  const addRow = (vals = []) => {
    const inputs = fields.map((f, i) => {
      const inp = f.options ? el('select') : el('input', { type: f.type || 'text', placeholder: f.ph || '' });
      if (f.options) f.options.forEach((o) => inp.append(el('option', { value: o }, o)));
      if (f.width) inp.style.maxWidth = f.width; if (f.full) inp.style.flex = '1 1 100%'; else if (f.width) inp.style.flex = '1 1 ' + f.width; inp.value = vals[i] ?? (f.options ? f.options[0] : ''); return inp;
    });
    const row = el('div', { class: 'row', style: fields.some((f) => f.full) ? 'flex-wrap:wrap;margin-top:6px;padding-top:6px;border-top:1px solid var(--line, #e5e0d8)' : 'flex-wrap:nowrap;margin-top:6px' }, ...inputs,
      el('button', { class: 'ghost icon', type: 'button', title: 'Выше', on: { click: () => row.previousElementSibling && box.insertBefore(row, row.previousElementSibling) } }, '↑'),
      el('button', { class: 'ghost icon', type: 'button', title: 'Удалить', on: { click: () => row.remove() } }, '✕'));
    row.inputs = inputs; box.append(row);
  };
  rows.forEach(addRow);
  const wrap = el('div', {}, box, el('button', { class: 'ghost', type: 'button', style: 'margin-top:6px', on: { click: () => addRow() } }, '＋ ' + addLabel));
  wrap.values = () => [...box.children].map((r) => r.inputs.map((i) => i.value.trim())).filter((v) => v[0]);
  return wrap;
}
const settingCard = (id, title, note, ...kids) => el('details', { class: 'card', id }, el('summary', {}, el('b', {}, title)), el('p', { class: 'muted' }, note), ...kids);
const saveBtn = (fn) => el('button', { type: 'button', style: 'margin-top:10px', on: { click: fn } }, 'Сохранить');
function saveSettings(op, msg) { push({ type: 'set', ...op }); toast(msg + ' Сохранено в Obsidian'); renderAll(); }

function renderSettings() {
  const box = $('#settings'); if (!box) return;
  const open = new Set([...box.querySelectorAll('details[open]')].map((d) => d.id));
  box.replaceChildren();

  // Привычки → «Дисциплина», свойство habits
  const hab = rowsEditor(state.habits.map((h) => [h]), [{ ph: 'Привычка' }], 'привычка');
  box.append(settingCard('set-habits', 'Привычки', 'Заметка «Дисциплина», свойство habits.', hab, saveBtn(() => {
    const list = hab.values().map((v) => v[0]); state.habits = list; LS.set('c_habits', list);
    saveSettings({ path: P.hub, lists: { habits: list } }, 'Привычки:');
  })));

  // Распорядок → таблицы «Будни» и «Выходные», свойство weekend
  const s = state.sched || { weekend: ['вс'], work: [], rest: [] };
  const tf = [{ ph: 'Дело', full: true }, { type: 'time', width: '120px' }, { type: 'time', width: '120px' }];
  const work = rowsEditor(s.work.map((r) => [r.name, r.start, r.end]), tf, 'дело');
  const rest = rowsEditor(s.rest.map((r) => [r.name, r.start, r.end]), tf, 'дело');
  const days = new Set(s.weekend);
  const dayBtns = el('div', { class: 'seg', style: 'margin:6px 0 10px' }, ...WD.map((d) => { const b = el('button', { type: 'button', class: days.has(d) ? 'on' : '' }, d); b.addEventListener('click', () => { days.has(d) ? days.delete(d) : days.add(d); b.classList.toggle('on'); }); return b; }));
  const tbl = (ed) => { const v = ed.values(); const s0 = toMin(v[0] && v[0][1]) ?? 0; const k = (x) => ((toMin(x[1]) ?? 0) - s0 + 1440) % 1440; return v.sort((a, b) => k(a) - k(b)).map((x, i) => [i + 1, x[0], x[1], x[2], duration(x[1], x[2])]); };
  box.append(settingCard('set-sched', 'Распорядок', 'Заметка «Распорядок». Дела выстраиваются по времени от первого дела дня, длительность считается сама.',
    el('div', { class: 'muted' }, 'Выходные дни'), dayBtns, el('b', {}, 'Будни'), work, el('b', { style: 'display:block;margin-top:12px' }, 'Выходные'), rest,
    saveBtn(() => {
      const header = ['№', 'Дело', 'Начало', 'Конец', 'Длительность']; const w = tbl(work), r = tbl(rest); const weekend = WD.filter((d) => days.has(d));
      const toRows = (t) => t.map((x) => ({ name: x[1], start: x[2], end: x[3] }));
      state.sched = { weekend, work: toRows(w), rest: toRows(r) }; LS.set('c_sched', state.sched);
      saveSettings({ path: P.schedule, lists: { weekend }, tables: [{ section: 'Будни', header, rows: w }, { section: 'Выходные', header, rows: r }] }, 'Распорядок:');
    })));

  // Финансы → «Бюджет»: курс, бюджеты, категории
  const f = state.fin || { rate: 12000, budgets: [], cats: [], incomeCats: [] };
  const rate = el('input', { type: 'number', value: String(f.rate || '') });
  const fd = f.fund || {}; const ROUNDS = [['1', 'без округления'], ['100', 'до 100 сум'], ['500', 'до 500 сум'], ['1000', 'до 1 000 сум'], ['10000', 'до 10 000 сум']];
  const round = el('select'); ROUNDS.forEach(([v, l]) => round.append(el('option', { value: v }, l))); round.value = String(f.round || 1); if (!round.value) { round.append(el('option', { value: String(f.round) }, 'до ' + f.round)); round.value = String(f.round); }
  const fGoal = el('input', { type: 'text', inputmode: 'decimal', value: String(fd.goal || ''), placeholder: 'Цель' }), fNow = el('input', { type: 'text', inputmode: 'decimal', value: String(fd.now || ''), placeholder: 'Уже есть' });
  const fCur = el('select'); ['сум', 'USD'].forEach((c) => fCur.append(el('option', { value: c }, c))); fCur.value = fd.cur || 'сум';
  const fPct = el('input', { type: 'number', step: 'any', value: String(fd.percent || ''), placeholder: '% от дохода' });
  const bud = rowsEditor(f.budgets.map((b) => [b.name, b.cats.join(', '), b.limit ? String(b.limit) : '', b.cur]), [{ ph: 'Бюджет', full: true }, { ph: 'Категории через запятую', full: true }, { ph: 'Лимит', type: 'text', width: '140px' }, { options: ['сум', 'USD'], width: '90px' }], 'бюджет');
  const cats = rowsEditor(f.cats.map((c) => [c]), [{ ph: 'Категория расходов' }], 'категория');
  const icats = rowsEditor(f.incomeCats.map((c) => [c]), [{ ph: 'Категория доходов' }], 'категория');
  box.append(settingCard('set-budgets', 'Финансы: курс, округление, фонд, бюджеты', 'Заметка «Бюджет»: свойства вверху, таблица «Бюджеты на месяц», списки категорий.',
    el('label', {}, 'Курс: сум за 1 $'), rate, el('label', {}, 'Округлять расчётные суммы (фонд, итоги, прогнозы)'), round,
    el('b', { style: 'display:block;margin-top:12px' }, 'Фонд'), el('div', { class: 'grid2' }, fGoal, fNow), el('div', { class: 'grid2', style: 'margin-top:8px' }, fCur, fPct), el('b', { style: 'display:block;margin-top:12px' }, 'Бюджеты на месяц'), bud,
    el('b', { style: 'display:block;margin-top:12px' }, 'Категории расходов'), cats, el('b', { style: 'display:block;margin-top:12px' }, 'Категории доходов'), icats,
    saveBtn(() => {
      const b = bud.values(); const c = cats.values().map((v) => v[0]); const ic = icats.values().map((v) => v[0]); const r = num(rate.value) || 12000; const rs = num(round.value) || 1; const fund = { goal: num(fGoal.value), now: num(fNow.value), cur: fCur.value, percent: num(fPct.value) };
      if (state.fin) { Object.assign(state.fin, { rate: r, round: rs, fund, cats: c, incomeCats: ic, budgets: b.map((v) => ({ name: v[0], cats: v[1].split(',').map((x) => x.trim()).filter(Boolean), limit: num(v[2]), cur: curOf(v[3]) })) }); LS.set('c_fin', state.fin); }
      saveSettings({ path: P.budget, fm: { usd_rate: r, round_step: rs, fund_goal: fund.goal, fund_now: fund.now, fund_currency: fund.cur, fund_percent: fund.percent }, lists: { categories: c, income_categories: ic }, tables: [{ header: ['Бюджет', 'Категории', 'Лимит в месяц', 'Валюта'], rows: b.map((v) => [v[0], v[1], num(v[2]), v[3]]) }] }, 'Бюджеты:');
    })));

  // Спорт → «Спорт», недельные цели
  const g = (state.sport && state.sport.goals) || {};
  const run = el('input', { type: 'number', step: 'any', value: String(g.run || '') }), swim = el('input', { type: 'number', value: String(g.swim || '') }), gym = el('input', { type: 'number', value: String(g.gym || '') });
  const plan = (state.sport && state.sport.plan) || {}; const planInputs = WD.map((d) => el('input', { value: plan[d] || '', placeholder: 'отдых', 'aria-label': 'Тренировка: ' + d }));
  box.append(settingCard('set-sport', 'Спорт: план и цели на неделю', 'Заметка «Спорт»: таблица «План недели» и свойства goal_….',
    el('b', {}, 'План недели'), ...WD.map((d, i) => el('label', { class: 'plan-day' }, d, planInputs[i])), el('b', { style: 'display:block;margin-top:12px' }, 'Цели на неделю'),
    el('label', {}, 'Бег, км'), run, el('label', {}, 'Плавание, м'), swim, el('label', {}, 'Зал, раз'), gym,
    saveBtn(() => {
      const goals = { run: num(run.value), swim: num(swim.value), gym: num(gym.value) };
      const rows = WD.map((d, i) => [d, planInputs[i].value.trim()]);
      Object.assign(state.sport ||= { list: [] }, { goals, plan: Object.fromEntries(rows) }); LS.set('c_sport', state.sport);
      saveSettings({ path: P.sportHub, fm: { goal_run_km_week: goals.run, goal_swim_m_week: goals.swim, goal_gym_week: goals.gym }, tables: [{ section: 'План недели', header: PLAN_DAYS, rows }] }, 'Спорт:');
    })));

  for (const id of open) { const d = document.getElementById(id); if (d) d.open = true; }
}
