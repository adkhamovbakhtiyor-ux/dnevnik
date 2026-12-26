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
  const pl = await readNote(P.plan); const pt = pl ? tables(pl.text).find((t) => t.header[0] === PLAN_HEADER[0]) : null;
  state.fin.plan = pt ? pt.rows.filter((r) => r[0] && !r[6]).map((r) => ({ name: r[0], amount: num(r[1]), cur: curOf(r[2]), dateStr: r[3] || '', cat: r[4] || '', repeat: !!r[5] })) : [];
  LS.set('c_fin', state.fin);
}
// Категории, которыми пользовались чаще за последние 90 дней, идут первыми
function catsByUse(f, income) {
  const since = iso(new Date(Date.now() - 90 * 864e5)); const n = {};
  for (const r of f.rows || []) if (r.income === income && r.date >= since) n[r.cat] = (n[r.cat] || 0) + 1;
  return [...(income ? f.incomeCats : f.cats)].sort((a, b) => (n[b] || 0) - (n[a] || 0));
}
// pre: заранее известные сумма, категория и комментарий (оплата из плана), pre.done вызывается после записи
function renderMoneyForm(box, income, pre = {}) {
  const f = state.fin || { accounts: [{ name: 'Наличные', cur: 'сум' }], cats: ['Еда', 'Транспорт', 'Другое'], incomeCats: ['Зарплата', 'Другое'] };
  const amount = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: '0', value: pre.amount ? pre.amount.toLocaleString('ru-RU') : '' });
  const cats = catsByUse(f, income); if (pre.cat && !cats.includes(pre.cat)) cats.unshift(pre.cat); const cat = chips(cats, pre.cat || cats[0]);
  const names = f.accounts.map((a) => a.name); const lastAcc = LS.get('lastAcc', '');
  const curName = el('span'); const cur = el('select'); ['сум', 'USD'].forEach((c) => cur.append(el('option', { value: c }, c)));
  const showCur = () => { curName.textContent = cur.value === 'USD' ? 'доллары' : 'сум'; };
  const syncCur = () => { const a = f.accounts.find((x) => x.name === account.value); if (a) cur.value = a.cur; showCur(); };
  const account = chips(names, (f.accounts.find((a) => a.cur === pre.cur) || {}).name || (names.includes(lastAcc) ? lastAcc : names[0]), syncCur); syncCur(); if (pre.cur) { cur.value = pre.cur; showCur(); } cur.addEventListener('change', showCur);
  const note = el('input', { value: pre.note || '' }); const date = el('input', { type: 'date', value: iso(new Date()) });
  const save = el('button', { class: 'big' }, 'Записать');
  const form = el('form', { on: { submit: (e) => {
    e.preventDefault(); const a = num(amount.value); if (!(a > 0)) { toast('Впишите сумму'); amount.focus(); return; }
    const op = { type: 'money', date: date.value || iso(new Date()), account: account.value, income, amount: a, cur: cur.value, cat: cat.value, note: note.value.trim() };
    LS.set('lastAcc', account.value); push(op); $('#entry').close(); if (pre.done) pre.done();
    if (state.fin) { state.fin.rows.unshift({ ...op }); LS.set('c_fin', state.fin); renderFinance(); }
    toast(`${income ? 'Доход' : 'Расход'} ${money(a, cur.value)} записан`);
  } } }, el('label', { class: 'amount' }, 'Сумма, ', curName, amount), el('div', { class: 'lbl' }, 'Категория'), cat, el('div', { class: 'lbl' }, 'Счёт'), account,
    el('details', {}, el('summary', {}, 'Дата, валюта, комментарий'), el('div', { class: 'grid2' }, el('label', {}, 'Дата', date), el('label', {}, 'Валюта', cur)), el('label', {}, 'Комментарий', note)), save);
  box.replaceChildren(form);
}
// Сколько осталось по бюджетам с лимитом и сколько это в день
function moneyLeft(budgets, total, ms, now) {
  const withLimit = budgets.filter((b) => b.lim > 0);
  if (!withLimit.length) return [el('div', {}, 'На всех счетах'), el('strong', {}, ms(total)), el('div', {}, 'Впишите бюджеты в «Настройках», и здесь будет видно, сколько можно тратить.')];
  const left = withLimit.reduce((s, b) => s + b.lim - b.spent, 0); const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
  if (left < 0) return [el('div', {}, 'Бюджет месяца превышен на'), el('strong', {}, ms(-left)), el('div', {}, `До конца месяца дней: ${days}`)];
  return [el('div', {}, 'Осталось по бюджету до конца месяца'), el('strong', {}, ms(left)), el('div', {}, `Можно тратить ${ms(left / days)} в день. Осталось дней: ${days}`)];
}
function renderFinance() {
  renderInvoices(); renderPlan();
  const f = state.fin; if (!f) { for (const x of document.querySelectorAll('#balances,#budgets,#recent,#ledger-list,.money-left')) x.replaceChildren(noData());syncFilters([]); return; }
  const toSum = (a, c) => c === 'USD' ? a * f.rate : a; const ms = (v) => money(roundTo(v, f), 'сум'); const mr = (v, c) => money(roundTo(v, f, c), c);
  const bal = $('#balances'); bal.replaceChildren(); const t = el('table'); let total = 0;
  for (const a of f.accounts) { const v = a.start + f.rows.filter((r) => String(r.account).toLowerCase() === a.name.toLowerCase()).reduce((s, r) => s + (r.income ? 1 : -1) * r.amount, 0); total += toSum(v, a.cur);t.append(el('tr', {}, el('td', {}, a.name), el('td', { class: 'n' }, mr(v, a.cur)))); }
  t.append(el('tr', {}, el('th', {}, 'Всего'), el('th', { class: 'n' }, ms(total)))); bal.append(t);
  const now = new Date(); const ym = iso(now).slice(0, 7); $('#month-title').textContent = 'Этот месяц: ' + MONTHS_NOM[now.getMonth()];
  const mrows = f.rows.filter((r) => r.date.startsWith(ym)); const sum = (rs, inc) => rs.filter((r) => r.income === inc).reduce((s, r) => s + toSum(r.amount, r.cur), 0);
  const inc = sum(mrows, true), exp = sum(mrows, false);
  // бюджеты
  const bb = $('#budgets'); bb.replaceChildren(); const used = [];
  for (const b of f.budgets) { const spent = mrows.filter((r) => !r.income && b.cats.includes(r.cat)).reduce((s, r) => s + toSum(r.amount, r.cur), 0); const lim = toSum(b.limit, b.cur); const pct = lim ? Math.min(100, spent / lim * 100) : 0; used.push({ lim, spent });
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

  for (const x of document.querySelectorAll('.money-left')) x.replaceChildren(...moneyLeft(used, total, ms, now));
  ledgerRows=[...f.rows].sort((a,b)=>b.date.localeCompare(a.date));
  displayOps($('#recent'),ledgerRows.slice(0,6));
  syncFilters(ledgerRows);showHistory();
}

// ===== План расходов =====
function nextMonth(s) { const d = parseDate(s); if (!d) return s; const end = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate(); return dmy(new Date(d.getFullYear(), d.getMonth() + 1, Math.min(d.getDate(), end))); }
function renderPlan() {
  const box = $('#plan'), f = state.fin; if (!f) { box.replaceChildren(noData()); return; }
  const list = f.plan ||= []; const when = (p) => { const d = parseDate(p.dateStr); return d ? iso(d) : '9'; };
  list.sort((a, b) => when(a).localeCompare(when(b)));
  const now = new Date(), today = iso(now), end = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
  const save = () => { LS.set('c_fin', f); renderFinance(); };
  const change = (p, action, next) => { push({ type: 'plan', action, name: p.name, amount: p.amount, dateStr: p.dateStr, next }); if (next) p.dateStr = next; else list.splice(list.indexOf(p), 1); save(); };
  const need = list.filter((p) => when(p) <= end).reduce((s, p) => s + (p.cur === 'USD' ? p.amount * f.rate : p.amount), 0);
  $('#plan-sum').replaceChildren(el('div', {}, 'До конца месяца нужно оплатить'), el('strong', {}, money(roundTo(need, f), 'сум')));
  box.replaceChildren(...list.map((p) => el('div', { class: 'item' },
    el('div', { class: 'row', style: 'justify-content:space-between' }, el('b', {}, p.name), el('span', {}, money(p.amount, p.cur))),
    el('small', { class: when(p) < today ? 'exp' : '' }, [parseDate(p.dateStr) && fmtDate(parseDate(p.dateStr), 'D MMMM'), when(p) < today && 'срок прошёл', p.repeat && 'каждый месяц', p.cat].filter(Boolean).join(' · ')),
    el('div', { class: 'row' }, el('button', { class: 'soft', type: 'button', on: { click: () => openEntry(false, { amount: p.amount, cur: p.cur, cat: p.cat, note: p.name, done: () => change(p, 'done', p.repeat ? nextMonth(p.dateStr) : '') }) } }, 'Оплатить'),
      el('button', { class: 'link', type: 'button', on: { click: () => { if (confirm(`Убрать «${p.name}» из плана?`)) change(p, 'remove'); } } }, 'Убрать')))));
  if (!list.length) box.append(el('p', { class: 'muted' }, 'Впишите сюда аренду, связь, кредиты и крупные покупки, чтобы видеть, сколько денег понадобится.'));
}
function renderPlanForm() {
  const f = state.fin || { cats: ['Другое'] };
  const name = el('input', { placeholder: 'Например, аренда' }), amount = el('input', { type: 'text', inputmode: 'decimal', placeholder: '0' }), date = el('input', { type: 'date', value: iso(new Date()) });
  const cur = el('select', {}, ...['сум', 'USD'].map((c) => el('option', { value: c }, c))), cat = el('select', {}, ...f.cats.map((c) => el('option', { value: c }, c))), repeat = el('input', { type: 'checkbox' });
  $('#plan-form').replaceChildren(el('form', { on: { submit: (e) => {
    e.preventDefault(); const p = { name: name.value.replace(/\|/g, '/').trim(), amount: num(amount.value), cur: cur.value, dateStr: date.value ? dmy(parseDate(date.value)) : '', cat: cat.value, repeat: repeat.checked };
    if (!p.name) { toast('Впишите, что оплатить'); name.focus(); return; } if (!(p.amount > 0)) { toast('Впишите сумму'); amount.focus(); return; } if (!p.dateStr) { toast('Выберите дату'); return; }
    push({ type: 'plan', action: 'add', ...p }); if (state.fin) { (state.fin.plan ||= []).push(p); LS.set('c_fin', state.fin); renderFinance(); }
    $('#dlg-plan').close(); toast('Добавлено в план');
  } } }, el('label', {}, 'Что оплатить', name), el('div', { class: 'grid2' }, el('label', {}, 'Сумма', amount), el('label', {}, 'Валюта', cur)), el('div', { class: 'grid2' }, el('label', {}, 'Когда', date), el('label', {}, 'Категория', cat)),
    el('label', { class: 'row' }, repeat, 'Повторять каждый месяц'), el('button', { class: 'big' }, 'Добавить')));
}
$('#new-plan').onclick = () => { renderPlanForm(); openSheet('dlg-plan'); };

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
  const form = el('details', { style: 'margin-top:10px' }, el('summary', {}, 'Новый счёт'),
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

