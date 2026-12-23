'use strict';
// ===== Часы: время, погода, отсчёт до следующего дела и напоминания (как в Navigators) =====
const CITIES = { 'Ташкент': [41.31, 69.28], 'Самарканд': [39.65, 66.96], 'Бухара': [39.77, 64.42], 'Андижан': [40.78, 72.34], 'Наманган': [41, 71.67], 'Фергана': [40.39, 71.78], 'Карши': [38.86, 65.79], 'Термез': [37.22, 67.28], 'Навои': [40.1, 65.38], 'Джизак': [40.12, 67.84], 'Гулистан': [40.49, 68.78], 'Ургенч': [41.55, 60.63], 'Нукус': [42.46, 59.6] };
const city = () => { const c = LS.get('city', 'Ташкент'); return c in CITIES ? c : 'Ташкент'; };
const WX_TEXT = { storm: 'гроза', snow: 'снег', rain: 'дождь', fog: 'туман', cloudy: 'пасмурно', partly: 'облачно', clear: 'ясно' };
const CLOUD = 'M7 17h10a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7 9.2 4 4 0 0 0 7 17z', CLOUD_UP = 'M7 14h10a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7 6.2 4 4 0 0 0 7 14z';
const WX_ICON = { storm: CLOUD_UP + 'M12 14l-2 4h4l-2 4', snow: CLOUD_UP + 'M8 18v.1M12 20v.1M16 18v.1', rain: CLOUD_UP + 'M8 17l-1 3M12 17l-1 3M16 17l-1 3', fog: 'M4 8h16M6 12h12M4 16h16', cloudy: CLOUD, partly: CLOUD + 'M6 6L5 5M10 4V3M3.5 9.5h-1', clear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4' };
const wxKind = (s) => /thunder/.test(s) ? 'storm' : /snow|sleet/.test(s) ? 'snow' : /rain/.test(s) ? 'rain' : /fog/.test(s) ? 'fog' : /^cloudy/.test(s) ? 'cloudy' : /partlycloudy|fair/.test(s) ? 'partly' : 'clear';
function wxIcon(kind) { const x = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); x.setAttribute('viewBox', '0 0 24 24'); x.setAttribute('role', 'img'); x.setAttribute('aria-label', WX_TEXT[kind]); x.setAttribute('class', 'wx'); const p = document.createElementNS(x.namespaceURI, 'path'); p.setAttribute('d', WX_ICON[kind]); x.append(p); return x; }
const deg = (n) => (Math.round(n) > 0 ? '+' : '') + Math.round(n) + '°';
const hm = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };

let wx = null, wxBusy = false; // { city, at, hours: [{ t, temp, wind, rain, kind }] }
async function loadWeather() {
  const name = city(); const c = LS.get('c_wx', null); wx = c && c.city === name ? c : null;
  if (wxBusy || (wx && Date.now() - wx.at < 3 * 36e5)) return;
  wxBusy = true;
  try {
    const [lat, lon] = CITIES[name]; const r = await fetch(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`); if (!r.ok) return;
    const rows = (await r.json()).properties.timeseries;
    const hours = rows.filter((x) => x.data.next_1_hours).slice(0, 48).map((x) => ({ t: Date.parse(x.time), temp: x.data.instant.details.air_temperature, wind: x.data.instant.details.wind_speed, rain: x.data.next_1_hours.details.precipitation_amount || 0, kind: wxKind(x.data.next_1_hours.summary.symbol_code) }));
    if (name === city()) { wx = { city: name, at: Date.now(), hours }; LS.set('c_wx', wx); }
  } catch { /* без погоды часы работают как обычно */ } finally { wxBusy = false; tickClock(); if (name !== city()) loadWeather(); }
}
const wxNow = () => wx && wx.hours.filter((h) => h.t <= Date.now() && Date.now() - h.t < 36e5).pop();

const left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}:${pad(m)}` : `${pad(m)}:${pad(s % 60)}`; };
const put = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
const ring = (id, part) => $(id).style.setProperty('--p', Math.round(Math.min(1, Math.max(0, part)) * 1000) / 10 + '%');
// Три круга: время (кольцо показывает секунды), погода, отсчёт (кольцо показывает, сколько дела прошло или последний час до него)
function tickClock() {
  const now = Date.now(); const { current, next } = dayPlan(now); const w = wxNow();
  put('#ck-time', hm(now)); put('#ck-date', fmtDate(new Date(now), 'D MMMM')); ring('#dl-time', new Date(now).getSeconds() / 60);
  put('#ck-temp', w ? deg(w.temp) : '–'); put('#ck-sky', w ? WX_TEXT[w.kind] : 'нет погоды');
  const i = $('#ck-icon'), kind = w ? w.kind : 'cloudy'; if (i.dataset.kind !== kind) { i.dataset.kind = kind; i.replaceChildren(wxIcon(kind)); }
  put('#ck-label', current ? 'до конца' : next ? 'до дела' : '');
  put('#ck-left', current ? left(current.b - now) : next ? left(next.a - now) : '–');
  const tomorrow = next && new Date(next.a).getDate() !== new Date(now).getDate();
  put('#ck-next', current ? current.name : next ? `${next.name} ${tomorrow ? 'завтра ' : ''}в ${next.start}` : 'дел нет');
  ring('#dl-plan', current ? (now - current.a) / (current.b - current.a) : next ? 1 - (next.a - now) / 36e5 : 0);
  if ($('#dlg-clock').open) put('#big-time', hm(now) + ':' + pad(new Date(now).getSeconds()));
  remind(now);
}

// Напоминания: за 10 минут и в момент начала. Работают, пока сайт открыт.
function remind(now) {
  if (!LS.get('remind', false)) return;
  const seen = LS.get('reminded', {}); let changed = false;
  for (const r of dayPlan(now).items) {
    const wait = r.a - now; const step = wait <= 0 && wait > -3e5 ? 'start' : wait > 0 && wait <= 6e5 ? 'soon' : ''; const key = r.a + r.name + step;
    if (!step || seen[key]) continue;
    seen[key] = now; changed = true;
    const title = step === 'start' ? `Пора: ${r.name}` : `Через ${Math.ceil(wait / 6e4)} мин: ${r.name}`; notify(title, `${r.start}–${r.end}`);
  }
  if (changed) { for (const k of Object.keys(seen)) if (now - seen[k] > 1728e5) delete seen[k]; LS.set('reminded', seen); }
}
async function notify(title, body) {
  toast(`${title}, ${body}`);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const o = { body, icon: 'icon-192.png', tag: title };
  try { const reg = await navigator.serviceWorker?.getRegistration(); if (reg) await reg.showNotification(title, o); else new Notification(title, o); } catch { /* сообщение на сайте уже показано */ }
}

function openClock() {
  const now = Date.now(), w = wxNow(); const body = $('#clock-body');
  const kids = [el('strong', { id: 'big-time' }, hm(now) + ':' + pad(new Date(now).getSeconds())), el('div', { class: 'muted' }, fmtDate(new Date(now), 'dddd, D MMMM YYYY'))];
  if (wx && w) {
    const hours = wx.hours.filter((h) => h.t + 36e5 > now).slice(0, 18); const temps = hours.map((h) => h.temp);
    kids.push(el('h3', {}, `Погода: ${wx.city}`), el('p', {}, `Сейчас ${deg(w.temp)}, ${WX_TEXT[w.kind]}, ветер ${Math.round(w.wind)} м/с. Дальше от ${deg(Math.min(...temps))} до ${deg(Math.max(...temps))}${hours.some((h) => h.rain >= 0.3) ? ', возможны осадки' : ', без осадков'}.`),
      el('div', { class: 'hours', tabindex: '0', role: 'group', 'aria-label': 'Погода по часам' }, ...hours.map((h) => el('div', {}, el('small', {}, hm(h.t)), wxIcon(h.kind), el('b', {}, deg(h.temp))))),
      el('small', {}, 'Данные: MET Norway (yr.no), CC BY 4.0'));
  } else kids.push(el('p', { class: 'muted' }, 'Погода пока не загрузилась.'));
  const { items, current } = dayPlan(now); const today = new Date(now).getDate();
  const soon = items.filter((r) => r === current || (r.a > now && new Date(r.a).getDate() === today));
  kids.push(el('h3', {}, 'До конца дня'), ...soon.map((r) => el('div', { class: 'sched' + (r === current ? ' now' : '') }, el('b', {}, `${r.start}–${r.end}`), el('span', {}, r.name))));
  if (!soon.length) kids.push(el('p', { class: 'muted' }, 'На сегодня больше дел нет.'));
  const on = LS.get('remind', false);
  kids.push(el('button', { type: 'button', class: on ? 'ghost' : 'big', on: { click: async () => {
    if (on) { LS.set('remind', false); toast('Напоминания выключены'); } else {
      const p = 'Notification' in window ? await Notification.requestPermission() : 'denied'; LS.set('remind', true);
      toast(p === 'granted' ? 'Напоминания включены' : 'Напоминания будут только внутри сайта');
    } openClock();
  } } }, on ? 'Выключить напоминания' : 'Напоминать о делах'), el('p', { class: 'muted' }, 'За 10 минут до дела и когда оно начинается. Работает, пока сайт открыт.'));
  body.replaceChildren(...kids); if (!$('#dlg-clock').open) openSheet('dlg-clock');
}
$('#clock').onclick = openClock;
{
  const pick = $('#wx-city'); pick.append(...Object.keys(CITIES).map((c) => el('option', { value: c }, c))); pick.value = city();
  pick.onchange = () => { LS.set('city', pick.value); wx = null; tickClock(); loadWeather(); };
}
setInterval(tickClock, 1000); setInterval(loadWeather, 18e5);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tickClock(); loadWeather(); } });
