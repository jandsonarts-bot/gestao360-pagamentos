// Página offscreen: o service worker do MV3 não tem geolocation nem Battery API.
// Ela só responde à mensagem { alvo: 'offscreen', tipo: 'ler' } enviada pelo background.js.

const TEMPO_GPS_MS = 20000;
const IDADE_MAX_MS = 60000; // aceita uma leitura de até 1 minuto atrás

function lerPosicao() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve({ ok: false, erro: 'geolocalização indisponível neste aparelho' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({
        ok: true,
        lat: Number(p.coords.latitude.toFixed(6)),
        lon: Number(p.coords.longitude.toFixed(6)),
        precisao: Math.round(p.coords.accuracy)
      }),
      (e) => {
        const motivos = {
          1: 'permissão de localização negada (ajuste a política de Geolocalização no Admin)',
          2: 'posição indisponível',
          3: 'tempo esgotado ao obter a posição'
        };
        resolve({ ok: false, erro: motivos[e && e.code] || 'erro ao obter a posição' });
      },
      { enableHighAccuracy: true, timeout: TEMPO_GPS_MS, maximumAge: IDADE_MAX_MS }
    );
  });
}

async function lerBateria() {
  try {
    if (!navigator.getBattery) return null;
    const b = await navigator.getBattery();
    return { nivel: Math.round(b.level * 100), carregando: !!b.charging };
  } catch (_) {
    return null;
  }
}

async function ler() {
  const [pos, bateria] = await Promise.all([lerPosicao(), lerBateria()]);
  const r = {};
  if (pos.ok) r.pos = { lat: pos.lat, lon: pos.lon, precisao: pos.precisao };
  else r.erro = pos.erro;
  if (bateria) r.bateria = bateria;
  return r;
}

chrome.runtime.onMessage.addListener((msg, _remetente, responder) => {
  if (!msg || msg.alvo !== 'offscreen' || msg.tipo !== 'ler') return false;
  ler().then(responder);
  return true; // resposta assíncrona
});
