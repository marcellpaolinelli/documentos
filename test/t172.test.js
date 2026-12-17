#!/usr/bin/env node
/* t172: login "Manter conectado por 6 h" (localStorage documentos-sessao-persistente = {logado, expira, local}),
   Sair, caixa desmarcada, validade com relógio simulado (5h59 / 6h01), nenhuma senha no armazenamento,
   formulário para o navegador salvar a senha (autocomplete, usuário marcell, PasswordCredential).
   Só dados fictícios. A senha vem de DOCUMENTOS_LOGIN_SENHA e nunca é impressa. */
'use strict';
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),path=require('path');
const L147=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T172_CDP||9672), SP=+(process.env.T172_HTTP||9072);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const SENHA=L147.senhaTeste();
const H=3600*1000;
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t172-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
  const abrir=async()=>{await ev('Page.navigate',{url:URL0+'?t='+Date.now()});await sleep(1300);};
  const recarregar=async()=>{await ev('Page.reload',{ignoreCache:false});await sleep(1500);};
  const tela=()=>E('DocumentosAcesso.tela()');
  const shot=async(nome)=>{const s=await ev('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const visivel=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');return !!e && e.getClientRects().length>0 && getComputedStyle(e).visibility!=="hidden";})()');
  const entrar=async(manter)=>{ await E('(function(){document.getElementById("login-usuario").value="marcell";document.getElementById("login-senha").value='+JSON.stringify(SENHA)+';document.getElementById("login-manter").checked='+(manter?'true':'false')+';})()'); await E('document.getElementById("form-login").requestSubmit()'); await sleep(2600); };
  const escolher=async(l)=>{await E('document.querySelector(\'#locais-lista button[data-local="'+l+'"]\').click()');await sleep(300);};
  const persist=async()=>{const s=await E('localStorage.getItem("documentos-sessao-persistente")');return s?JSON.parse(s):null;};
  const tudo=()=>E('JSON.stringify({l:{...localStorage},s:{...sessionStorage},c:document.cookie})');
  const limparTudo=async()=>{await E('sessionStorage.clear();localStorage.clear()');};
  // "fechar a aba e reabrir o site": o sessionStorage é da aba; limpá-lo e recarregar equivale a abrir de novo
  const reabrir=async()=>{await E('sessionStorage.clear()'); await recarregar();};
  // relógio simulado: desloca Date.now()
  let clockId=null;
  const relogio=async(deltaMs)=>{ if(clockId){await ev('Page.removeScriptToEvaluateOnNewDocument',{identifier:clockId});clockId=null;} if(deltaMs){const r=await ev('Page.addScriptToEvaluateOnNewDocument',{source:'(function(){var D=Date,off='+deltaMs+';function F(...a){return a.length?new D(...a):new D(D.now()+off);}F.now=function(){return D.now()+off;};F.parse=D.parse;F.UTC=D.UTC;F.prototype=D.prototype;window.Date=F;})();'});clockId=r.identifier;} };

  await ev('Runtime.enable');await ev('Page.enable');
  await abrir(); await limparTudo(); await recarregar();

  console.log('# 1. tela de login');
  ok(await tela()==='login','abre no login');
  ok(await E('document.getElementById("login-manter").checked')===true,'"Manter conectado por 6 h" marcado por padrão');
  ok((await E('document.querySelector(\'label[for="login-manter"]\').textContent')).trim()==='Manter conectado por 6 h','rótulo da caixa');
  ok(await visivel('#login-manter'),'caixa visível');
  const f=JSON.parse(await E('JSON.stringify((function(){var f=document.getElementById("form-login"),u=document.getElementById("login-usuario"),p=document.getElementById("login-senha");return {tag:f.tagName,un:u.name,ua:u.autocomplete,uv:u.value,pn:p.name,pa:p.autocomplete,pt:p.type,sub:f.querySelector("button[type=submit]")!==null};})())'));
  ok(f.tag==='FORM' && f.un==='username' && f.ua==='username' && f.uv==='marcell' && f.pn==='password' && f.pa==='current-password' && f.pt==='password' && f.sub,'formulário real: username/marcell, current-password, botão submit: '+JSON.stringify(f));
  ok(await E('typeof PasswordCredential')==='function' && !!navigator, 'Chrome tem PasswordCredential: '+(await E('typeof PasswordCredential')));
  await shot('t172-login-desktop.png');
  // espia navigator.credentials.store
  await E('(function(){window.__store=[];if(navigator.credentials){var o=navigator.credentials.store.bind(navigator.credentials);navigator.credentials.store=function(c){window.__store.push({tipo:c&&c.type,id:c&&c.id,temSenha:!!(c&&c.password)});return o(c).catch(function(){});};}})()');

  console.log('# 2. login com a caixa marcada');
  const t0=Date.now();
  await entrar(true);
  ok(await tela()==='locais','vai para Locais');
  let p=await persist();
  ok(p && p.logado===true && Math.abs(p.expira-(t0+6*H))<15000 && p.local===null,'chave persistente {logado:true, expira: login+6h, local:null}: '+JSON.stringify(p&&{logado:p.logado,horas:+((p.expira-t0)/H).toFixed(3),local:p.local}));
  ok(Object.keys(p).sort().join()==='expira,local,logado','só os campos logado, expira e local');
  const st=await E('navigator.credentials.store.toString().length>0 && JSON.stringify(window.__store)');
  ok(JSON.parse(st).length===1 && JSON.parse(st)[0].tipo==='password' && JSON.parse(st)[0].id==='marcell','navigator.credentials.store chamado com PasswordCredential do formulário: '+st.replace(SENHA,'***'));
  await escolher('imesp');
  p=await persist();
  ok(p.local==='imesp','local escolhido gravado na chave persistente');
  const expiraAntes=p.expira;
  let s=await tudo();
  ok(!s.includes(SENHA) && !/senha|password/i.test(s.replace(/documentos-/g,'')),'armazenamento sem senha');
  ok((await E('document.cookie'))==='','sem cookies');

  console.log('# 3. nova aba (como reabrir o site) e validade');
  await reabrir();
  ok(await tela()==='app' && await E('sessionStorage.getItem("documentos-logado")')==='1','reabrir: pula o login e abre o app');
  ok(await E('document.getElementById("local-nome").textContent')==='Imesp','reabrir: usa o local salvo (Imesp)');
  await relogio(5*H+59*60*1000);
  await reabrir();
  ok(await tela()==='app','relógio em 5h59: continua conectado');
  ok((await persist()).expira===expiraAntes,'janela fixa: usar o site não renova a validade');
  await relogio(6*H+60*1000);
  await reabrir();
  ok(await tela()==='login','relógio em 6h01: pede o login de novo');
  ok((await persist())===null,'chave vencida removida');
  await relogio(0);
  // vence com a página aberta (mesma aba, sessão no sessionStorage)
  await abrir(); await limparTudo(); await recarregar(); await entrar(true); await escolher('congonhal');
  await E('(function(){var p=JSON.parse(localStorage.getItem("documentos-sessao-persistente"));p.expira=Date.now()-1000;localStorage.setItem("documentos-sessao-persistente",JSON.stringify(p));DocumentosAcesso.conferirValidade();})()');
  ok(await tela()==='login','vence com a página aberta: volta ao login');
  ok(await E('sessionStorage.getItem("documentos-logado")')===null && (await persist())===null,'sessão da aba e chave persistente apagadas');
  await recarregar();
  ok(await tela()==='login','recarregar depois de vencer: continua no login');

  console.log('# 4. caixa desmarcada: comportamento de antes (sessionStorage)');
  await limparTudo(); await recarregar();
  await entrar(false);
  ok(await tela()==='locais','login sem a caixa vai para Locais');
  ok((await persist())===null,'sem chave persistente');
  ok(await E('sessionStorage.getItem("documentos-logado")')==='1','sessionStorage com a flag de logado');
  await escolher('integra');
  await recarregar();
  ok(await tela()==='app','recarregar mantém a sessão da aba');
  await reabrir();
  ok(await tela()==='login','reabrir (aba fechada): pede o login');
  // desmarcar depois de uma sessão persistente anterior apaga a chave antiga
  await abrir(); await limparTudo(); await recarregar(); await entrar(true);
  ok((await persist())!==null,'persistente gravada');
  await E('document.getElementById("bsair").click()'); await sleep(300);
  await entrar(false);
  ok((await persist())===null,'login desmarcado apaga a chave persistente anterior');

  console.log('# 5. Sair');
  await abrir(); await limparTudo(); await recarregar(); await entrar(true); await escolher('mais-saude');
  ok(await visivel('#bsair'),'botão Sair visível depois do login');
  await shot('t172-app-sair-desktop.png');
  await E('document.getElementById("bsair").click()'); await sleep(300);
  ok(await tela()==='login','Sair volta ao login');
  ok((await persist())===null && await E('sessionStorage.getItem("documentos-logado")')===null && await E('sessionStorage.getItem("documentos-local-sessao")')===null,'Sair apaga sessionStorage e a chave persistente');
  ok(await E('document.getElementById("login-usuario").value')==='marcell','usuário marcell preenchido de novo');
  await reabrir();
  ok(await tela()==='login','depois de Sair, reabrir pede o login');
  // Sair na tela de locais
  await abrir(); await entrar(true);
  await E('document.getElementById("locais-sair").click()'); await sleep(300);
  ok(await tela()==='login' && (await persist())===null,'Sair da tela de locais também apaga a sessão persistente');
  s=await tudo();
  ok(!s.includes(SENHA),'armazenamento sem senha ao final');

  console.log('# 6. celular 390 px');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await abrir(); await limparTudo(); await recarregar();
  ok(await tela()==='login' && await visivel('#login-manter'),'celular: login com a caixa');
  ok(await E('document.documentElement.scrollWidth<=390'),'celular: sem rolagem horizontal');
  await shot('t172-login-celular-390.png');
  await entrar(true); await escolher('congonhal');
  ok(await visivel('#bsair'),'celular: Sair visível');
  await shot('t172-app-sair-celular-390.png');
  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' | '));
 }catch(e){ falhas++; console.log('  FALHA  exceção: '+(e&&e.stack||e)); }
 finally{ try{chrome.kill('SIGKILL');}catch(e){} srv.close(); }
 console.log('\nt172: '+oks+' ok, '+falhas+' falha(s)');
 process.exit(falhas?1:0);
})();
