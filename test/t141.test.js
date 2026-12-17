#!/usr/bin/env node
const LOGIN147=require('./login-t147.js');
/* t141: pastas por tela, diálogo Substituir/Salvar como novo/Cancelar, Imprimir selecionados sem marcação, aba Encaminhamentos.
   Usa diretórios reais do OPFS (FileSystemDirectoryHandle de verdade) como pastas escolhidas. Só dados fictícios (P. EXEMPLO). */
'use strict';
const http=require('http'),{spawn,execSync}=require('child_process'),fs=require('fs'),path=require('path');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas');
fs.mkdirSync(PREV,{recursive:true});
const PORT=+(process.env.T141_CDP||9611), SP=+(process.env.T141_HTTP||9011);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(SITE_DIR,p.replace('/documentos/',''));if(!f.startsWith(SITE_DIR)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store'});fs.createReadStream(f).pipe(res);});
(async()=>{
 await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
 const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t141-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
 try{
  let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
  const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
  let id=0;const pend=new Map();const erros=[];
  ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300));};
  const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
  const Ebruto=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
  // t147: passa pelo login e pelos locais (Congonhal) quando aparecem
  const E=async x=>{ if(!/DocumentosAcesso/.test(x)) await LOGIN147.entrar(Ebruto); return Ebruto(x); };
  const URL0='http://127.0.0.1:'+SP+'/documentos/';
  const ir=async()=>{await ev('Page.navigate',{url:URL0+'?t='+Date.now()});await sleep(1200);await instalar();};
  const shot=async(nome,full)=>{const s=await ev('Page.captureScreenshot',{format:'png',captureBeyondViewport:!!full});fs.writeFileSync(path.join(PREV,nome),Buffer.from(s.data,'base64'));};
  await ev('Runtime.enable');await ev('Page.enable');

  // pastas reais (OPFS): Receitas, Riscos, Antiga. O seletor devolve a pasta indicada em window.__escolher.
  const instalar=async()=>E(`(async function(){
    var root=await navigator.storage.getDirectory();
    window.__dirs={Receitas:await root.getDirectoryHandle('Receitas',{create:true}),Riscos:await root.getDirectoryHandle('Riscos',{create:true}),Antiga:await root.getDirectoryHandle('Antiga',{create:true}),Encaminhamentos:await root.getDirectoryHandle('Encaminhamentos',{create:true})};
    window.__pickerCalls=[];
    window.showDirectoryPicker=async function(o){ window.__pickerCalls.push(o&&o.id); if(window.__cancelarPicker) throw new DOMException('cancelado','AbortError'); return window.__dirs[window.__escolher]; };
    window.__ultimoDownload=null;
    var orig=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=function(){ if(this.download) window.__ultimoDownload=this.download; return orig.call(this); };
    window.__printed=0; window.print=function(){ window.__printed++; };
    return true;})()`);
  const limparDirs=()=>E(`(async function(){var root=await navigator.storage.getDirectory();for await (var e of root.values()){await root.removeEntry(e.name,{recursive:true});}await new Promise(r=>{var q=indexedDB.deleteDatabase('documentos-config');q.onsuccess=q.onerror=q.onblocked=()=>r();});return true;})()`);
  const listar=d=>E(`(async function(){var out=[];for await (var e of window.__dirs[${JSON.stringify(d)}].values()){var f=await e.getFile();var t='';try{t=await f.text();}catch(x){}out.push(e.name);}return out.sort();})()`);
  const tam=async(d,n)=>E(`(async function(){try{var f=await (await window.__dirs[${JSON.stringify(d)}].getFileHandle(${JSON.stringify(n)})).getFile();return f.size;}catch(e){return -1;}})()`);
  const escrever=async(d,n,txt)=>E(`(async function(){var fh=await window.__dirs[${JSON.stringify(d)}].getFileHandle(${JSON.stringify(n)},{create:true});var w=await fh.createWritable();await w.write(${JSON.stringify(txt)});await w.close();})()`);
  const escolher=async(nome)=>{await E(`window.__escolher=${JSON.stringify(nome)}`);await E(`document.getElementById('bpasta').click()`);await sleep(300);};
  const salvar=async()=>{await E(`document.getElementById('bdocx').click()`);await sleep(400);};
  const dlgAberto=async()=>!(await E(`document.getElementById('dlg-existe').hidden`));
  const resp=async(b)=>{await E(`document.getElementById('${b}').click()`);await sleep(400);};
  const rotulo=()=>E(`document.getElementById('pasta-rotulo').textContent+' '+document.getElementById('pasta-nome').textContent+' | '+document.getElementById('bpasta').textContent`);
  const porNome=async(n)=>E(`(function(){var ps=[...document.querySelectorAll('#editor p')];var p=ps.find(p=>/^NOME:/.test(p.textContent));p.textContent='NOME: '+${JSON.stringify(n)};p.dispatchEvent(new Event('input',{bubbles:true}));})()`);

  await ev('Page.navigate',{url:URL0});await sleep(1200);
  await limparDirs();
  await ir();

  console.log('# 1. pasta por tela');
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(150);
  ok((await rotulo()).startsWith('Pasta da receita: nenhuma'),'Receituários mostra "Pasta da receita": '+await rotulo());
  await escolher('Receitas');
  ok((await rotulo())==='Pasta da receita: Receitas | Trocar pasta','receita com pasta Receitas: '+await rotulo());
  ok((await E(`window.__pickerCalls.join()`))==='dp-congon-receita','seletor usa id próprio da receita (e do local): '+await E(`window.__pickerCalls.join()`));
  await E(`ReceituarioUI.setAba('atendimentos')`);await E(`ReceituarioUI.setTipo('risco-cirurgico-f')`);await sleep(200);
  ok((await rotulo()).startsWith('Pasta do risco cirúrgico: nenhuma'),'risco cirúrgico tem rótulo próprio e não herda a pasta da receita: '+await rotulo());
  await escolher('Riscos');
  ok((await rotulo())==='Pasta do risco cirúrgico: Riscos | Trocar pasta','risco com pasta Riscos: '+await rotulo());
  await E(`ReceituarioUI.setTipo('consulta-m')`);await sleep(200);
  ok((await rotulo()).startsWith('Pasta dos atendimentos: nenhuma'),'consulta (mesma aba) não usa a pasta do risco: '+await rotulo());
  await E(`ReceituarioUI.setTipo('risco-cirurgico-m')`);await sleep(200);
  ok((await rotulo())==='Pasta do risco cirúrgico: Riscos | Trocar pasta','risco masculino usa a pasta do risco: '+await rotulo());
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(200);
  ok((await rotulo())==='Pasta da receita: Receitas | Trocar pasta','voltando à receita, continua Receitas: '+await rotulo());
  await E(`ReceituarioUI.setAba('encaminhamentos')`);await sleep(200);
  ok((await rotulo()).startsWith('Pasta dos encaminhamentos: nenhuma'),'encaminhamentos com pasta própria: '+await rotulo());
  await shot('t141-encaminhamentos-desktop.png',true);

  console.log('# 2. salvar receita: substituir / salvar como novo / cancelar');
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(150);
  await porNome('P. EXEMPLO');await sleep(100);
  await salvar();
  ok(!(await dlgAberto()),'primeira gravação não pergunta');
  ok(JSON.stringify(await listar('Receitas'))==='["P. EXEMPLO.docx"]','receita salva na pasta da receita: '+JSON.stringify(await listar('Receitas')));
  const tam1=await tam('Receitas','P. EXEMPLO.docx');
  // marca o arquivo existente para conferir se foi sobrescrito
  await escrever('Receitas','P. EXEMPLO.docx','CONTEUDO ANTIGO');
  await E(`(function(){var p=[...document.querySelectorAll('#editor p')].find(p=>/LOSARTANA|USO ORAL/.test(p.textContent));})()`);
  await salvar();
  ok(await dlgAberto(),'salvar de novo com mesmo nome abre o diálogo');
  ok((await E(`document.getElementById('dlg-nome').textContent`))==='P. EXEMPLO.docx' && (await E(`document.getElementById('dlg-pasta').textContent`))==='Receitas','diálogo mostra nome e pasta');
  ok(/P\. EXEMPLO \(2\)\.docx/.test(await E(`document.getElementById('dlg-novo-nome').textContent`)),'diálogo informa o nome do "novo": '+await E(`document.getElementById('dlg-novo-nome').textContent`));
  ok((await E(`document.activeElement.id`))==='dlg-substituir','foco inicial em Substituir');
  await shot('t141-dialogo-substituir-desktop.png',false);
  await resp('dlg-cancelar');
  ok(!(await dlgAberto()),'Cancelar fecha');
  ok(JSON.stringify(await listar('Receitas'))==='["P. EXEMPLO.docx"]' && (await E(`(async()=>await (await (await window.__dirs.Receitas.getFileHandle('P. EXEMPLO.docx')).getFile()).text())()`))==='CONTEUDO ANTIGO','Cancelar não grava nada');
  ok((await E(`document.getElementById('msg').textContent`))==='Salvamento cancelado.','mensagem de cancelado');
  await salvar(); await resp('dlg-substituir');
  let L=await listar('Receitas');
  ok(JSON.stringify(L)==='["P. EXEMPLO.docx"]','Substituir: fica um arquivo só: '+JSON.stringify(L));
  ok((await tam('Receitas','P. EXEMPLO.docx'))===tam1,'Substituir: conteúdo antigo trocado pelo novo ('+(await tam('Receitas','P. EXEMPLO.docx'))+' bytes, esperado '+tam1+')');
  ok((await E(`document.getElementById('msg').textContent`))==='Salvo em Receitas: P. EXEMPLO.docx','mensagem de salvo');
  await salvar(); await resp('dlg-novo');
  L=await listar('Receitas');
  ok(JSON.stringify(L)==='["P. EXEMPLO (2).docx","P. EXEMPLO.docx"]','Salvar como novo: "P. EXEMPLO (2).docx": '+JSON.stringify(L));
  await salvar();
  ok((await E(`document.getElementById('dlg-novo-nome').textContent`)).includes('(3)'),'próximo novo seria (3): '+await E(`document.getElementById('dlg-novo-nome').textContent`));
  await E(`document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`);await sleep(200);
  ok(!(await dlgAberto()) && JSON.stringify(await listar('Receitas'))===JSON.stringify(L),'Esc = Cancelar');

  console.log('# 3. risco cirúrgico vai para a pasta do risco');
  await E(`ReceituarioUI.setAba('atendimentos')`);await E(`ReceituarioUI.setTipo('risco-cirurgico-f')`);await sleep(200);
  const nomeR=await E(`ReceituarioUI.nomeArquivo()`);
  await salvar();
  ok(JSON.stringify(await listar('Riscos'))===JSON.stringify([nomeR]),'risco salvo em Riscos: '+JSON.stringify(await listar('Riscos')));
  ok((await listar('Receitas')).length===2,'pasta da receita não recebeu o risco');
  await escrever('Riscos',nomeR,'ANTIGO RISCO');
  await salvar(); ok(await dlgAberto(),'risco repetido também pergunta');
  await shot('t141-dialogo-risco-desktop.png',false);
  await resp('dlg-substituir');
  ok(JSON.stringify(await listar('Riscos'))===JSON.stringify([nomeR]) && (await tam('Riscos',nomeR))!==12,'risco substituído, um arquivo só');

  console.log('# 4. persistência e permissão');
  await ev('Page.reload',{ignoreCache:true});await sleep(1500);await instalar();
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(400);
  ok((await rotulo())==='Pasta da receita: Receitas | Trocar pasta','após recarregar, pasta da receita mantida: '+await rotulo());
  await E(`ReceituarioUI.setAba('atendimentos')`);await E(`ReceituarioUI.setTipo('risco-cirurgico-f')`);await sleep(300);
  ok((await rotulo())==='Pasta do risco cirúrgico: Riscos | Trocar pasta','após recarregar, pasta do risco mantida: '+await rotulo());
  const keys=await E(`new Promise(r=>{var q=indexedDB.open('documentos-config',1);q.onsuccess=()=>{var g=q.result.transaction('config').objectStore('config').getAllKeys();g.onsuccess=()=>r(g.result.join());};})`);
  ok(keys.split(',').every(k=>/^pasta(:[a-z-]+){1,2}$/.test(k)) && keys.split(',').includes('pasta:congonhal:receita'),'IndexedDB só com handles de pasta, por local e tela: '+keys);
  ok((await E(`Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k=>!/^documentos-(logado|local-sessao|ultimo-local|sessao-persistente)$/.test(k)).length+'/'+document.cookie`))==='0/','storage só com login/local; sem cookies');
  // permissão "prompt": deve pedir de novo ao salvar
  await E(`window.__pediu=0;FileSystemHandle.prototype.queryPermission=async function(){return 'prompt';};FileSystemHandle.prototype.requestPermission=async function(){window.__pediu++;return 'granted';};`);
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(200);
  await salvar();
  ok((await E(`window.__pediu`))>=1,'permissão pedida de novo quando necessário');
  if(await dlgAberto()) await resp('dlg-substituir');
  // permissão negada → download
  await E(`FileSystemHandle.prototype.requestPermission=async function(){return 'denied';};window.__ultimoDownload=null;`);
  const antesNeg=JSON.stringify(await listar('Receitas'));
  await salvar();
  console.log('   debug negada: download=',await E(`window.__ultimoDownload`),' dlg=',await dlgAberto(),' msg=',await E(`document.getElementById('msg').textContent`),' antes=',antesNeg,' depois=',JSON.stringify(await listar('Receitas')),' supports=',await E(`typeof FileSystemHandle.prototype.queryPermission`));
  ok(/\.docx$/.test(await E(`window.__ultimoDownload`)||'') && !(await dlgAberto()) && JSON.stringify(await listar('Receitas'))===antesNeg,'permissão negada → download normal, sem diálogo e sem gravar na pasta');
  await E(`delete FileSystemHandle.prototype.queryPermission;delete FileSystemHandle.prototype.requestPermission;`);
  await ev('Page.reload',{ignoreCache:true});await sleep(1500);await instalar();

  console.log('# 5. pasta única antiga (chave "pasta") passa a valer em Congonhal (t153)');
  await E(`(async function(){var h=window.__dirs.Antiga;await new Promise((res,rej)=>{var q=indexedDB.open('documentos-config',1);q.onsuccess=()=>{var tx=q.result.transaction('config','readwrite');tx.objectStore('config').put(h,'pasta');tx.oncomplete=res;tx.onerror=rej;};});})()`);
  await ev('Page.reload',{ignoreCache:true});await sleep(1500);await instalar();
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(400);
  let rr=await rotulo();
  ok(rr==='Pasta da receita: Receitas | Trocar pasta','pasta própria da receita prevalece sobre a antiga: '+rr);
  await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(300);
  rr=await rotulo();
  // t153: a pasta única antiga passa a valer para Congonhal e vira a pasta da tela nesse local
  ok(rr==='Pasta das prescrições padrão: Antiga | Trocar pasta','tela sem pasta própria em Congonhal usa a antiga (migrada): '+rr);

  console.log('# 6. Imprimir selecionados (prescrições padrão)');
  const pdfTexto=async(nome)=>{await ev('Emulation.setEmulatedMedia',{media:'print'});const pdf=await ev('Page.printToPDF',{printBackground:true,preferCSSPageSize:true});await ev('Emulation.setEmulatedMedia',{media:''});const f='/tmp/t141-'+nome+'.pdf';fs.writeFileSync(f,Buffer.from(pdf.data,'base64'));return {n:+execSync('pdfinfo '+f).toString().match(/Pages:\s+(\d+)/)[1],t:execSync('pdftotext -layout '+f+' -').toString()};};
  await E(`ReceituarioUI.limpar()`);
  await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(250);
  await E(`window.__printed=0;document.getElementById('bimp-sel').click()`);await sleep(250);
  let pr=await E(`window.__printed`), cls=await E(`document.body.className`);
  ok(pr===1 && /imprimindo-varios/.test(cls),'prescrições, nada marcado: imprime o documento da tela (antes: só "Marque pelo menos um exame.") printed='+pr);
  let pp=await pdfTexto('presc-nada-marcado');
  ok(pp.n===1 && /COLECALCIFEROL/.test(pp.t),'PDF com a prescrição da tela, 1 página: '+pp.n);
  await E(`window.dispatchEvent(new Event('afterprint'))`);
  // escolhe Noripurum no TIPO sem marcar
  await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(200);
  await E(`document.getElementById('tipo').value='noripurum';document.getElementById('tipo').dispatchEvent(new Event('change'))`);await sleep(200);
  await E(`window.__printed=0;document.getElementById('bimp-sel').click()`);await sleep(250);
  pp=await pdfTexto('presc-tipo-noripurum');
  ok((await E(`window.__printed`))===1 && pp.n===1 && /NORIPURUM/.test(pp.t),'Noripurum escolhido no TIPO, nada marcado: imprime Noripurum');
  await E(`window.dispatchEvent(new Event('afterprint'))`);
  // marcados: continua igual
  await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(200);
  await E(`document.querySelector('#lista-check input[value=vitd-b12-mg]').click()`);await sleep(100);
  await E(`document.querySelector('#lista-check input[value=noripurum]').click()`);await sleep(150);
  await E(`window.__printed=0;document.getElementById('bimp-sel').click()`);await sleep(250);
  pp=await pdfTexto('presc-2-marcadas');
  ok((await E(`window.__printed`))===1 && pp.n===2 && /NORIPURUM/.test(pp.t) && /COLECALCIFEROL/.test(pp.t),'2 marcadas: 2 páginas como antes');
  await E(`window.dispatchEvent(new Event('afterprint'))`);
  // marcou e desmarcou tudo → tela em branco → aviso
  await E(`document.querySelector('#lista-check input[value=vitd-b12-mg]').click()`);await sleep(100);
  await E(`document.querySelector('#lista-check input[value=noripurum]').click()`);await sleep(150);
  await E(`window.__printed=0;document.getElementById('bimp-sel').click()`);await sleep(250);
  ok((await E(`window.__printed`))===0 && (await E(`document.getElementById('msg').textContent`))==='Marque pelo menos uma prescrição.','tudo desmarcado (tela em branco): avisa e não imprime');
  // Baixar selecionados sem marcação também usa o da tela
  await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(200);
  const antesB=await listar('Antiga');
  await E(`window.__ultimoDownload=null;document.getElementById('bdl-sel').click()`);await sleep(500);
  const depB=await listar('Antiga');
  ok(/^prescricoes-selecionadas-/.test(await E(`window.__ultimoDownload`)||'') || depB.some(n=>/^prescricoes-selecionadas-/.test(n)&&!antesB.includes(n)),'Baixar selecionados sem marcação baixa a prescrição da tela: '+await E(`window.__ultimoDownload`));
  // exames: nada marcado
  await E(`ReceituarioUI.limpar()`);await E(`ReceituarioUI.setAba('exames')`);await sleep(200);
  await E(`window.__printed=0;document.getElementById('bimp-sel').click()`);await sleep(250);
  pp=await pdfTexto('exames-nada-marcado');
  ok((await E(`window.__printed`))===1 && pp.n===1,'exames, nada marcado: imprime o exame da tela');
  await E(`window.dispatchEvent(new Event('afterprint'))`);

  console.log('# 7. aba Encaminhamentos');
  await E(`ReceituarioUI.limpar()`);
  ok((await E(`[...document.querySelectorAll('#abas button')].map(b=>b.textContent).join('|')`))==='Conversão|Exames|Atendimentos|Receituários|Prescrições padrão|Encaminhamentos|Escore Prevent','aba Encaminhamentos presente (+ Escore Prevent, t165)');
  await E(`document.getElementById('aba-encaminhamentos').click()`);await sleep(250);
  ok(await E(`!document.getElementById('tipo-wrap').classList.contains('oculto') && document.querySelector('#tipo-wrap label').textContent==='Especialidade'`),'seletor "Especialidade" visível');
  const folhaE=await E(`document.getElementById('editor').innerText`);
  ok(/ENCAMINHAMENTO/.test(folhaE) && /EXEMPLO — TEXTO DO ENCAMINHAMENTO A DEFINIR/.test(folhaE),'folha com exemplo marcado: '+JSON.stringify(folhaE));
  ok(/exemplo/i.test(await E(`document.getElementById('tipo').selectedOptions[0].textContent`)),'especialidade marcada como exemplo');
  ok(await E(`document.getElementById('checklist').classList.contains('oculto')`),'sem checklist nessa aba');
  await porNome('P. EXEMPLO');await sleep(100);
  await E(`(function(){var p=[...document.querySelectorAll('#editor p')].find(p=>/EXEMPLO — TEXTO/.test(p.textContent));p.textContent='TEXTO EDITADO DE TESTE';p.dispatchEvent(new Event('input',{bubbles:true}));})()`);await sleep(100);
  ok(/TEXTO EDITADO DE TESTE/.test(await E(`ReceituarioUI.ler().join('|')`)),'texto do encaminhamento editável');
  ok((await E(`ReceituarioUI.nomeArquivo()`))==='ENCAMINHAMENTO - P. EXEMPLO.docx','nome do arquivo: '+await E(`ReceituarioUI.nomeArquivo()`));
  const b64=await E(`ReceituarioUI.docxB64()`);
  fs.writeFileSync('/tmp/t141-enc.docx',Buffer.from(b64,'base64'));
  const dx=execSync('unzip -p /tmp/t141-enc.docx word/document.xml').toString();
  ok(/TEXTO EDITADO DE TESTE/.test(dx) && /P\. EXEMPLO/.test(dx),'Word gerado com o texto editado');
  ok(/word\/media|image/.test(execSync('unzip -l /tmp/t141-enc.docx').toString()),'Word com timbre (imagens)');
  await escolher('Encaminhamentos');
  await salvar();
  ok(JSON.stringify(await listar('Encaminhamentos'))==='["ENCAMINHAMENTO - P. EXEMPLO.docx"]','encaminhamento salvo na pasta própria');
  await salvar(); ok(await dlgAberto(),'encaminhamento repetido também pergunta');
  await resp('dlg-substituir');
  ok((await listar('Encaminhamentos')).length===1,'substituído, um arquivo só');
  await E(`window.__printed=0;document.getElementById('bprint').click()`);
  ok((await E(`window.__printed`))===1,'Imprimir funciona na aba');
  pp=await pdfTexto('encaminhamento');
  ok(pp.n===1 && /TEXTO EDITADO DE TESTE/.test(pp.t),'PDF do encaminhamento');
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(150);await E(`ReceituarioUI.setAba('encaminhamentos')`);await sleep(150);
  ok(/TEXTO EDITADO DE TESTE/.test(await E(`document.getElementById('editor').innerText`)),'texto mantido ao trocar de aba (sessão)');
  await shot('t141-encaminhamentos-desktop-editado.png',true);

  console.log('# 8. celular 390px');
  await ev('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await ir(); await limparDirs(); await ir();
  const semRolagem=async(t)=>{const m=await E(`({sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})`);ok(m.sw<=m.cw+1,t+' sem rolagem horizontal '+JSON.stringify(m));};
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(200);
  await escolher('Receitas');
  await semRolagem('receita');
  await shot('t141-pasta-receita-mobile.png',true);
  await porNome('P. EXEMPLO');await sleep(100);
  await salvar(); await salvar();
  ok(await dlgAberto(),'celular: diálogo aparece');
  const dm=await E(`(function(){var r=document.querySelector('#dlg-existe .dlg').getBoundingClientRect();return {l:r.left,r:r.right,w:innerWidth,btns:[...document.querySelectorAll('#dlg-existe button')].map(b=>b.textContent)};})()`);
  ok(dm.l>=0 && dm.r<=dm.w && dm.btns.join('|')==='Cancelar|Salvar como novo|Substituir','celular: diálogo cabe na tela '+JSON.stringify(dm));
  await shot('t141-dialogo-substituir-mobile.png',false);
  await resp('dlg-substituir');
  ok((await listar('Receitas')).length===1,'celular: substituir deixa um arquivo');
  await E(`ReceituarioUI.setAba('atendimentos')`);await E(`ReceituarioUI.setTipo('risco-cirurgico-m')`);await sleep(250);
  await escolher('Riscos');
  ok((await rotulo())==='Pasta do risco cirúrgico: Riscos | Trocar pasta','celular: pasta do risco');
  await semRolagem('risco');
  await shot('t141-pasta-risco-mobile.png',true);
  await E(`ReceituarioUI.setAba('encaminhamentos')`);await sleep(250);
  await semRolagem('encaminhamentos');
  await shot('t141-encaminhamentos-mobile.png',true);
  await E(`ReceituarioUI.setAba('prescricoes')`);await sleep(250);
  await E(`window.__printed=0;document.getElementById('bimp-sel').click()`);await sleep(250);
  ok((await E(`window.__printed`))===1,'celular: Imprimir selecionados sem marcação imprime');
  await E(`window.dispatchEvent(new Event('afterprint'))`);
  await semRolagem('prescrições');

  console.log('# 9. desktop: prévias das pastas');
  await ev('Emulation.clearDeviceMetricsOverride');
  await ir();
  await E(`ReceituarioUI.setAba('receituarios')`);await sleep(300);
  await shot('t141-pasta-receita-desktop.png',false);
  await E(`ReceituarioUI.setAba('atendimentos')`);await E(`ReceituarioUI.setTipo('risco-cirurgico-f')`);await sleep(300);
  await shot('t141-pasta-risco-desktop.png',false);
  await E(`ReceituarioUI.setAba('encaminhamentos')`);await sleep(300);
  await shot('t141-encaminhamentos-desktop.png',false);

  console.log('# 10. navegador sem seletor de pasta (download comum)');
  await E(`window.showDirectoryPicker=undefined;`);
  // a checagem é typeof === 'function'; definir undefined mantém a função? então removemos:
  await ev('Page.addScriptToEvaluateOnNewDocument',{source:'try{delete window.showDirectoryPicker;delete Window.prototype.showDirectoryPicker;}catch(e){} try{Object.defineProperty(window,\'showDirectoryPicker\',{value:undefined,configurable:true});}catch(e){}'});
  await ir();
  ok(!(await E(`typeof window.showDirectoryPicker==='function'`)),'sem File System Access API');
  ok(!(await E(`document.getElementById('pasta-wrap').style.display!=='none'`)),'botão de pasta escondido');
  await E(`ReceituarioUI.setAba('receituarios')`);await porNome('P. EXEMPLO');await E(`window.__ultimoDownload=null`);
  await salvar();
  ok((await E(`window.__ultimoDownload`))==='P. EXEMPLO.docx' && !(await dlgAberto()),'download comum continua funcionando');

  ok(erros.length===0,'sem erros de JavaScript '+erros.join(' / '));
  console.log(`\nt141: ${oks} ok, ${falhas} falha(s)`);
  process.exitCode=falhas?1:0;
 }catch(e){console.error('ERRO',e);process.exitCode=1;}
 finally{chrome.kill('SIGKILL');srv.close();}
})();
