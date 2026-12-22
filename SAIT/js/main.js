'use strict';
// ===== Настройки =====
function renderMore() {
  $('#app-key').value = dbx.key(); $('#vault-path').value = dbx.root();
  $('#dbx-state').textContent = LS.get('tok', null) ? '✓ Dropbox подключён.' : 'Dropbox не подключён.';
  showQueue(); renderSettings();
}



const moneyGroups=[['summary-total','cash-flow','recent'],['ledger-list'],['balances','invoices','fund'],['budgets','month','analysis']];
function financeTab(i){
 document.querySelectorAll('.money-nav button').forEach((b,j)=>{b.classList.toggle('on',i===j);b.setAttribute('aria-pressed',i===j)});
 moneyGroups.forEach((group,j)=>group.forEach(id=>$('#'+id).closest('.card').hidden=i!==j));
 $('.cash-actions').hidden=i>1;
}
document.querySelectorAll('.money-nav button').forEach((b,i)=>b.onclick=()=>{financeTab(i);window.scrollTo(0,0)});
financeTab(0);
$('#all-ops').onclick=()=>{resetHistory();financeTab(1);window.scrollTo(0,0)};
const entry=$('#entry');
function openEntry(income){
 const form=$('#money-form'),buttons=form.querySelectorAll('.seg button');
 if(!buttons.length)return;
 const target=buttons[Number(income)];
 if(!target.classList.contains('on')){
   if(form.dataset.dirty&&!confirm('Сменить тип операции и сбросить выбранную категорию? Сумма и комментарий сохранятся.'))return;
   target.click();
 }
 entry.showModal();form.querySelector('input').focus();
}
$('#expense').onclick=()=>openEntry(false);
$('#income').onclick=()=>openEntry(true);
$('#dismiss').onclick=()=>entry.close();
document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{
 if(b.dataset.add==='money'){show('money');financeTab(0);openEntry(false);return}
 const field=$('#'+b.dataset.add+' input');
 field.focus({preventScroll:true});field.scrollIntoView({block:'center'});
});
$('#money-form').addEventListener('input',e=>e.currentTarget.dataset.dirty='1');
// ===== Навигация и запуск =====
const TITLES = { today: 'Сегодня', money: 'Финансы', sport: 'Спорт', library: 'Библиотека', more: 'Настройки' };
function show(v) { for (const k of Object.keys(TITLES)) $('#v-' + k).classList.toggle('hidden', k !== v); document.querySelectorAll('nav button').forEach((b) => b.classList.toggle('on', b.dataset.v === v)); $('#title').textContent = TITLES[v]; if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); if (v === 'more') renderMore();
document.querySelectorAll('nav button').forEach(b=>b.dataset.v===v?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
window.scrollTo(0,0); }
document.querySelectorAll('nav button').forEach((b) => b.addEventListener('click', () => show(b.dataset.v)));
$('#app-key').addEventListener('change', (e) => LS.set('appKey', e.target.value.trim()));
$('#vault-path').addEventListener('change', (e) => LS.set('vault', e.target.value.trim() || DEFAULT_VAULT));
$('#connect').addEventListener('click', () => { LS.set('appKey', $('#app-key').value.trim()); dbx.connect(); });
$('#logout').addEventListener('click', () => { localStorage.removeItem('md_tok'); renderMore(); toast('Dropbox отключён'); });
$('#flush').addEventListener('click', flush);
$('#test').addEventListener('click', async () => { try { const f = await dbx.read(P.hub); toast(f ? '✓ Хранилище найдено' : 'Не нашёл «' + P.hub + '». Проверьте папку хранилища'); } catch (e) { toast(e.message); } });
window.addEventListener('online', flush);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { flush(); refresh(); } });

function renderAll() { renderToday(); renderHabitGrid(); renderFinance(); renderSport(); renderLibrary(); }
let refreshing = false;
async function refresh() {
  if (!LS.get('tok', null) || refreshing) return; refreshing = true;
  try {
    setStatus('↻');
    const jobs = [[loadHabits, () => { renderToday(); renderHabitGrid(); }], [loadSchedule, renderSchedule], [loadFinance, renderFinance], [loadSport, () => { renderSport(); renderTodaySport(); }], [loadLibrary, renderLibrary]];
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
  show((location.hash.slice(1) in TITLES) ? location.hash.slice(1) : (LS.get('tok', null) ? 'today' : 'more'));
  renderSportForm(); renderLibForm(); renderAll(); renderMore();
  await flush(); await refresh();
})();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

