/* Escore Prevent — interface. Reimplementação do fluxo do TribeMD (assistente por etapas do algoritmo
   SBC 2025, calculadoras de IMC e TFG, calculadora PREVENT com "Calcular Risco", cartões de resultado).
   Sem armazenamento: nada vai para localStorage, sessionStorage ou cookies.

   Diferenças deliberadas em relação ao TribeMD (bugs não copiados / pedidos):
   - Etapa 7: "4.9" e "4,9" valem 4,9 (no TribeMD o ponto é descartado durante a digitação e vira 49).
   - IMC 39,91–39,99 recusado (o TribeMD testa >= 40).
   - Resultado anterior some se um novo cálculo for inválido ou se algum dado mudar.
   - "Limpar" da calculadora também limpa o escore da etapa 7 que veio do cálculo.
   - Botão "Copiar resultado" (pedido do Documentos), limitado ao que o TribeMD mostra.
   Decisões do Marcell "conforme a diretriz" (17/12/2026):
   - D2 etapa 3: "obstrução arterial ≥ 50%" (TribeMD: "acima de 50%").
   - D3 etapa 4: Não / DM2 / DM1; etapa 5 separa DM1 (sem regra de idade; sem EAR/EMAR → intermediário + ST1RE),
     esconde o EMAR de DM1 no DM2 e o EAR "DM2 há mais de 10 anos" no DM1.
   - D4 etapa 2: lista completa das condições de alto risco da Tabela 4.2.
   - D6 etapa 3 inclui "HF com CAC > 100 UA" (Tabela 4.4); D7 texto do CAC na etapa 6; D9 intermediário sem cartão
     de terapia; D10 observação do ácido bempedoico; DM1 sem estratificadores avisa que "intermediário" é aproximação.
   (D1, coeficientes de HbA1c da errata, está na lógica/coeficientes.) */
(function () {
  'use strict';
  var L = window.EscorePrevent;
  var raiz = document.getElementById('escore-prevent');
  if (!L || !raiz) return;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ponto(v) { return Number(v).toFixed(1) + '%'; } // TribeMD exibe com ponto: "3.5%"

  /* ===================== estado da calculadora ===================== */
  var CAMPOS_CALC = ['sexo', 'idade', 'ct', 'hdl', 'estatina', 'pas', 'tratHAS', 'dm', 'imc', 'tfg', 'fumante', 'rac', 'hba1c'];
  var ultimo = null;      // {res, idade}
  var escore = null;      // escore da etapa 7 guardado com 1 casa (número) ou null
  var escoreTexto = '';   // texto em edição na etapa 7
  var escoreInvalido = false;

  function lerCalc() {
    var e = {};
    CAMPOS_CALC.forEach(function (k) { var el = $('ep-' + k); e[k] = el ? el.value : ''; });
    return e;
  }

  /* ===================== algoritmo (assistente) ===================== */
  var A;
  function estadoInicialAlgo() {
    return { etapa: 1, evento: null, nEventos: null, cond2: null, obstr: null, dm: null, emar: [], ear: [], dmIdade: null, dm1Nenhum: null, nota: null,
      altoRisco: null, agravante: null, ldl160: null, final: null, origem: null, viaLdl: false };
  }
  A = estadoInicialAlgo();

  var T = {
    titulo: ['', 'Evento Cardiovascular Prévio', 'Quantificação de Eventos', 'Doença Aterosclerótica Significativa', 'Diabetes Mellitus', '', 'Fatores de Alto Risco', 'Cálculo PREVENT', 'Fatores Agravantes de Risco', 'Avaliação complementar de LDL-c'],
    p1: 'Tem evento cardiovascular aterosclerótico prévio (AVC isquêmico, síndrome coronária aguda, revascularização coronária ou doença arterial periférica)?',
    p2: 'Quantos eventos maiores? (Síndrome coronária aguda nos últimos 12 meses, infarto do miocárdio, AVC isquêmico, doença arterial periférica sintomática (histórico de claudicação com índice tornozelo-braquial < 0,85 ou revascularização ou amputação prévia))',
    p2b: 'Apresenta 2 ou mais condições de alto risco?',
    p3: 'Tem obstrução arterial ≥ 50% em território arterial, escore de cálcio coronário (CAC) > 300 UA ou hipercolesterolemia familiar (HF) com CAC > 100 UA?',
    p4: 'O paciente possui diagnóstico de diabetes mellitus?',
    p5e: 'Selecione os EMAR (Estratificadores de Muito Alto Risco) presentes',
    p5a: 'Selecione os EAR (Estratificadores de Alto Risco) presentes',
    p5i: 'DM2 homem ≥ 50 anos ou mulher ≥ 56 anos?',
    p5d1: 'DM1 sem EMAR e sem EAR',
    p5d1b: 'Confirmar: nenhum EMAR nem EAR',
    p6: 'Algum destes fatores presentes?',
    p7: 'Insira o risco de evento aterosclerótico calculado (% em 10 anos). Utilize a calculadora PREVENT abaixo para obter o valor atualizado.',
    p7l: 'Escore PREVENT do risco de evento aterosclerótico (% em 10 anos)',
    p7h: 'Digite um valor entre 0 e 100 (ex.: 15.5)',
    p8: 'Para escores PREVENT entre 5% e 20%, identifique se há fatores agravantes presentes para definir a estratificação final.',
    p9: 'Para escores PREVENT inferiores a 5%, classifique o LDL-c para definir o risco final.'
  };

  function opcoes(lista, atual, campo, classe) {
    return '<div class="ep-opcoes' + (classe ? ' ' + classe : '') + '" role="group">' + lista.map(function (o) {
      return '<button type="button" class="ep-op" data-campo="' + campo + '" data-v="' + o.v + '" aria-pressed="' + (atual === o.v) + '">' + esc(o.r) + '</button>';
    }).join('') + '</div>';
  }
  var SIMNAO = [{ v: true, r: 'Sim' }, { v: false, r: 'Não' }];

  function caixaAgravantes() {
    return '<div class="ep-agrav"><h4>Agravantes de risco presentes?</h4><p>Considere:</p><ul>' +
      L.LISTAS.AGRAVANTES.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('') +
      '</ul><p>A presença de qualquer item acima deve ser considerada um agravante para a estratificação final.</p>' +
      opcoes(SIMNAO, A.agravante, 'agravante') + '</div>';
  }

  function listaItens(itens, sel, campo, ocultos) {
    var n = 0;
    return '<div class="ep-lista">' + itens.map(function (t, i) {
      if (ocultos && ocultos.indexOf(i) >= 0) return '';
      n++;
      return '<button type="button" class="ep-item" data-lista="' + campo + '" data-i="' + i + '" aria-pressed="' + (sel.indexOf(i) >= 0) + '"><span class="ep-n">' + n + '</span><span>' + esc(t) + '</span></button>';
    }).join('') + '</div>';
  }
  // D3: itens que não se aplicam ao tipo de DM escolhido
  function ocultosEmar() { return L.tipoDM(A.dm) === 'dm2' ? L.LISTAS.SO_DM1_EMAR : []; }
  function ocultosEar() { return L.tipoDM(A.dm) === 'dm1' ? L.LISTAS.SO_DM2_EAR : []; }
  function ajustarListasDM() {
    var oe = ocultosEmar(), oa = ocultosEar();
    A.emar = A.emar.filter(function (i) { return oe.indexOf(i) < 0; });
    A.ear = A.ear.filter(function (i) { return oa.indexOf(i) < 0; });
  }

  function cartoesHTML(res, idade) {
    var t30 = L.mostrar30Anos(idade);
    var defs = [['Risco<br>Cardiovascular', 'DCV Total', 'total_cvd'], ['Risco<br>Aterosclerótico', 'ASCVD', 'ascvd'], ['Insuficiência<br>Cardíaca', 'IC', 'heart_failure']];
    return defs.map(function (d) {
      var h = '<div class="ep-cartao"><h3>' + d[0] + '</h3><p class="ep-cartao-sub">' + d[1] + '</p>' +
        '<p class="ep-rot-prazo">Risco em 10 anos</p><div class="ep-v10">' + ponto(res['10'][d[2]]) + '</div>';
      if (t30) h += '<hr><p class="ep-rot-prazo">Risco em 30 anos</p><div class="ep-v30">' + ponto(res['30'][d[2]]) + '</div>';
      return h + '</div>';
    }).join('');
  }

  function renderPasso() {
    var o = A.etapa, h = '<div class="ep-passo" data-etapa="' + o + '">';
    switch (o) {
      case 1:
        h += '<h3>' + T.titulo[1] + '</h3><p class="ep-perg">' + esc(T.p1) + '</p>' + opcoes(SIMNAO, A.evento, 'evento');
        break;
      case 2:
        h += '<h3>' + T.titulo[2] + '</h3><p class="ep-perg">' + esc(T.p2) + '</p>' +
          opcoes([{ v: 0, r: '0 eventos' }, { v: 1, r: '1 evento' }, { v: 2, r: '2 ou mais eventos' }], A.nEventos, 'nEventos', 'ep-3');
        if (A.nEventos === 1) h += '<div class="ep-sub-bloco"><h4>' + T.p2b + '</h4><p class="ep-perg">Condições de alto risco (Tabela 4.2 da diretriz):</p>' +
          '<ul class="ep-cond-lista">' + L.LISTAS.CONDICOES_ALTO_RISCO.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('') + '</ul>' +
          '<p class="ep-nota-rodape">' + esc(L.LISTAS.CONDICOES_ALTO_RISCO_NOTA) + '</p>' + opcoes(SIMNAO, A.cond2, 'cond2') + '</div>';
        break;
      case 3:
        h += '<h3>' + T.titulo[3] + '</h3><p class="ep-perg">' + esc(T.p3) + '</p>' + opcoes([{ v: true, r: 'Sim' }, { v: false, r: 'Não / Sem informação' }], A.obstr, 'obstr');
        break;
      case 4:
        h += '<h3>' + T.titulo[4] + '</h3><p class="ep-perg">' + esc(T.p4) + '</p>' +
          opcoes([{ v: 'dm2', r: 'Sim, DM2' }, { v: 'dm1', r: 'Sim, DM1' }, { v: false, r: 'Não' }], A.dm, 'dm', 'ep-3');
        break;
      case 5: {
        var temEmar = A.emar.length > 0, dm1 = L.tipoDM(A.dm) === 'dm1';
        var oe = ocultosEmar(), oa = ocultosEar();
        h += '<p class="ep-tipo-dm">' + (dm1 ? 'Diabetes mellitus tipo 1 (DM1)' : 'Diabetes mellitus tipo 2 (DM2)') + '</p>';
        h += '<div class="ep-emar"><h4>' + esc(T.p5e) + '</h4>' + listaItens(L.LISTAS.EMAR, A.emar, 'emar', oe) +
          '<p class="ep-contagem">EMAR selecionados: ' + A.emar.length + ' / ' + (L.LISTAS.EMAR.length - oe.length) + '</p></div>';
        if (!temEmar) {
          h += '<div class="ep-sub-bloco"><h4>' + esc(T.p5a) + '</h4>' + listaItens(L.LISTAS.EAR, A.ear, 'ear', oa) +
            '<p class="ep-contagem">EAR selecionados: ' + A.ear.length + ' / ' + (L.LISTAS.EAR.length - oa.length) + '</p></div>';
          if (A.ear.length === 0) {
            if (dm1) h += '<div class="ep-sub-bloco ep-dm1"><h4>' + esc(T.p5d1) + '</h4><p class="ep-perg">' + esc(L.STENO.texto) + ' ' + esc(L.STENO.aproximacao) + '</p>' +
              opcoes([{ v: true, r: T.p5d1b }], A.dm1Nenhum, 'dm1Nenhum') + '</div>';
            else h += '<div class="ep-sub-bloco"><h4>' + esc(T.p5i) + '</h4>' + opcoes(SIMNAO, A.dmIdade, 'dmIdade') + '</div>';
          }
        }
        break;
      }
      case 6: {
        var ar = L.LISTAS.ALTO_RISCO;
        h += '<h3>' + T.titulo[6] + '</h3><div class="ep-ref-caixa"><p>' + T.p6 + '</p><ul><li>' + esc(ar[0]) + '</li><li>' + esc(ar[1]) + '</li><li>' + esc(ar[2]) +
          '<ul>' + L.LISTAS.ALTO_RISCO_SUB.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></li><li>' + esc(ar[3]) + '</li></ul></div>' +
          opcoes(SIMNAO, A.altoRisco, 'altoRisco');
        break;
      }
      case 7:
        h += '<h3>' + T.titulo[7] + '</h3><p class="ep-perg">' + esc(T.p7) + '</p>' +
          '<div class="ep-campo"><label class="ep-rot" for="ep-escore7">' + esc(T.p7l) + '</label>' +
          '<input id="ep-escore7" type="text" inputmode="decimal" placeholder="Ex: 15.5" autocomplete="off" value="' + esc(escoreTexto) + '">' +
          '<p class="ep-ajuda' + (escoreInvalido ? ' ep-invalido' : '') + '" id="ep-escore7-ajuda">' + (escoreInvalido ? 'Valor inválido. ' : '') + esc(T.p7h) + '</p></div>';
        if (ultimo) {
          h += '<div class="ep-caixa-info" id="ep-resumo-auto"><h4>Resumo automático da PREVENT</h4><p>Os riscos abaixo refletem o cálculo mais recente e atualizam automaticamente esta etapa.</p>' +
            '<div class="ep-cartoes">' + cartoesHTML(ultimo.res, ultimo.idade) + '</div></div>';
        } else {
          h += '<div class="ep-caixa-info"><h4>Calculadora PREVENT integrada</h4><p>Utilize a calculadora abaixo para preencher automaticamente o escore nesta etapa.</p><div class="ep-embutida" id="ep-embutida"></div></div>';
        }
        break;
      case 8:
        h += '<h3>' + T.titulo[8] + '</h3><p class="ep-perg">' + esc(T.p8) + '</p>' + caixaAgravantes();
        break;
      case 9:
        h += '<h3>' + T.titulo[9] + '</h3><p class="ep-perg">' + esc(T.p9) + '</p>' +
          opcoes([{ v: true, r: 'LDL-c entre 160-189 mg/dL' }, { v: false, r: 'LDL-c abaixo de 160 mg/dL' }], A.ldl160, 'ldl160');
        if (A.ldl160 !== null) h += caixaAgravantes();
        break;
    }
    return h + '</div>';
  }

  function renderFinal() {
    var f = A.final, m = L.METAS[f];
    return '<div class="ep-final ' + f + '" id="ep-final" data-final="' + f + '"><span class="ep-selo">' + esc(L.ROTULOS[f]) + '</span>' +
      '<p>Classificação final da estratificação de risco cardiovascular aterosclerótico.</p></div>' +
      (A.nota === 'st1re' ? '<div class="ep-caixa-info ep-st1re" id="ep-nota-st1re"><h4>DM1 — Tabela 4.5 da diretriz</h4><p>' + esc(L.STENO.texto) +
        '</p><p>' + esc(L.STENO.aproximacao) + '</p><p><a href="' + L.STENO.url + '" target="_blank" rel="noopener noreferrer">Abrir a calculadora ' + esc(L.STENO.nome) + '</a></p></div>' : '') +
      '<div class="ep-metas' + (m.terapia ? '' : ' ep-so-metas') + '"><div class="ep-meta-card"><h4>Metas Terapêuticas</h4><ul>' +
      '<li><span>Redução de LDL-c</span><b>' + esc(m.reducao) + '</b></li>' +
      '<li><span>Meta primária LDL-c</span><b>' + esc(m.ldl) + '</b></li>' +
      '<li><span>Meta co-primária não HDL-c</span><b>' + esc(m.naoHdl) + '</b></li></ul></div>' +
      (m.terapia ? '<div class="ep-meta-card"><h4>Terapia Recomendada</h4><p>' + esc(m.terapia) + '</p>' +
        (m.obs ? '<p class="ep-meta-obs">' + esc(m.obs) + '</p>' : '') + '</div>' : '') + '</div>' +
      '<div class="ep-final-botoes"><button type="button" class="ep-btn ep-contorno" id="ep-voltar-editar">← Voltar para editar</button>' +
      '<button type="button" class="ep-btn ep-pri" id="ep-nova-avaliacao">Nova avaliação</button></div>';
  }

  function podeAvancar() {
    switch (A.etapa) {
      case 1: return A.evento !== null;
      case 2: return A.nEventos !== null && (A.nEventos !== 1 || A.cond2 !== null);
      case 3: return A.obstr !== null;
      case 4: return A.dm !== null;
      case 5: return A.emar.length > 0 || A.ear.length > 0 || (L.tipoDM(A.dm) === 'dm1' ? A.dm1Nenhum === true : A.dmIdade !== null);
      case 6: return A.altoRisco !== null;
      case 7: return escore !== null;
      case 8: return A.agravante !== null;
      case 9: return A.ldl160 !== null && A.agravante !== null;
    }
    return false;
  }
  function etapaAnterior(e) {
    switch (e) {
      case 2: case 3: return 1;
      case 4: return 3;
      case 5: case 6: return 4;
      case 7: return 6;
      case 8: return 7;
      case 9: return 7;
    }
    return null;
  }

  function concluir(f, origem, nota) { A.final = f; A.origem = origem; A.nota = nota || null; }

  function proximo() {
    if (A.final || !podeAvancar()) return;
    normalizarEscore7();
    var o = A.etapa;
    switch (o) {
      case 1: A.etapa = A.evento ? 2 : 3; break;
      case 2:
        if (A.nEventos >= 2) return concluirE(concluir, 'extremo', 2);
        if (A.nEventos === 0) return concluirE(concluir, 'muito_alto', 2);
        return concluirE(concluir, A.cond2 ? 'extremo' : 'muito_alto', 2);
      case 3: if (A.obstr) return concluirE(concluir, 'muito_alto', 3); A.etapa = 4; break;
      case 4: A.etapa = L.tipoDM(A.dm) === 'nao' ? 6 : 5; break;
      case 5:
        if (A.emar.length > 0) return concluirE(concluir, 'muito_alto', 5);
        if (A.ear.length >= 3) return concluirE(concluir, 'muito_alto', 5);
        if (A.ear.length >= 1) return concluirE(concluir, 'alto', 5);
        if (L.tipoDM(A.dm) === 'dm1') return concluirE(concluir, 'intermediario', 5, 'st1re');
        return concluirE(concluir, A.dmIdade ? 'alto' : 'intermediario', 5);
      case 6: if (A.altoRisco) return concluirE(concluir, 'alto', 6); A.etapa = 7; break;
      case 7:
        if (escore >= 20) return concluirE(concluir, 'alto', 7);
        if (escore >= 5) { A.agravante = null; A.etapa = 8; break; }
        A.agravante = null; A.ldl160 = null; A.viaLdl = true; A.origem = 7; A.etapa = 9; break;
      case 8: return concluirE(concluir, A.agravante ? 'alto' : 'intermediario', 8);
      case 9:
        if (escore !== null && escore < 5) {
          if (A.ldl160) return concluirE(concluir, A.agravante ? 'alto' : 'intermediario', 9);
          return concluirE(concluir, A.agravante ? 'intermediario' : 'baixo', 9);
        }
        break;
    }
    renderAlgo();
  }
  function concluirE(fn, f, origem, nota) { fn(f, origem, nota); renderAlgo(); }

  function retornar() {
    if (A.final) return;
    var o = A.etapa, destino = null;
    if (o === 9 || o === 8) destino = (A.origem && A.origem !== o) ? A.origem : etapaAnterior(o);
    else destino = etapaAnterior(o);
    if (destino == null) return;
    if (o === 9 || o === 8) { A.final = null; A.nota = null; }
    A.etapa = destino;
    renderAlgo();
  }

  function reiniciarAlgo() {
    A = estadoInicialAlgo();
    renderAlgo();
  }
  function voltarEditar() {
    var destino = A.origem || 1;
    A.final = null; A.viaLdl = false; A.nota = null;
    A.etapa = destino;
    renderAlgo();
  }

  function posicionarCalc() {
    var calc = $('ep-calc'), lugar = $('ep-calc-lugar'), emb = $('ep-embutida');
    if (!A.final && A.etapa === 7 && !ultimo && emb) { if (calc.parentNode !== emb) emb.appendChild(calc); }
    else if (calc.parentNode !== lugar.parentNode || calc.previousSibling !== lugar) lugar.parentNode.insertBefore(calc, lugar.nextSibling);
  }

  /* t188: redesenhar o algoritmo move a calculadora embutida (etapa 7) para fora e de volta,
     e mover um nó com o campo focado tira o foco dele. Guarda o campo focado e o cursor e devolve depois. */
  function guardarFoco() {
    var el = document.activeElement;
    if (!el || !raiz.contains(el) || !/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return null;
    var f = { el: el, ini: null, fim: null, dir: undefined };
    try { if (typeof el.selectionStart === 'number') { f.ini = el.selectionStart; f.fim = el.selectionEnd; f.dir = el.selectionDirection; } } catch (e) {}
    return f;
  }
  function devolverFoco(f) {
    if (!f || !f.el.isConnected || document.activeElement === f.el) return;
    if (f.el.closest('[hidden]')) return;
    try { f.el.focus({ preventScroll: true }); } catch (e) { f.el.focus(); }
    if (f.ini !== null) { try { f.el.setSelectionRange(f.ini, f.fim, f.dir); } catch (e) {} }
  }

  function renderAlgo() {
    var focoAntes = guardarFoco();
    var corpo = $('ep-algo-corpo');
    // devolve a calculadora ao lugar antes de redesenhar (para não perdê-la junto com o conteúdo)
    var calc = $('ep-calc'), lugar = $('ep-calc-lugar');
    if (calc.parentNode !== lugar.parentNode) lugar.parentNode.insertBefore(calc, lugar.nextSibling);
    corpo.innerHTML = A.final ? renderFinal() : renderPasso();
    posicionarCalc();
    $('ep-etapa-selo').textContent = A.final ? 'CONCLUÍDO' : 'ETAPA ' + A.etapa + ' DE 9';
    $('ep-barra-preench').style.width = (A.final ? 100 : A.etapa / 9 * 100) + '%';
    var ea = $('ep-escore-atual');
    if (!A.final && A.etapa >= 7 && escore !== null) { ea.hidden = false; ea.innerHTML = 'Escore PREVENT atual: <b>' + escore.toFixed(1) + '%</b>'; }
    else ea.hidden = true;
    $('ep-algo-botoes').hidden = !!A.final;
    $('ep-proximo').disabled = !podeAvancar();
    $('ep-retornar').disabled = etapaAnterior(A.etapa) == null;
    atualizarCopia();
    devolverFoco(focoAntes);
  }

  function normalizarEscore7() {
    var inp = $('ep-escore7');
    if (inp) escoreTexto = inp.value;
    if (escore !== null && !escoreInvalido) escoreTexto = escore.toFixed(1);
  }

  $('ep-algo-corpo').addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.id === 'ep-voltar-editar') return voltarEditar();
    if (b.id === 'ep-nova-avaliacao') return reiniciarAlgo();
    if (b.dataset.campo) {
      var v = b.dataset.v;
      v = v === 'true' ? true : v === 'false' ? false : /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v;
      var c = b.dataset.campo;
      var antes = A[c];
      A[c] = v;
      if (c === 'nEventos' && v !== 1) A.cond2 = null;
      if (c === 'dm' && antes !== v) { A.dmIdade = null; A.dm1Nenhum = null; ajustarListasDM(); }
      renderAlgo();
      return;
    }
    if (b.dataset.lista) {
      var arr = A[b.dataset.lista], i = Number(b.dataset.i), p = arr.indexOf(i);
      if (p >= 0) arr.splice(p, 1); else arr.push(i);
      renderAlgo();
    }
  });
  $('ep-algo-corpo').addEventListener('input', function (ev) {
    if (ev.target.id !== 'ep-escore7') return;
    escoreTexto = ev.target.value;
    var r = L.lerEscoreEtapa7(escoreTexto);
    escore = r.valor; escoreInvalido = r.invalido;
    if (escore === null || escore >= 20) A.agravante = null;
    var ajuda = $('ep-escore7-ajuda');
    ajuda.className = 'ep-ajuda' + (escoreInvalido ? ' ep-invalido' : '');
    ajuda.textContent = (escoreInvalido ? 'Valor inválido. ' : '') + T.p7h;
    $('ep-proximo').disabled = !podeAvancar();
    var ea = $('ep-escore-atual');
    if (escore !== null) { ea.hidden = false; ea.innerHTML = 'Escore PREVENT atual: <b>' + escore.toFixed(1) + '%</b>'; } else ea.hidden = true;
  });
  $('ep-algo-corpo').addEventListener('focusout', function (ev) {
    if (ev.target.id !== 'ep-escore7') return;
    if (escore !== null && !escoreInvalido && ev.target.value !== escore.toFixed(1)) { escoreTexto = escore.toFixed(1); ev.target.value = escoreTexto; }
  });
  $('ep-algo-corpo').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter' && ev.target.id === 'ep-escore7') { ev.preventDefault(); if (podeAvancar()) { proximo(); } }
  });
  $('ep-proximo').addEventListener('click', proximo);
  $('ep-retornar').addEventListener('click', retornar);
  $('ep-reiniciar').addEventListener('click', reiniciarAlgo);

  /* ===================== IMC ===================== */
  function numTxt(v) { var n = Number(String(v).trim().replace(',', '.')); return isFinite(n) ? n : NaN; }
  function atualizarIMC() {
    var alt = numTxt($('ep-altura').value), peso = numTxt($('ep-peso').value), res = $('ep-imc-res');
    if (!(alt > 0) || !(peso > 0) || $('ep-altura').value === '' || $('ep-peso').value === '') { res.hidden = true; return; }
    var v = L.imc(peso, alt), c = L.categoriaIMC(v);
    res.hidden = false;
    res.innerHTML = '<span>IMC</span> <b>' + v.toFixed(1) + ' kg/m²</b> <span class="ep-cat-selo">' + esc(c[0]) + '</span> <span class="ep-subtitulo">' + esc(c[1]) + '</span>';
    // preenche o IMC da PREVENT com 1 casa decimal, como o TribeMD
    var campo = $('ep-imc');
    if (campo.value !== v.toFixed(1)) { campo.value = v.toFixed(1); mudouDado(); }
  }
  $('ep-altura').addEventListener('input', atualizarIMC);
  $('ep-peso').addEventListener('input', atualizarIMC);
  $('ep-imc-limpar').addEventListener('click', function () { $('ep-altura').value = ''; $('ep-peso').value = ''; $('ep-imc-res').hidden = true; if ($('ep-imc').value !== '') { $('ep-imc').value = ''; mudouDado(); } });

  /* ===================== TFG ===================== */
  function atualizarTFG() {
    var sx = $('ep-tfg-sexo').value, idade = numTxt($('ep-tfg-idade').value), cr = numTxt($('ep-cr').value), res = $('ep-tfg-res');
    // sexo e idade da calculadora de TFG são copiados para a PREVENT
    if (sx && $('ep-sexo').value !== sx) { $('ep-sexo').value = sx; mudouDado(); }
    if ($('ep-tfg-idade').value !== '' && $('ep-idade').value !== $('ep-tfg-idade').value) { $('ep-idade').value = $('ep-tfg-idade').value; mudouDado(); }
    if (!sx || !(idade > 0) || !(cr > 0) || idade > 120 || cr > 20) { res.hidden = true; return; }
    var v = L.ckdEpi2021(cr, idade, sx === 'F'), vr = Math.round(v * 10) / 10, c = L.categoriaTFG(vr);
    res.hidden = false;
    res.innerHTML = '<span>TFG Estimada</span> <b>' + vr.toFixed(1) + ' mL/min/1.73m²</b> <span class="ep-cat-selo">' + esc(c[0]) + '</span> <span class="ep-subtitulo">' + esc(c[1]) + '</span>';
    var campo = $('ep-tfg');
    if (campo.value !== String(vr)) { campo.value = String(vr); mudouDado(); }
  }
  /* t189: a Idade da calculadora PREVENT (ao lado de Sexo) preenche automaticamente a Idade da calculadora de TFG.
     Sentido PREVENT -> TFG; o sentido antigo TFG -> PREVENT continua igual quando a idade é digitada na própria TFG.
     Mexe só em valores: não muda o foco. */
  function sincronizarIdadeTFG() {
    var v = $('ep-idade').value;
    if ($('ep-tfg-idade').value !== v) $('ep-tfg-idade').value = v;
    recalcularTFG();
  }
  /* t191: o Sexo da calculadora PREVENT (ao lado de Idade) preenche automaticamente o Sexo da calculadora de TFG.
     Sentido PREVENT -> TFG; o sentido antigo TFG -> PREVENT continua igual quando o sexo é escolhido na própria TFG.
     Mexe só em valores: não muda o foco e não dispara eventos (sem loop). */
  function sincronizarSexoTFG() {
    var v = $('ep-sexo').value;
    if ($('ep-tfg-sexo').value !== v) $('ep-tfg-sexo').value = v;
    recalcularTFG();
  }
  /* t192: Creatinina ao lado de Tabagismo (PREVENT) <-> Creatinina da calculadora de TFG, nos dois sentidos.
     A TFG recalculada alimenta o eGFR da PREVENT (como já fazia a creatinina da calculadora de TFG). */
  function sincronizarCrTFG(origem) {
    var de = $(origem), para = $(origem === 'ep-cr-prev' ? 'ep-cr' : 'ep-cr-prev');
    if (para.value !== de.value) para.value = de.value;
  }
  function recalcularTFG() {
    var sx = $('ep-tfg-sexo').value, idade = numTxt($('ep-tfg-idade').value), cr = numTxt($('ep-cr').value), res = $('ep-tfg-res');
    if (!sx || !(idade > 0) || !(cr > 0) || idade > 120 || cr > 20) { res.hidden = true; return; }
    var v = L.ckdEpi2021(cr, idade, sx === 'F'), vr = Math.round(v * 10) / 10, c = L.categoriaTFG(vr);
    res.hidden = false;
    res.innerHTML = '<span>TFG Estimada</span> <b>' + vr.toFixed(1) + ' mL/min/1.73m²</b> <span class="ep-cat-selo">' + esc(c[0]) + '</span> <span class="ep-subtitulo">' + esc(c[1]) + '</span>';
    var campo = $('ep-tfg');
    if (campo.value !== String(vr)) { campo.value = String(vr); mudouDado(); }
  }
  ['ep-tfg-sexo', 'ep-tfg-idade', 'ep-cr'].forEach(function (id) {
    var f = function () { if (id === 'ep-cr') sincronizarCrTFG('ep-cr'); atualizarTFG(); }; // t192: TFG -> Creatinina ao lado de Tabagismo
    $(id).addEventListener('input', f); $(id).addEventListener('change', f);
  });
  $('ep-cr-prev').addEventListener('input', function () { sincronizarCrTFG('ep-cr-prev'); recalcularTFG(); }); // t192: ao lado de Tabagismo -> TFG
  $('ep-tfg-limpar').addEventListener('click', function () { $('ep-tfg-sexo').value = ''; $('ep-tfg-idade').value = ''; $('ep-cr').value = ''; $('ep-cr-prev').value = ''; $('ep-tfg-res').hidden = true; if ($('ep-tfg').value !== '') { $('ep-tfg').value = ''; mudouDado(); } });

  /* ===================== calculadora PREVENT ===================== */
  function abas(opc) {
    $('ep-aba-obrig').setAttribute('aria-selected', String(!opc));
    $('ep-aba-opc').setAttribute('aria-selected', String(opc));
    $('ep-painel-obrig').hidden = opc;
    $('ep-painel-opc').hidden = !opc;
  }
  $('ep-aba-obrig').addEventListener('click', function () { abas(false); });
  $('ep-aba-opc').addEventListener('click', function () { abas(true); });

  function limparResultado() {
    ultimo = null;
    $('ep-resultados').hidden = true;
    $('ep-cartoes').innerHTML = '';
  }
  function mudouDado() {
    // qualquer alteração invalida o resultado anterior e o escore da etapa 7 (como no TribeMD)
    var tinhaResumo = !!ultimo;
    limparResultado();
    escore = null; escoreTexto = ''; escoreInvalido = false;
    $('ep-msgs').innerHTML = '';
    raiz.querySelectorAll('.ep-campo.ep-erro').forEach(function (c) { c.classList.remove('ep-erro'); });
    if (A.etapa === 7 || tinhaResumo) renderAlgo(); else atualizarCopia();
  }
  $('ep-form').addEventListener('input', function (ev) {
    if (ev.target.id === 'ep-idade') sincronizarIdadeTFG(); // t189: Idade da PREVENT -> Idade da calculadora de TFG
    if (ev.target.id === 'ep-sexo') sincronizarSexoTFG(); // t191 (select também dispara input ao mudar)
    if (ev.target.matches('[data-num]')) mudouDado();
  });
  $('ep-form').addEventListener('change', function (ev) {
    if (ev.target.id === 'ep-sexo') sincronizarSexoTFG(); // t191: Sexo da PREVENT -> Sexo da calculadora de TFG
    if (ev.target.matches('[data-sel]')) mudouDado();
  });

  function mostrarErros(val) {
    var msgs = [];
    val.erros.forEach(function (e) { if (msgs.indexOf(e.msg) < 0) msgs.push(e.msg); });
    $('ep-msgs').innerHTML = msgs.length ? '<ul>' + msgs.map(function (m) { return '<li>' + esc(m) + '</li>'; }).join('') + '</ul>' : '';
    raiz.querySelectorAll('.ep-campo.ep-erro').forEach(function (c) { c.classList.remove('ep-erro'); });
    val.erros.forEach(function (e) { var c = raiz.querySelector('.ep-campo[data-campo="' + e.campo + '"]'); if (c) c.classList.add('ep-erro'); });
    if (val.erros.some(function (e) { return e.campo !== 'rac' && e.campo !== 'hba1c'; })) abas(false);
    else if (val.erros.length) abas(true);
  }

  function calcular() {
    var val = L.validar(lerCalc());
    if (!val.ok) { limparResultado(); mostrarErros(val); if (A.etapa === 7) renderAlgo(); else atualizarCopia(); return; }
    $('ep-msgs').innerHTML = '';
    var res = L.calcular(val.valores);
    ultimo = { res: res, idade: val.valores.idade };
    // etapa 7 recebe o ASCVD em 10 anos já com 1 casa decimal
    escore = Number(res['10'].ascvd.toFixed(1)); escoreTexto = escore.toFixed(1); escoreInvalido = false;
    $('ep-cartoes').innerHTML = cartoesHTML(res, ultimo.idade);
    $('ep-nota60').hidden = !(ultimo.idade >= 60);
    $('ep-resultados').hidden = false;
    renderAlgo();
  }
  $('ep-calcular').addEventListener('click', calcular);

  function limparCalc() {
    CAMPOS_CALC.forEach(function (k) { $('ep-' + k).value = ''; });
    $('ep-dm').value = '0'; // t191: Diabetes volta ao padrão "Não"
    $('ep-cr-prev').value = ''; // t192
    limparResultado();
    escore = null; escoreTexto = ''; escoreInvalido = false;
    $('ep-msgs').innerHTML = '';
    raiz.querySelectorAll('.ep-campo.ep-erro').forEach(function (c) { c.classList.remove('ep-erro'); });
    abas(false);
    renderAlgo();
  }
  $('ep-limpar').addEventListener('click', function () { limparCalc(); sincronizarIdadeTFG(); sincronizarSexoTFG(); sincronizarCrTFG('ep-cr-prev'); recalcularTFG(); });

  // Enter em campo numérico calcula
  $('ep-form').addEventListener('keydown', function (ev) { if (ev.key === 'Enter' && ev.target.matches('input')) { ev.preventDefault(); calcular(); } });

  /* ===================== copiar ===================== */
  function sbcFinalAtual() {
    // usa o resultado do assistente quando concluído; com evento prévio o PREVENT não entra
    return A.final || null;
  }
  function atualizarCopia() {
    var pre = $('ep-copia-texto'), btn = $('ep-copiar');
    if (!ultimo) { pre.textContent = '—'; btn.disabled = true; return; }
    var f = sbcFinalAtual();
    pre.textContent = L.textoCopia(ultimo.res, ultimo.idade, f);
    btn.disabled = false;
  }
  function copiarAntigo(txt) {
    var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} document.body.removeChild(ta); return ok;
  }
  $('ep-copiar').addEventListener('click', function () {
    var txt = $('ep-copia-texto').textContent;
    var fim = function (ok) { $('ep-copia-msg').textContent = ok ? 'Copiado' : 'Não foi possível copiar'; setTimeout(function () { $('ep-copia-msg').textContent = ''; }, 2000); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(function () { fim(true); }, function () { fim(copiarAntigo(txt)); });
    else fim(copiarAntigo(txt));
  });

  function limparTudo() {
    limparCalc();
    $('ep-imc-limpar').click(); $('ep-tfg-limpar').click();
    reiniciarAlgo();
  }

  renderAlgo();
  window.EscorePreventUI = {
    limpar: limparTudo,
    estado: function () { return { algo: JSON.parse(JSON.stringify(A)), escore: escore, resultado: ultimo ? JSON.parse(JSON.stringify(ultimo)) : null, copia: $('ep-copia-texto').textContent }; }
  };
})();
