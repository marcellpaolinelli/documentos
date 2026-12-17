# Documentos

Tudo roda no navegador e nada é enviado a outro lugar. Depois de aberto uma vez com internet, também funciona sem conexão; com internet, o site busca sempre a versão mais nova. Dá para instalar como aplicativo.


Abas **Exames**, **Atendimentos** e **Receituários**. Escolha o tipo, escreva direto na folha A4 com o timbre da Prefeitura de Congonhal. O texto vira maiúsculas na hora (Calibri 11). Dá para copiar com formatação (para colar no Word), baixar um `.docx` ou imprimir (botão **Imprimir** ou Ctrl+P), só a folha.

Na receita, se o campo NOME estiver preenchido, o arquivo Word sai só com o nome do paciente (`NOME DO PACIENTE.docx`). Se estiver vazio, e nos demais tipos, o nome do arquivo segue o padrão do tipo e da data.

A data de hoje (não é editável) vai no rodapé nos pedidos de exame e, na receita, um pouco abaixo do texto, com espaço para assinar. Os atendimentos não levam data.

## Atualização de 17/12/2026 — cache documentos-v14
- **Pasta por tela**: o botão de pasta da barra vale para a tela atual e mostra "Pasta da receita:", "Pasta do risco cirúrgico:", "Pasta dos exames:", "Pasta dos atendimentos:", "Pasta das prescrições padrão:" ou "Pasta dos encaminhamentos:" com o nome da pasta escolhida. Cada pasta fica no IndexedDB `documentos-config` com a chave `pasta:<tela>` (só o handle). O risco cirúrgico fica na aba Atendimentos; as consultas/texto livre usam "Pasta dos atendimentos". A pasta única antiga (chave `pasta`) continua valendo nas telas que ainda não têm pasta própria (aparece como "(pasta anterior)").
- **Arquivo já existe**: ao salvar na pasta, se já houver arquivo com o mesmo nome, abre um diálogo com **Substituir** (grava por cima, fica um arquivo só), **Salvar como novo** (mantém o existente e grava "nome (2).docx", "nome (3).docx"…, porque a mesma pasta não aceita dois arquivos com exatamente o mesmo nome) e **Cancelar** (Esc ou clique fora também cancelam). Vale para Baixar Word e Baixar selecionados em todas as telas.
- **Imprimir selecionados** (Prescrições padrão e Exames): sem nada marcado na lista, antes só aparecia "Marque pelo menos um exame." e nada era impresso, mesmo com o documento na tela. Agora imprime o documento que está na tela. Se a lista foi usada e tudo foi desmarcado (tela em branco), continua avisando. O mesmo vale para Baixar selecionados.
- **Aba Encaminhamentos**: folha com timbre, seletor "Especialidade", Copiar, Baixar Word, Imprimir e pasta própria. Por enquanto só o item "Exemplo — especialidade a definir" e o texto "[EXEMPLO — TEXTO DO ENCAMINHAMENTO A DEFINIR]", até serem enviadas as especialidades e os modelos (acrescentar em `TIPOS` e em `ABAS` → encaminhamentos, em `src/core.js`). Arquivo: "ENCAMINHAMENTO - <NOME>.docx".
- Fonte: `src/` gera o `index.html` pelo `build.py` (mantido junto da cópia de trabalho local). Testes: `node test/test.js`, `node test/transcritor.test.js`, `node test/chrome-editor.js`, `node test/t141.test.js`.
- Limitação: em navegador sem escolha de pasta (celular, Safari, Firefox) o arquivo é baixado pelo download comum; o site não consegue ver se já existe arquivo com o mesmo nome nem substituí-lo — o navegador decide (normalmente salva como "nome (1).docx").
