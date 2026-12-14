// Popup simples: mostra o status gravado pelo background.js e permite "Enviar agora".

const $ = (id) => document.getElementById(id);

function quando(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function desenhar(status) {
  const s = status || {};
  const selo = $('selo');

  if (s.politica === false) {
    selo.className = 'selo espera';
    selo.textContent = 'Aguardando a política';
  } else if (s.ok === true) {
    selo.className = 'selo ok';
    selo.textContent = 'Enviando normalmente';
  } else if (s.ok === false) {
    selo.className = 'selo erro';
    selo.textContent = 'Erro no último envio';
  } else {
    selo.className = 'selo espera';
    selo.textContent = 'Ainda sem envio';
  }

  $('politica').textContent = s.politica === true ? 'Recebida' : s.politica === false ? 'Não chegou' : '—';
  $('coleta').textContent = quando(s.ultimaColeta);
  $('envio').textContent = quando(s.ultimoEnvio);
  $('fila').textContent = typeof s.fila === 'number' ? String(s.fila) : '0';
  $('intervalo').textContent = s.intervaloMin ? s.intervaloMin + ' min' : '—';

  const erro = $('erro');
  const msg = s.erro || s.aviso;
  if (msg) {
    erro.hidden = false;
    erro.textContent = msg;
  } else {
    erro.hidden = true;
    erro.textContent = '';
  }
}

async function carregar() {
  const { status } = await chrome.storage.local.get('status');
  desenhar(status);
}

$('agora').addEventListener('click', async () => {
  const botao = $('agora');
  botao.disabled = true;
  botao.textContent = 'Enviando…';
  try {
    await chrome.runtime.sendMessage({ tipo: 'coletar-agora' });
  } catch (_) {
    // o status abaixo mostra o resultado
  }
  botao.disabled = false;
  botao.textContent = 'Enviar agora';
  carregar();
});

// Atualiza sozinho enquanto o popup estiver aberto.
chrome.storage.onChanged.addListener((_mudancas, area) => {
  if (area === 'local') carregar();
});

carregar();
