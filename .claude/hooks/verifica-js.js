// Gancho do Claude Code: depois de editar um .js, confere se a sintaxe esta correta.
// Como todo commit na main publica o app sozinho, um erro aqui derrubaria o app inteiro.
const { spawnSync } = require('child_process');
let dados = '';
process.stdin.on('data', d => (dados += d));
process.stdin.on('end', () => {
  let arquivo = '';
  try { arquivo = JSON.parse(dados).tool_input.file_path || ''; } catch { process.exit(0); }
  if (!/\.js$/.test(arquivo) || /node_modules|package-lock/.test(arquivo)) process.exit(0);
  const r = spawnSync(process.execPath, ['--check', arquivo], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('ERRO DE SINTAXE em ' + arquivo + ':\n' + r.stderr);
    process.exit(2); // avisa o Claude para corrigir antes de seguir
  }
});
