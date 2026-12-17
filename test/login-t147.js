'use strict';
/* t147: as suítes anteriores ao login passam pela tela de login e pela tela de locais (Prefeitura de Congonhal)
   quando elas estão visíveis. A senha vem de DOCUMENTOS_LOGIN_SENHA ou, se não existir, é a provisória de teste do build. */
const SENHA_PROVISORIA = 'senha-provisoria-de-teste-t147';
function senhaTeste() { return process.env.DOCUMENTOS_LOGIN_SENHA || SENHA_PROVISORIA; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function entrar(evalFn) {
  for (let i = 0; i < 40; i++) {
    const pronto = await evalFn(`typeof DocumentosAcesso==='object' && !!document.getElementById('tela-login')`);
    if (pronto) break;
    await sleep(150);
  }
  let tela = await evalFn(`DocumentosAcesso.tela()`);
  if (tela === 'login') {
    await evalFn(`(function(){document.getElementById('login-usuario').value='marcell';document.getElementById('login-senha').value=${JSON.stringify(senhaTeste())};document.getElementById('form-login').requestSubmit();})()`);
    for (let i = 0; i < 60 && tela === 'login'; i++) { await sleep(150); tela = await evalFn(`DocumentosAcesso.tela()`); }
  }
  if (tela === 'locais') {
    await evalFn(`document.querySelector('#locais-lista button[data-local="congonhal"]').click()`);
    await sleep(150);
    tela = await evalFn(`DocumentosAcesso.tela()`);
  }
  if (tela !== 'app') throw new Error('login de teste não chegou ao app: ' + tela + ' / ' + await evalFn(`document.getElementById('login-erro').textContent`));
}
module.exports = { entrar, senhaTeste, SENHA_PROVISORIA };
