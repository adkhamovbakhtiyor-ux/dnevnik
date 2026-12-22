(()=>{
let scheduleText='';
const dirtyCards=new Set();
const sections=['Распорядок','Цели','Спорт','Проекты'];
const folders=['05 Дисциплина/Распорядок.md','02 Цели','05 Дисциплина/Тренировки','04 Проекты'];
const levels={week:'Неделя',month:'Месяц',year:'Год','5y':'5 лет','10y':'10 лет'};
const panel=$('#section-body'), tabs=$('#section-tabs');
let sectionId=0, requestId=0, busy=false;
panel.oninput=e=>dirtyCards.add(e.target.closest('.card'));
window.addEventListener('beforeunload',e=>{if(dirtyCards.size){e.preventDefault();e.returnValue=''}});
setInterval(()=>{if(sectionId===0&&scheduleText&&!document.hidden)panel.replaceChildren(schedule(scheduleText))},30000);
function meta(text){
  const {fm,body}=splitFM(text);
  const data={};
  for(const line of (fm||'').split(/\r?\n/)){
    const m=line.match(/^(\w+): *(.*)$/);
    if(m)data[m[1]]=unq(m[2]);
  }
  return {data,body};
}
async function filesUnder(folder){
  const root=dbx.path(folder), result=[];
  let cursor;
  do{
    const r=await fetch('https://api.dropboxapi.com/2/files/list_folder'+(cursor?'/continue':''),{
      method:'POST',headers:{Authorization:'Bearer '+await dbx.token(),'Content-Type':'application/json'},
      body:JSON.stringify(cursor?{cursor}:{path:root,recursive:true})});
    if(r.status===409 && !cursor && (await r.text()).includes('not_found'))return [];
    if(!r.ok)throw Error('Ошибка чтения Dropbox '+r.status);
    const page=await r.json();
    for(const entry of page.entries)if(entry['.tag']==='file'&&/\.md$/i.test(entry.name)){
      const sub=entry.path_display.slice(root.length+1);
      if(folder===folders[3] && sub.includes('/') && sub.split('/').length>2)continue;
      result.push(folder+'/'+sub);
    }
    cursor=page.has_more?page.cursor:null;
  }while(cursor);
  return result;
}
function schedule(text,now=new Date()){
  const weekends=fmList(splitFM(text).fm,'weekend').map(x=>x.toLowerCase().slice(0,2));
  const days=['вс','пн','вт','ср','чт','пт','сб'];
  const weekend=i=>(weekends.length?weekends:['вс']).includes(days[(now.getDay()+i+7)%7]);
  const mins=s=>{const [h,m]=s.split(':').map(Number);return 60*h+m};
  const time=now.getHours()*60+now.getMinutes(), rows=[];
  for(const offset of [-1,0,1]){
    const block=text.split(/^##\s+/m).slice(1).find(x=>weekend(offset)?/^выход/i.test(x):/^будн/i.test(x));
    for(const t of tables(block||''))for(const [,name,a,b] of t.rows){
      if(!name||!a||!b)continue;
      const start=mins(a)+1440*offset;
      let end=mins(b)+1440*offset;
      if(end<=start)end+=1440;
      if(Number.isFinite(start+end))rows.push({name,a,b,start,end,offset,current:start<=time&&time<end});
    }
  }
  rows.sort((a,b)=>a.start-b.start);
  const next=rows.find(r=>r.start>time);
  const card=el('div',{class:'card'},el('h2',{},weekend(0)?'Выходной':'Будний день'));
  if(next)card.append(el('p',{class:'muted'},'Далее'+(next.offset?' завтра':'')+' в '+next.a+' · '+next.name));
  for(const r of rows.filter(r=>!r.offset||r.current)){
    card.append(el('div',{class:'slot'+(r.current?' current':'')},el('span',{},r.a+' – '+r.b),el('strong',{},(r.current?'Сейчас · ':'')+r.name)));
  }
  if(!rows.some(r=>!r.offset))card.append('На сегодня нет записей');
  return card;
}
function action(label,fn){
  const btn=el('button',{},label), msg=el('div',{role:'status',class:'muted'});
  btn.onclick=async()=>{
    if(busy)return;
    busy=true;btn.disabled=true;msg.textContent='Сохраняю…';
    const card=btn.closest('.card');
    const controls=[...card.querySelectorAll('input,select')];
    controls.forEach(c=>c.disabled=true);
    try{await fn();
      if(controls.every(c=>c.type==='checkbox'?c.checked===c.defaultChecked:c.value===c.defaultValue))dirtyCards.delete(card);
      msg.textContent='✓ Сохранено в Dropbox';toast('Сохранено')}
    catch(e){msg.textContent=e.message}
    finally{controls.forEach(c=>c.disabled=false);busy=false;btn.disabled=false}
  };
  return el('div',{class:'row'},btn,msg);
}
function recordCard(path,file){
  const {data:d,body}=meta(file.text);
  const name=path.split('/').pop().slice(0,-3);
  const card=el('div',{class:'card'},el('h2',{},name));
  if(sectionId===2){
    if(!d.sport)return;
    card.append([d.day,d.sport,d.km&&d.km+' км',d.m&&d.m+' м',d.min&&d.min+' мин'].filter(Boolean).join(' · '));
    return card;
  }
  const goal=sectionId===1;
  if((goal?!levels[d.level]:!d.area)||['done','dropped','archived'].includes(d.status))return;
  const root=dbx.root();
  let previous=file.text;
  async function save(change){
    if(root!==dbx.root()||!LS.get('tok',null))throw Error('Откройте раздел заново');
    let updated;
    await dbx.modify(path,text=>{
      if(text!==previous)throw Error('Запись изменилась. Обновите раздел перед правкой.');
      return updated=change(text);
    },async()=>{throw Error('Файл больше не найден')});
    previous=updated;
  }
  card.append(el('p',{class:'muted'},[goal?levels[d.level]:d.area,(d.goal||d.parent||'').replace(/[\[\]]/g,''),d.deadline&&'До '+d.deadline].filter(Boolean).join(' · ')));
  if(goal){
    const slider=el('input',{type:'range',min:0,max:100,value:Number(d.progress)||0,'aria-label':'Прогресс цели'});
    const percent=el('strong',{},slider.value+'%');
    slider.defaultValue=slider.value;slider.oninput=()=>percent.textContent=slider.value+'%';
    card.append(percent,slider,action('Сохранить прогресс',async()=>{
      const value=slider.value;
      await save(text=>{
        const fm=splitFM(text).fm;
        if(!/^progress: *\d* *\r?$/m.test(fm))throw Error('Проверьте поле progress в Obsidian');
        return text.replace(/^progress: *\d* *(?=\r?$)/m,'progress: '+value);
      });
      slider.defaultValue=value;
    }));
  }
  const tasks=[];
  let code=false;
  body.split(/\r?\n/).forEach((line,index)=>{
    if(line.trim().startsWith('~~~')||line.trim().startsWith(String.fromCharCode(96).repeat(3)))code=!code;
    const m=line.match(/^(\s*[-*] \[)([ xX])\] (.+)$/);
    if(!code&&m&&m[3].trim()){
      const box=el('input',{type:'checkbox'});box.defaultChecked=box.checked=m[2]!==' ';
      card.append(el('label',{class:'row task'},box,el('span',{},m[3])));
      tasks.push({index,box});
    }
  });
  if(tasks.length)card.append(action('Сохранить задачи',async()=>{await save(text=>{
    const b=splitFM(text).body, lines=b.split('\n');
    for(const {index,box} of tasks)lines[index]=lines[index].replace(/^(\s*[-*] \[)[ xX]/,(_,p)=>p+(box.checked?'x':' '));
    return text.slice(0,text.length-b.length)+lines.join('\n');
  });for(const {box} of tasks)box.defaultChecked=box.checked;}));
  return card;
}


function createForm(i){
  const goal=i===1, root=dbx.root();
  const box=el('details',{class:'card'},el('summary',{},goal?'Новая цель':'Новый проект'));
  const title=el('input',{maxlength:90,placeholder:goal?'Название цели':'Название проекта'});
  const group=el('select');
  for(const [value,name] of goal?Object.entries(levels):['Робототехника','Учебный центр','Офис','Личное','Другое'].map(a=>[a,a]))group.append(el('option',{value},name));
  const date=el('input',{type:'date'}), parent=el('input',{placeholder:'Название цели в Obsidian',maxlength:90});
  const tasks=el('textarea',{rows:3,placeholder:'Каждая с новой строки'});
  function deadline(){
    if(!goal)return;
    const d=new Date(), k=group.value;
    if(k==='week')d.setDate(d.getDate()+(7-d.getDay())%7);
    else if(k==='month')d.setMonth(d.getMonth()+1,0);
    else d.setFullYear(d.getFullYear()+({'5y':5,'10y':10}[k]||0),11,31);
    date.value=iso(d);
  }
  group.onchange=deadline;deadline();
  const label=(t,input)=>el('label',{},t,input);
  box.append(label('Название',title),label(goal?'Период':'Направление',group),label('Срок',date),label(goal?'Родительская цель (по желанию)':'Связанная цель (по желанию)',parent),label(goal?'Первые шаги':'Задачи',tasks));
  box.append(action(goal?'Создать цель':'Создать проект',async()=>{
    const check=()=>{if(root!==dbx.root()||!LS.get('tok',null))throw Error('Откройте раздел заново')};
    check();
    const name=title.value.trim(),link=parent.value.trim(),key=group.value;
    for(const v of [name,link])if(/[\\/:*?"<>|#^\[\]\x00-\x1f]/.test(v)||/[.]$/.test(v)||/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(v))throw Error('Уберите специальные символы из названия');
    if(!name||/\.md$/i.test(name))throw Error('Введите название без расширения');
    if(goal&&!date.value)throw Error('Выберите срок');
    if(goal&&name===link)throw Error('Выберите другую родительскую цель');
    const dir=folders[i]+'/'+(goal?levels[key]:name), path=dir+'/'+name+'.md';
    const tpl=await dbx.read('90_Шаблоны/Шаблон '+(goal?'Цели':'Проекта')+'.md');
    if(!tpl)throw Error('Не найден шаблон в Dropbox');
    const parts=tpl.text.split(/^-?%>\s*$/m);
    if(parts.length!==2)throw Error('Изменился формат шаблона');
    const now=new Date(),wiki=link?'[['+link+']]':'';
    const vars={title:name,area:key,level:key,deadline:date.value,'tp.date.now("YYYY-MM-DD")':iso(now),'tp.date.now("DD.MM.YYYY")':dmy(now)};
    let text=parts[1].trimStart().replace(/<%([\s\S]*?)%>/g,(_,raw)=>{
      const expr=raw.trim();
      if(Object.hasOwn(vars,expr))return vars[expr];
      if(/^(parent|goal) \?/.test(expr)){
        if(!wiki)return '';
        if(expr.includes('Ради цели'))return 'Ради цели: '+wiki;
        if(expr.includes('**Цель:**'))return ' · **Цель:** '+wiki;
        return JSON.stringify(wiki);
      }
      throw Error('В шаблоне есть неизвестное поле');
    });
    if(!goal)text=text.replace(/^deadline: *(?=\r?$)/m,'deadline: '+date.value);
    const items=tasks.value.split('\n').map(s=>s.trim()).filter(Boolean);
    if(items.length)text=text.replace(/(?:^- \[ \] *\r?\n)+/m,()=>items.map(t=>'- [ ] '+t+'\n').join(''));
    if(!splitFM(text).fm||!text.includes('status: active'))throw Error('Проверьте шаблон заметки');
    check();
    if(!await dbx.write(path,text,null))throw Error('Файл с таким именем уже есть или папка недоступна');
    title.value=parent.value=tasks.value='';date.value='';deadline();dirtyCards.delete(box);
    if(box.isConnected){panel.querySelector('.empty')?.remove();box.nextElementSibling.after(recordCard(path,{text}));box.open=false}
    if(!goal){
      try{
        for(const sub of ['Идеи','Чертежи','Данные']){
          check();
          const r=await fetch('https://api.dropboxapi.com/2/files/create_folder_v2',{method:'POST',headers:{Authorization:'Bearer '+await dbx.token(),'Content-Type':'application/json'},body:JSON.stringify({path:dbx.path(dir+'/'+sub),autorename:false})});
          if(!r.ok&&!(r.status===409&&(await r.text()).includes('conflict/folder')))throw Error();
        }
      }catch{box.open=true;throw Error('Проект сохранён. Проверьте подпапки в Dropbox.')}
    }
  }));
  return box;
}


function sportForm(){
  const root=dbx.root(), type=el('select',{'aria-label':'Вид спорта'},...['бег','плавание','зал'].map(x=>el('option',{},x)));
  const date=el('input',{type:'date',value:iso(new Date())});
  const minutes=el('input',{type:'number',min:1,placeholder:'Минуты'});
  const distance=el('input',{inputmode:'decimal'});
  const unit=el('span');
  type.onchange=()=>{distance.value='';distance.hidden=type.value==='зал';unit.textContent=distance.hidden?'':type.value==='бег'?'Километры':'Метры'};
  type.onchange();
  const card=el('div',{class:'card'},el('h2',{},'Новая тренировка'),type,el('label',{},'Дата',date),el('label',{},'Длительность, мин',minutes),el('label',{},unit,distance));
  card.append(action('Записать тренировку',async()=>{
    if(root!==dbx.root()||!LS.get('tok',null))throw Error('Откройте раздел заново');
    const d=parseDate(date.value), kind=type.value, val=distance.value.trim().replace(',','.'), min=minutes.value;
    if(!d||!(/^[1-9]\d*$/.test(min))||(val&&(!/^\d+(\.\d+)?$/.test(val)||+val<=0)))throw Error('Проверьте дату, минуты и дистанцию');
    const day=dmy(d),base=day+' '+kind[0].toUpperCase()+kind.slice(1);
    for(let i=1;i<=30;i++){
      const title=base+(i===1?'':' '+i),path=folders[2]+'/'+title+'.md';
      const text=['---','day: '+iso(d),'sport: '+kind,'km: '+(kind==='бег'?val:''),'m: '+(kind==='плавание'?val:''),'min: '+min,'feeling:','tags:','  - тренировка','---','# '+title,'День: [['+P.daily+'/'+day+'|'+day+']]','',kind==='зал'?'## Упражнения\n':'','## Как прошло','','## Заметки',''].join('\n');
      if(await dbx.write(path,text,null)){
        minutes.value=distance.value='';dirtyCards.delete(card);
        if(card.isConnected){panel.querySelector('.empty')?.remove();card.after(recordCard(path,{text}))}
        return;
      }
      if(!await dbx.read(path))throw Error('Проверьте папку тренировок');
    }
    throw Error('Не удалось выбрать имя файла');
  }));
  return card;
}
async function loadSection(i){
  if(busy)return;
  if(dirtyCards.size&&!confirm('Сбросить несохранённые изменения в разделе?'))return;
  dirtyCards.clear();scheduleText='';
  sectionId=i;const id=++requestId;
  [...tabs.children].forEach((b,j)=>b.classList.toggle('ghost',j!==i));
  if(!LS.get('tok',null)){panel.replaceChildren('Подключите Dropbox в «Настройках»');return}
  panel.replaceChildren('Загрузка…');
  try{
    const folder=folders[i];
    if(i===0){
      const f=await dbx.read(folder);
      if(!f)throw Error('Распорядок не найден');
      if(id===requestId)panel.replaceChildren(schedule(scheduleText=f.text));
      return;
    }
    let paths=await filesUnder(folder);
    if(id!==requestId)return;
    if(i===2)paths.sort((a,b)=>(parseDate(b.split('/').pop().slice(0,10))||0)-(parseDate(a.split('/').pop().slice(0,10))||0));
    const cards=[];
    for(let j=0;j<paths.length;j+=4){
      const batch=paths.slice(j,j+4);
      const entries=await Promise.all(batch.map(p=>dbx.read(p)));
      if(id!==requestId)return;
      entries.forEach((f,k)=>{if(f){const c=recordCard(batch[k],f);if(c)cards.push(c)}});
      if(i===2&&cards.length>=20)break;
    }
    const label=['','Открытые цели','Последние тренировки · до 20','Текущие проекты'][i];
    panel.replaceChildren(...(i===2?[sportForm()]:[createForm(i)]),el('h2',{},label),...cards.slice(0,i===2?20:cards.length));
    if(!cards.length)panel.append(el('p',{class:'muted empty'},'Записей пока нет'));
  }catch(e){if(id===requestId)panel.replaceChildren(e.message)}
}
sections.forEach((name,i)=>tabs.append(el('button',{class:'ghost',on:{click:()=>loadSection(i)}},name)));
$('#reload-section').onclick=()=>loadSection(sectionId);
function resetSections(){scheduleText="";dirtyCards.clear();requestId++;panel.replaceChildren()}
$('#logout').addEventListener('click',resetSections);
$('#vault-path').addEventListener('change',resetSections);


const journal = $('#journal');
const journalMsg = $('#journal-msg');
function dayFields(text) {
  const lines = text.split(/\r?\n/), fields = {};
  let section='', code=false;
  const end=lines.indexOf('---',1);
  lines.forEach((line,i)=>{
    function field(key,value,format) { fields[key]={i,line,value,format}; }
    if(lines[0]==='---' && i<end){
      const m=line.match(/^(mood|energy|sleep): *(.*?) *$/);
      if(m) field(m[1],m[2].replace(/^"(.*)"$/,'$1'),v=>m[1]+': '+v);
      return;
    }
    if(/^\s*```/.test(line)){code=!code;return}
    if(code)return;
    if(/^#{1,6} /.test(line)) section=line;
    if(section.endsWith('Главное сегодня') && /^- /.test(line) && !fields.focus)
      field('focus',line.slice(2),v=>'- '+v);
    if(section.endsWith('План дня') && /^\|\s*\d+\s*\|/.test(line)){
      const cells=line.split('|');
      if(cells.length===7)field('plan'+cells[1].trim(),cells.slice(2,6).map(x=>x.trim()),v=>'| '+[cells[1].trim(),...v].join(' | ')+' |');
    }
    if(section.endsWith('Рефлексия дня')){
      const m=line.match(/^(- \*\*(.+?):\*\* *)(.*)$/);
      if(m)field(m[2],m[3],v=>m[1].trimEnd()+' '+v);
    }
  });
  return {fields,lines};
}
function mergeDay(text,base,changes,tasks,notes){
  const {fields,lines}=dayFields(text), nl=text.includes('\r\n')?'\r\n':'\n';
  for(const [k,value] of Object.entries(changes)){
    const f=fields[k];
    if(!f || (f.line!==base[k].line && f.line!==base[k].format(value)))
      throw Error('Это поле изменилось в Obsidian. Скопируйте правки и откройте день заново.');
    lines[f.i]=f.format(value);
  }
  for(const [title,items] of [['2. Задачи дня',tasks],['3. Заметки дня',notes]]){
    if(!items.length)continue;
    const start=lines.findIndex(x=>x.startsWith('### ')&&x.endsWith(title));
    if(start<0)throw Error('В шаблоне нет раздела «'+title+'»');
    let i=start+1;
    while(i<lines.length&&!/^#{1,6} /.test(lines[i]))i++;
    while(i>start+1&&!lines[i-1].trim())i--;
    lines.splice(i,0,...items);
  }
  return lines.join(nl);
}
function listDay(text,title){
  const lines=text.split(/\r?\n/),start=lines.findIndex(x=>x.startsWith('### ')&&x.endsWith(title));
  const result=[];
  if(start>=0)for(let i=start+1;i<lines.length&&!/^#{1,6} /.test(lines[i]);i++)result.push(lines[i]);
  return result;
}
let edited=false;
function drawDay(text,date,path,exists){
  const source=dbx.path(path); const {fields}=dayFields(text), readers={}, tasks=[];
  journal.replaceChildren();
  edited=false;
  journal.hidden=false;document.getElementById("fold-day").textContent="Свернуть";$('#fold-day').hidden=false;$('#open-day').textContent='Обновить день';
  journal.oninput=()=>{edited=true;journalMsg.textContent='Есть несохранённые изменения'};
  const heading=t=>journal.append(el('h3',{},t));
  function control(k,label,options){
    const f=fields[k]; if(!f)return;
    const input=options?el('select'):el('input');
    if(options)for(const v of new Set(['',...options,f.value]))input.append(el('option',{value:v},v||'Не выбрано'));
    input.value=f.value;
    journal.append(el('label',{},label,input));
    readers[k]=()=>input.value;
  }
  control('focus','Главное сегодня');
  heading('План дня');
  for(const [k,f] of Object.entries(fields)){
    if(!Array.isArray(f.value))continue;
    const row=el('div',{class:'plan-row'});
    const cells=f.value.map((v,i)=>{
      const label=['Начало','Конец','Дело','Результат'][i];
      const input=el('input',{placeholder:label,'aria-label':label+' '+k.slice(4),value:v});
      row.append(input);return input;
    });
    journal.append(row);
    readers[k]=()=>cells.map(c=>c.value);
  }
  heading('Задачи дня');
  let number=0;
  for(const line of listDay(text,'2. Задачи дня')){
    const m=line.match(/^- \[([ xX])\] (.+)$/);
    if(!m||!m[2].trim())continue;
    const box=el('input',{type:'checkbox'});box.checked=m[1]!==' ';
    const key='task'+number++;
    const idx=dayFieldsIndex(text,line);
    if(idx<0)box.disabled=true;
    else readers[key]=()=>box.checked;
    tasks.push({line,box,idx,key,initial:box.checked});
    journal.append(el('label',{class:'row'},box,m[2]));
  }
  const add=el('textarea',{rows:2,placeholder:'Новые задачи, каждая с новой строки'});
  journal.append(add);
  heading('Заметки дня');
  journal.append(el('div',{style:'white-space:pre-wrap;overflow-wrap:anywhere'},listDay(text,'3. Заметки дня').filter(x=>x.trim()!=='-').join('\n').trim()));
  const note=el('textarea',{rows:3,placeholder:'Добавить запись…'});
  journal.append(note);
  const more=el('details',{},el('summary',{},'Самочувствие и рефлексия'));
  journal.append(more);
  control('mood','Настроение',['Плохо','Так себе','Нормально','Хорошо','Отлично']);
  control('energy','Энергия',['Низкая','Средняя','Высокая']);
  control('sleep','Сон, часов');
  for(const k of Object.keys(fields))if(fields[k].line.startsWith('- **'))control(k,k);
  while(more.nextSibling)more.append(more.nextSibling);
  const save=el('button',{},'Сохранить день');
  journal.append(save);
  save.onclick=async()=>{
    try{
      if(source!==dbx.path(path)||!LS.get('tok',null))throw Error('Откройте день заново'); const changes={};
      for(const [k,f] of Object.entries(fields)){
        if(!readers[k])continue;
        let v=readers[k]();
        if(JSON.stringify(f.value)===JSON.stringify(v))continue;
        if(Array.isArray(v)&&v.some(x=>x.includes('|')))throw Error('Уберите знак | из плана');
        if(k==='sleep'&&v){v=v.replace(',','.');if(!/^\d+(\.\d+)?$/.test(v)||+v>24)throw Error('Укажите от 0 до 24 часов сна')}
        changes[k]=v;
      }
      const entries=(s,p)=>s.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>p+x);
      const a=entries(add.value,'- [ ] '), b=entries(note.value,'- ');
      const toggles=tasks.filter(t=>t.initial!==t.box.checked);
      if(!edited&&exists)return;
      journal.disabled=true; $('#open-day').disabled=true;
      journalMsg.textContent='Сохраняю…';
      let result;
      await dbx.modify(path,current=>{
        const lines=current.split(/\r?\n/);
        for(const t of toggles){
          const i=dayFieldsIndex(current,t.line);
          if(i<0)throw Error('Задача изменилась. Откройте день заново.');
          lines[i]=t.line.replace(/^-.\[.\]/,t.box.checked?'- [x]':'- [ ]');
        }
        return result=mergeDay(lines.join(current.includes('\r\n')?'\r\n':'\n'),fields,changes,a,b);
      },async()=>{if(exists)throw Error('Заметка удалена. Откройте день заново.');return text});
      drawDay(result,date,path,true); if(date===dmy(new Date())){state.dayText=result;LS.set('c_day',result);renderToday();}
      journalMsg.textContent='✓ Сохранено в Dropbox · '+date;
    }catch(e){journalMsg.textContent=e.message;toast(e.message)}
    finally{journal.disabled=false;$('#open-day').disabled=false}
  };
}
function dayFieldsIndex(text,line){
  const lines=text.split(/\r?\n/);
  return lines.indexOf(line)===lines.lastIndexOf(line)&&listDay(text,'2. Задачи дня').includes(line)?lines.indexOf(line):-1;
}
$('#open-day').onclick=async()=>{
  if(!LS.get('tok',null)){journalMsg.textContent='Подключите Dropbox в «Настройках»';return}
  if(edited&&!confirm('Открыть день заново и сбросить несохранённые изменения?'))return;
  const d=new Date(),date=dmy(d),path=P.daily+'/'+date+'.md';
  try{
    $('#open-day').disabled=true;journal.disabled=true;
    journalMsg.textContent='Загрузка…';
    const f=await dbx.read(path),text=f?f.text:await dailyFromTemplate(d);
    if(!text.includes('### 2. Задачи дня'))throw Error('Проверьте шаблон ежедневной заметки в Dropbox');
    drawDay(text,date,path,!!f);
    journalMsg.textContent=date+(f?'':' · Новая запись');
  }catch(e){journalMsg.textContent=e.message}
  finally{$('#open-day').disabled=false;journal.disabled=false}
};
window.addEventListener('beforeunload',e=>{if(edited){e.preventDefault();e.returnValue=''}});


$('#planner').addEventListener('toggle',()=>{if($('#planner').open&&!panel.childNodes.length)loadSection(1)});
$('#fold-day').onclick=()=>{
  journal.hidden=!journal.hidden;
  $('#fold-day').textContent=journal.hidden?'Развернуть':'Свернуть';
  $('#open-day').hidden=journal.hidden;
};
function clearEditor(){$('#fold-day').hidden=true;$('#open-day').hidden=false;$('#open-day').textContent='Открыть день';edited=false;journal.replaceChildren();journalMsg.textContent=''}
$('#logout').addEventListener('click',clearEditor);
$('#vault-path').addEventListener('change',clearEditor);
})();

