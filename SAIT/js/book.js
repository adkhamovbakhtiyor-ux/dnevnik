'use strict';
const reader=$('#reading'),page=$('#read-page');
let readingSeq=0;
const knowledge=['09 Знания/Идеи','09 Знания/Темы','09 Знания/Эссе'];
function showPage(title){
 $('#reading-title').textContent=title;page.replaceChildren();
 if(!reader.open)reader.showModal();
 reader.scrollTop=0;return ++readingSeq;
}
function closeReading(){
 readingSeq++;reader.close();page.replaceChildren();
}
$('#close-reading').onclick=closeReading;
reader.oncancel=e=>{e.preventDefault();closeReading()};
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
async function daysIndex(){
 const seq=showPage('Прошлые дни');
 if(!connectBook())return;
 const search=el('input',{type:'search',placeholder:'Дата, например 21.12','aria-label':'Поиск по дате'});
 const list=el('div',{},'Загрузка…');page.append(search,list);
 try{
 const rows=(await dbx.list(P.daily,false)).map(f=>f.path).filter(p=>/^\d\d\.\d\d\.\d{4}\.md$/i.test(p.split('/').pop()));
 if(seq!==readingSeq)return;
 rows.sort((a,b)=>parseDate(bookName(b))-parseDate(bookName(a)));
 search.oninput=()=>{
 const items=rows.filter(p=>bookName(p).includes(search.value.trim()));
 list.replaceChildren(...items.map((p,j)=>el('button',{class:'open-row',on:{click:()=>readBook(items,j)}},dayName(bookName(p)))));
 if(!items.length)list.textContent=rows.length?'Нет совпадений':'Записей пока нет.';
 };search.oninput();
 }catch(e){if(seq===readingSeq)list.textContent=e.message}
}
async function readBook(items,j){
 const path=items[j],seq=showPage(bookName(path));
 const row=el('div',{class:'row'},bookBtn('К списку',daysIndex));
 for(const [k,name] of [[j+1,'←'],[j-1,'→']])if(items[k])row.append(bookBtn(name,()=>readBook(items,k)));
 const text=el('div',{class:'book-text'},'Загрузка…');page.append(row,text);
 try{
 const f=await dbx.read(path);if(seq!==readingSeq)return;
 if(f)showLinkedText(text,f.text,()=>readBook(items,j));else text.textContent='Запись не найдена.';
 }catch(e){text.textContent=e.message}
}
const dayName=s=>{const d=parseDate(s);if(!d)return s;const t=fmtDate(d,'dddd, D MMMM');return t[0].toUpperCase()+t.slice(1)+(d.getFullYear()===new Date().getFullYear()?'':' '+d.getFullYear())};
$('#past-days').onclick=daysIndex;

/* При чтении можно переходить по связям между заметками. */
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
