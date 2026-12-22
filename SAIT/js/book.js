'use strict';
const reader=$('#reading'),page=$('#read-page');
let changedThought=false,readingSeq=0,writingThought=false;
const knowledge=['09 Знания/Идеи','09 Знания/Темы','09 Знания/Эссе'];
function bookDate(){
 const d=new Date();
 $('#folio-date').textContent=fmtDate(d,'dddd, D MMMM YYYY');
 const focus=sectionItems(state.dayText||'',/^### .*Главное сегодня/,false).filter(Boolean);
 $('#intention').replaceChildren(el('small',{},'Главное сегодня'),el('div',{},focus.join(' · ')||'Что сегодня важнее всего?'));
}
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
 return splitFM(text).body.replace(/^\x60\x60\x60[^\n]*\n[\s\S]*?^\x60\x60\x60.*$/gm,'').replace(/<%[\s\S]*?%>/g,'').replace(/\n{3,}/g,'\n\n').trim();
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
 $('#thoughts-today').prepend(bookBtn(name,()=>readBook([path],0,0)));
 }catch(e){msg.textContent=e.message}finally{writingThought=false;field.disabled=false}
 };
}
$('#back-days').onclick=()=>bookIndex(3);
$('#new-thought').onclick=()=>newThought();
$('#index-thought').onclick=$('#lib-index').onclick=()=>bookIndex();
$('#logout').addEventListener('click',()=>$('#thoughts-today').replaceChildren());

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
