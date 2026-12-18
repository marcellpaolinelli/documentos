#!/usr/bin/env node
/* t186: Redesign Opção A no Documentos — menu lateral fixo, cores discretas por local
   (Congonhal Azul, Mais Saúde Amarelo/Bege, Imesp Verde, Íntegra Cinza, Pronto Atendimento Terracota),
   troca de local em 1 clique, chip de pasta só com ícone (sem escrever "Pasta"),
   hierarquia real de botões, toast flutuante, mobile 390px com menu recolhível,
   @media print, Escore Prevent, cache documentos-v23, LGPD e 5 prévias reais (apenas P. EXEMPLO). */
'use strict';
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const L147=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T186_CDP||9686), SP=+(process.env.T186_HTTP||9086);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const SENHA=L147.senhaTeste();

const PALETA_ESPERADA={
  'imesp':              {accent:'#1B6B53',bar:'#1B6B53',soft:'#EAF5F0',border:'#BFE0D3',text:'#134E3C',sc:true},
  'mais-saude':         {accent:'#8C6B1F',bar:'#C9A449',soft:'#FBF6E8',border:'#E8D8AE',text:'#6E5214',sc:true},
  'congonhal':          {accent:'#1D5B9B',bar:'#1D5B9B',soft:'#EAF2FB',border:'#BDD6F2',text:'#14406E',sc:false},
  'integra':            {accent:'#4A5568',bar:'#64748B',soft:'#F1F3F5',border:'#CBD2D9',text:'#334155',sc:false},
  'pronto-atendimento': {accent:'#9B3B3B',bar:'#B84A4A',soft:'#FBEFEF',border:'#EBC8C8',text:'#7A2B2B',sc:false},
};
const hexToRgb=h=>{const n=parseInt(h.slice(1),16);return 'rgb('+((n>>16)&255)+', '+((n>>8)&255)+', '+(n&255)+')';};

(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t186-'+Date.now(),'--window-size=1280,820','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
  const shot=async(nome)=>{const s=await ev('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const vis=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');return !!e && e.getClientRects().length>0 && getComputedStyle(e).visibility!=="hidden" && getComputedStyle(e).display!=="none";})()');
  const trocarRapido=async(loc)=>{
    await E('document.getElementById("local-pill").click()'); await sleep(150);
    await E('document.querySelector('+JSON.stringify('#local-menu button[data-local-opt="'+loc+'"]')+').click()'); await sleep(300);
  };

  await ev('Runtime.enable'); await ev('Page.enable');

  console.log('# 0. Arquivos, cache e integridade');
  const sw=fs.readFileSync(path.join(SITE_DIR,'sw.js'),'utf8');
  ok(/CACHE\s*=\s*['"]documentos-v23['"]/.test(sw) && /CACHE_VENDOR\s*=\s*['"]documentos-vendor-v1['"]/.test(sw),'sw.js: documentos-v23 + documentos-vendor-v1');
  const shaTr=crypto.createHash('sha256').update(fs.readFileSync(path.join(SITE_DIR,'src/transcritor-logica.js'))).digest('hex');
  ok(shaTr==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','transcritor-logica.js SHA intacto');
  const html=fs.readFileSync(path.join(SITE_DIR,'index.html'),'utf8');
  ok(!html.includes('senha-provisoria') && /"provisoria":\s*false/.test(html),'index.html compilado com $DOCUMENTOS_LOGIN_SENHA (provisoria:false)');

  console.log('# 1. Login e entrada no layout Opção A (Desktop 1280x820)');
  await ev('Emulation.setDeviceMetricsOverride',{width:1280,height:820,deviceScaleFactor:1,mobile:false});
  await ev('Page.navigate',{url:URL0+'?t='+Date.now()}); await sleep(1200);
  await E('sessionStorage.clear();localStorage.clear()');
  await ev('Page.reload',{ignoreCache:false}); await sleep(1200);
  await E('(function(){document.getElementById("login-usuario").value="marcell";document.getElementById("login-senha").value='+JSON.stringify(SENHA)+';document.getElementById("login-manter").checked=true;})()');
  await E('document.getElementById("form-login").requestSubmit()'); await sleep(2600);
  ok(await E('DocumentosAcesso.tela()')==='locais','login entra na tela Locais de Atendimento');
  await E('document.querySelector("#locais-lista button[data-local=imesp]").click()'); await sleep(400);
  ok(await E('DocumentosAcesso.tela()')==='app','escolheu Imesp e entrou no app');

  // Estrutura Opção A desktop
  const lay=JSON.parse(await E('JSON.stringify((function(){var sb=document.querySelector(".sidebar").getBoundingClientRect(), bar=document.querySelector("header.bar").getBoundingClientRect(), st=document.querySelector(".stage").getBoundingClientRect(), sair=document.getElementById("bsair").getBoundingClientRect(); return {sbW:Math.round(sb.width),sbL:Math.round(sb.left),barL:Math.round(bar.left),barH:Math.round(bar.height),stL:Math.round(st.left),sairT:Math.round(sair.top),sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth};})())'));
  ok(lay.sbL===0 && lay.sbW>=200 && lay.sbW<=260,'sidebar fixa à esquerda ('+lay.sbW+'px)');
  ok(lay.barL>=lay.sbW-1 && lay.barH<=72,'barra superior limpa ao lado da sidebar (altura '+lay.barH+'px)');
  ok(lay.sairT>500,'botão Sair no rodapé da barra lateral (top '+lay.sairT+'px)');
  ok(!(await vis('#mobile-bar')),'barra mobile oculta no desktop');
  ok(await E('document.getElementById("bprint").getAttribute("title")')===null,'sem dica de atalho Ctrl+P no botão Imprimir');

  // Menu de 1 clique na lateral: ordem oficial dos 5 locais
  await E('document.getElementById("local-pill").click()'); await sleep(150);
  ok(!(await E('document.getElementById("local-menu").hidden')),'menu rápido de locais abre em 1 clique');
  const ordemMenu=await E('[...document.querySelectorAll("#local-menu .local-opt")].map(b=>b.dataset.localOpt).join("|")');
  ok(ordemMenu==='congonhal|integra|imesp|mais-saude|pronto-atendimento','ordem oficial dos 5 locais no menu rápido: '+ordemMenu);
  await E('document.getElementById("local-pill").click()'); await sleep(100);

  console.log('# 2. Paleta de cores e hierarquia de botões nos 5 locais');
  for(const [loc,esp] of Object.entries(PALETA_ESPERADA)){
    await trocarRapido(loc);
    const info=JSON.parse(await E('JSON.stringify((function(){var cs=getComputedStyle(document.documentElement); var bp=document.getElementById("bprint"), bd=document.getElementById("bdocx"), bc=document.getElementById("bcopyhtml"); return {dl:document.documentElement.dataset.local,accent:cs.getPropertyValue("--accent").trim().toUpperCase(),bar:cs.getPropertyValue("--bar").trim().toUpperCase(),soft:cs.getPropertyValue("--soft").trim().toUpperCase(),border:cs.getPropertyValue("--border").trim().toUpperCase(),text:cs.getPropertyValue("--text").trim().toUpperCase(),bpPri:bp.classList.contains("pri"),bpBg:getComputedStyle(bp).backgroundColor,bdHi:bd.classList.contains("sec-hi"),bcPri:bc.classList.contains("pri"),bcBg:getComputedStyle(bc).backgroundColor,bcVis:bc.getClientRects().length>0};})())'));
    ok(info.dl===loc && info.accent===esp.accent && info.bar===esp.bar && info.soft===esp.soft && info.border===esp.border && info.text===esp.text, loc+': paleta exata ('+info.accent+' / '+info.bar+')');
    if(esp.sc){
      ok(info.bcVis && info.bcPri && info.bcBg===hexToRgb(esp.accent) && !info.bpPri && !info.bdHi, loc+': Copiar Softclyn é o botão primário na cor do local');
    } else {
      ok(!info.bcVis && info.bpPri && info.bpBg===hexToRgb(esp.accent) && info.bdHi, loc+': Imprimir é primário na cor do local e Baixar Word é secundário destacado');
    }
  }

  console.log('# 3. Chip da pasta sem escrever "Pasta" + pastas por local e tela');
  await trocarRapido('imesp');
  const chipInfo=JSON.parse(await E('JSON.stringify((function(){var w=document.getElementById("pasta-wrap"), b=document.getElementById("bpasta"); return {txt:w.innerText.trim(),btxt:b.innerText.trim(),svg:!!b.querySelector("svg"),nome:document.getElementById("pasta-nome").textContent,tela:b.dataset.telaPasta};})())'));
  ok(chipInfo.svg && chipInfo.nome==='Download' && chipInfo.txt==='Download' && !/pasta/i.test(chipInfo.txt),'chip sem pasta: ícone SVG + "Download", sem a palavra "Pasta": '+JSON.stringify(chipInfo));
  // Mock showDirectoryPicker para testar pasta escolhida por local/tela
  await E('(function(){window.__dir=function(n){return {kind:"directory",name:n,queryPermission:async()=>"granted",requestPermission:async()=>"granted"};};window.showDirectoryPicker=async()=>window.__dir(window.__prox);})()');
  await E('window.__prox="Exames Imesp";document.getElementById("bpasta").click()'); await sleep(250);
  const chipImesp=await E('document.getElementById("pasta-wrap").innerText.trim()');
  ok(chipImesp==='Exames Imesp' && !/pasta/i.test(chipImesp),'chip com pasta escolhida mostra só o nome ("Exames Imesp"), sem "Pasta"');
  await trocarRapido('congonhal');
  ok((await E('document.getElementById("pasta-nome").textContent'))==='Download','Congonhal não herda pasta da Imesp (volta para Download)');
  await trocarRapido('imesp');
  ok((await E('document.getElementById("pasta-nome").textContent'))==='Exames Imesp','voltando para Imesp, mantém pasta "Exames Imesp"');

  console.log('# 4. Toast flutuante + Prévias desktop (Imesp, Mais Saúde, Congonhal, Íntegra)');
  await E('document.getElementById("msg").textContent=""');
  ok(!(await vis('#msg')),'toast oculto quando vazio');
  // Mock clipboard para garantir cópia sem erro no headless e disparar o toast real
  await E('(function(){window.ClipboardItem=function(o){this.o=o;};Object.defineProperty(navigator,"clipboard",{configurable:true,value:{write:async()=>true,writeText:async()=>true}});})()');
  await E('ReceituarioUI.setAba("exames");ReceituarioUI.setTipo("eco");'); await sleep(200);
  await E('document.getElementById("bcopyhtml").click()'); await sleep(250);
  const toastInfo=JSON.parse(await E('JSON.stringify((function(){var m=document.getElementById("msg"), cs=getComputedStyle(m), r=m.getBoundingClientRect(); return {txt:m.textContent,pos:cs.position,disp:cs.display,right:Math.round(window.innerWidth-r.right),bottom:Math.round(window.innerHeight-r.bottom)};})())'));
  ok(toastInfo.txt==='Copiado (HTML simples). Cole no Softclyn.' && toastInfo.pos==='fixed' && toastInfo.right<=40 && toastInfo.bottom<=40,'toast flutuante visível no canto inferior direito: '+JSON.stringify(toastInfo));
  await shot('t186-imesp-desktop.png');

  // Prévia 2: Mais Saúde (Amarelo/Bege)
  await E('document.getElementById("msg").textContent=""');
  await trocarRapido('mais-saude');
  await E('ReceituarioUI.setAba("exames");ReceituarioUI.setTipo("eco");'); await sleep(250);
  await shot('t186-maissaude-desktop.png');

  // Prévia 3: Prefeitura de Congonhal (Azul, timbre real, NOME: P. EXEMPLO)
  await trocarRapido('congonhal');
  await E('ReceituarioUI.setAba("exames");ReceituarioUI.setTipo("eco");'); await sleep(200);
  await E('(function(){var p=Receituario.estrutura("eco").slice();p[0]="NOME: P. EXEMPLO";ReceituarioUI.preencher(p);})()'); await sleep(250);
  await shot('t186-congonhal-desktop.png');

  // Prévia 4: Íntegra (Cinza)
  await trocarRapido('integra');
  await E('ReceituarioUI.setAba("exames");ReceituarioUI.setTipo("eco");'); await sleep(200);
  await E('(function(){var p=Receituario.estrutura("eco").slice();p[0]="NOME: P. EXEMPLO";ReceituarioUI.preencher(p);})()'); await sleep(250);
  await shot('t186-integra-desktop.png');

  console.log('# 5. Escore Prevent, Conversão e @media print');
  await trocarRapido('imesp');
  await E('document.getElementById("aba-conversao").click()'); await sleep(200);
  ok(!(await vis('#bcopy')) && (await vis('#bcopyhtml')) && (await vis('#banexar')),'Conversão: sem Copiar, com Copiar Softclyn e Anexar exame');
  await E('document.getElementById("aba-prevent").click()'); await sleep(200);
  ok((await vis('#painel-prevent')) && !(await vis('.stage')) && !(await vis('#bcopyhtml')) && (await vis('#blimpar')),'Escore Prevent renderiza na área principal com Limpar visível');
  await E('document.getElementById("aba-exames").click()'); await sleep(200);
  // @media print
  await ev('Emulation.setEmulatedMedia',{media:'print'}); await sleep(150);
  const prt=JSON.parse(await E('JSON.stringify({sb:getComputedStyle(document.querySelector(".sidebar")).display,bar:getComputedStyle(document.querySelector("header.bar")).display,chk:getComputedStyle(document.getElementById("checklist")).display,pg:getComputedStyle(document.getElementById("page")).display})'));
  await ev('Emulation.setEmulatedMedia',{media:''}); await sleep(150);
  ok(prt.sb==='none' && prt.bar==='none' && prt.chk==='none' && prt.pg!=='none','@media print esconde sidebar, topbar e checklist e mantém folha A4 limpa');

  console.log('# 6. Celular 390px (menu recolhível, sem rolagem horizontal, prévia)');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await ev('Emulation.setTouchEmulationEnabled',{enabled:true});
  await E('window.dispatchEvent(new Event("resize"))'); await sleep(400);
  await E('ReceituarioUI.setAba("exames");ReceituarioUI.setTipo("eco");'); await sleep(300);
  const mob=JSON.parse(await E('JSON.stringify({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,mb:document.getElementById("mobile-bar").getClientRects().length>0,bm:document.getElementById("bmenu").getClientRects().length>0,lp:document.getElementById("local-pill-mob").getClientRects().length>0})'));
  ok(mob.sw<=mob.cw && mob.mb && mob.bm && mob.lp,'celular 390px: sem rolagem horizontal (sw='+mob.sw+'/cw='+mob.cw+'), barra mobile + menu + local visíveis');
  await shot('t186-celular-390.png');
  // Abrir e fechar menu lateral no celular
  await E('document.getElementById("bmenu").click()'); await sleep(250);
  ok(await E('document.body.classList.contains("menu-aberto")'),'celular: botão ☰ abre menu lateral');
  await E('document.getElementById("aba-atendimentos").click()'); await sleep(250);
  ok(!(await E('document.body.classList.contains("menu-aberto")')) && (await E('document.getElementById("mobile-aba-nome").textContent'))==='Atendimentos','celular: clicar numa aba fecha o menu e atualiza título');

  console.log('# 7. LGPD e erros de JS');
  const st=JSON.parse(await E('JSON.stringify({l:Object.keys(localStorage).sort(),s:Object.keys(sessionStorage).sort(),c:document.cookie,lv:JSON.stringify(localStorage),sv:JSON.stringify(sessionStorage)})'));
  ok(st.c==='' && !/EXEMPLO/i.test(st.lv+st.sv),'LGPD: sem cookies e sem dados de paciente no storage');
  const permL=['documentos-sessao-persistente','documentos-ultimo-local'], permS=['documentos-local-sessao','documentos-logado'];
  ok(st.l.every(k=>permL.includes(k)) && st.s.every(k=>permS.includes(k)),'storage só com chaves permitidas: L='+st.l.join(',')+' S='+st.s.join(','));
  ok(erros.length===0,'sem erros de JavaScript'+(erros.length?': '+erros.join(' | '):''));

  console.log('\nt186: '+oks+' ok, '+falhas+' falha(s)');
  process.exitCode=falhas?1:0;
 }finally{
  try{chrome.kill();}catch(e){}
  srv.close();
 }
})();
