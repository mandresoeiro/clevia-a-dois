/* Run against a static export with NEXT_PUBLIC_BASE_PATH=/clevia-a-dois
   and NEXT_PUBLIC_API_URL=https://api.example.test. API responses are fixture-only. */
const {chromium}=require('playwright');
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../out'),prefix='/clevia-a-dois/';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://localhost').pathname;
  if(!p.startsWith(prefix))return res.writeHead(404).end();
  const file=path.resolve(root,p.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
  try{
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[],plans=[],places=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route('https://api.example.test/**',async route=>{
      const q=route.request(),p=new URL(q.url()).pathname,m=q.method(),headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,DELETE,OPTIONS','access-control-allow-headers':'authorization,content-type'};
      const json=(data,status=200)=>route.fulfill({headers,json:data,status});
      if(m==='OPTIONS')return route.fulfill({headers,status:204});
      if(p==='/api/login/')return json({token:'test-fixture'});
      if(q.headers().authorization!=='Bearer test-fixture')return json({detail:'Não autorizado.'},401);
      if(p==='/api/places/')return json(places);
      if(p==='/api/encounters/'){
        if(m==='POST'){const obj={...q.postDataJSON(),id:'plan-fixture',completed_at:null,place_id:null};plans.push(obj);return json(obj,201)}
        return json(plans);
      }
      if(p==='/api/encounters/plan-fixture/'&&m==='PATCH'){Object.assign(plans[0],q.postDataJSON());return json(plans[0])}
      if(p==='/api/encounters/plan-fixture/complete/'){
        plans[0].completed_at='2026-12-30T23:00:00Z';plans[0].place_id='place-fixture';
        const data=q.postDataJSON();
        places.push({id:'place-fixture',title:plans[0].location,city:plans[0].city,visited_on:plans[0].scheduled_on,...data});
        return json(plans[0]);
      }
      return json({detail:'Não encontrado.'},404);
    });
    await page.goto('http://127.0.0.1:'+server.address().port+prefix);
    await page.getByLabel('E-mail').fill('member@example.test');
    await page.getByLabel('Senha').fill('only-fixture');
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.getByRole('button',{name:'Planejar encontro'}).click();
    await page.getByRole('button',{name:'Novo encontro'}).click();
    await page.getByLabel('Nome do encontro').fill('Encontro fictício');
    await page.getByLabel('Local',{exact:true}).fill('Café fictício');
    await page.getByLabel('Cidade',{exact:true}).fill('Belém');
    await page.getByLabel('Concluir Enviar o convite').check();
    await page.getByRole('button',{name:'Adicionar item'}).click();
    await page.getByLabel('Item',{exact:true}).fill('Aperitivo');
    await page.getByLabel('Preço em reais').fill('20');
    await page.getByRole('button',{name:'Salvar encontro'}).click();
    await page.getByText('Encontro salvo para os dois.').waitFor();
    assert.equal(plans[0].checklist[0].done,true);
    assert.equal(plans[0].expenses[0].cents,2000);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.getByRole('button',{name:'Voltar aos encontros'}).click();
    await page.getByRole('button',{name:/Encontro fictício/}).click();
    assert.equal(await page.getByLabel('Concluir Enviar o convite').isChecked(),true);
    await page.getByRole('button',{name:'Registrar como vivido'}).click();
    await page.getByLabel('Como foi?').fill('Memória fictícia para teste.');
    await page.getByRole('button',{name:'Salvar no diário'}).click();
    await page.getByText('Memória adicionada ao diário de bordo.').waitFor();
    assert.equal(places.length,1);
    await page.getByRole('button',{name:'Voltar aos encontros'}).click();
    await page.getByRole('button',{name:'Vividos',exact:true}).click();
    await page.getByRole('button',{name:/Encontro fictício/}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('OK: criação, checklist, orçamento, salvar, reabrir, conclusão, filtro e layout móvel.');
  }finally{await browser.close();server.close()}
})().catch(err=>{console.error(err);server.closeAllConnections();server.close();process.exitCode=1});
