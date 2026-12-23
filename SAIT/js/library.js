'use strict';
// ===== Библиотека =====
async function loadLibrary() {
  const items = await readFolder(P.sources, { recursive: true }, (text, p) => { const x = splitFM(text).fm;
    return { path: p, title: p.split('/').pop().replace(/\.md$/, ''), kind: fmVal(x, 'kind'), author: fmVal(x, 'author'), status: fmVal(x, 'status') || 'в процессе', rating: fmVal(x, 'rating'), started: fmVal(x, 'started'), finished: fmVal(x, 'finished') }; });
  for (const op of queue.all()) { if (op.type === 'source') items.push({ path: '', title: op.title, kind: op.kind, author: op.author, status: op.status, rating: op.rating }); if (op.type === 'sourceSet') { const it = items.find((i) => i.path === op.path); if (it) { it.status = op.status; if (op.rating !== undefined) it.rating = op.rating; } } }
  state.lib = items; LS.set('c_lib', items);
}
let libTab = 'Все';
function renderLibForm() {
  const kind = el('select'); Object.keys(KINDS).forEach((k) => kind.append(el('option', { value: k }, k)));
  const title = el('input', { placeholder: 'Название' }); const author = el('input', { placeholder: 'Автор / режиссёр' });
  const status = el('select'); STATUSES.forEach((s) => status.append(el('option', { value: s }, s)));
  const rating = el('select'); rating.append(el('option', { value: '' }, 'Оценка')); for (let i = 10; i >= 1; i--) rating.append(el('option', { value: String(i) }, String(i)));
  const save = el('button', { type: 'button', style: 'margin-top:10px', on: { click: () => {
    const t = cleanName(title.value); if (!t) { toast('Впишите название'); title.focus(); return; }
    const op = { type: 'source', kind: kind.value, title: t, author: author.value.trim(), status: status.value, rating: status.value === 'готово' ? rating.value : '' };
    push(op); (state.lib ||= []).unshift({ path: '', title: t, kind: op.kind, author: op.author, status: op.status, rating: op.rating }); LS.set('c_lib', state.lib);
    title.value = ''; author.value = ''; rating.value = ''; renderLibrary(); $('#dlg-lib').close(); toast('Добавлено в библиотеку');
  } } }, 'Добавить');
  save.className = 'big';
  $('#lib-form').replaceChildren(el('div', { class: 'grid2' }, kind, status), el('div', { style: 'margin-top:8px' }, title), el('div', { class: 'grid2', style: 'margin-top:8px' }, author, rating), save);
}
function renderLibrary() {
  const tabs = $('#lib-tabs'); tabs.replaceChildren(...['Все', ...Object.keys(KINDS)].map((k) => el('button', { type: 'button', class: k === libTab ? 'on' : '', on: { click: () => { libTab = k; renderLibrary(); } } }, k === 'Все' ? 'Все' : KINDS[k])));
  const box = $('#lib-list'); const items = state.lib; if (!items) { box.replaceChildren(noData()); return; }
  const list = items.filter((i) => libTab === 'Все' || i.kind === libTab); const order = { 'в процессе': 0, 'в планах': 1, 'готово': 2 };
  list.sort((a, b) => (order[a.status] ?? 1) - (order[b.status] ?? 1) || String(b.finished || b.started || '').localeCompare(String(a.finished || a.started || '')));
  const done = items.filter((i) => i.status === 'готово' && String(i.finished || '').startsWith(String(new Date().getFullYear())));
  box.replaceChildren(el('p', { class: 'muted' }, `Завершено в этом году: ${done.length} (книг ${done.filter((i) => i.kind === 'Книга').length}, фильмов ${done.filter((i) => i.kind === 'Фильм').length}, сериалов ${done.filter((i) => i.kind === 'Сериал').length})`));
  for (const it of list) {
    const st = el('select', { style: 'width:auto;padding:6px' }); STATUSES.forEach((s) => st.append(el('option', { value: s }, s))); if (!STATUSES.includes(it.status)) st.append(el('option', { value: it.status }, it.status)); st.value = it.status;
    const rt = el('select', { style: 'width:auto;padding:6px' }); rt.append(el('option', { value: '' }, '—')); for (let i = 10; i >= 1; i--) rt.append(el('option', { value: String(i) }, '★ ' + i)); rt.value = String(it.rating || '');
    const upd = () => { if (!it.path) { toast('Подождите: заметка ещё создаётся'); renderLibrary(); return; } it.status = st.value; it.rating = rt.value; if (it.status === 'готово' && !it.finished) it.finished = iso(new Date()); push({ type: 'sourceSet', path: it.path, status: it.status, rating: it.rating }); LS.set('c_lib', state.lib); renderLibrary(); };
    st.addEventListener('change', upd); rt.addEventListener('change', upd);
    box.append(el('div', { class: 'item' }, el('div', {}, el('b', {}, it.title), el('span', { class: 'muted' }, ` · ${it.kind}${it.author ? ' · ' + it.author : ''}`)), el('div', { class: 'row', style: 'margin-top:6px' }, st, rt)));
  }
  if (!list.length) box.append(el('p', { class: 'muted' }, 'Пока пусто.'));
}
