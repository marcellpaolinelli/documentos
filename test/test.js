const R=require('../src/core.js'),fs=require('fs'),path=require('path'),assert=require('assert');
const assets={header:fs.readFileSync(path.join(__dirname,'../assets/header1.xml'),'utf8'),logo:fs.readFileSync(path.join(__dirname,'../assets/logo.png')).toString('base64'),endereco:fs.readFileSync(path.join(__dirname,'../assets/endereco.jpg')).toString('base64')};
let n=0;const ok=(c,m)=>{assert(c,m);n++};
const D='03/12/2026';
// maiúsculas + data + nome
let p=R.montar({tipo:'mapa',nome:'ana teste',texto:'',hd:'has',data:D});
ok(p.join('|')==='|NOME: ANA TESTE||SOLICITO:|MAPA||HD: HAS||'+D,p.join('|'));
// nome vazio
p=R.montar({tipo:'mapa',texto:'',data:D});ok(p[1]==='NOME:');
// transcritor colado não duplica cabeçalho
p=R.montar({tipo:'receita',texto:'USO ORAL CONTÍNUO:\n\n-losartana 50mg\nTomar 01 comprimido de 12/12h\n\nUSO SUBCUTÂNEO CONTÍNUO:\n\n-insulina nph\nAplicar 20 UI pela manhã e 10 UI à noite\n',data:D});
ok(p.filter(l=>l==='USO ORAL CONTÍNUO:').length===1);ok(p.includes('-LOSARTANA 50MG'));ok(p.includes('APLICAR 20 UI PELA MANHÃ E 10 UI À NOITE'));ok(p.includes('USO SUBCUTÂNEO CONTÍNUO:'));
ok(p[p.length-1]===D&&p[p.length-2]==='');
// receita sem cabeçalho
p=R.montar({tipo:'receita',texto:'a\nb',data:D});ok(p[3]==='USO ORAL CONTÍNUO:'&&p[5]==='A');
// NOME: colado
p=R.montar({tipo:'labs',texto:'Nome: fulano x\nhemograma\n\n\n\ntsh',data:D});ok(p[1]==='NOME: FULANO X'&&p.includes('HEMOGRAMA')&&p.includes('TSH'));
ok(p.filter(l=>l==='').length===4,'vazios');
// solicito colado
p=R.montar({tipo:'labs',texto:'solicito:\nhemograma',data:D});ok(p.filter(l=>/SOLICITO/.test(l)).length===1);
ok(R.TIPOS.length===32,'14 tipos + Controle de PA + 3 prescrições padrão + 2 riscos cirúrgicos + 12 encaminhamentos padrão (t203)');
ok(R.ABAS.length===6&&R.ABAS.map(a=>a.id).join()==='conversao,exames,atendimentos,receituarios,prescricoes,encaminhamentos','5 abas, Encaminhamentos por último');
ok(R.tiposDaAba('exames').length===10&&R.tiposDaAba('receituarios')[0].id==='receita');
ok(R.tiposDaAba('exames').map(t=>t.id).join()==='labs,eco,carotidas,mapa,holter,abdome,ergometrico,polissonografia,mmii,controle-de-pa','ordem da aba Exames (Controle de PA por último)');
ok(R.abaDoTipo('mapa').id==='exames'&&R.abaDoTipo('receita').id==='receituarios'&&R.abaDoTipo('atendimento').id==='atendimentos');
ok(R.htmlRico(['A','']).includes('font-size:11pt'));
ok(R.dataHoje(new Date(2026,0,5))==='05/01/2026');
ok(R.crc32(Buffer.from('123456789'))===0xCBF43926);
// HD padrão dos modelos (sem hd no objeto)
ok(R.montar({tipo:'polissonografia',data:D}).includes('HD: SAOS'));
ok(R.montar({tipo:'mapa',data:D}).includes('HD: HAS'));
ok(R.montar({tipo:'holter',data:D}).includes('HD: ARRITMIA?'));
ok(R.montar({tipo:'eco',data:D}).includes('HD: ROTINA - HAS'));
ok(R.montar({tipo:'carotidas',data:D}).includes('HD: ATEROMATOSE?'));
ok(R.montar({tipo:'ergometrico',data:D}).includes('HD: DOR ATÍPICA'));
ok(R.montar({tipo:'mmii',data:D}).includes('HD: INSUFICIÊNCIA VENOSA PERIFÉRICA?'));
ok(R.montar({tipo:'abdome',data:D}).includes('HD: ESTEATOSE HEPÁTICA? ATEROMATOSE?'));
ok(!R.montar({tipo:'labs',data:D}).some(l=>/^HD:/.test(l)),'labs sem HD');
ok(!R.montar({tipo:'receita',data:D}).some(l=>/^HD:/.test(l)));
ok(R.montar({tipo:'mapa',hd:'',data:D}).every(l=>!/^HD:/.test(l)),'hd vazio remove padrão');
ok(R.montar({tipo:'mapa',hd:'outra',data:D}).includes('HD: OUTRA'));
// receita: 8pt depois de cada linha; exames/atendimentos: junto no bloco
p=R.montar({tipo:'receita',texto:'-losartana 50mg\nTomar 01\n\n-metformina\nTomar 02',data:D});
ok(R.aposCadaLinha('receita')&&!R.aposCadaLinha('mapa')&&!R.aposCadaLinha('consulta-m'));
const sp=R.espacos(p,{tipo:'receita'});
const iLos=p.indexOf('-LOSARTANA 50MG'), iTom=p.indexOf('TOMAR 01'), iMet=p.indexOf('-METFORMINA');
ok(sp[iLos]===160,'8pt entre med e posologia na receita');ok(sp[iTom]===160);ok(sp[iMet]===160);
ok(sp[p.indexOf('NOME:')]===160);ok(sp[p.indexOf(D)]===160);
const html=R.htmlRico(p,{tipo:'receita'});
ok(html.includes('margin:0;')&&html.includes('margin:0 0 8pt 0'));
ok(/margin:\s*18pt/.test(html),'espaço após timbre no HTML');
const xml=R.documentXml(p,{tipo:'receita'});
ok(xml.includes('w:after="160"'));
ok(xml.includes('w:before="360"'),'espaço após timbre no docx');
ok(R.ESPACO_ANTES_DATA===1440);
ok(/margin:\s*72pt/.test(html),'espaço antes da data no HTML');
ok(xml.includes('w:before="1440"'),'espaço antes da data no docx');
const iData=p.indexOf(D);
const pedaco=xml.slice(xml.lastIndexOf('w:spacing', xml.indexOf(D)));
ok(pedaco.indexOf('before="1440"')>=0 && pedaco.indexOf('before="1440"')<pedaco.indexOf(D),'before 1440 na linha da data');
ok(xml.indexOf('-LOSARTANA')>0);
const around=xml.slice(xml.indexOf('-LOSARTANA')-80, xml.indexOf('TOMAR 01')+80);
ok(around.includes('after="160"')&&xml.slice(xml.indexOf('TOMAR 01')-120, xml.indexOf('TOMAR 01')+40).includes('after="160"'), around.slice(0,200));
const pMapaSp=R.montar({tipo:'mapa',data:D});
const spM=R.espacos(pMapaSp,{tipo:'mapa'});
ok(spM[pMapaSp.indexOf('SOLICITO:')]===0&&spM[pMapaSp.indexOf('MAPA')]===160,'exame: linhas do bloco juntas');
const spC=R.espacos(R.estrutura('consulta-m'),{tipo:'consulta-m'});
ok(spC[0]===0,'consulta: linhas juntas');
// docx por tipo (HD padrão do modelo)
const amostra={receita:'USO ORAL CONTÍNUO:\n\n-LOSARTANA 50MG\nTOMAR 01 COMPRIMIDO DE 12/12H\n\n-METFORMINA 850MG\nTOMAR 01 COMPRIMIDO APÓS O ALMOÇO E 01 APÓS O JANTAR\n\nUSO SUBCUTÂNEO CONTÍNUO:\n\n-INSULINA NPH\nAPLICAR 20 UI PELA MANHÃ E 10 UI À NOITE',labs:'hemograma completo\nureia, creatinina\ntsh, t4 livre\nglicemia de jejum, hb glicada\ncolesterol total e frações\ntriglicérides'};
fs.mkdirSync('/tmp/docx-out',{recursive:true});
R.TIPOS.forEach(t=>{const par=R.montar({tipo:t.id,nome:'p. exemplo',texto:amostra[t.id]||'',data:D});
 const u=R.docx(par,assets,{tipo:t.id});fs.writeFileSync('/tmp/docx-out/'+t.id+'.docx',u);ok(u[0]===0x50&&u.length>30000);});

// estrutura inicial (sem data)
const eRec=R.estrutura('receita');
ok(eRec[0]==='NOME: '&&eRec.includes('USO ORAL CONTÍNUO:')&&!eRec.some(l=>/^\d{2}\/\d{2}\/\d{4}$/.test(l)));
ok(R.estrutura('mapa').join('|')==='NOME: ||SOLICITO:|MAPA||HD: HAS');
ok(R.estrutura('polissonografia').includes('HD: SAOS'));
ok(R.estrutura('holter').includes('HD: ARRITMIA?'));
ok(R.estrutura('eco').includes('HD: ROTINA - HAS'));
ok(R.estrutura('carotidas').includes('HD: ATEROMATOSE?'));
ok(R.estrutura('ergometrico').includes('HD: DOR ATÍPICA'));
const eMm=R.estrutura('mmii');ok(eMm.includes('USG DOPPLER VENOSO DE MEMBROS INFERIORES')&&eMm.includes('HD: INSUFICIÊNCIA VENOSA PERIFÉRICA?'));
const eAbd=R.estrutura('abdome');ok(eAbd.includes('USG DE ABDOME TOTAL')&&eAbd.includes('HD: ESTEATOSE HEPÁTICA? ATEROMATOSE?'));
const labsItens=['HEMOGRAMA COMPLETO','UREIA, CREATININA','SÓDIO, POTÁSSIO','TSH, T4 LIVRE','GLICEMIA DE JEJUM, HB GLICADA','ÁCIDO ÚRICO','COLESTEROL TOTAL E FRAÇÕES','TRIGLICÉRIDES','25 (OH) VITAMINA D','VITAMINA B12','','PCR ULTRASSENSÍVEL','TGO, TGP','FERRO, FERRITINA','ALDOSTERONA, RENINA','CPK','BNP','PSA TOTAL E LIVRE','DIGOXINEMIA','RELAÇÃO ALBUMINA/CREATININA URINÁRIA','APO B','LPa'];
const eLabs=R.estrutura('labs');
ok(!eLabs.some(l=>/^HD:/.test(l))&&eLabs.includes('SOLICITO:'));
ok(eLabs[0]==='NOME: '&&eLabs[2]==='SOLICITO:'&&eLabs.slice(3).join('|')===labsItens.join('|'),'labs com a lista completa do modelo');
ok(labsItens.filter(l=>l).length===21,'21 exames, com linha em branco entre B12 e PCR');
ok(eLabs[eLabs.indexOf('VITAMINA B12')+1]===''&&eLabs[eLabs.indexOf('VITAMINA B12')+2]==='PCR ULTRASSENSÍVEL');
ok(eLabs[eLabs.length-1]==='LPa');
ok(R.up('lpa')==='LPa'&&R.up('LPA')==='LPa'&&R.formaLPa('LPA')==='LPa');
ok(R.up('culpa')==='CULPA'&&R.up('a culpa lpa')==='A CULPA LPa','LPa só como palavra isolada');
ok(R.up('lpac')==='LPAC'&&R.up('lpa,')==='LPa,');
const htmlLabs=R.htmlRico(eLabs.concat(['',D]),{tipo:'labs'});
ok(htmlLabs.includes('text-transform:none')&&htmlLabs.includes('>LPa<')&&!/CULPA/.test(htmlLabs.replace(/text-transform/g,''))||htmlLabs.includes('LPa'),'html com LPa');
ok(htmlLabs.includes('>LPa</span>')&&!htmlLabs.includes('>LPA<'),'html não força LPA');
const xmlLabs=R.documentXml(eLabs.concat(['',D]),{tipo:'labs'});
ok(xmlLabs.includes('>LP<')&&xmlLabs.includes('w:val="false"')&&xmlLabs.includes('>a<')&&!/>LPA</.test(xmlLabs),'docx: a sem caps');
ok(xmlLabs.includes('VITAMINA B12')&&xmlLabs.includes('ALDOSTERONA, RENINA')&&xmlLabs.includes('RELAÇÃO ALBUMINA/CREATININA URINÁRIA'));
ok(R.estrutura('atendimento').join('|')==='NOME: |');
const eCm=R.estrutura('consulta-m'), eCf=R.estrutura('consulta-f');
ok(eCm[0]==='HISTÓRIA ATUAL:'&&!eCm.some(l=>/^NOME:/.test(l))&&eCm.includes('BEG, CORADO, HIDRATADO, ANICTÉRICO, ACIANÓTICO')&&eCm.includes('CONDUTA:'));
ok(!eCf.some(l=>/^NOME:/.test(l)));
ok(!R.montar({tipo:'consulta-m',data:D}).some(l=>/^NOME:/.test(l)));
ok(eCf.includes('BEG, CORADA, HIDRATADA, ANICTÉRICA, ACIANÓTICA')&&!eCf.includes('CORADO, HIDRATADO'));
ok(R.tiposDaAba('atendimentos').map(t=>t.id).join()==='consulta-m,consulta-f,atendimento,risco-cirurgico-f,risco-cirurgico-m','riscos cirúrgicos no fim da aba Atendimentos');
ok(R.abaDoTipo('consulta-m').id==='atendimentos');
ok(!R.montar({tipo:'atendimento',texto:'nota de consulta',data:D}).includes('SOLICITO:')&&R.montar({tipo:'atendimento',texto:'nota de consulta',data:D}).includes('NOTA DE CONSULTA'));

ok(R.dataNoRodape('mapa')&&R.dataNoRodape('labs')&&R.dataNoRodape('eco')&&R.dataNoRodape('abdome'));
ok(!R.dataNoRodape('receita')&&!R.dataNoRodape('consulta-m')&&!R.dataNoRodape('consulta-f')&&!R.dataNoRodape('atendimento'));
const pEx=R.montar({tipo:'mapa',nome:'p. exemplo',data:D});
const xmlEx=R.documentXml(pEx,{tipo:'mapa'});
ok(xmlEx.includes('w:titlePg')&&xmlEx.includes('footerReference')&&xmlEx.includes('w:footer="1276"'));
ok(!xmlEx.includes(D),'data do exame não vai no corpo');
ok(!xmlEx.includes('w:before="1440"'),'exame sem 72pt da data no corpo');
const htmlEx=R.htmlRico(pEx,{tipo:'mapa'});
ok(htmlEx.includes('<table')&&htmlEx.includes(D)&&!/margin:\s*72pt/.test(htmlEx),'html de exame com data no fim da tabela');
ok(/margin:\s*72pt/.test(R.htmlRico(p,{tipo:'receita'}))&&!R.htmlRico(p,{tipo:'receita'}).includes('<table'),'receita segue com 72pt, sem tabela de rodapé');
const xmlRec2=R.documentXml(p,{tipo:'receita'});
ok(xmlRec2.includes(D)&&xmlRec2.includes('w:before="1440"')&&!xmlRec2.includes('footerReference'),'receita mantém data no corpo');
ok(R.temData('receita')&&R.temData('mapa')&&!R.temData('consulta-m')&&!R.temData('consulta-f')&&!R.temData('atendimento'));
const pCm=R.montar({tipo:'consulta-m',data:D});
ok(!pCm.some(l=>R.ehData(l))&&!pCm.includes(D),'consulta-m sem data');
const xmlCm=R.documentXml(pCm,{tipo:'consulta-m'});
ok(!xmlCm.includes(D)&&!xmlCm.includes('footerReference')&&!xmlCm.includes('w:before="1440"'),'consulta-m docx sem data e sem 72pt');
const htmlCm=R.htmlRico(pCm,{tipo:'consulta-m'});
ok(!htmlCm.includes(D)&&!/margin:\s*72pt/.test(htmlCm)&&!htmlCm.includes('<table'),'consulta-m html sem data');
ok(!R.montar({tipo:'atendimento',texto:'nota',data:D}).some(l=>R.ehData(l)),'texto livre sem data');
ok(!R.montar({tipo:'consulta-f',data:D}).some(l=>R.ehData(l)),'consulta-f sem data');
const {execSync}=require('child_process');
const foot=execSync('unzip -p /tmp/docx-out/mapa.docx word/footer1.xml',{encoding:'utf8'});
ok(foot.includes(D),'data no rodapé do mapa');
const corpoMapa=execSync('unzip -p /tmp/docx-out/mapa.docx word/document.xml',{encoding:'utf8'});
ok(!corpoMapa.includes(D)&&corpoMapa.includes('titlePg'),'mapa: data só no footer');
const corpoRec=execSync('unzip -p /tmp/docx-out/receita.docx word/document.xml',{encoding:'utf8'});
ok(corpoRec.includes(D)&&!corpoRec.includes('footerReference'),'receita: data no corpo');
ok(corpoRec.includes('w:before="1440"'),'receita docx com 72pt antes da data');
const corpoCm=execSync('unzip -p /tmp/docx-out/consulta-m.docx word/document.xml',{encoding:'utf8'});
ok(!/\d{2}\/\d{2}\/\d{4}/.test(corpoCm)&&!corpoCm.includes('footerReference'),'consulta-m arquivo sem data');
const corpoAt=execSync('unzip -p /tmp/docx-out/atendimento.docx word/document.xml',{encoding:'utf8'});
ok(!/\d{2}\/\d{2}\/\d{4}/.test(corpoAt),'texto livre arquivo sem data');
// nome do arquivo Word: só a receita usa o nome do paciente
ok(R.nomeArquivo(['NOME: PACIENTE EXEMPLO','','USO ORAL CONTÍNUO:'],'receita',D)==='PACIENTE EXEMPLO.docx','receita com nome');
ok(R.nomeArquivo(['NOME:','','USO ORAL CONTÍNUO:'],'receita',D)==='receita-03-12-2026.docx','receita sem nome');
ok(R.nomeArquivo(['NOME:  '],'receita',D)==='receita-03-12-2026.docx','receita NOME vazio');
ok(R.nomeArquivo(['NOME: Paciente / Exemplo:*?"<>|'],'receita',D)==='PACIENTE EXEMPLO.docx','remove caracteres inválidos');
ok(R.nomeArquivo(['NOME:  P.   EXEMPLO  '],'receita',D)==='P. EXEMPLO.docx','espaços duplicados');
ok(R.nomeArquivo(['NOME: José Exemplo'],'receita',D)==='JOSÉ EXEMPLO.docx','mantém acento');
ok(R.nomeArquivo(['NOME: PACIENTE EXEMPLO','','SOLICITO:','MAPA'],'mapa',D)==='mapa-03-12-2026.docx','exame ignora o nome');
ok(R.nomeArquivo(['NOME: PACIENTE EXEMPLO'],'labs',D)==='labs-03-12-2026.docx');
ok(R.nomeArquivo(['NOME: PACIENTE EXEMPLO'],'atendimento',D)==='atendimento-03-12-2026.docx','atendimento ignora o nome');
ok(R.nomeArquivo(R.estrutura('consulta-m'),'consulta-m',D)==='consulta-m-03-12-2026.docx','consulta-m sem NOME');
ok(R.nomeArquivo(R.estrutura('consulta-f'),'consulta-f',D)==='consulta-f-03-12-2026.docx','consulta-f sem NOME');
ok(R.nomeArquivo(['NOME: '+('A'.repeat(200))],'receita',D)===('A'.repeat(120)+'.docx'),'limita o tamanho');
ok(R.nomeArquivo(['NOME: ***///:::'],'receita',D)==='receita-03-12-2026.docx','só inválidos volta ao padrão');
ok(!R.estrutura('consulta-m').some(l=>/^NOME:/.test(l)));
// nome do paciente compartilhado na sessão (aplicarNome, sem gravar em storage)
const eMap=R.estrutura('mapa');
ok(R.aplicarNome(eMap,'paciente exemplo')[0]==='NOME: PACIENTE EXEMPLO');
ok(R.nomeDoPaciente(R.aplicarNome(eMap,'PACIENTE EXEMPLO'))==='PACIENTE EXEMPLO');
ok(R.aplicarNome(eMap,'')[0]==='NOME: ','nome vazio');
const eCmNome=R.aplicarNome(R.estrutura('consulta-m'),'PACIENTE EXEMPLO');
ok(eCmNome[0]==='HISTÓRIA ATUAL:'&&!eCmNome.some(l=>/^NOME:/.test(l)),'consulta-m não ganha NOME:');
ok(!R.aplicarNome(R.estrutura('consulta-f'),'PACIENTE EXEMPLO').some(l=>/^NOME:/.test(l)));
ok(R.nomeArquivo(R.aplicarNome(R.estrutura('receita'),'PACIENTE EXEMPLO'),'receita',D)==='PACIENTE EXEMPLO.docx','docx da receita usa o nome aplicado');
ok(R.nomeArquivo(R.aplicarNome(R.estrutura('mapa'),'PACIENTE EXEMPLO'),'mapa',D)==='mapa-03-12-2026.docx');
// Limpar: nome vazio devolve o campo em branco (estado inicial) nos tipos que têm NOME:
['labs','receita','mapa','atendimento'].forEach(function(id){
  const comNome=R.aplicarNome(R.estrutura(id),'PACIENTE EXEMPLO');
  const limpo=R.aplicarNome(comNome,'');
  ok(limpo[0]==='NOME: ','Limpar zera NOME em '+id);
  ok(R.nomeDoPaciente(limpo)==='');
});
ok(R.nomeArquivo(R.aplicarNome(R.estrutura('receita'),''),'receita',D)==='receita-03-12-2026.docx','receita sem nome volta ao padrão');
const eCmLimpo=R.aplicarNome(R.aplicarNome(R.estrutura('consulta-m'),'PACIENTE EXEMPLO'),'');
ok(eCmLimpo[0]==='HISTÓRIA ATUAL:'&&!eCmLimpo.some(l=>/^NOME:/.test(l)),'consulta-m continua sem NOME após limpar');
// service worker: network-first, sem dados de paciente
const sw=fs.readFileSync(path.join(__dirname,'../sw.js'),'utf8');
ok(/skipWaiting/.test(sw),'skipWaiting');
ok(/clients\.claim/.test(sw),'clients.claim');
ok(/caches\.delete/.test(sw),'apaga caches antigos');
ok(/TIMEOUT\s*=\s*3000/.test(sw),'timeout de 3s');
ok(/cache:\s*['"]no-store['"]/.test(sw),'fetch ignora cache HTTP');
ok(!/localStorage/.test(sw)&&!/sessionStorage/.test(sw),'SW sem storage');
ok(/documentos-v29/.test(sw)&&!/documentos-v25/.test(sw),'versão do cache atualizada');
ok(/index\.html/.test(sw)&&/manifest\.json/.test(sw));
const tplSw=fs.readFileSync(path.join(__dirname,'../src/tpl.html'),'utf8');
ok(/serviceWorker\.register\(\s*['"]\.\/sw\.js['"]\s*,\s*\{\s*scope:\s*['"]\.\/['"]\s*\}/.test(tplSw),'registro com escopo relativo');
ok(/rel="manifest"/.test(tplSw));
// t147: storage só para a flag de login (sessionStorage) e o local escolhido (sessionStorage/localStorage); nada de paciente
{
  const usos=[...tplSw.matchAll(/(?<![\w.])s\.(getItem|setItem|removeItem|clear|key)\(([^)]*)\)/g)].map(m=>'s.'+m[1]+'('+m[2].trim()+')');
  const permitidos=/^s\.(getItem|setItem|removeItem)\(K_(LOGADO|LOCAL_SESSAO|ULTIMO|PERSIST)(,.*)?\)$/;
  ok(usos.length>0&&usos.every(u=>permitidos.test(u)),'storage só login/local: '+usos.join(' '));
  ok(/K_LOGADO='documentos-logado'/.test(tplSw)&&/K_LOCAL_SESSAO='documentos-local-sessao'/.test(tplSw)&&/K_ULTIMO='documentos-ultimo-local'/.test(tplSw),'chaves de storage do login/local');
}
const man=JSON.parse(fs.readFileSync(path.join(__dirname,'../manifest.json'),'utf8'));
ok(man.name==='Documentos'&&man.short_name==='Documentos','manifest nome');
ok(man.start_url==='./'&&(man.scope==='./'||man.scope==='/documentos/'));
ok(man.display==='standalone');
ok(fs.existsSync(path.join(__dirname,'../icon-192.png'))&&fs.existsSync(path.join(__dirname,'../icon-512.png')),'ícones');
// ---- formatação numérica (porte do Transcritor) ----
const crypto=require('crypto'),cp=require('child_process');
const TR=require('../src/transcritor-logica.js'),NUM=require('../src/numerica.js');
ok(crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../src/transcritor-logica.js'))).digest('hex')==='56c613ebe41a2a3cd8ee5601a209b30920c5eb507b8df1754b0f921fe2643805','módulo compartilhado idêntico ao do Transcritor (formato real do sistema de prescrição)');
const saidaT=cp.execFileSync(process.execPath,[path.join(__dirname,'transcritor.test.js')],{encoding:'utf8'});
ok(/154 ok, 0 falhou/.test(saidaT),'154 testes do Transcritor (incluindo o texto real grudado do sistema) passam no Documentos');
if(fs.existsSync('/workspace/transcritor/testes/transcritor-logica.js')) ok(fs.readFileSync('/workspace/transcritor/testes/transcritor-logica.js','utf8')===fs.readFileSync(path.join(__dirname,'../src/transcritor-logica.js'),'utf8'),'mesmo arquivo nos dois sites');
const lista=['Losartana potássica 50 mg 1-0-1','Besilato de anlodipino 5 mg 1-0-0','HCTZ 25 mg 1-0-0','Metformina 850 mg 1-0-1','Levotiroxina 75 mcg 101','Omeprazol 20 mg caps 1-0-0','B12 1000 mcg 1-0-0','D-PREV 7000UI/SEM','Furosemida 40 mg 1-1-0','Insulina NPH 20-0-10','Sinvastatina 20 mg 1/2-0-1/2'];
const conv=NUM.converter(['NOME: PACIENTE EXEMPLO','','USO ORAL CONTÍNUO:','',...lista]);
ok(conv.convertidas===lista.length,'converteu todas as linhas');
ok(conv.linhas.slice(0,2).join('|')==='NOME: PACIENTE EXEMPLO|','NOME intacto');
ok(conv.linhas.slice(2).join('\n')===TR.transcrever(lista.join('\n'),{sentido:'codigo'}).saida.replace(/\n+$/,''),'mesma saída do Transcritor (lista completa)');
const um=(s)=>NUM.converter(['NOME: ','','USO ORAL CONTÍNUO:','',s]).linhas.slice(4).join('\n');
ok(um('Losartana 50 mg 1-0-1')==='-LOSARTANA 50MG\nTOMAR 01 COMPRIMIDO DE 12/12H');
ok(um('Furosemida 40 mg 1-1-0')==='-FUROSEMIDA 40MG\nTOMAR 01 COMPRIMIDO PELA MANHÃ E 01 COMPRIMIDO ÀS 16H','furosemida 1-1-0');
ok(um('Metformina 850 mg 1-1-1')==='-METFORMINA 850MG\nTOMAR 01 COMPRIMIDO APÓS CAFÉ DA MANHÃ, ALMOÇO E JANTAR');
ok(um('Atorvastatina 40 mg 0-0-1')==='-ATORVASTATINA 40MG\nTOMAR 01 COMPRIMIDO À NOITE');
ok(um('Sinvastatina 20 mg 1/2-0-1/2')==='-SINVASTATINA 20MG\nTOMAR 1/2 COMPRIMIDO DE 12/12H');
const ins=NUM.converter(['NOME: ','','USO ORAL CONTÍNUO:','','Losartana 50 mg 1-0-1','Insulina NPH 20-0-10']).linhas;
ok(ins.join('\n')==='NOME: \n\nUSO ORAL CONTÍNUO:\n\n-LOSARTANA 50MG\nTOMAR 01 COMPRIMIDO DE 12/12H\n\nUSO SUBCUTÂNEO CONTÍNUO:\n\n-INSULINA NPH\nAPLICAR 20 UI PELA MANHÃ E 10 UI À NOITE','insulina no bloco subcutâneo');
const soIns=NUM.converter(['NOME: ','','USO ORAL CONTÍNUO:','','NPH 10-0-0']).linhas;
ok(soIns.join('\n').includes('USO SUBCUTÂNEO CONTÍNUO:\n\n-NPH\nAPLICAR 10 UI PELA MANHÃ'),'só insulina');
// idempotência e linhas já escritas
ok(NUM.converter(ins).convertidas===0&&NUM.converter(ins).linhas.join('\n')===ins.join('\n'),'segunda conversão não muda nada');
const manual=['NOME: ','','USO ORAL CONTÍNUO:','','-VITAMINA D 7000UI','TOMAR 01 COMPRIMIDO UMA VEZ POR SEMANA','','-LEVOTIROXINA 75MCG','TOMAR 01 COMPRIMIDO CEDO EM JEJUM'];
ok(NUM.converter(manual).convertidas===0,'blocos já escritos (fixa/jejum) não duplicam');
ok(NUM.contar('-LOSARTANA 50MG\nTOMAR 01 COMPRIMIDO DE 12/12H\n\n-METFORMINA 850MG\nTOMAR 01 COMPRIMIDO DE 12/12H')===0,'colar saída do Transcritor não converte');
ok(NUM.contar('Losartana 50 mg 1-0-1\nSem código aqui')===1);
ok(NUM.converter(['NOME: ','','USO ORAL CONTÍNUO:','','USO CONTÍNUO SEM CÓDIGO']).convertidas===0,'linha sem código fica como está');
// mistura: escrito + numérico + insulina já existente
const mix=NUM.converter(['NOME: X','','USO ORAL CONTÍNUO:','','-LOSARTANA 50MG','TOMAR 01 COMPRIMIDO DE 12/12H','','HCTZ 25 mg 1-0-0','','USO SUBCUTÂNEO CONTÍNUO:','','-INSULINA NPH','APLICAR 20 UI PELA MANHÃ E 10 UI À NOITE','','Insulina NPH 10-0-0']).linhas;
ok(mix.join('\n')==='NOME: X\n\nUSO ORAL CONTÍNUO:\n\n-LOSARTANA 50MG\nTOMAR 01 COMPRIMIDO DE 12/12H\n\n-HIDROCLOROTIAZIDA 25MG\nTOMAR 01 COMPRIMIDO PELA MANHÃ\n\nUSO SUBCUTÂNEO CONTÍNUO:\n\n-INSULINA NPH\nAPLICAR 20 UI PELA MANHÃ E 10 UI À NOITE\n\n-INSULINA NPH\nAPLICAR 10 UI PELA MANHÃ','mistura sem duplicar cabeçalhos');
ok(NUM.converter(['NOME: ','','Losartana 50 mg 1-0-1']).linhas.includes('USO ORAL CONTÍNUO:'),'insere cabeçalho oral quando falta');
// espaçamento da receita continua: 8 pt após cada linha, nome e data
ok(R.espacos(conv.linhas,{tipo:'receita'}).every((v,i)=>v===(conv.linhas[i]===''?0:160)),'8 pt após cada linha na receita');
// ---- texto do sistema de prescrição no Documentos (receita) ----
const SIST=['Rosuvastatina Cálcica 40 mg','Uso contínuo','1 comprimido, pela noite | Oral | Comprimido','Período: 02/12/2026 - Indeterminado','Recomendações','Não há recomendações para o medicamento','Pantoprazol 40 mg','Uso contínuo','1 comprimido, pela manhã | Oral | Comprimido','Período: 02/12/2026 - Indeterminado','Recomendações','EM JEJUM'].join('\n');
const sisR=NUM.sistema(SIST);
ok(sisR&&sisR.linhas.join('\n')==='ROSUVASTATINA 40MG 0-0-1\nPANTOPRAZOL 40MG 1-0-0','Documentos: sistema → numérica (exemplo exato)');
ok(NUM.sistema('Losartana 50 mg 1-0-1')===null&&NUM.sistema('-LOSARTANA 50MG\nTOMAR 01 COMPRIMIDO')===null,'só o formato do sistema é reconhecido');
const mem={};sisR.itens.forEach((it,i)=>{mem[NUM.chave(sisR.linhas[i])]=it;});
const base=['NOME: P. EXEMPLO','','USO ORAL CONTÍNUO:','',...sisR.linhas];
const esc=NUM.converter(base,mem);
ok(esc.convertidas===2,'botão converte as duas linhas');
ok(esc.linhas.join('\n')==='NOME: P. EXEMPLO\n\nUSO ORAL CONTÍNUO:\n\n-ROSUVASTATINA 40MG\nTOMAR 01 COMPRIMIDO À NOITE\n\n-PANTOPRAZOL 40MG\nTOMAR 01 COMPRIMIDO CEDO EM JEJUM','Documentos: numérica → escrita lembra EM JEJUM');
ok(NUM.converter(base).linhas.join('\n').includes('-PANTOPRAZOL 40MG\nTOMAR 01 COMPRIMIDO PELA MANHÃ'),'sem a memória, 1-0-0 vira PELA MANHÃ (regra numérica)');
const editado=['NOME: ','','USO ORAL CONTÍNUO:','','PANTOPRAZOL 40MG 1-0-1'];
ok(NUM.converter(editado,mem).linhas.join('\n').includes('TOMAR 01 COMPRIMIDO DE 12/12H'),'linha editada ignora a memória');
const insS=NUM.sistema(['Insulina Humana NPH 100 UI/mL','Uso contínuo','20 UI, pela manhã | Subcutânea | Frasco','10 UI, pela noite | Subcutânea | Frasco','Período: 02/12/2026 - Indeterminado','Recomendações','Não há recomendações para o medicamento'].join('\n'));
ok(insS.linhas.join('')==='INSULINA HUMANA NPH 20-0-10');
const memI={};insS.itens.forEach((it,i)=>{memI[NUM.chave(insS.linhas[i])]=it;});
ok(NUM.converter(['NOME: ','','USO ORAL CONTÍNUO:','',...insS.linhas],memI).linhas.join('\n').includes('USO SUBCUTÂNEO CONTÍNUO:\n\n-INSULINA HUMANA NPH\nAPLICAR 20 UI PELA MANHÃ E 10 UI À NOITE'),'insulina do sistema vai ao bloco subcutâneo');
ok(R.espacos(esc.linhas,{tipo:'receita'}).every((v,i)=>v===(esc.linhas[i]===''?0:160)),'8 pt mantido');
// ---- alternância escrita ↔ numérica (sem perder EM JEJUM, insulina, furosemida, frações) ----
ok(NUM.estado(['NOME: ','','USO ORAL CONTÍNUO:'])==='vazia');
ok(NUM.estado(['NOME: ','','USO ORAL CONTÍNUO:','ROSUVASTATINA 40MG 0-0-1'])==='numerica');
ok(NUM.estado(['NOME: ','','USO ORAL CONTÍNUO:','','-ROSUVASTATINA 40MG','TOMAR 01 COMPRIMIDO À NOITE'])==='escrita');
const memAlt={};
NUM.memorizar(memAlt,sisR.itens,sisR.linhas);
const folhaSis=['NOME: P. EXEMPLO','','USO ORAL CONTÍNUO:',...sisR.linhas];
const ida=NUM.alternar(folhaSis,memAlt);
ok(ida.destino==='escrita'&&ida.convertidas===2);
ok(ida.linhas.join('\n')==='NOME: P. EXEMPLO\n\nUSO ORAL CONTÍNUO:\n\n-ROSUVASTATINA 40MG\nTOMAR 01 COMPRIMIDO À NOITE\n\n-PANTOPRAZOL 40MG\nTOMAR 01 COMPRIMIDO CEDO EM JEJUM','ida: escrita com EM JEJUM');
ok(NUM.estado(ida.linhas)==='escrita');
const volta=NUM.alternar(ida.linhas,memAlt);
ok(volta.destino==='numerica'&&volta.linhas.join('\n')==='NOME: P. EXEMPLO\n\nUSO ORAL CONTÍNUO:\nROSUVASTATINA 40MG 0-0-1\nPANTOPRAZOL 40MG 1-0-0','volta reproduz a numérica original');
const ida2=NUM.alternar(volta.linhas,memAlt);
ok(ida2.linhas.join('\n')===ida.linhas.join('\n'),'ida-volta-ida devolve a mesma escrita');
// furosemida, insulina, fração
const memL={};
const origL=['NOME: ','','USO ORAL CONTÍNUO:','','Furosemida 40 mg 1-1-0','Sinvastatina 20 mg 1/2-0-1/2','Insulina NPH 20-0-10'];
const eL=NUM.alternar(origL,memL);
ok(eL.linhas.join('\n').includes('-FUROSEMIDA 40MG\nTOMAR 01 COMPRIMIDO PELA MANHÃ E 01 COMPRIMIDO ÀS 16H'));
ok(eL.linhas.join('\n').includes('-SINVASTATINA 20MG\nTOMAR 1/2 COMPRIMIDO DE 12/12H'));
ok(eL.linhas.join('\n').includes('USO SUBCUTÂNEO CONTÍNUO:\n\n-INSULINA NPH\nAPLICAR 20 UI PELA MANHÃ E 10 UI À NOITE'));
const vL=NUM.alternar(eL.linhas,memL);
ok(vL.linhas.join('\n')==='NOME: \n\nUSO ORAL CONTÍNUO:\nFUROSEMIDA 40MG 1-1-0\nSINVASTATINA 20MG 1/2-0-1/2\nINSULINA NPH 20-0-10','volta canônica com insulina no fim da lista');
ok(NUM.alternar(vL.linhas,memL).linhas.join('\n')===eL.linhas.join('\n'),'ida-volta-ida da lista mista');
// escrita sem memória: reversa do Transcritor; linha sem código fica como está
const reverso=NUM.paraNumerica(['NOME: ','','USO ORAL CONTÍNUO:','','-LOSARTANA 50MG','TOMAR 01 COMPRIMIDO DE 12/12H','','-ALGO SEM POSOLOGIA']);
ok(reverso.linhas.join('\n')==='NOME: \n\nUSO ORAL CONTÍNUO:\nLOSARTANA 50MG 1-0-1\n\n-ALGO SEM POSOLOGIA','reversa + linha desconhecida intacta');
// edição manual da linha numérica: a memória antiga não vale
const memEd={}; NUM.memorizar(memEd,sisR.itens,sisR.linhas);
const edit=['NOME: ','','USO ORAL CONTÍNUO:','PANTOPRAZOL 40MG 1-0-1'];
ok(NUM.alternar(edit,memEd).linhas.join('\n').includes('TOMAR 01 COMPRIMIDO DE 12/12H'),'edição 1-0-1 ignora o par 1-0-0');
const num=fs.readFileSync(path.join(__dirname,'../src/numerica.js'),'utf8');

// ---- texto real grudado do sistema (t89) ----
const SIST_REAL=TR.exemplos.sistemaReal;
const sisReal=NUM.sistema(SIST_REAL);
ok(sisReal&&sisReal.linhas.join('\n')==='ROSUVASTATINA 40MG 0-0-1\nPANTOPRAZOL 40MG 1-0-0\nMETOPROLOL 100MG 1-0-1\nLOSARTANA 25MG 0-0-1\nEZETIMIBA 10MG 0-0-1\nESPIRONOLACTONA 25MG 1-0-0\nDOMPERIDONA 10MG 1-1-1\nDIGOXINA 0,25MG 1/2-0-0\nDAPAGLIFLOZINA 10MG 1-0-0\nCOLECALCIFEROL 7.000UI 2 CÁPSULAS 1X/SEMANA\nÁCIDO ACETILSALICÍLICO 100MG 0-1-0','Documentos: sistema real → numérica');
ok(sisReal.itens.every(it=>it.status==='ok'),'sistema real sem (REVISAR POSOLOGIA)');
const memReal={};
NUM.memorizar(memReal,sisReal.itens,sisReal.linhas);
const folhaReal=['NOME: P. EXEMPLO','','USO ORAL CONTÍNUO:','',...sisReal.linhas];
const idaR=NUM.alternar(folhaReal,memReal);