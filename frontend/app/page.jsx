'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Planner from './Planner';
const base=process.env.NEXT_PUBLIC_BASE_PATH||'';
const api=(process.env.NEXT_PUBLIC_API_URL||'http://localhost:8000').replace(/\/$/,'');
const kinds={beach:'Praias',restaurant:'Restaurantes',cafe:'Cafés e docerias',hotel:'Hotéis e pousadas',nature:'Natureza e trilhas',culture:'Cultura e museus',landmark:'Pontos turísticos',faith:'Igrejas e santuários',event:'Eventos e shows',other:'Outros lugares'};
const icon={beach:'≈',restaurant:'✦',cafe:'◒',hotel:'⌂',nature:'⌁',culture:'◇',landmark:'⊓',faith:'✧',event:'♪',other:'○'};
const empty={title:'',city:'',region:'',country:'',visited_on:'',notes:'',order_summary:'',return_intent:'',category:'other',tags:''};
const normal=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const dt=new Intl.DateTimeFormat('pt-BR',{dateStyle:'medium',timeZone:'UTC'});
const date=s=>s?dt.format(new Date(s+'T00:00:00Z')):'';
const location=p=>[p.city,p.region,p.country].filter(Boolean).join(' · ');
const tags=p=>Array.isArray(p.tags)?p.tags.join(', '):(p.tags||'');
function Frame({read,src,alt='',className=''}){const [preview,set]=useState(null);useEffect(()=>{let alive=true,url;const controller=new AbortController();if(src)read(src,{binary:true,signal:controller.signal}).then(blob=>{if(alive){url=URL.createObjectURL(blob);set({src,url});}}).catch(()=>{});return()=>{alive=false;controller.abort();if(url) URL.revokeObjectURL(url);}},[src,read]);return preview?.src===src&&preview?.url?<img src={preview.url} alt={alt} className={className} loading="lazy"/>:null;}
function Dialog({children,onClose,title}){const ref=useRef(null);useEffect(()=>{const d=ref.current;d.showModal();return()=>d.close();},[]);return <dialog ref={ref} onCancel={e=>{e.preventDefault();onClose();}} aria-label={title}><div className="dialoghead"><h2>{title}</h2><button type="button" onClick={onClose} className="plain" aria-label="Fechar">×</button></div>{children}</dialog>}
const photoPath=id=>id?'/api/photos/'+encodeURIComponent(id)+'/':null;
function Cover({p,read,hero=false}){return <div className={'cover '+(hero?'hero-cover':'') } data-kind={p?.category||'other'}><span aria-hidden="true">{icon[p?.category]||'⊓'}</span><Frame read={read} src={photoPath(p?.cover_id)}/></div>}
const intention={yes:'Sim',maybe:'Talvez',no:'Não'};
const hasDiary=p=>Boolean((p.notes||'').trim()||(p.order_summary||'').trim()||intention[p.return_intent]);
const localToday=()=>{
  const n=new Date();
  return new Date(n-n.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
function DiaryContent({place}){
  if(!hasDiary(place))return null;
  return <section className="diary-content" aria-label="Diário de bordo">
    <p className="eyebrow">DIÁRIO DE BORDO</p>
    {place.order_summary&&<dl><dt>O que pedimos</dt><dd>{place.order_summary}</dd></dl>}
    {place.notes&&<dl><dt>O que achamos</dt><dd className="diary-note">{place.notes}</dd></dl>}
    {intention[place.return_intent]&&<p className={'diary-return '+place.return_intent}>Voltaríamos? <strong>{intention[place.return_intent]}</strong></p>}
  </section>;
}
function DiaryList({entries,read,open}){
  return <div className="diary-list">{entries.map(p=><article key={p.id} className="diary-entry">
    <button type="button" className="diary-photo" onClick={()=>open(p.id)} aria-label={'Abrir '+p.title}><Cover p={p} read={read}/></button>
    <div className="diary-entry-copy">
      <div className="diary-meta"><span className="tag">{kinds[p.category]||kinds.other}</span><time dateTime={p.visited_on}>{date(p.visited_on)}</time></div>
      <h3>{p.title}</h3>{location(p)&&<p className="small">{location(p)}</p>}
      <DiaryContent place={p}/>
      <button className="plain diary-open" type="button" onClick={()=>open(p.id)}>Abrir lembrança</button>
    </div>
  </article>)}</div>;
}
function Editor({place,onClose,onSave}){const [form,set]=useState({...empty,visited_on:localToday(),...place,tags:tags(place||{})});const [status,msg]=useState('');const [busy,change]=useState(false);const update=e=>set({...form,[e.target.name]:e.target.value});async function save(e){e.preventDefault();change(true);msg('');try{const fields=Object.fromEntries(Object.keys(empty).map(k=>[k,form[k]]));await onSave(fields,place?.id);}catch(err){msg(err.message);change(false)}}return <Dialog title={place?.id?'Editar memória':'Nova memória'} onClose={onClose}><form className="form" onSubmit={save}><label>Nome do lugar<input autoFocus required maxLength={120} name="title" value={form.title} onChange={update}/></label><div className="twocol"><label>Categoria<select aria-label="Categoria" name="category" value={form.category} onChange={update}>{Object.entries(kinds).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label><label>Data da visita<input type="date" required name="visited_on" value={form.visited_on} onChange={update}/></label></div><div className="twocol"><label>Cidade<input maxLength={100} name="city" value={form.city} onChange={update}/></label><label>Estado / região<input maxLength={100} name="region" value={form.region} onChange={update}/></label></div><div className="twocol"><label>País<input maxLength={100} name="country" value={form.country} onChange={update}/></label><label>Etiquetas<input maxLength={200} placeholder="ex.: aniversário, pôr do sol" name="tags" value={form.tags} onChange={update}/></label></div><fieldset className="diary-form"><legend>Diário de bordo <small>opcional</small></legend>
    <label>O que pedimos<input maxLength={220} name="order_summary" placeholder={form.category==='cafe'?'Ex.: cappuccino e bolo de limão':'Ex.: almoço ou degustação'} value={form.order_summary} onChange={update}/></label>
    <label>O que achamos<textarea rows={4} maxLength={4000} placeholder="Como foi o ambiente? O que vale lembrar?" name="notes" value={form.notes} onChange={update}/></label>
    <label>Voltaríamos?<select aria-label="Voltaríamos?" name="return_intent" value={form.return_intent} onChange={update}><option value="">Ainda não respondemos</option><option value="yes">Sim</option><option value="maybe">Talvez</option><option value="no">Não</option></select></label>
    </fieldset><button disabled={busy}>Salvar memória</button><p role="status">{status}</p></form></Dialog>}
function Album({place,read,changed,onClose,edit,removed}){const [photos,set]=useState([]),[preview,zoom]=useState(null),[status,msg]=useState(''),[busy,working]=useState(false);const url='/api/places/'+encodeURIComponent(place.id)+'/';const refresh=useCallback(()=>read(url+'photos/').then(v=>set(Array.isArray(v)?v:[])),[url,read]);useEffect(()=>{refresh().catch(e=>msg(e.message))},[refresh]);async function run(task){working(true);msg('');try{await task()}catch(e){msg(e.message)}finally{working(false)}}async function upload(e){const files=[...(e.target.files||[])];e.target.value='';if(!files.length)return;await run(async()=>{for(const file of files.slice(0,10)){const f=new FormData();f.append('file',file);await read(url+'photos/',{method:'POST',form:f})}await refresh();await changed();msg('Fotos salvas.');});}return <Dialog title={place.title} onClose={onClose}><p className="small">{location(place)} {location(place)&&' / '} {date(place.visited_on)}</p><DiaryContent place={place}/>{tags(place)&&<p className="tag">{tags(place)}</p>}<div className="actions"><button className="secondary" onClick={()=>edit(place)}>Editar</button><label className="button secondary">Adicionar fotos<input disabled={busy} onChange={upload} className="sr" type="file" multiple accept="image/jpeg,image/png,image/webp"/></label><button disabled={busy} className="plain danger" onClick={()=>{if(confirm('Apagar este passeio e suas fotos para os dois?'))run(async()=>{await read(url,{method:'DELETE'});await removed()})}}>Apagar passeio</button></div><p role="status" className="small">{status}</p>{preview&&<div className="imagefocus"><Frame read={read} src={photoPath(preview)} alt="Foto do passeio ampliada"/><button className="secondary" onClick={()=>zoom(null)}>Voltar à galeria</button></div>}<div className="photos">{photos.map((p,i)=><article key={p.id}><button className="photobutton" onClick={()=>zoom(p.id)} aria-label={'Ampliar foto '+(i+1)}><Frame read={read} src={photoPath(p.id)} alt={'Foto '+(i+1)}/></button><div className="actions"><button className="plain" disabled={busy||p.id===place.cover_id} onClick={()=>run(async()=>{await read(url,{method:'PATCH',body:{cover_id:p.id}});await changed();msg('Capa atualizada.')})}>{p.id===place.cover_id?'Foto de capa':'Usar como capa'}</button><button className="plain danger" disabled={busy} onClick={()=>{if(confirm('Remover esta foto do álbum?'))run(async()=>{await read(photoPath(p.id),{method:'DELETE'});zoom(null);await refresh();await changed()})}}>Remover</button></div></article>)}</div></Dialog>}
export default function Home(){const [session,setSession]=useState(''),[places,setPlaces]=useState([]),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[menu,setMenu]=useState(false),[view,setView]=useState('overview'),[query,setQuery]=useState(''),[geo,setGeo]=useState(''),[year,setYear]=useState(''),[mode,setMode]=useState('grid'),[editor,setEditor]=useState(null),[album,setAlbum]=useState(''),[portrait,setPortrait]=useState(0);const token=useRef('');const cfg= /^https?:\/\//.test(api);
const close=useCallback(()=>{token.current='';setSession('');setPlaces([]);setEditor(null);setAlbum('');setMenu(false);setView('overview');setQuery('');setGeo('');setYear('');setMode('grid');setPortrait(0)},[]);
const read=useCallback(async(path,opts={})=>{const key=token.current;const headers={};if(key)headers.Authorization='Bearer '+key;if(opts.body)headers['Content-Type']='application/json';let response;const controller=new AbortController(), upstream=()=>controller.abort(), timer=setTimeout(()=>controller.abort(new DOMException('Timeout','TimeoutError')),65000); if(opts.signal?.aborted)upstream();else opts.signal?.addEventListener('abort',upstream,{once:true});try{response=await fetch(api+path,{method:opts.method||'GET',headers,body:opts.form||(opts.body?JSON.stringify(opts.body):undefined),cache:'no-store',redirect:'error',signal:controller.signal});}catch(err){if(err.name==='AbortError')throw err;if(err.name==='TimeoutError')throw Error('O servidor demorou a responder. Aguarde um instante e tente novamente.');throw Error('Não foi possível conectar ao diário. Confira a internet e tente novamente.')}finally{clearTimeout(timer);opts.signal?.removeEventListener('abort',upstream);}if(key&&token.current!==key)throw Error('A sessão mudou.');if(!response.ok){if(response.status===401&&key){close();setStatus('Sessão encerrada. Entre novamente.');}const detail=await response.json().catch(()=>null);throw Error(typeof detail?.detail==='string'?detail.detail:(response.status===401?'Confira seu e-mail e sua senha.':'Não foi possível concluir. Tente novamente.'));}if(response.status===204)return null;if(opts.binary)return response.blob();return response.json()},[close]);
const load=useCallback(async()=>{const x=await read('/api/places/');setPlaces(Array.isArray(x)?x:(x?.results||[]));},[read]);useEffect(()=>{const hide=()=>{close();setStatus('')};window.addEventListener('pagehide',hide);return()=>window.removeEventListener('pagehide',hide)},[close]);
async function login(e){e.preventDefault();if(!cfg)return;setBusy(true);setStatus('');try{const f=new FormData(e.currentTarget);const r=await read('/api/login/',{method:'POST',body:{email:f.get('email'),password:f.get('password')}});if(!r?.token)throw Error('Não foi possível entrar.');token.current=r.token;await load();setSession(r.token);}catch(err){close();setStatus(err.message);}finally{setBusy(false)}}async function logout(){const p=read('/api/logout/',{method:'POST'}).catch(()=>{});close();setStatus('');await p;}function go(v){setView(v);setGeo('');setYear('');setQuery('');setMenu(false)}
const isDiary=view==='diary';const isGeo=view==='countries'||view==='cities';const field=view==='countries'?'country':'city';const groups=[...new Set(places.map(x=>x[field]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR'));const years=[...new Set(places.map(p=>p.visited_on?.slice(0,4)).filter(Boolean))].sort().reverse();const matching=places.filter(x=>(view==='all'||isGeo||(view==='gallery'?Boolean(x.cover_id):isDiary?hasDiary(x):x.category===view))&&(!geo||x[field]===geo)&&(!year||x.visited_on?.startsWith(year))&&normal([x.title,location(x),x.notes,x.order_summary,intention[x.return_intent],tags(x)].join(' ')).includes(normal(query)));const active=places.find(p=>p.id===album);const filtered=Boolean(query||year||geo||view!=='all');const handlePortrait=async e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;setStatus('');try{const f=new FormData();f.append('file',file);await read('/api/portrait/',{method:'POST',form:f});setPortrait(p=>p+1)}catch(err){setStatus(err.message)}};
function exportRecords(){if(!confirm('Baixar os lugares e as anotações, sem as fotos?'))return;const records=places.map(p=>Object.fromEntries(Object.keys(empty).map(k=>[k,p[k]??''])));const data={format:'clevia-registros/1',photosIncluded:false,exportedAt:new Date().toISOString(),records};const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='clevia-registros.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
if(!session)return <main className="login"><div className="loginintro"><p className="eyebrow">ATLAS PARTICULAR</p><h1>O mundo<br/>que é nosso.</h1><p>Os lugares por onde passamos e as histórias que só nós dois sabemos contar.</p><span className="loginarch" aria-hidden="true"/></div><section className="logincard"><img alt="Clévia | Roteiros a Dois" src={base+'/portal.png'}/><h2>Entrar no diário</h2><p className="small">Acesso reservado às duas contas.</p><form className="form" onSubmit={login}><label>E-mail<input type="email" name="email" autoComplete="username" required/></label><label>Senha<input type="password" name="password" autoComplete="current-password" required/></label><button disabled={busy||!cfg}>{busy?'Entrando…':'Entrar'}</button><p className="small" role="status">{status}</p></form></section></main>;
const navItems=[['overview','⌂','Visão geral'],['planner','♡','Encontros a dois'],['all','⌖','Todos os lugares'],['gallery','▧','Álbum'],['diary','≡','Diário de bordo']];
const browseTitle=kinds[view]||({gallery:'Álbum',diary:'Diário de bordo',countries:'Por país',cities:'Por cidade',all:'Todos os lugares'}[view]||'Nossas memórias');
const showOverview=view==='overview';
const featured=[...places].sort((a,b)=>Number(Boolean(b.cover_id))-Number(Boolean(a.cover_id))).slice(0,2);
return <div className="shell reference-shell">
  <header className="mast reference-mobile"><div className="brand"><span><img src={base+'/portal.png'} alt=""/></span><b>CLÉVIA</b><i>ROTEIROS A DOIS</i></div><div className="actions"><button className="plain" aria-expanded={menu} aria-controls="reference-sidebar" onClick={()=>setMenu(!menu)}>Menu</button><button className="plain" onClick={logout}>Sair</button></div></header>
  <div className="workspace reference-layout">
    <aside id="reference-sidebar" className={menu?'sidebar open':'sidebar'} aria-label="Menu do diário">
      <div className="reference-brand"><span className="reference-symbol"><img src={base+'/portal.png'} alt=""/></span><div><strong>Clévia</strong><small>ROTEIROS A DOIS</small></div></div>
      <div className="portrait-region"><figure className="portrait reference-portrait"><Frame read={read} src={'/api/portrait/?v='+portrait} alt="Retrato privado do diário"/><figcaption className="sr">Retrato privado</figcaption></figure>
      <div className="actions portrait-actions"><label className="button plain portraitbtn">Escolher retrato<input type="file" className="sr" onChange={handlePortrait} accept="image/jpeg,image/png,image/webp"/></label><button className="plain portraitbtn" onClick={async()=>{if(confirm('Remover o retrato dos dois?'))try{await read('/api/portrait/',{method:'DELETE'});setPortrait(x=>x+1)}catch(err){setStatus(err.message)}}}>Remover</button></div></div>
      <nav>
        <p className="eyebrow">DIÁRIO</p>
        {navItems.map(([key,symbol,label])=><button aria-current={view===key?'page':undefined} key={key} onClick={()=>go(key)}><span className="nav-symbol" aria-hidden="true">{symbol}</span>{label}</button>)}
        <p className="eyebrow">COLEÇÕES</p>
        {['beach','restaurant','cafe'].map(key=><button aria-current={view===key?'page':undefined} key={key} onClick={()=>go(key)}><span className="nav-symbol" aria-hidden="true">{icon[key]}</span>{key==='cafe'?'Cafés':kinds[key]}</button>)}
        <details className="reference-details"><summary>Mais filtros</summary>
          {[['countries','Países'],['cities','Cidades'],...Object.entries(kinds).filter(([key])=>!['beach','restaurant','cafe'].includes(key))].map(([key,label])=><button aria-current={view===key?'page':undefined} key={key} onClick={()=>go(key)}>{label}</button>)}
        </details>
      </nav>
      <div className="reference-private"><span aria-hidden="true">♙</span> Só nós dois</div>
      <div className="actions reference-footer"><button className="plain export" onClick={exportRecords}>Exportar registros</button><button className="plain" onClick={logout}>Sair</button></div>
    </aside>
    <main className="main reference-main" id="memorias">
      {status&&<p className="small reference-status" role="status">{status}</p>}
      {view==='planner'? <Planner read={read} onMemory={load}/> : showOverview ? <>
        <header className="reference-intro"><div><p className="eyebrow">NOSSO DIÁRIO PRIVADO</p><h1>Nosso diário de passeios</h1></div>
          <div className="actions"><button className="secondary" onClick={()=>go('planner')}>Planejar encontro</button><button onClick={()=>setEditor({})}>+ Cadastrar lugar</button></div></header>
        <section className="reference-section" aria-label="Lugares em destaque">
          <h2>Lugares em destaque</h2>
          {featured.length ? <div className="place-spotlight-grid">{featured.map(p=><button type="button" className="place-spotlight" key={p.id} onClick={()=>setAlbum(p.id)}>
            <Cover p={p} read={read}/>
            <span className="place-spotlight-copy"><strong>{p.title}</strong>
              <span>{[location(p),kinds[p.category]].filter(Boolean).join(' · ')}</span>
            </span>
          </button>)}</div> : <div className="empty spot-empty"><span aria-hidden="true">✦</span><h3>Qual foi o primeiro lugar?</h3><p>Cadastrem um café, uma praia ou qualquer passeio e escolham uma foto para a capa.</p><button onClick={()=>setEditor({})}>Cadastrar primeiro lugar</button></div>}
        </section>
        <section className="reference-section recent-section">
          <div className="reference-section-head"><h2>Passeios recentes</h2><button className="plain" onClick={()=>setEditor({category:'cafe'})}>Registrar café</button></div>
          {places.length?<div className="recent-stops">{places.slice(0,5).map(p=><button className="recent-stop" key={p.id} onClick={()=>setAlbum(p.id)}>
            <Cover p={p} read={read}/><span className="recent-name"><strong>{p.title}</strong>{location(p)&&<span>{location(p)}</span>}</span><time dateTime={p.visited_on}>{date(p.visited_on)}</time>
          </button>)}</div>:<p className="empty">Quando registrarem um passeio, ele aparece aqui.</p>}
        </section>
      </> : <>

        <header className="reference-intro"><div><p className="eyebrow">ÍNDICE DE LEMBRANÇAS</p><h1>{browseTitle}</h1></div>
          <div className="actions intro-actions"><button className="secondary" onClick={()=>setEditor({category:'cafe'})}>Registrar café</button><button onClick={()=>setEditor({})}>+ Nova memória</button></div></header>
        <section className="browse">
          {!isDiary&&<div className="switch"><button aria-pressed={mode==='grid'} onClick={()=>setMode('grid')}>Grade</button><button aria-pressed={mode==='timeline'} onClick={()=>setMode('timeline')}>Linha do tempo</button></div>}
          <div className="filters"><label>Buscar<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Lugar ou lembrança"/></label>
            <label>Ano<select aria-label="Ano" value={year} onChange={e=>setYear(e.target.value)}><option value="">Todos</option>{years.map(y=><option key={y}>{y}</option>)}</select></label>
            {isGeo&&<label>{view==='countries'?'País':'Cidade'}<select aria-label={view==='countries'?'País':'Cidade'} value={geo} onChange={e=>setGeo(e.target.value)}><option value="">Todos</option>{groups.map(g=><option key={g}>{g}</option>)}</select></label>}
          </div><p role="status" className="small">{matching.length+' '+(matching.length===1?'memória':'memórias')}</p>
          {isDiary?<DiaryList entries={matching} read={read} open={setAlbum}/>:<div className={'memories '+mode}>{matching.map(p=><button className="memory" key={p.id} onClick={()=>setAlbum(p.id)}><Cover p={p} read={read}/><span className="cardtext"><span className="tag">{kinds[p.category]||kinds.other}</span><strong>{p.title}</strong><span>{location(p)}</span><time dateTime={p.visited_on}>{date(p.visited_on)}</time></span></button>)}</div>}
          {!matching.length&&<div className="empty">{isDiary&&!query&&!year?'Ainda não há anotações no Diário de bordo.':filtered?'Nenhuma memória nesta lista.':'O primeiro passeio pode ser o começo do álbum.'}</div>}
        </section>
      </>}
    </main>
  </div>
  {active&&!editor&&<Album place={active} read={read} onClose={()=>setAlbum('')} edit={p=>setEditor(p)} changed={load} removed={async()=>{setAlbum('');await load()}}/>}
  {editor&&<Editor place={editor} onClose={()=>setEditor(null)} onSave={async(fields,id)=>{
    await read(id?'/api/places/'+encodeURIComponent(id)+'/':'/api/places/',{method:id?'PATCH':'POST',body:fields});setEditor(null);await load();
  }}/>}
</div>;
}

