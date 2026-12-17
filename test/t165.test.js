#!/usr/bin/env node
/* t165: aba "Escore Prevent" dentro do Documentos (módulo em src/prevent/). Login, troca de abas, botões de
   documento escondidos, "Limpar" da barra, fluxo com as decisões "conforme a diretriz" (etapa 2 com a Tabela 4.2,
   etapa 3 ≥ 50% + HF com CAC > 100, DM1 com ST1RE), calculadora, nenhum dado em localStorage/sessionStorage/cookies,
   impressão, celular 390 px e prévias PNG. Só dados fictícios (P. EXEMPLO). A senha vem de DOCUMENTOS_LOGIN_SENHA. */
'use strict';
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),path=require('path');
const LOGIN=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T165_CDP||9665), SP=+(process.env.T165_HTTP||9065);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t165-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const Ebruto=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const E=async x=>{ if(!/DocumentosAcesso/.test(x)) await LOGIN.entrar(Ebruto); return Ebruto(x); };
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
  const shot=async(nome,cheia)=>{const p={format:'png'};if(cheia){const m=await ev('Page.getLayoutMetrics');p.captureBeyondViewport=true;p.clip={x:0,y:0,width:m.cssContentSize.width,height:Math.min(m.cssContentSize.height,6000),scale:1};}const s=await ev('Page.captureScreenshot',p);fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const vis=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');if(!e)return false;var s=getComputedStyle(e);return s.display!=="none"&&s.visibility!=="hidden"&&e.getClientRects().length>0;})()');
  const txt=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');return e?e.innerText.replace(/\\s+/g," ").trim():null})()');
  const click=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');if(!e)return "sem";e.click();return "ok"})()');
  const opt=(c,v)=>click('#ep-algo-corpo [data-campo="'+c+'"][data-v="'+v+'"]');
  const prox=()=>click('#ep-proximo');
  const etapa=()=>txt('#ep-etapa-selo');
  const final=()=>E('(function(){var e=document.getElementById("ep-final");return e?e.dataset.final:null})()');
  const set=(idc,v)=>E('(function(){var e=document.getElementById('+JSON.stringify(idc)+');e.value='+JSON.stringify(String(v))+';e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}));})()');
  const armazenamento=()=>E('JSON.stringify({ls:Object.keys(localStorage).sort().map(k=>k+"="+localStorage.getItem(k)),ss:Object.keys(sessionStorage).sort().map(k=>k+"="+sessionStorage.getItem(k)),ck:document.cookie})');
  const H50={sexo:'M',idade:50,ct:200,hdl:45,estatina:0,pas:130,tratHAS:0,dm:0,imc:27,tfg:90,fumante:0};
  await ev('Runtime.enable');await ev('Page.enable');
  await ev('Page.navigate',{url:URL0});await sleep(1500);

  console.log('# 1. aba no Documentos');
  await E('1');
  ok((await E('[...document.querySelectorAll("#abas button")].map(b=>b.textContent).join("|")'))==='Conversão|Exames|Atendimentos|Receituários|Prescrições padrão|Encaminhamentos|Escore Prevent','aba Escore Prevent depois de Encaminhamentos');
  ok(!(await vis('#painel-prevent')),'painel escondido fora da aba');
  // documento fictício aberto antes de entrar na aba
  await E('ReceituarioUI.setAba("atendimentos")'); await sleep(250);
  await E('(function(){var ps=[...document.querySelectorAll("#editor p")];var p=ps.find(p=>/^NOME:/.test(p.textContent));if(p){p.textContent="NOME: P. EXEMPLO";p.dispatchEvent(new Event("input",{bubbles:true}));}})()');
  const textoDoc=await E('document.getElementById("editor").innerText');
  const antes=await armazenamento();
  await click('#aba-prevent'); await sleep(200);
  ok(await E('document.body.classList.contains("modo-prevent")'),'modo Escore Prevent ativo');
  ok(await vis('#escore-prevent'),'módulo visível');
  ok(await E('document.getElementById("aba-prevent").getAttribute("aria-selected")')==='true' && await E('document.getElementById("aba-atendimentos").getAttribute("aria-selected")')==='false','aria-selected na aba certa');
  for(const s of ['.stage','#tipo-wrap','#bcopy','#bdocx','#pasta-wrap','#bprint','#bposo']) ok(!(await vis(s)),'escondido na aba: '+s);
  for(const s of ['#blimpar','#local-ativo','#bsair']) ok(await vis(s),'continua visível: '+s);
  ok((await etapa())==='ETAPA 1 DE 9','assistente na etapa 1');

  console.log('# 2. etapa 2 com o texto da Tabela 4.2 (D4)');
  await opt('evento',true); await prox(); await opt('nEventos',1);
  const conds=await E('[...document.querySelectorAll("#ep-algo-corpo .ep-cond-lista li")].map(l=>l.textContent)');
  ok(conds.length===9,'9 condições de alto risco: '+conds.length);
  ok(conds[2]==='Histórico de cirurgia de revascularização do miocárdio anterior ou intervenção coronária percutânea fora do(s) evento(s) cardiovascular(es) aterosclerótico(s) maior(es)','revascularização fora do evento maior');
  ok(conds[5]==='Doença renal crônica (TFGe 15–59 mL/min/1,73 m²)','DRC com TFGe 15–59');
  ok(conds[7]==='LDL-c persistentemente elevado (≥ 100 mg/dL) apesar de terapia com estatina em dose máxima tolerada e ezetimiba','LDL-c ≥ 100 apesar de estatina máxima + ezetimiba');
  await shot('t165-escore-prevent-etapa2-desktop.png');
  await opt('cond2',true); await prox();
  ok((await final())==='extremo','1 evento + ≥ 2 condições → extremo');
  ok((await txt('.ep-metas .ep-meta-card:nth-child(2) p'))==='Estatina de alta intensidade + ezetimiba + anti-PCSK9','extremo sem bempedoico na terapia inicial (D10)');
  ok((await txt('.ep-meta-obs')||'').includes('ácido bempedoico'),'bempedoico só na observação (D10)');
  await shot('t165-escore-prevent-extremo-desktop.png');

  console.log('# 3. etapa 3 (D2/D6) e DM1 (D3)');
  await click('#ep-nova-avaliacao'); await opt('evento',false); await prox();
  ok((await txt('#ep-algo-corpo .ep-perg'))==='Tem obstrução arterial ≥ 50% em território arterial, escore de cálcio coronário (CAC) > 300 UA ou hipercolesterolemia familiar (HF) com CAC > 100 UA?','pergunta da etapa 3');
  await opt('obstr',false); await prox();
  ok((await txt('#ep-algo-corpo .ep-opcoes'))==='Sim, DM2 Sim, DM1 Não','etapa 4: DM2 / DM1 / Não');
  await opt('dm','dm1'); await prox();
  ok((await txt('#ep-algo-corpo .ep-dm1')||'').includes('é uma aproximação'),'DM1: aviso de aproximação');
  await opt('dm1Nenhum',true); await prox();
  ok((await final())==='intermediario' && await vis('#ep-nota-st1re'),'DM1 sem EAR/EMAR → intermediário + nota ST1RE');
  ok(!(await txt('.ep-metas')).includes('Terapia Recomendada'),'intermediário só com metas (D9)');
  await shot('t165-escore-prevent-dm1-desktop.png');

  console.log('# 4. calculadora e etapa 7');
  await click('#ep-nova-avaliacao'); await opt('evento',false); await prox(); await opt('obstr',false); await prox(); await opt('dm',false); await prox(); await opt('altoRisco',false); await prox();
  for(const [k,v] of Object.entries(H50)) await set('ep-'+k,v);
  await click('#ep-calcular'); await sleep(150);
  ok((await E('[...document.querySelectorAll("#ep-resultados .ep-cartao")].map(c=>[...c.querySelectorAll(".ep-v10,.ep-v30")].map(x=>x.textContent).join("/")).join(" ")'))==='3.5%/21.4% 2.4%/14.1% 1.2%/9.7%','cartões H50 iguais ao TribeMD');
  ok((await E('document.getElementById("ep-escore7")?document.getElementById("ep-escore7").value:""'))==='2.4','etapa 7 recebe ASCVD 10 anos');
  await prox(); await opt('ldl160',false); await opt('agravante',false); await prox();
  ok((await final())==='baixo','H50 sem agravante → baixo');
  ok(!/moderada/i.test(await txt('.ep-metas .ep-meta-card:nth-child(2) p')),'baixo sem "moderada" (D8)');
  ok((await txt('#ep-copia-texto'))==='-ESCORE PREVENT: DCV 10A:3,5% / ASCVD 10A:2,4% / IC 10A:1,2% / DCV 30A:21,4% / ASCVD 30A:14,1% / IC 30A:9,7% / RISCO BAIXO (SBC 2025) / META LDL < 115 MG/DL','texto do Copiar');
  await shot('t165-escore-prevent-desktop.png',true);

  console.log('# 5. LGPD: nada novo em localStorage/sessionStorage/cookies');
  const depois=await armazenamento();
  ok(depois===antes,'armazenamento igual antes e depois de usar a aba');
  ok(JSON.parse(depois).ck==='','sem cookies');
  ok(!/prevent|ep-|ascvd|EXEMPLO/i.test(depois),'nenhum dado do Prevent nem do paciente no armazenamento: '+depois);

  console.log('# 6. Limpar da barra e volta às outras abas');
  await click('#blimpar'); await sleep(150);
  ok(await E('window.EscorePreventUI.estado().resultado===null && window.EscorePreventUI.estado().algo.etapa===1'),'Limpar zera o Escore Prevent');
  ok((await E('document.getElementById("ep-ident")?1:0'))===0,'sem campo de identificação do paciente no módulo');
  await click('#aba-atendimentos'); await sleep(250);
  ok(!(await E('document.body.classList.contains("modo-prevent")')),'sai do modo ao clicar na mesma aba de antes');
  ok(await vis('.stage') && await vis('#bdocx') && await vis('#bprint'),'folha e botões de documento de volta');
  ok((await E('document.getElementById("editor").innerText'))===textoDoc,'documento intacto (Limpar do Prevent não mexeu nele)');
  ok(await E('document.getElementById("aba-atendimentos").getAttribute("aria-selected")')==='true' && await E('document.getElementById("aba-prevent").getAttribute("aria-selected")')==='false','aria-selected volta para Atendimentos');
  await click('#aba-prevent'); await click('#aba-exames'); await sleep(250);
  ok(!(await E('document.body.classList.contains("modo-prevent")')) && (await E('document.getElementById("aba-exames").getAttribute("aria-selected")'))==='true','troca para outra aba (Exames)');

  console.log('# 7. impressão na aba');
  await click('#aba-prevent');
  await ev('Emulation.setEmulatedMedia',{media:'print'});
  ok(!(await vis('header.bar')) && await vis('#escore-prevent'),'impressão: barra escondida, módulo visível');
  await ev('Emulation.setEmulatedMedia',{media:''});

  console.log('# 8. celular 390 px');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await ev('Page.reload',{ignoreCache:true}); await sleep(1600); await E('1');
  await click('#aba-prevent'); await sleep(200);
  ok(await E('document.documentElement.scrollWidth<=390'),'sem rolagem horizontal: '+await E('document.documentElement.scrollWidth'));
  await opt('evento',true); await prox(); await opt('nEventos',1);
  await E('document.querySelector("#ep-algo-corpo .ep-sub-bloco").scrollIntoView({block:"start"})'); await sleep(100);
  await shot('t165-escore-prevent-etapa2-celular-390.png');
  await E('window.scrollTo(0,0)'); await sleep(100);
  await shot('t165-escore-prevent-celular-390.png');
  await click('#ep-reiniciar'); await opt('evento',false); await prox(); await opt('obstr',false); await prox(); await opt('dm',false); await prox(); await opt('altoRisco',false); await prox();
  for(const [k,v] of Object.entries(H50)) await set('ep-'+k,v);
  await click('#ep-calcular'); await sleep(150);
  ok(await E('document.documentElement.scrollWidth<=390'),'sem rolagem horizontal com resultados');
  await E('document.getElementById("ep-resultados").scrollIntoView({block:"start"})'); await sleep(100);
  await shot('t165-escore-prevent-resultados-celular-390.png');
  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' | '));
 }catch(e){ falhas++; console.log('  FALHA  exceção: '+(e&&e.stack||e)); }
 finally{ try{chrome.kill('SIGKILL');}catch(e){} srv.close(); }
 console.log('\nt165: '+oks+' ok, '+falhas+' falha(s)');
 process.exit(falhas?1:0);
})();
