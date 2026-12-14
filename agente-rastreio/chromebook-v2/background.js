// Rastreio Gestão360 — service worker (Manifest V3)
// Grava no mesmo documento que o módulo Patrimônio > Rastreio já lê:
//   rastreio/{dono}/aparelhos/cb-{id}   (campos e token iguais ao agente antigo "Rastreio Vita")
// Tudo vem da política do Google Admin (chrome.storage.managed). Nenhum segredo fixo aqui.

const ALARME = 'rastreio-ping';
const CHECA_MIN = 5; // a cada 5 min soma o tempo ligado e confere se o aparelho se mexeu
const INTERVALO_PADRAO = 15; // envia ao menos a cada X min mesmo parado (política: intervaloMin)
const INTERVALO_MIN = 5;
const INTERVALO_MAX = 120;
const MOVEU = 0.0007; // ~80 m
const OFFSCREEN_URL = 'offscreen.html';
const TEMPO_SENSORES_MS = 35000;
const TEMPO_REDE_MS = 20000;

// ---------- utilidades ----------

// Chama uma API de callback do Chrome e devolve o valor (ou undefined se der erro/não existir).
function cbp(fn) {
  return new Promise((resolve) => {
    try {
      fn((valor) => {
        const e = chrome.runtime.lastError;
        resolve(e ? undefined : valor);
      });
    } catch (_) {
      resolve(undefined);
    }
  });
}

const apos = (ms, valor) => new Promise((resolve) => setTimeout(() => resolve(valor), ms));

async function http(url, opcoes) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TEMPO_REDE_MS);
  try {
    const r = await fetch(url, { ...opcoes, signal: ctl.signal });
    let json = null;
    try { json = await r.json(); } catch (_) {}
    return { status: r.status, json };
  } finally {
    clearTimeout(t);
  }
}

// ---------- status (lido pelo popup) ----------

async function setStatus(parcial) {
  const { status = {} } = await chrome.storage.local.get('status');
  await chrome.storage.local.set({ status: { ...status, ...parcial } });
}

// ---------- política do Admin ----------

async function lerConfig() {
  let bruto;
  try {
    bruto = await chrome.storage.managed.get(null);
  } catch (_) {
    return null; // política ainda não chegou
  }
  if (!bruto) return null;
  // Aceita { "projectId": "x" } e também { "projectId": { "Value": "x" } }
  const v = (k) => {
    let x = bruto[k];
    if (x && typeof x === 'object' && 'Value' in x) x = x.Value;
    return x;
  };
  const cfg = {};
  for (const k of ['projectId', 'apiKey', 'dono']) {
    const x = v(k);
    if (typeof x !== 'string' || !x.trim()) return null;
    cfg[k] = x.trim();
  }
  const tk = v('token');
  if (typeof tk !== 'string' || !tk) return null;
  cfg.token = tk;
  let n = Number(v('intervaloMin'));
  if (!Number.isFinite(n) || n <= 0) n = INTERVALO_PADRAO;
  cfg.intervaloMin = Math.min(INTERVALO_MAX, Math.max(INTERVALO_MIN, Math.round(n)));
  return cfg;
}

async function agendar() {
  const cfg = await lerConfig();
  if (!cfg) {
    await chrome.alarms.clear(ALARME);
    await setStatus({ politica: false, erro: 'Aguardando a política do Google Admin' });
    return null;
  }
  await setStatus({ politica: true, intervaloMin: cfg.intervaloMin });
  const atual = await chrome.alarms.get(ALARME);
  if (!atual || atual.periodInMinutes !== CHECA_MIN) {
    await chrome.alarms.create(ALARME, { delayInMinutes: 1, periodInMinutes: CHECA_MIN });
  }
  return cfg;
}

async function iniciar() {
  const cfg = await agendar();
  if (cfg) await ciclo(true);
}

// ---------- tempo ligado (mesma conta do agente antigo, para o app continuar mostrando) ----------

async function acumular() {
  const { acc } = await chrome.storage.local.get('acc');
  const a = acc || { tick: 0, totalMs: 0, hojeMs: 0, dia: '', inicio: 0 };
  const agora = Date.now();
  const hoje = new Date().toLocaleDateString('sv-SE'); // aaaa-mm-dd local
  if (!a.inicio) a.inicio = agora;
  const delta = agora - a.tick;
  if (a.tick > 0 && delta > 0 && delta <= 2.2 * CHECA_MIN * 60000) {
    a.totalMs += delta;
    a.hojeMs = a.dia === hoje ? a.hojeMs + delta : delta;
  } else if (a.dia !== hoje) {
    a.hojeMs = 0;
  }
  a.dia = hoje;
  a.tick = agora;
  await chrome.storage.local.set({ acc: a });
  return a;
}

// ---------- sensores (página offscreen: geolocalização e bateria) ----------

async function lerSensores() {
  try {
    const contextos = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    if (!contextos.length) {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_URL,
        reasons: ['GEOLOCATION'],
        justification: 'Ler a localização do Chromebook gerenciado para o controle patrimonial da escola.'
      });
    }
  } catch (e) {
    if (!/single offscreen/i.test(String((e && e.message) || e))) {
      return { erro: 'offscreen: ' + ((e && e.message) || e) };
    }
  }
  try {
    const r = await Promise.race([
      chrome.runtime.sendMessage({ alvo: 'offscreen', tipo: 'ler' }),
      apos(TEMPO_SENSORES_MS, { erro: 'tempo esgotado ao ler a localização' })
    ]);
    return r || { erro: 'a página de leitura não respondeu' };
  } catch (e) {
    return { erro: String((e && e.message) || e) };
  } finally {
    try { await chrome.offscreen.closeDocument(); } catch (_) {}
  }
}

// ---------- identidade do aparelho ----------

async function identidade() {
  const da = (chrome.enterprise && chrome.enterprise.deviceAttributes) || null;
  const [dirId, serial, patr, local, rede, perfil] = await Promise.all([
    cbp((cb) => da.getDirectoryDeviceId(cb)),
    cbp((cb) => da.getDeviceSerialNumber(cb)),
    cbp((cb) => da.getDeviceAssetId(cb)),
    cbp((cb) => da.getDeviceAnnotatedLocation(cb)),
    cbp((cb) => chrome.enterprise.networkingAttributes.getNetworkDetails(cb)),
    cbp((cb) => chrome.identity.getProfileUserInfo({ accountStatus: 'ANY' }, cb))
  ]);
  // Mesmo id do agente antigo, para cair no mesmo documento do app.
  const base = String(dirId || serial || 'desconhecido').toLowerCase().replace(/[^a-z0-9-]/g, '');
  return {
    docId: 'cb-' + base,
    nome: 'Chromebook ' + (patr || serial || base.slice(0, 8)),
    patrimonio: patr || null,
    serial: serial || null,
    local: local || null,
    ip: rede && rede.ipv4 ? rede.ipv4 : null,
    usuario: perfil && perfil.email ? perfil.email : null
  };
}

// ---------- Firestore (REST, sem login: o token da política prova quem é o agente) ----------

function valor(x) {
  if (typeof x === 'boolean') return { booleanValue: x };
  if (Number.isInteger(x)) return { integerValue: String(x) };
  if (typeof x === 'number') return { doubleValue: x };
  return { stringValue: String(x) };
}

// Devolve 'ok', 'descartar' (registro inválido) ou lança Error com a mensagem para o popup.
async function gravar(cfg, d) {
  const campos = {};
  const mascara = [];
  const dados = { token: cfg.token, ...d.campos };
  for (const [k, x] of Object.entries(dados)) {
    if (x === null || x === undefined || x === '') continue;
    campos[k] = valor(x);
    mascara.push('updateMask.fieldPaths=' + encodeURIComponent(k));
  }
  const url = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) +
    '/databases/(default)/documents/rastreio/' + encodeURIComponent(cfg.dono) +
    '/aparelhos/' + encodeURIComponent(d.docId) + '?' + mascara.concat('key=' + encodeURIComponent(cfg.apiKey)).join('&');
  let r;
  try {
    r = await http(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: campos }) });
  } catch (_) {
    const e = new Error('Sem conexão — o envio fica pendente');
    e.offline = true;
    throw e;
  }
  if (r.status === 200) return 'ok';
  if (r.status === 400) return 'descartar';
  if (r.status === 403) throw new Error('Sem permissão no Firestore (403): confira o token da política e as regras');
  const msg = (r.json && r.json.error && r.json.error.message) || '';
  throw new Error('Firestore respondeu ' + r.status + (msg ? ': ' + msg : ''));
}

// ---------- ciclo principal ----------

let emCiclo = null;
function ciclo(forcar) {
  if (!emCiclo) {
    emCiclo = _ciclo(!!forcar)
      .catch((e) => setStatus({ ok: false, erro: String((e && e.message) || e) }))
      .finally(() => { emCiclo = null; });
  }
  return emCiclo;
}

async function _ciclo(forcar) {
  const acc = await acumular(); // sempre soma o tempo ligado
  const cfg = await lerConfig();
  if (!cfg) {
    await setStatus({ politica: false, erro: 'Aguardando a política do Google Admin' });
    return;
  }
  const { ult, pendente } = await chrome.storage.local.get(['ult', 'pendente']);
  const sens = await lerSensores();
  const pos = sens && sens.pos;
  const agora = Date.now();

  const moveu = !!(pos && ult && ult.lat != null && ult.lng != null &&
    (Math.abs(pos.lat - ult.lat) + Math.abs(pos.lon - ult.lng)) > MOVEU);
  const vencido = !ult || agora - ult.envio >= cfg.intervaloMin * 60000;
  await setStatus({ aviso: pos ? null : (sens && sens.erro) || 'sem posição' });
  if (!(forcar || moveu || vencido || pendente)) return; // nada novo: não grava

  const quem = await identidade();
  const desde = !ult || moveu ? agora : ult.desde;
  const bat = sens && sens.bateria;
  const d = {
    docId: quem.docId,
    campos: {
      nome: quem.nome, so: 'ChromeOS', origem: 'chromebook', patrimonio: quem.patrimonio,
      bateria: bat ? bat.nivel : null, carregando: bat ? bat.carregando : null,
      lat: pos ? pos.lat : null, lng: pos ? pos.lon : null, precisao: pos ? pos.precisao : null,
      ts: agora, desde,
      totalMin: Math.floor(acc.totalMs / 60000), hojeMin: Math.floor(acc.hojeMs / 60000), inicio: acc.inicio,
      ip: quem.ip, usuario: quem.usuario, serial: quem.serial, local: quem.local,
      versao: chrome.runtime.getManifest().version
    }
  };

  // Só o estado mais novo importa (o documento guarda o último estado): fica como "pendente" até enviar.
  await chrome.storage.local.set({ pendente: d });
  await setStatus({ ultimaColeta: new Date(agora).toISOString(), fila: 1 });
  try {
    await gravar(cfg, d);
  } catch (e) {
    await setStatus({ ok: false, erro: e.message, fila: 1 });
    return; // tenta de novo no próximo ciclo (5 min)
  }
  await chrome.storage.local.remove('pendente');
  await chrome.storage.local.set({
    ult: { lat: pos ? pos.lat : ult ? ult.lat : null, lng: pos ? pos.lon : ult ? ult.lng : null, envio: agora, desde }
  });
  await setStatus({ ok: true, erro: null, ultimoEnvio: new Date(agora).toISOString(), fila: 0 });
}

// ---------- eventos ----------

chrome.runtime.onInstalled.addListener(() => { iniciar(); });
chrome.runtime.onStartup.addListener(() => { iniciar(); });

// A política pode chegar depois da instalação (ou mudar): reagenda e envia.
chrome.storage.onChanged.addListener((_mudancas, area) => {
  if (area === 'managed') iniciar();
});

chrome.alarms.onAlarm.addListener((alarme) => {
  if (alarme.name === ALARME) ciclo(false);
});

// Botão "Enviar agora" do popup.
chrome.runtime.onMessage.addListener((msg, _remetente, responder) => {
  if (msg && msg.tipo === 'coletar-agora') {
    ciclo(true).then(() => responder({ ok: true }));
    return true;
  }
  return false;
});
