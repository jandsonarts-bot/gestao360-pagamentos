// Sub-aba "Rastreio" do Patrimônio: onde cada notebook está agora.
// Os notebooks vêm do Patrimônio (seção "Notebooks"); a posição vem dos agentes instalados neles
// (Windows e Chromebook), gravada em rastreio/{dono}/aparelhos/{id}. Veja agente-rastreio/LEIA-ME.md.
import { cloud, state, save, rastreio, salvarRastreioCfg, apagarAparelho, lerTokenRastreio, gerarTokenRastreio, rastreioDono, campoApagar, uid } from './store.js';
import { firebaseConfig } from './firebase-config.js';

let h; // utilidades do app.js
export function initRas(util) { h = util; }

const ONLINE_MIN = 25;      // o agente avisa pelo menos a cada 15 min; passou disso = sem sinal
const SUMIDO_H = 4;         // alerta de notebook sem sinal há mais de X horas
const P = () => { const p = (state.pat ??= {}); p.cats ??= []; return p; };
const RE_CEL = /celular|smartphone|tablet|ipad|iphone/i, RE_NB = /notebook|laptop|chromebook/i;
const ehCelAp = a => !!a && ((a.origem === 'web' && !/windows|chrome|mac|linux/i.test(a.so || '')) || /ios|android|iphone|ipad/i.test(a.so || ''));
const gpsCel = a => !!a && a.origem === 'web' && a.lat != null && a.lng != null;   // celular com GPS (a página só envia lat/lng quando há GPS)
const kmTxt = d => d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d) + ' m';
const N = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const chave = b => { const t = String(b || ''), m = t.match(/([0-9a-f]{2}[:-]){5}[0-9a-f]{2}/i); return (m ? m[0] : t).toLowerCase().replace(/[^0-9a-f]/g, '').replace(/(..)(?=.)/g, '$1-'); };   // a4:2b:b0... -> a4-2b-b0...
// Colégio Vita (10°55'06.6"S 37°01'13.5"W): local padrão da escola; vale se a escola ainda não foi marcada no app.
const VITA = { lat: -10.9185, lng: -37.020417, raioM: 300, nome: 'Colégio Vita' };
const cfg = () => rastreio.cfg || {};
const escola = () => cfg().escola || VITA;
// posição vem do IP (aproximada, pode errar alguns km): só vira "fora da escola" além dessa folga
const TOL_IP_M = 3000;
// IP sem Wi-Fi só conta como "fora" se a posição do IP estiver além disso (o IP aponta o provedor, que pode ficar a vários km)
const LONGE_IP_M = 40000;
const aparelhos = () => Object.values(rastreio.aparelhos);
const minAtras = ts => Math.round((Date.now() - ts) / 60000);
const humano = ts => { if (!ts) return 'nunca'; const m = minAtras(ts); if (m < 1) return 'agora'; if (m < 60) return `há ${m} min`; const hh = Math.floor(m / 60); return hh < 24 ? `há ${hh} h` : `há ${Math.floor(hh / 24)} d`; };
const online = a => a.ts && minAtras(a.ts) <= ONLINE_MIN;
// tempo ligado (somado pelo agente): hoje em h/min; total em dias e horas, desde a instalação
const fmtHoje = m => m == null ? '' : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
const fmtTotal = m => { if (m == null) return ''; const d = Math.floor(m / 1440), hh = Math.floor((m % 1440) / 60); return `${d} ${d === 1 ? 'dia' : 'dias'} e ${hh} h`; };
function distM(a, b, c, d) { const R = 6371000, r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b); const q = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(q)); }

// célula "Localização": onde está agora (Wi-Fi) e, se diferente, onde deveria estar (cadastrado no Patrimônio)
function locCel(x) {
  if (x.ap && gpsCel(x.ap) && online(x.ap)) { const l = local(x.ap), cad = x.loc || ''; return l.tipo === 'fora' ? `<strong>Fora da escola</strong><br><small class="muted">A ${kmTxt(l.d)} do Colégio Vita (GPS)</small>` : `<strong>Colégio Vita (GPS)</strong>${cad ? `<br><small class="muted">Cadastrado: ${h.esc(cad)}</small>` : ''}`; }
  const agora = x.ap && online(x.ap) ? local(x.ap).t : '', cad = x.loc || '', ult = x.ap ? local(x.ap).t : '';
  if (agora) return `<strong>${h.esc(agora)}</strong>${cad && cad !== agora ? `<br><small class="muted">Cadastrado: ${h.esc(cad)}</small>` : ''}`;
  if (cad) return `${h.esc(cad)}<br><small class="muted">${ult ? 'Último sinal: ' + h.esc(ult) : 'Local cadastrado'}</small>`;
  return ult ? `${h.esc(ult)}<br><small class="muted">Último sinal</small>` : '';
}

// Rede da escola descoberta AUTOMATICAMENTE, com varios IPs (a escola tem mais de uma operadora/saida).
// Sementes (aparelho certamente na escola): GPS dentro do raio, ponto de acesso (BSSID) cadastrado com sala,
// ou IP salvo à mão. Depois a rede "contamina" por duas vias, repetidas até não surgir nada novo:
//   Wi-Fi: mesmo nome de rede (SSID) ou mesmo grupo de pontos de acesso (5 primeiros pares do BSSID) de um aparelho da escola;
//   IP: qualquer IP usado por aparelho que está na escola, e IP usado agora por 3+ aparelhos ao mesmo tempo.
// Resultado: aparelho em IP diferente, mas no Wi-Fi da escola, também é da escola.
const MIN_APARELHOS_IP = 3;
// Wi-Fi oficial da escola (informado pelo Jandson): aparelho conectado a eles está na escola, qualquer que seja o IP.
const SSIDS_FIXOS = ['Vita adm', 'Vita Corp'];
const nssid = t => String(t || '').trim().toLowerCase();
const grupoAp = b => { const k = chave(b); return k.length >= 17 ? k.slice(0, 14) : ''; };   // aa-bb-cc-dd-ee
function noGpsEscola(x) { if (!gpsCel(x)) return false; const e = escola(); return distM(e.lat, e.lng, x.lat, x.lng) <= Math.max(e.raioM || 300, 300); }
let _redeSig = '', _rede = null;
function redeEscola() {
  const lista = aparelhos(), sig = lista.map(x => `${x.id || ''}|${x.ip || ''}|${x.ssid || ''}|${x.bssid || ''}|${x.lat ?? ''}|${x.lng ?? ''}|${online(x) ? 1 : 0}`).join(';') + JSON.stringify([cfg().aps, cfg().ipsEscola, cfg().escola]);
  if (_rede && sig === _redeSig) return _rede;
  const aps = cfg().aps || {}, ssids = new Set([...SSIDS_FIXOS, ...(cfg().ssidsEscola || [])].map(nssid)), ips = new Set(cfg().ipsEscola || []), grupos = new Set(), cont = {};
  Object.keys(aps).forEach(k => { const g = grupoAp(k); if (g) grupos.add(g); });
  const semente = x => noGpsEscola(x) || (x.bssid && aps[chave(x.bssid)]) || (x.ssid && ssids.has(nssid(x.ssid)));
  const deEscola = x => semente(x) || (x.ssid && ssids.has(nssid(x.ssid))) || (x.bssid && grupos.has(grupoAp(x.bssid))) || (x.ip && ips.has(x.ip));
  lista.forEach(x => { if (x.ip && online(x)) cont[x.ip] = (cont[x.ip] || 0) + 1; });
  Object.keys(cont).forEach(ip => { if (cont[ip] >= MIN_APARELHOS_IP) ips.add(ip); });
  for (let volta = 0; volta < 4; volta++) {
    let mudou = false;
    lista.forEach(x => {
      if (!deEscola(x)) return;
      if (x.ssid && !ssids.has(nssid(x.ssid))) { ssids.add(nssid(x.ssid)); mudou = true; }
      const g = grupoAp(x.bssid); if (g && !grupos.has(g)) { grupos.add(g); mudou = true; }
      if (x.ip && !ips.has(x.ip)) { ips.add(x.ip); mudou = true; }
    });
    if (!mudou) break;
  }
  _redeSig = sig; _rede = { ssids, ips, grupos };
  return _rede;
}
const ssidsEscola = () => redeEscola().ssids;
const ipsEscola = () => redeEscola().ips;
function local(a) {
  if (gpsCel(a)) { const e = escola(), d = distM(e.lat, e.lng, a.lat, a.lng); return d <= Math.max(e.raioM || 300, 300) ? { t: 'Colégio Vita (GPS)', tipo: 'escola', gps: true, d } : { t: 'Fora da escola', tipo: 'fora', gps: true, d }; }
  const nome = cfg().aps?.[chave(a.bssid)];
  if (nome) return { t: nome, tipo: 'sala' };
  const { ssids: ss, ips, grupos } = redeEscola();
  if (a.bssid && grupos.has(grupoAp(a.bssid))) return { t: 'Colégio Vita (sala não identificada)', tipo: 'escola' };
  if (a.ssid && ss.has(nssid(a.ssid))) return { t: 'Colégio Vita (sala não identificada)', tipo: 'escola' };
  if (a.ip && ips.has(a.ip)) return { t: 'Colégio Vita (sala não identificada)', tipo: 'escola' };
  // "outro local": a rede da escola já foi descoberta (automática ou salva) e este aparelho está em outro IP/rede
  // "fora" só com prova: conectado a Wi-Fi que não é da escola, ou IP cuja posição está longe da escola.
  // IP diferente sozinho (notebook no cabo, sem Wi-Fi) NÃO prova nada: a escola tem várias saídas de internet.
  if (ips.size && a.ssid) return { t: 'Outro local (fora da rede da escola)', tipo: 'fora' };
  if (ips.size && a.ip && a.lat != null && a.lng != null) { const e = escola(), d = distM(e.lat, e.lng, a.lat, a.lng); if (d > LONGE_IP_M) return { t: 'Outro local (fora da rede da escola)', tipo: 'fora', d }; }
  if (a.ip && !a.ssid) return { t: 'Colégio Vita (IP novo, sem Wi-Fi)', tipo: 'escola' };
  return { t: 'Colégio Vita (rede não verificada)', tipo: 'escola' };
}
// ponto para o mapa: sempre o Colégio Vita; só vira posição por IP quando o notebook está comprovadamente fora
function pos(a) {
  a = a || {};
  if (gpsCel(a)) return { lat: a.lat, lng: a.lng, escola: local(a).tipo !== 'fora' };
  const e = escola();
  if (local(a).tipo !== 'fora') return { lat: e.lat, lng: e.lng, escola: true };
  return a.lat != null ? { lat: a.lat, lng: a.lng, escola: false } : null;
}
const mapaUrl = a => { const p = pos(a); return p ? `https://www.google.com/maps?q=${p.lat},${p.lng}` : ''; };
// Aviso de login fora da escola (com o app aberto) + histórico guardado na nuvem (rastreio/{dono}.foraLog),
// para o Jandson ver depois onde e quando cada aparelho entrou fora da rede da escola.
const FORA_MAX = 100;
const foraLog = () => (Array.isArray(cfg().foraLog) ? cfg().foraLog : []);
const chaveFora = x => `${x.ap.id}|${x.ap.ssid || x.ap.ip || ''}`;
function avisarFora(lista) {
  try {
    const novos = [];
    const log = foraLog(), jaNoLog = new Set(log.map(e => e.k));
    let vistos = []; try { vistos = JSON.parse(localStorage.getItem('g360_fora_vistos') || '[]'); } catch {}
    lista.filter(x => x.ap && local(x.ap).tipo === 'fora').forEach(x => {
      const k = chaveFora(x), q = pos(x.ap);
      if (!jaNoLog.has(k) && !vistos.includes('log|' + k)) {
        novos.push({ k, id: x.ap.id, pat: x.pat || x.ap.nome || '', resp: x.resp || '', ts: x.ap.ts || Date.now(), ip: x.ap.ip || '', ssid: x.ap.ssid || '', lat: q ? q.lat : null, lng: q ? q.lng : null });
        vistos.push('log|' + k);
      }
      if (!online(x.ap) || vistos.includes(k)) return; vistos.push(k);
      h.toast(`${x.pat || 'Notebook'} fez login em outro local`);
      if (window.Notification && Notification.permission === 'granted') new Notification('Gestão360 · Rastreio', { body: `${x.pat || 'Notebook'}${x.resp ? ' (' + x.resp + ')' : ''} fez login fora do Colégio Vita (${x.ap.ssid ? 'Wi-Fi ' + x.ap.ssid : 'IP ' + (x.ap.ip || '?')})` });
    });
    try { localStorage.setItem('g360_fora_vistos', JSON.stringify(vistos.slice(-300))); } catch {}
    if (novos.length) salvarRastreioCfg({ foraLog: [...novos, ...log].slice(0, FORA_MAX) }).catch(() => {});
  } catch {}
}
// usado pelo sino do app: computadores/aparelhos que estão fora da escola (último sinal) e registro do histórico mesmo sem abrir o Rastreio
export function alertasForaEscola() {
  try {
    const itens = todosItens();
    return aparelhos().filter(a => local(a).tipo === 'fora').map(a => { const x = itens.find(i => i.ap?.id === a.id), q = pos(a); return { id: a.id, pat: x?.pat || a.nome || a.id, resp: x?.resp || '', ip: a.ip || '', ssid: a.ssid || '', ts: a.ts, on: online(a), lat: q?.lat, lng: q?.lng }; });
  } catch { return []; }
}
export function vigiarForaEscola() { try { avisarFora(todosItens().filter(x => x.ap)); } catch {} }
const dataHora = ts => ts ? new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
function cardForaLog() {
  const log = foraLog().slice(0, 10);
  const perm = window.Notification ? Notification.permission : 'denied';
  const btn = window.Notification && perm === 'default' ? `<button class="btn sm primary" data-act="rasNotif">Ativar avisos neste aparelho</button>` : '';
  if (!log.length && !btn) return '';
  return `<div class="card"><h3>Logins fora da escola ${log.length ? `<em>${foraLog().length}</em>` : ''}</h3>
    ${log.length ? log.map(e => `<div class="row"><div class="info"><strong>${h.esc(e.pat || 'Aparelho')}${e.resp ? ' · ' + h.esc(e.resp) : ''}</strong><span>${dataHora(e.ts)} · ${e.ssid ? 'Wi-Fi ' + h.esc(e.ssid) : 'IP ' + h.esc(e.ip || '?')}${e.lat != null ? ' (posição aproximada)' : ''}</span></div>${Number.isFinite(Number(e.lat)) && e.lat != null ? `<a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${Number(e.lat)},${Number(e.lng)}">Mapa</a>` : ''}</div>`).join('') : '<p class="nota">Nenhum login fora da escola registrado ainda.</p>'}
    <p class="nota">Os avisos aparecem com o app aberto; o histórico fica guardado mesmo se você fechar. ${btn}</p></div>`;
}
// por que este aparelho foi classificado como "da escola" (ajuda a conferir falso positivo)
function motivoEscola(a) {
  if (!a) return '';
  if (gpsCel(a)) return 'GPS dentro do raio da escola';
  if (cfg().aps?.[chave(a.bssid)]) return 'ponto de Wi-Fi cadastrado com sala';
  const { ssids, ips, grupos } = redeEscola();
  if (a.bssid && grupos.has(grupoAp(a.bssid))) return `ponto de acesso (BSSID ${a.bssid}) do mesmo grupo dos pontos da escola`;
  if (a.ssid && ssids.has(nssid(a.ssid))) return `Wi-Fi "${a.ssid}" é da escola`;
  if (a.ip && ips.has(a.ip)) return `IP ${a.ip} está na lista de IPs da escola`;
  if (a.ip && !a.ssid) return 'sem Wi-Fi (cabo) e sem prova de que está fora';
  return 'sem dados de rede suficientes para provar que está fora';
}

// Notebooks do Patrimônio: seções cujo nome lembra notebook/laptop/chromebook.
function tabelaHtml(lista) {
  return `<div class="pat-scroll"><table class="pat-tab"><thead><tr><th>Patrimônio</th><th>Responsável</th><th>Localização</th><th>Situação</th><th>Bateria</th><th>Ligado hoje</th><th>Tempo ligado</th><th>Visto</th><th></th></tr></thead><tbody>
      ${lista.map(x => `<tr><td><strong>${h.esc(x.pat || '—')}</strong></td><td>${h.esc(x.resp || '')}</td><td>${locCel(x)}</td><td>${x.ap ? `<span data-act="rasLocal" data-id="${h.esc(x.ap.id)}" style="cursor:pointer" title="Ver localização">${situacao(x.ap)}</span>` : situacao(x.ap)}</td><td>${x.ap?.bateria != null ? x.ap.bateria + '%' : ''}</td><td>${fmtHoje(x.ap?.hojeMin)}</td><td>${fmtTotal(x.ap?.totalMin)}</td><td>${x.ap ? humano(x.ap.ts) : ''}</td>
        <td class="r">${x.ap ? `<button class="btn sm" data-act="rasLocal" data-id="${h.esc(x.ap.id)}">Ver local</button>` : ''} ${x.ap && mapaUrl(x.ap) ? `<a class="btn sm" target="_blank" rel="noopener" href="${mapaUrl(x.ap)}">Mapa</a>` : ''}
          ${x.it.rastreio ? `<button class="xbtn sm" data-act="rasDesvincular" data-c="${x.c.id}" data-id="${x.it.id}" aria-label="Desvincular aparelho">${h.ic('x')}</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>`;
}

// ---------- filtros e jeitos de ver os notebooks ----------
const RV = (() => { let v = 'cards'; try { v = localStorage.getItem('g360_ras_vista') || 'cards'; } catch {} let aba = 'nb'; try { aba = localStorage.getItem('g360_ras_aba') === 'cel' ? 'cel' : 'nb'; } catch {} return { f: 'todos', v, q: '', x: '', s: '', o: 'estado', aba, al: 'fora', alMais: false }; })();
const estado = x => !x.ap ? 'semagente' : local(x.ap).tipo === 'fora' ? 'fora' : online(x.ap) ? 'online' : 'semsinal';
const ORDEM = { online: 0, semsinal: 1, fora: 2, semagente: 3 };
const FILTROS = [['todos', 'Todos'], ['online', 'Online'], ['semsinal', 'Sem sinal'], ['fora', 'Fora da escola'], ['semagente', 'Sem agente'], ['bateria', 'Bateria baixa']];
const passa = (x, f) => f === 'todos' || (f === 'bateria' ? x.ap?.bateria != null && x.ap.bateria <= 20 : estado(x) === f);
const eChrome = x => /chrome/i.test(`${x.ap?.so || ''} ${x.ap?.origem || ''} ${x.modelo || ''}`);
const salaDe = x => (x.ap && estado(x) === 'online') ? local(x.ap).t : '';
// pesquisas rapidas (um clique): combinam com o filtro de situacao e com a busca
const RAP_COM = [
  ['longo', 'Ligado há +4h hoje', x => (x.ap?.hojeMin || 0) >= 240],
  ['hoje', 'Ligou hoje', x => (x.ap?.hojeMin || 0) > 0],
  ['antigo', 'Sem sinal há +1 dia', x => x.ap && Date.now() - (x.ap.ts || 0) > 864e5],
  ['crit', 'Bateria ≤ 10%', x => x.ap?.bateria != null && x.ap.bateria <= 10],
  ['semresp', 'Sem responsável', x => !String(x.resp || '').trim()],
];
const RAP_NB = [['win', 'Windows', x => x.ap && !eChrome(x)], ['agold', 'Agente antigo (reinstalar)', x => x.ap && x.ap.origem === 'windows' && (x.ap.versao || 1) < 2], ['chrome', 'Chromebook', x => x.ap && eChrome(x)], ...RAP_COM];
const RAP_CEL = [['ios', 'iPhone / iOS', x => x.ap && /ios|iphone|ipad/i.test(x.ap.so || '')], ['android', 'Android', x => x.ap && /android/i.test(x.ap.so || '')], ...RAP_COM];
const RAPIDAS = () => RV.aba === 'cel' ? RAP_CEL : RAP_NB;
function filtrar(lista) {
  const ts = String(RV.q).split(/\s+/).map(N).filter(Boolean), rap = RAPIDAS().find(r => r[0] === RV.x);
  return lista.filter(x => {
    if (!passa(x, RV.f)) return false;
    if (rap && !rap[2](x)) return false;
    if (RV.s && salaDe(x) !== RV.s) return false;
    if (!ts.length) return true;
    const a = x.ap || {};
    const txt = N([x.pat, x.resp, x.modelo, x.loc, a.id && local(a).t, a.ssid, a.ip, a.so, a.nome, a.bssid, estado(x)].join(' '));
    return ts.every(t => txt.includes(t));   // todas as palavras (ex.: "sala 3 maria")
  });
}
const ORDENS = [['estado', 'Online primeiro'], ['pat', 'Patrimônio'], ['resp', 'Responsável'], ['bat', 'Bateria (menor)'], ['hoje', 'Ligado hoje (maior)'], ['visto', 'Visto (mais recente)']];
function controles(lista) {
  const cont = k => lista.filter(x => passa(x, k)).length, vis = filtrar(lista).length;
  const vista = [['cards', 'Cartões'], ['sala', 'Por sala'], ['tabela', 'Tabela']];
  const salas = [...new Set(lista.map(salaDe).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
  const on = lista.filter(x => estado(x) === 'online').length;
  const filtrado = RV.q || RV.x || RV.s || RV.f !== 'todos';
  return `<div class="card ras-ctl">
    <div class="ras-now"><b>${on}</b> <span>de ${lista.length} ${RV.aba === 'cel' ? 'celulares e tablets' : 'notebooks'} online agora</span>${on ? `<button class="ras-f ${RV.f === 'online' ? 'on' : ''} online" data-act="rasFiltro" data-f="online">Ver só os online</button>` : ''}</div>
    <input id="rasBusca" class="search" type="search" placeholder="Buscar: patrimônio, responsável, sala, Wi-Fi, IP... (várias palavras)" value="${h.esc(RV.q)}" data-input="rasBusca">
    <div class="ras-fil">${FILTROS.map(([k, t]) => `<button class="ras-f ${RV.f === k ? 'on' : ''} ${k}" data-act="rasFiltro" data-f="${k}">${t} <em>${cont(k)}</em></button>`).join('')}</div>
    <div class="ras-fil"><span class="muted">Pesquisas rápidas:</span>${RAPIDAS().map(([k, t, fn]) => `<button class="ras-f ${RV.x === k ? 'on' : ''}" data-act="rasRapida" data-x="${k}">${t} <em>${lista.filter(fn).length}</em></button>`).join('')}</div>
    <div class="ras-sel">
      <label>Sala / local <select id="rasSala" data-input="rasSala"><option value="">Todos</option>${salas.map(t => `<option value="${h.esc(t)}" ${RV.s === t ? 'selected' : ''}>${h.esc(t)}</option>`).join('')}</select></label>
      <label>Ordenar <select id="rasOrd" data-input="rasOrd">${ORDENS.map(([k, t]) => `<option value="${k}" ${RV.o === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${filtrado ? '<button class="ras-f" data-act="rasLimpar">Limpar filtros</button>' : ''}</div>
    <div class="ras-vis"><span class="muted">${vis} de ${lista.length} · ver como:</span>${vista.map(([k, t]) => `<button class="ras-f ${RV.v === k ? 'on' : ''}" data-act="rasVista" data-v="${k}">${t}</button>`).join('')}</div></div>`;
}
const pc = (a, b) => String(a.pat).localeCompare(String(b.pat), 'pt-BR', { numeric: true });
const ordena = l => [...l].sort((a, b) => {
  const A = a.ap || {}, B = b.ap || {};
  if (RV.o === 'pat') return pc(a, b);
  if (RV.o === 'resp') return String(a.resp || '￿').localeCompare(String(b.resp || '￿'), 'pt-BR') || pc(a, b);
  if (RV.o === 'bat') return ((A.bateria ?? 999) - (B.bateria ?? 999)) || pc(a, b);
  if (RV.o === 'hoje') return ((B.hojeMin || 0) - (A.hojeMin || 0)) || pc(a, b);
  if (RV.o === 'visto') return ((B.ts || 0) - (A.ts || 0)) || pc(a, b);
  return (ORDEM[estado(a)] - ORDEM[estado(b)]) || pc(a, b);
});
function cartao(x) {
  const st = estado(x), a = x.ap, bat = a?.bateria;
  const rot = { online: 'Online', semsinal: 'Sem sinal', fora: 'Fora da escola', semagente: 'Sem agente' }[st];
  return `<div class="ras-cart ${st}"><div class="ras-top"><b>${h.esc(x.pat || '—')}</b>${a?.so || x.tipo === 'cel' ? `<span class="ras-tipo">${x.tipo === 'cel' ? (/tablet|ipad/i.test(`${x.modelo} ${a?.so || ''}`) ? 'Tablet' : 'Celular') + (a?.so ? ' · ' : '') : ''}${h.esc(a?.so || '')}</span>` : ''}<span class="ras-dot"></span><small>${rot}${a && st !== 'online' ? ' · ' + humano(a.ts) : ''}</small></div>
    <div class="ras-resp">${h.esc(x.resp || x.modelo || '')}</div>
    <div class="ras-loc">${locCel(x) || '<span class="muted">Sem localização</span>'}</div>
    ${bat != null ? `<div class="ras-bat ${bat <= 20 ? 'low' : ''}"><i style="width:${Math.max(4, Math.min(100, bat))}%"></i><span>${bat}%</span></div>` : ''}
    ${a ? `<div class="ras-meta"><span>Ligado hoje <b>${fmtHoje(a.hojeMin) || '—'}</b></span><span>Visto <b>${humano(a.ts)}</b></span></div>
    <div class="ras-btns"><button class="btn sm" data-act="rasLocal" data-id="${h.esc(a.id)}">Ver local</button>${mapaUrl(a) ? `<a class="btn sm" target="_blank" rel="noopener" href="${mapaUrl(a)}">Mapa</a>` : ''}</div>` : ''}</div>`;
}
function porSala(vis) {
  const g = {};
  ordena(vis).forEach(x => { const st = estado(x); const k = st === 'online' ? local(x.ap).t : { semsinal: 'Sem sinal', fora: 'Fora da escola', semagente: 'Sem agente instalado' }[st]; (g[k] ??= { st, xs: [] }).xs.push(x); });
  return Object.entries(g).map(([k, v]) => `<div class="ras-grp ${v.st}"><h4>${h.esc(k)} <em>${v.xs.length}</em></h4><div class="ras-chips">${v.xs.map(x => `<button class="ras-nb ${estado(x)}" ${x.ap ? `data-act="rasLocal" data-id="${h.esc(x.ap.id)}"` : ''}><b>${h.esc(x.pat || '—')}</b><span>${h.esc(x.resp || x.modelo || '')}</span></button>`).join('')}</div></div>`).join('');
}
function corpoLista(vis) {
  if (!vis.length) return '<p class="muted" style="padding:18px">Nenhum aparelho com esse filtro.</p>';
  if (RV.v === 'tabela') return tabelaHtml(ordena(vis));
  if (RV.v === 'sala') return `<div class="ras-wrap">${porSala(vis)}</div>`;
  return `<div class="ras-grid">${ordena(vis).map(cartao).join('')}</div>`;
}
const tipoCat = c => RE_CEL.test(c.nome) ? 'cel' : RE_NB.test(c.nome) ? 'nb' : '';
function notebooks(aba = RV.aba) {
  const aps = aparelhos(), usados = new Set(), lista = [];
  for (const c of P().cats.filter(x => tipoCat(x))) {
    const tipo = tipoCat(c), f = re => c.cols.findIndex(x => re.test(x)), kp = Math.max(0, f(/patrim/i)), kr = f(/respons/i), km = f(/modelo/i); const kl = c.cols.findIndex(x => /^local$/i.test(x.trim()));
    for (const it of c.itens) {
      const pat = it.v[kp] || '';
      const ap = aps.find(a => a.id === it.rastreio) || (pat && aps.find(a => a.patrimonio && N(a.patrimonio) === N(pat)));
      if (ap) usados.add(ap.id);
      if (tipo === aba) lista.push({ c, it, pat, tipo, resp: kr >= 0 ? it.v[kr] : '', modelo: km >= 0 ? it.v[km] : '', loc: kl >= 0 ? it.v[kl] : '', ap });
    }
  }
  return { lista, soltos: aps.filter(a => !usados.has(a.id) && (ehCelAp(a) ? 'cel' : 'nb') === aba) };
}
const todosItens = () => [...notebooks('nb').lista, ...notebooks('cel').lista];

const chip = (t, k = '') => `<span class="ras-chip ${k}">${h.esc(t)}</span>`;
function situacao(a) {
  if (!a) return chip('Sem agente');
  const l = local(a);
  if (l.tipo === 'fora') return chip('Fora da escola', 'bad');
  if (!online(a)) return chip(`Sem sinal ${humano(a.ts)}`, minAtras(a.ts) > SUMIDO_H * 60 ? 'bad' : '');
  return chip('Online', 'ok');
}

export function vRastreio() {
  if (!cloud.ativo || !cloud.user) return `<div class="card">${h.vazio('Entre na conta para usar o rastreio', 'A localização dos notebooks fica salva na nuvem da sua conta.')}</div>`;
  if (rastreio.erro) return `<div class="card">${h.vazio('Rastreio ainda não liberado', 'Publique as novas regras do Firebase (publicar.bat) e abra o app de novo. Detalhe: ' + h.esc(rastreio.erro))}</div>`;
  const cel = RV.aba === 'cel', nbN = notebooks('nb'), ceN = notebooks('cel');
  const { lista, soltos } = cel ? ceN : nbN, nomeUn = cel ? 'Aparelho' : 'Notebook';
  const abas = `<div class="ras-abas"><button class="ras-aba ${cel ? '' : 'on'}" data-act="rasAba" data-aba="nb">Notebooks <em>${nbN.lista.length}</em></button><button class="ras-aba ${cel ? 'on' : ''}" data-act="rasAba" data-aba="cel">Celulares e tablets <em>${ceN.lista.length + ceN.soltos.length}</em></button></div>`;
  const total = lista.length, com = lista.filter(x => x.ap);
  const on = com.filter(x => online(x.ap)).length, fora = com.filter(x => local(x.ap).tipo === 'fora').length;
  const semAgente = total - com.length;
  const dono = cloud.user.uid === rastreioDono();
  const aps = cfg().aps || {}, e = cfg().escola;
  const vistos = [...new Set(aparelhos().map(a => chave(a.bssid)).filter(k => k && !aps[k]))];

  // agrupa por local para ver "quem está em cada sala"
  const porLocal = {};
  com.forEach(x => { const l = local(x.ap); if (online(x.ap) || l.tipo === 'fora') (porLocal[l.t] ??= []).push(x); });
  if (cel) for (const k of Object.keys(porLocal)) delete porLocal[k];

  avisarFora(lista);
  // alertas agrupados por tipo: "fora da escola" sempre aparece; o resto fica resumido (a lista de "sem sinal" ficava enorme)
  const alertas = [];   // { t: 'fora'|'bat'|'sem', txt }
  com.forEach(x => {
    if (local(x.ap).tipo === 'fora') alertas.push({ t: 'fora', txt: `${x.pat || nomeUn} fez login em outro local (IP ${x.ap.ip || '?'})${x.resp ? ` (${x.resp})` : ''}` });
    else if (x.ap.ts && minAtras(x.ap.ts) > SUMIDO_H * 60) alertas.push({ t: 'sem', txt: `${x.pat || nomeUn} sem sinal há mais de ${SUMIDO_H} h` });
    if (x.ap.bateria != null && x.ap.bateria <= 20 && online(x.ap)) alertas.push({ t: 'bat', txt: `${x.pat || nomeUn} com ${x.ap.bateria}% de bateria` });
  });
  const nAl = t => alertas.filter(z => z.t === t).length;
  const alEf = RV.al !== 'todos' && !nAl(RV.al) ? 'todos' : RV.al;   // sem alerta do tipo escolhido: mostra todos
  const filtroAl = alEf === 'todos' ? alertas : alertas.filter(z => z.t === alEf);
  const LIM_AL = 6, visAl = RV.alMais ? filtroAl : filtroAl.slice(0, LIM_AL);
  const cardAlertas = !alertas.length ? '' : `<div class="card"><h3>Alertas <em>${alertas.length}</em></h3>
      <div class="ras-fil">${[['fora', 'Fora da escola'], ['bat', 'Bateria baixa'], ['sem', 'Sem sinal'], ['todos', 'Todos']].filter(([k]) => k === 'todos' || nAl(k)).map(([k, t]) => `<button class="ras-f ${alEf === k ? 'on' : ''}" data-act="rasAlFiltro" data-f="${k}">${t} <em>${k === 'todos' ? alertas.length : nAl(k)}</em></button>`).join('')}</div>
      ${visAl.length ? visAl.map(z => `<p class="nota">• ${h.esc(z.txt)}</p>`).join('') : '<p class="nota">Nenhum alerta deste tipo.</p>'}
      ${filtroAl.length > LIM_AL ? `<button class="btn sm" data-act="rasAlMais">${RV.alMais ? 'Ver menos' : `Ver mais (${filtroAl.length - LIM_AL})`}</button>` : ''}</div>`;

  return `${abas}<div class="kpis">
      <div class="kpi ok"><span>Online</span><b>${on}</b><small>de ${total} ${cel ? 'aparelhos' : 'notebooks'}</small></div>
      <div class="kpi"><span>Sem sinal</span><b>${com.length - on}</b><small>última posição guardada</small></div>
      <div class="kpi"><span>Fora da escola</span><b>${fora}</b><small>Colégio Vita e arredores</small></div>
      <div class="kpi"><span>${cel ? 'Aparelhos' : 'Notebooks'}</span><b>${total}</b><small>${semAgente} ${cel ? 'sem sinal ainda' : 'sem agente'}</small></div></div>
    ${cardForaLog()}
    ${cardAlertas}
    <div class="tools"><span class="grow muted">${cel ? 'O celular manda sinal com a página aberta, usando o GPS dele.' : 'Atualiza sozinho quando um notebook muda de lugar e confirma presença a cada 15 minutos.'}</span>
      ${cel ? `<button class="btn primary" data-act="rasLinkCel">${h.ic('mais')}Link para o celular</button>` : `<button class="btn primary" data-act="rasInstalar">${h.ic('mais')}Instalar nos notebooks</button>`}</div>
    ${Object.keys(porLocal).length ? `<div class="card"><h3>Onde estão agora</h3>${Object.entries(porLocal).sort().map(([l, xs]) => `<div class="row"><div class="info"><strong>${h.esc(l)}</strong><span>${xs.map(x => h.esc(x.pat || x.modelo || 'Notebook')).join(' · ')}</span></div><b>${xs.length}</b></div>`).join('')}</div>` : ''}
    ${controles(lista)}
    <div class="card flush">${total ? corpoLista(filtrar(lista)) : h.vazio(cel ? 'Nenhum celular ou tablet no Patrimônio' : 'Nenhum notebook no Patrimônio', cel ? 'Cadastre uma seção chamada "Celulares" ou "Tablets" (ou use "Cadastrar no Patrimônio" num celular detectado) e eles aparecem aqui.' : 'Cadastre uma seção chamada "Notebooks" (ou anexe a planilha) e eles aparecem aqui.')}</div>
    ${soltos.length ? `<div class="card"><h3>${cel ? 'Celulares detectados sem cadastro' : 'Aparelhos detectados sem cadastro'} <em>${soltos.length}</em></h3>
      <p class="nota">${cel ? 'O aparelho abriu o link e mandou sinal, mas o patrimônio informado não existe no Patrimônio. Cadastre para ele aparecer como os outros.' : 'O agente instalou e enviou sinal, mas não achei o número de patrimônio no Patrimônio. Vincule ao notebook certo.'}</p>
      ${soltos.map(a => `<div class="row"><div class="info"><strong>${h.esc(a.nome || a.id)}</strong><span>${h.esc(a.so || '')}${a.patrimonio ? ' · patrimônio informado: ' + h.esc(a.patrimonio) : ''} · ${humano(a.ts)}${a.bateria != null ? ' · bateria ' + a.bateria + '%' : ''}</span>${/^0+$/.test(String(a.patrimonio || '').trim()) ? '<span class="ras-aviso">0000 parece número de teste</span>' : ''}</div>
        ${cel ? `<button class="btn sm primary" data-act="rasCadastrar" data-id="${h.esc(a.id)}">Cadastrar no Patrimônio</button>` : ''}
        <button class="btn sm" data-act="rasVincular" data-id="${h.esc(a.id)}">${cel ? 'Vincular a um existente' : 'Vincular'}</button>
        <button class="btn sm danger" data-act="rasApagar" data-id="${h.esc(a.id)}">Remover</button></div>`).join('')}</div>` : ''}
    ${cel ? '' : `<div class="card"><h3>Pontos de Wi-Fi por sala <em>${Object.keys(aps).length}</em></h3>
      <p class="nota">Cada ponto de acesso (BSSID) aponta para uma sala. Quando o notebook se conecta a ele, o app mostra a sala.</p>
      ${Object.entries(aps).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR', { numeric: true })).map(([k, v]) => `<div class="row"><div class="info"><strong>${h.esc(v)}</strong><span>${h.esc(k.replace(/-/g, ':'))}</span></div><button class="xbtn sm" data-act="rasDelAp" data-k="${h.esc(k)}" aria-label="Remover ponto">${h.ic('x')}</button></div>`).join('') || '<p class="muted">Nenhum ponto cadastrado ainda.</p>'}
      ${vistos.length ? `<p class="nota" style="margin-top:10px">Vistos pelos notebooks, ainda sem sala (toque para preencher):</p><div>${vistos.map(k => `<button class="btn sm" data-act="rasPreencher" data-k="${h.esc(k)}">${h.esc(k.replace(/-/g, ':'))}</button>`).join(' ')}</div>` : ''}
      <div class="g2" style="margin-top:10px">${h.campo('BSSID', '<input id="rasBssid" placeholder="a4:2b:b0:11:22:33" autocomplete="off">')}${h.campo('Sala ou local', '<input id="rasLocal" placeholder="Ex.: Sala 204, Laboratório" autocomplete="off">')}</div>
      <button class="btn primary" data-act="rasAddAp">Salvar ponto</button></div>`}
    ${cel ? '' : `<div class="card"><h3>Ponto da escola</h3>
      <p class="nota">${cfg().escola ? `Salvo: ${cfg().escola.lat.toFixed(5)}, ${cfg().escola.lng.toFixed(5)} (raio de ${cfg().escola.raioM} m).` : 'Usando o Colégio Vita (-10,91850, -37,02042) como padrão.'} Como a posição dos notebooks vem do IP (aproximada), na escola aparecem sempre neste ponto. Notebook fora da rede/IP da escola gera o alerta "fez login em outro local". </p>
      <button class="btn primary" data-act="rasEscolaVita">Salvar Colégio Vita como localização da escola</button>
      <p class="nota">Alerta de "fez login em outro local": estando na escola (Wi-Fi da escola), toque no botão abaixo. Notebooks que se conectarem por outro IP serão avisados.${(cfg().ipsEscola || []).length ? ` IPs da escola salvos: ${h.esc((cfg().ipsEscola || []).join(', '))}.` : ' A rede da escola é descoberta sozinha (GPS na escola, ponto de Wi-Fi cadastrado ou 3+ aparelhos no mesmo IP); até lá o app mostra "rede não verificada" e não alerta.'}</p>
      <button class="btn primary" data-act="rasIpEscola">Salvar o IP da escola (estou na escola agora)</button>
      ${(cfg().ipsEscola || []).length ? '<button class="btn" data-act="rasLimparIpEscola">Apagar IPs</button>' : ''}
      <button class="btn" data-act="rasEscola">Redefinir pelo GPS deste aparelho</button></div>`}`;
}


// ---------- Instalador do Windows (.bat) ----------
// O .bat pede administrador, pergunta o nº do patrimônio e instala o agente como Tarefa Agendada.
// AGENTE_PS1 é cópia de agente-rastreio/windows/agente.ps1 (sem acentos); para atualizar rode: python3 agente-rastreio/gerar-embutido.py
//AGENTE-INICIO
const AGENTE_PS1 = String.raw`# Agente de rastreio - Gestao360 / Colegio Vita (Windows)  -  VERSAO 2
# A Tarefa Agendada roda este script a cada 2 minutos. Ele sempre soma o tempo em que o computador
# ficou ligado (localmente), mas so envia ao Firebase quando o notebook muda de Wi-Fi/ponto de acesso
# ou a cada 15 minutos (presenca). A cada 30 minutos ele tambem procura uma versao nova de si mesmo
# no proprio app (gestao360-pagamentos.web.app/agente), se atualiza sozinho e conserta a Tarefa Agendada.

$AGENTE_VERSAO = 2
$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$dir   = $PSScriptRoot
$logF  = Join-Path $dir 'agente.log'
function Log($t) { try { if ((Test-Path $logF) -and (Get-Item $logF).Length -gt 200000) { Remove-Item $logF -Force }; Add-Content $logF ("{0} v{1} {2}" -f (Get-Date -Format s), $AGENTE_VERSAO, $t) } catch {} }
trap { Log ('ERRO: ' + $_.Exception.Message); exit 1 }
$cfg   = Get-Content (Join-Path $dir 'config.json') -Raw | ConvertFrom-Json
$stateFile = Join-Path $dir 'estado.json'
$agora = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
$last  = $null
if (Test-Path $stateFile) { try { $last = Get-Content $stateFile -Raw | ConvertFrom-Json } catch { $last = $null } }
if (-not $last) { $last = [pscustomobject]@{} }
# garante todos os campos (estado de versoes antigas nao tinha os novos)
$padrao = [ordered]@{ bssid=''; ssid=''; envio=0; desde=0; geoTs=0; lat=$null; lng=$null; ip=$null; tick=0; totalMs=0; hojeMs=0; dia=''; inicio=0; upd=0 }
foreach ($k in $padrao.Keys) { if ($null -eq $last.PSObject.Properties[$k]) { $last | Add-Member -NotePropertyName $k -NotePropertyValue $padrao[$k] } }

# ---- tempo ligado: soma o intervalo desde a ultima execucao (so se foi recente, senao o PC estava desligado)
$hoje = (Get-Date).ToString('yyyy-MM-dd')
if (-not [long]$last.inicio) { $last.inicio = $agora }
$delta = $agora - [long]$last.tick
if ([long]$last.tick -gt 0 -and $delta -gt 0 -and $delta -le 360000) {
  $last.totalMs = [long]$last.totalMs + $delta
  if ($last.dia -eq $hoje) { $last.hojeMs = [long]$last.hojeMs + $delta } else { $last.hojeMs = $delta }
} elseif ($last.dia -ne $hoje) { $last.hojeMs = 0 }
$last.dia = $hoje; $last.tick = $agora
$last | ConvertTo-Json | Set-Content $stateFile

# ---- a cada 30 min: procura versao nova do agente no app e se atualiza (valida o arquivo antes de trocar)
$verificar = ($agora - [long]$last.upd) -ge 1800000
if ($verificar) {
  $last.upd = $agora; $last | ConvertTo-Json | Set-Content $stateFile   # grava antes: se a rede falhar, so tenta de novo em 30 min
  try {
    $base = "https://$($cfg.projectId).web.app/agente"
    $v = Invoke-RestMethod -Uri "$base/versao.json?t=$agora" -TimeoutSec 15
    if ([int]$v.v -gt $AGENTE_VERSAO) {
      $tmp = Join-Path $dir 'agente.novo'
      Invoke-WebRequest -Uri "$base/agente.ps1?t=$agora" -OutFile $tmp -UseBasicParsing -TimeoutSec 30
      $h = (Get-FileHash $tmp -Algorithm SHA256).Hash.ToLower()
      if ($h -ne ("$($v.sha256)").ToLower()) { Remove-Item $tmp -Force; throw 'atualizacao: arquivo baixado diferente do esperado' }
      [void][scriptblock]::Create((Get-Content $tmp -Raw))   # confere a sintaxe antes de trocar
      Copy-Item (Join-Path $dir 'agente.ps1') (Join-Path $dir 'agente.anterior.ps1') -Force
      Move-Item $tmp (Join-Path $dir 'agente.ps1') -Force
      Log ("atualizado para a versao " + $v.v)
      return   # a versao nova assume no proximo ciclo (2 min) e envia o sinal
    }
  } catch { Log ('atualizacao: ' + $_.Exception.Message) }
}

function Get-Wifi {
  $ssid = $null; $bssid = $null
  try {
    foreach ($l in (netsh wlan show interfaces 2>$null)) {
      if (-not $ssid  -and $l -match '^\s*SSID\s*:\s*(.+)$')  { $ssid  = $Matches[1].Trim() }
      if (-not $bssid -and $l -match '^\s*BSSID\s*:\s*(.+)$') { $m = [regex]::Match($Matches[1], '(?i)([0-9a-f]{2}[:-]){5}[0-9a-f]{2}'); if ($m.Success) { $bssid = $m.Value.ToLower().Replace('-', ':') } }
    }
  } catch {}
  [pscustomobject]@{ ssid = $ssid; bssid = $bssid }
}
function Get-Bateria {
  try { $b = Get-CimInstance Win32_Battery | Select-Object -First 1; if ($b) { return [int]$b.EstimatedChargeRemaining } } catch {}
  return $null
}
function V($x) {
  if     ($x -is [bool])                          { @{ booleanValue = $x } }
  elseif ($x -is [int] -or $x -is [long])         { @{ integerValue = "$x" } }
  elseif ($x -is [double] -or $x -is [decimal])   { @{ doubleValue = [double]$x } }
  else                                            { @{ stringValue = "$x" } }
}
# conserta a Tarefa Agendada se ela foi desativada ou esta com configuracao antiga (para com bateria, nao reinicia)
function Reparar-Tarefa {
  try {
    $t = Get-ScheduledTask -TaskName 'RastreioVita' -ErrorAction Stop
    $s = $t.Settings
    if ($t.State -ne 'Disabled' -and $s.DisallowStartIfOnBatteries -eq $false -and $s.StopIfGoingOnBatteries -eq $false -and $s.RestartCount -ge 1) { return }
  } catch {}
  $acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + (Join-Path $dir 'agente.ps1') + '"')
  $gat = New-ScheduledTaskTrigger -AtStartup
  $gat.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 2)).Repetition
  $conf = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
  Register-ScheduledTask -TaskName 'RastreioVita' -Action $acao -Trigger $gat -Settings $conf -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
  Log 'tarefa agendada refeita'
}

$wifi = Get-Wifi
$mudou = ($wifi.bssid -ne $last.bssid) -or ($wifi.ssid -ne $last.ssid)
$presencaMs = 60000 * $(if ($cfg.presencaMin) { [int]$cfg.presencaMin } else { 15 })   # padrao: 15 min
$presenca = ($agora - [long]$last.envio) -ge $presencaMs
if (-not ($mudou -or $presenca)) { if ($verificar) { Reparar-Tarefa }; return }   # nada novo: nao grava

# Localizacao por IP (servico gratuito): so quando mudou de rede, sem Wi-Fi ou a cada 30 min.
$lat = $last.lat; $lng = $last.lng; $ip = $last.ip; $geoTs = [long]$last.geoTs
if ((-not $wifi.bssid) -or $mudou -or (($agora - $geoTs) -gt 1800000)) {
  try {
    $g = Invoke-RestMethod -Uri 'https://ipwho.is/' -TimeoutSec 8
    if ($g.success) { $lat = [double]$g.latitude; $lng = [double]$g.longitude; $ip = $g.ip; $geoTs = $agora }
  } catch {}
  if ($geoTs -ne $agora) {   # segundo servico gratuito, caso o primeiro falhe ou esteja bloqueado na rede
    try {
      $g = Invoke-RestMethod -Uri 'https://ipapi.co/json/' -TimeoutSec 8
      if ($g.latitude -and $g.longitude) { $lat = [double]$g.latitude; $lng = [double]$g.longitude; $ip = $g.ip; $geoTs = $agora }
    } catch { Log ('geo: ' + $_.Exception.Message) }
  }
}
$desde = if ($mudou -or -not [long]$last.desde) { $agora } else { [long]$last.desde }

$d = [ordered]@{
  token = $cfg.token; nome = $env:COMPUTERNAME; so = 'Windows'; origem = 'windows'
  patrimonio = $cfg.patrimonio; bateria = Get-Bateria
  ssid = $wifi.ssid; bssid = $wifi.bssid; lat = $lat; lng = $lng; ip = $ip
  ts = [long]$agora; desde = [long]$desde; versao = [long]$AGENTE_VERSAO
  totalMin = [long][math]::Floor([long]$last.totalMs / 60000); hojeMin = [long][math]::Floor([long]$last.hojeMs / 60000); inicio = [long]$last.inicio
}
$campos = @{}; $mask = @()
foreach ($k in $d.Keys) { if ($null -ne $d[$k] -and "$($d[$k])" -ne '') { $campos[$k] = V $d[$k]; $mask += "updateMask.fieldPaths=$k" } }
$url = "https://firestore.googleapis.com/v1/projects/$($cfg.projectId)/databases/(default)/documents/rastreio/$($cfg.dono)/aparelhos/$($cfg.deviceId)?" + (($mask + "key=$($cfg.apiKey)") -join '&')
$body = [Text.Encoding]::UTF8.GetBytes((@{ fields = $campos } | ConvertTo-Json -Depth 6))

$enviou = $false
for ($n = 1; $n -le 3 -and -not $enviou; $n++) {   # ate 3 tentativas (a rede do Wi-Fi demora a voltar depois de acordar)
  try {
    Invoke-RestMethod -Method Patch -Uri $url -ContentType 'application/json; charset=utf-8' -Body $body -TimeoutSec 20 | Out-Null
    $enviou = $true
  } catch {
    Log ('envio ' + $n + ': ' + $_.Exception.Message)
    if ($n -lt 3) { Start-Sleep -Seconds 10 }
  }
}
if ($enviou) {
  $last.bssid = $wifi.bssid; $last.ssid = $wifi.ssid; $last.envio = $agora; $last.desde = $desde
  $last.geoTs = $geoTs; $last.lat = $lat; $last.lng = $lng; $last.ip = $ip
  $last | ConvertTo-Json | Set-Content $stateFile
}   # se falhou, nao marca como enviado: tenta de novo no proximo ciclo (2 min)
if ($verificar) { Reparar-Tarefa }
`;
//AGENTE-FIM

const INSTALA_PS1 = String.raw`$ErrorActionPreference = 'Stop'
$destino = Join-Path $env:ProgramData 'RastreioVita'
New-Item -ItemType Directory -Force -Path $destino | Out-Null
$antigo = $null; try { $antigo = Get-Content (Join-Path $destino 'config.json') -Raw | ConvertFrom-Json } catch {}
Set-Content -Path (Join-Path $destino 'agente.ps1') -Value $agente -Encoding UTF8
Remove-Item (Join-Path $destino 'estado.json') -Force -ErrorAction SilentlyContinue
$serie = (Get-CimInstance Win32_BIOS).SerialNumber -replace '[^A-Za-z0-9]', ''
if ($serie -match '(?i)^(tobefilledbyoem|defaultstring|none|systemserialnumber|0+|1234567890|)$' -or $serie.Length -lt 4) {
  $mac = (Get-CimInstance Win32_NetworkAdapter | Where-Object { $_.MACAddress -and $_.PhysicalAdapter } | Select-Object -First 1).MACAddress
  $serie = ($mac -replace '[^A-Za-z0-9]', '')
}
$id = (($env:COMPUTERNAME + '-' + $serie) -replace '[^A-Za-z0-9\-]', '').ToLower()
$c = $cfgJson | ConvertFrom-Json
$c | Add-Member -NotePropertyName deviceId -NotePropertyValue $id
$pat = ("$env:RASTREIO_PAT").Trim()
if (-not $pat -and $antigo -and $antigo.patrimonio) { $pat = "$($antigo.patrimonio)" }   # reinstalacao: mantem o patrimonio
if (-not $pat) { $pat = $env:COMPUTERNAME }
$c | Add-Member -NotePropertyName patrimonio -NotePropertyValue $pat
$c | ConvertTo-Json | Set-Content (Join-Path $destino 'config.json')
try { icacls (Join-Path $destino 'config.json') /inheritance:r /grant:r '*S-1-5-18:F' '*S-1-5-32-544:F' 2>&1 | Out-Null } catch {}   # SIDs: funciona em Windows em portugues (Administradores)
$acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $destino + '\agente.ps1"')
$gatilho = New-ScheduledTaskTrigger -AtStartup
$gatilho.Repetition = (New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 2)).Repetition
$conf = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'RastreioVita' -Action $acao -Trigger $gatilho -Settings $conf -User 'SYSTEM' -RunLevel Highest -Force | Out-Null
Start-ScheduledTask -TaskName 'RastreioVita'
Write-Host ''
Write-Host ('Instalado como ' + $id + ' (patrimonio: ' + $pat + ').')
Write-Host 'Testando o envio ao Firebase (ate 40 segundos)...'
$st = Join-Path $destino 'estado.json'; $lg = Join-Path $destino 'agente.log'; $ok = $false
for ($i = 0; $i -lt 20; $i++) {
  Start-Sleep -Seconds 2
  if (Test-Path $st) { try { $e = Get-Content $st -Raw | ConvertFrom-Json; if ([long]$e.envio -gt 0) { $ok = $true; break } } catch {} }
}
if ($ok) {
  Write-Host 'OK: o sinal chegou ao Firebase. O aparelho aparece no app em instantes.' -ForegroundColor Green
  if (-not $e.bssid) { Write-Host 'Aviso: nao consegui ler o ponto de Wi-Fi. Ligue o Wi-Fi e a Localizacao do Windows.' -ForegroundColor Yellow }
} else {
  Write-Host 'ERRO: o sinal NAO chegou ao Firebase. Provavel causa: sem internet, proxy ou bloqueio de firestore.googleapis.com neste computador.' -ForegroundColor Red
  if (Test-Path $lg) { Write-Host '--- ultimas linhas do agente.log ---'; Get-Content $lg -Tail 5 | ForEach-Object { Write-Host $_ -ForegroundColor Red } }
  else { Write-Host 'Sem agente.log. Tire uma foto desta tela e mande para o Claude.' }
  try { $r = Invoke-WebRequest -Uri 'https://firestore.googleapis.com/' -UseBasicParsing -TimeoutSec 10; Write-Host ('Teste de rede ao Firebase: HTTP ' + $r.StatusCode) } catch { Write-Host ('Teste de rede ao Firebase falhou: ' + $_.Exception.Message) -ForegroundColor Red }
}
`;

export function montarBat(cfg) {
  const ps = `$cfgJson = @'\n${JSON.stringify(cfg)}\n'@\n$agente = @'\n${AGENTE_PS1}\n'@\n${INSTALA_PS1}`;
  const topo = [
    '@echo off', 'chcp 65001 >nul', 'title Instalar rastreio - Gestao360', 'net session >nul 2>&1',
    'if %errorlevel% neq 0 (', '  echo Pedindo permissao de administrador...',
    `  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"`, '  exit /b', ')',
    'echo === Rastreio de notebooks - Gestao360 ===', 'echo.',
    'if exist "%ProgramData%\\RastreioVita\\config.json" (echo Ja instalado: reinstalando e mantendo o patrimonio.) else set /p RASTREIO_PAT=Numero do patrimonio deste notebook (ex.: NB-001): ',
    'set "RASTREIO_SELF=%~f0"',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $t=[IO.File]::ReadAllText($env:RASTREIO_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('###'+'PS###'); Invoke-Expression $t.Substring($i+8) } catch { Write-Host ''; Write-Host ('ERRO: ' + $_.Exception.Message) -ForegroundColor Red; Write-Host ($_.InvocationInfo.PositionMessage) -ForegroundColor Yellow; Write-Host 'Tire uma foto desta tela e mande para o Claude.' }"`,
    'echo.', 'pause', 'exit /b', '###' + 'PS###'].join('\r\n');
  return topo + '\r\n' + ps.replace(/\r?\n/g, '\r\n');
}
export function baixarTexto(texto, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'application/octet-stream' })); a.download = nome;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const copia = (t, rot) => `<div class="ras-pre">${h.esc(t)}</div><button class="btn sm" data-act="rasCopiar" data-txt="${h.esc(t)}">${rot || 'Copiar'}</button>`;

export const rasActs = {
  rasFiltro(el) { RV.f = RV.f === el.dataset.f && RV.f !== 'todos' ? 'todos' : el.dataset.f; h.render(); },
  rasAlFiltro(el) { RV.al = el.dataset.f; RV.alMais = false; h.render(); },
  rasAlMais() { RV.alMais = !RV.alMais; h.render(); },
  rasRapida(el) { RV.x = RV.x === el.dataset.x ? '' : el.dataset.x; h.render(); },
  rasLimpar() { RV.q = ''; RV.x = ''; RV.s = ''; RV.f = 'todos'; h.render(); },
  rasVista(el) { RV.v = el.dataset.v; try { localStorage.setItem('g360_ras_vista', RV.v); } catch {} h.render(); },
  async rasInstalar() {
    const dono = rastreioDono();
    if (!dono) return h.toast('Entre na conta para instalar.');
    let token;
    try { token = await lerTokenRastreio(); if (!token) { if (cloud.user?.uid !== dono) return h.toast('O dono precisa abrir esta tela uma vez para gerar o acesso.'); token = await gerarTokenRastreio(); } } catch (e) { return h.toast('Não consegui gerar o acesso: ' + e.message); }
    const win = `.\\instalar.ps1 -ProjectId "${firebaseConfig.projectId}" -ApiKey "${firebaseConfig.apiKey}" -Dono "${dono}" -Token "${token}" -Patrimonio "PAT-0000"`;
    const chrome = JSON.stringify({ projectId: { Value: firebaseConfig.projectId }, apiKey: { Value: firebaseConfig.apiKey }, dono: { Value: dono }, token: { Value: token } }, null, 1);
    const c = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ d: dono, k: token })))));
    const linkNb = `${location.origin}/sinal-aparelho.html#c=${c}`;
    h.abrir(`${h.cab('Instalar nos notebooks', 'Rastreio')}<div class="body">
      <h4>Link único: Windows e Chromebook</h4><p class="nota">Abra este link no notebook. No Windows a página oferece o instalador (roda sozinho). No Chromebook ela pede o patrimônio e envia o sinal pelo Chrome (a página precisa ficar aberta; para rodar sem aba aberta, use a extensão abaixo). Contém o acesso secreto: não envie em grupos.</p>${copia(linkNb, 'Copiar link')}
      <h4>Windows: instalador pronto</h4><p class="nota">Baixe o arquivo, copie para cada notebook e dê dois cliques. Ele pede administrador e o número do patrimônio. Contém o acesso secreto: guarde em pen drive ou pasta da TI. Depois de instalado, o agente confere sozinho a cada 30 min se há versão nova e se atualiza, sem precisar mexer no notebook.</p><button class="btn primary" data-act="rasBaixarWin">Baixar instalador (.bat)</button>
      <h4>Windows: comando manual</h4><p class="nota">PowerShell como Administrador, na pasta agente-rastreio/windows. Troque PAT-0000 pelo número do patrimônio do notebook.</p>${copia(win)}
      <h4>Chromebook</h4><p class="nota">Google Admin &gt; Chrome &gt; Apps e extensões: instale a extensão Rastreio e cole esta política.</p>${copia(chrome)}
      <p class="nota">Este acesso é secreto: não envie em grupos. Se vazar, gere outro e reinstale.</p></div>
      <footer><span class="grow"></span><button type="button" class="btn primary" data-act="fechar">Fechar</button></footer>`);
  },
  rasAba(el) { RV.aba = el.dataset.aba === 'cel' ? 'cel' : 'nb'; RV.f = 'todos'; RV.x = ''; RV.s = ''; RV.q = ''; try { localStorage.setItem('g360_ras_aba', RV.aba); } catch {} h.render(); },
  rasCadastrar(el) {
    const a = rastreio.aparelhos[el.dataset.id]; if (!a) return;
    const p0 = /^0+$/.test(String(a.patrimonio || '').trim()) ? '' : (a.patrimonio || '');
    h.abrir(`${h.cab('Cadastrar no Patrimônio', h.esc(a.nome || a.id))}<form data-form="rasCadastrar"><div class="body">
      <p class="nota">Cria o item na seção <b>Celulares</b> do Patrimônio e liga ao aparelho que mandou sinal.</p>
      <input type="hidden" name="ap" value="${h.esc(a.id)}">
      ${h.campo('Número do patrimônio', `<input name="pat" value="${h.esc(p0)}" placeholder="Ex.: CL-003" autocomplete="off" required>`)}
      ${h.campo('Responsável ou setor', '<input name="resp" placeholder="Ex.: Direção" autocomplete="off">')}
      ${h.campo('Modelo', '<input name="modelo" placeholder="Ex.: iPhone 12" autocomplete="off">')}
      ${h.campo('Local cadastrado', '<input name="local" placeholder="Ex.: Sala da direção" autocomplete="off">')}
    </div><footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Cadastrar</button></footer></form>`);
  },
  async rasLinkCel() {
    const dono = rastreioDono();
    if (!dono) return h.toast('Entre na conta para gerar o link.');
    let token;
    try { token = await lerTokenRastreio(); if (!token) { if (cloud.user?.uid !== dono) return h.toast('O dono precisa abrir esta tela uma vez para gerar o acesso.'); token = await gerarTokenRastreio(); } } catch (e) { return h.toast('Não consegui gerar o acesso: ' + e.message); }
    const c = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify({ d: dono, k: token })))));
    const link = `${location.origin}/sinal-aparelho.html#c=${c}`;
    h.abrir(`${h.cab('Celulares e tablets', 'Rastreio')}<div class="body">
      <p class="nota">Abra este link no celular ou tablet (copie pelo WhatsApp da TI ou use o QR code). A página pede o número do patrimônio e começa a enviar sinal: localização (GPS ou IP), bateria e dias/horas online.</p>${copia(link, 'Copiar link')}
      <p class="nota">O sinal só é enviado com a página aberta e a tela ligada (limite do navegador). O link contém o acesso secreto: não envie em grupos. Se vazar, gere outro acesso.</p></div>
      <footer><span class="grow"></span><button type="button" class="btn primary" data-act="fechar">Fechar</button></footer>`);
  },
  async rasBaixarWin() {
    const dono = rastreioDono();
    if (!dono) return h.toast('Entre na conta para baixar o instalador.');
    try {
      let token = await lerTokenRastreio();
      if (!token) { if (cloud.user?.uid !== dono) return h.toast('O dono precisa abrir "Instalar nos notebooks" uma vez para gerar o acesso.'); token = await gerarTokenRastreio(); }
      baixarTexto(montarBat({ projectId: firebaseConfig.projectId, apiKey: firebaseConfig.apiKey, dono, token, presencaMin: 15 }), 'Instalar-Rastreio-Gestao360.bat');
      h.toast('Instalador baixado. Guarde só em pen drive ou pasta da TI.');
    } catch (e) { h.toast('Não consegui gerar o instalador: ' + e.message); }
  },
  rasLocal(el) {
    const x = todosItens().find(i => i.ap?.id === el.dataset.id), a = x?.ap || rastreio.aparelhos[el.dataset.id]; if (!a) return;
    const l = local(a), on = online(a), dt = a.ts ? new Date(a.ts).toLocaleString('pt-BR') : 'nunca';
    const li = (r, v) => v ? `<div class="row"><div class="info"><strong>${r}</strong><span>${h.esc(String(v))}</span></div></div>` : '';
    const mapa = mapaUrl(a) ? `<a class="btn primary" target="_blank" rel="noopener" href="${mapaUrl(a)}">Abrir no mapa</a>` : '';
    h.abrir(`${h.cab(x?.tipo === 'cel' || ehCelAp(a) ? 'Localização do aparelho' : 'Localização do notebook', h.esc(x?.pat || a.nome || a.id))}<div class="body">
      <p>${chip(on ? 'Online' : `Sem sinal ${humano(a.ts)}`, on ? 'ok' : (minAtras(a.ts) > SUMIDO_H * 60 ? 'bad' : ''))}</p>
      ${li(on ? 'Onde está agora' : 'Última posição conhecida', l.t)}
      ${li('Cadastrado no Patrimônio', x?.loc)}
      ${li('Responsável', x?.resp)}
      ${li('Wi-Fi', a.ssid)}${li('Ponto de acesso (BSSID)', a.bssid)}
      ${li('Último sinal', dt)}${li('Bateria', a.bateria != null ? a.bateria + '%' : '')}
      ${li('IP', a.ip)}
      ${l.tipo !== 'fora' ? li('Por que aparece como escola', motivoEscola(a)) : ''}
      ${(() => { const q = pos(a); return q ? li(gpsCel(a) ? 'Localização por GPS do aparelho' : q.escola ? 'Localização (Colégio Vita)' : 'Localização aproximada por IP (outro local)', `${q.lat.toFixed(5)}, ${q.lng.toFixed(5)}`) : ''; })()}
      ${l.tipo === 'fora' ? `<p class="nota"><b>Este aparelho ${gpsCel(a) ? `está a ${kmTxt(l.d)} do Colégio Vita (GPS)` : 'fez login fora da rede do Colégio Vita'}.</b></p>` : ''}
      ${on ? '' : '<p class="nota">Sem sinal significa que o agente do notebook não avisou nos últimos 25 min (PC desligado, sem internet ou agente parado). A posição acima é a última guardada.</p>'}
      </div><footer><span class="grow"></span>${mapa}<button type="button" class="btn primary" data-act="fechar">Fechar</button></footer>`);
  },
  async rasNotif() { try { const r = await Notification.requestPermission(); h.toast(r === 'granted' ? 'Avisos ativados neste aparelho' : 'Avisos não ativados'); } catch { h.toast('Este navegador não permite avisos'); } },
  rasCopiar: async el => { try { await navigator.clipboard.writeText(el.dataset.txt); h.toast('Copiado'); } catch { h.toast('Não consegui copiar. Selecione o texto e copie.'); } },
  rasVincular(el) {
    const a = rastreio.aparelhos[el.dataset.id]; if (!a) return;
    const cl = ehCelAp(a), { lista } = notebooks(cl ? 'cel' : 'nb'), livres = lista.filter(x => !x.ap);
    if (!livres.length) return h.toast(cl ? 'Todos os celulares do Patrimônio já têm aparelho. Use "Cadastrar no Patrimônio".' : 'Todos os notebooks do Patrimônio já têm aparelho vinculado.');
    h.abrir(`${h.cab('Vincular aparelho', h.esc(a.nome || a.id))}<form data-form="rasVincular"><div class="body">
      <input type="hidden" name="ap" value="${h.esc(a.id)}">
      ${h.campo('Notebook do Patrimônio', `<select name="item">${livres.map(x => `<option value="${x.c.id}|${x.it.id}">${h.esc(x.pat || x.modelo || 'Sem número')}${x.resp ? ' · ' + h.esc(x.resp) : ''}</option>`).join('')}</select>`)}
    </div><footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Vincular</button></footer></form>`);
  },
  rasDesvincular(el) {
    const c = P().cats.find(x => x.id === el.dataset.c), it = c?.itens.find(i => i.id === el.dataset.id);
    if (!it || !confirm('Desvincular o aparelho deste notebook?')) return;
    delete it.rastreio; save(); h.toast('Desvinculado');
  },
  async rasApagar(el) {
    if (!confirm('Remover este aparelho da lista? Se o agente continuar instalado, ele volta a aparecer.')) return;
    try { await apagarAparelho(el.dataset.id); } catch (e) { h.toast('Não consegui remover: ' + e.message); }
  },
  rasPreencher: el => { const i = document.getElementById('rasBssid'); if (i) { i.value = el.dataset.k.replace(/-/g, ':'); document.getElementById('rasLocal')?.focus(); } },
  async rasAddAp() {
    const k = chave(document.getElementById('rasBssid')?.value), nome = (document.getElementById('rasLocal')?.value || '').trim();
    if (k.length < 17 || !nome) return h.toast('Informe o BSSID completo (6 pares) e o nome da sala.');
    try { await salvarRastreioCfg({ aps: { [k]: nome } }); h.toast('Ponto salvo'); } catch (e) { h.toast('Não consegui salvar: ' + e.message); }
  },
  async rasDelAp(el) {
    if (!confirm('Remover este ponto de Wi-Fi?')) return;
    try { await salvarRastreioCfg({ aps: { [el.dataset.k]: campoApagar() } }); } catch (e) { h.toast('Não consegui remover: ' + e.message); }
  },
  async rasIpEscola() {
    try {
      const r = await fetch('https://ipwho.is/'), g = await r.json(); if (!g.success || !g.ip) throw new Error('não consegui ler o IP');
      const lista = Array.from(new Set([...(cfg().ipsEscola || []), g.ip]));
      await salvarRastreioCfg({ ipsEscola: lista }); h.toast(`IP da escola salvo (${g.ip}). Notebooks em outro IP geram alerta.`);
    } catch (e) { h.toast('Não consegui salvar o IP: ' + e.message); }
  },
  async rasLimparIpEscola() {
    if (!confirm('Apagar os IPs da escola? O alerta de "outro local" será desligado.')) return;
    try { await salvarRastreioCfg({ ipsEscola: [] }); h.toast('IPs apagados'); } catch (e) { h.toast('Não consegui apagar: ' + e.message); }
  },
  async rasEscolaVita() {
    try { await salvarRastreioCfg({ escola: { lat: VITA.lat, lng: VITA.lng, raioM: VITA.raioM } }); h.toast('Localização do Colégio Vita salva'); } catch (e) { h.toast('Não consegui salvar: ' + e.message); }
  },
  rasEscola() {
    if (!navigator.geolocation) return h.toast('Este aparelho não informa localização.');
    navigator.geolocation.getCurrentPosition(
      async p => { try { await salvarRastreioCfg({ escola: { lat: p.coords.latitude, lng: p.coords.longitude, raioM: 300 } }); h.toast('Ponto da escola salvo'); } catch (e) { h.toast('Não consegui salvar: ' + e.message); } },
      () => h.toast('Não consegui pegar o GPS. Permita a localização no navegador.'), { enableHighAccuracy: true, timeout: 20000 });
  },
};

export const rasForms = {
  rasCadastrar(v) {
    const pat = (v.pat || '').trim(); if (!pat) throw new Error('informe o número do patrimônio.');
    if (!rastreio.aparelhos[v.ap]) throw new Error('aparelho não encontrado.');
    let c = P().cats.find(x => RE_CEL.test(x.nome));
    if (!c) { c = { id: uid(), nome: 'Celulares', cols: ['Patrimônio', 'Responsável', 'Modelo', 'Local'], itens: [] }; P().cats.push(c); }
    const f = re => c.cols.findIndex(x => re.test(x)), kp = Math.max(0, f(/patrim/i)), kr = f(/respons/i), km = f(/modelo/i), kl = c.cols.findIndex(x => /^local$/i.test(x.trim()));
    const ex = c.itens.find(i => N(i.v[kp]) === N(pat)), it = ex || { id: uid(), v: c.cols.map(() => ''), anexos: [] };
    it.v[kp] = pat; if (kr >= 0 && (v.resp || '').trim()) it.v[kr] = v.resp.trim(); if (km >= 0 && (v.modelo || '').trim()) it.v[km] = v.modelo.trim(); if (kl >= 0 && (v.local || '').trim()) it.v[kl] = v.local.trim();
    if (!ex) c.itens.push(it);
    it.rastreio = v.ap; save(); h.fechar(); h.toast('Cadastrado: ' + pat);
  },
  rasVincular(v) {
    const [cid, iid] = (v.item || '').split('|');
    const c = P().cats.find(x => x.id === cid), it = c?.itens.find(i => i.id === iid);
    if (!it) throw new Error('escolha o notebook.');
    it.rastreio = v.ap; save(); h.fechar(); h.toast('Aparelho vinculado');
  },
};

export const rasInputs = { rasBusca: t => { RV.q = t.value; h.render(); }, rasSala: t => { RV.s = t.value; h.render(); }, rasOrd: t => { RV.o = t.value; h.render(); } };
