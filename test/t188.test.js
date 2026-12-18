#!/usr/bin/env node
/* t188/t189: Escore Prevent — o foco não pode sair do campo a cada dígito (calculadora embutida na etapa 7 do
   algoritmo) e a Idade da calculadora PREVENT preenche automaticamente a Idade da Calculadora de TFG (CKD-EPI 2021).
   Chrome headless real, eventos reais de teclado via CDP (Input.dispatchKeyEvent), digitando tecla a tecla.
   Só dados fictícios. A senha vem de DOCUMENTOS_LOGIN_SENHA. */
'use strict';
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const LOGIN=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T188_CDP||9688), SP=+(process.env.T188_HTTP||9088);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});

(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t188-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300)); if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error') erros.push('console.error '+JSON.stringify(d.params.args).slice(0,200));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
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

  await ev('Runtime.enable'); await ev('Page.enable');
  await ev('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await ev('Page.navigate',{url:URL0+'?t='+Date.now()}); await sleep(1500);

  console.log('# 0. Arquivos');
  const sw=fs.readFileSync(path.join(SITE_DIR,'sw.js'),'utf8');
  ok(/CACHE\s*=\s*['"]documentos-v24['"]/.test(sw) && /CACHE_VENDOR\s*=\s*['"]documentos-vendor-v1['"]/.test(sw),'sw.js: documentos-v24 + documentos-vendor-v1');
  ok(crypto.createHash('sha256').update(fs.readFileSync(path.join(SITE_DIR,'src/transcritor-logica.js'))).digest('hex')==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','transcritor-logica.js SHA intacto');
  const html=fs.readFileSync(path.join(SITE_DIR,'index.html'),'utf8');
  ok(!html.includes('senha-provisoria') && /"provisoria":\s*false/.test(html),'build com DOCUMENTOS_LOGIN_SENHA (provisoria:false, sem senha-provisoria)');
  ok(/function devolverFoco/.test(html) && /function sincronizarIdadeTFG/.test(html),'correções t188/t189 presentes no index.html');
  for(const f of ['escore-prevent-ui.js','escore-prevent-logica.js','escore-prevent.css','escore-prevent.html','prevent-coef.js'])
    ok(fs.readFileSync(path.join(SITE_DIR,'src/prevent',f),'utf8')===fs.readFileSync(path.join('/workspace/prevent/modulo',f),'utf8'),'src/prevent/'+f+' igual a /workspace/prevent/modulo');

  console.log('# 1. Login e aba Escore Prevent');
  await LOGIN.entrar(E);
  await click('#aba-prevent'); await sleep(300);
  ok(await E('document.body.classList.contains("modo-prevent")'),'aba Escore Prevent aberta');
  const armAntes=await armazenamento();

  console.log('# 2. Etapa 1: digitação normal (referência)');
  await digitar('ep-idade','52',['5','52'],'etapa 1');
  await digitar('ep-ct','170',['1','17','170'],'etapa 1');

  console.log('# 3. t189: Idade da PREVENT -> Idade da Calculadora de TFG');
  await click('#ep-limpar'); await sleep(100);
  await E('document.getElementById("ep-tfg-limpar").click()'); await sleep(100);
  ok((await val('ep-tfg-idade'))==='','início: Idade da TFG vazia');
  let sincOk=true; const sincPassos=[];
  await digitar('ep-idade','52',['5','52'],'t189',async()=>{const t=await val('ep-tfg-idade');sincPassos.push('tfg-idade='+t);return true;});
  ok((await val('ep-tfg-idade'))==='52','t189: após digitar 5 e 2 na Idade acima, Idade da TFG = 52 ('+sincPassos.join(', ')+')');
  ok((await ativo())==='ep-idade','t189: foco continua na Idade acima');
  // sexo da TFG = Feminino, creatinina 1,0
  await setSel('ep-tfg-sexo','F'); await sleep(80);
  await digitar('ep-cr','1,0',['1','1,','1,0'],'t189 creatinina');
  let res=await txt('#ep-tfg-res');
  ok(/67\.8 mL\/min\/1\.73m²/.test(res||''),'t189: TFG recalculada automaticamente = 67.8 (mostrado: '+res+')');
  ok((await val('ep-tfg'))==='67.8','t189: eGFR da PREVENT recebe a TFG calculada (67.8), valor='+(await val('ep-tfg')));
  // sexo principal: como está hoje
  // t191: desde t191 o Sexo da TFG também vem do Sexo acima; aqui o Sexo da TFG foi marcado F e copiou para cima (sentido antigo)
  ok((await val('ep-tfg-sexo'))==='F' && (await val('ep-sexo'))==='F','t191: Sexo Feminino marcado na TFG e no Sexo acima (PREVENT='+(await val('ep-sexo'))+' TFG='+(await val('ep-tfg-sexo'))+')');
  ok((await val('ep-dm'))==='0','t191: Diabetes já vem Não');
  ok((await val('ep-cr-prev'))===(await val('ep-cr')),'t192: Creatinina ao lado de Tabagismo espelha a da TFG ('+(await val('ep-cr-prev'))+')');
  // alterar a idade acima
  await E('(function(){var e=document.getElementById("ep-idade");e.focus();e.setSelectionRange(e.value.length,e.value.length);})()');
  await tecla('Backspace');
  ok((await ativo())==='ep-idade' && (await val('ep-idade'))==='5' && (await val('ep-tfg-idade'))==='5','t189: Backspace na Idade acima -> 5, TFG idade = 5, foco mantido (idade='+(await val('ep-idade'))+' tfg='+(await val('ep-tfg-idade'))+' ativo='+(await ativo())+')');
  await tecla('8');
  ok((await ativo())==='ep-idade' && (await val('ep-idade'))==='58' && (await val('ep-tfg-idade'))==='58','t189: alterar para 58 atualiza TFG idade (tfg='+(await val('ep-tfg-idade'))+')');
  res=await txt('#ep-tfg-res');
  const L=require('../src/prevent/escore-prevent-logica.js');
  const esp58=(Math.round(L.ckdEpi2021(1.0,58,true)*10)/10).toFixed(1);
  ok((res||'').includes(esp58+' mL/min'),'t189: TFG recalculada para 58 anos = '+esp58+' (mostrado: '+res+')');
  await tecla('Backspace'); await tecla('Backspace');
  ok((await ativo())==='ep-idade' && (await val('ep-idade'))==='' && (await val('ep-tfg-idade'))==='','t189: limpar a Idade acima limpa a Idade da TFG (tfg='+JSON.stringify(await val('ep-tfg-idade'))+')');
  ok(await E('document.getElementById("ep-tfg-res").hidden'),'t189: sem idade, resultado da TFG fica escondido');
  // sentido antigo TFG -> PREVENT continua
  await digitar('ep-tfg-idade','61',['6','61'],'t189 sentido antigo');
  ok((await val('ep-idade'))==='61','t189: digitar na Idade da TFG continua copiando para a Idade da PREVENT (prevent='+(await val('ep-idade'))+')');
  await click('#ep-limpar'); await sleep(100);
  ok((await val('ep-idade'))==='' && (await val('ep-tfg-idade'))==='','t189: Limpar da calculadora PREVENT limpa também a Idade espelhada da TFG');

  console.log('# 4. Ir até a etapa 7 (calculadora PREVENT embutida no algoritmo)');
  await E('window.EscorePreventUI.limpar()'); await E('document.getElementById("ep-tfg-limpar").click()'); await sleep(100);
  await opt('evento','false'); await sleep(100); await click('#ep-proximo'); await sleep(100);
  await opt('obstr','false'); await sleep(100); await click('#ep-proximo'); await sleep(100);
  await opt('dm','false'); await sleep(100); await click('#ep-proximo'); await sleep(100);
  await click('#ep-proximo'); await sleep(100);
  await opt('altoRisco','false'); await sleep(100); await click('#ep-proximo'); await sleep(150);
  ok((await etapa())==='ETAPA 7 DE 9','na etapa 7 ('+(await etapa())+')');
  ok((await E('document.getElementById("ep-calc").parentNode.id'))==='ep-embutida','calculadora PREVENT embutida na etapa 7');

  console.log('# 5. t188: digitação tecla a tecla na etapa 7, todos os campos numéricos');
  await digitar('ep-idade','52',['5','52'],'etapa 7');
  ok((await val('ep-tfg-idade'))==='52','etapa 7: Idade da TFG acompanha (52)');
  await digitar('ep-ct','170',['1','17','170'],'etapa 7');
  await digitar('ep-hdl','40',['4','40'],'etapa 7');
  await digitar('ep-pas','110',['1','11','110'],'etapa 7');
  await digitar('ep-imc','27,5',['2','27','27,','27,5'],'etapa 7');
  await digitar('ep-tfg','67.8',['6','67','67.','67.8'],'etapa 7');
  // backspace e redigitar
  await digitar('ep-pas',['Backspace','Backspace','2','0'],['11','1','12','120'],'etapa 7 backspace');
  await digitar('ep-pas',['Backspace','Backspace','1','0'],['12','1','11','110'],'etapa 7 volta a 110');
  // cursor no meio: inserir dígito no meio mantém a posição
  await E('(function(){var e=document.getElementById("ep-ct");e.focus();e.setSelectionRange(1,1);})()');
  await tecla('6');
  ok((await ativo())==='ep-ct' && (await val('ep-ct'))==='1670' && (await E('document.getElementById("ep-ct").selectionStart'))===2,'etapa 7: inserir no meio de 170 -> 1670 com cursor após o 6 (valor='+(await val('ep-ct'))+' cursor='+(await E('document.getElementById("ep-ct").selectionStart'))+')');
  await E('(function(){var e=document.getElementById("ep-ct");e.value="";e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await digitar('ep-ct','170',['1','17','170'],'etapa 7 redigita CT');
  // auxiliares
  await digitar('ep-altura','165',['1','16','165'],'etapa 7 auxiliar');
  await digitar('ep-peso','70,5',['7','70','70,','70,5'],'etapa 7 auxiliar');
  ok((await val('ep-imc'))==='25.9','IMC calculado de 165 cm / 70,5 kg = 25.9 (valor='+(await val('ep-imc'))+')');
  await digitar('ep-cr','0,9',['0','0,','0,9'],'etapa 7 auxiliar');
  // opcionais
  await click('#ep-aba-opc'); await sleep(100);
  await digitar('ep-rac','15',['1','15'],'etapa 7 opcional');
  await digitar('ep-hba1c','5,7',['5','5,','5,7'],'etapa 7 opcional');
  await click('#ep-aba-obrig'); await sleep(100);
  // escore da etapa 7 (campo do próprio algoritmo)
  // completar obrigatórios e calcular
  await setSel('ep-sexo','F'); await setSel('ep-estatina','1'); await setSel('ep-tratHAS','0'); await setSel('ep-dm','0'); await setSel('ep-fumante','0');
  await sleep(100);
  ok((await E('document.getElementById("ep-calc").parentNode.id'))==='ep-embutida','ainda embutida antes de calcular');

  console.log('# 6. Cálculo do Escore Prevent');
  // valores do exemplo: Feminino, 52, 170, 40, Sim, 110 + tratHAS Não, DM Não, IMC 25.9, eGFR, tabagismo Não
  const antes=await E('JSON.stringify(EscorePreventUI.estado())');
  await click('#ep-calcular'); await sleep(200);
  const est=await E('EscorePreventUI.estado()');
  ok(est.resultado && est.resultado.res && est.resultado.idade===52,'cálculo feito com idade 52');
  const cartoes=await txt('#ep-cartoes');
  ok(cartoes && /%/.test(cartoes) && !(await E('document.getElementById("ep-resultados").hidden')),'cartões de resultado visíveis');
  const Le=L;
  const vals={sexo:'F',idade:52,ct:170,hdl:40,estatina:1,pas:110,tratHAS:0,dm:0,imc:Number(await val('ep-imc')),tfg:Number(await val('ep-tfg')),fumante:0,rac:15,hba1c:5.7};
  const ref=Le.calcular(Le.validar(Object.fromEntries(Object.entries(vals).map(([k,v])=>[k,String(v)]))).valores||vals);
  const dcv10=ref && ref['10'] ? ref['10'].total_cvd : null;
  console.log('  info valores lidos: imc='+(await val('ep-imc'))+' tfg='+(await val('ep-tfg'))+' rac='+(await val('ep-rac'))+' hba1c='+(await val('ep-hba1c')));
  console.log('  info resultado UI: '+JSON.stringify(est.resultado.res['10'])+' | referência lógica: '+JSON.stringify(ref&&ref['10']));
  ok(dcv10!=null && Math.abs(est.resultado.res['10'].total_cvd-dcv10)<1e-9 && Math.abs(est.resultado.res['10'].ascvd-ref['10'].ascvd)<1e-9,'resultado da UI igual ao da lógica (DCV 10a '+est.resultado.res['10'].total_cvd.toFixed(2)+'%)');
  ok(/ESCORE PREVENT/.test(est.copia||''),'texto de cópia gerado: '+est.copia);
  // depois do cálculo, editar um campo: resultado é invalidado e o foco continua
  await digitar('ep-hdl',['Backspace','5'],['4','45'],'após cálculo');
  ok(await E('document.getElementById("ep-resultados").hidden'),'alterar dado após calcular esconde o resultado anterior (comportamento mantido)');

  console.log('# 7. Campo do escore na etapa 7 e erros de JS');
  ok(erros.length===0,'nenhum erro de JS ('+erros.join(' ; ')+')');

  console.log('# 8. LGPD');
  const arm=await armazenamento();
  ok(!/prevent|ep-|ascvd|52|170|110/i.test(arm.replace(/documentos[a-z0-9_-]*/gi,'')) || arm===armAntes,'nenhum dado do Prevent/paciente no armazenamento: '+arm);

  console.log('# 9. Prévias');
  // prévia 1: exemplo pedido Feminino, 52, 170, 40, Sim, 110 (na etapa 7, onde o bug acontecia)
  await E('window.EscorePreventUI.limpar()'); await E('document.getElementById("ep-tfg-limpar").click()'); await sleep(100);
  await setSel('ep-sexo','F');
  const põe=async(c,t)=>{await E('(function(){var e=document.getElementById('+JSON.stringify(c)+');e.focus();})()');for(const ch of t) await tecla(ch);};
  await põe('ep-idade','52'); await põe('ep-ct','170'); await põe('ep-hdl','40'); await setSel('ep-estatina','1'); await põe('ep-pas','110');
  await E('document.activeElement.blur()');
  console.log('  info prévia: '+(await etapa())+' idade='+(await val('ep-idade'))+' ct='+(await val('ep-ct'))+' hdl='+(await val('ep-hdl'))+' estatina='+(await val('ep-estatina'))+' pas='+(await val('ep-pas'))+' sexo='+(await val('ep-sexo')));
  ok((await val('ep-sexo'))==='F' && (await val('ep-estatina'))==='1' && (await val('ep-idade'))==='52' && (await val('ep-ct'))==='170' && (await val('ep-hdl'))==='40' && (await val('ep-pas'))==='110','prévia preenchida: F, 52, 170, 40, Sim, 110');
  await E('document.getElementById("ep-calc").scrollIntoView({block:"start"});window.scrollBy(0,-80)'); await sleep(200);
  let s=await ev('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(PREV,'t188-prevent-desktop.png'),Buffer.from(s.data,'base64'));
  // prévia 2: calculadora de TFG com idade preenchida automaticamente + sexo F e creatinina 1,0
  await setSel('ep-tfg-sexo','F'); await põe('ep-cr','1,0'); await E('document.activeElement.blur()'); await sleep(100);
  ok((await val('ep-tfg-idade'))==='52' && /67\.8/.test(await txt('#ep-tfg-res')||''),'prévia TFG: idade 52 automática, TFG 67.8');
  await E('document.getElementById("ep-tfg-card").scrollIntoView({block:"start"});window.scrollBy(0,-80)'); await sleep(200);
  s=await ev('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(path.join(PREV,'t188-prevent-tfg-desktop.png'),Buffer.from(s.data,'base64'));
  // larguras (PAS)
  const larg=await E("JSON.stringify(Object.fromEntries(['ep-idade','ep-ct','ep-hdl','ep-estatina','ep-pas','ep-tratHAS','ep-dm'].map(i=>[i,Math.round(document.getElementById(i).getBoundingClientRect().width)])))");
  console.log('  info larguras: '+larg);

  console.log('\n'+oks+' ok, '+falhas+' falhas');
  process.exitCode=falhas?1:0;
 } catch(e){ console.error('ERRO',e); process.exitCode=1; }
 finally { chrome.kill(); srv.close(); }
})();
