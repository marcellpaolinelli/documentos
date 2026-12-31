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
const PREV=path.join(SITE_DIR,'previas','t271-pa-sem-nome'); // t271 (sobre a t251)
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
    ok(/CACHE = 'documentos-v30'/.test(sw),'prévia: sw.js com cache documentos-v30');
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
        ok(new Set(opts).size===39,'PA Prescrições padrão: 39 modelos (Noripurum + modelos do PA; Altiva e Bio GG separado removidos, GECA Bio GG criado) ('+new Set(opts).size+' tipos únicos)');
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
        if(pa) continue; // t251: consultas saíram dos Atendimentos do PA (conferido no bloco t251)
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
      ok(grupos.length===23,'PA: 22 diagnósticos + grupo EXAMES CARDIOLOGIA ('+grupos.length+' grupos)');
      const col=await E('Receituario.gruposDaAba("prescricoes").filter(g=>g.nome==="CÓLICA NEFRÉTICA")[0].modelos');
      ok(col[0]==='pa-terapia-expulsiva','PA: Terapia expulsiva continua primeiro em Cólica nefrética');
    }
    // t245: PA somente com a logo do HCSL; nada de Congonhal em tela, Copiar, Word e impressão
    {
      await trocar('pronto-atendimento');
      const endPA=sha(fs.readFileSync(path.join(SITE_DIR,'..','assets','locais','pronto-atendimento','endereco.png')));
      const abasTipos=[['receituarios','receita'],['prescricoes','noripurum'],['exames','pa-ex-hemograma-ns1'],['atendimentos','pa-portaria'],['atendimentos','pa-atend-portaria'],['encaminhamentos',null]];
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


    // ===== t251: Exames Cardiologia, Intolerância alimentar, ordem das abas, Dengue, sem risco cirúrgico (só PA) =====
    {
      await trocar('congonhal');
      await trocar('pronto-atendimento');
      const ordemAbas=()=>E('[...document.querySelectorAll("#abas button")].filter(b=>!b.hidden&&getComputedStyle(b).display!=="none").map(b=>b.textContent.trim())');
      const abaSel=()=>E('(document.querySelector("#abas button[aria-selected=true]")||{}).textContent||""');
      let oa=await ordemAbas();
      ok(JSON.stringify(oa)===JSON.stringify(['Prescrições padrão','Exames','Atendimentos','Receituários','Encaminhamentos']),'PA: barra lateral na ordem Prescrições padrão, Exames, Atendimentos, Receituários, Encaminhamentos ('+oa.join(', ')+')');
      for(const loc of ['congonhal','integra','imesp','mais-saude']){
        await trocar(loc); oa=await ordemAbas();
        const esp=loc==='imesp'||loc==='mais-saude'?['Conversão','Exames','Atendimentos','Receituários','Prescrições padrão','Encaminhamentos','Escore Prevent']:['Exames','Atendimentos','Receituários','Prescrições padrão','Encaminhamentos','Escore Prevent'];
        ok(JSON.stringify(oa)===JSON.stringify(esp),loc+': ordem das abas inalterada ('+oa.join(', ')+')');
      }
      // --- Exames do PA
      await trocar('pronto-atendimento'); await aba('exames'); await sleep(200);
      const gruposEx=await E('[...document.querySelectorAll("#lista-check button.grupo-diag")].map(b=>b.dataset.grupo)');
      const espEx=['COVID / INFLUENZA','DENGUE','EXAMES CARDIOLOGIA','GASTRITE / DRGE','INTOLERÂNCIA ALIMENTAR'];
      ok(JSON.stringify(gruposEx)===JSON.stringify(espEx),'PA Exames: grupos em ordem alfabética com EXAMES CARDIOLOGIA e INTOLERÂNCIA ALIMENTAR ('+gruposEx.join(', ')+')');
      ok(!(await E('document.body.innerText')).includes('INTOLERÂNCIA À LACTOSE') && !(await E('[...document.querySelectorAll("#tipo optgroup")].map(o=>o.label)')).includes('INTOLERÂNCIA À LACTOSE'),'PA: "INTOLERÂNCIA À LACTOSE" não aparece mais');
      const soltos=await E('[...document.querySelectorAll("#lista-check > label span")].map(s=>s.textContent.trim())');
      const cardio=['Ecocardiograma transtorácico','USG Doppler de carótidas e vertebrais','MAPA','Holter 24h','USG de abdome total','Teste ergométrico','Polissonografia','USG Doppler de MMII','Controle de PA'];
      ok(!soltos.some(n=>cardio.includes(n)),'PA Exames: os 9 exames de cardiologia não ficam soltos fora do grupo ('+JSON.stringify(soltos)+')');
      const bc='document.querySelector(\'#lista-check button.grupo-diag[data-grupo="EXAMES CARDIOLOGIA"]\')';
      ok(await E(bc+'.getAttribute("aria-expanded")')==='false','PA Exames: EXAMES CARDIOLOGIA recolhido por padrão');
      await E(bc+'.click()'); await sleep(200);
      const dentro=await E('[...document.getElementById('+bc+'.getAttribute("aria-controls")).querySelectorAll("label")].filter(l=>l.offsetParent!==null).map(l=>l.textContent.trim())');
      ok(await E(bc+'.getAttribute("aria-expanded")')==='true' && JSON.stringify(dentro)===JSON.stringify(cardio),'PA Exames: clicar em EXAMES CARDIOLOGIA abre os 9 exames na ordem pedida ('+dentro.join(', ')+')');
      await E('[...document.getElementById('+bc+'.getAttribute("aria-controls")).querySelectorAll("label")].find(l=>l.textContent.trim()==="MAPA").querySelector("span").click()'); await sleep(400);
      const mapa=(await linhasEditor()).join('\n');
      ok(await E('document.getElementById("tipo").value')==='mapa' && /MAPA/.test(mapa) && /HD: HAS/.test(mapa),'PA: MAPA dentro do grupo gera o mesmo texto (HD: HAS)');
      await aba('exames');
      const bl='document.querySelector(\'#lista-check button.grupo-diag[data-grupo="INTOLERÂNCIA ALIMENTAR"]\')';
      await E(bl+'.click()'); await sleep(200);
      const dentroL=await E('[...document.getElementById('+bl+'.getAttribute("aria-controls")).querySelectorAll("label span")].map(s=>s.textContent.trim())');
      ok(dentroL.length===1 && /Anti-TTG/.test(dentroL[0]),'PA Exames: INTOLERÂNCIA ALIMENTAR mantém o modelo ('+dentroL.join(', ')+')');
      await aba('prescricoes');
      ok(!(await E('document.body.innerText')).includes('INTOLERÂNCIA À LACTOSE'),'PA Prescrições padrão: sem "INTOLERÂNCIA À LACTOSE"');
      // --- Atendimentos do PA
      await aba('atendimentos'); await sleep(200);
      const oats=await E('[...document.querySelectorAll("#tipo option")].map(o=>o.textContent.trim())');
      ok(oats.includes('Dengue') && !oats.includes('Atendimento portaria'),'PA Atendimentos: "Atendimento portaria" agora se chama "Dengue" ('+oats.join(', ')+')');
      ok(JSON.stringify(oats)===JSON.stringify(['Portaria','Texto livre','Dengue']),'PA Atendimentos: ordem Portaria, Texto livre, Dengue; sem Consulta (masculino)/(feminino) ('+oats.join(', ')+')');
      await trocar('congonhal'); await aba('exames'); await trocar('pronto-atendimento'); await aba('atendimentos'); await sleep(250);
      ok(await E('document.getElementById("tipo").value')==='pa-portaria','PA: abrir a aba Atendimentos abre "Portaria" por padrão ('+await E('document.getElementById("tipo").value')+')');
      const lp=(await linhasEditor()).map(l=>l.replace(/\u00a0/g,' '));
      const espP=['HISTÓRIA ATUAL:','','ANTECEDENTES PESSOAIS:','','ALERGIAS:','','MEDICAMENTOS DE USO CONTÍNUO:','','EXAME FÍSICO:','BEG, CHAA','AR: MVF, SEM RA','ACV: RCR, 2T, SEM SOPROS','EXT: SEM EDEMAS, PANTURRILHAS LIVRES','','HIPÓTESE DIAGNÓSTICA:','','CONDUTA:'];
      const lp2=lp.slice(); while(lp2.length && lp2[lp2.length-1]==='') lp2.pop();
      ok(JSON.stringify(lp2)===JSON.stringify(espP),'PA: "Portaria" com o texto exato de portaria.txt, sem NOME: (como os outros atendimentos do PA) ('+JSON.stringify(lp2)+')');
      await trocar('congonhal'); await aba('atendimentos'); await tipo('risco-cirurgico-m'); await trocar('pronto-atendimento'); await aba('atendimentos'); await sleep(250);
      ok(!/^risco-cirurgico/.test(await E('document.getElementById("tipo").value')) && !/RISCO CIR/i.test(await editor()),'PA: vindo de um risco cirúrgico cai num atendimento do PA ('+await E('document.getElementById("tipo").value')+')');
      await aba('atendimentos');
      ok(!oats.some(n=>/Risco cirúrgico/.test(n)),'PA Atendimentos: sem Risco cirúrgico feminino/masculino');
      await tipo('pa-atend-portaria');
      ok(/ATENDIMENTO PORTARIA:/.test(await editor()),'PA: modelo Dengue mantém o texto ("ATENDIMENTO PORTARIA:")');
      for(const loc of ['congonhal','integra','imesp','mais-saude']){
        await trocar(loc); await aba('atendimentos'); await sleep(200);
        const o=await E('[...document.querySelectorAll("#tipo option")].map(o=>o.textContent.trim())');
        ok(o.includes('Risco cirúrgico (feminino)') && o.includes('Risco cirúrgico (masculino)') && !o.includes('Dengue'),loc+' Atendimentos: riscos cirúrgicos continuam, sem Dengue ('+o.join(', ')+')');
        await aba('exames'); await sleep(200);
        ok(await E('document.querySelectorAll("#lista-check button.grupo-diag").length')===0 && (await E('[...document.querySelectorAll("#lista-check label span")].map(s=>s.textContent.trim())')).includes('MAPA'),loc+' Exames: exames continuam soltos, sem grupos');
      }
      // --- entrar no PA sem aba escolhida abre Prescrições padrão; com aba escolhida mantém
      await ev('Page.navigate',{url:URL0}); await sleep(1200);
      await LOGIN.entrar(E); await sleep(500);
      if(await E('Receituario.getLocal()')!=='pronto-atendimento') await trocar('pronto-atendimento');
      await sleep(300);
      ok(await E('Receituario.getLocal()')==='pronto-atendimento' && (await abaSel()).trim()==='Prescrições padrão','PA: entrar sem aba escolhida abre em Prescrições padrão ('+(await abaSel()).trim()+')');
      oa=await ordemAbas();
      ok(oa[0]==='Prescrições padrão','PA: barra lateral começa por Prescrições padrão ao entrar ('+oa.join(', ')+')');
      await aba('receituarios'); await trocar('congonhal'); await trocar('pronto-atendimento');
      ok((await abaSel()).trim()==='Receituários','PA: com aba escolhida (Receituários), entrar no PA mantém a aba ('+(await abaSel()).trim()+')');
    }


    // ===== t251b: receita única, marcadores, Altiva removida, GECA, Cefuroxima, acordeão exclusivo =====
    {
      await trocar('pronto-atendimento'); await aba('prescricoes'); await sleep(200);
      const abrirG=async g=>{ await E('document.querySelector(\'#lista-check button.grupo-diag[data-grupo="'+g+'"]\').click()'); await sleep(200); };
      const marcarG=async(g,n)=>{ await E('[...document.getElementById(document.querySelector(\'#lista-check button.grupo-diag[data-grupo="'+g+'"]\').getAttribute("aria-controls")).querySelectorAll("label")].find(l=>l.textContent.trim()==='+JSON.stringify(n)+').querySelector("input").click()'); await sleep(450); };
      const gruposE=()=>E('[...document.querySelectorAll("#lista-check button.grupo-diag")].map(b=>({n:b.dataset.grupo,exp:b.getAttribute("aria-expanded"),c:(b.querySelector(".grupo-cont")||{}).textContent||""}))');
      const pilhas=()=>E('[...document.querySelectorAll("#pilha .editor-pilha")].map(e=>[...e.querySelectorAll("p")].map(p=>p.textContent.replace(/\\u00a0/g," ")))');
      const nomesLista=await E('[...document.querySelectorAll("#lista-check label span")].map(s=>s.textContent.trim())');
      ok(!nomesLista.some(n=>/Altiva/i.test(n)) && !nomesLista.includes('Bio GG') && !(await E('Receituario.MODELOS_PA.some(m=>/altiva/i.test(m.id)||m.id==="pa-biogg")')),'PA Prescrições padrão: modelos com Altiva e o "Bio GG" separado removidos');
      await abrirG('ALERGIA');
      const alergia=await E('[...document.querySelectorAll("#lista-check .grupo-itens label span")].filter(s=>s.offsetParent).map(s=>s.textContent.trim())');
      ok(alergia.some(n=>/Bilastina/.test(n)) && !alergia.some(n=>/Altiva/i.test(n)),'PA Alergia: Bilastina + Prednisona + soro continua, sem Altiva ('+alergia.join(', ')+')');
      await abrirG('GECA');
      const geca=await E('[...document.querySelectorAll("#lista-check .grupo-itens label span")].filter(s=>s.offsetParent).map(s=>s.textContent.trim())');
      ok(JSON.stringify(geca)===JSON.stringify(['GECA Floratil','GECA Bio GG','Fly + Floratil + Buscopan','Ciprofloxacino + Metronidazol']),'PA GECA: ordem GECA Floratil, GECA Bio GG e os demais ('+geca.join(', ')+')');
      const gtxt=await E('JSON.stringify({f:Receituario.estrutura("pa-geca"),b:Receituario.estrutura("pa-geca-biogg")})').then(JSON.parse);
      const espB=gtxt.f.map((l,i)=>l==='-FLORATIL 200 MG'?'-BIO GG CÁPSULA':(gtxt.f[i-1]==='-FLORATIL 200 MG'?'TOMAR 01 CÁPSULA AO DIA POR 3 DIAS':l));
      ok(JSON.stringify(gtxt.b)===JSON.stringify(espB) && gtxt.b.includes('-BIO GG CÁPSULA'),'PA: GECA Bio GG = GECA Floratil trocando só o Floratil por Bio GG');
      await abrirG('ITU');
      const itu=await E('[...document.querySelectorAll("#lista-check .grupo-itens label span")].filter(s=>s.offsetParent).map(s=>s.textContent.trim())');
      ok(itu[0]==='Cefuroxima' && !itu.includes('ITU'),'PA ITU: modelo "ITU" agora se chama "Cefuroxima" ('+itu.join(', ')+')');
      await tipo('pa-itu');
      const cef=(await linhasEditor()).filter(l=>l.trim());
      ok(!cef.some(l=>l.trim()==='ITU:') && cef.includes('-CEFUROXIMA 250 MG'),'PA: Cefuroxima sem a linha "ITU:" ('+JSON.stringify(cef)+')');
      // marcadores
      const todos=await E('Receituario.MODELOS_PA.filter(m=>m.aba!=="atendimentos").reduce((a,m)=>a.concat(m.corpo),[])');
      ok(!todos.some(l=>/^\s*\d+\s*\)/.test(l)) && !todos.some(l=>/^-\s/.test(l)),'PA: nenhum modelo com numeração "1)" ou "- " com espaço');
      await aba('prescricoes'); await tipo('pa-cipro-metronidazol');
      const cip=(await linhasEditor());
      ok(cip.includes('-CIPROFLOXACINO 500MG') && cip.includes('-METRONIDAZOL 400MG'),'PA: Ciprofloxacino + Metronidazol com marcador "-" ('+JSON.stringify(cip.filter(l=>/CIPRO|METRO/.test(l)))+')');
      // receita única: exemplo Colite
      await aba('exames'); await aba('prescricoes'); await sleep(200);
      await E('document.querySelectorAll("#lista-check input[type=checkbox]:checked").forEach(c=>c.click())'); await sleep(300);
      await abrirG('COLITE');
      await marcarG('COLITE','Ciprofloxacino + Metronidazol');
      await marcarG('COLITE','Fly + Floratil + Buscopan');
      let ps=await pilhas();
      const espU=['USO ORAL:','-CIPROFLOXACINO 500MG','TOMAR 01 COMPRIMIDO DE 12/12H POR 7 DIAS','','-METRONIDAZOL 400MG','TOMAR 01 COMPRIMIDO DE 8/8H POR 7 DIAS','','-FLY 250 MG','TOMAR 01 CÁPSULA DE 12/12H POR 5 DIAS','','-FLORATIL 200MG','TOMAR 01 COMPRIMIDO DE 12/12H POR 3 DIAS','','-BUSCOPAN COMPOSTO','TOMAR 01 COMPRIMIDO DE 8/8H SE DOR'];
      const norm=a=>{a=a.slice(); while(a.length&&a[a.length-1]==='')a.pop(); if(a[0]!==undefined) a[0]=a[0].trim(); return a;};
      ok(ps.length===1 && JSON.stringify(norm(ps[0]))===JSON.stringify(espU),'PA receita única: Colite com 2 modelos numa única folha ('+ps.length+' folha(s)) '+JSON.stringify(ps[0]));
      await E('(function(){window.__clip=null; if(!window.__clipHook){window.__clipHook=1; var w=navigator.clipboard&&navigator.clipboard.write; if(w) navigator.clipboard.write=function(items){ var it=items[0]; return it.getType("text/plain").then(function(b){return b.text();}).then(function(t){window.__clip=t;}); }; var wt=navigator.clipboard&&navigator.clipboard.writeText; if(wt) navigator.clipboard.writeText=function(t){window.__clip=t; return Promise.resolve();};}})()');
      await E('document.getElementById("bcopy").click()'); await sleep(700);
      let clip=await E('window.__clip||""'); if(!clip) clip=await E('navigator.clipboard.readText().catch(function(){return "";})');
      ok(/CIPROFLOXACINO/.test(clip) && /METRONIDAZOL/.test(clip) && /FLY 250/.test(clip) && /BUSCOPAN/.test(clip) && (clip.match(/USO ORAL:/g)||[]).length===1,'PA receita única: Copiar traz os dois modelos com um só "USO ORAL:" ('+JSON.stringify(clip.slice(0,200))+')');
      const dx=await docxMidia();
      ok(dx && /CIPROFLOXACINO/.test(dx.txt) && /FLY 250/.test(dx.txt) && /BUSCOPAN/.test(dx.txt) && (dx.txt.match(/USO ORAL:/g)||[]).length===1 && (dx.doc.match(/<w:sectPr/g)||[]).length<=1,'PA receita única: Word traz os dois modelos numa folha');
      await ev('Emulation.setEmulatedMedia',{media:'print'}); await E('window.dispatchEvent(new Event("beforeprint"))'); await sleep(200);
      const imp=await E('[...document.querySelectorAll("#pilha .editor-pilha")].filter(e=>e.offsetParent!==null || true).map(e=>e.innerText).join("\\n")');
      const npg=await E('[...document.querySelectorAll("#pilha .page")].filter(p=>getComputedStyle(p).display!=="none").length');
      await ev('Emulation.setEmulatedMedia',{media:''});
      ok(/CIPROFLOXACINO/.test(imp) && /FLY 250/.test(imp) && npg===1,'PA receita única: impressão com uma folha contendo os dois modelos ('+npg+')');
      // ===== t271: Prescrições padrão do PA sem "NOME:" (só essa aba desse local) =====
      const semNomeIni=ls=>!(ls||[]).some(l=>/^\s*NOME\s*:/.test(l));
      const lerClip=async()=>{ await E('document.getElementById("bcopy").click()'); await sleep(700); let c=await E('window.__clip||""'); if(!c) c=await E('navigator.clipboard.readText().catch(function(){return "";})'); return c; };
      ok(ps.length===1 && semNomeIni(ps[0]) && /^USO ORAL:/.test((ps[0].find(l=>l.trim())||'').trim()),'t271 PA receita única (2 modelos): tela sem "NOME:" e começa por "USO ORAL:" '+JSON.stringify(ps[0]&&ps[0].slice(0,3)));
      ok(clip && !/NOME\s*:/.test(clip) && /^USO ORAL:/.test(clip.trim()),'t271 PA receita única: Copiar sem "NOME:" e começa por "USO ORAL:" '+JSON.stringify(clip.slice(0,60)));
      ok(dx && !/NOME\s*:/.test(dx.txt) && /^USO ORAL:/.test(dx.txt.trim()),'t271 PA receita única: Word sem "NOME:" e começa por "USO ORAL:" '+JSON.stringify((dx&&dx.txt||'').slice(0,60)));
      ok(!/NOME\s*:/.test(imp),'t271 PA receita única: impressão sem "NOME:"');
      // um só modelo marcado
      await marcarG('COLITE','Fly + Floratil + Buscopan');
      let p1=await pilhas();
      if(!p1.length) p1=[await linhasEditor()];
      ok(p1.length===1 && semNomeIni(p1[0]) && /^USO\s/.test((p1[0].find(l=>l.trim())||'').trim()) && /CIPROFLOXACINO/.test(p1[0].join('\n')),'t271 PA Prescrições padrão, 1 modelo: tela sem "NOME:" e começa pela via '+JSON.stringify(p1[0]&&p1[0].slice(0,3)));
      let c1=await lerClip();
      ok(c1 && !/NOME\s*:/.test(c1) && /^USO\s/.test(c1.trim()),'t271 PA Prescrições padrão, 1 modelo: Copiar sem "NOME:" '+JSON.stringify(c1.slice(0,60)));
      let d1=await docxMidia();
      ok(d1 && !/NOME\s*:/.test(d1.txt) && /^USO\s/.test(d1.txt.trim()),'t271 PA Prescrições padrão, 1 modelo: Word sem "NOME:" '+JSON.stringify((d1&&d1.txt||'').slice(0,60)));
      // Noripurum (modelo comum a outros locais) no PA também sem NOME:
      await aba('exames'); await aba('prescricoes'); await sleep(200);
      await tipo('noripurum');
      let pn=await linhasEditor();
      ok(semNomeIni(pn) && /^USO\s/.test((pn.find(l=>l.trim())||'').trim()) && /NORIPURUM/.test(pn.join('\n')),'t271 PA Prescrições padrão, Noripurum: sem "NOME:" '+JSON.stringify(pn.slice(0,3)));
      // Receituários do PA continua com NOME:
      await aba('receituarios'); await tipo('receita'); await sleep(200);
      const lr=await linhasEditor();
      ok(lr.some(l=>/^\s*NOME\s*:/.test(l)),'t271 PA Receituários: continua com "NOME:" '+JSON.stringify(lr.slice(0,3)));
      // Outras abas do PA continuam como hoje (Exames com NOME:)
      await aba('exames'); await tipo('pa-ex-hemograma-ns1'); await sleep(200);
      let lx=await pilhas(); lx=lx.length?lx[0]:await linhasEditor();
      ok(lx.some(l=>/^\s*NOME\s*:/.test(l)),'t271 PA Exames: continua com "NOME:" '+JSON.stringify(lx.slice(0,3)));
      // Prescrições padrão de Congonhal e Íntegra continuam com NOME: (Imesp e Mais Saúde seguem o Padrão Softclyn, já sem NOME:)
      for (const loc of ['congonhal','integra']) {
        await trocar(loc); await aba('prescricoes'); await sleep(250);
        await tipo('noripurum');
        const pl=await linhasEditor();
        ok(pl.some(l=>/^\s*NOME\s*:/.test(l)) && /NORIPURUM/.test(pl.join('\n')),'t271 '+loc+' Prescrições padrão (Noripurum): continua com "NOME:" '+JSON.stringify(pl.slice(0,4)));
      }
      for (const loc of ['imesp','mais-saude']) {
        await trocar(loc); await aba('prescricoes'); await sleep(250);
        await tipo('noripurum');
        const pl=await linhasEditor();
        ok(semNomeIni(pl) && /NORIPURUM/.test(pl.join('\n')),'t271 '+loc+' Prescrições padrão (Noripurum): segue sem "NOME:" como antes (Padrão Softclyn) '+JSON.stringify(pl.slice(0,3)));
      }
      // volta ao estado esperado pelo teste do acordeão: PA, Prescrições padrão, Colite com os 2 modelos marcados
      await trocar('pronto-atendimento'); await aba('exames'); await aba('prescricoes'); await sleep(200);
      await E('document.querySelectorAll("#lista-check input[type=checkbox]:checked").forEach(c=>c.click())'); await sleep(300);
      if(!(await gruposE()).find(g=>g.n==='COLITE' && g.exp==='true')) await abrirG('COLITE');
      await marcarG('COLITE','Ciprofloxacino + Metronidazol');
      await marcarG('COLITE','Fly + Floratil + Buscopan');
      // acordeão exclusivo + contador
      let ge=await gruposE();
      ok(ge.filter(g=>g.exp==='true').length===1 && ge.find(g=>g.n==='COLITE').exp==='true','PA: só Colite aberto');
      await abrirG('GECA');
      ge=await gruposE();
      ok(ge.filter(g=>g.exp==='true').length===1 && ge.find(g=>g.n==='GECA').exp==='true' && ge.find(g=>g.n==='COLITE').c===' (2)','PA acordeão exclusivo: abrir GECA fecha Colite, e Colite fechado mostra " (2)" ('+JSON.stringify(ge.filter(g=>g.c||g.exp==='true'))+')');
      ps=await pilhas();
      ok(ps.length===1 && /CIPROFLOXACINO/.test(ps[0].join('\n')) && /FLY 250/.test(ps[0].join('\n')),'PA: fechar o grupo não desmarca; receita única continua com os 2 modelos');
      ok(ge.find(g=>g.n==='GECA').c==='','PA: grupo aberto não mostra contador');
      await abrirG('GECA');
      ge=await gruposE();
      ok(ge.every(g=>g.exp==='false') && ge.find(g=>g.n==='GECA').c===' (2)','PA: clicar no grupo aberto fecha ele ('+ge.find(g=>g.n==='GECA').c+')');
      // duas vias
      await abrirG('SINUSITE');
      await marcarG('SINUSITE','Amoxicilina + clavulanato 875 + soro nasal').catch(()=>{});
      const sin=await E('[...document.querySelectorAll("#lista-check .grupo-itens label span")].filter(s=>s.offsetParent).map(s=>s.textContent.trim())');
      console.log('  (Sinusite: '+sin.join(', ')+')');
      for(const g of ['COLITE','GECA']){ await abrirG(g); await E(`(function(){var v=new Set(); document.querySelectorAll('#lista-check input[type=checkbox]:checked').forEach(c=>{ if(!v.has(c.value)){ v.add(c.value); c.click(); } });})()`); await sleep(300); }
      await abrirG('SINUSITE');
      const primeiro=sin.find(n=>/875/.test(n));
      await marcarG('SINUSITE',primeiro);
      await abrirG('IVAS');
      const ivas=await E('[...document.querySelectorAll("#lista-check .grupo-itens label span")].filter(s=>s.offsetParent).map(s=>s.textContent.trim())');
      console.log('  (IVAS: '+ivas.join(', ')+')');
      const koide=ivas.find(n=>/K.ide/i.test(n) && /Lisador/i.test(n));
      await marcarG('IVAS',koide);
      ps=await pilhas();
      const txt=ps.map(p=>p.join('\n')).join('\n');
      ok(ps.length===1 && (txt.match(/USO NASAL:/g)||[]).length===1 && (txt.match(/USO ORAL:/g)||[]).length===1 && (txt.match(/SORO FISIOL/g)||[]).length===1 && /AMOXICILINA\+CLAVULANATO 875/.test(txt) && /KÓIDE D/.test(txt) && /LISADOR/.test(txt) && !/FLY 250|CIPROFLOXACINO/.test(txt),'PA receita única, duas vias: um cabeçalho por via, soro nasal repetido uma vez só '+JSON.stringify(ps[0]));
      // busca abre vários
      await E('(function(){var b=document.getElementById("busca-modelos"); b.value="soro"; b.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(300);
      ge=await gruposE();
      ok(ge.filter(g=>g.exp==='true').length>=2,'PA busca "soro": pode abrir vários grupos ('+ge.filter(g=>g.exp==='true').length+')');
      await E('(function(){var b=document.getElementById("busca-modelos"); b.value=""; b.dispatchEvent(new Event("input",{bubbles:true}));})()'); await sleep(300);
      await E('document.querySelectorAll("#lista-check input[type=checkbox]:checked").forEach(c=>c.click())'); await sleep(300);
      // exames: acordeão exclusivo
      await aba('exames'); await sleep(200);
      await abrirG('DENGUE'); await abrirG('EXAMES CARDIOLOGIA');
      ge=await gruposE();
      ok(ge.filter(g=>g.exp==='true').length===1 && ge.find(g=>g.n==='EXAMES CARDIOLOGIA').exp==='true','PA Exames: acordeão exclusivo');
      await abrirG('EXAMES CARDIOLOGIA');
    }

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
    await aba('atendimentos'); await tipo('pa-portaria'); await E('window.scrollTo(0,0)'); await sleep(200); await shot('t232-pa-atendimento-portaria-novo-desktop.png');
    await tipo('pa-atend-portaria'); await shot('t232-pa-atendimento-portaria-desktop.png');
    await aba('exames'); await tipo('pa-ex-hemograma-ns1'); await shot('t232-pa-exames-desktop.png');
    await trocar('congonhal'); await aba('receituarios'); await tipo('receita'); await E('window.scrollTo(0,0)'); await sleep(200); await shot('t232-congonhal-inalterado-desktop.png');
  } catch(e){ falhas++; console.log('  ERRO  '+(e&&e.stack||e)); }
  finally{ chrome.kill(); srv.close(); console.log('\nt232: '+oks+' ok, '+falhas+' falha(s)'); process.exit(falhas?1:0); }
})();
