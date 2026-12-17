#!/usr/bin/env node
/* t153: pastas de salvamento por local E por tela (chave IndexedDB 'pasta:<idLocal>:<tela>').
   Isolamento entre locais, migração das pastas antigas para a Prefeitura de Congonhal, troca de local
   atualizando o rótulo, recarregar e diálogo Substituir/Salvar como novo/Cancelar por pasta.
   Diretórios reais do OPFS. Só dados fictícios (P. EXEMPLO). A senha vem de DOCUMENTOS_LOGIN_SENHA. */
'use strict';
const http=require('http'),{spawn}=require('child_process'),fs=require('fs'),path=require('path');
const LOGIN=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas'); fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T153_CDP||9653), SP=+(process.env.T153_HTTP||9053);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const DIRS=['CongReceitas','CongRiscos','CongExames','Antiga','ImespReceitas','IntegraRiscos'];
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t153-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const Ebruto=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  const E=async x=>{ if(!/DocumentosAcesso/.test(x)) await LOGIN.entrar(Ebruto); return Ebruto(x); };
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
  const instalar=async()=>E(`(async function(){
    var root=await navigator.storage.getDirectory();
    window.__dirs={}; for (var n of ${JSON.stringify(DIRS)}) window.__dirs[n]=await root.getDirectoryHandle(n,{create:true});
    window.__pickerCalls=[];
    window.showDirectoryPicker=async function(o){ window.__pickerCalls.push(o&&o.id); if(window.__cancelarPicker) throw new DOMException('cancelado','AbortError'); return window.__dirs[window.__escolher]; };
    window.__ultimoDownload=null;
    if(!window.__hookDl){ window.__hookDl=1; var orig=HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click=function(){ if(this.download) window.__ultimoDownload=this.download; return orig.call(this); }; }
    return true;})()`);
  const limpar=async()=>E(`(async function(){var root=await navigator.storage.getDirectory();for await (var e of root.values()){await root.removeEntry(e.name,{recursive:true});}await new Promise(r=>{var q=indexedDB.deleteDatabase('documentos-config');q.onsuccess=q.onerror=q.onblocked=()=>r();});return true;})()`);
  const recarregar=async()=>{await ev('Page.reload',{ignoreCache:true});await sleep(1600);await instalar();await sleep(300);};
  const local=async(l)=>{await E(`document.getElementById('btrocar-local').click()`);await sleep(200);await E(`document.querySelector('#locais-lista button[data-local="${l}"]').click()`);await sleep(300);};
  const localAtivo=()=>E(`document.getElementById('local-nome').textContent`);
  const tela=async(aba,tipo)=>{await E(`ReceituarioUI.setAba('${aba}')`);if(tipo)await E(`ReceituarioUI.setTipo('${tipo}')`);await sleep(250);};
  const escolher=async(nome)=>{await E(`window.__escolher=${JSON.stringify(nome)}`);await E(`document.getElementById('bpasta').click()`);await sleep(300);};
  const salvar=async()=>{await E(`document.getElementById('bdocx').click()`);await sleep(450);};
  const dlgAberto=async()=>!(await E(`document.getElementById('dlg-existe').hidden`));
  const resp=async(b)=>{await E(`document.getElementById('${b}').click()`);await sleep(450);};
  const rotulo=()=>E(`document.getElementById('pasta-rotulo').textContent+' '+document.getElementById('pasta-nome').textContent+' | '+document.getElementById('bpasta').textContent`);
  const listar=d=>E(`(async function(){var out=[];for await (var e of window.__dirs[${JSON.stringify(d)}].values()){out.push(e.name);}return out.sort();})()`);
  const conteudo=async(d,n)=>E(`(async function(){try{return await (await (await window.__dirs[${JSON.stringify(d)}].getFileHandle(${JSON.stringify(n)})).getFile()).text();}catch(e){return null;}})()`);
  const escrever=async(d,n,txt)=>E(`(async function(){var fh=await window.__dirs[${JSON.stringify(d)}].getFileHandle(${JSON.stringify(n)},{create:true});var w=await fh.createWritable();await w.write(${JSON.stringify(txt)});await w.close();})()`);
  const porNome=async(n)=>E(`(function(){var ps=[...document.querySelectorAll('#editor p')];var p=ps.find(p=>/^NOME:/.test(p.textContent));if(!p)return;/* t178: Imesp e Mais Saúde no Padrão Softclyn não têm NOME: */p.textContent='NOME: '+${JSON.stringify(n)};p.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const idb=()=>E(`new Promise(r=>{var q=indexedDB.open('documentos-config',1);q.onsuccess=()=>{var db=q.result;var st=db.transaction('config').objectStore('config');var k=st.getAllKeys(),v=st.getAll();var o={};k.onsuccess=()=>{v.onsuccess=()=>{k.result.forEach((kk,i)=>{o[kk]=v.result[i]&&v.result[i].kind==='directory'?v.result[i].name:typeof v.result[i];});r(o);};};};})`);
  const idbPut=async(k,d)=>E(`(async function(){var h=window.__dirs[${JSON.stringify(d)}];await new Promise((res,rej)=>{var q=indexedDB.open('documentos-config',1);q.onsuccess=()=>{var tx=q.result.transaction('config','readwrite');tx.objectStore('config').put(h,${JSON.stringify(k)});tx.oncomplete=res;tx.onerror=rej;};});})()`);
  const idbDel=async(ks)=>E(`new Promise((res,rej)=>{var q=indexedDB.open('documentos-config',1);q.onsuccess=()=>{var tx=q.result.transaction('config','readwrite');var st=tx.objectStore('config');${JSON.stringify(ks)}.forEach(k=>st.delete(k));tx.oncomplete=()=>res(true);tx.onerror=rej;};})`);
  const shot=async(nome)=>{const s=await ev('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  const NENHUMA='nenhuma (o arquivo será baixado)';
  await ev('Runtime.enable');await ev('Page.enable');

  await ev('Page.navigate',{url:URL0});await sleep(1300);
  await limpar();
  await ev('Page.navigate',{url:URL0+'?t=1'});await sleep(1300);await instalar();

  console.log('# 1. pastas escolhidas em Congonhal');
  ok((await localAtivo())==='Prefeitura de Congonhal','começa na Prefeitura de Congonhal: '+await localAtivo());
  await tela('receituarios');
  await escolher('CongReceitas');
  ok((await rotulo())==='Pasta da receita: CongReceitas | Trocar pasta','Congonhal receita: '+await rotulo());
  ok((await E(`window.__pickerCalls.join()`))==='dp-congon-receita','seletor com id do local e da tela: '+await E(`window.__pickerCalls.join()`));
  await tela('atendimentos','risco-cirurgico-f');
  await escolher('CongRiscos');
  ok((await rotulo())==='Pasta do risco cirúrgico: CongRiscos | Trocar pasta','Congonhal risco: '+await rotulo());
  let db=await idb();
  ok(db['pasta:congonhal:receita']==='CongReceitas' && db['pasta:congonhal:risco']==='CongRiscos','chaves pasta:congonhal:<tela>: '+JSON.stringify(db));
  ok(Object.values(db).every(v=>v==='directory'||typeof v==='string') && Object.keys(db).every(k=>/^pasta:/.test(k)),'IndexedDB guarda só handles de pasta');

  console.log('# 2. isolamento: outros locais começam sem pasta');
  for(const [id,nome] of [['integra','Íntegra'],['imesp','Imesp'],['mais-saude','Mais Saúde'],['pronto-atendimento','Pronto Atendimento']]){
    await local(id);
    ok((await localAtivo())===nome,'local ativo '+nome);
    ok((await rotulo())==='Pasta do risco cirúrgico: '+NENHUMA+' | Escolher pasta',nome+' risco sem pasta (não herda Congonhal): '+await rotulo());
    await tela('receituarios');
    ok((await rotulo())==='Pasta da receita: '+NENHUMA+' | Escolher pasta',nome+' receita sem pasta (não herda Congonhal): '+await rotulo());
    await tela('atendimentos','risco-cirurgico-f');
  }
  db=await idb();
  ok(!Object.keys(db).some(k=>/^pasta:(?!congonhal:)/.test(k)),'nenhuma chave criada para outros locais antes de escolher: '+Object.keys(db).join());
  // salvar em outro local sem pasta → download, nada vai para a pasta de Congonhal
  await local('imesp'); await tela('receituarios'); await porNome('P. EXEMPLO'); await sleep(100);
  // t178: em Imesp e Mais Saúde (Padrão Softclyn) a receita não tem NOME:; o Word sai como receita-dd-mm-aaaa.docx
  const NSC_BASE=await E('"receita-"+SoftclynReceituario.dataHoje().replace(/\\//g,"-")'), NSC=NSC_BASE+'.docx', NSC2=NSC_BASE+' (2).docx';
  await E(`window.__ultimoDownload=null`); await salvar();
  ok((await E(`window.__ultimoDownload`))===NSC && (await listar('CongReceitas')).length===0,'Imesp sem pasta: arquivo baixado e nada gravado na pasta de Congonhal');

  console.log('# 3. escolher pastas próprias em outros locais e trocar de local');
  await local('imesp'); await tela('receituarios');
  await escolher('ImespReceitas');
  ok((await rotulo())==='Pasta da receita: ImespReceitas | Trocar pasta','Imesp receita: '+await rotulo());
  ok((await E(`window.__pickerCalls.slice(-1)[0]`))==='dp-imesp-receita','seletor do Imesp com id próprio: '+await E(`window.__pickerCalls.slice(-1)[0]`));
  await local('integra'); await tela('atendimentos','risco-cirurgico-m');
  await escolher('IntegraRiscos');
  ok((await rotulo())==='Pasta do risco cirúrgico: IntegraRiscos | Trocar pasta','Íntegra risco: '+await rotulo());
  await local('integra'); await tela('receituarios');
  ok((await rotulo())==='Pasta da receita: '+NENHUMA+' | Escolher pasta','Íntegra receita continua sem pasta (pasta do risco não vale para a receita): '+await rotulo());
  await local('congonhal');
  ok((await rotulo())==='Pasta da receita: CongReceitas | Trocar pasta','trocar para Congonhal atualiza o rótulo na hora (receita): '+await rotulo());
  await local('imesp');
  ok((await rotulo())==='Pasta da receita: ImespReceitas | Trocar pasta','trocar para Imesp atualiza o rótulo na hora (receita): '+await rotulo());
  await tela('atendimentos','risco-cirurgico-f');
  ok((await rotulo())==='Pasta do risco cirúrgico: '+NENHUMA+' | Escolher pasta','Imesp risco sem pasta: '+await rotulo());
  await local('integra');
  ok((await rotulo())==='Pasta do risco cirúrgico: IntegraRiscos | Trocar pasta','trocar para Íntegra atualiza o rótulo na hora (risco): '+await rotulo());
  await local('congonhal');
  ok((await rotulo())==='Pasta do risco cirúrgico: CongRiscos | Trocar pasta','Congonhal risco intacto: '+await rotulo());
  db=await idb();
  ok(db['pasta:imesp:receita']==='ImespReceitas' && db['pasta:integra:risco']==='IntegraRiscos' && db['pasta:congonhal:receita']==='CongReceitas' && !('pasta:imesp:risco' in db),'chaves separadas por local e tela: '+JSON.stringify(db));

  console.log('# 4. salvar e diálogo por pasta de cada local');
  await local('congonhal'); await tela('receituarios'); await porNome('P. EXEMPLO'); await sleep(100);
  await salvar();
  ok(!(await dlgAberto()) && JSON.stringify(await listar('CongReceitas'))==='["P. EXEMPLO.docx"]','Congonhal: receita salva em CongReceitas: '+JSON.stringify(await listar('CongReceitas')));
  await local('imesp');
  await salvar();
  ok(!(await dlgAberto()) && JSON.stringify(await listar('ImespReceitas'))===JSON.stringify([NSC]),'Imesp: mesmo nome é novo na pasta do Imesp, sem diálogo: '+JSON.stringify(await listar('ImespReceitas')));
  await escrever('ImespReceitas',NSC,'IMESP ANTIGO');
  await salvar();
  ok(await dlgAberto() && (await E(`document.getElementById('dlg-pasta').textContent`))==='ImespReceitas','Imesp: nome repetido abre o diálogo da pasta do Imesp');
  await resp('dlg-cancelar');
  ok((await conteudo('ImespReceitas',NSC))==='IMESP ANTIGO','Cancelar não grava');
  await salvar(); await resp('dlg-novo');
  ok(JSON.stringify(await listar('ImespReceitas'))===JSON.stringify([NSC2,NSC]),'Salvar como novo na pasta do Imesp: '+JSON.stringify(await listar('ImespReceitas')));
  await escrever('ImespReceitas',NSC,'IMESP ANTIGO');
  await salvar(); await resp('dlg-substituir');
  ok((await conteudo('ImespReceitas',NSC))!=='IMESP ANTIGO' && (await listar('ImespReceitas')).length===2,'Substituir na pasta do Imesp');
  ok(JSON.stringify(await listar('CongReceitas'))==='["P. EXEMPLO.docx"]','pasta de Congonhal não recebeu nada do Imesp: '+JSON.stringify(await listar('CongReceitas')));
  await local('mais-saude'); await E(`window.__ultimoDownload=null`); await salvar();
  ok((await E(`window.__ultimoDownload`))===NSC && !(await dlgAberto()),'Mais Saúde sem pasta: download normal');

  console.log('# 5. recarregar mantém a pasta de cada local');
  await local('imesp'); await recarregar();
  await tela('receituarios');
  ok((await localAtivo())==='Imesp' && (await rotulo())==='Pasta da receita: ImespReceitas | Trocar pasta','após recarregar no Imesp: '+await localAtivo()+' / '+await rotulo());
  await local('congonhal');
  ok((await rotulo())==='Pasta da receita: CongReceitas | Trocar pasta','após recarregar, Congonhal receita: '+await rotulo());
  await tela('atendimentos','risco-cirurgico-f');
  ok((await rotulo())==='Pasta do risco cirúrgico: CongRiscos | Trocar pasta','após recarregar, Congonhal risco: '+await rotulo());
  await local('integra');
  ok((await rotulo())==='Pasta do risco cirúrgico: IntegraRiscos | Trocar pasta','após recarregar, Íntegra risco: '+await rotulo());
  await tela('receituarios');
  ok((await rotulo())==='Pasta da receita: '+NENHUMA+' | Escolher pasta','após recarregar, Íntegra receita sem pasta: '+await rotulo());

  console.log('# 6. prévias');
  await local('congonhal'); await tela('receituarios'); await porNome('P. EXEMPLO'); await sleep(200);
  await ev('Emulation.setDeviceMetricsOverride',{width:1400,height:1000,deviceScaleFactor:1,mobile:false});
  await shot('t153-pastas-por-local-desktop.png');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await sleep(400); await shot('t153-pastas-por-local-mobile.png');
  const m=await E(`({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})`);
  ok(m.sw<=m.cw+1,'celular sem rolagem horizontal '+JSON.stringify(m));
  await ev('Emulation.clearDeviceMetricsOverride');

  console.log('# 7. migração: pastas antigas por tela (t141) e pasta única antiga');
  await limpar(); await ev('Page.navigate',{url:URL0+'?t=2'});await sleep(1300);await instalar();
  // simula o estado de antes do t153: pasta:receita, pasta:risco e a pasta única 'pasta' (usada nas demais telas)
  await idbPut('pasta:receita','CongReceitas'); await idbPut('pasta:risco','CongRiscos'); await idbPut('pasta','Antiga');
  await recarregar();
  db=await idb();
  ok(db['pasta:congonhal:receita']==='CongReceitas' && db['pasta:congonhal:risco']==='CongRiscos','migração: pasta:<tela> → pasta:congonhal:<tela>: '+JSON.stringify(db));
  ok(['exames','atendimentos','prescricoes','encaminhamentos'].every(t=>db['pasta:congonhal:'+t]==='Antiga'),'migração: pasta única antiga → pasta:congonhal:<tela> nas telas sem pasta própria');
  ok(!Object.keys(db).some(k=>/^pasta:(integra|imesp|mais-saude|pronto-atendimento):/.test(k)),'migração não cria pastas para outros locais');
  await tela('receituarios');
  ok((await rotulo())==='Pasta da receita: CongReceitas | Trocar pasta','Congonhal receita após migração: '+await rotulo());
  await tela('prescricoes');
  ok((await rotulo())==='Pasta das prescrições padrão: Antiga | Trocar pasta','Congonhal prescrições após migração (pasta antiga): '+await rotulo());
  for(const id of ['integra','imesp','mais-saude','pronto-atendimento']){
    await local(id);
    let r1=await rotulo();
    await tela('receituarios'); let r2=await rotulo();
    ok(r1.includes(NENHUMA) && r2.includes(NENHUMA),id+' sem pasta após a migração: '+r1+' / '+r2);
    await tela('prescricoes');
  }
  await local('congonhal'); await tela('receituarios');
  await escolher('ImespReceitas'); // troca a pasta da receita em Congonhal
  await recarregar(); await tela('receituarios');
  ok((await rotulo())==='Pasta da receita: ImespReceitas | Trocar pasta','pasta trocada em Congonhal não é sobrescrita pela migração ao recarregar: '+await rotulo());

  console.log('# 8. armazenamento');
  const ks=await E(`Object.keys(localStorage).concat(Object.keys(sessionStorage)).join()`);
  ok(ks.split(',').every(k=>/^documentos-(logado|local-sessao|ultimo-local|sessao-persistente)$/.test(k)) && (await E(`document.cookie`))==='','storage só com login/local; sem cookies: '+ks);
  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' / '));
  console.log(`\nt153: ${oks} ok, ${falhas} falha(s)`);
  process.exitCode=falhas?1:0;
 }catch(e){console.error('ERRO',e);process.exitCode=1;}
 finally{chrome.kill('SIGKILL');srv.close();}
})();
