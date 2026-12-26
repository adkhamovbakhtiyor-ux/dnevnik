'use strict';
// ===== Статистика: только итоги, ввода здесь нет =====
const statRow = (name, value, part) => el('div', { class: 'stat' }, el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', {}, name), el('span', { class: 'muted' }, value)), el('div', { class: 'bar' }, el('i', { style: `width:${Math.min(100, part * 100).toFixed(1)}%` })));

function renderStats() {
  const today = iso(new Date()); const days = last(WINDOW).map(iso);
  // Считаем с первого дня, когда появились отметки, чтобы пустые дни до начала не портили итог
  const first = days.find((d) => (state.done[d] || []).length); const used = first ? days.filter((d) => d >= first) : [];
  const since = first ? `С ${fmtDate(parseDate(first), 'D MMMM')}, дней: ${used.length}` : '';
  const habits = state.habits.map((h) => ({ h, n: used.filter((d) => habitDone(h, d)).length })).sort((a, b) => b.n - a.n);
  $('#stat-habits').replaceChildren(...(used.length && habits.length ? [el('p', { class: 'muted' }, since), ...habits.map(({ h, n }) => statRow(h, `${n} из ${used.length}`, n / used.length))] : [el('p', { class: 'muted' }, 'Итоги появятся, когда вы отметите привычки в «Трекере».')]));

  const tasks = days.flatMap((d) => (state.days[d] || { tasks: [] }).tasks); const done = tasks.filter((t) => t.done).length;
  $('#stat-tasks').replaceChildren(tasks.length ? statRow('Сделано', `${done} из ${tasks.length}`, done / tasks.length) : el('p', { class: 'muted' }, 'Задач за последние 30 дней не было.'));

  const moods = days.map((d) => (state.days[d] || {}).mood).filter(Boolean);
  $('#stat-mood').replaceChildren(...(moods.length ? [...MOODS].reverse().map((m) => [m, moods.filter((x) => x === m).length]).filter((x) => x[1]).map(([m, n]) => statRow(m, `дней: ${n}`, n / moods.length)) : [el('p', { class: 'muted' }, 'Настроение отмечается в «Трекере».')]));

  const goals = state.goals;
  $('#stat-goals').replaceChildren(...(!goals ? [noData()] : goals.length ? goals.map((g) => statRow(g.name, `${g.progress}%${g.steps ? ` · шагов ${g.stepsDone} из ${g.steps}` : ''}${g.deadline && g.deadline < today ? ' · срок прошёл' : ''}`, g.progress / 100)) : [el('p', { class: 'muted' }, 'Открытых целей нет.')]));
}
