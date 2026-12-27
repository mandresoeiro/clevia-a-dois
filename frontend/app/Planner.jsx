'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import styles from './planner.module.css';

const today=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
const blank=()=>({title:'',location:'',city:'',scheduled_on:today(),scheduled_at:'',checklist:[],expenses:[],service_percent:0,notes:''});
const template=()=>[
  ['Organização','Enviar o convite'],['Organização','Confirmar a reserva'],
  ['Preparação','Separar a roupa'],['Preparação','Preparar o presente'],
  ['Pedido','Confirmar os valores'],['Nosso momento','Tirar uma foto juntos'],
].map(([group,text])=>({group,text,done:false}));
const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
const dateLabel=date=>{const parsed=new Date(date+'T00:00:00Z');return date&&!Number.isNaN(parsed.getTime())?new Intl.DateTimeFormat('pt-BR',{dateStyle:'long',timeZone:'UTC'}).format(parsed):''};
const doneCount=items=>items.filter(x=>x.done).length;
const payload=data=>({
  title:data.title,location:data.location,city:data.city,scheduled_on:data.scheduled_on,
  scheduled_at:data.scheduled_at?.slice(0,5)||null,checklist:data.checklist,expenses:data.expenses,
  service_percent:data.service_percent,notes:data.notes,
});
function normalizeImport(raw){
  const d=raw?.format==='nos-dois-encontro/1'?raw.encounter:raw;
  if(!d||typeof d.title!=='string'||!d.title.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(d.scheduled_on||''))throw Error('Arquivo de encontro inválido.');
  if(!Array.isArray(d.checklist)||d.checklist.length>100||!d.checklist.every(x=>typeof x.group==='string'&&x.group.trim()&&x.group.length<=60&&typeof x.text==='string'&&x.text.trim()&&x.text.length<=220&&typeof x.done==='boolean'))throw Error('Checklist inválido.');
  if(!Array.isArray(d.expenses)||d.expenses.length>40||!d.expenses.every(x=>typeof x.label==='string'&&x.label.trim()&&x.label.length<=120&&(x.cents===null||(Number.isInteger(x.cents)&&x.cents>=0&&x.cents<=100000000))))throw Error('Orçamento inválido.');
  const permitted={title:120,location:160,city:100,notes:5000};
  for(const [key,limit] of Object.entries(permitted))if(d[key]!=null&&(typeof d[key]!=='string'||d[key].length>limit))throw Error('Campo inválido: '+key);
  if(d.scheduled_at&&!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(d.scheduled_at))throw Error('Horário inválido.');
  if(!Number.isInteger(d.service_percent)||d.service_percent<0||d.service_percent>30)throw Error('Taxa inválida.');
  return {...blank(),...payload(d),scheduled_at:d.scheduled_at?.slice(0,5)||'',location:d.location||'',city:d.city||'',notes:d.notes||''};
}
function exportPlan(plan){
  const blob=new Blob([JSON.stringify({format:'nos-dois-encontro/1',encounter:payload(plan)},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='nos-dois-encontro.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
export default function Planner({read,onMemory}){
  const [plans,setPlans]=useState([]),[editor,setEditor]=useState(null),[mode,setMode]=useState('all');
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const [complete,setComplete]=useState(null);
  const importRef=useRef(null);
  const load=useCallback(async()=>{const result=await read('/api/encounters/');setPlans(Array.isArray(result)?result:(result?.results||[]));},[read]);
  useEffect(()=>{let active=true;load().catch(e=>{if(active)setStatus(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[load]);
  const choose=p=>{setStatus('');setComplete(null);setEditor({...p,scheduled_at:p.scheduled_at?.slice(0,5)||''})};
  const create=()=>choose({...blank(),checklist:template()});
  const update=(field,value)=>setEditor(old=>({...old,[field]:value}));
  const item=(i,patch)=>update('checklist',editor.checklist.map((x,j)=>i===j?{...x,...patch}:x));
  const expense=(i,patch)=>update('expenses',editor.expenses.map((x,j)=>i===j?{...x,...patch}:x));
  const run=async fn=>{setBusy(true);setStatus('');try{await fn()}catch(e){setStatus(e.message)}finally{setBusy(false)}};
  const cancel=()=>{setEditor(null);setComplete(null);setStatus('')};
  async function save(e){e.preventDefault();await run(async()=>{
    const body=payload(editor);
    const saved=await read(editor.id?'/api/encounters/'+editor.id+'/':'/api/encounters/',{method:editor.id?'PATCH':'POST',body});
    choose(saved);setStatus('Encontro salvo para os dois.');await load();
  })}
  async function importFile(e){
    const file=e.target.files?.[0];e.target.value='';if(!file)return;
    try{if(file.size>200000)throw Error('Arquivo muito grande.');choose(normalizeImport(JSON.parse(await file.text())));setStatus('Arquivo carregado. Revise e salve para os dois.');}catch(err){setStatus(err.message)}
  }
  const visible=plans.filter(p=>mode==='all'||(mode==='upcoming'?!p.completed_at:Boolean(p.completed_at)));
  const total=editor?editor.expenses.reduce((a,b)=>a+(b.cents??0),0):0;
  const done=editor?doneCount(editor.checklist):0,percent=editor?.checklist.length?Math.round(done/editor.checklist.length*100):0;
  const savedPlan=editor?.id?plans.find(p=>p.id===editor.id):null;
  const dirty=Boolean(editor&&(!savedPlan||JSON.stringify(payload(editor))!==JSON.stringify(payload(savedPlan))));
  const pending=editor?editor.expenses.filter(x=>x.cents===null).length:0;
  return <section className={styles.planner}>
    <header className="reference-intro"><div><p className="eyebrow">NÓS DOIS</p><h1>Encontros a dois</h1><p>Planejem juntos e guardem cada encontro no diário.</p></div><div className="actions">
      <button className="secondary" disabled={busy} onClick={()=>importRef.current?.click()}>Importar roteiro</button>
      <input type="file" accept=".json,application/json" hidden ref={importRef} onChange={importFile}/>
      <button disabled={busy} onClick={create}>+ Novo encontro</button>
    </div></header>
    {status&&<p role="status" className={styles.notice}>{status}</p>}
    {!editor?<><div className={styles.summary}><div><span>Planejados</span><strong>{plans.filter(p=>!p.completed_at).length}</strong></div><div><span>Vividos</span><strong>{plans.filter(p=>p.completed_at).length}</strong></div></div>
      <div className="switch" style={{width:'fit-content'}}>{[['all','Todos'],['upcoming','Planejados'],['completed','Vividos']].map(([key,label])=><button key={key} aria-pressed={mode===key} onClick={()=>setMode(key)}>{label}</button>)}</div>
      {loading?<p className="empty">Carregando encontros…</p>:visible.length?<div className={styles.cards}>{visible.map(p=>{const n=doneCount(p.checklist),pc=p.checklist.length?Math.round(n/p.checklist.length*100):0;return <button key={p.id} className={styles.card} onClick={()=>choose(p)}><span className={styles.date}>{dateLabel(p.scheduled_on)}{p.scheduled_at?' · '+p.scheduled_at.slice(0,5):''}</span><strong>{p.title}</strong><span>{[p.location,p.city].filter(Boolean).join(' · ')}</span><span className={styles.progress}><span style={{width:pc+'%'}}/></span><span>{p.completed_at?'Vivido':n+' de '+p.checklist.length+' tarefas preparadas'}</span></button>})}</div>:<div className={styles.empty}><h2>O próximo encontro começa aqui.</h2><p>Planejem o lugar, o convite, a vestimenta e o que desejam compartilhar.</p><button onClick={create}>Criar um encontro</button></div>}
    </>:<><div className={styles.toolbar}><button className="plain" onClick={cancel} disabled={busy}>Voltar aos encontros</button>{editor.id&&<button className="secondary" onClick={()=>exportPlan(editor)}>Exportar roteiro</button>}</div>
      <form onSubmit={save}>
        <div className={styles.hero}><div><p className={styles.heroCaption}>{editor.completed_at?'Encontro vivido':'Preparativos'}</p><h2>{editor.title||'Nosso próximo encontro'}</h2><p>{[editor.location,dateLabel(editor.scheduled_on),editor.scheduled_at].filter(Boolean).join(' · ')}</p></div><div className={styles.progressRing} style={{'--angle':percent*3.6+'deg'}} aria-label={percent+'% concluído'}><span>{percent}%</span></div></div>
        <div className={styles.editorGrid}><div className={styles.stack}>
          <section className={styles.panel}><h2>O encontro</h2><div className={styles.fields}>
            <label>Nome do encontro<input required maxLength={120} value={editor.title} onChange={e=>update('title',e.target.value)} placeholder="Um entardecer a dois"/></label>
            <label>Local<input maxLength={160} value={editor.location} onChange={e=>update('location',e.target.value)}/></label>
            <label>Cidade<input maxLength={100} value={editor.city} onChange={e=>update('city',e.target.value)}/></label>
            <div className="twocol"><label>Data<input required type="date" value={editor.scheduled_on} onChange={e=>update('scheduled_on',e.target.value)}/></label><label>Horário<input type="time" value={editor.scheduled_at} onChange={e=>update('scheduled_at',e.target.value)}/></label></div>
          </div></section>
          <section className={styles.panel}><div className={styles.heading}><h2>Checklist</h2><span>{done}/{editor.checklist.length}</span></div>
            <div role="progressbar" aria-label="Preparativos" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={styles.progress}><span style={{width:percent+'%'}}/></div>
            {editor.checklist.map((x,i)=><div className={styles.task} key={i}><input type="checkbox" aria-label={'Concluir '+x.text} checked={x.done} onChange={e=>item(i,{done:e.target.checked})}/><div><input className={styles.group} aria-label="Categoria da tarefa" required maxLength={60} placeholder="Categoria" value={x.group} onChange={e=>item(i,{group:e.target.value})}/><input aria-label="Descrição da tarefa" required maxLength={220} className={x.done?styles.checked:''} placeholder="Nova tarefa" value={x.text} onChange={e=>item(i,{text:e.target.value})}/></div><button type="button" className="plain danger" aria-label="Remover tarefa" onClick={()=>update('checklist',editor.checklist.filter((_,j)=>i!==j))}>×</button></div>)}
            <button type="button" className="secondary" disabled={editor.checklist.length>=100} onClick={()=>update('checklist',[...editor.checklist,{group:'Organização',text:'',done:false}])}>+ Adicionar tarefa</button>
          </section>
        </div><div className={styles.stack}>
          <section className={styles.panel}><h2>Orçamento</h2><div className={styles.fields}>
            {editor.expenses.map((x,i)=><div className={styles.expense} key={i}><input aria-label="Item" required maxLength={120} value={x.label} placeholder="Item" onChange={e=>expense(i,{label:e.target.value})}/><input aria-label="Preço em reais" type="number" min="0" max="1000000" step=".01" placeholder="A confirmar" value={x.cents===null?'':x.cents/100} onChange={e=>expense(i,{cents:e.target.value===''?null:Math.round(Number(e.target.value)*100)})}/><button type="button" className="plain danger" aria-label="Remover item" onClick={()=>update('expenses',editor.expenses.filter((_,j)=>i!==j))}>×</button></div>)}
            <button type="button" className="secondary" disabled={editor.expenses.length>=40} onClick={()=>update('expenses',[...editor.expenses,{label:'',cents:null}])}>+ Adicionar item</button>
            <label>Serviço estimado (%)<input type="number" min="0" max="30" step="1" required value={editor.service_percent} onChange={e=>update('service_percent',Number(e.target.value))}/></label>
          </div><div className={styles.total}><span>{pending?'Total parcial estimado':'Total estimado'}</span><strong>{money(Math.round(total*(1+editor.service_percent/100)))}</strong>{pending>0&&<small>{pending} preço(s) a confirmar.</small>}</div></section>
          <section className={styles.panel}><h2>Notas e convite</h2><label>Texto livre<textarea maxLength={5000} rows={7} value={editor.notes} onChange={e=>update('notes',e.target.value)} placeholder="Convite, detalhes da reserva e ideias para o encontro."/></label></section>
        </div></div>
        <div className={styles.savebar}><button disabled={busy}>{busy?'Salvando…':'Salvar encontro'}</button>{dirty&&<span className="small">Alterações ainda não salvas.</span>}{editor.id&&!editor.completed_at&&<button type="button" className="secondary" disabled={busy||dirty} onClick={()=>setComplete({order_summary:'',notes:'',return_intent:'',category:'other'})}>Registrar como vivido</button>}{editor.id&&<button type="button" className="plain danger" disabled={busy} onClick={()=>{if(confirm('Apagar somente este roteiro? A memória já criada, se houver, será preservada.'))run(async()=>{await read('/api/encounters/'+editor.id+'/',{method:'DELETE'});cancel();await load()})}}>Apagar roteiro</button>}</div>
      </form>
      {complete&&<section className={styles.panel}><h2>Transformar em memória</h2><p>Registre apenas o que realmente aconteceu.</p><form className="form" onSubmit={e=>{e.preventDefault();run(async()=>{const saved=await read('/api/encounters/'+editor.id+'/complete/',{method:'POST',body:complete});choose(saved);setStatus('Memória adicionada ao diário de bordo.');await load();await onMemory();})}}>
      <label>Categoria<select value={complete.category} onChange={e=>setComplete({...complete,category:e.target.value})}>{[['other','Outros'],['restaurant','Restaurante'],['cafe','Café'],['culture','Cultura'],['beach','Praia'],['event','Evento'],['nature','Natureza'],['hotel','Hotel'],['landmark','Ponto turístico'],['faith','Igreja']].map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <label>O que pedimos<input maxLength={220} value={complete.order_summary} onChange={e=>setComplete({...complete,order_summary:e.target.value})}/></label>
      <label>Como foi?<textarea required rows={4} maxLength={5000} value={complete.notes} onChange={e=>setComplete({...complete,notes:e.target.value})}/></label>
      <label>Voltaríamos?<select value={complete.return_intent} onChange={e=>setComplete({...complete,return_intent:e.target.value})}><option value="">Não respondemos</option><option value="yes">Sim</option><option value="maybe">Talvez</option><option value="no">Não</option></select></label>
      <div className="actions"><button disabled={busy||dirty}>Salvar no diário</button><button type="button" className="secondary" onClick={()=>setComplete(null)}>Cancelar</button></div></form></section>}
    </>}
  </section>
}
