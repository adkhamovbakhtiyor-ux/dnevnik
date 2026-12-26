'use strict';
// ===== Настройки =====
function renderMore() {
  $('#app-key').value = dbx.key(); $('#vault-path').value = dbx.root();
  $('#dbx-state').textContent = LS.get('tok', null) ? '✓ Dropbox подключён.' : 'Dropbox не подключён.';
  showQueue(); renderSettings();
}

// ===== Финансы: обзор, план, долги, история =====
function financeTab(i) {
  document.querySelectorAll('.money-nav button').forEach((b, j) => { b.classList.toggle('on', i === j); b.setAttribute('aria-pressed', i === j); });
  document.querySelectorAll('[data-money]').forEach((x) => x.classList.toggle('hidden', +x.dataset.money !== i));
}
document.querySelectorAll('.money-nav button').forEach((b, i) => b.onclick = () => financeTab(i));
financeTab(0);
$('#all-ops').onclick = () => { resetHistory(); financeTab(3); window.scrollTo(0, 0); };

// ===== Быстрая запись =====
function openSheet(id) { document.querySelectorAll('dialog.sheet[open]').forEach((d) => d.close()); $('#' + id).showModal(); }
function openEntry(income, pre) {
  const draw = (inc) => { $('#entry-title').textContent = inc ? 'Доход' : 'Расход'; $('#entry-kind').replaceChildren(...['Расход', 'Доход'].map((t, k) => el('button', { type: 'button', class: !!k === inc ? 'on' : '', 'aria-pressed': String(!!k === inc), on: { click: () => draw(!!k) } }, t))); renderMoneyForm($('#money-form'), inc, pre); $('#money-form input').focus(); };
  $('#entry-kind').hidden = !!pre; openSheet('entry'); draw(!!income);
}
$('#rec-expense').onclick = () => openEntry(false);
$('#rec-task').onclick = () => { $('#task-dialog').replaceChildren(taskForm(() => $('#dlg-task').close())); openSheet('dlg-task'); $('#task-dialog input').focus(); };
$('#rec-note').onclick = () => { $('#note-value').value = ''; openSheet('dlg-note'); $('#note-value').focus(); };
$('#note-form').onsubmit = (e) => { e.preventDefault(); const v = $('#note-value').value.trim().replace(/\s*\n\s*/g, ' '); if (!v) return; dayOp({ type: 'note', text: v }); $('#dlg-note').close(); toast('Заметка записана'); };
$('#task-new').replaceChildren(taskForm());
document.querySelectorAll('[data-sheet]').forEach((b) => b.onclick = () => openSheet(b.dataset.sheet));
document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => b.closest('dialog').close());
// ===== Навигация и запуск =====
const TITLES = { today: 'Сегодня', money: 'Финансы', goals: 'Цели', sport: 'Спорт', tracker: 'Трекер', stats: 'Статистика', more: 'Настройки' };
const REST = ['sport', 'stats', 'more']; // на телефоне лежат под кнопкой «Ещё»
const titleOf = (v) => { if (v !== 'today') return TITLES[v]; const t = fmtDate(new Date(), 'dddd, D MMMM'); return t[0].toUpperCase() + t.slice(1); };
function show(v) {
  for (const k of Object.keys(TITLES)) $('#v-' + k).classList.toggle('hidden', k !== v);
  document.querySelectorAll('[data-v]').forEach((b) => { const on = b.dataset.v === v; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#nav-rest').classList.toggle('on', REST.includes(v));
  $('#title').textContent = titleOf(v); document.body.dataset.view = v; if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
  if (v === 'more') renderMore();
  document.dispatchEvent(new CustomEvent('section', { detail: v })); window.scrollTo(0, 0);
}
document.querySelectorAll('[data-v]').forEach((b) => b.addEventListener('click', () => { if ($('#dlg-rest').open) $('#dlg-rest').close(); show(b.dataset.v); }));
$('#app-key').addEventListener('change', (e) => LS.set('appKey', e.target.value.trim()));
$('#vault-path').addEventListener('change', (e) => LS.set('vault', e.target.value.trim() || DEFAULT_VAULT));
$('#connect').addEventListener('click', () => { LS.set('appKey', $('#app-key').value.trim()); dbx.connect(); });
$('#logout').addEventListener('click', () => { localStorage.removeItem('md_tok'); renderMore(); toast('Dropbox отключён'); });
$('#flush').addEventListener('click', flush);
$('#test').addEventListener('click', async () => { try { const f = await dbx.read(P.hub); toast(f ? '✓ Хранилище найдено' : 'Не нашёл «' + P.hub + '». Проверьте папку хранилища'); } catch (e) { toast(e.message); } });
window.addEventListener('online', flush);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!$('#v-today').classList.contains('hidden')) $('#title').textContent = titleOf('today'); flush(); refresh(); } });

function renderAll() { renderToday(); renderTracker(); renderFinance(); renderSport(); renderStats(); }
let refreshing = false;
async function refresh() {
  if (!LS.get('tok', null) || refreshing) return; refreshing = true;
  try {
    setStatus('↻');
    const jobs = [[loadDays, () => { renderToday(); renderTracker(); renderStats(); }], [loadSchedule, renderSchedule], [loadFinance, renderFinance], [loadSport, () => { renderSport(); renderTracker(); }]];
    const res = await Promise.allSettled(jobs.map(([load, draw]) => load().then(draw)));
    const bad = res.find((r) => r.status === 'rejected');
    if (bad) setStatus(navigator.onLine ? '⚠ ' + bad.reason.message : 'офлайн'); else if (!queue.all().length) setStatus('✓');
    if (!document.querySelector('#settings details[open]')) renderSettings(); // свежие данные, если вы сейчас ничего не правите
  } finally { refreshing = false; }
}
(async function start() {
  const q = new URLSearchParams(location.search);
  if (q.get('code')) { try { await dbx.finish(q.get('code')); toast('Dropbox подключён'); } catch (e) { toast(e.message); } history.replaceState(null, '', location.pathname + '#today'); }
  else if (q.get('error')) { toast('Dropbox: ' + (q.get('error_description') || q.get('error'))); history.replaceState(null, '', location.pathname + '#more'); }
  const want = location.hash.slice(1);
  show((want in TITLES) ? want : (LS.get('tok', null) ? 'today' : 'more'));
  renderSportForm(); renderAll(); renderMore();
  tickClock(); loadWeather();
  await flush(); await refresh();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

