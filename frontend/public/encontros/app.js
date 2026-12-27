'use strict';
const $=id=>document.getElementById(id);
const STORAGE='nos-dois.local.v1';
const MAX_EVENTS=250;
const fmt=new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'});
const prettyDate=new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeZone:'UTC'});
const formatMoney=c=>fmt.format(c/100);
const text=(id,value)=>{$(id).textContent=value};
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const make=(tag,props={},content='')=>{const node=document.createElement(tag);for(const [name,val] of Object.entries(props)){if(name==='className')node.className=val;else if(name==='checked')node.checked=val;else if(name==='value')node.value=val;else node.setAttribute(name,String(val))}if(content)node.textContent=content;return node};
const button=(label,action,props={})=>{const b=make('button',{type:'button',...props},label);b.addEventListener('click',action);return b};
const blank=()=>({id:uid(),title:'',location:'',city:'',scheduled_on:today(),scheduled_at:'',checklist:[],expenses:[],service_percent:0,notes:'',completed_at:null,memory:{order:'',notes:'',return_intent:''}});
const suggested=()=>[['Organização','Enviar o convite'],['Organização','Confirmar a reserva'],['Preparação','Separar a roupa'],['Preparação','Preparar o presente'],['Cardápio','Confirmar os valores'],['Nosso momento','Tirar uma fotografia juntos']].map(([group,text])=>({group,text,done:false}));
let plans=[],activeId=null,mode='planned',editorId=null,linkDraft=null,storageFailed=false;
function notify(message,error=false){const el=$('status');el.textContent=message;el.hidden=!message;el.classList.toggle('error',error)}
function validDate(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value}
function str(value,max,name,required=false){if(value===undefined||value===null)value='';if(typeof value!=='string'||value.length>max||(required&&!value.trim()))throw Error('Campo inválido: '+name+'.');return value}
function normalize(raw,{preserveId=false}={}){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Formato de roteiro inválido.');
  const out=blank(),date=raw.scheduled_on;
  if(!validDate(date))throw Error('Data inválida.');
  const time=raw.scheduled_at??'';
  if(typeof time!=='string'||(time&&!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)))throw Error('Horário inválido.');
  out.title=str(raw.title,120,'nome',true).trim();out.location=str(raw.location,160,'local');out.city=str(raw.city,100,'cidade');out.scheduled_on=date;out.scheduled_at=time.slice(0,5);out.notes=str(raw.notes,5000,'notas');
  if(!Array.isArray(raw.checklist)||raw.checklist.length>100)throw Error('Checklist inválido.');
  out.checklist=raw.checklist.map(x=>{if(!x||typeof x.done!=='boolean')throw Error('Tarefa inválida.');return {group:str(x.group,60,'categoria',true),text:str(x.text,220,'tarefa',true),done:x.done}});
  if(!Array.isArray(raw.expenses)||raw.expenses.length>40)throw Error('Orçamento inválido.');
  out.expenses=raw.expenses.map(x=>{if(!x||!(x.cents===null||Number.isInteger(x.cents)&&x.cents>=0&&x.cents<=100000000))throw Error('Preço inválido.');return {label:str(x.label,120,'item',true),cents:x.cents}});
  const service=raw.service_percent??0;if(!Number.isInteger(service)||service<0||service>30)throw Error('Taxa de serviço inválida.');out.service_percent=service;
  if(preserveId&&typeof raw.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(raw.id))out.id=raw.id;
  if(raw.completed_at&&typeof raw.completed_at==='string'&&!Number.isNaN(new Date(raw.completed_at).getTime()))out.completed_at=new Date(raw.completed_at).toISOString();
  if(raw.memory&&typeof raw.memory==='object'){out.memory={order:str(raw.memory.order,1000,'pedido'),notes:str(raw.memory.notes,5000,'memória'),return_intent:['yes','maybe','no',''].includes(raw.memory.return_intent)?raw.memory.return_intent:''}}
  return out;
}
function restore(){try{const raw=localStorage.getItem(STORAGE);if(!raw)return;const data=JSON.parse(raw);if(!Array.isArray(data)||data.length>MAX_EVENTS)throw Error('Formato de dados inválido.');const parsed=data.map(x=>normalize(x,{preserveId:true}));if(new Set(parsed.map(x=>x.id)).size!==parsed.length)throw Error('Identificadores repetidos.');plans=parsed}catch(err){storageFailed=true;notify('Não foi possível carregar os dados locais. Não vamos sobrescrever o arquivo anterior. Exporte os dados disponíveis e verifique o navegador.',true)}}
function persist(){try{if(storageFailed)throw Error('Armazenamento indisponível');localStorage.setItem(STORAGE,JSON.stringify(plans));return true}catch(err){notify('O navegador não conseguiu gravar. Seus dados atuais ainda estão na tela. Exporte um backup antes de sair.',true);return false}}
function active(){return plans.find(x=>x.id===activeId)}
function dateLabel(date){return validDate(date)?prettyDate.format(new Date(date+'T00:00:00Z')):'A definir'}
function progress(plan){return plan.checklist.length?Math.round(100*plan.checklist.filter(x=>x.done).length/plan.checklist.length):0}
function renderProgress(plan){const count=plan.checklist.filter(t=>t.done).length,pc=progress(plan);text('progress-value',pc+'%');text('progress-text',count+' de '+plan.checklist.length+' tarefas');$('progress-bar').value=pc;$('ring').setAttribute('aria-valuenow',pc)}
function updateSummary(){text('planned-count',plans.filter(p=>!p.completed_at).length);text('lived-count',plans.filter(p=>p.completed_at).length);const items=plans.filter(p=>!p.completed_at).flatMap(p=>p.checklist);text('total-progress',(items.length?Math.round(100*items.filter(x=>x.done).length/items.length):0)+'%')}
function renderList(){activeId=null;document.querySelector('.intro').hidden=false;$('detail').hidden=true;$('overview').hidden=false;$('list-section').hidden=false;
  $('home-nav').classList.toggle('current',mode==='planned');$('history-nav').classList.toggle('current',mode==='history');
  $('home-nav').setAttribute('aria-current',mode==='planned'?'page':'false');$('history-nav').setAttribute('aria-current',mode==='history'?'page':'false');
  text('page-title',mode==='planned'?'O tempo, a dois.':'O que ficou de nós.');text('page-description',mode==='planned'?'Planejem o próximo encontro e guardem as lembranças que merecem ficar.':'Um lugar, uma data, uma memória para revisitar.');text('list-heading',mode==='planned'?'Nossos encontros':'Nossas memórias');
  $('empty').querySelector('h2').textContent=mode==='planned'?'Uma página em branco.':'As melhores histórias ainda virão.';$('empty').querySelector('p').textContent=mode==='planned'?'O próximo lugar, uma boa conversa, um dia para lembrar.':'Registrem um encontro como vivido para criar a primeira memória.';
  const rows=plans.filter(x=>mode==='history'?Boolean(x.completed_at):!x.completed_at).sort((a,b)=>mode==='history'?b.scheduled_on.localeCompare(a.scheduled_on):a.scheduled_on.localeCompare(b.scheduled_on));
  $('cards').replaceChildren();$('empty').hidden=rows.length>0;updateSummary();
  for(const p of rows){const card=button('',()=>openPlan(p.id),{className:'event-card'});card.append(make('span',{className:'card-date'},dateLabel(p.scheduled_on)+(p.scheduled_at?' · '+p.scheduled_at:'')),make('strong',{},p.title),make('span',{},[p.location,p.city].filter(Boolean).join(' · ')||'Local a definir'));
    if(p.completed_at)card.append(make('span',{},p.memory.notes?p.memory.notes.slice(0,150):'Encontro vivido'));
    else {const bar=make('progress',{className:'card-progress',max:100,value:progress(p),'aria-label':'Progresso do encontro'});card.append(bar,make('span',{},p.checklist.filter(x=>x.done).length+' de '+p.checklist.length+' preparativos'))}
    $('cards').append(card)}
}
function chooseMode(value){mode=value;renderList();window.scrollTo({top:0,behavior:'instant'})}
function openPlan(id,{scroll=true}={}){activeId=id;const p=active();if(!p){renderList();return}
  document.querySelector('.intro').hidden=true;$('overview').hidden=true;$('list-section').hidden=true;$('detail').hidden=false;
  text('hero-title',p.title);text('hero-state',p.completed_at?'Encontro vivido':'Preparativos');text('hero-meta',[p.location,p.city,dateLabel(p.scheduled_on),p.scheduled_at].filter(Boolean).join(' · '));
  text('place-value',[p.location,p.city].filter(Boolean).join(' · '));text('date-value',dateLabel(p.scheduled_on));text('time-value',p.scheduled_at||'A definir');text('page-title','Nosso encontro');text('page-description','Cada pequeno cuidado importa.');renderChecklist(p);renderBudget(p);renderProgress(p);
  $('plan-notes').value=p.notes;$('memory-order').value=p.memory.order;$('memory-notes').value=p.memory.notes;$('memory-return').value=p.memory.return_intent;
  text('memory-title',p.completed_at?'Nossa lembrança':'Depois do encontro');text('complete-btn',p.completed_at?'Voltar a planejado':'Registrar como vivido');$('task-form').reset();$('expense-form').reset();$('task-group').value='Organização';
  if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
function renderChecklist(p){const list=$('checklist'),groups=new Map();list.replaceChildren();for(let i=0;i<p.checklist.length;i++){const task=p.checklist[i];if(!groups.has(task.group))groups.set(task.group,[]);groups.get(task.group).push([task,i])}
  $('groups').replaceChildren(...[...new Set(['Organização','Vestimenta','Presente','Cardápio','Nosso momento',...groups.keys()])].map(g=>make('option',{value:g})));
  if(!p.checklist.length)list.append(make('p',{className:'muted'},'Adicione a primeira tarefa.'));
  for(const [group,tasks] of groups){const section=make('div',{className:'task-group'});section.append(make('h3',{},group));
    for(const [task,i] of tasks){const row=make('div',{className:'task-row'}),id='task-check-'+i,check=make('input',{type:'checkbox',id,checked:task.done}),label=make('label',{for:id},task.text);
      check.addEventListener('change',()=>{task.done=check.checked;persist();renderProgress(p)});
      row.append(check,label,button('×',()=>{if(confirm('Remover esta tarefa?')){p.checklist.splice(i,1);persist();renderChecklist(p);renderProgress(p)}},{className:'icon-btn','aria-label':'Remover '+task.text}));section.append(row)}
    list.append(section)}
}
function renderBudget(p){const box=$('expenses');box.replaceChildren();if(!p.expenses.length)box.append(make('p',{className:'muted'},'Nenhum item adicionado.'));
  p.expenses.forEach((item,i)=>{const line=make('div',{className:'expense-row'}),label=make('span',{},item.label),value=make('input',{type:'number',inputmode:'decimal',min:0,max:1000000,step:'.01',placeholder:'A confirmar','aria-label':'Preço de '+item.label,value:item.cents===null?'':item.cents/100});
    value.addEventListener('change',()=>{if(!value.checkValidity()){value.reportValidity();value.value=item.cents===null?'':item.cents/100;return}item.cents=value.value===''?null:Math.round(Number(value.value)*100);persist();renderTotal(p)});
    line.append(label,value,button('×',()=>{if(confirm('Remover este item?')){p.expenses.splice(i,1);persist();renderBudget(p)}},{className:'icon-btn','aria-label':'Remover '+item.label}));box.append(line)});
  $('service').value=p.service_percent;renderTotal(p)
}
function renderTotal(p){const pending=p.expenses.filter(x=>x.cents===null).length,total=p.expenses.reduce((a,x)=>a+(x.cents??0),0);text('total-label',pending?'Total parcial estimado':'Total estimado');text('total-value',formatMoney(Math.round(total*(1+p.service_percent/100))));text('pending-price',pending?pending+' preço(s) a confirmar.':'Inclui serviço estimado de '+p.service_percent+'%.')}
function openEditor(id=null){const p=id?plans.find(x=>x.id===id):blank();if(!p)return;editorId=id;text('editor-title',id?'Editar encontro':'Novo encontro');$('event-title').value=p.title;$('event-place').value=p.location;$('event-city').value=p.city;$('event-date').value=p.scheduled_on;$('event-time').value=p.scheduled_at;$('template-label').hidden=Boolean(id);$('use-template').checked=true;$('editor').showModal()}
function saveEditor(e){e.preventDefault();const title=$('event-title').value.trim();if(!title){$('event-title').focus();return}let p=plans.find(x=>x.id===editorId);
  if(!p&&plans.length>=MAX_EVENTS){notify('Limite de encontros atingido; faça um backup e remova registros antigos.',true);return}
  if(!p){p=blank();if($('use-template').checked)p.checklist=suggested();plans.push(p)}
  Object.assign(p,{title,location:$('event-place').value.trim(),city:$('event-city').value.trim(),scheduled_on:$('event-date').value,scheduled_at:$('event-time').value});$('editor').close();const ok=persist();openPlan(p.id);if(ok)notify('Encontro salvo neste navegador.')
}
function saveText(id,fn){$(id).addEventListener('input',()=>{const p=active();if(p){fn(p,$(id).value);persist()}})}
function download(data,name){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=make('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function publicPlan(p){return {title:p.title,location:p.location,city:p.city,scheduled_on:p.scheduled_on,scheduled_at:p.scheduled_at||null,checklist:p.checklist,expenses:p.expenses,service_percent:p.service_percent,notes:p.notes}}
function shareData(p){return {format:'nos-dois-encontro/1',encounter:publicPlan(p)}}
function encode(data){const bytes=new TextEncoder().encode(JSON.stringify(data));let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function decode(value){if(value.length>180000||!/^[-_A-Za-z0-9]+$/.test(value))throw Error('Link de roteiro inválido.');const s=atob(value.replace(/-/g,'+').replace(/_/g,'/'));return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(s,c=>c.charCodeAt(0))))}
function parseImport(data){if(data?.format==='nos-dois-backup/1'){if(!Array.isArray(data.encounters)||data.encounters.length>MAX_EVENTS)throw Error('Backup inválido.');return data.encounters.map(x=>normalize(x,{preserveId:true}))}if(data?.format==='nos-dois-encontro/1')return [normalize(data.encounter)];return [normalize(data)]}
function addImported(rows){const added=[];for(const p of rows){const existing=plans.find(x=>x.id===p.id||(!p.completed_at&&!x.completed_at&&x.title===p.title&&x.scheduled_on===p.scheduled_on&&x.scheduled_at===p.scheduled_at&&x.location===p.location));if(!existing)added.push(p)}
  if(plans.length+added.length>MAX_EVENTS)throw Error('O limite local é de '+MAX_EVENTS+' encontros.');
  const used=new Set(plans.map(x=>x.id));for(const p of added){if(used.has(p.id))p.id=uid();used.add(p.id)}plans.push(...added);const ok=persist();if(ok)notify(added.length?added.length+' encontro(s) importado(s).':'O roteiro já está salvo neste navegador.');return added
}
async function decodeCompressed(value){
  if(value.length>180000||!/^[-_A-Za-z0-9]+$/.test(value)||typeof DecompressionStream==='undefined')throw Error('Link comprimido inválido ou não compatível.');
  const encoded=atob(value.replace(/-/g,'+').replace(/_/g,'/')),bytes=Uint8Array.from(encoded,c=>c.charCodeAt(0));
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0,json='';
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>200000){await reader.cancel();throw Error('Roteiro muito grande.')}json+=decoder.decode(value,{stream:true})}json+=decoder.decode();return JSON.parse(json)}finally{reader.releaseLock()}
}
async function readHash(){
  const hash=location.hash,direct=hash.startsWith('#abrir=');
  if(!direct&&!hash.startsWith('#p=')&&!hash.startsWith('#z='))return;
  try{
    const rows=parseImport(direct?await decodeCompressed(hash.slice(7)):hash.startsWith('#z=')?await decodeCompressed(hash.slice(3)):decode(hash.slice(3)));
    if(rows.length!==1)throw Error('O link precisa conter um único roteiro.');
    if(direct){
      // A prepared-entry link opens immediately. Never replace a user's edited or completed plan.
      const incoming=rows[0];
      const existing=plans.find(x=>x.id===incoming.id||(x.title===incoming.title&&x.location===incoming.location&&x.scheduled_on===incoming.scheduled_on&&x.scheduled_at===incoming.scheduled_at));
      const plan=existing||addImported(rows)[0];
      if(!plan)throw Error('Não foi possível adicionar o roteiro.');
      linkDraft=null;$('announcement').hidden=true;mode=plan.completed_at?'history':'planned';openPlan(plan.id);
      if(existing)notify('Encontro aberto. Suas alterações foram preservadas.');
    }else{
      linkDraft=rows;text('announcement-title','Roteiro recebido: '+rows[0].title);text('announcement-copy',dateLabel(rows[0].scheduled_on)+(rows[0].scheduled_at?' · '+rows[0].scheduled_at:'')+' — salve uma cópia neste navegador.');$('announcement').hidden=false;
    }
    history.replaceState(null,'',location.pathname+location.search);
  }catch(err){notify('Não foi possível abrir o roteiro compartilhado.',true);history.replaceState(null,'',location.pathname+location.search)}
}
$('new-btn').addEventListener('click',()=>openEditor());$('empty-new').addEventListener('click',()=>openEditor());$('edit-btn').addEventListener('click',()=>openEditor(activeId));$('close-editor').addEventListener('click',()=>$('editor').close());$('editor-form').addEventListener('submit',saveEditor);
$('home-nav').addEventListener('click',()=>chooseMode('planned'));$('history-nav').addEventListener('click',()=>chooseMode('history'));$('back-btn').addEventListener('click',renderList);
$('task-form').addEventListener('submit',e=>{e.preventDefault();const p=active();if(!p)return;const group=$('task-group').value.trim(),t=$('task-text').value.trim();if(!group||!t)return;if(p.checklist.length>=100){notify('Limite de 100 tarefas por encontro.',true);return}p.checklist.push({group,text:t,done:false});persist();renderChecklist(p);renderProgress(p);$('task-text').value='';$('task-text').focus()});
$('expense-form').addEventListener('submit',e=>{e.preventDefault();const p=active(),label=$('expense-label').value.trim(),v=$('expense-price').value;if(!p||!label)return;if(p.expenses.length>=40){notify('Limite de 40 itens por orçamento.',true);return}p.expenses.push({label,cents:v===''?null:Math.round(Number(v)*100)});persist();renderBudget(p);e.target.reset();$('expense-label').focus()});
$('service').addEventListener('change',()=>{const p=active();if(!p)return;const value=Number($('service').value);if(!Number.isInteger(value)||value<0||value>30){$('service').value=p.service_percent;notify('Informe uma taxa inteira entre 0 e 30%.',true);return}p.service_percent=value;persist();renderTotal(p)});
saveText('plan-notes',(p,v)=>p.notes=v);saveText('memory-order',(p,v)=>p.memory.order=v);saveText('memory-notes',(p,v)=>p.memory.notes=v);saveText('memory-return',(p,v)=>p.memory.return_intent=v);
$('complete-btn').addEventListener('click',()=>{const p=active();if(!p)return;if(p.completed_at){if(!confirm('Mover este encontro de volta para planejados? A lembrança será mantida.'))return;p.completed_at=null;mode='planned'}else{p.completed_at=new Date().toISOString();mode='history'}const ok=persist();openPlan(p.id,{scroll:false});if(ok)notify(p.completed_at?'Encontro guardado nas memórias.':'Encontro movido para planejados.')});
$('delete-btn').addEventListener('click',()=>{const p=active();if(p&&confirm('Excluir este encontro e suas anotações deste navegador?')){plans=plans.filter(x=>x.id!==p.id);const ok=persist();renderList();if(ok)notify('Encontro excluído deste navegador.')}});
$('backup-btn').addEventListener('click',()=>$('backup-dialog').showModal());$('close-backup').addEventListener('click',()=>$('backup-dialog').close());$('export-all').addEventListener('click',()=>download({format:'nos-dois-backup/1',encounters:plans},'nos-dois-backup.json'));$('import-all').addEventListener('click',()=>{$('backup-dialog').close();$('import-input').click()});$('import-btn').addEventListener('click',()=>$('import-input').click());
$('import-input').addEventListener('change',async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{if(file.size>5_000_000)throw Error('O arquivo excede 5 MB.');const rows=parseImport(JSON.parse(await file.text()));const added=addImported(rows);if(added.length===1){mode=added[0].completed_at?'history':'planned';openPlan(added[0].id)}else renderList()}catch(err){notify(err.message,true)}});
$('share-btn').addEventListener('click',()=>{const p=active();if(!p)return;text('copy-link','Copiar link');$('share-url').value=location.origin+location.pathname+'#p='+encode(shareData(p));$('share-dialog').showModal()});$('close-share').addEventListener('click',()=>$('share-dialog').close());
$('copy-link').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('share-url').value);text('copy-link','Link copiado')}catch(err){$('share-url').focus();$('share-url').select();text('copy-link','Selecione e copie o link')}});
$('download-plan').addEventListener('click',()=>{const p=active();if(p)download(shareData(p),'nos-dois-encontro.json')});
$('accept-link').addEventListener('click',()=>{try{const rows=linkDraft||[];if(!rows.length)return;const added=addImported(rows);const p=added[0]||plans.find(x=>x.title===rows[0].title&&x.location===rows[0].location&&x.scheduled_on===rows[0].scheduled_on&&x.scheduled_at===rows[0].scheduled_at);linkDraft=null;$('announcement').hidden=true;if(p){mode=p.completed_at?'history':'planned';openPlan(p.id)}else renderList()}catch(err){notify(err.message,true)}});
$('dismiss-link').addEventListener('click',()=>{linkDraft=null;$('announcement').hidden=true});window.addEventListener('hashchange',readHash);
window.addEventListener('storage',e=>{if(e.key===STORAGE&&e.newValue!==null){try{const arr=JSON.parse(e.newValue);if(!Array.isArray(arr)||arr.length>MAX_EVENTS)return;plans=arr.map(x=>normalize(x,{preserveId:true}));if(active())openPlan(activeId,{scroll:false});else renderList();notify('Dados atualizados por outra aba.')}catch(err){notify('Não foi possível sincronizar esta alteração local.',true)}}});
restore();renderList();readHash();
