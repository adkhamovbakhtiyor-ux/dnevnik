(()=>{
const dirtyCards=new Set();
const folders={1:P.goals,3:P.projects};
const levels={week:'Неделя',month:'Месяц',year:'Год','5y':'5 лет','10y':'10 лет'};
const panel=$('#section-body'), tabs=$('#section-tabs');
let sectionId=1, requestId=0, busy=false;
panel.oninput=e=>{const form=e.target.closest('details.card');if(form)dirtyCards.add(form)};
window.addEventListener('beforeunload',e=>{if(dirtyCards.size){e.preventDefault();e.returnValue=''}});
function meta(text){
  const {fm,body}=splitFM(text);
  const data={};
  for(const line of (fm||'').split(/\r?\n/)){
    const m=line.match(/^(\w+): *(.*)$/);
    if(m)data[m[1]]=unq(m[2]);
  }
  return {data,body};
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
// Шаги цели: строки «- [ ] …» вне блоков кода
function stepsOf(text){
  const steps=[];let code=false;
  text.split('\n').forEach((line,index)=>{
    if(/^\s*(~~~|\x60{3})/.test(line)){code=!code;return}
    const m=!code&&line.match(/^(\s*[-*] \[)([ xX])\] (.+?)\s*$/);
    if(m)steps.push({index,text:m[3],done:m[2]!==' '});
  });
  return steps;
}
let saving=Promise.resolve(); // правки идут по очереди, чтобы не мешать друг другу
function saveNote(path,change){
  const root=dbx.root();
  const job=saving.then(async()=>{
    if(root!==dbx.root()||!LS.get('tok',null))throw Error('Подключите Dropbox и откройте раздел заново');
    let result;await dbx.modify(path,text=>result=change(text),async()=>{throw Error('Запись не найдена. Обновите список.')});
    return result;
  });
  saving=job.catch(()=>{});return job;
}
const openRecord=(d,goal)=>(goal?levels[d.level]:d.area)&&!['done','dropped','archived'].includes(d.status);
function recordCard(path,text){
  const goal=path.startsWith(P.goals+'/'), {data:d}=meta(text);
  if(!openRecord(d,goal))return;
  const card=el('div',{class:'card'}), msg=el('div',{role:'status',class:'muted'});
  async function save(change){
    msg.textContent='Сохраняю…';
    try{const next=await saveNote(path,change);msg.textContent='✓ Сохранено';if(goal)noteGoal(path,next);return next}
    catch(e){msg.textContent='Не сохранено: '+(navigator.onLine?e.message:'нет интернета')}
  }
  const end=parseDate(d.deadline||''), days=end&&Math.round((end-parseDate(iso(new Date())))/864e5);
  const left=!end?'':days<0?'срок прошёл':days===0?'срок сегодня':'осталось дней: '+days;
  card.append(el('h2',{},path.split('/').pop().slice(0,-3)),el('p',{class:'muted'},[goal?levels[d.level]:d.area,(d.goal||d.parent||'').replace(/[\[\]]/g,''),end&&'до '+dmy(end),left].filter(Boolean).join(' · ')));
  if(goal){
    let saved=String(Number(d.progress)||0);
    const slider=el('input',{type:'range',min:0,max:100,step:5,'aria-label':'Прогресс цели'}), percent=el('strong');
    const show=v=>{slider.value=v;percent.textContent=v+'%'};show(saved);
    slider.oninput=()=>percent.textContent=slider.value+'%';
    slider.onchange=async()=>{const v=slider.value;if(await save(t=>setFmScalar(t,'progress',v)))saved=v;else show(saved)};
    card.append(el('div',{class:'row line'},slider,percent));
  }
  const list=el('div');
  function drawSteps(){
    const steps=stepsOf(text);
    list.replaceChildren(...steps.map((s,i)=>{
      const nth=steps.slice(0,i).filter(x=>x.text===s.text).length;
      return el('button',{type:'button','aria-pressed':String(s.done),class:'task'+(s.done?' done':''),on:{click:async()=>{
        const next=await save(t=>{
          const target=stepsOf(t).filter(x=>x.text===s.text)[nth];
          if(!target)throw Error('шаг изменился в Obsidian, обновите список');
          const lines=t.split('\n');lines[target.index]=lines[target.index].replace(/^(\s*[-*] \[)[ xX]/,(_,p)=>p+(s.done?' ':'x'));return lines.join('\n');
        });
        if(next){text=next;drawSteps()}
      }}},el('span',{class:'tick'}),el('span',{},s.text));
    }));
  }
  drawSteps();
  card.append(list,inputRow(goal?'Новый шаг':'Новая задача',async v=>{
    const next=await save(t=>{
      const lines=t.split('\n'), blank=lines.findIndex(l=>/^\s*[-*] \[ \]\s*$/.test(l)), last=stepsOf(t).pop();
      if(blank>=0)lines[blank]='- [ ] '+v;else if(last)lines.splice(last.index+1,0,'- [ ] '+v);else return t.replace(/\s*$/,'')+'\n\n- [ ] '+v+'\n';
      return lines.join('\n');
    });
    if(next){text=next;drawSteps()}
  }),msg);
  return card;
}
// Короткие сведения о целях для «Статистики»
function goalInfo(path,text){
  const {data:d}=meta(text);if(!openRecord(d,true))return null;
  const steps=stepsOf(text), end=parseDate(d.deadline||'');
  return {path,name:path.split('/').pop().slice(0,-3),progress:Number(d.progress)||0,deadline:end?iso(end):'',steps:steps.length,stepsDone:steps.filter(s=>s.done).length};
}
function setGoals(list){state.goals=list.filter(Boolean).sort((a,b)=>(a.deadline||'9').localeCompare(b.deadline||'9'));LS.set('c_goals',state.goals);renderStats()}
function noteGoal(path,text){if(state.goals)setGoals([...state.goals.filter(g=>g.path!==path),goalInfo(path,text)])}
const readRecords=folder=>readFolder(folder,{recursive:true,only:p=>folder!==P.projects||p.split('/').length<=3},(text,path)=>({path,text}));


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
    if(box.isConnected){panel.querySelector('.empty')?.remove();box.after(recordCard(path,text));box.open=false}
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


async function loadSection(i){
  if(busy)return;
  if(dirtyCards.size&&!confirm('Сбросить несохранённые изменения в разделе?'))return;
  dirtyCards.clear();
  sectionId=i;const id=++requestId;
  [...tabs.children].forEach(b=>b.classList.toggle('on',Number(b.dataset.i)===i));
  if(!LS.get('tok',null)){panel.replaceChildren('Подключите Dropbox в «Настройках»');return}
  panel.replaceChildren('Загрузка…');
  try{
    const records=await readRecords(folders[i]);
    if(i===1)setGoals(records.map(r=>goalInfo(r.path,r.text)));
    if(id!==requestId)return;
    const due=r=>{const d=parseDate(meta(r.text).data.deadline||'');return d?iso(d):'9'};
    const cards=records.sort((a,b)=>due(a).localeCompare(due(b))).map(r=>recordCard(r.path,r.text)).filter(Boolean);
    panel.replaceChildren(createForm(i),...cards);
    if(!cards.length)panel.append(el('p',{class:'muted empty'},i===1?'Открытых целей пока нет.':'Текущих проектов пока нет.'));
  }catch(e){if(id===requestId)panel.replaceChildren(e.message)}
}
for(const [i,name] of [[1,'Цели'],[3,'Проекты']])tabs.append(el('button',{'data-i':i,on:{click:()=>loadSection(i)}},name));
$('#reload-section').onclick=()=>loadSection(sectionId);
function resetSections(){dirtyCards.clear();requestId++;panel.replaceChildren()}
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
  journal.hidden=false;document.getElementById("fold-day").textContent="Свернуть";$('#fold-day').hidden=false;$('#open-day').textContent='Открыть заново';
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
      drawDay(result,date,path,true); if(date===dmy(new Date())){state.dayText=result;LS.set('c_day',result);state.days[iso(new Date())]=dayInfo(result);saveDays();renderToday();renderTracker();renderStats();}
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


document.addEventListener('section',async e=>{
  if(e.detail==='goals'&&!panel.childNodes.length)loadSection(sectionId);
  if(e.detail==='stats'&&LS.get('tok',null))try{setGoals((await readRecords(P.goals)).map(r=>goalInfo(r.path,r.text)))}catch{/* без интернета остаются прошлые данные */}
});
$('#fold-day').onclick=()=>{
  journal.hidden=!journal.hidden;
  $('#fold-day').textContent=journal.hidden?'Развернуть':'Свернуть';
  $('#open-day').hidden=journal.hidden;
};
function clearEditor(){$('#fold-day').hidden=true;$('#open-day').hidden=false;$('#open-day').textContent='Открыть весь день';edited=false;journal.replaceChildren();journalMsg.textContent=''}
$('#logout').addEventListener('click',clearEditor);
$('#vault-path').addEventListener('change',clearEditor);
})();

