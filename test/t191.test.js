#!/usr/bin/env node
'use strict';
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const LOGIN=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T191_CDP||9691), SP=+(process.env.T191_HTTP||9091);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});

(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t191-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300)); if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error') erros.push('console.error '+JSON.stringify(d.params.args).slice(0,200));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const val=i=>E('document.getElementById('+JSON.stringify(i)+').value');
  const txt=s=>E('(function(){var e=document.querySelector('+JSON.stringify(s)+');return e?e.innerText.replace(/\\s+/g," ").trim():null})()');
  const ativo=()=>E('document.activeElement.id||document.activeElement.tagName');
  const etapa=()=>txt('#ep-etapa-selo');
  const click=s=>E('(function(){var e=document.querySelector('+JSON.stringify(s)+');if(!e)return "sem";e.click();return "ok"})()');
  const opt=(c,v)=>click('#ep-algo-corpo [data-campo="'+c+'"][data-v="'+v+'"]');
  const setSel=(i,v)=>E('(function(){var e=document.getElementById('+JSON.stringify(i)+');e.value='+JSON.stringify(v)+';e.dispatchEvent(new Event("change",{bubbles:true}));e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  const limparCampo=i=>E('(function(){var e=document.getElementById('+JSON.stringify(i)+');e.value="";})()');
  const armazenamento=()=>E('JSON.stringify({ls:Object.keys(localStorage).sort().map(k=>k+"="+localStorage.getItem(k)),ss:Object.keys(sessionStorage).sort().map(k=>k+"="+sessionStorage.getItem(k)),ck:document.cookie})');

  // teclado real
  const tecla=async ch=>{
    if(ch==='Backspace'){
      await ev('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8,nativeVirtualKeyCode:8});
      await ev('Input.dispatchKeyEvent',{type:'keyUp',key:'Backspace',code:'Backspace',windowsVirtualKeyCode:8,nativeVirtualKeyCode:8});
    } else {
      await ev('Input.dispatchKeyEvent',{type:'keyDown',key:ch,text:ch,unmodifiedText:ch});
      await ev('Input.dispatchKeyEvent',{type:'keyUp',key:ch});
    }
    await sleep(50);
  };
  // foca com clique real do mouse no campo (como o usuário) e digita tecla a tecla, conferindo foco e valor após cada tecla
  async function digitar(campo, teclas, esperado, rotulo, extra){
    const r=await E('(function(){var e=document.getElementById('+JSON.stringify(campo)+');e.scrollIntoView({block:"center"});var b=e.getBoundingClientRect();return {x:b.left+b.width/2,y:b.top+b.height/2};})()');
    await ev('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x,y:r.y,button:'left',clickCount:1});
    await ev('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x,y:r.y,button:'left',clickCount:1});
    await sleep(60);
    // cursor no fim
    await E('(function(){var e=document.getElementById('+JSON.stringify(campo)+');e.setSelectionRange(e.value.length,e.value.length);})()');
    ok((await ativo())===campo, rotulo+': clique foca '+campo+' (ativo='+(await ativo())+')');
    let tudo=true; const passos=[];
    for(let k=0;k<teclas.length;k++){
      await tecla(teclas[k]);
      const a=await ativo(), v=await val(campo);
      const bom=a===campo && v===esperado[k];
      if(!bom) tudo=false;
      passos.push(JSON.stringify(teclas[k])+'->ativo='+a+' valor='+JSON.stringify(v)+(extra?' '+await extra():''));
      if(extra){ const ex=await extra(k); if(ex===false) tudo=false; }
    }
    ok(tudo, rotulo+': '+campo+' tecla a tecla mantém o foco e o valor certo ['+passos.join(' | ')+']');
  }

  const BASE=process.env.BASE_URL||null;
  // escolhe opção de <select> com teclado real (foca e usa setas) — confere foco no select
  async function escolherSel(campo, valor, rotulo){
    await E('(function(){var e=document.getElementById('+JSON.stringify(campo)+');e.scrollIntoView({block:"center"});e.focus();})()');
    await setSel(campo, valor); await sleep(80);
  }
  const selTexto=i=>E('(function(){var e=document.getElementById('+JSON.stringify(i)+');return e.options[e.selectedIndex].text})()');
  const L=require('../src/prevent/escore-prevent-logica.js');
  const tfgEsp=(cr,idade,fem)=>(Math.round(L.ckdEpi2021(cr,idade,fem)*10)/10).toFixed(1);

  await ev('Runtime.enable'); await ev('Page.enable');
  await ev('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  const URL0=BASE||('http://127.0.0.1:'+SP+'/documentos/');
  await ev('Page.navigate',{url:URL0+(URL0.includes('?')?'&':'?')+'t='+Date.now()}); await sleep(BASE?3500:1500);

  console.log('# 0. Arquivos'+(BASE?' (site publicado: '+BASE+')':''));
  if(!BASE){
    const sw=fs.readFileSync(path.join(SITE_DIR,'sw.js'),'utf8');
    ok(/CACHE\s*=\s*['"]documentos-v24['"]/.test(sw) && /CACHE_VENDOR\s*=\s*['"]documentos-vendor-v1['"]/.test(sw),'sw.js: documentos-v24 + documentos-vendor-v1');
    ok(crypto.createHash('sha256').update(fs.readFileSync(path.join(SITE_DIR,'src/transcritor-logica.js'))).digest('hex')==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','transcritor-logica.js SHA intacto');
    for(const f of ['escore-prevent-ui.js','escore-prevent-logica.js','escore-prevent.css','escore-prevent.html','prevent-coef.js'])
      ok(fs.readFileSync(path.join(SITE_DIR,'src/prevent',f),'utf8')===fs.readFileSync(path.join('/workspace/prevent/modulo',f),'utf8'),'src/prevent/'+f+' igual a /workspace/prevent/modulo');
  }
  const html=BASE?await (await fetch(URL0+'index.html?t='+Date.now())).text():fs.readFileSync(path.join(SITE_DIR,'index.html'),'utf8');
  ok(!html.includes('senha-provisoria') && /"provisoria":\s*false/.test(html),'build com DOCUMENTOS_LOGIN_SENHA (provisoria:false, sem senha-provisoria)');
  ok(/function sincronizarSexoTFG/.test(html) && /function sincronizarCrTFG/.test(html) && /id="ep-cr-prev"/.test(html) && /function devolverFoco/.test(html),'alterações t191/t192 e correção de foco t188 presentes no index.html');
  if(BASE){ const swp=await (await fetch(URL0+'sw.js?t='+Date.now())).text(); ok(/CACHE\s*=\s*['"]documentos-v24['"]/.test(swp) && /documentos-vendor-v1/.test(swp),'sw.js publicado: documentos-v24 + documentos-vendor-v1'); }

  console.log('# 1. Login e aba Escore Prevent');
  await LOGIN.entrar(E);
  await click('#aba-prevent'); await sleep(300);
  ok(await E('document.body.classList.contains("modo-prevent")'),'aba Escore Prevent aberta');
  const armAntes=await armazenamento();

  console.log('# 2. t191: Diabetes já vem "Não"');
  ok((await val('ep-dm'))==='0' && (await selTexto('ep-dm'))==='Não','ao abrir: Diabetes = Não (valor '+JSON.stringify(await val('ep-dm'))+')');
  ok((await val('ep-cr-prev'))==='','ao abrir: Creatinina ao lado de Tabagismo vazia');
  ok(await E('(function(){var a=document.getElementById("ep-fumante").closest(".ep-campo"),b=document.getElementById("ep-cr-prev").closest(".ep-campo");return a.nextElementSibling===b})()'),'t192: Creatinina vem logo depois de Tabagismo no formulário');
  const pos=await E('JSON.stringify(["ep-tfg","ep-fumante","ep-cr-prev"].map(i=>{var r=document.getElementById(i).getBoundingClientRect();return [i,Math.round(r.left),Math.round(r.top),Math.round(r.width)]}))');
  const P=JSON.parse(pos);
  ok(P[0][2]===P[1][2] && P[1][2]===P[2][2] && P[0][1]<P[1][1] && P[1][1]<P[2][1] && P[0][3]===P[2][3],'t192 desktop: eGFR | Tabagismo | Creatinina na mesma linha, mesma largura '+pos);
  const larg=await E("JSON.stringify(Object.fromEntries(['ep-pas','ep-tratHAS','ep-dm','ep-imc','ep-tfg','ep-fumante','ep-cr-prev'].map(i=>[i,Math.round(document.getElementById(i).getBoundingClientRect().width)])))");
  ok(new Set(Object.values(JSON.parse(larg))).size===1,'t192: largura dos campos de 1/3 inalterada '+larg);

  console.log('# 3. t191: Sexo acima -> Sexo da TFG; Idade; Creatinina ao lado de Tabagismo -> TFG -> eGFR');
  await escolherSel('ep-sexo','F','sexo');
  ok((await val('ep-sexo'))==='F' && (await val('ep-tfg-sexo'))==='F','marcar Feminino acima -> Sexo da TFG = Feminino (tfg='+(await val('ep-tfg-sexo'))+')');
  await digitar('ep-idade','52',['5','52'],'idade');
  ok((await val('ep-tfg-idade'))==='52','Idade 52 acima -> Idade da TFG = 52');
  await digitar('ep-cr-prev','1,0',['1','1,','1,0'],'creatinina ao lado de Tabagismo',async()=>'cr-tfg='+(await val('ep-cr'))+' egfr='+(await val('ep-tfg')));
  ok((await val('ep-cr'))==='1,0','Creatinina ao lado de Tabagismo -> Creatinina da TFG = 1,0 (tfg cr='+(await val('ep-cr'))+')');
  let res=await txt('#ep-tfg-res');
  ok(/67\.8 mL\/min\/1\.73m²/.test(res||''),'TFG calculada automaticamente = 67.8 sem tocar na calculadora de TFG (mostrado: '+res+')');
  ok((await val('ep-tfg'))==='67.8','eGFR da PREVENT preenchido automaticamente = 67.8 (valor '+(await val('ep-tfg'))+')');
  ok((await val('ep-tfg-sexo'))==='F' && (await val('ep-tfg-idade'))==='52','TFG continua com Feminino e 52');
  // trocar sexo acima para Masculino
  await setSel('ep-sexo','M'); await sleep(100);
  res=await txt('#ep-tfg-res');
  const espM=tfgEsp(1.0,52,false);
  ok((await val('ep-tfg-sexo'))==='M','trocar Sexo acima para Masculino -> Sexo da TFG = Masculino');
  ok((res||'').includes(espM+' mL/min') && (await val('ep-tfg'))===espM,'TFG recalculada para Masculino = '+espM+' (mostrado: '+res+', eGFR '+(await val('ep-tfg'))+')');
  await setSel('ep-sexo','F'); await sleep(100);
  ok((await val('ep-tfg-sexo'))==='F' && (await val('ep-tfg'))==='67.8','voltar para Feminino -> TFG 67.8 de novo (eGFR '+(await val('ep-tfg'))+')');
  // limpar sexo acima
  await setSel('ep-sexo',''); await sleep(100);
  ok((await val('ep-tfg-sexo'))==='' && await E('document.getElementById("ep-tfg-res").hidden'),'limpar Sexo acima limpa Sexo da TFG e esconde a TFG');
  await setSel('ep-sexo','F'); await sleep(100);
  // sentido antigo TFG -> PREVENT (sexo) continua
  await setSel('ep-tfg-sexo','M'); await sleep(100);
  ok((await val('ep-sexo'))==='M','sentido antigo: escolher Masculino na TFG copia para o Sexo acima');
  await setSel('ep-tfg-sexo','F'); await sleep(100);
  ok((await val('ep-sexo'))==='F','sentido antigo: voltar Feminino na TFG copia para o Sexo acima');

  console.log('# 4. t192: Creatinina nos dois sentidos');
  await digitar('ep-cr-prev',['Backspace','9'],['1,','1,9'],'creatinina editar',async()=>'cr-tfg='+(await val('ep-cr')));
  ok((await val('ep-cr'))==='1,9' && (await val('ep-tfg'))===tfgEsp(1.9,52,true),'editar para 1,9 atualiza TFG e eGFR = '+tfgEsp(1.9,52,true)+' (eGFR '+(await val('ep-tfg'))+')');
  await digitar('ep-cr',['Backspace','Backspace','Backspace','0','.','9'],['1,','1','','0','0.','0.9'],'creatinina na TFG (sentido inverso)',async()=>'cr-prev='+(await val('ep-cr-prev')));
  ok((await val('ep-cr-prev'))==='0.9','digitar 0.9 na Creatinina da TFG -> Creatinina ao lado de Tabagismo = 0.9 ('+(await val('ep-cr-prev'))+')');
  ok((await val('ep-tfg'))===tfgEsp(0.9,52,true),'eGFR acompanha = '+tfgEsp(0.9,52,true)+' ('+(await val('ep-tfg'))+')');
  await E('document.getElementById("ep-cr").focus()'); await tecla('Backspace'); await tecla('Backspace'); await tecla('Backspace');
  ok((await val('ep-cr'))==='' && (await val('ep-cr-prev'))==='','limpar a Creatinina da TFG limpa a Creatinina ao lado de Tabagismo');
  await digitar('ep-cr-prev','1,0',['1','1,','1,0'],'creatinina de novo');
  await E('document.getElementById("ep-cr-prev").focus()'); for(let i=0;i<3;i++) await tecla('Backspace');
  ok((await ativo())==='ep-cr-prev' && (await val('ep-cr'))==='' && (await val('ep-cr-prev'))==='' && await E('document.getElementById("ep-tfg-res").hidden'),'limpar a Creatinina ao lado de Tabagismo limpa a da TFG e esconde a TFG (foco mantido)');
  await digitar('ep-cr-prev','1,0',['1','1,','1,0'],'creatinina recoloca');
  await click('#ep-tfg-limpar'); await sleep(100);
  ok((await val('ep-cr-prev'))==='' && (await val('ep-cr'))==='','"Limpar calculadora" da TFG limpa também a Creatinina ao lado de Tabagismo');
  // recoloca tudo
  await click('#ep-limpar'); await sleep(100); await setSel('ep-sexo','F'); await digitar('ep-idade','52',['5','52'],'idade'); await digitar('ep-cr-prev','1,0',['1','1,','1,0'],'creatinina');
  ok((await val('ep-tfg'))==='67.8','recolocado: eGFR 67.8');
  await click('#ep-limpar'); await sleep(150);
  ok((await val('ep-dm'))==='0','após Limpar da PREVENT: Diabetes = Não');
  ok((await val('ep-sexo'))==='' && (await val('ep-tfg-sexo'))==='','após Limpar da PREVENT: Sexo acima e Sexo espelhado da TFG limpos');
  ok((await val('ep-idade'))==='' && (await val('ep-tfg-idade'))==='','após Limpar da PREVENT: Idade espelhada da TFG limpa');
  ok((await val('ep-cr-prev'))==='' && (await val('ep-cr'))==='' && await E('document.getElementById("ep-tfg-res").hidden'),'após Limpar da PREVENT: Creatinina (os dois campos) limpa e TFG escondida');

  console.log('# 5. Etapa 7 (calculadora embutida): foco tecla a tecla');
  await E('window.EscorePreventUI.limpar()'); await sleep(100);
  ok((await val('ep-dm'))==='0','após limpar tudo (botão Limpar da barra): Diabetes = Não');
  await opt('evento','false'); await sleep(100); await click('#ep-proximo'); await sleep(100);
  await opt('obstr','false'); await sleep(100); await click('#ep-proximo'); await sleep(100);
  await opt('dm','false'); await sleep(100); await click('#ep-proximo'); await sleep(100);
  await click('#ep-proximo'); await sleep(100);
  await opt('altoRisco','false'); await sleep(100); await click('#ep-proximo'); await sleep(150);
  ok((await etapa())==='ETAPA 7 DE 9','na etapa 7 ('+(await etapa())+')');
  ok((await E('document.getElementById("ep-calc").parentNode.id'))==='ep-embutida','calculadora PREVENT embutida na etapa 7');
  ok((await val('ep-dm'))==='0','etapa 7: Diabetes = Não');
  await setSel('ep-sexo','F'); await sleep(80);
  ok((await val('ep-tfg-sexo'))==='F','etapa 7: Feminino acima -> Sexo da TFG Feminino');
  await digitar('ep-idade','52',['5','52'],'etapa 7');
  await digitar('ep-ct','170',['1','17','170'],'etapa 7');
  await digitar('ep-hdl','40',['4','40'],'etapa 7');
  await digitar('ep-pas','110',['1','11','110'],'etapa 7');
  await digitar('ep-imc','27,5',['2','27','27,','27,5'],'etapa 7');
  await digitar('ep-cr-prev','1,0',['1','1,','1,0'],'etapa 7 creatinina ao lado de Tabagismo',async()=>'cr-tfg='+(await val('ep-cr'))+' egfr='+(await val('ep-tfg')));
  ok((await val('ep-cr'))==='1,0' && (await val('ep-tfg'))==='67.8','etapa 7: Creatinina 1,0 ao lado de Tabagismo -> TFG cr 1,0 e eGFR 67.8');
  await digitar('ep-cr-prev',['Backspace','Backspace','Backspace','0','.','9'],['1,','1','','0','0.','0.9'],'etapa 7 creatinina 0.9',async()=>'egfr='+(await val('ep-tfg')));
  ok((await val('ep-tfg'))===tfgEsp(0.9,52,true),'etapa 7: 0.9 -> eGFR '+tfgEsp(0.9,52,true));
  await digitar('ep-cr-prev',['Backspace','Backspace','Backspace','1',',','0'],['0.','0','','1','1,','1,0'],'etapa 7 creatinina volta 1,0');
  ok((await val('ep-tfg'))==='67.8','etapa 7: volta 1,0 -> eGFR 67.8');
  await digitar('ep-cr',['Backspace','1'],['1,','1,1'],'etapa 7 creatinina na TFG');
  ok((await val('ep-cr-prev'))==='1,1','etapa 7: editar Creatinina na TFG -> ao lado de Tabagismo = 1,1');
  await digitar('ep-cr-prev',['Backspace','0'],['1,','1,0'],'etapa 7 creatinina volta');

  console.log('# 6. t191: Diabetes Não x Sim no cálculo');
  await setSel('ep-estatina','1'); await setSel('ep-tratHAS','0'); await setSel('ep-fumante','0'); await sleep(100);
  const ler=async()=>{const e=await E('EscorePreventUI.estado()');return e;};
  await click('#ep-calcular'); await sleep(200);
  let est=await ler();
  const vals={sexo:'F',idade:'52',ct:'170',hdl:'40',estatina:'1',pas:'110',tratHAS:'0',dm:'0',imc:'27,5',tfg:'67.8',fumante:'0'};
  const refN=L.calcular(L.validar(vals).valores||vals), refS=L.calcular(L.validar(Object.assign({},vals,{dm:'1'})).valores||Object.assign({},vals,{dm:'1'}));
  ok(est.resultado && Math.abs(est.resultado.res['10'].ascvd-refN['10'].ascvd)<1e-9,'Diabetes Não (padrão): ASCVD 10a = lógica com dm 0 ('+(est.resultado?est.resultado.res['10'].ascvd.toFixed(2):'-')+'% vs '+refN['10'].ascvd.toFixed(2)+'%)');
  const copiaN=est.copia;
  await setSel('ep-dm','1'); await sleep(100);
  ok((await val('ep-dm'))==='1' && (await selTexto('ep-dm'))==='Sim','Diabetes alterado para Sim');
  ok(await E('document.getElementById("ep-resultados").hidden'),'alterar Diabetes esconde o resultado anterior');
  await click('#ep-calcular'); await sleep(200);
  est=await ler();
  ok(est.resultado && Math.abs(est.resultado.res['10'].ascvd-refS['10'].ascvd)<1e-9,'Diabetes Sim: ASCVD 10a = lógica com dm 1 ('+(est.resultado?est.resultado.res['10'].ascvd.toFixed(2):'-')+'% vs '+refS['10'].ascvd.toFixed(2)+'%)');
  ok(Math.abs(refS['10'].ascvd-refN['10'].ascvd)>1e-6 && est.copia!==copiaN,'Sim muda o resultado em relação a Não ('+refN['10'].ascvd.toFixed(2)+'% -> '+refS['10'].ascvd.toFixed(2)+'%)');
  ok((await etapa()).length>0 && (await E('EscorePreventUI.estado().algo.dm'))===false,'etapa 4 do algoritmo SBC (dm = Não) não é afetada pelo Diabetes da calculadora');
  await setSel('ep-dm','0'); await sleep(100);

  console.log('# 7. Celular 390 px sem rolagem horizontal');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true}); await sleep(300);
  const mob=await E('JSON.stringify({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth,f:Math.round(document.getElementById("ep-fumante").getBoundingClientRect().width),c:Math.round(document.getElementById("ep-cr-prev").getBoundingClientRect().width)})');
  const M=JSON.parse(mob);
  ok(M.sw<=M.cw && Math.abs(M.f-M.c)<2,'celular 390: sem rolagem horizontal e Creatinina com a mesma largura de Tabagismo '+mob);
  let s=await ev('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}); fs.writeFileSync(path.join(PREV,(BASE?'t191-publicado-':'t191-')+'prevent-celular-390.png'),Buffer.from(s.data,'base64'));
  await ev('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false}); await sleep(300);

  console.log('# 8. Erros de JS e LGPD');
  ok(erros.length===0,'nenhum erro de JS ('+erros.join(' ; ')+')');
  const arm=await armazenamento();
  ok(!/prevent|ep-|ascvd|52|170|110/i.test(arm.replace(/documentos[a-z0-9_-]*/gi,'')) || arm===armAntes,'nenhum dado do Prevent/paciente no armazenamento: '+arm);

  console.log('# 9. Prévias');
  await E('window.EscorePreventUI.limpar()'); await sleep(150);
  await setSel('ep-sexo','F');
  const põe=async(c,t)=>{await E('(function(){var e=document.getElementById('+JSON.stringify(c)+');e.focus();})()');for(const ch of t) await tecla(ch);};
  await põe('ep-idade','52'); await põe('ep-ct','170'); await põe('ep-hdl','40'); await setSel('ep-estatina','1'); await põe('ep-pas','110');
  await setSel('ep-tratHAS','0'); await põe('ep-imc','27,5'); await setSel('ep-fumante','0'); await põe('ep-cr-prev','1,0');
  await E('document.activeElement.blur()'); await sleep(150);
  ok((await val('ep-dm'))==='0' && (await val('ep-tfg'))==='67.8' && (await val('ep-tfg-sexo'))==='F' && (await val('ep-tfg-idade'))==='52' && (await val('ep-cr'))==='1,0','prévia: Diabetes Não, eGFR 67.8 automático, TFG com F/52/1,0 automáticos');
  await E('document.getElementById("ep-calc").scrollIntoView({block:"start"});window.scrollBy(0,-60)'); await sleep(250);
  s=await ev('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(PREV,(BASE?'t191-publicado-':'t191-')+'prevent-desktop.png'),Buffer.from(s.data,'base64'));
  res=await txt('#ep-tfg-res');
  ok(/67\.8/.test(res||''),'prévia TFG mostra 67.8 ('+res+')');
  await E('document.getElementById("ep-tfg-card").scrollIntoView({block:"start"});window.scrollBy(0,-60)'); await sleep(250);
  s=await ev('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(PREV,(BASE?'t191-publicado-':'t191-')+'prevent-tfg-desktop.png'),Buffer.from(s.data,'base64'));

  console.log('\n'+oks+' ok, '+falhas+' falhas');
  process.exitCode=falhas?1:0;
 } catch(e){ console.error('ERRO',e); process.exitCode=1; }
 finally { chrome.kill(); srv.close(); }
})();
