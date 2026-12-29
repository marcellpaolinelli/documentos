#!/usr/bin/env node
/* t178: Imesp e Mais Saúde padronizados no Padrão Softclyn em todas as abas (Conversão, Exames, Atendimentos,
   Receituários, Prescrições padrão e Encaminhamentos), com o botão "Copiar Softclyn" (antes "Copiar HTML simples").
   - Diferencial Documentos (Imesp e Mais Saúde) x Padrão Softclyn, tipo a tipo: folha, layout (CSS computado de cada
     parágrafo), Copiar Softclyn (text/html + text/plain), Copiar, Word (.docx, todos os arquivos internos e o nome),
     impressão (PDF) e a lista marcada (pilha) dos Exames.
   - Congonhal, Íntegra e Pronto Atendimento comparados com a versão publicada antes (repo-publicacao, v20):
     nada muda, inclusive depois de passar por Imesp/Mais Saúde (sem vazamento).
   - Escore Prevent intacto; LGPD (armazenamento só login/local).
   Só dados fictícios ("P. EXEMPLO"). A senha vem de DOCUMENTOS_LOGIN_SENHA e nunca é impressa. */
'use strict';
const http=require('http'),{spawn,execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os');
const L147=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const SC_DIR='/workspace/documentos-softclyn';
const ANTES_DIR=process.env.T178_ANTES||'/workspace/documentos-t141/repo-publicacao';
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T178_CDP||9678), SP=+(process.env.T178_HTTP||9078);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const SO=process.env.T178_SO||''; // filtro opcional de seção (depuração)
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;if(!process.env.T178_QUIETO)console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.png':'image/png','.wasm':'application/wasm','.pdf':'application/pdf','.gz':'application/gzip'};
const BASES={'/documentos/':SITE_DIR,'/padrao-softclyn/':SC_DIR,'/antes/':ANTES_DIR};
const srv=http.createServer((req,res)=>{
  let p=decodeURIComponent(new URL(req.url,'http://x').pathname), base=null, rel;
  for(const k of Object.keys(BASES)){ if(p===k.slice(0,-1)||p===k) p=k+'index.html'; if(p.startsWith(k)){base=BASES[k];rel=p.slice(k.length);} }
  if(!base){res.writeHead(404);return res.end();}
  const f=path.join(base,rel);
  if(!f.startsWith(base)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}
  res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);
});
const SENHA=L147.senhaTeste();
const ABAS6=['conversao','exames','atendimentos','receituarios','prescricoes','encaminhamentos'];
// entradas fictícias por aba
function amostra(aba,tipo){
  if(aba==='receituarios') return ['NOME: P. EXEMPLO\nUSO ORAL CONTÍNUO:\nLOSARTANA 50MG 1-0-1\nAAS 100MG 0-1-0\nUSO ORAL:\nDIPIRONA 1G SE DOR',''];
  if(aba==='prescricoes') return ['OBSERVAÇÃO FICTÍCIA DE TESTE','']; 
  if(tipo==='controle-de-pa') return ['07/12\t146x104\t72\n08/12\t130x80\t70',''];
  if(aba==='conversao') return ['*losartana 50mg*\r\n_tomar_ 1 cp\r\n\r\nPaciente refere dor torácica aos esforços, com\nmelhora ao repouso.','<span style="font-family:Aptos;mso-x:1">x</span>'];
  return ['NOME: P. EXEMPLO\nSOLICITO: EXAME FICTÍCIO\nPA 146x104 MMHG\nLPa 120 NMOL/L\n\nTEXTO FICTÍCIO DE TESTE',''];
}
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t178-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank']);
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const URLS={doc:'http://127.0.0.1:'+SP+'/documentos/',sc:'http://127.0.0.1:'+SP+'/padrao-softclyn/',antes:'http://127.0.0.1:'+SP+'/antes/'};
  const shot=async(nome)=>{const s=await ev('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const vis=sel=>E('(function(){var e=document.querySelector('+JSON.stringify(sel)+');return !!e && e.getClientRects().length>0 && getComputedStyle(e).visibility!=="hidden";})()');
  await ev('Runtime.enable');await ev('Page.enable');await ev('DOM.enable');

  const entrar=async(site,local)=>{
    await ev('Page.navigate',{url:URLS[site]+'?t='+Date.now()});await sleep(1300);
    await E('sessionStorage.clear();localStorage.clear()');
    await ev('Page.reload');await sleep(1300);
    if(site==='sc') return;
    const t=await E('DocumentosAcesso.tela()');
    if(t!=='login') throw new Error('esperava login, veio '+t);
    await E('(function(){document.getElementById("login-usuario").value="marcell";document.getElementById("login-senha").value='+JSON.stringify(SENHA)+';document.getElementById("form-login").requestSubmit();})()');
    for(let i=0;i<80&&(await E('DocumentosAcesso.tela()'))==='login';i++) await sleep(150);
    await E('document.querySelector(\'#locais-lista button[data-local="'+local+'"]\').click()');await sleep(400);
    if((await E('DocumentosAcesso.tela()'))!=='app') throw new Error('não entrou no app');
  };
  const trocar=async(local)=>{
    await E('document.getElementById("local-pill").click()');await sleep(150);
    await E('document.querySelector(\'#local-menu button[data-local-opt="'+local+'"]\').click()');await sleep(400);
  };
  const abasVis=()=>E('[...document.querySelectorAll("#abas button")].filter(b=>b.getClientRects().length>0).map(b=>b.textContent).join("|")');
  const folha=()=>E('ReceituarioUI.ler().join("\\n")');
  const colar=async(t,h)=>{
    await E('(function(){var ed=document.getElementById("editor");ed.focus();var s=getSelection();s.removeAllRanges();var r=document.createRange();r.selectNodeContents(ed);s.addRange(r);'+
      'var ev=new ClipboardEvent("paste",{bubbles:true,cancelable:true,clipboardData:new DataTransfer()});ev.clipboardData.setData("text/plain",'+JSON.stringify(t)+');'+
      (h?'ev.clipboardData.setData("text/html",'+JSON.stringify(h)+');':'')+'ed.dispatchEvent(ev);})()');
    await sleep(250);
  };
  const limpar=async()=>{await E('document.getElementById("blimpar").click()');await sleep(250);};
  const capMock='(function(){window.__cap=[];window.ClipboardItem=function(o){this.o=o;};Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:function(t){window.__cap.push([["text/plain",t]]);return Promise.resolve();},write:function(itens){return Promise.all(itens.map(function(it){var o=it.o||it;var ks=Object.keys(o||{});return Promise.all(ks.map(function(k){return Promise.resolve(o[k]).then(function(b){return b.text().then(function(t){return [k,t];});});})).then(function(a){window.__cap.push(a);});}));}}});})()';
  // a resposta do botão é lida por um MutationObserver (a mensagem anterior igual some depois de 3,5 s e poderia apagar a nova)
  const copiar=async(botao)=>{await E(capMock);await E('(function(){var m=document.getElementById("msg");if(window.__obs)window.__obs.disconnect();window.__msgs=[];m.textContent="";window.__obs=new MutationObserver(function(){if(m.textContent)window.__msgs.push(m.textContent);});window.__obs.observe(m,{childList:true,characterData:true,subtree:true});document.getElementById("'+botao+'").click();})()');for(let i=0;i<40&&!(await E('window.__msgs.length'));i++) await sleep(100);await sleep(150);return {cap:JSON.stringify(JSON.parse(await E('JSON.stringify(window.__cap)'))),msg:await E('window.__msgs.join("|")')};};
  const baixarDocx=async()=>{
    await E('(function(){window.__dl=null;if(!window.__dlHook){window.__dlHook=1;var orig=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith("blob:")){var h=this.href,self=this;fetch(h).then(function(r){return r.arrayBuffer();}).then(function(b){var u=new Uint8Array(b),s="";for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);window.__dl={nome:self.download,b64:btoa(s)};});}return orig.call(this);};}})()');
    await E('document.getElementById("bdocx").click()');
    for(let i=0;i<40;i++){ if(await E('!!window.__dl')) break; await sleep(120); }
    const d=JSON.parse(await E('JSON.stringify(window.__dl)'));
    if(!d) return null;
    const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'t178-'));
    fs.writeFileSync(path.join(tmp,'a.docx'),Buffer.from(d.b64,'base64'));
    execFileSync('unzip',['-o','-q',path.join(tmp,'a.docx'),'-d',path.join(tmp,'x')]);
    const partes={};
    const walk=dd=>{for(const f of fs.readdirSync(dd).sort()){const p=path.join(dd,f);if(fs.statSync(p).isDirectory())walk(p);else partes[path.relative(path.join(tmp,'x'),p)]=fs.readFileSync(p).toString('base64');}};
    walk(path.join(tmp,'x'));
    fs.rmSync(tmp,{recursive:true,force:true});
    return {nome:d.nome,conteudo:JSON.stringify(partes),partes};
  };
  const pdfTexto=async()=>{
    const r=await ev('Page.printToPDF',{printBackground:true});
    const tmp=path.join(os.tmpdir(),'t178-'+Date.now()+'.pdf');
    fs.writeFileSync(tmp,Buffer.from(r.data,'base64'));
    const txt=execFileSync('pdftotext',['-layout',tmp,'-']).toString();
    const imgs=execFileSync('pdfimages',['-list',tmp]).toString().split('\n').filter(l=>/^\s*\d/.test(l)).length;
    const fontes=execFileSync('pdffonts',[tmp]).toString().split('\n').slice(2).map(l=>l.split(/\s+/)[0]).filter(Boolean).map(f=>f.replace(/^[A-Z]{6}\+/,'')).sort().join(',');
    fs.unlinkSync(tmp);
    return JSON.stringify({txt:txt.replace(/[ \t]+/g,' ').trim(),imgs,fontes});
  };
  // layout: CSS computado da folha e de cada parágrafo
  const layout=()=>E('(function(){var cs=function(e,ks){if(!e)return null;var c=getComputedStyle(e),o={};ks.forEach(function(k){o[k]=c[k];});o.vis=e.getClientRects().length>0&&c.display!=="none";return o;};'+
    'var pg=document.getElementById("page");return JSON.stringify({page:cs(pg,["paddingTop","paddingRight","paddingBottom","paddingLeft","fontFamily","fontSize","width","minHeight","height"]),hdr:cs(pg.querySelector(".hdr"),["display"]),editor:cs(document.getElementById("editor"),["paddingTop","paddingBottom"]),data:cs(document.getElementById("data"),["display","fontFamily","lineHeight"]),'+
    'ps:[].map.call(document.querySelectorAll("#editor p"),function(p){var o=cs(p,["fontFamily","fontSize","lineHeight","textTransform","textAlign","marginTop","marginBottom","fontWeight","textDecorationLine","backgroundColor"]);o.cls=p.className;o.h=p.getBoundingClientRect().height;o.html=p.innerHTML;return o;})});})()');
  const marcar=async(ids)=>{ for(const t of ids){ await E('(function(){var c=document.querySelector(\'#checklist input[value="'+t+'"]\');if(c&&!c.checked){c.click();}})()'); await sleep(250);} };

  // coleta tudo de um tipo na página atual (Documentos ou Padrão Softclyn)
  const coletar=async(tipo,aba,comPdf)=>{
    await E('ReceituarioUI.setTipo('+JSON.stringify(tipo)+')');await sleep(200);
    await limpar();
    const r={};
    r.inicial=await folha();
    const [t,h]=amostra(aba,tipo);
    await colar(t,h);
    r.folha=await folha();
    r.layout=await layout();
    r.copSoft=await copiar('bcopyhtml');
    r.cop=await copiar('bcopy');
    r.docx=await baixarDocx();
    if(comPdf) r.pdf=await pdfTexto();
    return r;
  };
  const tiposDe=async()=>JSON.parse(await E('JSON.stringify((window.SoftclynReceituario||window.Receituario).ABAS.map(function(a){return [a.id,a.tipos];}))'));

  const htmlDoc=fs.readFileSync(path.join(SITE_DIR,'index.html'),'utf8');
  if(!SO||SO==='0'){
  console.log('# 0. build: hash do segredo, rótulo novo e cache');
  ok(!/senha-provisoria/i.test(htmlDoc) && /"provisoria": false/.test(htmlDoc),'index.html com o hash da senha real (não a provisória)');
  ok(!/>Copiar HTML simples</.test(htmlDoc) && />Copiar Softclyn</.test(htmlDoc),'botão renomeado para "Copiar Softclyn" no index.html');
  const sw=fs.readFileSync(path.join(SITE_DIR,'sw.js'),'utf8');
  ok(/'documentos-v29'/.test(sw)&&/'documentos-vendor-v1'/.test(sw),'sw.js: documentos-v29 + documentos-vendor-v1');
  const shaT=execFileSync('sha256sum',[path.join(SITE_DIR,'src','transcritor-logica.js')]).toString().split(' ')[0];
  ok(shaT==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','transcritor-logica.js intacto');
  const scCore=fs.readFileSync(path.join(SC_DIR,'src','core.js'),'utf8').replace('root.Receituario = api','root.SoftclynReceituario = api');
  ok(scCore===fs.readFileSync(path.join(SITE_DIR,'src','conversao-core.js'),'utf8'),'núcleo Softclyn do Documentos = src/core.js do Padrão Softclyn (só muda o nome global)');
  }

  // ---------- 1. referência: Padrão Softclyn ----------
  const REF={};
  let abasSC;
  if(!SO||SO==='1'){
  console.log('# 1. Documentos (Imesp e Mais Saúde) x Padrão Softclyn, tipo a tipo');
  await entrar('sc');
  abasSC=await tiposDe();
  for(const [aba,tipos] of abasSC) for(const t of tipos) REF[t]=await coletar(t,aba,true);
  // pilha (Exames com 2 marcados) no Softclyn
  await E('ReceituarioUI.setAba("exames")');await sleep(200);await limpar();
  await marcar(['eco','mapa']);
  const refPilha={copSoft:await copiar('bcopyhtml'),cop:await copiar('bcopy'),docx:await baixarDocx(),pdf:await pdfTexto()};
  await limpar();
  ok(Object.keys(REF).length>=20,'Padrão Softclyn: '+Object.keys(REF).length+' tipos coletados');

  for(const loc of ['imesp','mais-saude']){
    await entrar('doc',loc);
    ok(await E('document.body.classList.contains("modo-softclyn")'),loc+': página no modo Softclyn');
    ok(!(await vis('#page .hdr')),loc+': sem timbre na folha');
    const abasDoc=JSON.parse(await E('JSON.stringify(SoftclynReceituario.ABAS.map(function(a){return [a.id,a.tipos];}))'));
    for(const [aba,tipos] of abasSC){
      await E('document.getElementById("aba-'+aba+'").click()');await sleep(250);
      ok(await E('(document.querySelector("#abas button[aria-selected=true]")||{}).id')==='aba-'+aba, loc+'/'+aba+': aba selecionada');
      ok(await vis('#bcopyhtml') && (await E('document.getElementById("bcopyhtml").textContent'))==='Copiar Softclyn', loc+'/'+aba+': botão "Copiar Softclyn" visível');
      ok((await vis('#bcopy'))===(aba!=='conversao'), loc+'/'+aba+': "Copiar" '+(aba==='conversao'?'ausente (só na Conversão)':'presente'));
      for(const t of tipos){
        const d=await coletar(t,aba,true), s=REF[t], tag=loc+'/'+aba+'/'+t;
        ok(d.inicial===s.inicial, tag+': folha inicial igual'+(d.inicial===s.inicial?'':' — doc='+JSON.stringify(d.inicial)+' sc='+JSON.stringify(s.inicial)));
        ok(!/^(NOME:|SOLICITO:|USO ORAL)/m.test(d.inicial+'\n'+d.folha), tag+': sem NOME:/SOLICITO:/USO ORAL:');
        ok(d.folha===s.folha, tag+': folha após colar igual'+(d.folha===s.folha?'':' — doc='+JSON.stringify(d.folha)+' sc='+JSON.stringify(s.folha)));
        ok(d.layout===s.layout, tag+': layout (CSS computado de cada parágrafo) igual'+(d.layout===s.layout?'':' — doc='+d.layout.slice(0,600)+' sc='+s.layout.slice(0,600)));
        ok(d.copSoft.cap===s.copSoft.cap && d.copSoft.msg===s.copSoft.msg, tag+': Copiar Softclyn (text/html + text/plain) e resposta iguais'+((d.copSoft.cap===s.copSoft.cap && d.copSoft.msg===s.copSoft.msg)?'':' — doc='+JSON.stringify(d.copSoft).slice(0,400)+' sc='+JSON.stringify(s.copSoft).slice(0,400)));
        ok(d.cop.cap===s.cop.cap && d.cop.msg===s.cop.msg, tag+': Copiar igual ao do Padrão Softclyn');
        ok(d.docx&&s.docx&&d.docx.conteudo===s.docx.conteudo, tag+': Word (.docx) igual'+((d.docx&&s.docx&&d.docx.conteudo===s.docx.conteudo)?'':' — '+Object.keys((d.docx||{}).partes||{}).filter(k=>!s.docx||d.docx.partes[k]!==s.docx.partes[k]).join(',')));
        ok(d.docx&&s.docx&&d.docx.nome===s.docx.nome, tag+': nome do Word igual ('+(d.docx&&d.docx.nome)+')');
        ok(d.pdf===s.pdf, tag+': impressão (PDF: texto, imagens e fontes) igual');
      }
    }
    // Encaminhamentos (não existe no Padrão Softclyn): mesmo padrão
    await E('document.getElementById("aba-encaminhamentos").click()');await sleep(250);
    ok(await vis('#bcopyhtml') && (await E('document.getElementById("bcopyhtml").textContent'))==='Copiar Softclyn' && await vis('#bcopy'), loc+'/encaminhamentos: "Copiar Softclyn" e "Copiar" presentes');
    const tiposEnc=abasDoc.find(a=>a[0]==='encaminhamentos')[1];
    for(const t of tiposEnc){
      const d=await coletar(t,'encaminhamentos',false), tag=loc+'/encaminhamentos/'+t;
      ok(!/NOME:|SOLICITO:|USO ORAL|CONGONHAL|\d{2}\/\d{2}\/\d{4}|______/.test(d.inicial+'\n'+d.folha), tag+': sem NOME:, SOLICITO:, USO ORAL, cidade, data e assinatura');
      ok(!(await vis('#page .hdr')) && !(await vis('#data')), tag+': sem timbre e sem data na folha');
      const lay=JSON.parse(d.layout), refLay=JSON.parse(REF.eco.layout);
      ok(JSON.stringify(lay.page)===JSON.stringify(refLay.page) && JSON.stringify(lay.editor)===JSON.stringify(refLay.editor), tag+': folha com as medidas do Padrão Softclyn (margens 20 mm)');
      ok(lay.ps.every(p=>p.fontFamily===refLay.ps[0].fontFamily && p.lineHeight==='19.4667px' && p.fontSize==='14.6667px'), tag+': DejaVu Serif Condensed 11 pt, entrelinha 14,6 pt ('+lay.ps.map(p=>p.lineHeight).join(',')+')');
      const esperado=await E('(function(){var SC=SoftclynReceituario,p=ReceituarioUI.ler(),o={tipo:'+JSON.stringify(t)+'};return JSON.stringify([[["text/html",SC.htmlSimples(p,o)],["text/plain",SC.textoPuro(p,o)]]]);})()');
      ok(d.copSoft.cap===esperado, tag+': Copiar Softclyn = HTML simples do Softclyn (text/html + text/plain)');
      ok(d.copSoft.msg===REF.conversao.copSoft.msg, tag+': mesma resposta da Conversão ("'+d.copSoft.msg+'")');
      ok(d.cop.msg==='Copiado. Cole no Softclyn.', tag+': Copiar como no Padrão Softclyn');
      const hoje=await E('SoftclynReceituario.dataHoje().replace(/\\//g,"-")');
      ok(d.docx&&d.docx.nome==='encaminhamento-'+hoje+'.docx', tag+': nome do Word com data ('+(d.docx&&d.docx.nome)+')');
      const docXml=d.docx?Buffer.from(d.docx.partes['word/document.xml'],'base64').toString():'';
      ok(d.docx && !Object.keys(d.docx.partes).some(k=>/media|header/.test(k)) && !/headerReference/.test(docXml), tag+': Word sem timbre/logo');
      ok(/w:line="292" w:lineRule="exact"/.test(docXml) && /w:left="1134"/.test(docXml) && /w:right="1134"/.test(docXml), tag+': Word com entrelinha 14,6 pt e margens 20 mm');
      const estrSC=Buffer.from(REF.eco.docx.partes['word/styles.xml'],'base64').toString();
      ok(Buffer.from(d.docx.partes['word/styles.xml'],'base64').toString()===estrSC, tag+': estilos do Word iguais aos do Padrão Softclyn');
    }
    // pilha dos Exames
    await E('document.getElementById("aba-exames").click()');await sleep(250);await limpar();
    await marcar(['eco','mapa']);
    const pl={copSoft:await copiar('bcopyhtml'),cop:await copiar('bcopy'),docx:await baixarDocx(),pdf:await pdfTexto()};
    ok(pl.copSoft.cap===refPilha.copSoft.cap && pl.cop.cap===refPilha.cop.cap, loc+': Exames com 2 marcados — cópias iguais ao Padrão Softclyn');
    ok(pl.docx&&refPilha.docx&&pl.docx.conteudo===refPilha.docx.conteudo&&pl.docx.nome===refPilha.docx.nome, loc+': Exames com 2 marcados — Word igual ('+(pl.docx&&pl.docx.nome)+')');
    ok(pl.pdf===refPilha.pdf, loc+': Exames com 2 marcados — impressão igual');
    await limpar();
    // pasta por local e tela
    for(const [aba,chave] of [['exames','exames'],['receituarios','receita'],['encaminhamentos','encaminhamentos'],['conversao','conversao']]){
      await E('document.getElementById("aba-'+aba+'").click()');await sleep(200);
      ok((await E('document.getElementById("bpasta").dataset.telaPasta'))===chave, loc+'/'+aba+': pasta '+chave);
    }
    ok(!(await E('document.body.innerText')).includes('Copiar HTML simples') && !(await E('[...document.querySelectorAll("button")].some(b=>/HTML simples/.test(b.textContent))')), loc+': rótulo antigo "Copiar HTML simples" não aparece');
  }
  }

  // ---------- 2. Congonhal, Íntegra e Pronto Atendimento intactos (x versão publicada antes) ----------
  if(!SO||SO==='2'){
  console.log('# 2. Congonhal, Íntegra e Pronto Atendimento iguais à versão anterior, mesmo depois de Imesp/Mais Saúde');
  const ABAS_DOC=['exames','atendimentos','receituarios','prescricoes','encaminhamentos'];
  const fotoLocal=async()=>{
    const out={abas:await abasVis(),botoes:{}};
    for(const aba of ABAS_DOC){
      await E('document.getElementById("aba-'+aba+'").click()');await sleep(200);
      out.botoes[aba]=await E('JSON.stringify(["bcopy","bcopyhtml","bdocx","bprint","bpasta","banexar","blimpar"].map(function(i){var e=document.getElementById(i);return [i,!!e&&e.getClientRects().length>0,i==="bpasta"?"pasta":(e?e.textContent:null)];}))');
      const tipos=JSON.parse(await E('JSON.stringify(Receituario.aba('+JSON.stringify(aba)+').tipos)'));
      for(const t of tipos){
        await E('ReceituarioUI.setTipo('+JSON.stringify(t)+')');await sleep(150);
        await limpar();
        const r={inicial:await folha()};
        const [tx]=amostra(aba,t); await colar(tx,'');
        r.folha=await folha(); r.layout=await layout(); r.cop=(await copiar('bcopy')); r.docx=await baixarDocx();
        r.docx=r.docx&&{nome:r.docx.nome,conteudo:r.docx.conteudo};
        out[t]=r;
      }
    }
    return out;
  };
  for(const loc of ['congonhal','integra','pronto-atendimento']){
    await entrar('antes',loc);
    const antes=await fotoLocal();
    // t178: só o rótulo do botão (oculto nestes locais) muda: "Copiar HTML simples" -> "Copiar Softclyn"
    Object.keys(antes.botoes).forEach(a=>{ antes.botoes[a]=antes.botoes[a].replace('"Copiar HTML simples"','"Copiar Softclyn"'); });
    await entrar('doc','imesp');
    await E('ReceituarioUI.setTipo("receita")');await sleep(150);
    await colar('LOSARTANA 50MG 1-0-1\nTEXTO FICTÍCIO IMESP','');
    await trocar('mais-saude'); await trocar(loc);
    ok(!(await E('document.body.classList.contains("modo-softclyn")')) && await vis('#page .hdr'), loc+' (vindo de Imesp/Mais Saúde): timbre de volta, fora do modo Softclyn');
    ok((await E('document.getElementById("local-prov").hidden'))===(loc==='congonhal'), loc+': aviso "(timbre provisório)" como antes');
    ok(!/TEXTO FICTÍCIO IMESP/.test(await E('ReceituarioUI.ler().join("\\n")')) && /^NOME:/.test(await E('ReceituarioUI.ler().join("\\n")')), loc+': nada da folha de Imesp passou (receita recomeça com NOME:)');
    const depois=await fotoLocal();
    ok(depois.abas===antes.abas, loc+': mesmas abas ('+depois.abas+')');
    for(const k of Object.keys(antes)){
      if(k==='enc-exemplo') continue;
      if(/^enc-/.test(k)) continue; // t205–t209: encaminhamentos mudaram de propósito (ordem, iniciais das causas e modelo t208); conferidos em t203 // t203: o exemplo provisório foi substituído pelos encaminhamentos padrão (conferidos em t203)
      if(k==='abas') continue;
      if(k==='botoes'){ for(const a of Object.keys(antes.botoes)) ok(antes.botoes[a]===depois.botoes[a], loc+'/'+a+': mesmos botões e pasta'+(antes.botoes[a]===depois.botoes[a]?'':' — antes='+antes.botoes[a]+' depois='+depois.botoes[a])); continue; }
      const A=antes[k],D=depois[k]||{};
      const iguais=['inicial','folha','layout'].every(c=>A[c]===D[c]) && A.cop.cap===D.cop.cap && A.cop.msg===D.cop.msg && JSON.stringify(A.docx)===JSON.stringify(D.docx);
      ok(iguais, loc+'/'+k+': folha, layout, Copiar e Word iguais à versão anterior'+(iguais?'':' — '+['inicial','folha','layout'].filter(c=>A[c]!==D[c]).join(',')+(A.cop.cap!==D.cop.cap?',cop':'')+(JSON.stringify(A.docx)!==JSON.stringify(D.docx)?',docx':'')));
    }
    if(loc==='congonhal'){
      await E('document.getElementById("aba-exames").click()');await sleep(200);
      await E('ReceituarioUI.setTipo("eco")');await limpar();
      await E('(function(){var p=[...document.querySelectorAll("#editor p")].find(function(p){return /^NOME:/.test(p.textContent);});if(p){p.textContent="NOME: P. EXEMPLO";p.dispatchEvent(new Event("input",{bubbles:true}));}})()');await sleep(200);
      await shot('t178-congonhal-intacto-desktop.png');
    }
  }
  // Congonhal em login direto (sem passar por Imesp) também igual
  await entrar('antes','congonhal'); await E('ReceituarioUI.setTipo("receita")');await limpar(); const a1={f:await folha(),l:await layout(),d:await baixarDocx()};
  await entrar('doc','congonhal'); await E('ReceituarioUI.setTipo("receita")');await limpar(); const d1={f:await folha(),l:await layout(),d:await baixarDocx()};
  ok(a1.f===d1.f&&a1.l===d1.l&&a1.d.conteudo===d1.d.conteudo, 'congonhal (login direto): receita igual à versão anterior');
  }

  // ---------- 3. troca dinâmica entre os 5 locais ----------
  if(!SO||SO==='3'){
  console.log('# 3. troca dinâmica entre os 5 locais');
  await entrar('doc','congonhal');
  const sequencia=['imesp','congonhal','mais-saude','integra','imesp','pronto-atendimento','mais-saude','imesp','congonhal'];
  await E('ReceituarioUI.setTipo("receita")');await sleep(150);
  await colar('LOSARTANA 50MG 1-0-1\nTEXTO FICTÍCIO CONGONHAL','');
  let anterior='congonhal';
  for(const loc of sequencia){
    await trocar(loc);
    const sc=loc==='imesp'||loc==='mais-saude';
    const est=JSON.parse(await E('JSON.stringify({sc:document.body.classList.contains("modo-softclyn"),hdr:(function(e){return e.getClientRects().length>0&&getComputedStyle(e).display!=="none";})(document.querySelector("#page .hdr")),bch:(function(e){return e.getClientRects().length>0;})(document.getElementById("bcopyhtml")),conv:(function(e){return !e.hidden;})(document.getElementById("aba-conversao")),local:DocumentosLocal.atual(),ff:getComputedStyle(document.querySelector("#editor p")).fontFamily,f:ReceituarioUI.ler().join("\\n")})'));
    ok(est.local===loc && est.sc===sc && est.hdr===!sc && est.bch===sc && est.conv===sc, anterior+' → '+loc+': modo '+(sc?'Softclyn':'com timbre')+', timbre '+(sc?'oculto':'visível')+', Copiar Softclyn '+(sc?'visível':'oculto')+', Conversão '+(sc?'visível':'oculta'));
    ok(sc ? /DejaVu Serif Condensed/.test(est.ff) : /Calibri/.test(est.ff), loc+': fonte da folha '+est.ff.split(',')[0]);
    if(sc) ok(await E('document.getElementById("local-prov").hidden'), loc+': sem aviso de timbre provisório (não usa timbre)');
    ok(sc ? !/^(NOME:|USO ORAL)/m.test(est.f) : /^NOME:/.test(est.f), loc+': estrutura da receita no formato do local');
    if((anterior==='imesp'||anterior==='mais-saude')!==sc) ok(!/TEXTO FICTÍCIO/.test(est.f), anterior+' → '+loc+': nenhum texto passou de um formato para o outro');
    if(loc==='imesp' && anterior==='congonhal'){ await colar('AAS 100MG 0-1-0\nTEXTO FICTÍCIO IMESP',''); }
    if(loc==='mais-saude' && anterior==='congonhal'){ await colar('TEXTO FICTÍCIO MAIS SAUDE',''); }
    if(anterior==='imesp' && loc==='congonhal') {}
    anterior=loc;
  }
  // Imesp -> Mais Saúde (mesmo formato) mantém a folha, como antes entre locais
  await trocar('imesp'); await E('ReceituarioUI.setTipo("receita")');await limpar(); await colar('TEXTO FICTÍCIO MANTIDO','');
  await trocar('mais-saude');
  ok(/TEXTO FICTÍCIO MANTIDO/.test(await folha()), 'imesp → mais-saude: a folha continua (mesmo formato)');
  // Prevent intacto
  for(const loc of ['imesp','congonhal']){
    await trocar(loc);
    await E('document.getElementById("aba-prevent").click()');await sleep(300);
    ok(await E('document.body.classList.contains("modo-prevent")') && !(await vis('#bcopy')) && !(await vis('#bcopyhtml')) && !(await vis('#bdocx')) && await vis('#painel-prevent'), loc+': Escore Prevent abre só com o painel (sem Copiar/Copiar Softclyn/Word)');
    await E('document.getElementById("aba-exames").click()');await sleep(250);
  }
  // Prevent: mesmo painel que antes (Imesp)
  await entrar('antes','imesp'); await E('document.getElementById("aba-prevent").click()');await sleep(300);
  const pA=await E('document.getElementById("painel-prevent").innerHTML');
  const fA=await E('JSON.stringify(window.DocumentosPrevent?Object.keys(window.DocumentosPrevent):null)');
  await entrar('doc','imesp'); await E('document.getElementById("aba-prevent").click()');await sleep(300);
  ok(pA===await E('document.getElementById("painel-prevent").innerHTML') && fA===await E('JSON.stringify(window.DocumentosPrevent?Object.keys(window.DocumentosPrevent):null)'), 'Escore Prevent: painel idêntico ao da versão anterior');
  const fontesPrev=['prevent-coef.js','escore-prevent-logica.js','escore-prevent-ui.js','escore-prevent.css','escore-prevent.html'];
  const htmlAntes=fs.readFileSync(path.join(ANTES_DIR,'index.html'),'utf8');
  ok(fontesPrev.every(f=>{const c=fs.readFileSync(path.join(SITE_DIR,'src','prevent',f),'utf8');return htmlDoc.includes(c)&&htmlAntes.includes(c);}), 'Escore Prevent: módulos embutidos iguais aos da versão anterior');
  }

  // ---------- 4. prévias ----------
  if(!SO||SO==='4'){
  console.log('# 4. prévias (dados fictícios)');
  await entrar('doc','imesp');
  await E('document.getElementById("aba-exames").click()');await sleep(250);
  await E('ReceituarioUI.setTipo("eco")');await limpar();
  await shot('t178-imesp-exames-desktop.png');
  await E('document.getElementById("aba-receituarios").click()');await sleep(250);await limpar();
  await colar('LOSARTANA 50MG 1-0-1\nAAS 100MG 0-1-0\nSINVASTATINA 20MG 0-0-1','');
  await shot('t178-imesp-receituario-desktop.png');
  await E('document.getElementById("aba-encaminhamentos").click()');await sleep(250);
  await shot('t178-imesp-encaminhamentos-desktop.png');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});await sleep(400);
  await E('document.getElementById("aba-receituarios").click()');await sleep(300);
  ok(await E('document.documentElement.scrollWidth<=390'),'celular 390 px sem rolagem horizontal');
  ok(await vis('#bcopyhtml'),'celular: Copiar Softclyn visível');
  await shot('t178-imesp-celular-390.png');
  await ev('Emulation.clearDeviceMetricsOverride');await sleep(300);
  for(const f of ['t178-imesp-exames-desktop.png','t178-imesp-receituario-desktop.png','t178-imesp-encaminhamentos-desktop.png','t178-imesp-celular-390.png','t178-congonhal-intacto-desktop.png'])
    ok(!SO ? fs.existsSync(path.join(PREV,f)) : true, 'prévia '+f);
  }

  // ---------- 5. LGPD ----------
  console.log('# 5. LGPD');
  const st=JSON.parse(await E('JSON.stringify({l:Object.keys(localStorage),s:Object.keys(sessionStorage),c:document.cookie})'));
  ok(st.l.every(k=>/^documentos-(ultimo-local|sessao-persistente)$/.test(k)) && st.s.every(k=>/^documentos-(logado|local-sessao)$/.test(k)) && !st.c, 'storage só login/local: '+st.l.concat(st.s).join(','));
  const vals=await E('JSON.stringify(Object.values(localStorage).concat(Object.values(sessionStorage)))');
  ok(!/EXEMPLO|LOSARTANA|FICT/i.test(vals),'nenhum texto da folha no armazenamento');
  const idb=await E('(async function(){var out=[];var dbs=await indexedDB.databases();for(var d of dbs){out.push(d.name);}return out.join(",");})()');
  // padrao-softclyn-config é criado pela página de referência do Padrão Softclyn aberta neste mesmo navegador de teste
  ok(!idb || idb.split(',').every(n=>/^(documentos-config|padrao-softclyn-config)$/.test(n)), 'IndexedDB só configuração ('+(idb||'vazio')+')');
  ok(!/padrao-softclyn-config/.test(htmlDoc), 'Documentos não usa o IndexedDB do Padrão Softclyn');
  ok(!/P\. EXEMPLO/.test(fs.readFileSync(path.join(SITE_DIR,'src','tpl.html'),'utf8')), 'código do site sem nome de paciente');
  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' | '));
 }catch(e){ falhas++; console.log('  ERRO  '+(e&&e.stack||e)); }
 finally{ try{chrome.kill('SIGKILL');}catch(e){} srv.close(); }
 console.log('t178: '+oks+' ok, '+falhas+' falha(s)');
 process.exit(falhas?1:0);
})();
