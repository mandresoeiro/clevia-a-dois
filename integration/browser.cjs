/* Executar contra Django local já iniciado. Testa o build em /clevia/ sem mock da API. */
const {chromium}=require('playwright'), fs=require('node:fs'), http=require('node:http'), path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../frontend/out'),prefix='/clevia/';
const allowed={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain'};
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  if(!pathname.startsWith(prefix))return res.writeHead(404).end();
  const file=path.resolve(root,pathname.slice(prefix.length)||'index.html');
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':allowed[path.extname(file)]||'application/octet-stream'});
  fs.createReadStream(file).pipe(res);
});
(async()=>{
  await new Promise(resolve=>server.listen(3015,'127.0.0.1',resolve));
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
  const fresh=async(width,height)=>{
    const p=await browser.newPage({viewport:{width,height}});
    p.setDefaultTimeout(10000);return p;
  };
  try{
    const url='http://127.0.0.1:3015/clevia/';
    const a=await fresh(1250,930),b=await fresh(390,850);
    const errors=[];a.on('pageerror',e=>errors.push(e.message));b.on('pageerror',e=>errors.push(e.message));
    const signIn=async(page,slot)=>{
      await page.goto(url); await page.getByLabel('E-mail').fill(process.env['CLEVIA_TEST_'+slot+'_EMAIL']);
      await page.getByLabel('Senha').fill(process.env['CLEVIA_TEST_'+slot+'_PASSWORD']);
      await page.getByRole('button',{name:'Entrar',exact:true}).click();
      await page.getByRole('heading',{name:'Nosso diário de passeios'}).waitFor();
    };
    await signIn(a,'ONE');
    const sample=[
      ['Entre o céu e o mar','beach','João Pessoa','Paraíba','Brasil','2026-12-06'],
      ['O café do casarão','cafe','Belém','Pará','Brasil','2026-11-30'],
      ['À mesa, sem pressa','restaurant','Porto','Norte','Portugal','2026-11-08'],
    ];
    const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=','base64');
    for(const [i,[name,category,city,region,country,date]] of sample.entries()){
      await a.getByRole('button',{name:i===1?'Registrar café':'+ Cadastrar lugar'}).click();
      const dlg=a.getByRole('dialog',{name:'Nova memória'});
      await dlg.getByLabel('Nome do lugar').fill(name);
      if(i===1)assert.equal(await dlg.locator('select[name=category]').inputValue(),'cafe');
      else await dlg.locator('select[name=category]').selectOption(category);
      await dlg.getByLabel('Cidade',{exact:true}).fill(city);
      await dlg.getByLabel('Estado / região').fill(region);
      await dlg.getByLabel('País',{exact:true}).fill(country);
      await dlg.getByLabel('Data da visita').fill(date);
      await dlg.getByLabel('O que achamos').fill(i===1?'Ambiente calmo, café cremoso e bolo com gosto de limão de verdade.':'Memória fictícia de demonstração.');
      if(i===1){
        await dlg.getByLabel('O que pedimos').fill('Cappuccino e bolo de limão');
        await dlg.getByLabel('Voltaríamos?').selectOption('yes');
      }
      await dlg.getByRole('button',{name:'Salvar memória'}).click();
      await a.locator('.recent-stop').getByText(name,{exact:true}).click();
      const album=a.getByRole('dialog',{name});
      await album.locator('input[type=file]').setInputFiles(process.env.CLEVIA_ART
        ?path.join(process.env.CLEVIA_ART,String(i)+'.jpg'):{name:'sample.png',mimeType:'image/png',buffer:pixel});
      await album.getByRole('button',{name:'Usar como capa'}).click();
      await album.getByRole('button',{name:'Foto de capa'}).waitFor();
      await album.getByRole('button',{name:'Fechar'}).click();
    }
    await signIn(b,'TWO');
    await b.locator('.recent-stop').getByText(sample[0][0],{exact:true}).click();
    await b.getByRole('button',{name:'Ampliar foto 1'}).click();
    await b.getByRole('img',{name:'Foto do passeio ampliada'}).waitFor();
    await b.getByRole('button',{name:'Fechar'}).click();
    await b.getByRole('button',{name:'Menu',exact:true}).click();
    await b.getByRole('button',{name:'Diário de bordo',exact:true}).click();
    await b.getByRole('heading',{name:'Diário de bordo',exact:true}).waitFor();
    const cafe=b.locator('.diary-entry').filter({has:b.getByRole('heading',{name:'O café do casarão'})});
    await cafe.getByText('Cappuccino e bolo de limão',{exact:true}).waitFor();
    await cafe.getByText('Ambiente calmo, café cremoso e bolo com gosto de limão de verdade.',{exact:true}).waitFor();
    await cafe.getByText('Sim',{exact:true}).waitFor();
    if(process.env.CLEVIA_DIARY_SCREEN){
      await a.getByRole('button',{name:'Diário de bordo',exact:true}).click();
      await a.getByLabel('Buscar',{exact:true}).fill('cappuccino');
      await a.locator('.diary-entry').getByText('Cappuccino e bolo de limão',{exact:true}).waitFor();
      await a.locator('.diary-entry img').waitFor();
      await a.getByRole("heading",{name:"Diário de bordo",exact:true}).click();
      await a.mouse.move(1,1);
      await a.screenshot({path:process.env.CLEVIA_DIARY_SCREEN,fullPage:true});
      await a.getByRole('button',{name:'Todos os lugares',exact:true}).click();
    }
    await b.getByRole('button',{name:'Menu',exact:true}).click();
    await b.locator('summary').getByText('Mais filtros',{exact:true}).click();
    await b.getByRole('button',{name:'Países',exact:true}).click();
    await b.locator('.filters select').last().selectOption('Portugal');
    assert.equal(await b.locator('.memory').count(),1);
    assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
    assert.deepEqual(errors,[]);
    if(process.env.CLEVIA_SCREEN) {
      await a.getByRole('button',{name:'Visão geral',exact:true}).click();
      await a.waitForFunction(()=>document.querySelectorAll('.place-spotlight img').length===2);
      await a.mouse.move(1,1);
      await a.screenshot({path:process.env.CLEVIA_SCREEN,fullPage:true});
    }
    await a.getByRole('button',{name:'Todos os lugares',exact:true}).click();
    for(const [name] of sample){
      await a.locator('.memory').getByText(name,{exact:true}).click();
      a.once('dialog',d=>d.accept());
      await a.getByRole('button',{name:'Apagar passeio'}).click();
      await a.getByRole('dialog').waitFor({state:'hidden'});
    }
    console.log('OK: Painel direto, diário, fotos, duas contas e navegação verificados no Next exportado ligado ao Django.');
  }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.closeAllConnections();server.close();process.exitCode=1;});
