#!/usr/bin/env node
/* t147: tela de login (senha certa/errada, Sair, recarregar, offline) e Locais de Atendimento
   (ordem, troca de cidade/timbre no Word e na impressão). Só dados fictícios (P. EXEMPLO).
   A senha usada é DOCUMENTOS_LOGIN_SENHA se existir; senão, a provisória de teste do build. */
'use strict';
const http=require('http'),{spawn,execSync}=require('child_process'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const L147=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T147_CDP||9631), SP=+(process.env.T147_HTTP||9031);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':f.endsWith('.js')?'text/javascript; charset=utf-8':(f.endsWith('.html')?'text/html; charset=utf-8':'application/octet-stream')});fs.createReadStream(f).pipe(res);});
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const ud='/tmp/t147-'+Date.now();
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir='+ud,'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
  const abrir=async()=>{await ev('Page.navigate',{url:URL0+'?t='+Date.now()});await sleep(1200);};
  const recarregar=async()=>{await ev('Page.reload',{ignoreCache:false});await sleep(1500);};
  const tela=()=>E(`DocumentosAcesso.tela()`);
  const shot=async(nome,full)=>{const s=await ev('Page.captureScreenshot',{format:'png',captureBeyondViewport:!!full});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const visivel=sel=>E(`(function(){var e=document.querySelector(${JSON.stringify(sel)});return !!e && e.getClientRects().length>0 && getComputedStyle(e).visibility!=='hidden';})()`);
  const entrar=async(u,s)=>{await E(`(function(){document.getElementById('login-usuario').value=${JSON.stringify(u)};document.getElementById('login-senha').value=${JSON.stringify(s)};})()`);await E(`document.getElementById('form-login').requestSubmit()`);await sleep(2500);};
  const SENHA=L147.senhaTeste();
  await ev('Runtime.enable');await ev('Page.enable');await ev('Network.enable');

  console.log('# 0. build: só hash forte, senha nunca em texto');
  const html=fs.readFileSync(path.join(SITE_DIR,'index.html'),'utf8');
  const cfg=JSON.parse(html.match(/var LOGIN_CFG=(\{.*?\});/)[1]);
  ok(cfg.algo==='PBKDF2-SHA256' && cfg.iteracoes>=300000 && Buffer.from(cfg.salt,'base64').length>=16 && Buffer.from(cfg.hash,'base64').length===32, `PBKDF2-SHA256, ${cfg.iteracoes} iterações, salt ${Buffer.from(cfg.salt,'base64').length} bytes`);
  ok(!html.includes(SENHA) && !fs.readFileSync(path.join(SITE_DIR,'build.py'),'utf8').includes(SENHA) || !process.env.DOCUMENTOS_LOGIN_SENHA && !html.includes(L147.SENHA_PROVISORIA), 'senha não aparece em texto no index.html');
  if(process.env.DOCUMENTOS_LOGIN_SENHA) ok(!fs.readFileSync(path.join(SITE_DIR,'build.py'),'utf8').includes(SENHA),'senha não aparece no build.py');
  const calc=crypto.pbkdf2Sync(SENHA,Buffer.from(cfg.salt,'base64'),cfg.iteracoes,32,'sha256').toString('base64');
  ok(calc===cfg.hash,'hash embutido confere com a senha de teste');
  ok(cfg.provisoria===!process.env.DOCUMENTOS_LOGIN_SENHA,'marca de senha provisória coerente: '+cfg.provisoria);

  console.log('# 1. login');
  await ev('Emulation.clearDeviceMetricsOverride');
  await abrir();
  await E(`sessionStorage.clear();localStorage.clear()`); await recarregar();
  ok(await tela()==='login','abre na tela de login');
  ok(await visivel('#login-usuario') && await visivel('#login-senha') && !(await visivel('header.bar')) && !(await visivel('#page')),'login antes de tudo: app escondido');
  ok((await E(`[...document.querySelectorAll('#form-login label')].map(l=>l.textContent.trim()).join('|')`))==='Usuário|Senha|Manter conectado por 6 h','campos Usuário, Senha e Manter conectado (t172)');
  ok((await E(`document.getElementById('login-provisoria').hidden`))===!cfg.provisoria,'aviso de senha provisória só quando provisória');
  await shot('t147-login-desktop.png');
  await entrar('marcell','senha-errada-qualquer'); 
  ok(await tela()==='login' && (await E(`document.getElementById('login-erro').textContent`))==='Usuário ou senha incorretos.','senha errada: fica no login e mostra mensagem');
  await shot('t147-login-senha-errada-desktop.png');
  await entrar('outro',SENHA);
  ok(await tela()==='login' && /incorretos/.test(await E(`document.getElementById('login-erro').textContent`)),'usuário errado com senha certa: recusa');
  await entrar('Marcell',SENHA);
  ok(await tela()==='locais','senha certa: vai para Locais de Atendimento');
  ok((await E(`sessionStorage.getItem('documentos-logado')`))==='1','sessionStorage só com a flag de logado');
  const st=await E(`JSON.stringify({s:{...sessionStorage},l:{...localStorage},c:document.cookie})`);
  ok(!/senha|password/i.test(st) && !st.includes(SENHA),'senha não fica guardada: '+st.replace(SENHA,'***'));

  console.log('# 2. locais: ordem e escolha');
  ok((await E(`document.getElementById('locais-titulo').textContent`))==='Locais de Atendimento','título');
  const ordem=await E(`[...document.querySelectorAll('#locais-lista button')].map(b=>b.childNodes[0].textContent).join('|')`);
  ok(ordem==='Prefeitura de Congonhal|Íntegra|Imesp|Mais Saúde|Pronto Atendimento','ordem exata: '+ordem);
  ok(!(await visivel('header.bar')),'app ainda escondido na tela de locais');
  await shot('t147-locais-desktop.png');
  await recarregar();
  ok(await tela()==='locais','recarregar logado sem local escolhido: continua em Locais');
  await E(`document.querySelector('#locais-lista button[data-local=congonhal]').click()`);await sleep(300);
  ok(await tela()==='app' && (await visivel('header.bar')),'escolheu local: abre o app');
  ok((await E(`document.getElementById('local-nome').textContent`))==='Prefeitura de Congonhal','barra mostra o local ativo');
  await recarregar();
  ok(await tela()==='app' && (await E(`document.getElementById('local-nome').textContent`))==='Prefeitura de Congonhal','recarregar: continua logado e no local escolhido');

  console.log('# 3. Sair');
  await E(`document.getElementById('bsair').click()`);await sleep(300);
  ok(await tela()==='login' && !(await visivel('header.bar')),'Sair volta ao login e esconde o app');
  ok((await E(`sessionStorage.getItem('documentos-logado')`))===null,'Sair apaga a flag');
  await recarregar();
  ok(await tela()==='login','depois de Sair, recarregar continua no login');

  console.log('# 4. troca de local: cidade e timbre');
  await entrar('marcell',SENHA);
  ok(/último usado/.test(await E(`document.querySelector('#locais-lista button[data-local=congonhal]').textContent`)),'último local usado é lembrado e indicado');
  await E(`document.querySelector('#locais-lista button[data-local=congonhal]').click()`);await sleep(300);
  const pdfInfo=async(nome)=>{await ev('Emulation.setEmulatedMedia',{media:'print'});const pdf=await ev('Page.printToPDF',{printBackground:true,preferCSSPageSize:true});await ev('Emulation.setEmulatedMedia',{media:''});const f='/tmp/t147-'+nome+'.pdf';fs.writeFileSync(f,Buffer.from(pdf.data,'base64'));execSync(`pdftoppm -r 60 -png -f 1 -l 1 ${f} /tmp/t147-${nome}`);return {t:execSync('pdftotext -layout '+f+' -').toString(),png:`/tmp/t147-${nome}-1.png`};};
  const docxLocal=async(nome)=>{const b=await E(`ReceituarioUI.docxB64()`);const f='/tmp/t147-'+nome+'.docx';fs.writeFileSync(f,Buffer.from(b,'base64'));return {doc:execSync(`unzip -p ${f} word/document.xml`).toString(),img1:crypto.createHash('sha256').update(execSync(`unzip -p ${f} word/media/image1.png`)).digest('hex'),img2:crypto.createHash('sha256').update(execSync(`unzip -p ${f} word/media/image2.jpeg`)).digest('hex'),hdr:execSync(`unzip -p ${f} word/header1.xml`).toString()};};
  const abrirPresc=async()=>{await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(250);await E(`(function(){var ed=document.body.classList.contains('pilha-ativa')?document.querySelector('#pilha .editor-pilha'):document.getElementById('editor');var p=[...ed.querySelectorAll('p')].find(p=>/^NOME:/.test(p.textContent));p.textContent='NOME: P. EXEMPLO';p.dispatchEvent(new Event('input',{bubbles:true}));})()`);await sleep(150);};
  await abrirPresc();
  let d=await docxLocal('cong');
  ok(/CONGONHAL, \d/.test(d.doc.replace(/<[^>]+>/g,'')) || /CONGONHAL/.test(d.doc),'Congonhal: Word com CONGONHAL');
  const logoCong=d.img1, endCong=d.img2;
  let p=await pdfInfo('cong');
  ok(/CONGONHAL, \d/.test(p.t),'Congonhal: impressão com CONGONHAL');
  await shot('t147-documento-congonhal-desktop.png');
  // timbre de teste (só no teste) para o Pronto Atendimento (t178: Imesp e Mais Saúde seguem o Padrão Softclyn, sem timbre), para provar que o timbre troca na tela, no Word e na impressão
  const pngTeste=execSync(`python3 -c "import zlib,struct,base64\ndef png(w,h,rgb):\n  raw=b''.join(b'\\x00'+bytes(rgb)*w for _ in range(h))\n  ch=lambda t,d: struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)\n  return base64.b64encode(b'\\x89PNG\\r\\n\\x1a\\n'+ch(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')).decode()\nprint(png(200,60,(200,30,30)))"`).toString().trim();
  await E(`(function(){ ASSETS.locais=ASSETS.locais||{}; ASSETS.locais['teste-pa']={header:ASSETS.header, logo:${JSON.stringify(pngTeste)}, logoTipo:'image/png', endereco:${JSON.stringify(pngTeste)}, enderecoTipo:'image/png'}; Receituario.local('pronto-atendimento').timbre='teste-pa'; })()`);
  // Trocar local pela barra em 1 clique
  await E(`document.getElementById('local-pill').click()`);await sleep(150);
  ok(!(await E(`document.getElementById('local-menu').hidden`)),'seletor de local abre menu rápido em 1 clique');
  await E(`document.querySelector('#local-menu button[data-local-opt=pronto-atendimento]').click()`);await sleep(300);
  ok(await tela()==='app' && (await E(`document.getElementById('local-nome').textContent`))==='Pronto Atendimento','local ativo: Pronto Atendimento');
  const folha=await E(`(document.body.classList.contains('pilha-ativa')?document.querySelector('#pilha .editor-pilha'):document.getElementById('editor')).innerText`);
  ok(/\[CIDADE A DEFINIR\], \d/.test(folha) && !/CONGONHAL,/.test(folha),'Pronto Atendimento: cidade vira o placeholder [CIDADE A DEFINIR] na tela');
  d=await docxLocal('imesp');
  ok(/\[CIDADE A DEFINIR\]/.test(d.doc) && !/CONGONHAL/.test(d.doc),'Pronto Atendimento: Word com o placeholder de cidade');
  ok(d.img1!==logoCong && d.img2!==endCong,'Pronto Atendimento: Word com o timbre do local (timbre de teste)');
  p=await pdfInfo('imesp');
  ok(/\[CIDADE A DEFINIR\], \d/.test(p.t) && !/CONGONHAL,/.test(p.t),'Pronto Atendimento: impressão com o placeholder de cidade');
  const cor=execSync(`python3 -c "import sys;from PIL import Image;im=Image.open('${p.png}').convert('RGB');print(sum(1 for px in im.getdata() if px[0]>150 and px[1]<80 and px[2]<80))"`).toString().trim();
  const corC=execSync(`python3 -c "from PIL import Image;im=Image.open('/tmp/t147-cong-1.png').convert('RGB');print(sum(1 for px in im.getdata() if px[0]>150 and px[1]<80 and px[2]<80))"`).toString().trim();
  ok(+cor>500 && +corC<50, `Pronto Atendimento: impressão com o timbre do local (pixels do timbre de teste: ${cor}; em Congonhal: ${corC})`);
  const bg=await E(`getComputedStyle(document.querySelector('#page .hdr .l1')).backgroundImage.slice(0,40)`);
  ok(/data:image\/png/.test(bg),'Pronto Atendimento: timbre trocado na tela');
  await shot('t147-documento-pronto-atendimento-timbre-de-teste-desktop.png');
  // local sem timbre próprio: timbre atual provisório + placeholder de cidade
  await E(`document.getElementById('local-pill').click()`);await sleep(150);await E(`document.querySelector('#local-menu button[data-local-opt=integra]').click()`);await sleep(300);
  d=await docxLocal('integra');
  ok(d.img1===logoCong && d.img2===endCong,'Íntegra: timbre atual (provisório) no Word');
  ok(/\[CIDADE A DEFINIR\]/.test(d.doc),'Íntegra: placeholder de cidade no Word');
  ok(!(await E(`document.getElementById('local-prov').hidden`)),'barra indica timbre provisório');
  // pilha com vários marcados: cidade troca em todas as páginas; voltar a Congonhal restaura
  await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(200);
  await E(`document.querySelector('#lista-check input[value=vitd-b12-mg]').click()`);await sleep(100);
  await E(`document.querySelector('#lista-check input[value=noripurum]').click()`);await sleep(200);
  // t178: Mais Saúde e Imesp agora seguem o Padrão Softclyn (sem cidade); a troca de cidade na pilha é testada com o Pronto Atendimento
  await E(`document.getElementById('local-pill').click()`);await sleep(150);
  await E(`document.querySelector('#local-menu button[data-local-opt=integra]').click()`);await sleep(300); // t232: no Pronto Atendimento as vitaminas saíram das Prescrições padrão; a pilha de 2 prescrições é testada na Íntegra (mesmo placeholder de cidade)
  let pil=await E(`[...document.querySelectorAll('#pilha .editor-pilha')].map(e=>/\\[CIDADE A DEFINIR\\], /.test(e.innerText)?'def':(/CONGONHAL, /.test(e.innerText)?'cong':'?')).join()`);
  ok(pil==='def,def','pilha com 2 prescrições: cidade trocada nas duas páginas ('+pil+')');
  // medicamentos: desligar/religar continua achando o fim dos blocos com a cidade nova
  await E(`document.querySelector('#lista-med input[data-med=mecobalamina]') && document.querySelector('#lista-med input[data-med=mecobalamina]').click()`);await sleep(200);
  await E(`document.getElementById('local-pill').click()`);await sleep(150);await E(`document.querySelector('#local-menu button[data-local-opt=congonhal]').click()`);await sleep(300);
  pil=await E(`[...document.querySelectorAll('#pilha .editor-pilha')].map(e=>/\\[CIDADE A DEFINIR\\], /.test(e.innerText)?'def':(/CONGONHAL, /.test(e.innerText)?'cong':'?')).join()`);
  ok(pil==='cong,cong','voltar para Congonhal: CONGONHAL nas duas páginas ('+pil+')');
  // risco cirúrgico
  await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('atendimentos')`);await E(`ReceituarioUI.setTipo('risco-cirurgico-m')`);await sleep(250);
  await E(`document.getElementById('local-pill').click()`);await sleep(150);
  await E(`document.querySelector('#local-menu button[data-local-opt="pronto-atendimento"]').click()`);await sleep(300);
  const rr=await E(`ReceituarioUI.ler().join('|')`);
  ok(/\[CIDADE A DEFINIR\], /.test(rr) && !/CONGONHAL,/.test(rr),'risco cirúrgico: cidade do local');
  // t153: pastas por local e por tela (detalhes em t153.test.js)
  ok((await E(`document.getElementById('bpasta').dataset.telaPasta`))==='prescricoes' && !(await E(`Receituario.tiposDaAba('atendimentos').some(t=>/^risco-cirurgico/.test(t.id))`)),'PA: risco cirúrgico saiu dos Atendimentos e o PA abre em Prescrições padrão (t251); pasta é a da tela atual (prescricoes)');

  console.log('# 5. offline (service worker)');
  console.log('  sw:',await E(`(async()=>{try{await navigator.serviceWorker.register('./sw.js',{scope:'./'})}catch(e){return 'erro registro '+e};const r=await navigator.serviceWorker.getRegistration();return r?('ativo='+!!r.active+' ctrl='+!!navigator.serviceWorker.controller):'sem registro'})()`), await E(`caches.keys()`)); await sleep(1500);console.log('  indo offline');
  await E(`document.getElementById('bsair').click()`);await sleep(200);
  await ev('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  console.log('  offline ligado');
  await recarregar();console.log('  recarregado offline');
  ok(await tela()==='login','offline: abre no login');
  await entrar('marcell',SENHA);
  ok(await tela()==='locais','offline: login funciona (WebCrypto) e vai para Locais');
  await E(`document.querySelector('#locais-lista button[data-local=congonhal]').click()`);await sleep(300);
  ok(await tela()==='app','offline: escolhe local e abre o app');
  await ev('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});

  console.log('# 6. celular 390px');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await abrir(); await E(`sessionStorage.clear();localStorage.removeItem('documentos-sessao-persistente')`); await recarregar();
  ok(await tela()==='login','celular: login');
  const semRol=async t=>{const m=await E(`({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})`);ok(m.sw<=m.cw+1,t+' sem rolagem horizontal '+JSON.stringify(m));};
  await semRol('login');
  await shot('t147-login-mobile.png');
  await entrar('marcell','errada');
  ok(/incorretos/.test(await E(`document.getElementById('login-erro').textContent`)),'celular: senha errada mostra mensagem');
  await shot('t147-login-senha-errada-mobile.png');
  // toque real no botão Entrar
  await E(`(function(){document.getElementById('login-usuario').value='marcell';document.getElementById('login-senha').value=${JSON.stringify(SENHA)};})()`);
  const rb=JSON.parse(await E(`JSON.stringify((function(){var r=document.getElementById('login-entrar').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})())`));
  await ev('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rb.x,y:rb.y}]});await ev('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(2500);
  ok(await tela()==='locais','celular: toque em Entrar com senha certa leva aos locais');
  await semRol('locais');
  await shot('t147-locais-mobile.png');
  const rl=JSON.parse(await E(`JSON.stringify((function(){var r=document.querySelector('#locais-lista button[data-local=mais-saude]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})())`));
  await ev('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rl.x,y:rl.y}]});await ev('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(400);
  ok(await tela()==='app' && (await E(`document.getElementById('local-nome').textContent`))==='Mais Saúde','celular: toque escolhe Mais Saúde');
  ok(await visivel('#bmenu') && await visivel('#local-pill-mob'),'celular: menu lateral e seletor rápido de local visíveis');
  await semRol('documento');
  await shot('t147-documento-mais-saude-mobile.png',true);
  await E(`document.getElementById('bsair').click()`);await sleep(300);
  ok(await tela()==='login','celular: Sair');

  console.log('# 7. prévias desktop restantes');
  await ev('Emulation.clearDeviceMetricsOverride');
  await abrir(); await E(`sessionStorage.clear();localStorage.removeItem('documentos-sessao-persistente')`); await recarregar();
  await entrar('marcell',SENHA);
  await E(`document.querySelector('#locais-lista button[data-local=mais-saude]').click()`);await sleep(300);
  await shot('t147-documento-mais-saude-desktop.png');
  const ks=await E(`Object.keys(localStorage).concat(Object.keys(sessionStorage)).join()`);
  ok(ks.split(',').every(k=>/^documentos-(logado|local-sessao|ultimo-local|sessao-persistente)$/.test(k)),'storage só com login/local: '+ks);
  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' / '));
  console.log(`\nt147: ${oks} ok, ${falhas} falha(s)`);
  process.exitCode=falhas?1:0;
 }catch(e){console.error('ERRO',e);process.exitCode=1;}
 finally{chrome.kill('SIGKILL');srv.close();}
})();
