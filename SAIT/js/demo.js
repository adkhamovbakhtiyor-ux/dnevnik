'use strict';
// ТОЛЬКО ДЛЯ ПРОБНОЙ ВЕРСИИ. Удалить перед выкладкой: вместо Dropbox показывает примерные данные из памяти.
(() => {
if (['dnevnik.adkhamovbakhtiyor.workers.dev'].includes(location.hostname)) return;
const V = (() => {
const t=new Date(),p=n=>String(n).padStart(2,'0'),D=o=>{const d=new Date(t);d.setDate(d.getDate()-o);return d},dm=d=>`${p(d.getDate())}.${p(d.getMonth()+1)}.${d.getFullYear()}`,is=d=>`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
const H=['Подъём в 6:00','Зарядка','Чтение 30 минут','Английский','Без сладкого','Вода 2 литра','Сон до 23:00'];
const day=(done,tasks,notes)=>`---\nmood:\nenergy:\nsleep:\nhabits_done:\n${done.map(h=>'  - '+h).join('\n')}\n---\n### 1. Главное сегодня\n- \n### План дня\n| № | Начало | Конец | Дело | Результат |\n|---|---|---|---|---|\n| 1 |  |  |  |  |\n| 2 |  |  |  |  |\n| 3 |  |  |  |  |\n### 2. Задачи дня\n${tasks}\n### 3. Заметки дня\n${notes}\n### Рефлексия дня\n- **Что получилось:** \n- **Что не получилось:** \n- **За что благодарен:** \n- **Урок дня:** \n`;
const v={'05 Дисциплина/Дисциплина.md':`---\nhabits:\n${H.map(h=>'  - '+h).join('\n')}\n---\n`,
'05 Дисциплина/Распорядок.md':`---\nweekend:\n  - вс\n---\n## Будни\n| № | Дело | Начало | Конец |\n|---|---|---|---|\n${[['Подъём, зарядка','06:00','06:30'],['Завтрак','06:30','07:00'],['Чтение','07:00','08:00'],['Работа','09:00','13:00'],['Обед','13:00','14:00'],['Работа','14:00','18:00'],['Спорт','18:30','19:30'],['Семья, ужин','19:30','21:00'],['Итоги дня','22:00','22:30'],['Сон','23:00','06:00']].map((r,i)=>`| ${i+1} | ${r.join(' | ')} |`).join('\n')}\n## Выходные\n`,
'05 Дисциплина/Спорт.md':`---\ngoal_run_km_week: 15\ngoal_swim_m_week: 1500\ngoal_gym_week: 2\n---\n`,
'03 Финансы/Бюджет.md':`---\nusd_rate: 12000\nround_step: 1000\nfund_goal: 50000000\nfund_now: 12000000\nfund_currency: сум\nfund_percent: 10\ncategories:\n  - Еда\n  - Транспорт\n  - Дом\n  - Семья\n  - Здоровье\n  - Другое\nincome_categories:\n  - Зарплата\n  - Оплата по счёту\n---\n| Счёт | Валюта | Начало |\n|---|---|---|\n| Наличные | сум | 1000000 |\n| Карта | сум | 3000000 |\n| Доллары | USD | 500 |\n\n| Бюджет | Категории | Лимит | Валюта |\n|---|---|---|---|\n| Еда | Еда | 3000000 | сум |\n| Транспорт | Транспорт | 800000 | сум |\n| Семья | Семья | 2000000 | сум |\n`,
'03 Финансы/Оплаты по счетам.md':`| Плательщик | За что | Дата | По счёту | Оплачено | Валюта | Комментарий |\n|---|---|---|---|---|---|---|\n| Филиал 1 | Оборудование | 10.12.2026 | 4000000 | 3000000 | сум | аванс |\n`,
'03 Финансы/Учёт/2026-12.md':`| Дата | Счёт | Тип | Сумма | Валюта | Категория | Комментарий |\n|---|---|---|---|---|---|---|\n${Array.from({length:18},(_,i)=>`| ${dm(D(i))} | ${i%3?'Карта':'Наличные'} | ${i%9==4?'Доход':'Расход'} | ${i%9==4?4500000:45000+i*17000} | сум | ${i%9==4?'Зарплата':['Еда','Транспорт','Семья','Дом'][i%4]} | ${['Обед','Такси','Подарок','Магазин'][i%4]} |`).join('\n')}\n`};
for(let i=0;i<12;i++)v[`01 Ежедневные заметки/${dm(D(i))}.md`]=day(H.filter((_,j)=>(i+j)%3),i?'- [x] Дело':'- [x] Отправить счёт филиалу\n- [ ] Подготовить отчёт\n- [ ] Позвонить родителям',i?'- ':'- Идея для урока по робототехнике');
v['90_Шаблоны/Шаблон Ежедневных заметок.md']=day([],'- [ ] ','- ');
[['бег','km: 5.2',1],['зал','km:',3],['плавание','m: 800',5],['бег','km: 4',8]].forEach(([s,k,o])=>v[`05 Дисциплина/Тренировки/${dm(D(o))} ${s}.md`]=`---\nday: ${is(D(o))}\nsport: ${s}\n${k}\nmin: 40\nfeeling: 8\n---\n`);
[['Книга','Атомные привычки','Джеймс Клир','в процессе'],['Фильм','Интерстеллар','Нолан','готово'],['Книга','Самый богатый человек в Вавилоне','Клейсон','в планах']].forEach(r=>v[`06 Академия/Источники/${r[0]}/${r[1]}.md`]=`---\nkind: ${r[0]}\nauthor: ${r[2]}\nstatus: ${r[3]}\nrating:\n---\n`);
v['02 Цели/Год/Накопить фонд.md']='---\nlevel: year\nstatus: active\ndeadline: 2027-12-31\nprogress: 24\n---\n- [x] Открыть счёт\n- [ ] Откладывать 10%\n';
v['04 Проекты/Курс/Курс.md']='---\narea: Робототехника\nstatus: active\ndeadline: 2027-02-01\n---\n- [ ] План уроков\n';
v['09 Знания/Идеи/Дети учатся через игру.md']='---\nstage: x\n---\n# Дети учатся через игру\nТекст';
const F=o=>dm(D(-o));
v['03 Финансы/План расходов.md']=`# План расходов\n\n| Что оплатить | Сумма | Валюта | Когда | Категория | Повтор | Оплачено |\n| --- | ---: | :--: | :--: | --- | --- | :--: |\n| Интернет | 150000 | сум | ${F(2)} | Дом | каждый месяц |  |\n| Подарок сыну | 600000 | сум | ${F(4)} | Семья |  |  |\n| Аренда | 3500000 | сум | ${F(9)} | Дом | каждый месяц |  |\n`;
v['05 Дисциплина/Спорт.md']+='\n## План недели\n| День недели | Тренировка |\n| --- | --- |\n| пн | Бег 5 км |\n| вт |  |\n| ср | Зал |\n| чт |  |\n| пт | Бег 5 км |\n| сб | Плавание |\n| вс |  |\n';
v[`01 Ежедневные заметки/${F(1)}.md`]=day([],'- [ ] Забрать документы','- ');
{const k=`01 Ежедневные заметки/${dm(D(1))}.md`;v[k]=v[k].replace('- [x] Дело','- [x] Оплатить связь\n- [ ] Написать план урока')}
for(let i=1;i<12;i++){const k=`01 Ежедневные заметки/${dm(D(i))}.md`;v[k]=v[k].replace('mood:','mood: '+['Хорошо','Нормально','Отлично','Хорошо','Так себе'][i%5])}
v['02 Цели/Месяц/Английский до B1.md']=`---\nlevel: month\nstatus: active\ndeadline: ${is(D(-20))}\nprogress: 40\n---\n- [x] Выбрать учебник\n- [x] Найти собеседника\n- [ ] Пройти 10 уроков\n- [ ] Сдать пробный тест\n`;
return v;

})();
const stamp = Date.now(); let n = 0; const rev = {}; for (const k of Object.keys(V)) rev[k] = stamp + '-' + n++;
const rel = (p) => (p || '').split('/').slice(4).join('/');
const real = window.fetch.bind(window);
const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
window.fetch = async (url, opt = {}) => {
  url = String(url && url.url || url);
  if (url.includes('content.dropboxapi.com')) {
    const k = rel(JSON.parse(opt.headers['Dropbox-API-Arg']).path);
    if (url.includes('upload')) { const mode = JSON.parse(opt.headers['Dropbox-API-Arg']).mode; if (mode['.tag'] === 'add' && k in V) return json({ error_summary: 'path/conflict/file' }, 409); V[k] = new TextDecoder().decode(opt.body); rev[k] = stamp + '-' + n++; return json({ rev: rev[k] }); }
    if (!(k in V)) return json({ error_summary: 'path/not_found' }, 409);
    return new Response(V[k], { headers: { 'Dropbox-API-Result': JSON.stringify({ rev: rev[k] }) } });
  }
  if (url.includes('api.dropboxapi.com')) {
    const a = JSON.parse(opt.body); const k = rel(a.path), root = (a.path || '').split('/').slice(0, 4).join('/');
    return json({ has_more: false, entries: Object.keys(V).filter((x) => x.startsWith(k + '/')).map((x) => ({ '.tag': 'file', name: x.split('/').pop(), path_display: root + '/' + x, rev: rev[x], server_modified: '2026-12-20T10:00:00Z' })) });
  }
  return real(url, opt);
};
for (const k of Object.keys(localStorage)) if (k.startsWith('md_')) localStorage.removeItem(k);
localStorage.setItem('md_tok', JSON.stringify({ refresh: 'demo', access: 'demo', exp: Date.now() + 9e9 }));
addEventListener('DOMContentLoaded', () => { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Пробная версия: данные примерные, в Obsidian ничего не записывается.'; document.querySelector('main').prepend(p); });
})();
