'use strict';
// ===== Финансы =====
async function loadFinance() {
  const b = await readNote(P.budget); const fm = b ? splitFM(b.text).fm : null; const ts = b ? tables(b.text) : [];
  const acc = (ts.find((t) => /^сч[её]т/i.test(t.header[0])) || { rows: [] }).rows.map((r) => ({ name: r[0], cur: curOf(r[1]), start: num(r[2]) }));
  const budgets = (ts.find((t) => /^бюджет/i.test(t.header[0])) || { rows: [] }).rows.map((r) => ({ name: r[0], cats: (r[1] || '').split(',').map((x) => x.trim()).filter(Boolean), limit: num(r[2]), cur: curOf(r[3]) }));
  const rows = (await readFolder(P.ledger, {}, (text) => { const out = [];
    for (const t of tables(text)) { if (!/^дата/i.test(t.header[0])) continue;
      for (const r of t.rows) { const d = parseDate(r[0] || ''); if (!d || !num(r[3])) continue; out.push({ date: iso(d), account: r[1], income: /доход/i.test(r[2]), amount: num(r[3]), cur: curOf(r[4]), cat: r[5] || 'Другое', note: r[6] || '' }); } }
    return out; })).flat();
  for (const op of queue.all()) if (op.type === 'money') rows.push({ ...op });
  state.fin = { rate: num(fmVal(fm, 'usd_rate')) || 12000, round: num(fmVal(fm, 'round_step')) || 1,
    fund: { goal: num(fmVal(fm, 'fund_goal')), now: num(fmVal(fm, 'fund_now')), cur: curOf(fmVal(fm, 'fund_currency') || 'сум'), percent: num(fmVal(fm, 'fund_percent')) }, accounts: acc.length ? acc : [{ name: 'Наличные', cur: 'сум', start: 0 }], budgets,
    cats: fmList(fm, 'categories').length ? fmList(fm, 'categories') : ['Еда', 'Транспорт', 'Дом', 'Другое'],
    incomeCats: fmList(fm, 'income_categories').length ? fmList(fm, 'income_categories') : ['Зарплата', 'Бизнес', 'Другое'], rows };
  const iv = await readNote(P.invoices); const it = iv ? tables(iv.text).find((t) => /^плательщик/i.test(t.header[0])) : null;
  state.fin.invoices = it ? it.rows.filter((r) => r[0]).map((r) => ({ payer: r[0], what: r[1] || '', dateStr: r[2] || '', total: num(r[3]), paid: num(r[4]), cur: curOf(r[5]), note: r[6] || '' })) : [];
  LS.set('c_fin', state.fin);
}
function renderMoneyForm(box, quick) {
  const f = state.fin || { accounts: [{ name: 'Наличные', cur: 'сум' }], cats: ['Еда', 'Транспорт', 'Другое'], incomeCats: ['Зарплата', 'Другое'] };
  let income = false;
  const amount = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const account = el('select'); f.accounts.forEach((a) => account.append(el('option', { value: a.name }, a.name)));
  const cur = el('select'); ['сум', 'USD'].forEach((c) => cur.append(el('option', { value: c }, c)));
  const syncCur = () => { const a = f.accounts.find((x) => x.name === account.value); if (a) cur.value = a.cur; }; account.addEventListener('change', syncCur); syncCur();
  const cat = el('select'); const fillCats = () => { cat.replaceChildren(); (income ? f.incomeCats : f.cats).forEach((c) => cat.append(el('option', { value: c }, c))); }; fillCats();
  const note = el('input', { placeholder: 'Комментарий' });
  const date = el('input', { type: 'date', value: iso(new Date()) });
  const bE = el('button', { class: 'on', type: 'button' }, 'Расход'), bI = el('button', { type: 'button' }, 'Доход');
  const setKind = (v) => { box.dataset.dirty='1';income = v;save.textContent=v?'Записать доход':'Записать расход'; bE.classList.toggle('on', !v); bI.classList.toggle('on', v); fillCats(); };
  bE.addEventListener('click', () => setKind(false)); bI.addEventListener('click', () => setKind(true));
  const save = el('button', { type: 'button', on: { click: () => {
    const a = num(amount.value); if (!(a > 0)) { amount.setCustomValidity('Введите сумму больше нуля'); amount.reportValidity(); amount.oninput=()=>amount.setCustomValidity(''); amount.focus(); return; }
    const op = { type: 'money', date: date.value || iso(new Date()), account: account.value, income, amount: a, cur: cur.value, cat: cat.value, note: note.value };
    push(op);delete box.dataset.dirty;$('#entry').close(); if (state.fin) { state.fin.rows.unshift({ ...op }); LS.set('c_fin', state.fin); renderFinance(); }
    amount.value = ''; note.value = ''; if(!state.fin)renderMoneyForm(box,false); toast(`${income ? 'Доход' : 'Расход'} ${money(a, cur.value)} записан`);
  } } }, 'Записать');
  box.replaceChildren(el('div', { class: 'seg', style: 'margin-bottom:8px' }, bE, bI), el('div', { class: 'grid2' }, amount, cat), el('div', { class: 'grid2', style: 'margin-top:8px' }, account, cur));
  if (!quick) box.append(el('div', { class: 'grid2', style: 'margin-top:8px' }, date, note)); else box.append(el('div', { style: 'margin-top:8px' }, note));
  box.append(el('div', { style: 'margin-top:10px' }, save));
  save.textContent='Записать расход';
  for(const [input,title] of [[amount,'Сумма'],[cat,'Категория'],[account,'Счёт'],[cur,'Валюта'],[date,'Дата'],[note,'Комментарий']]){
    if(!input.parentNode)continue;
    const label=el('label',{},title);input.replaceWith(label);label.append(input);
  }
}
function renderFinance() {
  if(!$('#entry').open&&!$('#money-form').dataset.dirty)renderMoneyForm($('#money-form'), false); renderInvoices();
  const f = state.fin; if (!f) { for(const id of ['balances','summary-total','cash-flow','recent','ledger-list'])$('#'+id).replaceChildren(noData());syncFilters([]); return; }
  const toSum = (a, c) => c === 'USD' ? a * f.rate : a; const ms = (v) => money(roundTo(v, f), 'сум'); const mr = (v, c) => money(roundTo(v, f, c), c);
  const bal = $('#balances'); bal.replaceChildren(); const t = el('table'); const holdings=[];let total = 0;
  for (const a of f.accounts) { const v = a.start + f.rows.filter((r) => String(r.account).toLowerCase() === a.name.toLowerCase()).reduce((s, r) => s + (r.income ? 1 : -1) * r.amount, 0); total += toSum(v, a.cur);holdings.push(el("span",{},a.name+" · "+mr(v,a.cur))); t.append(el('tr', {}, el('td', {}, a.name), el('td', { class: 'n' }, mr(v, a.cur)))); }
  t.append(el('tr', {}, el('th', {}, 'Всего'), el('th', { class: 'n' }, ms(total)))); bal.append(t);
  const now = new Date(); const ym = iso(now).slice(0, 7); $('#month-title').textContent = 'Этот месяц: ' + MONTHS_NOM[now.getMonth()];
  const mrows = f.rows.filter((r) => r.date.startsWith(ym)); const sum = (rs, inc) => rs.filter((r) => r.income === inc).reduce((s, r) => s + toSum(r.amount, r.cur), 0);
  const inc = sum(mrows, true), exp = sum(mrows, false);
  // бюджеты
  const bb = $('#budgets'); bb.replaceChildren();
  for (const b of f.budgets) { const spent = mrows.filter((r) => !r.income && b.cats.includes(r.cat)).reduce((s, r) => s + toSum(r.amount, r.cur), 0); const lim = toSum(b.limit, b.cur); const pct = lim ? Math.min(100, spent / lim * 100) : 0;
    bb.append(el('div', { style: 'margin:8px 0' }, el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', {}, b.name), el('span', { class: lim && spent > lim ? 'exp' : 'muted' }, lim ? `${ms(spent)} из ${ms(lim)}` : `${ms(spent)} · лимит не задан`)), el('div', { class: 'bar' }, el('i', { style: `width:${pct.toFixed(1)}%;${lim && spent > lim ? 'background:var(--bad)' : ''}` })))); }
  if (!f.budgets.length) bb.append(el('p', { class: 'muted' }, 'Бюджетов пока нет: добавьте их в разделе «Настройки» или в Obsidian («Бюджет»).'));
  else if (!f.budgets.some((b) => b.limit > 0)) bb.append(el('p', { class: 'muted' }, 'Лимиты пока 0: впишите их в разделе «Настройки» или в Obsidian («Бюджет»).'));
  // месяц по категориям
  const byCat = {}; for (const r of mrows) if (!r.income) byCat[r.cat] = (byCat[r.cat] || 0) + toSum(r.amount, r.cur);
  const day = now.getDate(); const m = $('#month'); m.replaceChildren(el('p', {}, el('span', { class: 'inc' }, '+' + ms(inc)), '   ', el('span', { class: 'exp' }, '−' + ms(exp)), el('br'), el('span', { class: 'muted' }, `В среднем ${ms(exp / day)} в день · прогноз на месяц ${ms(exp / day * new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate())}`)));
  const max = Math.max(1, ...Object.values(byCat));
  for (const [c, v] of Object.entries(byCat).sort((a, b) => b[1] - a[1])) m.append(el('div', { style: 'margin:6px 0' }, el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', {}, c), el('span', { class: 'muted' }, `${ms(v)} · ${Math.round(v / exp * 100)}%`)), el('div', { class: 'bar' }, el('i', { style: `width:${(v / max * 100).toFixed(1)}%` }))));
  if (!mrows.length) m.append(el('p', { class: 'muted' }, 'В этом месяце операций пока нет.'));
  // анализ 6 месяцев
  const months = []; for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push(iso(d).slice(0, 7)); }
  const mi = months.map((k) => sum(f.rows.filter((r) => r.date.startsWith(k)), true)), me = months.map((k) => sum(f.rows.filter((r) => r.date.startsWith(k)), false));
  const lbl = months.map((k) => MONTHS_NOM[+k.slice(5) - 1].slice(0, 3)); const short = (v) => v >= 1e6 ? (v / 1e6).toFixed(1) + 'м' : v >= 1e3 ? Math.round(v / 1e3) + 'к' : String(Math.round(v));
  const prev = me[4]; const an = $('#analysis');
  an.replaceChildren(el('div', { class: 'muted' }, 'Расходы'), cols(me, lbl, 'e', short), el('div', { class: 'muted', style: 'margin-top:8px' }, 'Доходы'), cols(mi, lbl, '', short),
    el('p', { class: 'muted' }, prev ? `Расходы к прошлому месяцу: ${exp >= prev ? '+' : '−'}${Math.abs(Math.round((exp - prev) / prev * 100))}% (пока прошло ${day} дн.)` : 'Сравнение появится, когда накопятся данные за прошлый месяц.'));
  // фонд
  const fd = f.fund || {}; const fb = $('#fund'); fb.replaceChildren();
  if (fd.goal) fb.append(el('div', { class: 'row', style: 'justify-content:space-between' }, el('span', {}, 'Накоплено'), el('span', { class: 'muted' }, `${mr(fd.now, fd.cur)} из ${mr(fd.goal, fd.cur)}`)), el('div', { class: 'bar' }, el('i', { style: `width:${Math.min(100, fd.now / fd.goal * 100).toFixed(1)}%;background:var(--acc2)` })));
  if (fd.percent) fb.append(el('p', {}, `В фонд ${fd.percent}% от дохода за месяц: `, el('b', {}, ms(inc * fd.percent / 100))));
  if (!fd.goal && !fd.percent) fb.append(el('p', { class: 'muted' }, 'Цель фонда и процент от дохода задаются в «Настройках».'));
  else if (f.round > 1) fb.append(el('p', { class: 'muted' }, `Суммы округлены до ${f.round.toLocaleString('ru-RU')} сум.`));

  $('#summary-total').replaceChildren(el('span',{},'На всех счетах'),el('strong',{},ms(total)),el('div',{class:'holdings'},...holdings));
  $('#period-name').textContent='За '+MONTHS_NOM[now.getMonth()];
  $('#cash-flow').replaceChildren(...[['Доходы','+'+ms(inc),'inc'],['Расходы','−'+ms(exp),'exp']].map(([name,value,c])=>el('div',{class:'op-row'},name,el('strong',{class:c},value))));
  ledgerRows=[...f.rows].sort((a,b)=>b.date.localeCompare(a.date));
  displayOps($('#recent'),ledgerRows.slice(0,4));
  syncFilters(ledgerRows);showHistory();
}


// ===== Оплаты по счетам =====
function renderInvoices() {
  const box = $('#invoices'); if (!box) return; const f = state.fin; if (!f) { box.replaceChildren(noData()); return; }
  const list = [...(f.invoices || [])].sort((a, b) => (a.total - a.paid <= 0) - (b.total - b.paid <= 0));
  const accSelect = () => { const s = el('select'); f.accounts.forEach((a) => s.append(el('option', { value: a.name }, a.name))); return s; };
  const payOps = (inv, amount, account) => {
    push({ type: 'money', date: iso(new Date()), account, income: true, amount, cur: inv.cur, cat: 'Оплата по счёту', note: `${inv.payer}: ${inv.what}` });
    f.rows.unshift({ date: iso(new Date()), account, income: true, amount, cur: inv.cur, cat: 'Оплата по счёту', note: `${inv.payer}: ${inv.what}` });
  };
  box.replaceChildren();
  for (const inv of list) {
    const left = inv.total - inv.paid; const pct = inv.total ? Math.min(100, inv.paid / inv.total * 100) : 0;
    const payBox = el('div');
    const item = el('div', { class: 'item' },
      el('div', { class: 'row', style: 'justify-content:space-between' }, el('b', {}, inv.payer + (inv.what ? ' · ' + inv.what : '')), el('span', { class: 'muted' }, inv.dateStr)),
      el('div', { class: 'muted', style: 'margin-top:4px' }, `Оплачено ${money(inv.paid, inv.cur)} из ${money(inv.total, inv.cur)} · `, left > 0 ? el('b', { class: 'exp' }, `осталось ${money(left, inv.cur)}`) : el('b', { class: 'inc' }, 'оплачен ✓')),
      el('div', { class: 'bar' }, el('i', { style: `width:${pct.toFixed(1)}%;background:var(--acc2)` })), payBox);
    if (left > 0) payBox.append(el('button', { class: 'ghost', type: 'button', style: 'margin-top:6px', on: { click: () => {
      const amt = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'Сумма оплаты', value: String(left) }); const acc = accSelect();
      payBox.replaceChildren(el('div', { class: 'grid2', style: 'margin-top:6px' }, amt, acc), el('button', { type: 'button', style: 'margin-top:6px', on: { click: () => {
        const a = num(amt.value); if (!(a > 0)) { toast('Впишите сумму'); return; }
        push({ type: 'invoicePay', payer: inv.payer, what: inv.what, dateStr: inv.dateStr, amount: a }); inv.paid += a; payOps(inv, a, acc.value);
        LS.set('c_fin', f); renderFinance(); toast(`Оплата ${money(a, inv.cur)} записана`);
      } } }, 'Записать оплату'));
    } } }, '＋ Оплата'));
    box.append(item);
  }
  if (!list.length) box.append(el('p', { class: 'muted' }, 'Счетов пока нет.'));
  // новый счёт
  const payer = el('input', { placeholder: 'Кто платит (например, филиал)' }), what = el('input', { placeholder: 'За что' });
  const total = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'Сумма по счёту' }), paid = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'Уже оплачено (аванс)' });
  const cur = el('select'); ['сум', 'USD'].forEach((c) => cur.append(el('option', { value: c }, c))); const acc = accSelect();
  const form = el('details', { style: 'margin-top:10px' }, el('summary', {}, '＋ Новый счёт'),
    el('div', { class: 'grid2', style: 'margin-top:8px' }, payer, what), el('div', { class: 'grid2', style: 'margin-top:8px' }, total, paid),
    el('div', { class: 'grid2', style: 'margin-top:8px' }, cur, acc), el('p', { class: 'muted' }, 'Аванс сразу запишется доходом на выбранный счёт.'),
    el('button', { type: 'button', on: { click: () => {
      const p = payer.value.trim(), t = num(total.value), a = num(paid.value);
      if (!p) { toast('Впишите, кто платит'); payer.focus(); return; } if (!(t > 0)) { toast('Впишите сумму по счёту'); total.focus(); return; }
      const inv = { payer: p.replace(/\|/g, '/'), what: what.value.trim().replace(/\|/g, '/'), dateStr: dmy(new Date()), total: t, paid: a > 0 ? a : 0, cur: cur.value, note: '' };
      push({ type: 'invoice', ...inv }); (f.invoices ||= []).push(inv); if (a > 0) payOps(inv, a, acc.value);
      LS.set('c_fin', f); renderFinance(); toast('Счёт записан' + (a > 0 ? `, оплачено ${money(a, inv.cur)}, осталось ${money(t - a, inv.cur)}` : ''));
    } } }, 'Записать счёт'));
  box.append(form);
}

let ledgerRows=[],historyLimit=30;
const opFilters=['find-op','filter-account','filter-month','filter-kind'].map(id=>$('#'+id));
function syncFilters(rows){
 function fill(select,label,values,format){
   const keep=select.value;
   select.replaceChildren(el('option',{value:''},label),...values.map(v=>el('option',{value:v},format(v))));
   if(values.includes(keep))select.value=keep;
 }
 fill(opFilters[1],'Все счета',[...new Set(rows.map(r=>r.account).filter(Boolean))].sort(),v=>v);
 fill(opFilters[2],'Все месяцы',[...new Set(rows.map(r=>r.date.slice(0,7)))],v=>MONTHS_NOM[Number(v.slice(5))-1]+' '+v.slice(0,4));
}
function displayOps(box,rows){
 box.replaceChildren();
 const today=new Date(),yesterday=new Date();yesterday.setDate(today.getDate()-1);
 let date='';
 for(const r of rows){
   if(r.date!==date){
     date=r.date;
     const label=date===iso(today)?'Сегодня':date===iso(yesterday)?'Вчера':fmtDate(parseDate(date),'D MMMM YYYY');
     box.append(el('h3',{},label));
   }
   box.append(el('div',{class:'op-row'},el('div',{},r.cat,el('small',{},[r.account,r.note].filter(Boolean).join(' · '))),el('strong',{class:r.income?'inc':'exp'},(r.income?'+':'−')+money(r.amount,r.cur))));
 }
 if(!rows.length)box.append(el('p',{class:'muted'},ledgerRows.length?'Ничего не найдено. Измените фильтры.':'Операций пока нет.'));
}
function showHistory(){
 const clean=s=>s.toLowerCase().replace(/\s/g,'').replaceAll(',','.');
 const [q,acc,month,kind]=opFilters.map(i=>i.value);
 const rows=ledgerRows.filter(r=>(!acc||r.account===acc)&&r.date.startsWith(month)&&(!kind||kind===(r.income?'in':'out'))&&[r.cat,r.note,r.account,r.amount].some(x=>clean(String(x||'')).includes(clean(q))));
 $('#result-count').textContent='Найдено операций — '+rows.length;
 displayOps($('#ledger-list'),rows.slice(0,historyLimit));
 $('#next-op').hidden=historyLimit>=rows.length;
}
function resetHistory(){opFilters.forEach(i=>i.value='');historyLimit=30;showHistory()}
opFilters.forEach(i=>i.oninput=()=>{historyLimit=30;showHistory()});
$('#reset-op').onclick=resetHistory;
$('#next-op').onclick=()=>{historyLimit+=30;showHistory()};

