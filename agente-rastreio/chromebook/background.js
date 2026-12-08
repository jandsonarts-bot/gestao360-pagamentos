// Rastreio Gestão360 - Chromebook. Instalada à força pelo Google Admin; a política traz
// projectId, apiKey, dono e token. Só envia quando o aparelho mudou de lugar ou a cada 15 min.
const CHECA_MIN = 5, PRESENCA_MS = 15 * 60 * 1000, MOVEU = 0.0007;   // ~80 m

chrome.runtime.onInstalled.addListener(() => chrome.alarms.create('ping', { periodInMinutes: CHECA_MIN }));
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('ping', { periodInMinutes: CHECA_MIN }));
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'ping') enviar().catch(e => console.warn('Rastreio:', e.message)); });

async function garantirOffscreen() {
  if (await chrome.offscreen.hasDocument()) return;
  await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['GEOLOCATION'], justification: 'Obter a posição do Chromebook para o controle de patrimônio da escola.' });
}
const get = fn => new Promise(res => { try { fn(v => res(v || null)); } catch { res(null); } });
async function identidade() {
  const id = await get(cb => chrome.enterprise.deviceAttributes.getDirectoryDeviceId(cb));
  const serie = await get(cb => chrome.enterprise.deviceAttributes.getDeviceSerialNumber(cb));
  const patr = await get(cb => chrome.enterprise.deviceAttributes.getDeviceAssetId(cb));
  const base = (id || serie || 'desconhecido').toLowerCase().replace(/[^a-z0-9-]/g, '');
  return { docId: 'cb-' + base, nome: 'Chromebook ' + (patr || serie || base.slice(0, 8)), patrimonio: patr };
}
const valor = x => typeof x === 'boolean' ? { booleanValue: x } : Number.isInteger(x) ? { integerValue: String(x) } : typeof x === 'number' ? { doubleValue: x } : { stringValue: String(x) };

// Soma o tempo em que o Chromebook ficou ligado (execuções recentes), por dia e total.
async function acumular() {
  const { acc } = await chrome.storage.local.get('acc');
  const a = acc || { tick: 0, totalMs: 0, hojeMs: 0, dia: '', inicio: 0 };
  const agora = Date.now(), hoje = new Date().toLocaleDateString('sv-SE');   // yyyy-mm-dd local
  if (!a.inicio) a.inicio = agora;
  const delta = agora - a.tick;
  if (a.tick > 0 && delta > 0 && delta <= 2.2 * CHECA_MIN * 60000) { a.totalMs += delta; a.hojeMs = a.dia === hoje ? a.hojeMs + delta : delta; }
  else if (a.dia !== hoje) a.hojeMs = 0;
  a.dia = hoje; a.tick = agora;
  await chrome.storage.local.set({ acc: a });
  return a;
}

async function enviar() {
  const acc = await acumular();                                                 // sempre soma, mesmo sem enviar
  const cfg = await chrome.storage.managed.get(['projectId', 'apiKey', 'dono', 'token']);
  if (!cfg.projectId || !cfg.apiKey || !cfg.dono || !cfg.token) return;        // política ainda não aplicada
  const quem = await identidade();
  await garantirOffscreen();
  const l = (await chrome.runtime.sendMessage('coletar').catch(() => null)) || {};
  const { ult } = await chrome.storage.local.get('ult');
  const agora = Date.now();
  const moveu = l.lat != null && ult?.lat != null && (Math.abs(l.lat - ult.lat) + Math.abs(l.lng - ult.lng)) > MOVEU;
  if (ult && !moveu && agora - ult.envio < PRESENCA_MS) return;                 // nada novo: não grava
  const desde = (!ult || moveu) ? agora : ult.desde;
  const d = { token: cfg.token, nome: quem.nome, so: 'ChromeOS', origem: 'chromebook', patrimonio: quem.patrimonio, bateria: l.bateria, lat: l.lat, lng: l.lng, ts: agora, desde,
    totalMin: Math.floor(acc.totalMs / 60000), hojeMin: Math.floor(acc.hojeMs / 60000), inicio: acc.inicio };
  const campos = {}, mask = [];
  for (const [k, v] of Object.entries(d)) { if (v === null || v === undefined || v === '') continue; campos[k] = valor(v); mask.push('updateMask.fieldPaths=' + k); }
  const url = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/rastreio/${cfg.dono}/aparelhos/${quem.docId}?${mask.concat('key=' + cfg.apiKey).join('&')}`;
  const r = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: campos }) });
  if (!r.ok) throw new Error('Firestore ' + r.status);
  await chrome.storage.local.set({ ult: { lat: l.lat ?? ult?.lat ?? null, lng: l.lng ?? ult?.lng ?? null, envio: agora, desde } });
}
