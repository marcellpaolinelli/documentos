#!/usr/bin/env node
'use strict';
/* t232 — Pronto Atendimento reformulado (só este local):
   receituário com "USO ORAL:" (nunca "USO ORAL CONTÍNUO:"), sem a aba Escore Prevent, Prescrições padrão sem as vitaminas,
   modelos do PA transcritos das medicações mais usadas e agrupados por diagnóstico, atendimentos padrão sem
   ATIVIDADE FÍSICA / HISTÓRIA FAMILIAR e com ALERGIAS, logo do Hospital das Clínicas Samuel Libânio no lugar da logo
   (e do endereço) de Congonhal. Outros locais inalterados. SHA do transcritor-logica.js inalterado.
   Uso: node test/t232-pronto-atendimento.test.js [urlBase]   (padrão: prévia previas/t232-pronto-atendimento/)
   Dados fictícios apenas (P. EXEMPLO). */
const http=require('http'),{spawn,execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const LOGIN=require('./login-t147.js');
const SITE_DIR=path.join(__dirname,'..');
const PREV=path.join(SITE_DIR,'previas','t248-pa-acordeao'); // t248 (sobre a t245)
  fs.mkdirSync(PREV,{recursive:true});
const BASE=process.argv[2]||null;
const PORT=+(process.env.T232_CDP||9732), SP=+(process.env.T232_HTTP||9132);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let falhas=0, oks=0;
const ok=(c,m)=>{ if(c){oks++;console.log('  ok  '+m);} else {falhas++;console.log('  FALHA  '+m);} };
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png','.wasm':'application/wasm'};
const srv=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://x').pathname);if(p==='/documentos'||p==='/documentos/')p='/documentos/index.html';const f=path.join(PREV,p.replace('/documentos/',''));if(!f.startsWith(PREV)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end();}res.writeHead(200,{'Cache-Control':'no-store','Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
const LOCAIS=['congonhal','integra','imesp','mais-saude','pronto-atendimento'];
const BLOCOS=JSON.parse(fs.readFileSync(path.join(SITE_DIR,'t232-trabalho','blocos.json'),'utf8'));

(async()=>{
  const tl=sha(fs.readFileSync(path.join(SITE_DIR,'src','transcritor-logica.js')));
  ok(tl==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','src/transcritor-logica.js SHA-256 inalterado ('+tl.slice(0,12)+'…)');
  const logoPA=sha(fs.readFileSync(path.join(SITE_DIR,'..','assets-pa','logo-hc-samuel-libanio.png')));
  const logoCong=sha(fs.readFileSync(path.join(SITE_DIR,'..','assets','logo.png')));
  const endCong=sha(fs.readFileSync(path.join(SITE_DIR,'..','assets','endereco.jpg')));
  if(!BASE){
    const sw=fs.readFileSync(path.join(PREV,'sw.js'),'utf8');
    ok(/CACHE = 'documentos-v28'/.test(sw),'prévia: sw.js com cache documentos-v28');
  }
  if(!BASE) await new Promise(r=>srv.listen(SP,'127.0.0.1',r));
  const URL0=BASE||('http://127.0.0.1:'+SP+'/documentos/');
  const chrome=spawn('google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/t232-'+Date.now(),'--window-size=1400,1000','--no-first-run','about:blank'],{stdio:'ignore'});
  try{
    let list;for(let i=0;i<50;i++){try{list=await (await fetch('http://127.0.0.1:'+PORT+'/json/list')).json();break;}catch(e){await sleep(200);}}
    const ws=new WebSocket(list.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
    let id=0;const pend=new Map();const erros=[];
    ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id&&pend.has(d.id)){pend.get(d.id)(d);pend.delete(d.id);} if(d.method==='Runtime.exceptionThrown') erros.push(JSON.stringify(d.params).slice(0,300)); if(d.method==='Runtime.consoleAPICalled'&&d.params.type==='error') erros.push('console.error '+JSON.stringify(d.params.args).slice(0,200));};
    const ev=(method,params)=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params:params||{}}));}).then(d=>{if(d.error)throw new Error(JSON.stringify(d.error));return d.result;});
    const E=async x=>{const r=await ev('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error((r.exceptionDetails.exception&&r.exceptionDetails.exception.description)||JSON.stringify(r.exceptionDetails));return r.result.value;};
    await ev('Page.enable'); await ev('Runtime.enable');
    await ev('Browser.grantPermissions',{origin:new URL(URL0).origin,permissions:['clipboardReadWrite','clipboardSanitizedWrite']}).catch(()=>{});
    await ev('Emulation.setDeviceMetricsOverride',{width:1400,height:1000,deviceScaleFactor:1,mobile:false});
    await ev('Page.navigate',{url:URL0}); await sleep(1200);
    await LOGIN.entrar(E); await sleep(400);
    const trocar=async(local)=>{ await E('document.getElementById("local-pill").click()');await sleep(150); await E('document.querySelector(\'#local-menu button[data-local-opt="'+local+'"]\').click()');await sleep(500); };
    const aba=async(a)=>{ await E('(function(){var b=document.getElementById("aba-'+a+'"); if(b) b.click();})()'); await sleep(350); };
    const tipo=async(t)=>{ await E('ReceituarioUI.setTipo('+JSON.stringify(t)+')'); await sleep(300); };
    const editor=()=>E('document.getElementById("editor").innerText');
    const linhasEditor=()=>E('[...document.querySelectorAll("#editor p")].map(p=>p.textContent.replace(/\\u00a0/g," "))');
    const abasVis=()=>E('[...document.querySelectorAll("#abas button")].filter(b=>!b.hidden&&getComputedStyle(b).display!=="none").map(b=>b.textContent.trim())');
    const shot=async(nome,full)=>{ const r=await ev('Page.captureScreenshot',{format:'png',captureBeyondViewport:!!full}); fs.writeFileSync(path.join(PREV,nome),Buffer.from(r.data,'base64')); };
    const docxMidia=async()=>{
      await E('(function(){window.__dl=null;if(!window.__dlHook){window.__dlHook=1;var orig=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download&&this.href.startsWith("blob:")){var h=this.href,self=this;fetch(h).then(function(r){return r.arrayBuffer();}).then(function(b){var u=new Uint8Array(b),s="";for(var i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);window.__dl={nome:self.download,b64:btoa(s)};});}return orig.call(this);};}})()');
      await E('document.getElementById("bdocx").click()');
      for(let i=0;i<40;i++){ if(await E('!!window.__dl')) break; await sleep(120); }
      const d=JSON.parse(await E('JSON.stringify(window.__dl)'));
      if(!d) return null;
      const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'t232-'));
      fs.writeFileSync(path.join(tmp,'a.docx'),Buffer.from(d.b64,'base64'));
      execFileSync('unzip',['-o','-q',path.join(tmp,'a.docx'),'-d',path.join(tmp,'x')]);
      const md=path.join(tmp,'x','word','media');
      const midias=fs.existsSync(md)?fs.readdirSync(md).map(f=>sha(fs.readFileSync(path.join(md,f)))):[];
      const hdr=fs.existsSync(path.join(tmp,'x','word','header1.xml'))?fs.readFileSync(path.join(tmp,'x','word','header1.xml'),'utf8'):'';
      const doc=fs.readFileSync(path.join(tmp,'x','word','document.xml'),'utf8');
      const txt=[...doc.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(m=>m[1]).join('\n');
      return {midias,hdr,doc,txt};
    };
    const shaB64=async expr=>E('(async function(){var ia='+expr+'; var m=String(ia).match(/base64,([^"\')]+)/); if(!m) return "sem"; var bin=atob(m[1]),u=new Uint8Array(bin.length); for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i); var h=await crypto.subtle.digest("SHA-256",u); return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,"0")).join("");})()');

    // ===== t245: ajustes do Pronto Atendimento =====
    {
      const por=(linhas)=>E('ReceituarioUI.preencher('+JSON.stringify(linhas)+')');
      const subs=(ls)=>ls.map(l=>String(l).replace(/\u00a0/g,' ').trim()).filter(l=>/^USO\s+SUBCUT/i.test(l));
      const copiar=async()=>{ await E('window.__clip=null'); await E('document.getElementById("bcopy").click()'); await sleep(600); let c=await E('window.__clip||""'); if(!c) c=await E('navigator.clipboard.readText().catch(function(e){return "ERRO "+e;})'); return c; };
      const impressao=async()=>{ await ev('Emulation.setEmulatedMedia',{media:'print'}); await E('window.dispatchEvent(new Event("beforeprint"))'); await sleep(200); const t=await E('[...document.querySelectorAll("#page p, #pilha p")].map(p=>p.textContent).join(String.fromCharCode(10))'); await ev('Emulation.setEmulatedMedia',{media:''}); return t; };
      const casos=[
        {nome:'"USO SUBCUTÂNEO:" escrito', linhas:['NOME: P. EXEMPLO','','USO ORAL:','','-LOSARTANA 50MG','TOMAR 01 COMPRIMIDO PELA MANHÃ','','USO SUBCUTÂNEO:','','INSULINA NPH 0-0-10'], esp:'USO SUBCUTÂNEO:'},
        {nome:'"USO SUBCUTÂNEO CONTÍNUO:" escrito', linhas:['NOME: P. EXEMPLO','','USO ORAL:','','-LOSARTANA 50MG','TOMAR 01 COMPRIMIDO PELA MANHÃ','','USO SUBCUTÂNEO CONTÍNUO:','','INSULINA NPH 0-0-10'], esp:'USO SUBCUTÂNEO CONTÍNUO:'},
        {nome:'sem cabeçalho subcutâneo', linhas:['NOME: P. EXEMPLO','','USO ORAL:','','-LOSARTANA 50MG','TOMAR 01 COMPRIMIDO PELA MANHÃ','','INSULINA NPH 0-0-10'], esp:null},
      ];
      globalThis.__t245={por,subs,copiar,impressao,casos};
    }

    const conferirSubcutaneoPA=async()=>{
      const {por,subs,copiar,impressao,casos}=globalThis.__t245;
      for(const c of casos){
        await aba('receituarios'); await tipo('receita');
        await por(c.linhas); await sleep(250);
        await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
        let ls=await linhasEditor();
        const tela=subs(ls);
        ok(JSON.stringify(tela)===JSON.stringify(c.esp?[c.esp]:[]) && ls.some(l=>/APLICAR/.test(l)) && ls.some(l=>l.trim()==='USO ORAL:'),'PA insulina, '+c.nome+': tela após "Posologia escrita" → '+JSON.stringify(tela)+' | '+JSON.stringify(ls));
        const clip=await copiar();
        ok(JSON.stringify(subs(clip.split('\n')))===JSON.stringify(c.esp?[c.esp]:[]) && /USO ORAL:/.test(clip) && !/USO ORAL CONTÍNUO/.test(clip),'PA insulina, '+c.nome+': Copiar → '+JSON.stringify(subs(clip.split('\n'))));
        const dx=await docxMidia();
        ok(dx && JSON.stringify(subs(dx.txt.split('\n')))===JSON.stringify(c.esp?[c.esp]:[]),'PA insulina, '+c.nome+': Word → '+JSON.stringify(dx?subs(dx.txt.split('\n')):null));
        const imp=await impressao();
        ok(JSON.stringify(subs(imp.split('\n')))===JSON.stringify(c.esp?[c.esp]:[]),'PA insulina, '+c.nome+': impressão → '+JSON.stringify(subs(imp.split('\n'))));
        // ida e volta pela forma numérica mantém o cabeçalho escrito
        await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
        await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
        ls=await linhasEditor();
        ok(JSON.stringify(subs(ls))===JSON.stringify(c.esp?[c.esp]:[]),'PA insulina, '+c.nome+': após numérica → escrita de novo → '+JSON.stringify(subs(ls))+' | '+JSON.stringify(ls));
      }
      await E('ReceituarioUI.limpar()'); await sleep(200);
    };

    for(const loc of LOCAIS){
      const pa=loc==='pronto-atendimento';
      await trocar(loc);
      ok(await E('Receituario.getLocal()')===loc, loc+': local ativo');
      // --- receituário
      await aba('receituarios'); await tipo('receita');
      await E('ReceituarioUI.limpar()'); await sleep(200);
      const ed=await editor();
      const lido=(await E('ReceituarioUI.ler()')).join('\n');
      if(pa){
        ok(/(^|\n)USO ORAL:(\n|$)/.test(ed) && !/USO ORAL CONTÍNUO/.test(ed),'PA receita mostra "USO ORAL:" e não "USO ORAL CONTÍNUO:"');
        ok(!/USO ORAL CONTÍNUO/.test(lido),'PA receita (leitura para Copiar/Word): sem "USO ORAL CONTÍNUO:"');
        await E('(function(){var ps=[...document.querySelectorAll("#editor p")];var i=ps.findIndex(p=>p.textContent.trim()==="USO ORAL:");var p=ps[i+1];p.textContent="LOSARTANA 50MG 1-0-0";p.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(200);
        await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
        const ed2=await editor();
        ok(/TOMAR/.test(ed2) && /USO ORAL:/.test(ed2) && !/USO ORAL CONTÍNUO/.test(ed2),'PA receita após "Posologia escrita": continua "USO ORAL:"');
        await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
        const ed3=await editor();
        ok(!/USO ORAL CONTÍNUO/.test(ed3),'PA receita após voltar à forma numérica: sem "USO ORAL CONTÍNUO:" ('+JSON.stringify(ed3.split('\n').filter(l=>/^USO/.test(l)))+')');
        await E('(function(){window.__clip=null; if(!window.__clipHook){window.__clipHook=1; var w=navigator.clipboard&&navigator.clipboard.write; if(w) navigator.clipboard.write=function(items){ var it=items[0]; return it.getType("text/plain").then(function(b){return b.text();}).then(function(t){window.__clip=t;}); }; var wt=navigator.clipboard&&navigator.clipboard.writeText; if(wt) navigator.clipboard.writeText=function(t){window.__clip=t; return Promise.resolve();};}})()');
        await E('document.getElementById("bcopy").click()'); await sleep(600);
        let clip=await E('window.__clip||""');
        if(!clip){ await E('window.__clip=null'); clip=await E('navigator.clipboard.readText().catch(function(e){return "ERRO "+e;})'); }
        ok(/USO ORAL:/.test(clip) && !/USO ORAL CONTÍNUO/.test(clip),'PA Copiar: "'+clip.replace(/\n/g,' | ').slice(0,90)+'"');
        // t245: cabeçalho subcutâneo livre no PA
        await conferirSubcutaneoPA();
      } else if(loc==='congonhal'||loc==='integra'){
        ok(/USO ORAL CONTÍNUO:/.test(ed), loc+' receita continua com "USO ORAL CONTÍNUO:"');
      } else {
        ok(!/USO ORAL/.test(ed), loc+' (Padrão Softclyn) receita continua sem cabeçalho USO ORAL');
      }
      // --- abas / Prevent
      const av=await abasVis();
      if(pa) ok(!av.some(a=>/Escore Prevent/.test(a)),'PA: lista de abas sem Escore Prevent ('+av.join(', ')+')');
      else ok(av.some(a=>/Escore Prevent/.test(a)),loc+': aba Escore Prevent presente');
      // --- prescrições padrão
      await aba('prescricoes');
      const chk=await E('[...document.querySelectorAll("#lista-check label span")].map(s=>s.textContent)');
      const opts=await E('[...document.querySelectorAll("#tipo option")].map(o=>o.value)');
      const idsPA=await E('Receituario.MODELOS_PA.map(m=>m.id)');
      if(pa){
        ok(!chk.some(n=>/Vitamina/.test(n)) && chk.includes('Noripurum'),'PA Prescrições padrão: sem vitaminas, com Noripurum');
        ok(new Set(opts).size===41,'PA Prescrições padrão: 41 modelos (Noripurum + modelos do PA com diagnóstico) ('+new Set(opts).size+' tipos únicos)');
        const grupos=await E('[...document.querySelectorAll("#lista-check .grupo-diag")].map(g=>g.textContent)');
        const esperado=['ALERGIA','AMIGDALITE','ANEMIA','CEFALEIA','CELULITE','CÓLICA NEFRÉTICA','COLITE','CONJUNTIVITE BACTERIANA / VIRAL / ALÉRGICA','COVID / INFLUENZA','CRISE HEMORROIDÁRIA','DENGUE','DOR OSTEOMUSCULAR','DPOC / ASMA','ESCABIOSE','GASTRITE / DRGE','GECA','HERPES ZÓSTER','ITU','IVAS','OTITE','SINUSITE']; // t248: ordem alfabética
        ok(JSON.stringify(grupos)===JSON.stringify(esperado),'PA Prescrições padrão agrupadas por diagnóstico em ordem alfabética (sem OUTROS) ('+grupos.length+' grupos)');
        ok(await E('!document.getElementById("busca-modelos").hidden'),'PA: busca de modelos visível');
        // texto exato de cada modelo
        let iguais=0; const difs=[];
        for(const mid of idsPA){
          const m=await E('(function(){var m=Receituario.MODELOS_PA.filter(x=>x.id==='+JSON.stringify(mid)+')[0];return {aba:m.aba,corpo:m.corpo,nome:m.nome};})()');
          await aba(m.aba); await tipo(mid);
          let ls=await linhasEditor();
          if(ls.length && /^NOME:/.test(ls[0])){ ls=ls.slice(1); if(ls[0]==='') ls=ls.slice(1); }
          while(ls.length && ls[ls.length-1]==='') ls.pop();
          const esp=m.corpo.slice(); while(esp.length && esp[esp.length-1]==='') esp.pop();
          if(JSON.stringify(ls)===JSON.stringify(esp)) iguais++; else difs.push(mid+' '+JSON.stringify(ls)+' ≠ '+JSON.stringify(esp));
        }
        ok(difs.length===0,'PA: '+iguais+'/'+idsPA.length+' modelos do PA com o texto exato do arquivo'+(difs.length?' — '+difs.slice(0,3).join(' || '):''));
        const pp=await E('Receituario.MODELOS_PA.filter(m=>m.id==="pa-pantoprazol-domperidona")[0].corpo[0]');
        ok(pp==='USO ORAL:','PA: bloco Pantoprazol + Domperidona com "USO ORAL:" (era "USO ORAL CONTÍNUO:")');
        const col=await E('Receituario.gruposDaAba("prescricoes").filter(g=>g.nome==="CÓLICA NEFRÉTICA")[0].modelos');
        ok(JSON.stringify(col)===JSON.stringify(['pa-terapia-expulsiva','pa-tansulosina-buscopan-toragesic','pa-buscopan']),'PA: Cólica nefrética começa por "Terapia expulsiva" e mantém os outros modelos ('+col.join(', ')+')');
        await tipo('pa-terapia-expulsiva');
        const te=(await linhasEditor()).join('\n');
        ok(te.includes(['USO ORAL:','','-TANSULOSINA 0,4 MG','TOMAR 01 COMPRIMIDO À NOITE ATÉ EXPELIR O CÁLCULO','','-ALGIE 150MG','TOMAR 01 COMPRIMIDO AO DIA POR 5 DIAS','','-BUSCOPAN COMPOSTO','TOMAR 01 COMPRIMIDO DE 8/8H SE DOR','','USO SUBLINGUAL:','','-TORAGESIC SL 10 MG','TOMAR 01 COMPRIMIDO SUBLINGUAL DE 8/8H POR ATÉ 5 DIAS'].join('\n')) && await E('Receituario.tipo("pa-terapia-expulsiva").nome')==='Terapia expulsiva','PA: "Terapia expulsiva" com o texto exato');
        await aba('prescricoes');
      } else {
        ok(chk.length===3 && /Noripurum/.test(chk.join()) && /B12/.test(chk.join()) && /Vitamina D/.test(chk.join()),loc+' Prescrições padrão: as 3 ('+chk.join(', ')+')');
        ok(!opts.some(o=>/^pa-/.test(o)),loc+': sem os modelos do PA');
        ok(await E('document.querySelectorAll("#lista-check .grupo-diag").length')===0 && await E('document.getElementById("busca-modelos").hidden'),loc+': sem agrupamento nem busca');
        const ex=await E('Receituario.tiposDaAba("exames").map(t=>t.id).concat(Receituario.tiposDaAba("atendimentos").map(t=>t.id))');
        ok(!ex.some(o=>/^pa-/.test(o)),loc+': Exames e Atendimentos sem os modelos do PA');
      }
      // --- atendimentos
      await aba('atendimentos');
      for(const t of ['consulta-m','consulta-f']){
        await tipo(t);
        const a=await editor();
        if(pa) ok(!/ATIVIDADE FÍSICA/.test(a) && !/HISTÓRIA FAMILIAR/.test(a) && /(^|\n)ALERGIAS:/.test(a) && /MEDICAMENTOS DE USO CONTÍNUO:/.test(a),'PA '+t+': sem ATIVIDADE FÍSICA / HISTÓRIA FAMILIAR, com ALERGIAS:');
        else ok(/ATIVIDADE FÍSICA/.test(a) && /HISTÓRIA FAMILIAR/.test(a) && !/(^|\n)ALERGIAS:/.test(a),loc+' '+t+': modelo inalterado (ATIVIDADE FÍSICA, HISTÓRIA FAMILIAR, sem ALERGIAS)');
      }
      // --- timbre / logo
      await aba('receituarios'); await tipo('receita');
      const l1=await shaB64('getComputedStyle(document.querySelector("#page .hdr .l1")).backgroundImage');
      const l2vis=await E('getComputedStyle(document.querySelector("#page .hdr .l2")).display!=="none"');
      const l2=await shaB64('getComputedStyle(document.querySelector("#page .hdr .l2")).backgroundImage');
      const dim=await E('(function(){var r=document.querySelector("#page .hdr .l1").getBoundingClientRect();return [r.width,r.height];})()');
      const dx=await docxMidia();
      if(pa){
        ok(l1===logoPA,'PA tela: cabeçalho com a logo do HC Samuel Libânio');
        ok(l1!==logoCong,'PA tela: sem a logo de Congonhal');
        ok(!l2vis && l2!==endCong,'PA tela: sem o endereço de Congonhal');
        ok(Math.abs(dim[0]/dim[1] - 330/210)<0.03,'PA tela: logo proporcional ('+Math.round(dim[0])+'x'+Math.round(dim[1])+' px)');
        ok(dx && dx.midias.includes(logoPA) && !dx.midias.includes(logoCong) && !dx.midias.includes(endCong),'PA Word: logo do HC, sem logo nem endereço de Congonhal');
        ok(dx && !/rId2/.test(dx.hdr),'PA Word: cabeçalho sem o desenho do endereço de Congonhal');
        ok(dx && /USO ORAL:/.test(dx.txt) && !/USO ORAL CONTÍNUO/.test(dx.txt),'PA Word: receita com "USO ORAL:"');
      } else if(loc==='congonhal'||loc==='integra'){
        ok(l1===logoCong && l2vis, loc+' tela: logo de Congonhal inalterada');
        ok(dx && dx.midias.includes(logoCong) && dx.midias.includes(endCong) && !dx.midias.includes(logoPA), loc+' Word: logo e endereço de Congonhal inalterados');
      }
    }
    // t245: outros locais continuam recebendo "USO SUBCUTÂNEO CONTÍNUO:" na insulina
    for(const loc of ['congonhal','integra']){
      await trocar(loc); await aba('receituarios'); await tipo('receita');
      await E('ReceituarioUI.preencher('+JSON.stringify(['NOME: P. EXEMPLO','','USO ORAL CONTÍNUO:','','-LOSARTANA 50MG','TOMAR 01 COMPRIMIDO PELA MANHÃ','','INSULINA NPH 0-0-10'])+')'); await sleep(250);
      await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
      const ls=await linhasEditor();
      ok(ls.some(l=>l.trim()==='USO SUBCUTÂNEO CONTÍNUO:'),loc+' insulina: continua com "USO SUBCUTÂNEO CONTÍNUO:" ('+JSON.stringify(ls.filter(l=>/^USO/.test(l.trim())))+')');
    }
    // t245: os 3 modelos sem diagnóstico não existem em lugar nenhum do PA
    {
      await trocar('pronto-atendimento');
      const ids=['pa-soro-nasal','pa-soro-ambroxol-prednisona','pa-amox500-ibuprofeno-soro'];
      const dados=await E('JSON.stringify({m:Receituario.MODELOS_PA.map(m=>m.id),g:Receituario.GRUPOS_DIAGNOSTICOS_PA.reduce((a,g)=>a.concat(g.modelos),[]),p:Receituario.tiposDaAba("prescricoes").map(t=>t.id),e:Receituario.tiposDaAba("exames").map(t=>t.id),a:Receituario.tiposDaAba("atendimentos").map(t=>t.id),o:[...document.querySelectorAll("#tipo option")].map(o=>o.value),c:[...document.querySelectorAll("#lista-check label")].map(l=>l.textContent)})');
      const d=JSON.parse(dados);
      const todos=[].concat(d.m,d.g,d.p,d.e,d.a,d.o);
      ok(!ids.some(i=>todos.includes(i)),'PA: os 3 modelos sem diagnóstico não estão nos dados nem nas listas ('+d.m.length+' modelos do PA)');
      ok(!d.c.some(n=>/^(Soro fisiológico nasal|Soro nasal \+ Ambroxol \+ Prednisona|Amoxicilina 500 \+ Ibuprofeno \+ soro nasal)$/.test(n.trim())),'PA: nomes dos 3 modelos ausentes da lista de Prescrições padrão');
      const fonte=fs.readFileSync(path.join(PREV,'index.html'),'utf8')+fs.readFileSync(path.join(SITE_DIR,'src','core.js'),'utf8');
      ok(!ids.some(i=>fonte.includes('"'+i+'"')) && !/nome: "Soro fisiológico nasal"|nome: "Soro nasal \+ Ambroxol \+ Prednisona"|nome: "Amoxicilina 500 \+ Ibuprofeno \+ soro nasal"/.test(fonte),'PA: os 3 modelos não existem no código (src/core.js e index.html da prévia)');
      const grupos=await E('Receituario.GRUPOS_DIAGNOSTICOS_PA.map(g=>g.nome)');
      ok(grupos.length===22,'PA: 22 diagnósticos mantidos ('+grupos.length+')');
      const col=await E('Receituario.gruposDaAba("prescricoes").filter(g=>g.nome==="CÓLICA NEFRÉTICA")[0].modelos');
      ok(col[0]==='pa-terapia-expulsiva','PA: Terapia expulsiva continua primeiro em Cólica nefrética');
    }
    // t245: PA somente com a logo do HCSL; nada de Congonhal em tela, Copiar, Word e impressão
    {
      await trocar('pronto-atendimento');
      const endPA=sha(fs.readFileSync(path.join(SITE_DIR,'..','assets','locais','pronto-atendimento','endereco.png')));
      const abasTipos=[['receituarios','receita'],['prescricoes','noripurum'],['exames','pa-ex-hemograma-ns1'],['atendimentos','consulta-m'],['atendimentos','pa-atend-portaria'],['encaminhamentos',null]];
      for(const [ab,tp] of abasTipos){
        await aba(ab); if(tp) await tipo(tp); await sleep(200);
        const pag=await E('(document.getElementById("page")||document.body).innerText + "\\n" + [...document.querySelectorAll("#pilha")].map(x=>x.innerText).join("\\n")');
        const lido=((await E('ReceituarioUI.ler()'))||[]).join('\n');
        await E('window.__clip=null'); await E('document.getElementById("bcopy").click()'); await sleep(600);
        let clip=await E('window.__clip||""'); if(!clip) clip=await E('navigator.clipboard.readText().catch(function(){return "";})');
        const dx=await docxMidia();
        await ev('Emulation.setEmulatedMedia',{media:'print'}); await E('window.dispatchEvent(new Event("beforeprint"))'); await sleep(150);
        const imp=await E('[...document.querySelectorAll("#page, #pilha")].map(x=>x.innerText).join("\\n")'); await ev('Emulation.setEmulatedMedia',{media:''});
        const l1=await shaB64('getComputedStyle(document.querySelector("#page .hdr .l1")).backgroundImage');
        const l2vis=await E('(function(){var e=document.querySelector("#page .hdr .l2");return !!e && getComputedStyle(e).display!=="none";})()');
        const ruim=/congonhal/i;
        ok(!ruim.test(pag) && !ruim.test(lido) && !ruim.test(clip) && !(dx && ruim.test(dx.txt)) && !ruim.test(imp),'PA '+ab+(tp?'/'+tp:'')+': sem "Congonhal" em tela, leitura, Copiar, Word e impressão');
        ok(l1===logoPA && !l2vis,'PA '+ab+(tp?'/'+tp:'')+': cabeçalho só com a logo do HCSL, sem endereço');
        if(dx) ok(dx.midias.includes(logoPA) && !dx.midias.includes(logoCong) && !dx.midias.includes(endCong) && !/rId2/.test(dx.hdr),'PA '+ab+(tp?'/'+tp:'')+': Word só com a logo do HCSL');
      }
      void endPA;
    }

    // ===== t248: logo do HCSL centralizada; diagnósticos retráteis e em ordem alfabética =====
    {
      const centro=()=>E('(function(){var p=document.querySelector("#page").getBoundingClientRect(), l=document.querySelector("#page .hdr .l1").getBoundingClientRect(); return {dp:(l.left+l.right)/2-(p.left+p.right)/2, w:l.width, h:l.height};})()');
      await trocar('pronto-atendimento'); await aba('receituarios'); await tipo('receita'); await sleep(200);
      let c=await centro();
      ok(Math.abs(c.dp)<1.5 && Math.abs(c.w/c.h-330/210)<0.03,'PA tela: logo do HCSL centralizada na folha (desvio '+c.dp.toFixed(2)+' px) e proporcional');
      await ev('Emulation.setEmulatedMedia',{media:'print'}); await E('window.dispatchEvent(new Event("beforeprint"))'); await sleep(150);
      c=await centro(); await ev('Emulation.setEmulatedMedia',{media:''});
      ok(Math.abs(c.dp)<1.5,'PA impressão: logo do HCSL centralizada (desvio '+c.dp.toFixed(2)+' px)');
      let dx=await docxMidia();
      const parLogo=dx && (dx.hdr.match(/<w:p\b[^>]*>(?:(?!<\/w:p>)[\s\S])*rId1(?:(?!<\/w:p>)[\s\S])*<\/w:p>/)||[''])[0];
      ok(!!parLogo && /<w:jc w:val="center"\/>/.test(parLogo) && !/<w:tab\/>/.test(parLogo) && /cx="1018812" cy="648335"/.test(parLogo),'PA Word: parágrafo da logo centralizado, sem tabulação, mesmo tamanho');
      for(const loc of ['congonhal','integra']){
        await trocar(loc); await aba('receituarios'); await tipo('receita'); await sleep(200);
        c=await centro(); dx=await docxMidia();
        ok(c.dp<-100 && dx && !/<w:jc w:val="center"\/>/.test(dx.hdr),loc+': logo continua à esquerda, cabeçalho do Word inalterado');
      }
      await trocar('pronto-atendimento');
      const estado=()=>E('[...document.querySelectorAll("#lista-check button.grupo-diag")].map(b=>({n:b.dataset.grupo,tag:b.tagName,exp:b.getAttribute("aria-expanded"),vis:[...document.getElementById(b.getAttribute("aria-controls")).querySelectorAll("label")].filter(l=>l.offsetParent!==null).length}))');
      for(const ab of ['prescricoes','exames']){
        await aba(ab); await sleep(200);
        const e0=await estado();
        const nomes=e0.map(g=>g.n), ord=nomes.slice().sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'}));
        ok(e0.length>0 && e0.every(g=>g.tag==='BUTTON' && g.exp==='false' && g.vis===0),'PA '+ab+': '+e0.length+' diagnósticos retráteis (button), todos recolhidos por padrão');
        ok(JSON.stringify(nomes)===JSON.stringify(ord),'PA '+ab+': diagnósticos em ordem alfabética ('+nomes.join(', ')+')');
        const og=await E('[...document.querySelectorAll("#tipo optgroup")].map(o=>o.label)');
        ok(JSON.stringify(og)===JSON.stringify(og.slice().sort((a,b)=>a.localeCompare(b,'pt-BR',{sensitivity:'base'}))),'PA '+ab+': seletor de tipo com os grupos em ordem alfabética');
      }
      await aba('prescricoes'); await sleep(200);
      const clicar=async(n)=>{ await E('document.querySelector("#lista-check button.grupo-diag[data-grupo=\''+n+'\']").click()'); await sleep(150); };
      await clicar('CÓLICA NEFRÉTICA');
      let e1=await estado(), cn=e1.find(g=>g.n==='CÓLICA NEFRÉTICA');
      ok(cn.exp==='true' && cn.vis===3 && e1.filter(g=>g.exp==='true').length===1,'PA: clicar em Cólica nefrética abre só o leque dela ('+cn.vis+' modelos)');
      const mods=await E('[...document.getElementById(document.querySelector("#lista-check button.grupo-diag[data-grupo=\'CÓLICA NEFRÉTICA\']").getAttribute("aria-controls")).querySelectorAll("label span")].map(s=>s.textContent.trim())');
      ok(mods[0]==='Terapia expulsiva','PA: dentro de Cólica nefrética a ordem é mantida ('+mods.join(', ')+')');
      await E('[...document.querySelectorAll("#lista-check label")].find(l=>l.textContent.trim()==="Terapia expulsiva").querySelector("span").click()'); await sleep(500);
      ok(await E('document.getElementById("tipo").value')==='pa-terapia-expulsiva' && /TANSULOSINA/.test(await editor()),'PA: selecionar um modelo dentro do grupo aberto continua funcionando');
      e1=await estado();
      ok(e1.find(g=>g.n==='CÓLICA NEFRÉTICA').exp==='true','PA: grupo continua aberto depois de selecionar o modelo');
      await clicar('CÓLICA NEFRÉTICA');
      e1=await estado();
      ok(e1.find(g=>g.n==='CÓLICA NEFRÉTICA').exp==='false' && e1.find(g=>g.n==='CÓLICA NEFRÉTICA').vis===0,'PA: clicar de novo recolhe');
      await E('(function(){var b=document.getElementById("busca-modelos"); b.value="azitromicina"; b.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(250);
      e1=await estado();
      ok(e1.length>0 && e1.every(g=>g.exp==='true' && g.vis>0),'PA busca "azitromicina": grupos com resultado abertos ('+e1.map(g=>g.n).join(', ')+')');
      await E('(function(){var b=document.getElementById("busca-modelos"); b.value=""; b.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(250);
      e1=await estado();
      ok(e1.length===21 && e1.every(g=>g.exp==='false'),'PA: busca limpa volta com todos recolhidos');
      for(const loc of ['congonhal','integra','imesp','mais-saude']){
        await trocar(loc); await aba('prescricoes');
        ok(await E('document.querySelectorAll("#lista-check button.grupo-diag, #lista-check .grupo-itens").length')===0,loc+': sem grupos retráteis');
      }
    }

    // Prevent aberto e troca para o PA
    await trocar('congonhal'); await aba('prevent');
    ok(await E('document.body.classList.contains("modo-prevent")'),'Congonhal: Escore Prevent abre');
    await trocar('pronto-atendimento');
    ok(!(await E('document.body.classList.contains("modo-prevent")')) && await E('document.querySelector("#abas button[aria-selected=true]").dataset.aba')!=='prevent','PA: vindo do Escore Prevent cai numa aba válida');
    // vitamina selecionada em Congonhal e troca para o PA
    await trocar('congonhal'); await aba('prescricoes'); await tipo('b12-injetavel');
    await trocar('pronto-atendimento'); await aba('prescricoes');
    ok(await E('document.getElementById("tipo").value')==='noripurum' && /NORIPURUM/.test(await editor()),'PA: tipo de prescrição oculto cai para Noripurum');
    // modelo do PA aberto e volta para Congonhal
    await tipo('pa-geca');
    await trocar('congonhal');
    ok(!/^pa-/.test(await E('document.getElementById("tipo").value')),'Congonhal após modelo do PA: cai num tipo válido ('+await E('document.getElementById("tipo").value')+')');
    await aba('receituarios'); await tipo('receita');
    ok(/USO ORAL CONTÍNUO:/.test(await editor()),'Congonhal após voltar do PA: "USO ORAL CONTÍNUO:"');
    await aba('atendimentos'); await tipo('consulta-m');
    ok(/HISTÓRIA FAMILIAR/.test(await editor()) && !/(^|\n)ALERGIAS:/.test(await editor()),'Congonhal após voltar do PA: atendimento padrão original');

    const st=JSON.parse(await E('JSON.stringify({ls:Object.keys(localStorage).sort(),ss:Object.keys(sessionStorage).sort(),ck:document.cookie})'));
    ok(st.ls.every(k=>['documentos-ultimo-local','documentos-sessao-persistente'].includes(k)),'localStorage só com as chaves permitidas ('+st.ls.join(',')+')');
    ok(st.ss.every(k=>['documentos-logado','documentos-local-sessao'].includes(k)),'sessionStorage só com as chaves permitidas ('+st.ss.join(',')+')');
    ok(!st.ck,'sem cookies');
    ok(erros.length===0,'0 erros de JS'+(erros.length?': '+erros.join(' || '):''));

    // capturas da prévia (PA, P. EXEMPLO)
    await trocar('pronto-atendimento');
    await aba('receituarios'); await tipo('receita'); await E('ReceituarioUI.limpar()'); await sleep(200);
    await E('(function(){var ps=[...document.querySelectorAll("#editor p")];ps[0].textContent="NOME: P. EXEMPLO";var i=ps.findIndex(p=>p.textContent.trim()==="USO ORAL:");ps[i+1].textContent="LOSARTANA 50MG 1-0-0";ps[i+1].dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(200);
    await E('ReceituarioUI.formatarPosologia()'); await sleep(300);
    await E('window.scrollTo(0,0)'); await shot('t232-pa-receituario-uso-oral-desktop.png');
    await shot('t232-pa-abas-sem-prevent-logo-desktop.png');
    await aba('prescricoes'); await E('window.scrollTo(0,0)'); await sleep(300); await shot('t232-pa-prescricoes-agrupadas-desktop.png');
    await tipo('pa-geca');
    await E('(function(){var p=[...document.querySelectorAll("#editor p")][0]; if(/^NOME:/.test(p.textContent)){p.textContent="NOME: P. EXEMPLO";p.dispatchEvent(new Event("input",{bubbles:true}));}})()'); await sleep(200);
    await shot('t232-pa-prescricao-geca-desktop.png');
    await aba('atendimentos'); await tipo('consulta-f'); await E('window.scrollTo(0,0)'); await sleep(200); await shot('t232-pa-atendimento-alergias-desktop.png');
    await tipo('pa-atend-portaria'); await shot('t232-pa-atendimento-portaria-desktop.png');
    await aba('exames'); await tipo('pa-ex-hemograma-ns1'); await shot('t232-pa-exames-desktop.png');
    await trocar('congonhal'); await aba('receituarios'); await tipo('receita'); await E('window.scrollTo(0,0)'); await sleep(200); await shot('t232-congonhal-inalterado-desktop.png');
  } catch(e){ falhas++; console.log('  ERRO  '+(e&&e.stack||e)); }
  finally{ chrome.kill(); srv.close(); console.log('\nt232: '+oks+' ok, '+falhas+' falha(s)'); process.exit(falhas?1:0); }
})();
