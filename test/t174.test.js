#!/usr/bin/env node
/* t174: aba Conversão do Padrão Softclyn no Documentos, só em Imesp e Mais Saúde; sem o botão Copiar (t175/t176).
   Compara a saída da Conversão do Documentos com a do Padrão Softclyn (mesma entrada fictícia):
   folha, Copiar HTML simples (text/html + text/plain), Word (.docx, todos os arquivos internos) e impressão (PDF).
   Só dados fictícios ("P. EXEMPLO"). A senha vem de DOCUMENTOS_LOGIN_SENHA e nunca é impressa. */
'use strict';
const http=require('http'),{spawn,execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');
const L147=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const SC_DIR='/workspace/documentos-softclyn';
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const FIX=path.join(SC_DIR,'test','fixtures-exames');
const PORT=+(process.env.T174_CDP||9674), SP=+(process.env.T174_HTTP||9074);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.wasm':'application/wasm','.pdf':'application/pdf','.gz':'application/gzip'};
const srv=http.createServer((req,res)=>{
  let p=decodeURIComponent(new URL(req.url,'http://x').pathname), base, rel;
  if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';
  if(p==='/padrao-softclyn'||p==='/padrao-softclyn/')p='/padrao-softclyn/index.html';
  if(p.startsWith('/documentos/')){base=SITE_DIR;rel=p.slice('/documentos/'.length);}
  else if(p.startsWith('/padrao-softclyn/')){base=SC_DIR;rel=p.slice('/padrao-softclyn/'.length);}
  else {res.writeHead(404);return res.end();}
  const f=path.join(base,rel);
  if(!f.startsWith(base)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const SENHA=L147.senhaTeste();
const AMOSTRAS=[
  ['texto simples', 'Paciente refere dor torácica aos esforços há três dias, com\nmelhora ao repouso.', ''],
  ['Word (HTML mso, markdown)', '*losartana 50mg*\r\n_tomar_ 1 cp\r\n\r\nPaciente refere dor torácica aos esforços há três dias, com\nmelhora ao repouso e hiper-\ntensão.\r\n\r\n• hemograma\r\n1. ureia', '<span style="font-family:Aptos;mso-x:1">x</span>'],
  ['rótulos NOME/SOLICITO/USO ORAL', 'NOME: P. EXEMPLO\nSOLICITO:\nECOCARDIOGRAMA TRANSTORÁCICO\n\nUSO ORAL CONTÍNUO:\nLOSARTANA 50MG 1-0-0\nUSO ORAL:\nAAS 100MG', ''],
  ['receita do sistema', 'P. EXEMPLO\n\nLOSARTANA POTÁSSICA 50 MG COMPRIMIDO\nTOMAR 01 COMPRIMIDO VIA ORAL 1X AO DIA\n\nAAS 100 MG\nTOMAR 01 COMPRIMIDO APÓS O ALMOÇO', ''],
  ['WhatsApp', '*losartana 50mg*\n_tomar_ 1 cp\n2*3 e 5 * 4\n* item lista\narquivo_nome_x\n~tachado~', ''],
  ['laudo com colunas', 'LAUDO\nAE\t34 mm\t(27-38)\nVE\t48 mm\t(35-56)\nFE\t65 %\t(>55)\n\nCONCLUSÃO: EXAME DENTRO DOS LIMITES DA NORMALIDADE.', ''],
  ['PDF copiado com espaços', 'HEMOGRAMA        RESULTADO      REFERÊNCIA\nHEMOGLOBINA      13,5 g/dL      12-16\nLEUCÓCITOS       6.500 /mm³     4.000-10.000', ''],
  ['pressão e LPa', 'PA 146x104 mmHg\nLPa 120 nmol/L\nFC 72 bpm', '']
];
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t174-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank']);
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const DOC='http://127.0.0.1:'+SP+'/documentos/', SC='http://127.0.0.1:'+SP+'/padrao-softclyn/';
  const shot=async(nome)=>{const s=await ev('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const vis=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');return !!e && e.getClientRects().length>0 && getComputedStyle(e).visibility!=="hidden";})()');
  await ev('Runtime.enable');await ev('Page.enable');

  const entrarDoc=async(local)=>{
    await ev('Page.navigate',{url:DOC+'?t='+Date.now()});await sleep(1500);
    await E('sessionStorage.clear();localStorage.clear()');
    await ev('Page.reload');await sleep(1500);
    const t=await E('DocumentosAcesso.tela()');
    if(t!=='login') throw new Error('esperava login, veio '+t);
    await E('(function(){document.getElementById("login-usuario").value="marcell";document.getElementById("login-senha").value='+JSON.stringify(SENHA)+';document.getElementById("form-login").requestSubmit();})()');
    for(let i=0;i<60&&(await E('DocumentosAcesso.tela()'))==='login';i++) await sleep(150);
    await E('document.querySelector(\'#locais-lista button[data-local="'+local+'"]\').click()');await sleep(400);
    if((await E('DocumentosAcesso.tela()'))!=='app') throw new Error('não entrou no app');
  };
  const trocar=async(local)=>{
    await E('document.getElementById("btrocar-local").click()');await sleep(300);
    await E('document.querySelector(\'#locais-lista button[data-local="'+local+'"]\').click()');await sleep(400);
  };
  const abasVis=()=>E('[...document.querySelectorAll("#abas button")].filter(b=>b.getClientRects().length>0).map(b=>b.textContent).join("|")');
  const abaSel=()=>E('(document.querySelector("#abas button[aria-selected=true]")||{}).textContent');
  const folha=()=>E('ReceituarioUI.ler().join("\\n")');
  const colar=async(t,h)=>{
    await E(`(function(){var ed=document.getElementById('editor');ed.focus();var s=getSelection();s.removeAllRanges();var r=document.createRange();r.selectNodeContents(ed);s.addRange(r);
      var ev=new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:new DataTransfer()});
      ev.clipboardData.setData('text/plain',${JSON.stringify(t)});
      ${h?`ev.clipboardData.setData('text/html',${JSON.stringify(h)});`:''}
      ed.dispatchEvent(ev);})()`);
    await sleep(300);
  };
  const limpar=async()=>{await E('document.getElementById("blimpar").click()');await sleep(300);};
  const capMock=`(function(){window.__cap=[];window.ClipboardItem=function(o){this.o=o;};Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:function(t){window.__cap.push([['text/plain',t]]);return Promise.resolve();},write:function(itens){return Promise.all(itens.map(function(it){var o=it.o||it;var ks=Object.keys(o||{});return Promise.all(ks.map(function(k){return Promise.resolve(o[k]).then(function(b){return b.text().then(function(t){return [k,t];});});})).then(function(a){window.__cap.push(a);});}));}}});})()`;
  const copiarHtml=async()=>{await E(capMock);await E('document.getElementById("bcopyhtml").click()');await sleep(400);return JSON.stringify(JSON.parse(await E('JSON.stringify(window.__cap)')));};
  const baixarDocx=async()=>{
    await E(`(function(){window.__dl=null;var orig=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith('blob:')){var h=this.href;var self=this;fetch(h).then(function(r){return r.arrayBuffer();}).then(function(b){var u=new Uint8Array(b),s='';for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);window.__dl={nome:self.download,b64:btoa(s)};});}return orig.call(this);};})()`);
    await E('document.getElementById("bdocx").click()');
    for(let i=0;i<40;i++){ if(await E('!!window.__dl')) break; await sleep(150); }
    const d=JSON.parse(await E('JSON.stringify(window.__dl)'));
    if(!d) return null;
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'t174-'));
    fs.writeFileSync(path.join(tmp,'a.docx'),Buffer.from(d.b64,'base64'));
    execFileSync('unzip',['-o','-q',path.join(tmp,'a.docx'),'-d',path.join(tmp,'x')]);
    const partes=[];
    const walk=dd=>{for(const f of fs.readdirSync(dd).sort()){const p=path.join(dd,f);if(fs.statSync(p).isDirectory())walk(p);else partes.push(path.relative(path.join(tmp,'x'),p)+'\n'+fs.readFileSync(p).toString('base64'));}};
    walk(path.join(tmp,'x'));
    fs.rmSync(tmp,{recursive:true,force:true});
    return {nome:d.nome,conteudo:partes.join('\n')};
  };
  const pdfTexto=async()=>{
    const r=await ev('Page.printToPDF',{printBackground:true});
    const tmp=path.join(os.tmpdir(),'t174-'+Date.now()+'.pdf');
    fs.writeFileSync(tmp,Buffer.from(r.data,'base64'));
    const txt=execFileSync('pdftotext',['-layout',tmp,'-']).toString();
    const imgs=execFileSync('pdfimages',['-list',tmp]).toString().split('\n').filter(l=>/^\s*\d/.test(l)).length;
    fs.unlinkSync(tmp);
    return {txt:txt.replace(/[ \t]+/g,' ').trim(),imgs};
  };

  console.log('# 1. login e visibilidade da aba por local');
  for(const [loc,deve] of [['congonhal',false],['integra',false],['imesp',true],['mais-saude',true],['pronto-atendimento',false]]){
    await entrarDoc(loc);
    const a=await abasVis();
    ok(a.split('|').includes('Conversão')===deve, loc+': Conversão '+(deve?'aparece':'não aparece')+' — abas: '+a);
  }
  await entrarDoc('imesp');
  ok(await E('DocumentosAcesso.tela()')==='app','login funciona (Imesp)');

  console.log('# 2. botões da Conversão');
  await E('document.getElementById("aba-conversao").click()');await sleep(300);
  ok(await abaSel()==='Conversão','aba Conversão selecionada');
  ok((await folha()).trim()==='','folha em branco ao abrir');
  for(const [sel,nome,deve] of [['#banexar','Anexar exame',true],['#blimpar','Limpar',true],['#bcopy','Copiar',false],['#bcopyhtml','Copiar HTML simples',true],['#bdocx','Baixar Word',true],['#bpasta','Escolher pasta',true],['#bprint','Imprimir',true]])
    ok((await vis(sel))===deve, nome+(deve?' visível':' ausente')+' na Conversão');
  ok((await E('document.getElementById("pasta-rotulo").textContent'))==='Pasta da conversão:','pasta da tela: '+(await E('document.getElementById("pasta-rotulo").textContent')));
  ok(await E('document.body.classList.contains("modo-conversao")'),'folha no modo Conversão (sem timbre)');
  ok(!(await vis('#page .hdr')),'timbre escondido na Conversão');
  await shot('t174-conversao-imesp-desktop.png');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(400);
  ok(await E('document.documentElement.scrollWidth<=390'),'celular 390 px sem rolagem horizontal');
  await shot('t174-conversao-imesp-celular-390.png');
  await ev('Emulation.clearDeviceMetricsOverride');await sleep(300);
  await E('document.getElementById("aba-receituarios").click()');await sleep(300);
  ok(await vis('#bcopy'),'Copiar continua nas outras abas (Receituários)');
  ok(await vis('#bcopyhtml'),'t178: Copiar Softclyn também nas outras abas de Imesp/Mais Saúde');
  ok(!(await vis('#banexar')),'Anexar exame só na Conversão');
  await E('document.getElementById("aba-prevent").click()');await sleep(300);
  await E('document.getElementById("aba-conversao").click()');await sleep(300);
  ok(await abaSel()==='Conversão' && !(await E('document.body.classList.contains("modo-prevent")')),'volta do Escore Prevent para a Conversão');

  console.log('# 3. troca de local estando na Conversão');
  await trocar('congonhal');
  ok(!(await abasVis()).split('|').includes('Conversão'),'Congonhal: aba some');
  ok(await abaSel()!=='Conversão' && !(await E('document.body.classList.contains("modo-conversao")')),'sai da Conversão para aba válida: '+(await abaSel()));
  ok(await vis('#bcopy'),'Copiar volta na aba de destino');
  await shot('t174-congonhal-sem-conversao-desktop.png');
  await trocar('mais-saude');
  ok((await abasVis()).split('|').includes('Conversão'),'Mais Saúde: aba volta');

  console.log('# 4. saída igual ao Padrão Softclyn (entradas fictícias)');
  const resSC=[];
  await ev('Page.navigate',{url:SC+'?t='+Date.now()});await sleep(1500);
  await E('ReceituarioUI.setAba("conversao")');await sleep(200);
  ok(!(await vis('#bcopy')) && (await vis('#bcopyhtml')),'Padrão Softclyn: Conversão sem Copiar, com Copiar HTML simples');
  for(const [nome,t,h] of AMOSTRAS){
    await limpar(); await colar(t,h);
    const f=await folha(), c=await copiarHtml(), d=await baixarDocx(), p=await pdfTexto();
    resSC.push({nome,f,c,d,p});
  }
  const anexar=async(arq)=>{
    const doc=await ev('DOM.getDocument');
    const n=await ev('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'#arq-exame'});
    await ev('DOM.setFileInputFiles',{nodeId:n.nodeId,files:[path.join(FIX,arq)]});
    await sleep(500);
    for(let i=0;i<120;i++){ const s=await E('document.getElementById("ocr-status").textContent'); if(!s && i>3) break; await sleep(250); }
    await sleep(500);
  };
  await limpar(); await anexar('lab-ficticio-digital.pdf');
  const scPdf={f:await folha(),c:await copiarHtml(),d:await baixarDocx()};

  for(const loc of ['imesp','mais-saude']){
    await entrarDoc(loc);
    await E('document.getElementById("aba-conversao").click()');await sleep(300);
    for(let k=0;k<AMOSTRAS.length;k++){
      const [nome,t,h]=AMOSTRAS[k], r=resSC[k];
      await limpar(); await colar(t,h);
      const f=await folha(), c=await copiarHtml(), d=await baixarDocx(), p=await pdfTexto();
      ok(f===r.f, loc+' / '+nome+': folha igual');
      if(f!==r.f) console.log('    doc:',JSON.stringify(f),'\n    sc :',JSON.stringify(r.f));
      ok(c===r.c && /text\/html/.test(c), loc+' / '+nome+': Copiar HTML simples igual');
      if(c!==r.c) console.log('    doc:',c.slice(0,300),'\n    sc :',r.c.slice(0,300));
      ok(d && r.d && d.conteudo===r.d.conteudo, loc+' / '+nome+': Word igual (arquivos internos) '+(d&&d.nome));
      ok(p.txt===r.p.txt && p.imgs===r.p.imgs, loc+' / '+nome+': impressão igual (texto e imagens do PDF)');
      if(p.txt!==r.p.txt) console.log('    doc:',JSON.stringify(p.txt.slice(0,300)),'\n    sc :',JSON.stringify(r.p.txt.slice(0,300)));
    }
    await limpar(); await anexar('lab-ficticio-digital.pdf');
    const f=await folha(), c=await copiarHtml(), d=await baixarDocx();
    ok(f.trim()!=='' && f===scPdf.f, loc+' / PDF anexado: folha transcrita igual ao Padrão Softclyn');
    if(f!==scPdf.f) console.log('    doc:',JSON.stringify(f),'\n    sc :',JSON.stringify(scPdf.f));
    ok(c===scPdf.c, loc+' / PDF anexado: Copiar HTML simples igual');
    ok(d && scPdf.d && d.conteudo===scPdf.d.conteudo, loc+' / PDF anexado: Word igual');
    ok(await E('!document.getElementById("conferencia").classList.contains("oculto")'), loc+' / PDF anexado: painel de conferência aparece');
    await limpar();
    ok((await folha()).trim()==='' && (await E('document.getElementById("conferencia").classList.contains("oculto")')), loc+': Limpar zera a folha e a conferência');
  }

  console.log('# 5. outras abas não mudam e LGPD');
  await E('document.getElementById("aba-exames").click()');await sleep(300);
  ok(!(await vis('#page .hdr')),'t178: Imesp/Mais Saúde sem timbre também nas outras abas');
  ok(!/NOME:/.test(await folha()),'t178: Exames sem NOME: em Imesp/Mais Saúde (Padrão Softclyn)');
  const st=await E('JSON.stringify({l:Object.keys(localStorage),s:Object.keys(sessionStorage),c:document.cookie})');
  const ks=JSON.parse(st); const todas=ks.l.concat(ks.s);
  ok(todas.every(k=>/^documentos-(logado|local-sessao|ultimo-local|sessao-persistente)$/.test(k)) && !ks.c, 'storage só com login/local: '+todas.join(','));
  const vals=await E('JSON.stringify(Object.values(localStorage).concat(Object.values(sessionStorage)))');
  ok(!/EXEMPLO|LOSARTANA|HEMOGLOBINA/i.test(vals),'nenhum texto da folha no armazenamento');
  const idb=await E('(async function(){var dbs=await indexedDB.databases();var out=[];for(var d of dbs){out.push(d.name);}return out.join(",");})()');
  console.log('    IndexedDB:',idb);
  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' | '));
 }catch(e){ falhas++; console.log('  ERRO  '+(e&&e.stack||e)); }
 finally{ try{chrome.kill('SIGKILL');}catch(e){} srv.close(); }
 console.log('t174: '+oks+' ok, '+falhas+' falha(s)');
 process.exit(falhas?1:0);
})();
