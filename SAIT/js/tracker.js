'use strict';
// ===== Трекер: привычки по дням, отметка нажатием =====
const MOODS = ['Плохо', 'Так себе', 'Нормально', 'Хорошо', 'Отлично'];
// Привычка про спорт отмечается сама, когда записана тренировка
const isSportHabit = (h) => /спорт|трениров/i.test(h);
const trainedOn = (day) => !!state.sport && state.sport.list.some((x) => x.day === day);
const habitDone = (h, day) => (state.done[day] || []).includes(h);
let trackerBack = 0; // на сколько дней назад сдвинута сетка
const narrow = matchMedia('(max-width:899px)');

function renderTracker() {
  const box = $('#habit-grid'), today = iso(new Date());
  $('#mood').replaceChildren(chips(MOODS, (state.days[today] || {}).mood, (value) => dayOp({ type: 'mood', value })));
  $('#habit-count').textContent = state.habits.length ? `Сегодня ${state.habits.filter((h) => habitDone(h, today)).length} из ${state.habits.length}` : '';
  if (!state.habits.length) { box.replaceChildren(LS.get('tok', null) ? el('p', { class: 'muted' }, 'Добавьте привычки в разделе «Настройки».') : noData()); return; }
  const size = narrow.matches ? 7 : 14; trackerBack = Math.min(trackerBack, WINDOW - size);
  const days = last(WINDOW).slice(WINDOW - size - trackerBack, WINDOW - trackerBack);
  $('#grid-later').disabled = !trackerBack; $('#grid-earlier').disabled = trackerBack >= WINDOW - size;
  $('#grid-range').textContent = days[0].getMonth() === days[size - 1].getMonth() ? `${days[0].getDate()}–${fmtDate(days[size - 1], 'D MMMM')}` : `${fmtDate(days[0], 'D MMMM')} – ${fmtDate(days[size - 1], 'D MMMM')}`;
  const grid = el('div', { class: 'grid', style: `--n:${size}` }, el('span'));
  for (const d of days) grid.append(el('span', { class: 'day' + (iso(d) === today ? ' today' : '') }, el('small', {}, DAY_KEYS[d.getDay()]), String(d.getDate())));
  for (const h of state.habits) {
    grid.append(el('span', { class: 'name' }, h));
    for (const d of days) {
      const day = iso(d), on = habitDone(h, day);
      grid.append(el('button', { type: 'button', class: 'cell' + (on ? ' on' : '') + (day === today ? ' today' : ''), 'aria-pressed': String(on), 'aria-label': `${h}, ${fmtDate(d, 'D MMMM')}`, 'data-key': day + h, on: { click: () => { dayOp({ type: 'habit', name: h, on: !on }, day); document.querySelector(`[data-key="${CSS.escape(day + h)}"]`)?.focus(); } } }, el('span', { class: 'tick' })));
    }
  }
  if (!state.habits.some(isSportHabit)) {
    grid.append(el('span', { class: 'name' }, 'Тренировка', el('small', {}, 'из «Спорта»')));
    for (const d of days) { const on = trainedOn(iso(d)); grid.append(el('span', { class: 'cell auto' + (on ? ' on' : ''), role: 'img', 'aria-label': `Тренировка, ${fmtDate(d, 'D MMMM')}: ${on ? 'была' : 'нет'}` }, el('span', { class: 'tick' }))); }
  }
  box.replaceChildren(grid);
}
$('#grid-earlier').onclick = () => { trackerBack += narrow.matches ? 7 : 14; renderTracker(); };
$('#grid-later').onclick = () => { trackerBack = Math.max(0, trackerBack - (narrow.matches ? 7 : 14)); renderTracker(); };
narrow.addEventListener('change', () => { trackerBack = 0; renderTracker(); });
