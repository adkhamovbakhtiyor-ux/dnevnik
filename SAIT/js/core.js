'use strict';
// Общее: настройки, даты, Dropbox, разбор markdown, очередь отправки
// ===== Настройки хранилища: совпадают с вашим Obsidian =====
const DEFAULT_APP_KEY = 'udch2zsvj68y5s6';                                  // ключ Dropbox-приложения (можно поменять в «Настройках»)
const DEFAULT_VAULT = '/Приложения/remotely-save/Bakhtiyor Adkhamov'; // где Remotely Save хранит хранилище в Dropbox
const P = {
  daily: '01 Ежедневные заметки',
  dailyTpl: '90_Шаблоны/Шаблон Ежедневных заметок.md',
  hub: '05 Дисциплина/Дисциплина.md',
  ledger: '03 Финансы/Учёт',
  budget: '03 Финансы/Бюджет.md',
  invoices: '03 Финансы/Оплаты по счетам.md',
  plan: '03 Финансы/План расходов.md',
  schedule: '05 Дисциплина/Распорядок.md',
  sportHub: '05 Дисциплина/Спорт.md',
  trainings: '05 Дисциплина/Тренировки',
  goals: '02 Цели',
  projects: '04 Проекты',
  sources: '06 Академия/Источники',
};
const TASKS_RE = /^#{2,4}\s.*Задачи дня/, NOTES_RE = /^#{2,4}\s.*Заметки дня/;
const SPORTS = [['бег', 'Бег'], ['плавание', 'Плавание'], ['зал', 'Зал']];
const KINDS = { 'Книга': 'Книги', 'Фильм': 'Фильмы', 'Сериал': 'Сериалы' };
const STATUSES = ['в планах', 'в процессе', 'готово'];
const LEDGER_HEADER = '| Дата | Счёт | Вид | Сумма | Валюта | Категория | Комментарий |\n| :--: | ---- | ---- | ----: | :----: | --------- | ----------- |';

const $ = (s) => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'on') for (const [ev, fn] of Object.entries(v)) e.addEventListener(ev, fn); else if (k === 'class') e.className = v; else e.setAttribute(k, v); } for (const k of kids) e.append(k); return e; };
const LS = { get: (k, d) => { try { const v = localStorage.getItem('md_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set: (k, v) => localStorage.setItem('md_' + k, JSON.stringify(v)) };
function toast(t) { const x = $('#toast'); (document.querySelector('dialog[open]') || document.body).append(x); x.textContent = t; x.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => x.style.display = 'none', 2600); }

// ===== Даты =====
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dmy = (d) => `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
const parseDate = (s) => { let m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(s.trim()); if (m) return new Date(+m[3], m[2] - 1, +m[1]); m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim()); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const MONTHS_NOM = ['январь','февраль','март','апрель','май','июнь','июль','август','сентябрь','октябрь','ноябрь','декабрь'];
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const WEEKDAYS = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const isoWeek = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y = t.getUTCFullYear(); return [y, Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)]; };
// Небольшая замена moment().format() для шаблонов Templater
function fmtDate(d, f) {
  const [gy, w] = isoWeek(d);
  return f.replace(/\[([^\]]*)\]|dddd|MMMM|YYYY|GGGG|WW|MM|DD|D|M/g, (t, lit, off, str) => {
    if (lit !== undefined) return lit;
    switch (t) {
      case 'dddd': return WEEKDAYS[d.getDay()];
      case 'MMMM': return /D/.test(str.slice(0, off)) ? MONTHS_GEN[d.getMonth()] : MONTHS_NOM[d.getMonth()];
      case 'YYYY': return String(d.getFullYear());
      case 'GGGG': return String(gy);
      case 'WW': return pad(w);
      case 'MM': return pad(d.getMonth() + 1);
      case 'M': return String(d.getMonth() + 1);
      case 'DD': return pad(d.getDate());
      case 'D': return String(d.getDate());
    }
  });
}

// ===== Dropbox =====
const dbx = {
  key: () => LS.get('appKey', DEFAULT_APP_KEY),
  root: () => LS.get('vault', DEFAULT_VAULT).replace(/\/+$/, ''),
  path: (p) => dbx.root() + '/' + p,
  redirect: () => location.origin + location.pathname,
  async connect() {
    if (!dbx.key()) { toast('Сначала впишите App key'); return; }
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    sessionStorage.setItem('md_pkce', verifier);
    const q = new URLSearchParams({ client_id: dbx.key(), response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256', token_access_type: 'offline', redirect_uri: dbx.redirect() });
    location.href = 'https://www.dropbox.com/oauth2/authorize?' + q;
  },
  async finish(code) {
    const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams({ code, grant_type: 'authorization_code', client_id: dbx.key(), redirect_uri: dbx.redirect(), code_verifier: sessionStorage.getItem('md_pkce') || '' }) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error_description || j.error || 'вход не удался');
    LS.set('tok', { refresh: j.refresh_token, access: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 });
  },
  async token() {
    const t = LS.get('tok', null); if (!t || !t.refresh) throw new Error('Dropbox не подключён');
    if (t.access && t.exp > Date.now()) return t.access;
    // одно обновление токена на все параллельные запросы
    return dbx.renewing ||= (async () => {
      try {
        const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: dbx.key() }) });
        const j = await r.json(); if (!r.ok) throw new Error('Dropbox: ' + (j.error_description || j.error));
        t.access = j.access_token; t.exp = Date.now() + (j.expires_in - 60) * 1000; LS.set('tok', t); return t.access;
      } finally { dbx.renewing = null; }
    })();
  },
  async rpc(endpoint, body) {
    return fetch('https://api.dropboxapi.com/2/files/' + endpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + await dbx.token(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  },
  // в заголовке Dropbox-API-Arg нельзя кириллицу как есть: экранируем в \uXXXX
  arg: (o) => JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)),
  async read(p) { // -> {text, rev} | null
    const r = await fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { Authorization: 'Bearer ' + await dbx.token(), 'Dropbox-API-Arg': dbx.arg({ path: dbx.path(p) }) } });
    if (r.status === 409) { const t = await r.text(); if (/not_found/.test(t)) return null; throw new Error('Dropbox: ' + t); }
    if (!r.ok) throw new Error('Dropbox ' + r.status);
    let rev = null; try { rev = JSON.parse(r.headers.get('Dropbox-API-Result') || '{}').rev || null; } catch {}
    return { text: new TextDecoder().decode(await r.arrayBuffer()), rev };
  },
  async write(p, text, rev) { // rev: только если файл не менялся с момента чтения
    const mode = rev ? { '.tag': 'update', update: rev } : { '.tag': 'add' };
    const r = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST', headers: { Authorization: 'Bearer ' + await dbx.token(), 'Content-Type': 'application/octet-stream', 'Dropbox-API-Arg': dbx.arg({ path: dbx.path(p), mode, autorename: false, mute: true }) }, body: new TextEncoder().encode(text) });
    if (r.status === 409) return false; // конфликт: файл изменился, перечитаем
    if (!r.ok) throw new Error('Dropbox ' + r.status + ': ' + await r.text());
    return true;
  },
  async list(p, recursive) { // -> [{path, rev}] (пути от корня хранилища)
    let r = await dbx.rpc('list_folder', { path: dbx.path(p), recursive: !!recursive }); const out = [];
    const depth = dbx.root().split('/').length; // по числу частей пути: имя «Приложения/Apps» может отличаться
    if (r.status === 409) return out;
    for (;;) {
      if (!r.ok) throw new Error('Dropbox ' + r.status);
      const j = await r.json(); for (const e of j.entries) if (e['.tag'] === 'file') out.push({ path: e.path_display.split('/').slice(depth).join('/'), rev: e.rev, time: e.server_modified || '' });
      if (!j.has_more) return out;
      r = await dbx.rpc('list_folder/continue', { cursor: j.cursor });
    }
  },
  // прочитать → изменить → записать; при конфликте повторить
  async modify(p, fn, create) {
    for (let i = 0; i < 4; i++) {
      const f = await dbx.read(p);
      const text = f ? f.text : await create();
      const next = fn(text);
      if (next === text && f) return;
      if (await dbx.write(p, next, f && f.rev)) return;
    }
    throw new Error('Файл всё время меняется, попробуйте позже');
  },
};
const b64url = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// ===== Markdown / YAML (ровно столько, сколько нужно для ваших заметок) =====
function splitFM(text) { const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text); return m ? { fm: m[1], body: text.slice(m[0].length) } : { fm: null, body: text }; }
const unq = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');
function fmList(fm, key) {
  if (!fm) return [];
  const lines = fm.split(/\r?\n/); const i = lines.findIndex((l) => new RegExp('^' + key + '\\s*:').test(l)); if (i < 0) return [];
  const inline = lines[i].replace(/^[^:]+:\s*/, '');
  if (inline.startsWith('[')) return inline.replace(/^\[|\]$/g, '').split(',').map(unq).filter(Boolean);
  if (inline.trim()) return [unq(inline)];
  const out = []; for (let j = i + 1; j < lines.length && /^\s+-|^-\s/.test(lines[j]); j++) out.push(unq(lines[j].replace(/^\s*-\s*/, '')));
  return out;
}
const fmVal = (fm, key) => { const m = fm && new RegExp('^' + key + '[ \\t]*:[ \\t]*(.*)$', 'm').exec(fm); return m ? unq(m[1]) : ''; };
const yq = (s) => /^[-?:,\[\]{}#&*!|>'"%@`\s]|:\s|:$|\s#|\s$/.test(s) ? JSON.stringify(s) : s;
function setFmList(text, key, list) {
  const { fm, body } = splitFM(text);
  const block = list.length ? key + ':\n' + list.map((x) => '  - ' + yq(x)).join('\n') : key + ': []';
  if (fm == null) return '---\n' + block + '\n---\n' + text;
  const lines = fm.split(/\r?\n/); const i = lines.findIndex((l) => new RegExp('^' + key + '\\s*:').test(l));
  if (i < 0) lines.push(block); else { let j = i + 1; while (j < lines.length && /^\s+-|^-\s/.test(lines[j])) j++; lines.splice(i, j - i, block); }
  return '---\n' + lines.join('\n') + '\n---\n' + body;
}
const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
function tables(text) {
  const out = []; let cur = null;
  for (const line of text.split('\n')) {
    if (/^\s*\|/.test(line)) { const c = cells(line); if (!cur) { cur = { header: c, rows: [] }; out.push(cur); } else if (c.every((x) => /^:?-{2,}:?$/.test(x) || x === '')) continue; else if (c.some((x) => x !== '')) cur.rows.push(c); }
    else cur = null;
  }
  return out;
}
// Сумма из текста: «3.000.000», «3 000 000», «3,000,000», «1 500,50» → число (NaN, если не число)
function parseAmount(s) {
  let t = String(s ?? '').replace(/[\s\u00a0'’_]/g, '');
  if (/^-?\d{1,3}([.,]\d{3})+$/.test(t)) t = t.replace(/[.,]/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(',', '.');
  return t === '' ? NaN : Number(t);
}
const num = (s) => { const n = parseAmount(s); return isFinite(n) ? n : 0; };
const curOf = (s) => /usd|\$|долл/i.test(String(s)) ? 'USD' : 'сум';
// Округление расчётных сумм (шаг round_step из «Бюджет»); доллары до целых, если шаг больше 1
const roundTo = (n, f, cur = 'сум') => { const st = f && f.round > 1 ? (cur === 'USD' ? 1 : f.round) : 0; return st ? Math.round(n / st) * st : n; };
const money = (n, cur) => cur === 'USD' ? '$' + (Math.round(n * 100) / 100).toLocaleString('ru-RU') : Math.round(n).toLocaleString('ru-RU') + ' сум';

// ===== Шаблоны заметок =====
async function dailyFromTemplate(d) {
  const f = await dbx.read(P.dailyTpl);
  let t = f ? f.text : '---\nday: <% d.format("YYYY-MM-DD") %>\ntags:\n  - дневник\n---\n# <% d.format("dddd, D MMMM YYYY") %>\n';
  const prev = new Date(d); prev.setDate(d.getDate() - 1); const next = new Date(d); next.setDate(d.getDate() + 1);
  const vars = { prev: dmy(prev), next: dmy(next), week: fmtDate(d, 'GGGG-[W]WW') };
  t = t.replace(/^<%\*[\s\S]*?-?%>\r?\n?/, '');
  t = t.replace(/<%[-_]?\s*d\.format\((['"])(.*?)\1\)\s*[-_]?%>/g, (_, q, f2) => fmtDate(d, f2));
  t = t.replace(/<%[-_]?\s*(\w+)\s*[-_]?%>/g, (m, v) => v in vars ? vars[v] : '');
  t = t.replace(/<%[\s\S]*?%>/g, '');
  return t;
}
const ledgerTemplate = (d) => `---\nmonth: ${fmtDate(d, 'YYYY-MM')}\ntags:\n  - учёт\n---\n# 💰 Учёт: ${fmtDate(d, 'MMMM YYYY')}\nКаждая строка: одна операция. На ноутбуке пишите прямо в таблицу, на телефоне удобнее кнопкой «💰 Расход / доход».\n\n${LEDGER_HEADER}\n\n## Итоги месяца\n\`\`\`dataviewjs\nawait dv.view("90_Шаблоны/Скрипты/finance", {period: "month", start: dv.current().file.name + "-01"})\n\`\`\`\n`;
function addLedgerRow(text, line) { // как money.js: строка в конец таблицы «Дата | …»
  const lines = text.split('\n'); const h = lines.findIndex((l) => /^\|\s*Дата\s*\|/.test(l));
  if (h === -1) return text.replace(/\s*$/, '') + '\n\n' + LEDGER_HEADER + '\n' + line + '\n';
  let j = h + 1; while (j < lines.length && /^\s*\|/.test(lines[j])) j++;
  if (/^\|(\s*\|)+\s*$/.test(lines[j - 1])) { lines.splice(j - 1, 1); j--; }
  lines.splice(j, 0, line); return lines.join('\n');
}

// ===== Правки заметок (чистые функции: те же применяются и к очереди) =====
function setFmScalar(text, key, val) {
  const { fm, body } = splitFM(text);
  const line = key + ':' + (val === '' || val == null ? '' : ' ' + val);
  if (fm == null) return '---\n' + line + '\n---\n' + text;
  const lines = fm.split(/\r?\n/); const i = lines.findIndex((l) => new RegExp('^' + key + '\\s*:').test(l));
  if (i < 0) lines.push(line); else lines[i] = line;
  return '---\n' + lines.join('\n') + '\n---\n' + body;
}
function sectionBounds(lines, re) {
  const h = lines.findIndex((l) => re.test(l)); if (h < 0) return null;
  let e = h + 1; while (e < lines.length && !/^#{1,6}\s/.test(lines[e])) e++;
  return [h, e];
}
function sectionAppend(text, re, heading, line) {
  let lines = text.split('\n'); let b = sectionBounds(lines, re);
  if (!b) return text.replace(/\s*$/, '') + '\n\n' + heading + '\n' + line + '\n';
  // убрать пустые заготовки «- » и «- [ ] »
  lines = lines.filter((l, i) => !(i > b[0] && i < b[1] && /^\s*-\s*(\[ \])?\s*$/.test(l)));
  b = sectionBounds(lines, re);
  let k = b[1]; while (k > b[0] + 1 && !lines[k - 1].trim()) k--;
  lines.splice(k, 0, line);
  return lines.join('\n');
}
function sectionItems(text, re, task) {
  const lines = text.split('\n'); const b = sectionBounds(lines, re); if (!b) return [];
  const out = []; let inCode = false;
  for (let i = b[0] + 1; i < b[1]; i++) {
    const l = lines[i]; if (/^```/.test(l)) { inCode = !inCode; continue; } if (inCode) continue;
    if (task) { const m = /^\s*-\s\[( |x|X)\]\s+(.+)$/.exec(l); if (m) out.push({ text: m[2].trim(), done: m[1] !== ' ' }); }
    else { const m = /^\s*-\s+(.+)$/.exec(l); if (m && !/^\[( |x|X)\]/.test(m[1])) out.push(m[1].trim()); }
  }
  return out;
}
function toggleTask(text, task, done) {
  const lines = text.split('\n'); const b = sectionBounds(lines, TASKS_RE); if (!b) return text;
  for (let i = b[0] + 1; i < b[1]; i++) { const m = /^(\s*-\s)\[( |x|X)\](\s+)(.+)$/.exec(lines[i]); if (m && m[4].trim() === task) { lines[i] = m[1] + '[' + (done ? 'x' : ' ') + ']' + m[3] + m[4]; break; } }
  return lines.join('\n');
}
// Заменить строки таблицы (по первому столбцу заголовка), при нужде — внутри раздела «## …»
function setTable(text, header, rows, section) {
  const lines = text.split('\n'); const body = rows.map((r) => '| ' + r.map((x) => String(x ?? '').replace(/\|/g, '/').trim()).join(' | ') + ' |');
  const secRe = section ? new RegExp('^#{1,6}\\s+' + section) : null;
  const b = secRe ? sectionBounds(lines, secRe) : [-1, lines.length];
  const block = ['| ' + header.join(' | ') + ' |', '|' + header.map(() => ' --- ').join('|') + '|', ...body];
  if (!b) return text.replace(/\s*$/, '') + '\n\n## ' + section + '\n' + block.join('\n') + '\n';
  let h = -1; for (let i = b[0] + 1; i < b[1]; i++) if (/^\s*\|/.test(lines[i]) && cells(lines[i])[0].toLowerCase() === header[0].toLowerCase()) { h = i; break; }
  if (h < 0) { let k = b[1]; while (k > b[0] + 1 && !lines[k - 1].trim()) k--; lines.splice(k, 0, '', ...block, ''); return lines.join('\n'); }
  let e = h + 2; while (e < lines.length && /^\s*\|/.test(lines[e])) e++;
  lines.splice(h + 2, e - h - 2, ...body); return lines.join('\n');
}
// Настройки с сайта: {type:'set', path, fm:{ключ: значение}, lists:{ключ: [..]}, tables:[{header, rows, section}]}
const settingsEdit = (op) => (t) => {
  for (const [k, v] of Object.entries(op.fm || {})) t = setFmScalar(t, k, v);
  for (const [k, v] of Object.entries(op.lists || {})) t = setFmList(t, k, v);
  for (const x of op.tables || []) t = setTable(t, x.header, x.rows, x.section);
  return t;
};
// Прочитать заметку настроек с учётом ещё не отправленных правок
async function readNote(path) {
  const f = await dbx.read(path); const ops = queue.all().filter((o) => (o.type === 'set' && o.path === path) || (path === P.invoices && INVOICE_OPS.includes(o.type)) || (path === P.plan && o.type === 'plan'));
  if (!ops.length) return f; const text = ops.reduce((t, o) => (o.type === 'set' ? settingsEdit(o) : o.type === 'plan' ? planEdit(o) : invoiceEdit(o))(t), f ? f.text : ''); return { text, rev: f && f.rev };
}

// ===== Оплаты по счетам: кто сколько должен заплатить по счёту и сколько уже заплатил =====
const INVOICE_OPS = ['invoice', 'invoicePay'];
const INV_HEADER = ['Плательщик', 'За что', 'Дата', 'По счёту', 'Оплачено', 'Валюта', 'Комментарий'];
const tableRow = (c) => '| ' + c.map((x) => String(x ?? '').replace(/\|/g, '/').trim()).join(' | ') + ' |';
const invoiceTemplate = () => `---\ntags:\n  - учёт\n---\n# 🧾 Оплаты по счетам\nКто и сколько должен заплатить по выставленному счёту. Оплаты удобно дописывать на сайте (раздел «Финансы»): там же каждая оплата записывается доходом в «Учёт». Вручную: в столбец «Оплачено» впишите общую сумму, которую уже заплатили.\n\n## Итого\n\`\`\`dataviewjs\nconst text = await app.vault.cachedRead(app.vault.getAbstractFileByPath(dv.current().file.path));\nconst num = (s) => { let t = String(s || "").replace(/[\\\\s\\\\u00a0]/g, ""); if (/^\\\\d{1,3}([.,]\\\\d{3})+$/.test(t)) t = t.replace(/[.,]/g, ""); return Number(t.replace(",", ".")) || 0; };\nconst rows = text.split("\\n").filter((l) => /^\\|/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.trim())).filter((c) => c[0] && c[0] !== "Плательщик" && !/^:?-+/.test(c[0]));\nconst f = (n) => Math.round(n).toLocaleString("ru-RU");\ndv.table(["Плательщик", "За что", "По счёту", "Оплачено", "Осталось"], rows.map((c) => [c[0], c[1], f(num(c[3])), f(num(c[4])), num(c[3]) - num(c[4]) > 0 ? "**" + f(num(c[3]) - num(c[4])) + " " + (c[5] || "сум") + "**" : "✅ оплачено"]));\n\`\`\`\n\n## Счета\n${tableRow(INV_HEADER)}\n| --- | --- | :--: | ---: | ---: | :--: | --- |\n`;
function invoiceEdit(op) {
  return (t) => {
    if (!t.trim()) t = invoiceTemplate();
    const lines = t.split('\n'); let h = lines.findIndex((l) => /^\|\s*Плательщик\s*\|/.test(l));
    if (h < 0) { lines.push('', '## Счета', tableRow(INV_HEADER), '| --- | --- | :--: | ---: | ---: | :--: | --- |'); h = lines.length - 2; }
    let e = h + 2; while (e < lines.length && /^\s*\|/.test(lines[e])) e++;
    if (op.type === 'invoice') lines.splice(e, 0, tableRow([op.payer, op.what, op.dateStr, op.total, op.paid || 0, op.cur, op.note || '']));
    else for (let i = h + 2; i < e; i++) { const c = cells(lines[i]); if (c[0] === op.payer && c[1] === op.what && c[2] === op.dateStr) { c[4] = String(num(c[4]) + op.amount); while (c.length < 7) c.push(''); lines[i] = tableRow(c); break; } }
    return lines.join('\n');
  };
}

// ===== План расходов: что и когда нужно оплатить. op.action: add, done (с датой next, если расход повторяется), remove =====
const PLAN_HEADER = ['Что оплатить', 'Сумма', 'Валюта', 'Когда', 'Категория', 'Повтор', 'Оплачено'];
const planTemplate = () => `# План расходов\nЧто и когда нужно оплатить. Удобнее вести на сайте (раздел «Финансы», «План»): там же оплата записывается расходом в «Учёт».\n\n${tableRow(PLAN_HEADER)}\n| --- | ---: | :--: | :--: | --- | --- | :--: |\n`;
function planEdit(op) {
  return (t) => {
    if (!t.trim()) t = planTemplate();
    const lines = t.split('\n'); let h = lines.findIndex((l) => /^\|\s*Что оплатить\s*\|/.test(l));
    if (h < 0) { lines.push('', tableRow(PLAN_HEADER), '| --- | ---: | :--: | :--: | --- | --- | :--: |'); h = lines.length - 2; }
    let e = h + 2; while (e < lines.length && /^\s*\|/.test(lines[e])) e++;
    if (op.action === 'add') { lines.splice(e, 0, tableRow([op.name, op.amount, op.cur, op.dateStr, op.cat, op.repeat ? 'каждый месяц' : '', ''])); return lines.join('\n'); }
    for (let i = h + 2; i < e; i++) {
      const c = cells(lines[i]); if (c[0] !== op.name || num(c[1]) !== op.amount || c[3] !== op.dateStr || c[6]) continue;
      if (op.action === 'remove') lines.splice(i, 1);
      else { while (c.length < 7) c.push(''); if (op.next) c[3] = op.next; else c[6] = 'да'; lines[i] = tableRow(c); }
      break;
    }
    return lines.join('\n');
  };
}
const cleanName = (s) => String(s).replace(/[\\/:*?"<>|#^\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
const dayEdit = (op) => op.type === 'task' ? (t) => sectionAppend(t, TASKS_RE, '### 2. Задачи дня', '- [ ] ' + op.text)
  : op.type === 'taskToggle' ? (t) => toggleTask(t, op.text, op.done)
  : op.type === 'note' ? (t) => sectionAppend(t, NOTES_RE, '### 3. Заметки дня', '- ' + op.text)
  : op.type === 'mood' ? (t) => setFmScalar(t, 'mood', op.value)
  : op.type === 'habit' ? (t) => { const list = fmList(splitFM(t).fm, 'habits_done').filter((x) => x !== op.name); return setFmList(t, 'habits_done', op.on ? [...list, op.name] : list); }
  : op.type === 'habits' ? (t) => setFmList(t, 'habits_done', op.list) : null;

function trainingNote(op, name) {
  const d = parseDate(op.date); const ex = (op.ex || []).filter((r) => r[0]);
  const body = op.sport === 'зал'
    ? '## Упражнения\n| Упражнение | Подходы × повторы | Вес, кг |\n| ---------- | :---------------: | :-----: |\n' + (ex.length ? ex : [['', '', '']]).map((r) => `| ${r.map((x) => String(x || '').replace(/\|/g, '/')).join(' | ')} |`).join('\n') + '\n'
    : '## Как прошло\n- Темп / самочувствие: ' + (op.note || '') + '\n';
  return `---\nday: ${iso(d)}\nsport: ${op.sport}\nkm: ${op.km || ''}\nm: ${op.m || ''}\nmin: ${op.min || ''}\nfeeling: ${op.feeling || ''}\ntags:\n  - тренировка\n---\n# ${name}\nДень: [[01 Ежедневные заметки/${dmy(d)}|${dmy(d)}]]\n\n${body}${op.sport === 'зал' && op.note ? '\n- ' + op.note + '\n' : ''}\n## Заметки\n- Самочувствие (1–10) запишите в свойство \`feeling\`.\n`;
}
function sourceNote(op) {
  const today = iso(new Date());
  return `---\nkind: ${op.kind}\nauthor: "${String(op.author || '').replace(/"/g, "'")}"\nurl: \ntopics:\nstatus: ${op.status}\nrating: ${op.rating || ''}\nstarted: ${op.status === 'в планах' ? '' : today}\nfinished: ${op.status === 'готово' ? today : ''}\ntags:\n  - источник\n---\n# ${op.title}\n**${op.kind}** · ${op.author || ''}\n\`\`\`dataviewjs\nawait dv.view("90_Шаблоны/Скрипты/choice", {key: "status", label: "Статус", options: ["в планах", "в процессе", "готово"]})\n\`\`\`\n\n## Кратко (2–3 предложения своими словами)\n- \n\n## Главные мысли\n1. \n2. \n3. \n\n## Цитаты\n> \n\n## Мой анализ\n- Согласен / не согласен: \n- Сильные стороны: \n- Слабые стороны: \n\n## Что применю в жизни\n- [ ] \n`;
}
// Чтение папки с кэшем: заметка скачивается заново, только если её rev изменился
const fileCache = LS.get('c_files', {});
async function readFolder(folder, { recursive = false, only = null } = {}, parse) {
  const files = (await dbx.list(folder, recursive)).filter((e) => /\.md$/i.test(e.path) && (!only || only(e.path)));
  const out = await Promise.all(files.map(async (e) => {
    const c = fileCache[e.path]; if (c && c.rev === e.rev) return c.v;
    const f = await dbx.read(e.path); if (!f) return null;
    const v = parse(f.text, e.path); fileCache[e.path] = { rev: f.rev, v }; return v;
  }));
  const keep = new Set(files.map((e) => e.path));
  for (const k of Object.keys(fileCache)) if (k.startsWith(folder + '/') && !keep.has(k)) delete fileCache[k];
  LS.set('c_files', fileCache);
  return out.filter(Boolean);
}

// ===== Очередь: всё, что ещё не дошло до Dropbox =====
const queue = { all: () => LS.get('queue', []), save: (q) => { LS.set('queue', q); showQueue(); } };
async function apply(op) {
  const edit = dayEdit(op);
  if (edit) { const d = parseDate(op.date); await dbx.modify(`${P.daily}/${dmy(d)}.md`, edit, () => dailyFromTemplate(d)); }
  else if (op.type === 'money') {
    const d = parseDate(op.date); const clean = (s) => String(s ?? '').replace(/\|/g, '/').trim();
    const line = `| ${dmy(d)} | ${clean(op.account)} | ${op.income ? 'Доход' : 'Расход'} | ${op.amount} | ${op.cur} | ${clean(op.cat)} | ${clean(op.note)} |`;
    await dbx.modify(`${P.ledger}/${fmtDate(d, 'YYYY-MM')}.md`, (t) => addLedgerRow(t, line), async () => ledgerTemplate(d));
  } else if (op.type === 'training') {
    const base = `${dmy(parseDate(op.date))} ${op.sport[0].toUpperCase() + op.sport.slice(1)}`;
    for (let i = 1; i < 20; i++) { const name = i === 1 ? base : `${base} ${i}`; if (await dbx.write(`${P.trainings}/${name}.md`, trainingNote(op, name))) return; }
    throw new Error('Не удалось создать заметку тренировки');
  } else if (op.type === 'source') {
    const base = `${P.sources}/${KINDS[op.kind]}/${cleanName(op.title)}`;
    for (let i = 1; i < 20; i++) { if (await dbx.write(`${base}${i === 1 ? '' : ' ' + i}.md`, sourceNote(op))) return; }
    throw new Error('Не удалось создать заметку');
  } else if (INVOICE_OPS.includes(op.type)) {
    await dbx.modify(P.invoices, invoiceEdit(op), async () => invoiceTemplate());
  } else if (op.type === 'plan') {
    await dbx.modify(P.plan, planEdit(op), async () => planTemplate());
  } else if (op.type === 'set') {
    await dbx.modify(op.path, settingsEdit(op), async () => '');
  } else if (op.type === 'sourceSet') {
    await dbx.modify(op.path, (t) => { let x = setFmScalar(t, 'status', op.status); if (op.rating !== undefined) x = setFmScalar(x, 'rating', op.rating);
      if (op.status === 'готово' && !fmVal(splitFM(x).fm, 'finished')) x = setFmScalar(x, 'finished', iso(new Date()));
      if (op.status !== 'в планах' && !fmVal(splitFM(x).fm, 'started')) x = setFmScalar(x, 'started', iso(new Date())); return x; }, async () => { throw new Error('Заметка не найдена: ' + op.path); });
  }
}
let flushing = false;
async function flush() {
  if (flushing || !LS.get('tok', null)) return; flushing = true;
  try {
    let q = queue.all();
    while (q.length) {
      const op = q[0];
      if (op.type === 'habits' && q.some((x, i) => i > 0 && x.type === 'habits' && x.date === op.date)) { q.shift(); queue.save(q); continue; }
      await apply(op); q = queue.all(); q.shift(); queue.save(q);
    }
    setStatus('✓');
  } catch (e) { setStatus('⏳ не отправлено: ' + (navigator.onLine ? e.message : 'нет интернета')); }
  finally { flushing = false; }
}
function push(op) { const q = queue.all(); q.push(op); queue.save(q); flush(); }
function setStatus(t) { $('#status').textContent = t==='✓'?'✓ Обновлено':t==='↻'?'Обновляю…':t; }
function showQueue() { const n = queue.all().length; $('#queue-info').textContent = n ? `Ждут отправки: ${n}` : 'Всё отправлено в Obsidian.'; if (n) setStatus(`⏳ в очереди: ${n}`); }

// ===== Данные из хранилища (с кэшем, чтобы работало и без интернета) =====
const state = { habits: LS.get('c_habits', []), done: LS.get('c_done', {}), days: LS.get('c_days', {}), fin: LS.get('c_fin', null), dayText: LS.get('c_day', ''), sched: LS.get('c_sched', null), sport: LS.get('c_sport', null), goals: LS.get('c_goals', null) };
const pendingFor = (date, text) => queue.all().filter((o) => o.date === date && dayEdit(o)).reduce((t, o) => dayEdit(o)(t), text);

// ===== Помощники интерфейса =====
const last = (n) => { const a = []; const t = new Date(); t.setHours(12, 0, 0, 0); for (let i = n - 1; i >= 0; i--) { const d = new Date(t); d.setDate(t.getDate() - i); a.push(d); } return a; };
const monday = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const noData = () => el('p', { class: 'muted' }, LS.get('tok', null) ? 'Загрузка…' : 'Подключите Dropbox в разделе «Настройки».');
// Кнопки вместо выпадающего списка; выбранное значение лежит в .value
function chips(values, value, onPick) {
  const box = el('div', { class: 'chips' });
  const set = (v) => { box.value = v; for (const b of box.children) { const on = b.textContent === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
  values.forEach((v) => box.append(el('button', { type: 'button', on: { click: () => { set(v); if (onPick) onPick(v); } } }, v)));
  set(value); return box;
}
function inputRow(ph, onAdd) {
  const i = el('input', { placeholder: ph, 'aria-label': ph }); const go = () => { const v = i.value.trim(); if (!v) return; onAdd(v.replace(/\n/g, ' ')); i.value = ''; };
  i.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  return el('div', { class: 'row', style: 'flex-wrap:nowrap;margin-top:8px' }, i, el('button', { type: 'button', on: { click: go } }, 'Добавить'));
}
// Задачи и настроение одного дня: то, что нужно спискам и статистике
const dayInfo = (text) => ({ tasks: sectionItems(text, TASKS_RE, true), mood: fmVal(splitFM(text).fm, 'mood') });
function saveDays() { LS.set('c_done', state.done); LS.set('c_days', state.days); }
function dayOp(op, date = iso(new Date())) {
  op.date = date; const day = state.days[date] ||= { tasks: [], mood: '' };
  if (date === iso(new Date())) { state.dayText = dayEdit(op)(state.dayText || ''); LS.set('c_day', state.dayText); state.days[date] = dayInfo(state.dayText); }
  else if (op.type === 'task') day.tasks.push({ text: op.text, done: false });
  else if (op.type === 'taskToggle') { const t = day.tasks.find((x) => x.text === op.text); if (t) t.done = op.done; }
  if (op.type === 'habit') { const s = new Set(state.done[date] || []); if (op.on) s.add(op.name); else s.delete(op.name); state.done[date] = [...s]; }
  saveDays(); push(op); renderToday(); renderTracker(); renderStats();
}
const cols = (vals, labels, cls, fmt) => { const max = Math.max(1, ...vals); return el('div', { class: 'cols' }, ...vals.map((v, i) => el('div', { title: fmt ? fmt(v) : String(v) }, el('span', {}, v ? (fmt ? fmt(v) : String(v)) : ''), el('i', { class: cls || '', style: `height:${Math.round(v / max * 60)}px` }), labels[i]))); };
