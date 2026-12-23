'use strict';
const reader=$('#reading'),page=$('#read-page');
let changedThought=false,readingSeq=0,writingThought=false;
const knowledge=['09 Знания/Идеи','09 Знания/Темы','09 Знания/Эссе'];
function showPage(title){
 $('#reading-title').textContent=title;page.replaceChildren();changedThought=false;
 if(!reader.open)reader.showModal();
 reader.scrollTop=0;return ++readingSeq;
}
function closeReading(){
 if(writingThought)return;
 if(changedThought&&!confirm('Закрыть без сохранения мысли?'))return;
 changedThought=false;readingSeq++;reader.close();page.replaceChildren();
}
$('#close-reading').onclick=closeReading;
reader.oncancel=e=>{e.preventDefault();closeReading()};
window.addEventListener('beforeunload',e=>{if(changedThought){e.preventDefault();e.returnValue=''}});
function bookBtn(text,click){return el('button',{class:'ghost',on:{click}},text)}
function cleanBook(text){
 return splitFM(text).body.replace(/^\x60\x60\x60[^\n]*\n[\s\S]*?^\x60\x60\x60.*$/gm,'').replace(/<%[\s\S]*?%>/g,'')
 // только для чтения: убираем разметку и пустые заготовки
 .replace(/^\s*\|[\s|:\-\d]*\|\s*$/gm,'').replace(/^\s*\|(.*)\|\s*$/gm,(_,r)=>r.split('|').map(c=>c.trim()).filter(Boolean).join(' · '))
 .replace(/^(\s*)- \[[xX]\] +(?=\S)/gm,'$1✓ ').replace(/^(\s*)- \[ \] +(?=\S)/gm,'$1○ ').replace(/^\s*- (\[ \])?\s*$/gm,'')
 .replace(/^#{1,6} +/gm,'').replace(/\*\*/g,'').replace(/\n{3,}/g,'\n\n').trim();
}
const bookName=p=>p.split('/').pop().slice(0,-3);
function connectBook(){
 if(LS.get('tok',null))return true;
 page.append(el('p',{},'Для доступа к заметкам подключите Dropbox.'),bookBtn('В настройки',()=>{closeReading();show('more')}));return false;
}
async function bookIndex(i=0){
 const days=i===3,seq=showPage(days?'Архив дней':'Книга мыслей');
 if(!connectBook())return;
 if(!days){
 const tabs=el('div',{class:'row'});
 ['Идеи','Темы','Эссе'].forEach((s,j)=>{const b=bookBtn(s,()=>bookIndex(j));b.classList.toggle('ghost',j!==i);tabs.append(b)});
 page.append(tabs);
 }
 const search=el('input',{type:'search',placeholder:days?'Дата, например 21.12':'Поиск по названию'});
 const list=el('div',{},'Загрузка…');page.append(search,list);
 try{
 const rows=(await dbx.list(days?P.daily:knowledge[i],false)).map(f=>f.path).filter(p=>/\.md$/i.test(p)&&(!days||/^\d\d\.\d\d\.\d{4}$/.test(bookName(p))));
 if(seq!==readingSeq)return;
 rows.sort((a,b)=>days?parseDate(bookName(b))-parseDate(bookName(a)):bookName(a).localeCompare(bookName(b),'ru'));
 search.oninput=()=>{
 const items=rows.filter(p=>bookName(p).toLowerCase().includes(search.value.trim().toLowerCase()));
 list.replaceChildren(...items.map((p,j)=>bookBtn(bookName(p),()=>readBook(items,j,i))));
 if(!items.length)list.textContent=rows.length?'Нет совпадений':'Записей пока нет.';
 };search.oninput();
 }catch(e){if(seq===readingSeq)list.textContent=e.message}
}
async function readBook(items,j,i){
 const path=items[j],seq=showPage(bookName(path));
 const row=el('div',{class:'row'},bookBtn('К списку',()=>bookIndex(i)));
 for(const [k,name] of [[j+1,'←'],[j-1,'→']])if(items[k])row.append(bookBtn(name,()=>readBook(items,k,i)));
 const text=el('div',{class:'book-text'},'Загрузка…');page.append(row,text);
 try{
 const f=await dbx.read(path);if(seq!==readingSeq)return;
 if(f)showLinkedText(text,f.text,()=>readBook(items,j,i));else text.textContent='Запись не найдена.';
 }catch(e){text.textContent=e.message}
}
function newThought(initial=''){
 const seq=showPage('Новая мысль');
 if(!connectBook())return;
 const root=dbx.root(),d=new Date();
 const title=el('input',{maxlength:95,placeholder:'Одна мысль — одно название'});
 const body=el('textarea',{rows:4,placeholder:'Что я понял своими словами?'});
 body.value=initial;
 const example=el('textarea',{rows:2,placeholder:'Где это пригодится?'});
 const linked=el('select',{},el('option',{value:''},'Без связи'));
 const topic=el('select',{},el('option',{value:''},'Без темы'));
 const source=el('select',{},el('option',{value:''},'Моя мысль'));
 const field=el('fieldset'),msg=el('p',{role:'status'}),save=el('button',{},'Сохранить в Obsidian');
 for(const [name,input] of [['Название',title],['Мысль',body],['Пример',example],['Источник',source],['Тема',topic],['Связанная идея',linked]])field.append(el('label',{},name,input));
 field.oninput=()=>changedThought=true;
 field.append(save);page.append(field,msg);title.focus();
 async function options(){
 const results=await Promise.allSettled([dbx.list(knowledge[0],false),dbx.list(knowledge[1],false)]);
 if(seq!==readingSeq)return;
 function fill(input,paths){for(const p of paths.filter(p=>p&&/\.md$/i.test(p)).sort())input.append(el('option',{value:p.slice(0,-3)},bookName(p)))}
 results.forEach((r,j)=>{if(r.status==='fulfilled')fill([linked,topic][j],r.value.map(x=>x.path))});
 fill(source,(state.lib||[]).map(x=>x.path));
 if(results.some(x=>x.status==='rejected'))msg.textContent='Не удалось загрузить все связи.';
 }
 options();
 save.onclick=async()=>{
 const name=title.value.trim();
 if(!name||!body.value.trim()){msg.textContent='Заполни название и саму мысль.';return}
 if(/[\\/:*?"<>|#^\[\]\x00-\x1f]/.test(name)||/[.]$|\.md$/i.test(name)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)){msg.textContent='Убери специальные символы из названия.';return}
 if(root!==dbx.root()||!LS.get('tok',null)){msg.textContent='Проверь подключение Dropbox.';return}
 const wiki=p=>'[['+p+']]';
 const prose=v=>v.trim().replaceAll('\x60','ʼ').replaceAll('<%','‹%').replaceAll('<','‹').replace(/\n/g,'\n  ');
 const path=knowledge[0]+'/'+name+'.md';
 const text=['---','stage: 🌱 росток','created: '+iso(d),'topics:'+(topic.value?'\n  - '+JSON.stringify(wiki(topic.value)):' []'),'source: '+(source.value?JSON.stringify(wiki(source.value)):''),'tags: [идея]','---','# '+name,'','## 💡 Мысль своими словами',prose(body.value),'','## 🔍 Пример / почему это важно','- '+prose(example.value),'','## 🔗 Связано с','- '+wiki(P.daily+'/'+dmy(d)),...[source,topic,linked].filter(x=>x.value).map(x=>'- '+wiki(x.value)),''].join('\n');
 writingThought=true;field.disabled=true;msg.textContent='Сохраняю…';
 try{
 if(!await dbx.write(path,text,null)){msg.textContent='Файл не создан. Проверь, свободно ли название.';return}
 changedThought=false;page.replaceChildren(el('p',{},'Мысль сохранена. После синхронизации она появится в Obsidian.'),bookBtn('Открыть идеи',()=>bookIndex()));
 loadNotesPage(true);
 }catch(e){msg.textContent=e.message}finally{writingThought=false;field.disabled=false}
 };
}
$('#back-days').onclick=()=>bookIndex(3);
$('#all-ideas').onclick=()=>bookIndex();
$('#new-thought').onclick=()=>newThought();

// ===== Раздел «Записи»: последние дни, последние мысли и общий поиск =====
let noteFiles=null;
const dayName=s=>{const d=parseDate(s);if(!d)return s;const t=fmtDate(d,'dddd, D MMMM');return t[0].toUpperCase()+t.slice(1)+(d.getFullYear()===new Date().getFullYear()?'':' '+d.getFullYear())};
const openRow=(items,j,i)=>el('button',{class:'open-row',on:{click:()=>readBook(items,j,i)}},i===3?dayName(bookName(items[j])):bookName(items[j]));
async function loadNotesPage(force){
 if(!LS.get('tok',null)){for(const id of ['last-days','last-ideas'])$('#'+id).replaceChildren(noData());return}
 if(noteFiles&&!force)return;
 try{
 const [days,ideas,topics,essays]=await Promise.all([P.daily,...knowledge].map(p=>dbx.list(p,false).then(fs=>fs.filter(f=>/\.md$/i.test(f.path)))));
 const dayPaths=days.map(f=>f.path).filter(p=>/^\d\d\.\d\d\.\d{4}$/.test(bookName(p))).sort((a,b)=>parseDate(bookName(b))-parseDate(bookName(a)));
 const ideaPaths=ideas.sort((a,b)=>b.time.localeCompare(a.time)).map(f=>f.path);
 noteFiles={3:dayPaths,0:ideaPaths,1:topics.map(f=>f.path),2:essays.map(f=>f.path)};
 const fill=(id,list,i,empty)=>$('#'+id).replaceChildren(...(list.length?list.slice(0,6).map((_,j)=>openRow(list,j,i)):[el('p',{class:'muted'},empty)]));
 fill('last-days',dayPaths,3,'Записей пока нет.');fill('last-ideas',ideaPaths,0,'Мыслей пока нет.');
 findNotes();
 }catch(e){if(!noteFiles)for(const id of ['last-days','last-ideas'])$('#'+id).replaceChildren(el('p',{class:'muted'},navigator.onLine?e.message:'Нет интернета'))}
}
function findNotes(){
 const q=$('#find-note').value.trim().toLowerCase();$('#found-card').classList.toggle('hidden',!q);
 if(!q)return;
 const groups=[['День',3,noteFiles?.[3]],['Мысль',0,noteFiles?.[0]],['Тема',1,noteFiles?.[1]],['Эссе',2,noteFiles?.[2]],['Книга или фильм',0,(state.lib||[]).map(x=>x.path).filter(Boolean)]];
 const rows=groups.flatMap(([kind,i,list])=>(list||[]).filter(p=>bookName(p).toLowerCase().includes(q)).map(p=>{const b=openRow([p],0,i);b.append(el('small',{},kind));return b}));
 $('#found').replaceChildren(...rows.slice(0,40));
 if(!rows.length)$('#found').append(el('p',{class:'muted'},noteFiles?'Ничего не найдено.':'Загрузка…'));
}
$('#find-note').oninput=findNotes;
document.addEventListener('section',e=>{if(e.detail==='notes')loadNotesPage()});

/* В указателе можно переходить по связям между заметками. */
async function openReference(target,back){
 const seq=showPage('Связанная запись');
 page.append(bookBtn('← Назад',back));
 const message=el('p',{},'Ищу заметку…');page.append(message);
 try{
 const groups=[...knowledge,P.daily,P.sources];
 const key=target.replace(/\.md$/i,'').toLowerCase();
 if(!key||key.includes('..')||key.includes('\\'))throw Error('Открой эту ссылку в Obsidian.');
 const matches=[];
 for(const dir of groups){
   if(key.includes('/')&&!key.startsWith(dir.toLowerCase()+'/'))continue;
   const files=await dbx.list(dir,dir===P.sources);
   if(seq!==readingSeq)return;
   for(const {path} of files)if(/\.md$/i.test(path)&&[path.slice(0,-3),bookName(path)].some(x=>x.toLowerCase()===key))matches.push(path);
 }
 if(!matches.length){message.textContent='Эту ссылку можно открыть в Obsidian.';return}
 message.remove();
 for(const path of matches){
 const b=bookBtn(path.slice(0,-3),async()=>{
   if(seq!==readingSeq)return;
   const f=await dbx.read(path).catch(()=>null);
   if(seq!==readingSeq)return;
   if(!f){b.textContent='Запись не найдена';return}
   const open=()=>{
     showPage(bookName(path));const body=el('div',{class:'book-text'});
     page.append(bookBtn('← Назад',back),body);
     showLinkedText(body,f.text,open);
   };open();
 });
 
 page.append(b);
 }
 if(matches.length===1)page.lastChild.click();
 }catch(e){message.textContent=e.message}
}
function showLinkedText(box,raw,back){
 box.replaceChildren();
 const text=cleanBook(raw);let from=0;
 for(const match of text.matchAll(/\[\[([^\]\n]+)\]\]/g)){
   const [target,alias]=match[1].split('|');
   box.append(text.slice(from,match.index),bookBtn(alias||target.split('/').pop(),()=>openReference(target.split('#')[0].trim(),back)));
   from=match.index+match[0].length;
 }
 box.append(text.slice(from));
}
