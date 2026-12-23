# Receituário

Site de arquivo único (`index.html`, sem backend). Tudo roda no navegador; nada é enviado a um servidor.

- Barra superior: abas **Exames**, **Atendimentos** e **Receituários**, seletor de tipo (quando a aba tem mais de um modelo), Limpar, Copiar e **Baixar Word (.docx)**. Cada aba guarda o texto ao trocar. Novos modelos entram em `TIPOS` e no array `ABAS` da aba.
- A folha A4 (timbre de Congonhal) é o editor: o que se digita ou cola vira MAIÚSCULAS na hora, em Calibri 11, estilo RECEITA. A colagem entra como texto puro.
- Ao trocar o tipo (ou em Limpar), a folha já vem com a estrutura do modelo: `NOME:`, cabeçalho ou `SOLICITO:` com o exame, HD padrão quando houver, e a data de hoje fixa no fim (não editável). O cursor começa depois de `NOME:`.
- Linhas de um mesmo bloco ficam juntas; o espaço de 8 pt aparece só entre blocos (linha em branco, itens, cabeçalhos e campos).
- Aceita a saída do Transcritor de Receita Médica colada na folha.
- Fonte: `src/core.js`, `src/tpl.html`, `build.py` (gera o `index.html`), `test/test.js` (`node test/test.js`).
- Status: prévia local, ainda não publicado.

## t141 (publicado em 17/12/2026, commit da7c903) — cache documentos-v14
- **Pasta por tela**: o botão de pasta da barra vale para a tela atual e mostra "Pasta da receita:", "Pasta do risco cirúrgico:", "Pasta dos exames:", "Pasta dos atendimentos:", "Pasta das prescrições padrão:" ou "Pasta dos encaminhamentos:" com o nome da pasta escolhida. Cada pasta fica no IndexedDB `documentos-config` com a chave `pasta:<tela>` (só o handle). O risco cirúrgico fica na aba Atendimentos; as consultas/texto livre usam "Pasta dos atendimentos". A pasta única antiga (chave `pasta`) continua valendo nas telas que ainda não têm pasta própria (aparece como "(pasta anterior)").
- **Arquivo já existe**: ao salvar na pasta, se já houver arquivo com o mesmo nome, abre um diálogo com **Substituir** (grava por cima, fica um arquivo só), **Salvar como novo** (mantém o existente e grava "nome (2).docx", "nome (3).docx"…, porque a mesma pasta não aceita dois arquivos com exatamente o mesmo nome) e **Cancelar** (Esc ou clique fora também cancelam). Vale para Baixar Word e Baixar selecionados em todas as telas.
- **Imprimir selecionados**: sem nada marcado na lista (Prescrições padrão ou Exames), antes só aparecia "Marque pelo menos um exame." e nada era impresso, mesmo com o documento na tela. Agora imprime o documento que está na tela. Se a lista foi usada e tudo foi desmarcado (tela em branco), continua avisando. O mesmo vale para Baixar selecionados.
- **Aba Encaminhamentos**: folha com timbre, seletor "Especialidade", Copiar, Baixar Word, Imprimir e pasta própria. Por enquanto só o item "Exemplo — especialidade a definir" e o texto "[EXEMPLO — TEXTO DO ENCAMINHAMENTO A DEFINIR]", até o Marcell enviar as especialidades e os modelos (acrescentar em `TIPOS` e em `ABAS` → encaminhamentos, em `src/core.js`). Arquivo: "ENCAMINHAMENTO - <NOME>.docx".
- Teste novo: `node test/t141.test.js` (Chrome headless, desktop e 390px, pastas reais simuladas com OPFS). Prévias em `previas/`.
- Limitação: em navegador sem escolha de pasta (celular, Safari, Firefox) o arquivo é baixado pelo download comum; o site não consegue ver se já existe arquivo com o mesmo nome nem substituí-lo — o navegador decide (normalmente salva como "nome (1).docx").

## t147 (prévia local, não publicado) — login e Locais de Atendimento — cache documentos-v15

### Login
- Antes de tudo aparece a tela de login (Usuário e Senha). Usuário: `marcell`. Depois do login vem a tela **Locais de Atendimento**; depois de escolher o local, o app.
- É uma trava simples no navegador, sem servidor. O código e o hash são públicos, então ela evita acesso casual, mas não substitui proteção de servidor.
- O `build.py` lê a senha da variável de ambiente `DOCUMENTOS_LOGIN_SENHA` e grava no `index.html` só o hash **PBKDF2-SHA256** (salt aleatório de 16 bytes, 600 000 iterações). A senha não é gravada nem impressa (o build só diz se usou a variável ou a senha provisória).
- **Enquanto `DOCUMENTOS_LOGIN_SENHA` não existir**, o build usa uma senha fictícia provisória de teste e a tela de login mostra o aviso "Senha provisória de teste". Não publicar assim.
- Trocar a senha: `DOCUMENTOS_LOGIN_SENHA='a nova senha' python3 build.py` e publicar o `index.html` gerado. Não escrever a senha em arquivo do projeto.
- Sessão: `sessionStorage` guarda só `documentos-logado` e `documentos-local-sessao`; `localStorage` guarda só `documentos-ultimo-local`. Nenhum dado de paciente. Recarregar mantém a sessão; fechar a aba encerra. **Sair** apaga a sessão. Senha ou usuário errado mostra "Usuário ou senha incorretos.".

### Locais de Atendimento
- Botões, nesta ordem: Prefeitura de Congonhal, Íntegra, Imesp, Mais Saúde, Pronto Atendimento.
- Configuração por local: lista `LOCAIS` em `src/core.js` (procure `var LOCAIS`). Cada item tem `id`, `nome`, `cidade` (texto antes da data, "CIDADE, d de mês de aaaa") e `timbre`.
  - `timbre: null` = timbre atual (Prefeitura de Congonhal). Hoje todos estão assim, provisoriamente.
  - Para um timbre próprio: criar `assets/locais/<nome-do-timbre>/` com `logo.png` (ou .jpg), `endereco.jpg` (ou .png) e `header1.xml` (cabeçalho do Word, como `assets/header1.xml`), e pôr `timbre: '<nome-do-timbre>'` no local. O build embute esses arquivos em `ASSETS.locais`.
  - Cidade: trocar `'[CIDADE A DEFINIR]'` pela cidade do local. Hoje só a Prefeitura de Congonhal usa `CONGONHAL`; os outros mostram `[CIDADE A DEFINIR]`.
- A troca vale na tela, no Word e na impressão, inclusive nas páginas da lista de marcados. Se a linha da data foi editada e não começa mais pela cidade, ela não é alterada.
- A barra mostra "Local: <nome>" (e "(timbre provisório)" quando o local ainda usa o timbre atual), com **Trocar local** e **Sair**.
- As pastas de salvamento por tela continuam globais (não mudam com o local). [Substituído no t153: agora são por local e por tela.]
- Testes: `node test/t147.test.js`. As suítes antigas passam pelo login com `test/login-t147.js`.

## t153 — pastas de salvamento por local e por tela (prévia, não publicada)

- Cada local de atendimento tem as suas pastas, uma por tela. A chave no IndexedDB é `pasta:<idLocal>:<tela>` e guarda só o handle da pasta.
- Migração: as pastas escolhidas antes (`pasta:<tela>` do t141 e a pasta única antiga `pasta`) passam a valer para a **Prefeitura de Congonhal**, copiadas para `pasta:congonhal:<tela>` só quando essa chave ainda não existe. As chaves antigas ficam guardadas, mas não são mais lidas.
- Os outros locais começam sem pasta ("nenhuma (o arquivo será baixado)") e nunca herdam a de Congonhal.
- O rótulo da barra mostra a pasta da tela atual no local ativo e é atualizado na hora ao trocar de local. O diálogo Substituir / Salvar como novo / Cancelar continua valendo por pasta.
- Cache do service worker: `documentos-v16`.
- Build: rode sempre `python3 build.py` com `DOCUMENTOS_LOGIN_SENHA` definida; sem ela o build volta à senha provisória.
- Testes: `node test/t153.test.js`.


## t165 (prévia local, não publicado) — aba Escore Prevent — cache documentos-v17
- Módulo em `src/prevent/` (cópia de `/workspace/prevent/modulo/`: `prevent-coef.js`, `escore-prevent-logica.js`, `escore-prevent-ui.js`, `escore-prevent.css`, `escore-prevent.html`). O `build.py` embute tudo no `index.html` (marcadores `@@PREVENT_*@@` em `src/tpl.html`).
- Para atualizar: copie os 5 arquivos de `/workspace/prevent/modulo/` para `src/prevent/`, rode `python3 build.py` com `DOCUMENTOS_LOGIN_SENHA` definida e suba a versão do cache em `sw.js`.
- A aba não é um tipo de documento: esconde a folha, o Tipo e os botões Copiar, Word, pasta e Imprimir; o "Limpar" da barra limpa o Prevent. Nada é gravado (sem localStorage, sessionStorage ou cookies).
- Testes: `node test/t165.test.js` (Chrome, desktop e 390 px, gera as prévias `previas/t165-*.png`). Os testes de abas do t141 e do chrome-editor passaram a esperar a aba nova.
- Cache do service worker: `documentos-v17`.


## t172 (prévia local, não publicado): login "Manter conectado por 6 h", Sair e senha salva pelo navegador (cache documentos-v19)
- Caixa **"Manter conectado por 6 h"** na tela de login, marcada por padrão.
  - Marcada, com login certo: grava em `localStorage` a chave `documentos-sessao-persistente` = `{"logado":true,"expira":<hora do login + 6 h, em ms>,"local":<id do local ou null>}`.
  - A janela é fixa a partir do login e não se renova com o uso.
  - Ao abrir o site sem sessão na aba: se a chave existe e não venceu, pula o login. Vai direto ao app com o local salvo, ou à tela Locais se nenhum local foi escolhido.
  - Se venceu, a chave é apagada e o login é pedido. Isso vale também com a página aberta: a validade é conferida a cada minuto e ao voltar para a aba.
  - Desmarcada: comportamento anterior, só `sessionStorage` (fechar a aba encerra).
- **Sair** (barra e tela de locais) apaga a sessão da aba e a chave persistente e volta ao login. O usuário `marcell` volta preenchido.
- **Salvar a senha pelo navegador:** formulário real com `name="username"`, `autocomplete="username"` e valor `marcell`, e senha com `autocomplete="current-password"`. O envio é real, com `preventDefault`.
  - Depois do login certo, chama `navigator.credentials.store(new PasswordCredential(form))` quando o navegador tem essa API. Se não tiver, ou se falhar, segue sem aviso.
  - O formulário continua no DOM, só escondido por CSS.
- **LGPD / armazenamento:**
  - `localStorage` guarda só `documentos-ultimo-local` (último local usado) e `documentos-sessao-persistente` (flag de logado, validade e local da sessão de 6 h).
  - `sessionStorage` guarda só `documentos-logado` e `documentos-local-sessao`.
  - Nunca há senha, hash de senha nem dado de paciente. Sem cookies.
- Testes: `node test/t172.test.js`. Gera as prévias `previas/t172-*.png`.

## t178 — Imesp e Mais Saúde no Padrão Softclyn em todas as abas (cache documentos-v21)
- Em **Imesp** e **Mais Saúde**, as abas **Conversão, Exames, Atendimentos, Receituários, Prescrições padrão e Encaminhamentos** usam o núcleo do Padrão Softclyn (`src/conversao-core.js`, cópia do `src/core.js` do Padrão Softclyn; só o nome global muda para `SoftclynReceituario`): folha sem timbre/logo, DejaVu Serif Condensed 11 pt, entrelinha 14,6 pt, margens de 20 mm, sem `NOME:`, `SOLICITO:`, `USO ORAL CONTÍNUO:`/`USO ORAL:`, sem cidade, sem data e sem a linha de assinatura do risco cirúrgico; colagem de qualquer fonte tratada como no Softclyn; Word (.docx) e nomes de arquivo iguais aos do Softclyn (ex.: `receita-dd-mm-aaaa.docx`). Encaminhamentos segue o mesmo padrão (arquivo `encaminhamento-dd-mm-aaaa.docx`).
- Botão **"Copiar Softclyn"** (antes "Copiar HTML simples") nas 6 abas desses dois locais, com a mesma saída (text/html mínimo + text/plain) e a mesma resposta da Conversão. O "Copiar" continua nas outras abas (nesses locais, como o "Copiar" do Softclyn: só texto puro) e segue fora só da Conversão.
- **Congonhal, Íntegra e Pronto Atendimento** e o **Escore Prevent** não mudam. Ao trocar entre um local Softclyn (Imesp/Mais Saúde) e um local com timbre, as folhas recomeçam no formato do novo local (nada passa de um formato para o outro); entre Imesp e Mais Saúde a folha continua, como antes. Pastas seguem por local e tela (`pasta:<idLocal>:<tela>`).
- Testes: `node test/t178.test.js` (Chrome; compara tipo a tipo com o Padrão Softclyn em /workspace/documentos-softclyn e Congonhal/Íntegra/Pronto Atendimento com a versão publicada antes em /workspace/documentos-t141/repo-publicacao). Prévias `previas/t178-*.png`. `chrome-editor.js` aceita a porta em `CE_HTTP`.

## t186 — Redesign visual Opção A e cores discretas por local (cache documentos-v22)
- **Layout Opção A**: menu lateral fixo à esquerda com identificação do aplicativo, seletor rápido de local em 1 clique, abas verticais com ícones discretos e botão **Sair** no rodapé; barra superior branca limpa de 1 linha acima da folha A4 (no celular `<= 768px`, menu lateral recolhível via botão `☰` + seletor rápido de local no topo, sem rolagem horizontal).
- **Paleta discreta por local**:
  - **Imesp**: Verde (`#1B6B53`)
  - **Mais Saúde**: Amarelo/Bege (`#8C6B1F` / `#C9A449`)
  - **Prefeitura de Congonhal**: Azul (`#1D5B9B`)
  - **Íntegra**: Cinza (`#4A5568` / `#64748B`)
  - **Pronto Atendimento**: Terracota suave (`#9B3B3B` / `#B84A4A`)
- **Chip de pasta compacto**: exibe apenas o ícone de pasta + nome da pasta selecionada (ou `Download` quando nenhuma pasta foi escolhida), sem a palavra "Pasta", mantendo pastas por local e por tela (`pasta:<idLocal>:<tela>`).
- **Hierarquia real de botões**: em Imesp e Mais Saúde, **Copiar Softclyn** é o botão primário na cor do local (com "Copiar" fora apenas na Conversão); em Congonhal, Íntegra e Pronto Atendimento, **Imprimir** é o botão primário na cor do local e **Baixar Word** é secundário destacado. Sem atalhos de teclado nem dicas de atalho.
- **Toast flutuante**: confirmações (`#msg`) exibidas no canto inferior direito quando ativas e ocultas quando vazias.
- **Impressão (`@media print`) e Escore Prevent**: sidebar, barra de ações, toast, checklist e painel de conferência ocultos na impressão; folha A4 e Escore Prevent preservados.
- Cache do service worker: `documentos-v22` (mantendo `documentos-vendor-v1`).
- Testes: `node test/t186.test.js` + todas as suítes anteriores (`test.js`, `transcritor.test.js`, `chrome-editor.js`, `t141`, `t147`, `t153`, `t165`, `t172`, `t174`, `t178`). Prévias em `previas/t186-*.png`.

## t188/t189 — Escore Prevent: foco ao digitar e Idade automática na Calculadora de TFG (cache documentos-v23)
- **t188 (foco)**: na **etapa 7** do algoritmo SBC 2025 a calculadora PREVENT fica embutida dentro do algoritmo (`#ep-embutida`). A cada alteração de um campo, `mudouDado()` redesenha o algoritmo (`renderAlgo()`), que primeiro tira a calculadora embutida de lá (para não perdê-la ao trocar o conteúdo) e depois a recoloca. Mover no DOM um nó que contém o campo focado faz o navegador tirar o foco dele: depois de cada dígito o cursor saía e o dígito seguinte não entrava. Correção em `src/prevent/escore-prevent-ui.js`: `renderAlgo()` guarda o campo focado e a posição do cursor antes de redesenhar e os devolve no fim, se o campo continuar na página. Fórmulas, regras da Diretriz SBC 2025 e o botão Copiar resultado não mudaram.
- **t189 (Idade da TFG)**: a **Idade** da calculadora PREVENT (ao lado de Sexo), ao ser preenchida, editada ou limpa, é copiada automaticamente para a **Idade** da **Calculadora de TFG (CKD-EPI 2021)**, que é recalculada (e o eGFR da PREVENT acompanha, como já acontecia). O **Limpar** da calculadora PREVENT também limpa a idade espelhada. O sentido antigo (digitar a idade/sexo na própria calculadora de TFG copia para a PREVENT) continua igual. O **Sexo** da PREVENT não é copiado para a TFG (continua como antes; só o sentido TFG → PREVENT existe).
- Largura do campo **PAS (mmHg)**: menor que Idade/Colesterol/HDL desde a criação do módulo (PAS, Tratamento HAS, Diabetes, IMC, eGFR e Tabagismo usam `ep-terco`, 1/3 da linha; os demais, metade). Não é efeito do redesign t186 e não foi alterada.
- Cache do service worker: `documentos-v23` (mantendo `documentos-vendor-v1`).
- Testes: `node test/t188.test.js` (Chrome, teclado real via CDP, foco conferido após cada tecla). Prévias `previas/t188-prevent-desktop.png` e `previas/t188-prevent-tfg-desktop.png`.

## t191/t192 — Escore Prevent: Sexo automático na Calculadora de TFG, Diabetes padrão "Não" e Creatinina ao lado de Tabagismo (cache documentos-v24)
- **t191 (Sexo da TFG)**: o **Sexo** da calculadora PREVENT (ao lado de Idade), ao ser marcado, alterado ou limpo, é copiado automaticamente para o **Sexo** da **Calculadora de TFG (CKD-EPI 2021)**, que é recalculada (e o eGFR da PREVENT acompanha). O **Limpar** da calculadora PREVENT também limpa o sexo espelhado (como já fazia com a idade). O sentido antigo (escolher sexo/idade na própria calculadora de TFG copia para a PREVENT) continua igual; a sincronização só mexe em valores, sem disparar eventos, então não há loop e o foco não muda.
- **t191 (Diabetes padrão "Não")**: o campo **Diabetes** (`#ep-dm`) da calculadora PREVENT já vem **Não** ao abrir e volta a **Não** após **Limpar** (da calculadora ou da barra); pode ser alterado para **Sim** normalmente. A pergunta de diabetes da etapa 4 do algoritmo SBC 2025 é independente e não mudou; fórmulas, regras da Diretriz SBC 2025 e o botão Copiar resultado não mudaram.
- **t192 (Creatinina ao lado de Tabagismo)**: novo campo **Creatinina (mg/dL)** (`#ep-cr-prev`) logo depois de **Tabagismo**, na mesma linha de eGFR | Tabagismo | Creatinina (1/3 cada, mesma largura dos demais campos de 1/3; no celular, empilhado). Digitar, editar ou limpar esse campo atualiza a **Creatinina** da Calculadora de TFG, que recalcula a TFG e preenche o **eGFR** da PREVENT. O sentido inverso também vale: digitar/limpar a creatinina na calculadora de TFG, ou usar **Limpar calculadora** da TFG ou **Limpar** da PREVENT, atualiza o campo ao lado de Tabagismo. A creatinina não é entrada direta do PREVENT (entra pelo eGFR) e não é obrigatória.
- Cache do service worker: `documentos-v24` (mantendo `documentos-vendor-v1`).
- Testes: `node test/t191.test.js` (Chrome, teclado real via CDP, foco conferido após cada tecla, inclusive na etapa 7; `BASE_URL=https://marcellpaolinelli.github.io/documentos/` roda contra o site publicado). Prévias `previas/t191-prevent-desktop.png` e `previas/t191-prevent-tfg-desktop.png`.

## t203 — Encaminhamentos padrão (cache documentos-v25)
- O item provisório `enc-exemplo` ("Exemplo — especialidade a definir") foi substituído por **12 especialidades em ordem alfabética**, cada uma com suas **causas padrão** aprovadas pelo Marcell: Cirurgia Vascular (DAOP; aneurisma de aorta abdominal; insuficiência venosa crônica / varizes), Endocrinologia (diabetes descompensada; obesidade; síndrome metabólica; hipotireoidismo; hipertireoidismo), Gastroenterologia (gastrite; DRGE), Hematologia (anemia a esclarecer; investigação de trombofilia), Nefrologia (doença renal crônica; proteinúria), Neurologia (tontura / síncope com investigação cardiológica dentro da normalidade; seguimento pós-AVC / AIT), Nutricionista (diabetes descompensada; obesidade; síndrome metabólica), Otorrinolaringologia (vertigem / tontura com investigação cardiológica dentro da normalidade; avaliação de via aérea superior por ronco / SAOS), Pneumologia (dispneia a esclarecer com exames cardiovasculares dentro da normalidade; DPOC; cessação de tabagismo; Síndrome da Apneia Obstrutiva do Sono acentuada), Psicologia e Psiquiatria (transtorno de ansiedade; transtorno depressivo; insônia) e Urologia (disfunção erétil; sintomas prostáticos / HPB).
- **Painel "Causas padrão"** (`#causas-enc`, mesmo visual do checklist de Exames/Prescrições): ao lado da folha no desktop, acima da folha e recolhível no celular (≤ 768 px), oculto na impressão. Lista as causas da especialidade escolhida no seletor **Especialidade**.
- Marcar uma ou várias causas reescreve só a frase da folha (1 único encaminhamento, sem pilha): `ENCAMINHAMENTO` + `Encaminho paciente para avaliação com [Especialidade].` (0 causas) ou `... devido a [causa 1], [causa 2] e [causa 3].` (a folha exibe em maiúsculas, como os demais documentos). `NOME:` digitado e complementos escritos na folha são mantidos; a folha continua editável. **Limpar** desmarca as causas e restaura o modelo base (e limpa o `NOME:`, como nos demais documentos).
- Formatos por local inalterados: Imesp e Mais Saúde no Padrão Softclyn (sem timbre, sem `NOME:`, **Copiar Softclyn**, `encaminhamento-dd-mm-aaaa.docx`); Congonhal, Íntegra e Pronto Atendimento com timbre, `NOME:`, **Imprimir** e `ENCAMINHAMENTO - <NOME>.docx`.
- Para acrescentar ou mudar causas: editar a lista `ENCAMINHAMENTOS` em `src/core.js` e rodar `python3 build.py`.
- Cache do service worker: `documentos-v25` (mantendo `documentos-vendor-v1`).
- Testes: `node test/t203.test.js` (Chrome headless; `BASE_URL` opcional para o site publicado) + suítes anteriores. Prévias em `previas/t203-*.png`.

## t205–t209 — Encaminhamentos: nova ordem, iniciais maiúsculas nas causas e modelo do Marcell (cache documentos-v26)
- **t205/t206 (ordem)**: o seletor **Especialidade** segue a ordem pedida pelo Marcell, nos 5 locais (inclusive no Padrão Softclyn de Imesp e Mais Saúde): Endocrinologia, Nutricionista, Nefrologia, Psiquiatria, Psicologia, Pneumologia, Cirurgia Vascular, Neurologia, Urologia, Gastroenterologia, Otorrinolaringologia, Hematologia. As 12 especialidades e suas causas continuam as mesmas.
- **t207 (iniciais maiúsculas)**: os nomes das causas no painel **Causas padrão** ficam com iniciais maiúsculas nas palavras principais (ex.: `Doença Arterial Obstrutiva Periférica (DAOP)`, `Insuficiência Venosa Crônica / Varizes`, `Seguimento pós-AVC / AIT`), com preposições/artigos curtos em minúscula e siglas como estão.
- **t208/t209 (modelo da folha)**: a folha segue o modelo enviado pelo Marcell, sem o título `ENCAMINHAMENTO`:
  `NOME:` / (linha em branco) / `À [ESPECIALIDADE]` / (linha em branco) / `ENCAMINHO PACIENTE PARA AVALIAÇÃO DEVIDO A [CAUSAS].` / (duas linhas em branco) / `GRATO,` / (linha em branco) / `À DISPOSIÇÃO.`
  Sem causa marcada a frase é `ENCAMINHO PACIENTE PARA AVALIAÇÃO.`. Todas as especialidades usam `À`, inclusive `À NUTRICIONISTA` e `À PSICOLOGIA` (t209). A folha continua toda em maiúsculas, como o modelo e os demais documentos.
- Marcar/desmarcar causas reescreve só a frase, mantendo `NOME:`, a linha `À [ESPECIALIDADE]`, o fechamento e complementos digitados. Imesp e Mais Saúde seguem o Padrão Softclyn (sem `NOME:` e sem timbre); Congonhal, Íntegra e Pronto Atendimento mantêm timbre e `NOME:`. Os nomes de arquivo do Word não mudaram.
- Cache do service worker: `documentos-v26` (mantendo `documentos-vendor-v1`).
- Testes: `node test/t203.test.js` (aceita `BASE_URL` para o site publicado) + suítes anteriores. Prévias em `previas/t208-*.png`.
