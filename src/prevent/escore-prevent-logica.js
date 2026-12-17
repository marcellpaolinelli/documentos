/* Escore Prevent — lógica pura (sem DOM, sem armazenamento). Funciona em Node e no navegador.
   Equações PREVENT (Khan SS et al., Circulation 2024;149:430–449, com a errata de HbA1c) e
   algoritmo da Diretriz Brasileira de Dislipidemias 2025, conforme PREVENT-especificacao.md.

   Decisões do Marcell (17/12/2026, "Fazer conforme a diretriz") — divergências deliberadas em relação ao TribeMD:
   D1. HbA1c em diabéticos: coeficientes corrigidos pela errata (Khan et al., doi 10.1161/CIR.0000000000001491;
       preventr 0.12.2). O TribeMD usa os coeficientes anteriores (trocados).
   D2. Etapa 3: obstrução arterial ≥ 50% (Tabela 4.1 / Figura 4.1), não "acima de 50%".
   D3. DM1 separado do DM2 (Tabela 4.5): regra de idade só no DM2; DM1 sem EAR/EMAR → linha "intermediário"
       da Tabela 4.5 com a recomendação de usar a calculadora Steno Type 1 Risk Engine (ST1RE).
   D4. Etapa 2: condições de alto risco com o texto completo da Tabela 4.2.
   Parecer médico (auditoria/PARECER-MEDICO-SBC2025.md) aplicado por decisão do Marcell, conferido no PDF:
   D5. EAR renal no DM: "TFG 45-59 com albuminúria normal" (Tabela 4.7, p. 49).
   D6. HF com CAC > 100 UA = muito alto (Tabela 4.4 e seção 4.5.1, p. 46) — pergunta da etapa 3.
   D7. Etapa 6: "CAC > 100 UA (até 300 UA) ou percentil > 75" (Tabelas 4.1 e 4.4); no DM segue CAC 10-300 (Tabela 4.6).
   D8. Baixo risco: mudança de estilo de vida; considerar terapia se LDL-c ≥ 145 a despeito dela (seção 5.2.1).
   D9. Intermediário: só as metas da seção 5.2.2 (sem frase de terapia).
   D10. Ácido bempedoico fora da terapia inicial; só se não atingir a meta com estatina de alta intensidade + ezetimiba
        ou em intolerância à estatina (Recomendações, p. 21-22).
   D3 reforçado: a lógica ignora itens do outro tipo de DM (EMAR "DM1 > 20 anos" num DM2 não conta).

   Correções em relação ao prevent.html original (ver auditoria/RELATORIO-AUDITORIA.md):
   - IMC: limite superior 39,9 (o original aceitava até 39,99 porque testava < 40).
   - Categoria de DCV em 10 anos definida pelo valor exibido (1 casa decimal), para o rótulo nunca
     contradizer o número mostrado.
   - Validação devolve também avisos (não bloqueiam) para valores aceitos pela especificação mas fora
     das faixas de desenvolvimento citadas pelo pacote preventr (TFG 15–140, PAS > 180, HbA1c < 4,5, RAC < 0,1). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./prevent-coef.js'));
  else root.EscorePrevent = factory(root.PREVENT_COEF);
})(typeof self !== 'undefined' ? self : this, function (COEF_PADRAO) {
  'use strict';

  var COEF = COEF_PADRAO;
  function definirCoeficientes(c) { COEF = c; }

  var SAIDAS = ['total_cvd', 'ascvd', 'heart_failure', 'chd', 'stroke'];

  function presente(v) { return v != null && v !== '' && !(typeof v === 'number' && isNaN(v)); }

  /* ---------- PREVENT ---------- */
  function vetorBase(p, trintaAnos) {
    var idade = (p.idade - 55) / 10;
    var naoHdl = (p.ct - p.hdl) * 0.02586 - 3.5;
    var hdl = (p.hdl * 0.02586 - 1.3) / 0.3;
    var pasMenor = (Math.min(p.pas, 110) - 110) / 20;
    var pasMaior = (Math.max(p.pas, 110) - 130) / 20;
    var imcMenor = (Math.min(p.imc, 30) - 25) / 5;
    var imcMaior = (Math.max(p.imc, 30) - 30) / 5;
    var tfgMenor = (Math.min(p.tfg, 60) - 60) / -15;
    var tfgMaior = (Math.max(p.tfg, 60) - 90) / -15;
    var dm = p.dm ? 1 : 0, fum = p.fumante ? 1 : 0, trat = p.tratHAS ? 1 : 0, est = p.estatina ? 1 : 0;
    var x = [idade];
    if (trintaAnos) x.push(idade * idade);
    return x.concat([naoHdl, hdl, pasMenor, pasMaior, dm, fum, imcMenor, imcMaior, tfgMenor, tfgMaior, trat, est,
      trat * pasMaior, est * naoHdl, idade * naoHdl, idade * hdl, idade * pasMaior, idade * dm, idade * fum,
      idade * imcMaior, idade * tfgMenor]);
  }

  function escolherModelo(p) {
    var r = presente(p.rac), h = presente(p.hba1c);
    return r && h ? 'full' : r ? 'uacr' : h ? 'hba1c' : 'base';
  }

  function extras(p, modelo) {
    var temR = presente(p.rac), temH = presente(p.hba1c);
    var lnR = temR ? Math.log(Math.max(Number(p.rac), 0.1)) : 0;
    var h = temH ? Number(p.hba1c) - 5.3 : 0;
    var semDM = temH && !p.dm ? h : 0, comDM = temH && p.dm ? h : 0;
    if (modelo === 'base') return [];
    if (modelo === 'uacr') return [lnR, temR ? 0 : 1];
    if (modelo === 'hba1c') return [semDM, comDM, temH ? 0 : 1];
    if (modelo === 'full') return [0, 0, 1, lnR, temR ? 0 : 1, semDM, comDM, temH ? 0 : 1];
    throw new Error('modelo desconhecido: ' + modelo);
  }

  /* p: {sexo:'F'|'M', idade, ct, hdl, pas, tratHAS 0/1, estatina 0/1, dm 0/1, fumante 0/1, imc, tfg, rac?, hba1c?}
     Retorna {modelo, 10:{total_cvd, ascvd, heart_failure, chd, stroke}, 30:{...}} em %, sem arredondar. */
  function calcular(p, modeloForcado) {
    var modelo = modeloForcado || escolherModelo(p);
    var sexo = (p.sexo === 'F' || p.sexo === 'female') ? 'female' : 'male';
    var saida = { modelo: modelo };
    [false, true].forEach(function (trinta) {
      var x = vetorBase(p, trinta).concat(extras(p, modelo), [1]);
      var tabela = COEF[modelo + (trinta ? '_30yr' : '_10yr')][sexo];
      var r = {};
      SAIDAS.forEach(function (k) {
        var c = tabela[k];
        if (c.length !== x.length) throw new Error('vetor com ' + x.length + ' termos, coeficientes com ' + c.length);
        var L = 0;
        for (var i = 0; i < x.length; i++) L += c[i] * x[i];
        r[k] = 100 / (1 + Math.exp(-L));
      });
      saida[trinta ? '30' : '10'] = r;
    });
    return saida;
  }

  function mostrar30Anos(idade) { return idade >= 30 && idade <= 59; }

  /* ---------- validação ---------- */
  // Mensagens iguais às do TribeMD (dicionário pt do index.js).
  var OBRIG = [
    ['sexo', 'Sexo é obrigatório'], ['idade', 'Idade é obrigatória'], ['ct', 'Colesterol Total é obrigatório'],
    ['hdl', 'HDL-C é obrigatório'], ['estatina', 'Uso de Estatina é obrigatório'], ['pas', 'Pressão arterial sistólica é obrigatória'],
    ['tratHAS', 'Tratamento de hipertensão é obrigatório'], ['dm', 'Status de diabetes é obrigatório'], ['imc', 'IMC é obrigatório'],
    ['tfg', 'eGFR é obrigatório'], ['fumante', 'Status de tabagismo é obrigatório']
  ];
  var FAIXAS = {
    idade: { teste: function (x) { return x < 30 || x > 79; }, msg: 'Idade deve estar entre 30-79 anos' },
    ct: { teste: function (x) { return x < 130 || x > 320; }, msg: 'Colesterol Total deve estar entre 130-320 mg/dL' },
    hdl: { teste: function (x) { return x < 20 || x > 100; }, msg: 'HDL-C deve estar entre 20-100 mg/dL' },
    pas: { teste: function (x) { return x < 90 || x > 200; }, msg: 'PAS deve estar entre 90-200 mmHg' },
    // Correção mantida: o TribeMD (como o original) usa >= 40 e aceita 39,91–39,99; a faixa declarada é 18.5-39.9.
    imc: { teste: function (x) { return x < 18.5 || x > 39.9; }, msg: 'IMC deve estar entre 18.5-39.9 kg/m²' },
    tfg: { teste: function (x) { return x <= 0; }, msg: 'eGFR deve ser maior que 0' },
    rac: { teste: function (x) { return x < 0 || x > 25000; }, msg: 'UACR deve ser entre 0 e 25.000 mg/g' },
    hba1c: { teste: function (x) { return x < 3 || x > 15; }, msg: 'HbA1c deve ser entre 3 e 15%' }
  };
  var CAMPOS = {
    sexo: { nome: 'Sexo' }, idade: { nome: 'Idade' }, ct: { nome: 'Colesterol Total' }, hdl: { nome: 'HDL-C' }, estatina: { nome: 'Uso de Estatina' },
    pas: { nome: 'PAS' }, tratHAS: { nome: 'Tratamento HAS' }, dm: { nome: 'Diabetes' }, imc: { nome: 'IMC' }, tfg: { nome: 'eGFR' },
    fumante: { nome: 'Tabagismo' }, rac: { nome: 'UACR' }, hba1c: { nome: 'HbA1c' }
  };
  var ORDEM = ['sexo', 'idade', 'ct', 'hdl', 'estatina', 'pas', 'tratHAS', 'dm', 'imc', 'tfg', 'fumante', 'rac', 'hba1c'];

  function num(v) {
    if (typeof v === 'string') v = v.trim().replace(',', '.');
    if (v === '' || v == null) return null;
    var n = Number(v);
    return isFinite(n) ? n : NaN;
  }

  /* entrada: valores como digitados (strings aceitam vírgula). Binários 0/1; sexo 'F'|'M'.
     Retorna {ok, erros:[{campo,msg}], faltando:[campo], valores:{...}} */
  function validar(entrada) {
    var erros = [], faltando = [], v = {}, e = entrada || {};
    OBRIG.forEach(function (par) {
      var k = par[0];
      if (!presente(e[k])) { faltando.push(k); erros.push({ campo: k, msg: par[1] }); }
    });
    if (presente(e.sexo)) {
      if (e.sexo === 'F' || e.sexo === 'M') v.sexo = e.sexo; else erros.push({ campo: 'sexo', msg: 'Sexo é obrigatório' });
    }
    ['tratHAS', 'estatina', 'dm', 'fumante'].forEach(function (k) {
      if (!presente(e[k])) return;
      if (e[k] === true || e[k] === 1 || e[k] === '1') v[k] = 1;
      else if (e[k] === false || e[k] === 0 || e[k] === '0') v[k] = 0;
      else erros.push({ campo: k, msg: CAMPOS[k].nome + ' inválido' });
    });
    ['idade', 'ct', 'hdl', 'pas', 'imc', 'tfg', 'rac', 'hba1c'].forEach(function (k) {
      var n = num(e[k]);
      if (n == null) return;
      if (isNaN(n)) { erros.push({ campo: k, msg: CAMPOS[k].nome + ': valor inválido' }); return; }
      if (FAIXAS[k].teste(n)) { erros.push({ campo: k, msg: FAIXAS[k].msg }); return; }
      v[k] = n;
    });
    return { ok: erros.length === 0, erros: erros, faltando: faltando, valores: v };
  }

  /* ---------- auxiliares ---------- */
  function imc(pesoKg, alturaCm) {
    if (!(pesoKg > 0) || !(alturaCm > 0)) return null;
    return pesoKg / Math.pow(alturaCm / 100, 2);
  }

  function ckdEpi2021(creatinina, idade, feminino) {
    if (!(creatinina > 0) || !(idade > 0)) return null;
    var k = feminino ? 0.7 : 0.9, alfa = feminino ? -0.241 : -0.302, x = creatinina / k;
    return 142 * Math.pow(Math.min(x, 1), alfa) * Math.pow(Math.max(x, 1), -1.2) * Math.pow(0.9938, idade) * (feminino ? 1.012 : 1);
  }

  function categoriaIMC(v) {
    if (v < 18.5) return ['Abaixo do peso', 'Abaixo do peso ideal'];
    if (v < 25) return ['Normal', 'Peso ideal para a saúde'];
    if (v < 30) return ['Sobrepeso', 'Acima do peso ideal'];
    if (v < 35) return ['Obesidade Grau I', 'Obesidade leve'];
    if (v < 40) return ['Obesidade Grau II', 'Obesidade moderada'];
    return ['Obesidade Grau III', 'Obesidade severa'];
  }
  function categoriaTFG(v) {
    if (v >= 90) return ['G1 - Normal', 'Função renal normal'];
    if (v >= 60) return ['G2 - Leve', 'Levemente diminuída'];
    if (v >= 45) return ['G3a - Moderada', 'Moderadamente diminuída'];
    if (v >= 30) return ['G3b - Mod-Severa', 'Moderada a severamente diminuída'];
    if (v >= 15) return ['G4 - Severa', 'Severamente diminuída'];
    return ['G5 - Falência', 'Falência renal'];
  }

  /* Etapa 7: interpreta o texto digitado. Correção mantida: vírgula OU ponto são decimais
     ("4.9" e "4,9" = 4,9; no TribeMD o ponto some durante a digitação e "4.9" vira 49).
     Guarda com 1 casa decimal, como o TribeMD (toFixed(1)). Fora de 0–100 é recusado. */
  function lerEscoreEtapa7(texto) {
    var t = String(texto == null ? '' : texto).trim().replace(',', '.');
    if (t === '' || !/^\d*\.?\d*$/.test(t) || t === '.') return { valor: null, invalido: t !== '' };
    var n = Number(t);
    if (!isFinite(n) || n < 0 || n > 100) return { valor: null, invalido: true };
    return { valor: Number(n.toFixed(1)), invalido: false };
  }

  function arred1(v) { return Math.round((v + Number.EPSILON) * 10) / 10; }
  function pct(v) { return v == null || !isFinite(v) ? '—' : arred1(v).toFixed(1).replace('.', ',') + '%'; }

  var CATEGORIAS_DCV = { baixo: 'Baixo', limitrofe: 'Limítrofe', intermediario: 'Intermediário', alto: 'Alto' };
  /* Categoria pelo valor exibido com 1 casa decimal. */
  function categoriaDCV(v) {
    var d = arred1(v);
    if (d < 5) return 'baixo';
    if (d < 7.5) return 'limitrofe';
    if (d < 20) return 'intermediario';
    return 'alto';
  }

  /* ---------- algoritmo SBC 2025 ---------- */
  var LISTAS = {
    EMAR: ['DM1 com duração mais de 20 anos diagnosticado após 18 anos', 'Colesterol Total > 310 mg/dL ou LDL-c > 190 mg/dL', 'Neuropatia autonômica cardiovascular instalada', 'Retinopatia diabética moderada-severa', 'Macroalbuminuria', 'TFG < 30 mL/min/1,73m²', 'TFG 30-44 mL/min/1,73m² com microalbuminuria'],
    EAR: ['DM2 há mais de 10 anos', 'História familiar de DAC prematura', 'Síndrome metabólica', 'Hipertensão arterial', 'Tabagismo ativo', 'Neuropatia autonômica cardiovascular incipiente', 'Retinopatia diabética leve', 'CAC 10-300 UA', 'Placa carótida < 50%', 'Angiotomografia coronária com placa < 50%', 'Aneurisma aorta abdominal', 'TFG ≥ 45 mL/min/1,73m² com microalbuminuria', 'TFG 30-44 mL/min/1,73m² sem microalbuminuria',
      // D5 (Tabela 4.7): G3a com albuminúria normal = risco alto. Acrescentado no fim para não mudar os índices.
      'TFG 45-59 mL/min/1,73m² com albuminúria normal (< 30 mg/g)'],
    AGRAVANTES: ['História familiar de DCV prematura (parente 1º grau < 55 a. homens / < 65 a. mulheres)', 'Adiposidade geral/central ou esteatose hepática relevante', 'Síndrome metabólica', 'Condições inflamatórias crônicas (artrite reumatoide, psoríase, lúpus, DII)', 'Infecção crônica por HIV', 'Transplante de órgãos (coração, fígado, rim, entre outros)', 'Fatores específicos das mulheres (menarca precoce/tardia, distúrbios da gestação, parto prematuro, RCIU, abortos de repetição, menopausa precoce)', 'Lipoproteína(a) ≥ 50 mg/dL (≥ 125 nmol/L)', 'PCR-ultrassensível ≥ 2,0 mg/L'],
    ALTO_RISCO: ['LDL-c ≥ 190 mg/dL', 'Lipoproteína(a) > 180 mg/dL (> 390 nmol/L)', 'Aterosclerose subclínica', 'Aneurisma de aorta abdominal'],
    ALTO_RISCO_SUB: ['CAC > 100 UA (até 300 UA) ou percentil > 75', 'Placa carotídea < 50%', 'Placas na angiotomografia coronária < 50%'],
    // D4: redação exata da Tabela 4.2 da diretriz ("Condições de alto risco").
    CONDICOES_ALTO_RISCO: ['Idade ≥ 65 anos', 'Hipercolesterolemia familiar',
      'Histórico de cirurgia de revascularização do miocárdio anterior ou intervenção coronária percutânea fora do(s) evento(s) cardiovascular(es) aterosclerótico(s) maior(es)',
      'DM', 'Hipertensão arterial', 'Doença renal crônica (TFGe 15–59 mL/min/1,73 m²)', 'Tabagismo atual',
      'LDL-c persistentemente elevado (≥ 100 mg/dL) apesar de terapia com estatina em dose máxima tolerada e ezetimiba',
      'Evento agudo aterosclerótico com menos de 2 anos'],
    CONDICOES_ALTO_RISCO_NOTA: 'DM: diabetes mellitus; LDL-c: colesterol da lipoproteína de baixa densidade; TFGe: taxa de filtração glomerular estimada.',
    // índices que só valem para um tipo de DM (D3): EMAR 0 é de DM1; EAR 0 é de DM2
    SO_DM1_EMAR: [0], SO_DM2_EAR: [0]
  };
  LISTAS.CONDICOES_ADICIONAIS_TEXTO = LISTAS.CONDICOES_ALTO_RISCO.join('; ') + '.';

  /* D3: tipo de DM. Aceita 'dm1' | 'dm2' | true (= DM2, compatível com o TribeMD) | false. */
  function tipoDM(v) { return v === 'dm1' ? 'dm1' : (v === 'dm2' || v === true || v === 1) ? 'dm2' : v === false || v === 0 ? 'nao' : null; }
  var STENO = { nome: 'Steno Type 1 Risk Engine (ST1RE)', url: 'https://steno.shinyapps.io/T1RiskEngine/',
    texto: 'DM1 sem EAR e sem EMAR: a diretriz (Tabela 4.5 e seção 4.6) recomenda estimar o risco com a calculadora Steno Type 1 Risk Engine (ST1RE) quando o DM1 tem menos de 20 anos de duração.',
    aproximacao: 'A classificação como risco intermediário é uma aproximação (linha "intermediário" da Tabela 4.5); a categoria final deve considerar o resultado do ST1RE.' };
  /* D3: remove itens que não se aplicam ao tipo de DM (validação na lógica, não só na tela). */
  function filtrarPorTipo(r) {
    var tipo = tipoDM(r.dm);
    var emar = (r.emar || []).filter(function (i) { return !(tipo === 'dm2' && LISTAS.SO_DM1_EMAR.indexOf(i) >= 0); });
    var ear = (r.ear || []).filter(function (i) { return !(tipo === 'dm1' && LISTAS.SO_DM2_EAR.indexOf(i) >= 0); });
    return { emar: emar, ear: ear };
  }

  /* r: {evento, nEventos(0|1|2), cond2, obstr, dm ('dm1'|'dm2'|true|false), emar:[idx], ear:[idx], dmIdade (só DM2),
         dm1Nenhum (só DM1: confirma nenhum EMAR/EAR), altoRisco, ascvd10, agravante, ldl160}
     Percorre a partir da etapa 1 e para na primeira resposta que falta.
     Retorna {etapa, caminho, final|null, falta|null}. */
  function sbcAvaliar(r) {
    r = r || {};
    var etapa = 1, caminho = [1];
    for (var guarda = 0; guarda < 12; guarda++) {
      var s = passo(etapa, r);
      if (s.final) return { etapa: etapa, caminho: caminho, final: s.final, falta: null, nota: s.nota || null };
      if (s.falta) return { etapa: etapa, caminho: caminho, final: null, falta: s.falta };
      etapa = s.proxima; caminho.push(etapa);
    }
    throw new Error('algoritmo não terminou');
  }

  function passo(etapa, r) {
    var falta = function (c) { return { falta: c }; };
    switch (etapa) {
      case 1: if (r.evento == null) return falta('evento'); return { proxima: r.evento ? 2 : 3 };
      case 2:
        if (r.nEventos == null) return falta('nEventos');
        if (r.nEventos >= 2) return { final: 'extremo' };
        if (r.nEventos === 0) return { final: 'muito_alto' };
        if (r.cond2 == null) return falta('cond2');
        return { final: r.cond2 ? 'extremo' : 'muito_alto' };
      case 3: if (r.obstr == null) return falta('obstr'); return r.obstr ? { final: 'muito_alto' } : { proxima: 4 };
      case 4: if (tipoDM(r.dm) == null) return falta('dm'); return { proxima: tipoDM(r.dm) === 'nao' ? 6 : 5 };
      case 5: {
        var fx = filtrarPorTipo(r);
        if (fx.emar.length > 0) return { final: 'muito_alto' };
        if (fx.ear.length >= 3) return { final: 'muito_alto' };
        if (fx.ear.length >= 1) return { final: 'alto' };
        if (tipoDM(r.dm) === 'dm1') {
          // Tabela 4.5: DM1 sem EAR/EMAR fica na linha "intermediário", com indicação do ST1RE.
          if (r.dm1Nenhum !== true) return falta('dm1Nenhum');
          return { final: 'intermediario', nota: 'st1re' };
        }
        if (r.dmIdade == null) return falta('dmIdade');
        return { final: r.dmIdade ? 'alto' : 'intermediario' };
      }
      case 6: if (r.altoRisco == null) return falta('altoRisco'); return r.altoRisco ? { final: 'alto' } : { proxima: 7 };
      case 7:
        if (r.ascvd10 == null) return falta('ascvd10');
        // O TribeMD guarda o escore com 1 casa (toFixed(1)) e classifica esse valor guardado.
        var esc = arred1(Number(r.ascvd10));
        if (esc >= 20) return { final: 'alto' };
        if (esc >= 5) return { proxima: 8 };
        return { proxima: 9 };
      case 8: if (r.agravante == null) return falta('agravante'); return { final: r.agravante ? 'alto' : 'intermediario' };
      case 9:
        if (r.ldl160 == null) return falta('ldl160');
        if (r.agravante == null) return falta('agravante');
        if (r.ldl160) return { final: r.agravante ? 'alto' : 'intermediario' };
        return { final: r.agravante ? 'intermediario' : 'baixo' };
    }
    throw new Error('etapa inválida');
  }

  var ROTULOS = { baixo: 'Risco Baixo', intermediario: 'Risco Intermediário', alto: 'Risco Alto', muito_alto: 'Risco Muito Alto', extremo: 'Risco Extremo' };
    // Metas: Tabela 5.1 e seção 5.2. Terapias: seção 5.2.1 (baixo) e Recomendações de terapia combinada (p. 21-22).
  var OBS_META = 'Se não atingir a meta com estatina de alta intensidade + ezetimiba: adicionar anti-PCSK9 ou ácido bempedoico, conforme a meta. Intolerância à estatina: terapia combinada adaptada (ex.: ácido bempedoico com ezetimiba ou anti-PCSK9 com ou sem ezetimiba).';
  var METAS = {
    // D8 (seção 5.2.1)
    baixo: { reducao: '≥ 30%', ldl: '< 115 mg/dL', naoHdl: '< 145 mg/dL', terapia: 'Mudanças no estilo de vida. Considerar terapia hipolipemiante se o LDL-c se mantiver ≥ 145 mg/dL a despeito das mudanças no estilo de vida, afastados fatores secundários.' },
    // D9 (seção 5.2.2): só metas
    intermediario: { reducao: '≥ 30%', ldl: '< 100 mg/dL', naoHdl: '< 130 mg/dL', terapia: '' },
    alto: { reducao: '≥ 50%', ldl: '< 70 mg/dL', naoHdl: '< 100 mg/dL', terapia: 'Estatina de alta intensidade + ezetimiba', obs: OBS_META },
    // D10: ácido bempedoico só na observação
    muito_alto: { reducao: '≥ 50%', ldl: '< 50 mg/dL', naoHdl: '< 80 mg/dL', terapia: 'Estatina de alta intensidade + ezetimiba ± anti-PCSK9', obs: OBS_META },
    extremo: { reducao: '≥ 50%', ldl: '< 40 mg/dL', naoHdl: '< 70 mg/dL', terapia: 'Estatina de alta intensidade + ezetimiba + anti-PCSK9', obs: OBS_META }
  };

  /* ---------- texto para copiar (prontuário) ----------
     Formato ajustável: mude MODELO_COPIA. Marcadores:
     {DCV10} {ASCVD10} {IC10} {DAC10} {AVC10} {DCV30} {ASCVD30} {IC30} {MODELO} {CATEGORIA_DCV}
     {SBC} {META_LDL} {META_NAOHDL} {REDUCAO}  */
  var MODELO_COPIA = '-ESCORE PREVENT: DCV 10A:{DCV10} / ASCVD 10A:{ASCVD10} / IC 10A:{IC10}{BLOCO30}{BLOCO_SBC}';
  var MODELO_30 = ' / DCV 30A:{DCV30} / ASCVD 30A:{ASCVD30} / IC 30A:{IC30}';
  var MODELO_SBC = ' / {SBC} (SBC 2025) / META LDL {META_LDL}';

  function semPct(v) { return arred1(v).toFixed(1).replace('.', ','); }

  /* res: retorno de calcular(); idade; sbcFinal: chave ou null; incluir30 opcional */
  function textoCopia(res, idade, sbcFinal, modelo) {
    var t30 = mostrar30Anos(idade);
    var vals = {
      DCV10: semPct(res['10'].total_cvd), ASCVD10: semPct(res['10'].ascvd) + '%', IC10: semPct(res['10'].heart_failure) + '%',
      DAC10: semPct(res['10'].chd) + '%', AVC10: semPct(res['10'].stroke) + '%',
      DCV30: semPct(res['30'].total_cvd) + '%', ASCVD30: semPct(res['30'].ascvd) + '%', IC30: semPct(res['30'].heart_failure) + '%',
      MODELO: res.modelo.toUpperCase(),
      CATEGORIA_DCV: CATEGORIAS_DCV[categoriaDCV(res['10'].total_cvd)].toUpperCase()
    };
    // DCV10 no exemplo vem sem "%"? O exemplo: "DCV 10A:14,7% / ASCVD 10A:9,2% / IC 10A:8,1%". Mantém %.
    vals.DCV10 = vals.DCV10 + '%';
    var bloco30 = t30 ? MODELO_30 : '';
    var blocoSbc = '';
    if (sbcFinal && METAS[sbcFinal]) {
      vals.SBC = ROTULOS[sbcFinal].toUpperCase();
      vals.META_LDL = METAS[sbcFinal].ldl;
      vals.META_NAOHDL = METAS[sbcFinal].naoHdl;
      vals.REDUCAO = METAS[sbcFinal].reducao;
      blocoSbc = MODELO_SBC;
    }
    var t = (modelo || MODELO_COPIA).replace('{BLOCO30}', bloco30).replace('{BLOCO_SBC}', blocoSbc);
    t = t.replace(/\{([A-Z0-9_]+)\}/g, function (m, k) { return vals[k] != null ? vals[k] : m; });
    return t.toUpperCase();
  }

  return {
    definirCoeficientes: definirCoeficientes, SAIDAS: SAIDAS,
    calcular: calcular, escolherModelo: escolherModelo, mostrar30Anos: mostrar30Anos,
    validar: validar, CAMPOS: CAMPOS, ORDEM: ORDEM,
    imc: imc, ckdEpi2021: ckdEpi2021, categoriaIMC: categoriaIMC, categoriaTFG: categoriaTFG, lerEscoreEtapa7: lerEscoreEtapa7, arred1: arred1, pct: pct,
    categoriaDCV: categoriaDCV, CATEGORIAS_DCV: CATEGORIAS_DCV,
    sbcAvaliar: sbcAvaliar, tipoDM: tipoDM, filtrarPorTipo: filtrarPorTipo, STENO: STENO, LISTAS: LISTAS, ROTULOS: ROTULOS, METAS: METAS,
    textoCopia: textoCopia, MODELO_COPIA: MODELO_COPIA
  };
});
