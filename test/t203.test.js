#!/usr/bin/env node
'use strict';
/* t203 — Encaminhamentos padrão: 12 especialidades na ordem do Marcell (t205), painel "Causas padrão", frase montada
   com uma ou várias causas, NOME: preservado, Padrão Softclyn em Imesp/Mais Saúde, timbre em Congonhal,
   celular 390 px, @media print, LGPD e 0 erros de JS. Prévias reais apenas com P. EXEMPLO. */
const http=require('http'),{spawn,execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const LOGIN=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T203_CDP||9703), SP=+(process.env.T203_HTTP||9103);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});

const ESP=[
 ['enc-endocrinologia','Endocrinologia',['Diabetes Descompensada','Obesidade','Síndrome Metabólica','Hipotireoidismo','Hipertireoidismo']],
 ['enc-nutricionista','Nutricionista',['Diabetes Descompensada','Obesidade','Síndrome Metabólica']],
 ['enc-nefrologia','Nefrologia',['Doença Renal Crônica','Proteinúria']],
 ['enc-psiquiatria','Psiquiatria',['Transtorno de Ansiedade','Transtorno Depressivo','Insônia']],
 ['enc-psicologia','Psicologia',['Transtorno de Ansiedade','Transtorno Depressivo','Insônia']],
 ['enc-pneumologia','Pneumologia',['Dispneia a Esclarecer com Exames Cardiovasculares dentro da Normalidade','DPOC','Cessação de Tabagismo','Síndrome da Apneia Obstrutiva do Sono Acentuada']],
 ['enc-cirurgia-vascular','Cirurgia Vascular',['Doença Arterial Obstrutiva Periférica (DAOP)','Aneurisma de Aorta Abdominal','Insuficiência Venosa Crônica / Varizes']],
 ['enc-neurologia','Neurologia',['Tontura / Síncope com Investigação Cardiológica dentro da Normalidade','Seguimento pós-AVC / AIT']],
 ['enc-urologia','Urologia',['Disfunção Erétil','Sintomas Prostáticos / HPB']],
 ['enc-gastroenterologia','Gastroenterologia',['Gastrite','DRGE']],
 ['enc-otorrinolaringologia','Otorrinolaringologia',['Vertigem / Tontura com Investigação Cardiológica dentro da Normalidade','Avaliação de Via Aérea Superior por Ronco / SAOS']],
 ['enc-hematologia','Hematologia',['Anemia a Esclarecer','Investigação de Trombofilia']]
];
const frase=(esp,cs)=>{if(!cs.length)return 'ENCAMINHO PACIENTE PARA AVALIAÇÃO.';return 'ENCAMINHO PACIENTE PARA AVALIAÇÃO DEVIDO A '+(cs.length===1?cs[0]:cs.slice(0,-1).join(', ')+' e '+cs[cs.length-1])+'.';};
// t208: modelo do Marcell — NOME: / (branco) / À ESPECIALIDADE / (branco) / frase / (2 brancos) / GRATO, / (branco) / À DISPOSIÇÃO.
const corpo=(nome,cs)=>'À '+nome.toUpperCase()+'||'+up(frase(nome,cs))+'|||'+'GRATO,||À DISPOSIÇÃO.';
const modT=(nome,cs,n)=>'NOME:'+(n?' '+n:'')+'||'+corpo(nome,cs);
const modSC=(nome,cs)=>corpo(nome,cs);
const up=s=>s.toUpperCase();

(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t203-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300)); if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error') erros.push('console.error '+JSON.stringify(d.params.args).slice(0,200));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const vis=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');return !!e && e.getClientRects().length>0 && getComputedStyle(e).visibility!=="hidden";})()');
  const folha=()=>E('ReceituarioUI.ler()');
  const folhaVis=()=>E('document.getElementById("editor").innerText');
  const armazenamento=()=>E('JSON.stringify({ls:Object.keys(localStorage).sort().map(k=>k+"="+localStorage.getItem(k)),ss:Object.keys(sessionStorage).sort().map(k=>k+"="+sessionStorage.getItem(k)),ck:document.cookie})');
  const trocar=async(local)=>{ await E('document.getElementById("local-pill").click()');await sleep(150); await E('document.querySelector(\'#local-menu button[data-local-opt="'+local+'"]\').click()');await sleep(450); };
  const abaEnc=async()=>{ await E('document.getElementById("aba-encaminhamentos").click()');await sleep(300); };
  const limpar=async()=>{await E('document.getElementById("blimpar").click()');await sleep(300);};
  const especialidade=async(id)=>{ await E('(function(){var s=document.getElementById("tipo");s.value='+JSON.stringify(id)+';s.dispatchEvent(new Event("change",{bubbles:true}));})()'); await sleep(300); };
  // clique real do mouse no checkbox da causa (índice na lista da especialidade)
  const clicarCausa=async(i)=>{
    const r=await E('(function(){var c=document.querySelector(\'#lista-causas input[data-causa="'+i+'"]\');c.scrollIntoView({block:"center"});var b=c.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2};})()');
    await ev('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x,y:r.y,button:'left',clickCount:1});
    await ev('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x,y:r.y,button:'left',clickCount:1});
    await sleep(250);
  };
  const causasPainel=()=>E('[...document.querySelectorAll("#lista-causas label span")].map(s=>s.textContent)');
  const marcadas=()=>E('[...document.querySelectorAll("#lista-causas input")].map(c=>c.checked)');
  const porNome=async(n)=>{ await E('(function(){var p=[...document.querySelectorAll("#editor p")].find(p=>/^NOME:/.test(p.textContent));p.textContent="NOME: "+'+JSON.stringify(n)+';p.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(150); };
  const shot=async(nome)=>{ const r=await ev('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); fs.writeFileSync(path.join(PREV,nome),Buffer.from(r.data,'base64')); };
  const baixarDocx=async()=>{
    await E('(function(){window.__dl=null;if(!window.__dlHook){window.__dlHook=1;var orig=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith("blob:")){var h=this.href,self=this;fetch(h).then(function(r){return r.arrayBuffer();}).then(function(b){var u=new Uint8Array(b),s="";for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);window.__dl={nome:self.download,b64:btoa(s)};});}return orig.call(this);};}})()');
    await E('document.getElementById("bdocx").click()');
    for(let i=0;i<40;i++){ if(await E('!!window.__dl')) break; await sleep(120); }
    const d=JSON.parse(await E('JSON.stringify(window.__dl)'));
    if(!d) return null;
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'t203-'));
    fs.writeFileSync(path.join(tmp,'a.docx'),Buffer.from(d.b64,'base64'));
    execFileSync('unzip',['-o','-q',path.join(tmp,'a.docx'),'-d',path.join(tmp,'x')]);
    const partes=[]; const walk=dd=>{for(const f of fs.readdirSync(dd).sort()){const p=path.join(dd,f);if(fs.statSync(p).isDirectory())walk(p);else partes.push(path.relative(path.join(tmp,'x'),p));}};
    walk(path.join(tmp,'x'));
    const doc=fs.readFileSync(path.join(tmp,'x/word/document.xml'),'utf8');
    fs.rmSync(tmp,{recursive:true,force:true});
    return {nome:d.nome,partes,doc};
  };
  const capMock='(function(){window.__cap=[];window.ClipboardItem=function(o){this.o=o;};Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:function(t){window.__cap.push([["text/plain",t]]);return Promise.resolve();},write:function(itens){return Promise.all(itens.map(function(it){var o=it.o||it;var ks=Object.keys(o||{});return Promise.all(ks.map(function(k){return Promise.resolve(o[k]).then(function(b){return b.text().then(function(t){return [k,t];});});})).then(function(a){window.__cap.push(a);});}));}}});})()';
  const copiar=async(botao)=>{await E(capMock);await E('document.getElementById("'+botao+'").click()');await sleep(400);return JSON.stringify(await E('window.__cap'));};

  await ev('Runtime.enable'); await ev('Page.enable');
  await ev('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  const BASE=process.env.BASE_URL||null;
  const URL0=BASE||'http://127.0.0.1:'+SP+'/documentos/';
  await ev('Page.navigate',{url:URL0+'?t='+Date.now()}); await sleep(1500);

  console.log('# 0. Arquivos');
  console.log(BASE?' (site publicado: '+BASE+')':'');
  if(!BASE){
    const sw=fs.readFileSync(path.join(SITE_DIR,'sw.js'),'utf8');
  ok(/CACHE\s*=\s*'documentos-v26'/.test(sw) && /CACHE_VENDOR\s*=\s*'documentos-vendor-v1'/.test(sw),'sw.js: documentos-v26 + documentos-vendor-v1');
  ok(crypto.createHash('sha256').update(fs.readFileSync(path.join(SITE_DIR,'src/transcritor-logica.js'))).digest('hex')==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','transcritor-logica.js SHA intacto');
  }
  const html=BASE?await (await fetch(URL0+'index.html?t='+Date.now())).text():fs.readFileSync(path.join(SITE_DIR,'index.html'),'utf8');
  ok(!html.includes('senha-provisoria') && /"provisoria":\s*false/.test(html),'build com DOCUMENTOS_LOGIN_SENHA (provisoria:false, sem senha-provisoria)');
  ok(!/enc-exemplo|especialidade a definir|TEXTO DO ENCAMINHAMENTO A DEFINIR/.test(html+(BASE?'':fs.readFileSync(path.join(SITE_DIR,'src/core.js'),'utf8'))),'placeholder enc-exemplo removido do código e do build');
  if(BASE){ const swp=await (await fetch(URL0+'sw.js?t='+Date.now())).text(); ok(/CACHE\s*=\s*'documentos-v26'/.test(swp) && /documentos-vendor-v1/.test(swp),'sw.js publicado: documentos-v26 + documentos-vendor-v1'); }

  await LOGIN.entrar(E);
  const armLogin=await armazenamento();

  console.log('# 1. Congonhal (timbre): especialidades e causas');
  await abaEnc();
  ok(await E('!document.getElementById("tipo-wrap").classList.contains("oculto") && document.querySelector("#tipo-wrap label").textContent==="Especialidade"'),'seletor "Especialidade" visível');
  const opts=await E('[...document.getElementById("tipo").options].map(o=>[o.value,o.textContent])');
  ok(JSON.stringify(opts)===JSON.stringify(ESP.map(e=>[e[0],e[1]])),'12 especialidades na ordem pedida (t205): '+opts.map(o=>o[1]).join(', '));
  ok(!opts.some(o=>/exemplo|a definir/i.test(o.join(' '))),'sem "enc-exemplo" / "a definir"');
  ok(await vis('#causas-enc'),'painel "Causas padrão" visível');
  ok((await E('document.getElementById("causas-titulo").textContent'))==='Causas padrão','título do painel: Causas padrão');
  ok(await E('document.getElementById("checklist").classList.contains("oculto")'),'checklist de exames oculto nesta aba');
  const pos=await E('(function(){var a=document.getElementById("causas-enc").getBoundingClientRect(),p=document.getElementById("page").getBoundingClientRect();return {ax:a.right,px:p.left};})()');
  ok(pos.ax<=pos.px+1,'desktop: painel de causas ao lado (à esquerda) da folha '+JSON.stringify(pos));
  for(const [eid,nome,cs] of ESP){
    await especialidade(eid);
    const pc=await causasPainel();
    ok(JSON.stringify(pc)===JSON.stringify(cs), nome+': causas do painel = '+JSON.stringify(pc));
    const f=await folha();
    ok(f.join('|')===modT(nome,[]),'Congonhal/'+nome+' base: '+JSON.stringify(f));
    ok((await marcadas()).every(x=>!x), nome+': nenhuma causa marcada no início');
  }

  console.log('# 2. Congonhal: marcar causas e preservar NOME');
  await especialidade('enc-endocrinologia');
  await porNome('P. EXEMPLO');
  await clicarCausa(0);
  let f=await folha();
  ok(f.join('|')===modT('Endocrinologia',['Diabetes Descompensada'],'P. EXEMPLO'),'1 causa: '+JSON.stringify(f));
  await clicarCausa(2); await clicarCausa(1);
  f=await folha();
  ok(f.join('|')===modT('Endocrinologia',['Diabetes Descompensada','Obesidade','Síndrome Metabólica'],'P. EXEMPLO'),'3 causas (vírgula e "e"), NOME preservado: '+JSON.stringify(f));
  ok(/À ENDOCRINOLOGIA[\s\S]*ENCAMINHO PACIENTE PARA AVALIAÇÃO DEVIDO A DIABETES DESCOMPENSADA, OBESIDADE E SÍNDROME METABÓLICA\.[\s\S]*GRATO,[\s\S]*À DISPOSIÇÃO\./.test(await folhaVis()) && !/^ENCAMINHAMENTO$/m.test(await folhaVis()),'frase visível na folha');
  ok(await E('document.querySelectorAll("#pilha .page, #pilha .editor-pilha").length===0 || !document.body.classList.contains("pilha-ativa")'),'1 única folha (sem pilha de várias folhas)');
  await clicarCausa(1);
  f=await folha();
  ok(f.join('|')===modT('Endocrinologia',['Diabetes Descompensada','Síndrome Metabólica'],'P. EXEMPLO'),'desmarcar obesidade → 2 causas com "e": '+JSON.stringify(f));
  await clicarCausa(0); await clicarCausa(2);
  f=await folha();
  ok(f.join('|')===modT('Endocrinologia',[],'P. EXEMPLO') && f[0]==='NOME: P. EXEMPLO','desmarcar tudo → base, NOME preservado: '+JSON.stringify(f));
  // complemento livre
  await clicarCausa(3);
  await E('(function(){var ed=document.getElementById("editor");var p=document.createElement("p");p.textContent="OBS: EM USO DE LEVOTIROXINA.";ed.appendChild(p);ed.dispatchEvent(new Event("input",{bubbles:true}));})()');await sleep(150);
  await clicarCausa(4);
  f=await folha();
  ok(f.includes('OBS: EM USO DE LEVOTIROXINA.') && f.includes(up(frase('Endocrinologia',['Hipotireoidismo','Hipertireoidismo']))) && f.includes('À ENDOCRINOLOGIA') && f.includes('GRATO,') && f[0]==='NOME: P. EXEMPLO','complemento digitado e NOME mantidos ao marcar outra causa: '+JSON.stringify(f));
  ok(await E('document.getElementById("editor").isContentEditable!==false && document.getElementById("editor").getAttribute("contenteditable")==="true"'),'folha editável');
  // trocar de especialidade e voltar mantém
  await especialidade('enc-pneumologia');
  f=await folha();
  ok(f[0]==='NOME: P. EXEMPLO' && f.includes('À PNEUMOLOGIA') && f.includes('ENCAMINHO PACIENTE PARA AVALIAÇÃO.'),'Pneumologia base com NOME da sessão: '+JSON.stringify(f));
  await especialidade('enc-endocrinologia');
  ok(JSON.stringify(await marcadas())===JSON.stringify([false,false,false,true,true]),'voltar à Endocrinologia mantém as causas marcadas');
  // Limpar
  await limpar();
  f=await folha();
  ok((await marcadas()).every(x=>!x),'Limpar desmarca as causas');
  ok(f.join('|')===modT('Endocrinologia',[]),'Limpar restaura o modelo base (como nos demais documentos, limpa também NOME:): '+JSON.stringify(f));

  console.log('# 3. Congonhal: Word, Copiar e impressão');
  await porNome('P. EXEMPLO');
  await especialidade('enc-pneumologia');
  await clicarCausa(3); await clicarCausa(1);
  f=await folha();
  ok(f.join('|')===modT('Pneumologia',['DPOC','Síndrome da Apneia Obstrutiva do Sono Acentuada'],'P. EXEMPLO') && f[0]==='NOME: P. EXEMPLO','Pneumologia SAOS + DPOC: '+JSON.stringify(f));
  ok(await vis('#page .hdr'),'Congonhal: timbre visível');
  ok((await E('document.getElementById("bprint").classList.contains("pri")')),'Congonhal: Imprimir primário');
  const dx=await baixarDocx();
  ok(dx && dx.nome==='ENCAMINHAMENTO - P. EXEMPLO.docx','Congonhal: Word = '+(dx&&dx.nome));
  ok(dx && /SÍNDROME DA APNEIA OBSTRUTIVA DO SONO ACENTUADA/.test(dx.doc) && /P\. EXEMPLO/.test(dx.doc) && dx.partes.some(p=>/media/.test(p)),'Congonhal: Word com a frase, NOME e timbre (imagens)');
  const cp=await copiar('bcopy');
  ok(/SÍNDROME DA APNEIA OBSTRUTIVA DO SONO ACENTUADA/.test(cp),'Congonhal: Copiar leva a frase');
  await ev('Emulation.setEmulatedMedia',{media:'print'}); await sleep(200);
  const pr=await E('[".sidebar",".bar","#causas-enc"].map(s=>{var e=document.querySelector(s);return e?getComputedStyle(e).display:"none";})');
  ok(pr.every(d=>d==='none'),'@media print oculta sidebar, topbar e painel de causas: '+pr.join(','));
  await ev('Emulation.setEmulatedMedia',{media:''}); await sleep(150);

  console.log('# 4. Íntegra e Pronto Atendimento (timbre)');
  for(const loc of ['integra','pronto-atendimento']){
    await trocar(loc); await abaEnc(); await limpar();
    await especialidade('enc-nutricionista');
    await porNome('P. EXEMPLO');
    await clicarCausa(1);
    f=await folha();
    ok(f[0]==='NOME: P. EXEMPLO' && f.join('|')===modT('Nutricionista',['Obesidade'],'P. EXEMPLO'),'Nutricionista em '+loc+': '+JSON.stringify(f));
    const d=await baixarDocx();
    ok(d && d.nome==='ENCAMINHAMENTO - P. EXEMPLO.docx',loc+': Word = '+(d&&d.nome));
  }

  console.log('# 5. Imesp e Mais Saúde (Padrão Softclyn)');
  for(const loc of ['imesp','mais-saude']){
    await trocar(loc); await abaEnc(); await limpar();
    ok(await E('document.body.classList.contains("modo-softclyn")'),loc+': modo Softclyn');
    const o2=await E('[...document.getElementById("tipo").options].map(o=>o.textContent)');
    ok(JSON.stringify(o2)===JSON.stringify(ESP.map(e=>e[1])),loc+': 12 especialidades na ordem pedida (t205)');
    ok(await vis('#causas-enc'),loc+': painel de causas visível');
    await especialidade('enc-endocrinologia');
    f=await folha();
    ok(f.join('|')===modSC('Endocrinologia',[]),loc+': base sem NOME: '+JSON.stringify(f));
    await clicarCausa(0); await clicarCausa(1); await clicarCausa(2);
    f=await folha();
    ok(f.join('|')===modSC('Endocrinologia',['Diabetes Descompensada','Obesidade','Síndrome Metabólica']),loc+': 3 causas: '+JSON.stringify(f));
    ok(!(await vis('#page .hdr')) && !(await vis('#data')),loc+': sem timbre e sem data');
    ok(!/NOME:/.test(await folhaVis()),loc+': sem NOME:');
    const lay=await E('(function(){var pg=getComputedStyle(document.getElementById("page")),p=getComputedStyle(document.querySelector("#editor p"));return [pg.paddingLeft,pg.paddingTop,p.fontFamily,p.fontSize,p.lineHeight].join("|");})()');
    ok(/^75\.59\d*px\|75\.59\d*px\|.*DejaVu Serif Condensed.*\|14\.6667px\|19\.4667px$/.test(lay),loc+': margens 20 mm, DejaVu Serif Condensed 11 pt, entrelinha 14,6 pt ('+lay+')');
    ok(await vis('#bcopyhtml') && (await E('document.getElementById("bcopyhtml").textContent')).trim()==='Copiar Softclyn' && await E('document.getElementById("bcopyhtml").classList.contains("pri")'),loc+': "Copiar Softclyn" primário');
    const cs=await copiar('bcopyhtml');
    ok(/À ENDOCRINOLOGIA/.test(cs) && /ENCAMINHO PACIENTE PARA AVALIAÇÃO DEVIDO A DIABETES DESCOMPENSADA, OBESIDADE E SÍNDROME METABÓLICA\./.test(cs) && /GRATO,/.test(cs) && /À DISPOSIÇÃO\./.test(cs) && !/NOME:/.test(cs),loc+': Copiar Softclyn leva a frase sem NOME:');
    const d=await baixarDocx();
    const hoje=await E('SoftclynReceituario.dataHoje().replace(/\\//g,"-")');
    ok(d && d.nome==='encaminhamento-'+hoje+'.docx',loc+': Word = '+(d&&d.nome));
    ok(d && !d.partes.some(p=>/media|header/.test(p)) && /SÍNDROME METABÓLICA/.test(d.doc),loc+': Word sem timbre e com a frase');
    await limpar();
    ok((await marcadas()).every(x=>!x) && (await folha()).join('|')===modSC('Endocrinologia',[]),loc+': Limpar desmarca e restaura o base');
  }

  console.log('# 6. Celular 390 px');
  await trocar('congonhal'); await abaEnc(); await limpar();
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true}); await sleep(500);
  await abaEnc();
  await especialidade('enc-endocrinologia');
  await porNome('P. EXEMPLO');
  const semRol=async(t)=>{const m=await E('({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,bw:document.body.scrollWidth})');ok(m.sw<=m.cw+1 && m.bw<=m.cw+1,t+' sem rolagem horizontal '+JSON.stringify(m));};
  await semRol('celular 390px');
  ok(await vis('#causas-enc') && await vis('#causas-recolher'),'celular: painel de causas com botão recolher');
  ok(!(await vis('#causas-titulo')) && (await E('document.getElementById("causas-recolher-titulo").textContent'))==='Causas padrão','celular: título "Causas padrão" aparece uma vez só (no botão recolher)');
  const pc=await E('(function(){var a=document.getElementById("causas-enc").getBoundingClientRect(),p=document.getElementById("page").getBoundingClientRect();return {ab:a.bottom,pt:p.top,aw:a.width};})()');
  ok(pc.ab<=pc.pt+1,'celular: painel de causas acima da folha '+JSON.stringify(pc));
  await E('document.getElementById("causas-recolher").click()');await sleep(250);
  ok(await E('document.getElementById("causas-enc").classList.contains("recolhido")') && !(await vis('#lista-causas')),'celular: recolher esconde as causas');
  await E('document.getElementById("causas-recolher").click()');await sleep(250);
  ok(!(await E('document.getElementById("causas-enc").classList.contains("recolhido")')) && await vis('#lista-causas'),'celular: abrir mostra as causas');
  await clicarCausa(0); await clicarCausa(1); await clicarCausa(2);
  f=await folha();
  ok(f[0]==='NOME: P. EXEMPLO' && f.join('|')===modT('Endocrinologia',['Diabetes Descompensada','Obesidade','Síndrome Metabólica'],'P. EXEMPLO'),'celular: causas usáveis por toque/clique: '+JSON.stringify(f));
  await semRol('celular 390px com causas marcadas');
  await shot('t203-encaminhamentos-celular-390.png');
  await ev('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false}); await sleep(400);

  console.log('# 7. Prévias desktop');
  await trocar('imesp'); await abaEnc(); await limpar();
  await especialidade('enc-endocrinologia');
  await clicarCausa(0); await clicarCausa(1); await clicarCausa(2);
  await E('document.activeElement&&document.activeElement.blur()'); await E('window.scrollTo(0,0)'); await sleep(4000); // espera o aviso "Folha limpa" sumir
  await shot('t203-encaminhamentos-imesp-desktop.png');
  await trocar('congonhal'); await abaEnc(); await limpar();
  await especialidade('enc-pneumologia');
  await porNome('P. EXEMPLO');
  await clicarCausa(3); await clicarCausa(1);
  await E('document.activeElement&&document.activeElement.blur()'); await E('window.scrollTo(0,0)'); await sleep(4000); // espera o aviso "Folha limpa" sumir
  await shot('t203-encaminhamentos-congonhal-desktop.png');

  console.log('# 8. LGPD e erros de JS');
  const arm=JSON.parse(await armazenamento());
  const tudo=arm.ls.concat(arm.ss).join(' ')+' '+arm.ck;
  ok(!/P\. EXEMPLO|EXEMPLO|ENCAMINH|diabetes/i.test(tudo),'LGPD: nenhum dado de paciente/encaminhamento no armazenamento: '+tudo);
  ok(arm.ls.every(k=>/^documentos-(ultimo-local|sessao-persistente)=/.test(k)) && arm.ss.every(k=>/^documentos-(logado|local-sessao)=/.test(k)) && !arm.ck,'armazenamento só login/local');
  ok(erros.length===0,'0 erros de JS'+(erros.length?': '+erros.join(' | '):''));
  console.log('\n'+oks+' ok, '+falhas+' falhas');
 }catch(e){ console.log('ERRO', e.stack||e); falhas++; }
 finally{ chrome.kill(); srv.close(); process.exit(falhas?1:0); }
})();
