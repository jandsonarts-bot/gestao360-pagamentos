// Aba "Destaque do Mês": ranking por categoria (porteiros, inspetores, equipe de apoio) com 4 critérios
// (pontualidade, voto dos colaboradores, pró-atividade, voto do gestor), metas, prêmios, votação por QR Code,
// pedidos de horas extras por link e banco de horas do mês. Tudo fica no Firestore em destaque/{dono}/...
// (fotos reduzidas dentro do próprio documento: não usa Storage nem plano pago).
import { state, cloud, nuvem, uid } from './store.js';
import { resumoMes, limitesMes, temJornada } from './ponto-calc.js';

let h; // utilidades do app.js
export function initDestaque(util) { h = util; }

const CATS = { porteiro: ['Porteiros', 'Porteiro'], inspetor: ['Inspetores', 'Inspetor'], apoio: ['Equipe de apoio', 'Apoio'] };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const CFG0 = { aberta: true, mes: '', pesos: { pont: 30, col: 25, pro: 20, ges: 25 }, penAtraso: 0.5, penFalta: 3, bonusHora: 0.1, bonusMax: 2, base: 5, meta: 8, premioMeta: 0, premioDestaque: 0 };
const D = { dono: '', pronto: false, carregando: false, erro: '', cfg: { ...CFG0, pesos: { ...CFG0.pesos } }, pessoas: [], lanc: [], votos: [], horas: [], ponto: {}, pontoCarr: {} };
const U = () => (h.ui.ds ??= { sub: 'ranking', mes: '', cat: 'porteiro', busca: '' });
let fotoTmp = null;

const mesHoje = () => h.hoje().slice(0, 7);
const mesSel = () => U().mes || D.cfg.mes || mesHoje();
const nomeMes = m => `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
const somaMes = (m, n) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const f1 = x => (Math.round(x * 10) / 10).toFixed(1).replace('.', ',');
const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtMin = m => { const hh = Math.floor(m / 60), mm = m % 60; return `${hh} h${mm ? ' ' + String(mm).padStart(2, '0') + ' min' : ''}`; };
const dia = iso => String(iso || '').split('-').reverse().join('/');
const pessoa = id => D.pessoas.find(p => p.id === id);
const iniciais = n => String(n).trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '?';
const FOTO_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const avatar = p => p.foto && FOTO_OK.test(p.foto) ? `<img class="ds-img" src="${p.foto}" alt="">` : `<div class="av">${h.esc(iniciais(p.nome))}</div>`;
const hashEmail = async e => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e)))].map(b => b.toString(16).padStart(2, '0')).join('');
const base = () => ['destaque', D.dono];
const linkBase = () => new URL('votar.html', location.href).href + '?d=' + encodeURIComponent(D.dono);
const linkVoto = () => linkBase();
const linkHoras = () => linkBase() + '&t=horas';

// ---------- nuvem ----------
async function carregar(forcar) {
  const fb = nuvem(); if (!fb || !cloud.user || !cloud.impDono) return;
  if (D.dono && D.dono !== cloud.impDono) { D.pronto = false; D.erro = ''; }   // trocou de conta
  if (D.carregando || (D.pronto && D.dono === cloud.impDono && !forcar) || (D.erro && !forcar)) return;
  D.dono = cloud.impDono; D.carregando = true; D.erro = ''; if (forcar) h.render();
  try {
    const { F, db } = fb, b = base();
    const [c, ps, ls, vs, hs] = await Promise.all([F.getDoc(F.doc(db, ...b)), ...['pessoas', 'lanc', 'votos', 'horas'].map(k => F.getDocs(F.collection(db, ...b, k)))]);
    const cfg = c.exists() ? c.data().cfg || {} : {};
    D.cfg = { ...CFG0, ...cfg, pesos: { ...CFG0.pesos, ...(cfg.pesos || {}) } };
    const lista = q => q.docs.map(d => ({ id: d.id, ...d.data() }));
    D.pessoas = lista(ps).sort((a, z) => a.nome.localeCompare(z.nome)); D.lanc = lista(ls); D.votos = lista(vs); D.horas = lista(hs);
    D.pronto = true; if (!D.sinc) { D.sinc = true; sincPublico().catch(() => {}); }
  } catch (e) { D.erro = /permission|insufficient/i.test(e.message) ? 'Sem permissão. Publique as regras do Firestore (publicar.bat) e entre com a conta do gestor.' : e.message; }
  D.carregando = false; h.render();
}
const salvarCfg = () => { const { F, db } = nuvem(); return F.setDoc(F.doc(db, ...base()), { dono: D.dono, cfg: D.cfg }, { merge: true }).then(() => { sincPublico().catch(() => {}); }); };
// Cópia pública (sem e-mail) da equipe e do estado da votação: é o que a página do QR Code lê, aberta a qualquer conta Google (funcionários e alunos).
async function sincPublico() {
  if (!D.pronto || souFunc() || !nuvem()) return;
  const { F, db } = nuvem(), b = base(), ativos = D.pessoas.filter(p => p.ativo !== false), ids = new Set(ativos.map(p => p.id));
  await F.setDoc(F.doc(db, ...b, 'pub', 'votacao'), { aberta: !!D.cfg.aberta, mes: D.cfg.mes || '' });
  const ex = await F.getDocs(F.collection(db, ...b, 'equipe'));
  await Promise.all([...ativos.map(p => F.setDoc(F.doc(db, ...b, 'equipe', p.id), { nome: p.nome, cat: p.cat, setor: p.setor || '', foto: p.foto || '', eh: p.eh || '' })), ...ex.docs.filter(d => !ids.has(d.id)).map(d => F.deleteDoc(F.doc(db, ...b, 'equipe', d.id)))]);
}
async function salvarAcesso() {
  const { F, db } = nuvem(), emails = [...new Set(D.pessoas.filter(p => p.ativo !== false && p.email).map(p => p.email.toLowerCase()))];
  await F.setDoc(F.doc(db, ...base(), 'priv', 'acesso'), { emails });
  sincPublico().catch(() => {});
}

// ---------- ponto (batidas do mês) ----------
// Pontualidade vem do ponto virtual quando a pessoa tem jornada cadastrada (aba Ponto). Ocorrências lançadas à mão somam ao ponto.
export async function carregarPonto(mes, forcar) {
  if (!D.pronto || D.cfg.pontoAuto === false || (!forcar && (D.ponto[mes] || D.pontoCarr[mes]))) return;
  D.pontoCarr[mes] = true;
  try {
    const { F, db } = nuvem(), { ini, fim } = limitesMes(mes);
    const q = await F.getDocs(F.query(F.collection(db, ...base(), 'ponto'), F.where('ts', '>=', new Date(ini)), F.where('ts', '<', new Date(fim))));
    const bats = [], justs = [];
    q.docs.forEach(d => { const x = d.data(), ms = x.ts?.toMillis ? x.ts.toMillis() : +x.ts; if (!ms) return; if (x.k === 'j') justs.push({ id: d.id, pid: x.pid, d: x.d, mot: x.mot || '' }); else if (x.k === 'b') bats.push({ id: d.id, ms, pid: x.pid || '', email: x.email || '', via: x.via || '', mot: x.mot || '' }); });
    D.ponto[mes] = { bats, justs };
  } catch (e) { D.ponto[mes] = { bats: [], justs: [], erro: e.message }; }
  D.pontoCarr[mes] = false; h.render();
}
export const dsGet = () => D;
export const dsCarregar = carregar;
export const dsBase = base;
export const dsSalvarCfg = () => salvarCfg();
export const dsSalvarAcesso = () => salvarAcesso();
export const dsLimparPonto = () => { D.ponto = {}; D.pontoCarr = {}; };

// ---------- pontuação ----------
const limita = x => Math.max(0, Math.min(10, x));
const media = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;
function calcular(mes) {
  const c = D.cfg, w = c.pesos, porEmail = {};
  D.pessoas.forEach(p => { if (p.email) porEmail[p.email.toLowerCase()] = p.id; });
  const cont = {}, notas = {};
  D.votos.filter(v => v.mes === mes).forEach(v => {
    const eu = porEmail[String(v.email).toLowerCase()];   // nota ou voto em si mesmo não conta
    Object.values(v.v || {}).forEach(pid => { if (pid && eu !== pid) cont[pid] = (cont[pid] || 0) + 1; });
    Object.entries(v.n || {}).forEach(([pid, x]) => { const q = Number(x); if (pid !== eu && Number.isFinite(q)) (notas[pid] = notas[pid] || []).push(Math.max(5, limita(q))); });
  });
  const maxCat = {}; D.pessoas.forEach(p => { maxCat[p.cat] = Math.max(maxCat[p.cat] || 0, cont[p.id] || 0); });
  const soma = w.pont + w.col + w.pro + w.ges || 1;
  return D.pessoas.filter(p => p.ativo !== false).map(p => {
    const L = D.lanc.filter(x => x.pid === p.id && x.mes === mes), n = t => L.filter(x => x.tipo === t).length;
    const pt = D.cfg.pontoAuto !== false && D.ponto[mes] && !D.ponto[mes].erro && temJornada(p, D.cfg.ponto || {}) ? resumoMes(p, mes, D.ponto[mes].bats, D.ponto[mes].justs, D.cfg.ponto || {}, h.hoje()) : null;
    const at = n('atraso') + (pt ? pt.at : 0), fa = n('falta') + (pt ? pt.fa : 0), ju = n('justif') + (pt ? pt.ju : 0);
    const min = D.horas.filter(x => x.pid === p.id && x.mes === mes && x.status === 'aprovada').reduce((a, x) => a + (x.min || 0), 0);
    const pend = D.horas.filter(x => x.pid === p.id && x.mes === mes && x.status === 'pendente').reduce((a, x) => a + (x.min || 0), 0);
    const np = limita(10 - at * c.penAtraso - fa * c.penFalta);
    const NT = notas[p.id], vt = NT ? NT.length : (cont[p.id] || 0), nc = NT ? media(NT) : (cont[p.id] && maxCat[p.cat] ? 10 * vt / maxCat[p.cat] : c.base);
    const prM = media(L.filter(x => x.tipo === 'pro').map(x => +x.nota || 0)), bonus = Math.min(c.bonusMax, min / 60 * c.bonusHora);
    const nr = limita((prM ?? c.base) + bonus);
    const gsM = media(L.filter(x => x.tipo === 'ges').map(x => +x.nota || 0)), ng = limita(gsM ?? c.base);
    const nf = (w.pont * np + w.col * nc + w.pro * nr + w.ges * ng) / soma;
    return { p, doPonto: !!pt, at, fa, ju, min, pend, np, vt, nc, nr, ng, bonus, nf, semPro: prM == null, semGes: gsM == null };
  });
}
const ranking = (mes, cat) => calcular(mes).filter(r => r.p.cat === cat).sort((a, z) => z.nf - a.nf || z.np - a.np || a.p.nome.localeCompare(z.p.nome));

// ---------- telas ----------
function vFalta(msg) { return `<div class="card">${h.vazio(msg[0], msg[1])}</div>`; }
function topo() {
  const u = U(), m = mesSel(), pill = (k, t, n) => `<button class="pill ${u.sub === k ? 'on' : ''}" data-act="dsSub" data-s="${k}">${t}${n ? ` <em>${n}</em>` : ''}</button>`;
  const pend = D.horas.filter(x => x.status === 'pendente').length;
  return `<div class="tools imp-subs"><div class="pills">${pill('ranking', 'Ranking')}${pill('pessoas', 'Pessoas', D.pessoas.length)}${pill('lanc', 'Ocorrências e notas')}${pill('horas', 'Horas extras', pend)}${pill('votacao', 'Votação (QR)')}${pill('quem', 'Quem votou', D.votos.filter(v => v.mes === m).length)}${pill('ajustes', 'Regras e prêmios')}</div>
    <span class="grow"></span><div class="mes"><button data-act="dsMes" data-n="-1" aria-label="Mês anterior">${h.ic('esq')}</button><span class="lbl">${nomeMes(m)}</span><button data-act="dsMes" data-n="1" aria-label="Próximo mês">${h.ic('dir')}</button></div>
    <button class="btn sm" data-act="dsAtualizar" title="Buscar votos e pedidos novos">${h.ic('baixar')}Atualizar</button></div>`;
}
// ---------- vitrine moderna: destaque de cada categoria, votação, imagem e apresentação na TV ----------
const areaDe = p => String(p.setor || '').trim() || 'Sem área';
const porArea = l => { const g = {}; l.forEach(p => (g[areaDe(p)] = g[areaDe(p)] || []).push(p)); return Object.entries(g).sort((a, z) => a[0].localeCompare(z[0])); };
const vencedores = m => Object.keys(CATS).map(k => { const r = ranking(m, k)[0]; return r && r.nf > 0 ? { k, r } : null; }).filter(Boolean);
const diasMes = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
function cicloMes(m) { const hoje = h.hoje(), t = hoje.slice(0, 7), N = diasMes(m), d = m < t ? N : m > t ? 0 : +hoje.slice(8, 10); return { N, d, falta: N - d }; }
function hero(m) {
  const c = D.cfg, V = D.votos.filter(v => v.mes === m), aberta = c.aberta && c.mes === m, { N, d, falta } = cicloMes(m);
  const com = D.pessoas.filter(p => p.email && p.ativo !== false), vot = new Set(V.map(v => String(v.email).toLowerCase())), nv = com.filter(p => vot.has(p.email.toLowerCase())).length;
  const est = falta <= 0 ? 'crit' : falta <= 3 ? 'crit' : falta <= 7 ? 'warn' : '';
  const txt = m < mesHoje() ? 'Mês encerrado.' : m > mesHoje() ? 'Mês ainda não começou.' : falta === 0 ? 'Último dia do mês. Feche a votação para apurar o destaque.' : falta <= 3 ? 'Reta final. Lembre a equipe de votar.' : falta <= 7 ? 'Última semana do mês.' : `O mês está ${Math.round(100 * d / N)}% completo.`;
  return `<section class="ds-b"><div class="ds-b-head">
    <div class="ds-ring ${est}" role="img" aria-label="${falta} dias para fechar o mês"><svg width="140" height="140" viewBox="0 0 140 140" aria-hidden="true"><circle class="trilho" cx="70" cy="70" r="60"/><circle class="arco" cx="70" cy="70" r="60" style="stroke-dashoffset:${Math.round(377 * (1 - d / N))}"/></svg><div class="c"><b>${falta}</b><small>${falta === 1 ? 'dia para fechar' : 'dias para fechar'}</small></div></div>
    <div class="ds-b-info"><small>Colégio Vita</small><h2>Destaque do Mês · ${nomeMes(m)}</h2><p>${txt}</p>
      <div class="ds-b-sel"><span class="ds-selo2 ${aberta ? '' : 'off'}">${aberta ? 'Votação aberta' : 'Votação fechada'}</span><button type="button" class="ds-b-prog" data-act="dsSub" data-s="quem" title="Ver quem já votou">${com.length ? `${nv} de ${com.length} colaboradores já votaram` : `${V.length} voto${V.length === 1 ? '' : 's'} neste mês`}</button></div></div></div>
    ${aberta ? '' : `<div class="ds-b-aviso"><span>A votação de ${nomeMes(m)} está fechada. O QR Code só aceita notas depois que você abrir.</span><button class="btn primary" data-act="dsAbrirVotacao">Abrir votação</button></div>`}
    <div class="ds-b-acoes">${aberta ? `<button class="btn" data-act="dsAbrirVotacao">${h.ic('x')}Encerrar votação</button>` : ''}<button class="btn primary" data-act="dsImagem">${h.ic('baixar')}Gerar imagem</button><button class="btn" data-act="dsQr" data-t="v">${h.ic('check')}QR Code</button><button class="btn" data-act="dsZapVoto">${h.ic('zap')}Enviar link</button><button class="btn" data-act="dsMeuVoto">${h.ic('destaque')}Minhas notas</button><button class="btn" data-act="dsCartaz">${h.ic('documentos')}Card para a escola</button><button class="btn" data-act="dsTv">${h.ic('paleta')}Apresentar na TV</button></div></section>`;
}
function dMeuVoto() {
  const m = mesSel(), email = String(cloud.user?.email || '').toLowerCase(), meu = D.votos.find(x => x.id === m + '_' + email)?.n || {};
  const linha = p => { const v = meu[p.id]; return `<div class="ds-nl"><div class="ds-nl-p">${avatar(p)}<span>${h.esc(p.nome.split(' ')[0])}</span></div><input type="range" min="5" max="10" step="1" name="n_${h.esc(p.id)}" value="${v ?? 5}" ${v != null ? 'data-on="1"' : ''} oninput="this.dataset.on=1;this.nextElementSibling.textContent=this.value" aria-label="Nota de ${h.esc(p.nome)}"><output>${v ?? 5}</output></div>`; };
  const grupo = k => { const l = D.pessoas.filter(p => p.cat === k && p.ativo !== false && String(p.email || '').toLowerCase() !== email); if (!l.length) return ''; const A = porArea(l); return `<h4 class="eq-setor">${CATS[k][0]}</h4>${A.map(([a, ps]) => `${A.length > 1 || a !== 'Sem área' ? `<div class="ds-area">${h.esc(a)}</div>` : ''}${ps.map(linha).join('')}`).join('')}`; };
  h.abrir(`${h.cab('Minhas notas', nomeMes(m) + ' · de 5 a 10 para cada pessoa')}<form data-form="dsMeuVoto"><div class="body"><p class="muted">Todos já começam com nota 5, que é a base de quem está na equipe. Mexa na barra para subir a nota (até 10). A pontualidade vem sozinha do ponto.</p>${Object.keys(CATS).map(grupo).join('') || '<p class="muted">Cadastre as pessoas primeiro.</p>'}${Object.keys(meu).length ? '<p class="muted">Você já avaliou neste mês. Pode mudar as notas e salvar de novo.</p>' : ''}</div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Salvar minhas notas</button></footer></form>`);
}
const carregaImg = src => new Promise(ok => { if (!src || !FOTO_OK.test(src)) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
async function desenhaCard(cv) {
  const x = cv.getContext('2d'), m = mesSel(), w = vencedores(m), c = D.cfg, F = 'system-ui, "Segoe UI", Roboto, sans-serif';
  const rr = (a, b, ww, hh, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + ww, b, a + ww, b + hh, r); x.arcTo(a + ww, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + ww, b, r); x.closePath(); };
  arteFundo(x, 300); estrela(x, 965, 105, 44, 18, '#D2FB17'); estrela(x, 880, 190, 22, 9, '#ffffff');
  x.fillStyle = '#D2FB17'; rr(70, 78, 440, 58, 29); x.fill(); x.fillStyle = '#2a1a63'; x.font = `600 28px ${F}`; x.textAlign = 'left'; x.fillText('DESTAQUE DO MÊS', 100, 117);
  x.fillStyle = '#fff'; x.font = `700 64px ${F}`; x.fillText(nomeMes(m).replace(/^./, s => s.toUpperCase()), 70, 232); x.font = `400 34px ${F}`; x.fillText('Colégio Vita', 70, 282);
  const fotos = await Promise.all(w.map(o => carregaImg(o.r.p.foto))); let y = 330; const alt = w.length > 2 ? 270 : 330, gap = 24;
  w.forEach((o, i) => {
    x.fillStyle = '#7E53FA'; rr(70, y, 940, alt, 36); x.fill();
    const cx = 70 + 40 + 100, cy = y + alt / 2; x.save(); x.beginPath(); x.arc(cx, cy, 100, 0, 7); x.clip();
    if (fotos[i]) { const s = Math.min(fotos[i].width, fotos[i].height); x.drawImage(fotos[i], (fotos[i].width - s) / 2, (fotos[i].height - s) / 2, s, s, cx - 100, cy - 100, 200, 200); } else { x.fillStyle = '#fff'; x.fillRect(cx - 100, cy - 100, 200, 200); x.fillStyle = '#653DDB'; x.font = `700 76px ${F}`; x.textAlign = 'center'; x.fillText(iniciais(o.r.p.nome), cx, cy + 26); x.textAlign = 'left'; }
    x.restore(); x.lineWidth = 8; x.strokeStyle = '#D2FB17'; x.beginPath(); x.arc(cx, cy, 100, 0, 7); x.stroke();
    const tx = 70 + 40 + 200 + 40; x.fillStyle = '#D2FB17'; x.font = `600 28px ${F}`; x.textAlign = 'left'; x.fillText(CATS[o.k][0].toUpperCase(), tx, cy - 50);
    let fs = 64; const nome = o.r.p.nome; do { x.font = `700 ${fs}px ${F}`; fs -= 2; } while (x.measureText(nome).width > 1010 - tx && fs > 28); x.fillStyle = '#fff'; x.fillText(nome, tx, cy + 18);
    x.font = `400 34px ${F}`; x.fillText(o.r.p.setor || 'Parabéns pelo destaque!', tx, cy + 72);
    y += alt + gap;
  });
  if (!w.length) { x.fillStyle = '#fff'; x.font = `500 40px ${F}`; x.fillText('Ainda não há notas neste mês.', 70, 420); }
  x.fillStyle = '#fff'; x.font = `400 30px ${F}`; x.textAlign = 'center'; x.fillText('Viva a educação do jeito Vita', 540, 1296);
}
function estrela(x, cx, cy, R, r, cor) { x.fillStyle = cor; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, d = i % 2 ? r : R; x[i ? 'lineTo' : 'moveTo'](cx + d * Math.cos(a), cy + d * Math.sin(a)); } x.closePath(); x.fill(); }
function arteFundo(x, cy, H = 1350) {
  const g = x.createRadialGradient(540, cy, 40, 540, cy, 950); g.addColorStop(0, '#8A63FF'); g.addColorStop(1, '#4B27B8'); x.fillStyle = g; x.fillRect(0, 0, 1080, H);
  for (let i = 0; i < 24; i += 2) { x.fillStyle = 'rgba(255,255,255,.07)'; x.beginPath(); x.moveTo(540, cy); x.arc(540, cy, 1600, i * Math.PI / 12, (i + 1) * Math.PI / 12); x.closePath(); x.fill(); }
  let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280, cores = ['#D2FB17', '#ffffff', '#b79bff', '#ffd54a'];
  for (let i = 0; i < 80; i++) { x.save(); x.translate(rnd() * 1080, rnd() * H); x.rotate(rnd() * 6); x.fillStyle = cores[i % 4]; x.globalAlpha = .5 + rnd() * .4; x.fillRect(-9, -4, 18, 8); x.restore(); }
  x.globalAlpha = 1;
}
async function desenhaPessoa(cv, o) {
  const x = cv.getContext('2d'), m = mesSel(), c = D.cfg, F = 'system-ui, "Segoe UI", Roboto, sans-serif', cy = 610, R = 235, foto = await carregaImg(o.r.p.foto);
  const rr = (a, b, ww, hh, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + ww, b, a + ww, b + hh, r); x.arcTo(a + ww, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + ww, b, r); x.closePath(); };
  arteFundo(x, cy); x.textAlign = 'center';
  x.fillStyle = '#D2FB17'; rr(250, 62, 580, 70, 35); x.fill(); x.fillStyle = '#2a1a63'; x.font = `700 32px ${F}`; x.fillText('★  DESTAQUE DO MÊS  ★', 540, 108);
  x.fillStyle = '#fff'; x.font = `700 50px ${F}`; x.fillText(nomeMes(m).replace(/^./, t => t.toUpperCase()), 540, 192); x.font = `400 28px ${F}`; x.fillText('Colégio Vita', 540, 232);
  [[150, 430, 38], [935, 400, 30], [120, 800, 28], [960, 790, 40], [220, 270, 20], [870, 270, 22]].forEach(([a, b, r], i) => estrela(x, a, b, r, r * .42, i % 2 ? '#ffffff' : '#D2FB17'));
  x.save(); x.shadowColor = 'rgba(210,251,23,.65)'; x.shadowBlur = 60; x.fillStyle = '#D2FB17'; x.beginPath(); x.arc(540, cy, R + 12, 0, 7); x.fill(); x.restore();
  x.save(); x.beginPath(); x.arc(540, cy, R, 0, 7); x.clip();
  if (foto) { const q = Math.min(foto.width, foto.height); x.drawImage(foto, (foto.width - q) / 2, (foto.height - q) / 2, q, q, 540 - R, cy - R, R * 2, R * 2); } else { x.fillStyle = '#fff'; x.fillRect(540 - R, cy - R, R * 2, R * 2); x.fillStyle = '#653DDB'; x.font = `700 170px ${F}`; x.fillText(iniciais(o.r.p.nome), 540, cy + 58); }
  x.restore();
  x.fillStyle = '#D2FB17'; x.strokeStyle = '#4B27B8'; x.lineWidth = 6; x.beginPath(); x.moveTo(430, cy - R + 14); x.lineTo(412, cy - R - 70); x.lineTo(485, cy - R - 28); x.lineTo(540, cy - R - 92); x.lineTo(595, cy - R - 28); x.lineTo(668, cy - R - 70); x.lineTo(650, cy - R + 14); x.closePath(); x.fill(); x.stroke();
  [[412, -70], [540, -92], [668, -70]].forEach(([a, b]) => { x.fillStyle = '#fff'; x.beginPath(); x.arc(a, cy - R + b - 4, 11, 0, 7); x.fill(); });
  const mx = 540 + 170, my = cy + 170; x.fillStyle = '#D2FB17'; x.strokeStyle = '#fff'; x.lineWidth = 8; x.beginPath(); x.arc(mx, my, 78, 0, 7); x.fill(); x.stroke(); estrela(x, mx, my, 46, 19, '#653DDB');
  x.fillStyle = '#D2FB17'; x.font = `700 38px ${F}`; x.fillText(CATS[o.k][0].toUpperCase(), 540, 930);
  let fs = 104; const nome = o.r.p.nome; do { x.font = `800 ${fs}px ${F}`; fs -= 4; } while (x.measureText(nome).width > 960 && fs > 36); x.fillStyle = '#fff'; x.fillText(nome, 540, 1030);
  x.font = `500 42px ${F}`; if (o.r.p.setor) x.fillText(o.r.p.setor, 540, 1100);
  x.fillStyle = '#D2FB17'; rr(310, 1135, 460, 84, 42); x.fill(); x.fillStyle = '#2a1a63'; x.font = `800 44px ${F}`; x.fillText('Parabéns!', 540, 1193);
  x.fillStyle = '#fff'; x.font = `400 30px ${F}`; x.fillText('Parabéns! Viva a educação do jeito Vita', 540, 1296);
}
let imgK = '';
const desenha = cv => imgK ? desenhaPessoa(cv, vencedores(mesSel()).find(o => o.k === imgK) || vencedores(mesSel())[0]) : desenhaCard(cv);
const nomeImg = () => `destaque-do-mes-${mesSel()}${imgK ? '-' + imgK : ''}.png`;
async function desenhaCartaz(cv) {
  const x = cv.getContext('2d'), c = D.cfg, F = 'system-ui, "Segoe UI", Roboto, sans-serif', mes = c.mes || mesHoje(), H = 1528;
  const rr = (a, b, ww, hh, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + ww, b, a + ww, b + hh, r); x.arcTo(a + ww, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + ww, b, r); x.closePath(); };
  arteFundo(x, 700, H); x.textAlign = 'center';
  [[120, 180, 40], [960, 150, 34], [90, 640, 26], [985, 600, 30]].forEach(([a, b, r], i) => estrela(x, a, b, r, r * .42, i % 2 ? '#ffffff' : '#D2FB17'));
  x.fillStyle = '#D2FB17'; rr(220, 64, 640, 70, 35); x.fill(); x.fillStyle = '#2a1a63'; x.font = `700 32px ${F}`; x.fillText('★  DESTAQUE DO MÊS  ★', 540, 110);
  x.fillStyle = '#fff'; x.font = `800 112px ${F}`; x.fillText('VOTE NA', 540, 270); x.fillText('NOSSA EQUIPE!', 540, 385);
  x.fillStyle = '#D2FB17'; x.font = `700 46px ${F}`; x.fillText('Sua nota de 5 a 10 faz a diferença', 540, 458);
  x.fillStyle = '#fff'; x.font = `400 34px ${F}`; x.fillText(`Votação de ${nomeMes(mes)} · quem se destaca é reconhecido!`, 540, 512);
  x.fillStyle = '#fff'; x.font = `500 36px ${F}`; x.fillText('Escolha quem faz a diferença no seu dia a dia', 540, 590);
  const svg = await qrSvg(linkVoto()), im = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg width="600" height="600" ')); });
  x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 40; x.shadowOffsetY = 14; x.fillStyle = '#D2FB17'; rr(262, 650, 556, 556, 44); x.fill(); x.restore();
  x.fillStyle = '#fff'; rr(280, 668, 520, 520, 32); x.fill(); if (im) x.drawImage(im, 300, 688, 480, 480);
  x.fillStyle = '#fff'; x.font = `700 44px ${F}`; x.fillText('Aponte a câmera do celular', 540, 1264);
  [['1', 'Leia o', 'QR Code'], ['2', 'Entre com sua', 'conta Google'], ['3', 'Dê nota de', '5 a 10']].forEach(([n, a, b], i) => {
    const cx = 200 + i * 340; x.fillStyle = '#D2FB17'; x.beginPath(); x.arc(cx, 1332, 30, 0, 7); x.fill(); x.fillStyle = '#2a1a63'; x.font = `800 36px ${F}`; x.fillText(n, cx, 1345);
    x.fillStyle = '#fff'; x.font = `500 28px ${F}`; x.fillText(a, cx, 1396); x.fillText(b, cx, 1430);
  });
  x.fillStyle = '#D2FB17'; x.font = `700 32px ${F}`; x.fillText('Leva menos de 1 minuto  ·  Colégio Vita', 540, 1494);
}
const blobCard = cv => new Promise(ok => cv.toBlob(ok, 'image/png'));
function tv() {
  const m = mesSel(), w = vencedores(m), c = D.cfg; if (!w.length) return h.toast('Ainda não há notas para apresentar.');
  const slides = [{ t: 'intro' }, ...w.map(o => ({ t: 'win', ...o })), { t: 'fim' }]; let i = 0, raf = 0, timer = 0, parts = [];
  const box = document.createElement('div'); box.className = 'ds-tv'; box.innerHTML = '<canvas class="ds-conf"></canvas><div class="ds-tv-in"></div><button class="ds-tv-x" aria-label="Fechar">✕</button><div class="ds-tv-dots"></div>'; document.body.appendChild(box);
  const cv = box.querySelector('canvas'), cx = cv.getContext('2d'), mov = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tam = () => { cv.width = innerWidth; cv.height = innerHeight; }; tam(); addEventListener('resize', tam);
  const confete = () => { if (!mov) return; parts = Array.from({ length: 170 }, () => ({ x: Math.random() * cv.width, y: -20 - Math.random() * cv.height * .5, vx: (Math.random() - .5) * 3, vy: 2 + Math.random() * 4, r: 5 + Math.random() * 7, a: Math.random() * 6, va: (Math.random() - .5) * .3, c: ['#D2FB17', '#ffffff', '#b79bff', '#ffd54a'][Math.floor(Math.random() * 4)] })); if (!raf) loop(); };
  const loop = () => { cx.clearRect(0, 0, cv.width, cv.height); parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.a += p.va; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); cx.restore(); }); parts = parts.filter(p => p.y < cv.height + 30); raf = parts.length ? requestAnimationFrame(loop) : 0; };
  const mostra = () => {
    const s = slides[i], el = box.querySelector('.ds-tv-in'); el.classList.remove('in'); void el.offsetWidth;
    el.innerHTML = s.t === 'intro' ? `<small>Colégio Vita</small><h1>Destaque do Mês</h1><p>${nomeMes(m)}</p>`
      : s.t === 'win' ? `<small>${CATS[s.k][0]}</small><div class="ds-tv-av">${avatar(s.r.p)}</div><h1>${h.esc(s.r.p.nome)}</h1>${s.r.p.setor ? `<p>${h.esc(s.r.p.setor)}</p>` : ''}<span class="ds-selo">Parabéns!</span>`
      : `<small>Parabéns a todos</small><h1>Obrigado por vestir a camisa</h1><p>${w.map(o => h.esc(o.r.p.nome.split(' ')[0])).join(' · ')}</p>`;
    el.classList.add('in'); box.querySelector('.ds-tv-dots').innerHTML = slides.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join(''); if (s.t !== 'intro') confete();
  };
  const prox = d => { i = (i + d + slides.length) % slides.length; mostra(); clearInterval(timer); timer = setInterval(() => prox(1), 7000); };
  const fecha = () => { clearInterval(timer); cancelAnimationFrame(raf); removeEventListener('resize', tam); removeEventListener('keydown', tecla); box.remove(); };
  const tecla = e => { if (e.key === 'Escape') fecha(); else if (e.key === 'ArrowRight' || e.key === ' ') prox(1); else if (e.key === 'ArrowLeft') prox(-1); };
  addEventListener('keydown', tecla); box.querySelector('.ds-tv-x').onclick = fecha; box.onclick = e => { if (e.target === box || e.target.classList.contains('ds-tv-in')) prox(1); };
  mostra(); timer = setInterval(() => prox(1), 7000);
  if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
}

function vRanking() {
  const m = mesSel(), u = U(), c = D.cfg; carregarPonto(m); const rs0 = ranking(m, u.cat), areas = [...new Set(rs0.map(r => areaDe(r.p)))].sort((a, z) => a.localeCompare(z));
  if (u.area && !areas.includes(u.area)) u.area = '';
  const rs = u.area ? rs0.filter(r => areaDe(r.p) === u.area) : rs0, topArea = new Set(areas.map(a => rs0.find(r => areaDe(r.p) === a && r.nf > 0)?.p.id).filter(Boolean));
  const pillsArea = areas.length > 1 ? `<div class="tools"><div class="pills ds-areas"><button class="pill ${!u.area ? 'on' : ''}" data-act="dsArea" data-a="">Todas as áreas</button>${areas.map(a => `<button class="pill ${u.area === a ? 'on' : ''}" data-act="dsArea" data-a="${h.esc(a)}">${h.esc(a)}</button>`).join('')}</div></div>` : '';
  const pills = Object.entries(CATS).map(([k, [t]]) => `<button class="pill ${u.cat === k ? 'on' : ''}" data-act="dsCat" data-c="${k}">${t}</button>`).join('');
  const lin = (r, i) => { const ab = u.aberto === r.p.id, top = !u.area && i === 0 && r.nf > 0;
    return `<button type="button" class="ds-it ${ab ? 'open' : ''}" data-act="dsLinha" data-p="${h.esc(r.p.id)}"><span class="ds-pos">${i + 1}º</span>${avatar(r.p)}<span class="ds-it-n"><b>${h.esc(r.p.nome)}</b><small>${h.esc(areaDe(r.p))}${areas.length > 1 && topArea.has(r.p.id) ? ' · destaque da área' : ''}</small></span><span class="ds-it-b"><i style="width:${r.nf * 10}%"></i></span><b class="ds-it-v">${f1(r.nf)}</b></button>` + (ab ? `<div class="ds-ex">${[['Pontualidade', r.np, r.doPonto ? 'do ponto' : ''], ['Colegas', r.nc, r.vt + ' voto' + (r.vt === 1 ? '' : 's')], ['Pró-atividade', r.nr, r.bonus ? '+' + f1(r.bonus) + ' horas' : ''], ['Gestor', r.ng, '']].map(([t, v, x]) => `<div>${t}<b>${f1(v)}</b>${x ? `<small>${x}</small>` : ''}</div>`).join('')}<div class="ds-ex-s">${r.nf >= c.meta ? `<span class="badge pago">Meta alcançada${c.premioMeta ? ' · ' + brl(c.premioMeta) : ''}</span>` : '<span class="badge">Abaixo da meta</span>'}${top ? ` <span class="badge hoje">Destaque do mês${c.premioDestaque ? ' · ' + brl(c.premioDestaque) : ''}</span>` : ''}<small>${r.at} atraso${r.at === 1 ? '' : 's'} · ${r.fa} falta${r.fa === 1 ? '' : 's'} · ${r.ju} justificada${r.ju === 1 ? '' : 's'}</small></div></div>` : ''); };
  const w0 = rs0[0], win = w0 && w0.nf > 0 ? `<button type="button" class="ds-b-win" data-act="dsPessoa" data-p="${h.esc(w0.p.id)}" title="Toque para ver como a nota foi formada"><span class="ds-b-foto">${avatar(w0.p)}<i class="ds-b-coroa">${h.ic('destaque')}</i></span><span class="ds-b-wn"><small>Destaque de ${CATS[u.cat][0].toLowerCase()}</small><b>${h.esc(w0.p.nome)}</b><span>${h.esc(areaDe(w0.p))}${c.premioDestaque ? ' · prêmio ' + brl(c.premioDestaque) : ''}</span></span><span class="ds-b-wv"><b>${f1(w0.nf)}</b><small>nota final</small></span><em class="ds-b-dica">Toque para ver detalhes</em></button>` : '';
  return `${hero(m)}<div class="tools"><div class="pills">${pills}</div><span class="grow muted">Meta: nota ${f1(c.meta)}${D.cfg.aberta && D.cfg.mes === m ? ' · votação aberta' : ''}</span>
      <button class="btn sm" data-act="dsCopiar">${h.ic('copiar')}Copiar resultado</button><button class="btn sm" data-act="dsZapResultado">${h.ic('zap')}WhatsApp</button></div>${win}${pillsArea}
    ${rs.length ? `<div class="ds-lista2">${rs.map(lin).join('')}</div>` : vFalta(['Ninguém nesta categoria', 'Cadastre as pessoas na aba Pessoas.'])}
    <p class="muted ds-nota-rodape">Nota final = média ponderada (pontualidade ${c.pesos.pont}, colaboradores ${c.pesos.col}, pró-atividade ${c.pesos.pro}, gestor ${c.pesos.ges}). Notas ainda não lançadas valem ${f1(c.base)}. A pontualidade vem do ponto virtual de quem tem jornada cadastrada; atrasos e faltas lançados à mão somam ao ponto.</p>`;
}
function vPessoas() {
  const q = U().busca.trim().toLowerCase(), l = D.pessoas.filter(p => !q || [p.nome, p.setor, p.email].join(' ').toLowerCase().includes(q));
  return `<div class="tools"><input class="search" type="search" placeholder="Buscar pessoa..." value="${h.esc(U().busca)}" data-input="dsBusca">
      <button class="btn" data-act="dsImportarApoio" title="Traz quem está no Time Jandson">${h.ic('baixar')}Importar da equipe de apoio</button><button class="btn primary" data-act="dsNova">${h.ic('mais')}Nova pessoa</button></div>
    ${Object.entries(CATS).map(([k, [t]]) => { const g = l.filter(p => p.cat === k); return g.length ? `<h4 class="eq-setor">${t}</h4><div class="people">${g.map(p => `<div class="person" data-act="dsEditar" data-id="${h.esc(p.id)}" role="button" tabindex="0">${avatar(p)}<div class="info"><strong>${h.esc(p.nome)}</strong><span>${h.esc(p.setor || '')}</span><span class="muted">${p.email ? h.esc(p.email) : 'Sem e-mail: não vota nem pede horas'}</span></div>${p.ativo === false ? '<span class="badge">Inativo</span>' : ''}</div>`).join('')}</div>` : ''; }).join('') || vFalta(['Nenhuma pessoa cadastrada', 'Importe a equipe de apoio ou cadastre porteiros, inspetores e apoio com foto e e-mail.'])}`;
}
const TIPOS = { atraso: 'Atraso', falta: 'Falta sem justificativa', justif: 'Falta justificada (sem desconto)', pro: 'Nota de pró-atividade', ges: 'Nota do gestor' };
function vLanc() {
  const m = mesSel(), L = D.lanc.filter(x => x.mes === m).sort((a, z) => String(z.dia).localeCompare(String(a.dia)));
  const linha = x => { const p = pessoa(x.pid); return `<div class="person doc"><div class="info"><strong>${h.esc(p?.nome || '—')}</strong><span>${TIPOS[x.tipo] || x.tipo}${x.nota != null && x.nota !== '' ? ' · nota ' + f1(+x.nota) : ''} · ${dia(x.dia)}${x.obs ? ' · ' + h.esc(x.obs) : ''}</span></div><button class="xbtn sm" data-act="dsLancApagar" data-id="${h.esc(x.id)}" aria-label="Apagar lançamento">${h.ic('x')}</button></div>`; };
  return `<div class="tools"><span class="grow muted">Atraso tira ${f1(D.cfg.penAtraso)} ponto e falta sem justificativa tira ${f1(D.cfg.penFalta)} da nota de pontualidade (de 10).</span><button class="btn primary" data-act="dsLancNovo">${h.ic('mais')}Lançar</button></div>
    ${L.length ? `<div class="people">${L.map(linha).join('')}</div>` : vFalta(['Nada lançado neste mês', 'Lance atrasos, faltas e as notas de pró-atividade e do gestor.'])}`;
}
function vHoras() {
  const m = mesSel(), H = D.horas.filter(x => x.mes === m).sort((a, z) => String(z.ts?.seconds || z.dia).localeCompare(String(a.ts?.seconds || a.dia)));
  const pend = H.filter(x => x.status === 'pendente');
  const linha = x => { const p = pessoa(x.pid); return `<div class="person doc"><div class="info"><strong>${h.esc(p?.nome || x.email)} · ${fmtMin(x.min)}</strong><span>${dia(x.dia)}${x.ini ? ` · ${h.esc(x.ini)}–${h.esc(x.fim)}` : ''} · ${h.esc(x.motivo)}</span></div>
    ${x.status === 'pendente' ? `<button class="btn sm primary" data-act="dsHora" data-id="${h.esc(x.id)}" data-s="aprovada">Aprovar</button><button class="btn sm" data-act="dsHora" data-id="${h.esc(x.id)}" data-s="recusada">Recusar</button>` : `<span class="badge ${x.status === 'aprovada' ? 'pago' : ''}">${x.status === 'aprovada' ? 'Aprovada' : 'Recusada'}</span><button class="xbtn sm" data-act="dsHoraApagar" data-id="${h.esc(x.id)}" aria-label="Apagar">${h.ic('x')}</button>`}</div>`; };
  const banco = calcular(m).filter(r => r.min || r.pend);
  return `<div class="tools"><span class="grow muted">Horas aprovadas viram bônus na pró-atividade (${f1(D.cfg.bonusHora)} por hora, até ${f1(D.cfg.bonusMax)}).</span>
      <button class="btn" data-act="dsZapHoras">${h.ic('zap')}Enviar link no WhatsApp</button><button class="btn" data-act="dsHoraNova">${h.ic('mais')}Lançar horas</button><button class="btn" data-act="dsCopiarHoras">${h.ic('copiar')}Copiar banco de horas</button></div>
    ${pend.length ? `<h4 class="eq-setor">Para aprovar (${pend.length})</h4><div class="people">${pend.map(linha).join('')}</div>` : ''}
    <h4 class="eq-setor">Banco de horas de ${nomeMes(m)}</h4>
    ${banco.length ? `<div class="card flush"><table class="pat-tab"><thead><tr><th>Pessoa</th><th>Aprovadas</th><th>Pendentes</th><th>Bônus</th><th>Motivos</th></tr></thead><tbody>${banco.map(r => `<tr><td>${h.esc(r.p.nome)}</td><td>${fmtMin(r.min)}</td><td>${r.pend ? fmtMin(r.pend) : '—'}</td><td>+${f1(r.bonus)}</td><td>${h.esc([...new Set(H.filter(x => x.pid === r.p.id && x.status === 'aprovada').map(x => x.motivo))].join('; '))}</td></tr>`).join('')}</tbody></table></div>` : vFalta(['Sem horas extras neste mês', 'O colaborador pede pelo link e você aprova aqui.'])}
    ${H.filter(x => x.status !== 'pendente').length ? `<h4 class="eq-setor">Histórico</h4><div class="people">${H.filter(x => x.status !== 'pendente').map(linha).join('')}</div>` : ''}`;
}
function vVotacao() {
  const c = D.cfg, m = mesSel(), V = D.votos.filter(v => v.mes === m), com = D.pessoas.filter(p => p.email), votaram = new Set(V.map(v => String(v.email).toLowerCase()));
  const faltam = com.filter(p => !votaram.has(p.email.toLowerCase()) && p.ativo !== false);
  return `<div class="card"><h3>Votação de ${nomeMes(c.mes || mesHoje())} ${c.aberta ? '<em>aberta</em>' : '<em class="warn">encerrada</em>'}</h3>
    <p>${V.length} voto${V.length === 1 ? '' : 's'} em ${nomeMes(m)}${com.length ? ` de ${com.length} pessoas com e-mail` : ''}. Qualquer pessoa da escola, funcionário ou aluno, entra com uma conta Google e dá nota de 5 a 10 aos colegas, uma vez por mês. Nota em si mesmo não conta, e a pontualidade vem sozinha do ponto.</p>
    <div class="tools"><button class="btn primary" data-act="dsQr" data-t="v">${h.ic('check')}QR Code da votação</button><button class="btn" data-act="dsCartaz">${h.ic('documentos')}Card para a escola</button><button class="btn" data-act="dsZapVoto">${h.ic('zap')}Enviar link no WhatsApp</button><button class="btn" data-act="dsCopiarLink" data-t="v">${h.ic('copiar')}Copiar link</button>
      <button class="btn" data-act="dsAbrirVotacao">${c.aberta && c.mes === mesSel() ? 'Encerrar votação' : 'Abrir votação deste mês'}</button></div>
    ${faltam.length ? `<p class="muted">Ainda não votaram: ${h.esc(faltam.map(p => p.nome.split(' ')[0]).join(', '))}.</p>` : com.length ? '<p class="muted">Todos com e-mail já votaram.</p>' : ''}</div>
    <div class="card"><h3>Horas extras por link</h3><p>O colaborador abre o link no WhatsApp, entra com o e-mail e informa data, horário e motivo. Você aprova na aba Horas extras.</p>
    <div class="tools"><button class="btn" data-act="dsQr" data-t="h">${h.ic('check')}QR Code das horas</button><button class="btn" data-act="dsCopiarLink" data-t="h">${h.ic('copiar')}Copiar link</button></div></div>`;
}
function quandoVoto(ts) {
  try { const d = ts && ts.toDate ? ts.toDate() : ts && ts.seconds ? new Date(ts.seconds * 1000) : null; return d ? d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'; } catch { return '—'; }
}
function vQuemVotou() {
  const m = mesSel(), V = D.votos.filter(v => v.mes === m), porEmail = {};
  D.pessoas.forEach(p => { if (p.email) porEmail[p.email.toLowerCase()] = p; });
  const rec = {};   // votos recebidos por pessoa (nota em si mesmo não conta)
  V.forEach(v => { const eu = porEmail[String(v.email).toLowerCase()]?.id; Object.entries(v.n || {}).forEach(([pid, x]) => { const q = Number(x); if (pid !== eu && Number.isFinite(q)) (rec[pid] = rec[pid] || []).push(Math.max(5, limita(q))); }); });
  const linhas = D.pessoas.filter(p => p.ativo !== false).map(p => ({ p, n: (rec[p.id] || []).length, md: media(rec[p.id] || []) })).sort((a, z) => z.n - a.n || (z.md || 0) - (a.md || 0) || a.p.nome.localeCompare(z.p.nome));
  const lv = [...V].sort((a, z) => String(a.email).localeCompare(String(z.email)));
  return `<div class="card"><h3>Quem votou em ${nomeMes(m)} <em>${V.length}</em></h3><p class="muted">Só você vê esta lista. As notas de cada votante não aparecem, para manter o voto reservado.</p></div>
    <div class="card flush"><table class="pat-tab"><thead><tr><th>Votante</th><th>Pessoas avaliadas</th><th>Quando</th></tr></thead><tbody>${lv.length ? lv.map(v => { const pe = porEmail[String(v.email).toLowerCase()]; return `<tr><td>${h.esc(pe ? pe.nome : v.email)}${pe ? `<br><small class="muted">${h.esc(v.email)}</small>` : ''}</td><td>${Object.keys(v.n || {}).length || Object.keys(v.v || {}).length}</td><td>${quandoVoto(v.ts)}</td></tr>`; }).join('') : '<tr><td colspan="3" class="muted">Ninguém votou neste mês ainda.</td></tr>'}</tbody></table></div>
    <div class="card flush"><table class="pat-tab"><thead><tr><th>Pessoa</th><th>Área</th><th>Votos recebidos</th><th>Nota média</th></tr></thead><tbody>${linhas.map(r => `<tr><td>${h.esc(r.p.nome)}<br><small class="muted">${h.esc((CATS[r.p.cat] || [''])[0])}</small></td><td>${h.esc(areaDe(r.p))}</td><td><b>${r.n}</b></td><td>${r.md == null ? '—' : r.md.toFixed(1).replace('.', ',')}</td></tr>`).join('')}</tbody></table></div>`;
}
function vAjustes() {
  const c = D.cfg, n = (k, v, passo = 1, max = 100) => `<input name="${k}" type="number" step="${passo}" min="0" max="${max}" value="${v}" required>`;
  return `<form data-form="dsAjustes" class="card"><h3>Regras do mês</h3><div class="g2">
    ${h.campo('Peso: pontualidade', n('pont', c.pesos.pont))}${h.campo('Peso: voto dos colaboradores', n('col', c.pesos.col))}${h.campo('Peso: pró-atividade', n('pro', c.pesos.pro))}${h.campo('Peso: voto do gestor', n('ges', c.pesos.ges))}
    ${h.campo('Pontos por atraso', n('penAtraso', c.penAtraso, 0.1, 10))}${h.campo('Pontos por falta sem justificativa', n('penFalta', c.penFalta, 0.1, 10))}
    ${h.campo('Bônus por hora extra aprovada', n('bonusHora', c.bonusHora, 0.05, 10))}${h.campo('Bônus máximo de horas', n('bonusMax', c.bonusMax, 0.1, 10))}
    ${h.campo('Nota enquanto não lançada', n('base', c.base, 0.5, 10))}${h.campo('Nota de meta (0 a 10)', n('meta', c.meta, 0.1, 10))}
    ${h.campo('Prêmio de quem bate a meta (R$)', n('premioMeta', c.premioMeta, 1, 100000))}${h.campo('Prêmio do destaque, por categoria (R$)', n('premioDestaque', c.premioDestaque, 1, 100000))}</div>
    <p class="muted">Pontualidade começa em 10 e perde pontos por atraso e falta. Colaboradores: o mais votado da categoria fica com 10 e os demais em proporção. Pró-atividade e gestor usam a média das notas lançadas.</p>
    <div class="tools"><span class="grow"></span><button class="btn primary" type="submit">Salvar regras</button></div></form>`;
}
export function vDestaque() {
  if (!nuvem() || !cloud.user) return `<div class="card">${h.vazio('Entre com sua conta', 'O Destaque do Mês guarda votos e horas na nuvem. Entre com o Google para usar.')}</div>`;
  if (souFunc()) return `<div class="card">${h.vazio('Sem acesso', 'Esta aba é só para o gestor.')}</div>`;
  carregar(false);
  if (D.erro) return `<div class="card">${h.vazio('Não foi possível abrir', h.esc(D.erro))}<div class="tools"><button class="btn" data-act="dsAtualizar">Tentar de novo</button></div></div>`;
  if (!D.pronto) return `<div class="card">${h.vazio('Carregando…', 'Buscando pessoas, votos e horas.')}</div>`;
  const s = U().sub;
  return topo() + (s === 'pessoas' ? vPessoas() : s === 'lanc' ? vLanc() : s === 'horas' ? vHoras() : s === 'votacao' ? vVotacao() : s === 'quem' ? vQuemVotou() : s === 'ajustes' ? vAjustes() : vRanking());
}
const souFunc = () => cloud.papel === 'funcionario';

// ---------- diálogos ----------
function dPessoa(p) {
  const v = p || { nome: '', cat: U().cat, setor: '', email: '', ativo: true, foto: '' }; fotoTmp = null;
  h.abrir(`${h.cab(p ? 'Editar pessoa' : 'Nova pessoa', 'Foto, categoria e o e-mail Google que ela usa para votar.')}
    <form data-form="dsPessoa" data-id="${p ? h.esc(p.id) : ''}"><div class="body">
      <div class="ds-fotorow"><span id="dsPrev">${avatar(v)}</span><label class="btn sm">${h.ic('mais')}Foto<input type="file" accept="image/*" hidden data-change="dsFoto"></label></div>
      <div class="g2">${h.campo('Nome', `<input name="nome" required maxlength="60" value="${h.esc(v.nome)}" autocomplete="off">`, 'full')}
        ${h.campo('Categoria', `<select name="cat">${Object.entries(CATS).map(([k, [t]]) => `<option value="${k}" ${k === v.cat ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
        ${h.campo('Setor ou posto', `<input name="setor" maxlength="60" value="${h.esc(v.setor)}" autocomplete="off">`)}
        ${h.campo('E-mail (Google)', `<input name="email" type="email" maxlength="120" value="${h.esc(v.email)}" autocomplete="off" placeholder="nome@gmail.com">`, 'full')}</div>
      <label class="f"><span><input type="checkbox" name="ativo" ${v.ativo !== false ? 'checked' : ''}> Participa do Destaque do Mês</span></label>
    </div><footer>${p ? `<button type="button" class="btn danger" data-act="dsExcluir" data-id="${h.esc(p.id)}">Excluir</button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Salvar</button></footer></form>`);
}
function dLanc(pid) {
  const op = D.pessoas.filter(p => p.ativo !== false).map(p => `<option value="${h.esc(p.id)}" ${p.id === pid ? 'selected' : ''}>${h.esc(p.nome)}</option>`).join('');
  h.abrir(`${h.cab('Lançar ocorrência ou nota', nomeMes(mesSel()))}<form data-form="dsLanc"><div class="body"><div class="g2">
    ${h.campo('Pessoa', `<select name="pid" required>${op}</select>`, 'full')}
    ${h.campo('Tipo', `<select name="tipo">${Object.entries(TIPOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>`)}
    ${h.campo('Data', `<input name="dia" type="date" required value="${(mesSel() === mesHoje() ? h.hoje() : mesSel() + '-01')}">`)}
    ${h.campo('Nota (0 a 10, só para notas)', `<input name="nota" type="number" min="0" max="10" step="0.5" placeholder="8,5">`)}
    ${h.campo('Observação', `<input name="obs" maxlength="120" autocomplete="off">`)}</div></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Lançar</button></footer></form>`);
}
function dHora() {
  const op = D.pessoas.filter(p => p.ativo !== false).map(p => `<option value="${h.esc(p.id)}">${h.esc(p.nome)}</option>`).join('');
  h.abrir(`${h.cab('Lançar horas extras', 'Para quem não pediu pelo link. Já entra aprovada.')}<form data-form="dsHora"><div class="body"><div class="g2">
    ${h.campo('Pessoa', `<select name="pid" required>${op}</select>`, 'full')}${h.campo('Data', `<input name="dia" type="date" required value="${h.hoje()}">`)}
    ${h.campo('Entrada extra', `<input name="ini" type="time" required>`)}${h.campo('Saída', `<input name="fim" type="time" required>`)}
    ${h.campo('Motivo', `<input name="motivo" required maxlength="200" placeholder="Evento de carnaval" autocomplete="off">`, 'full')}</div></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Lançar</button></footer></form>`);
}
async function qrSvg(texto) {
  if (!window.qrcode) await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'vqr.js'; s.onload = ok; s.onerror = () => err(new Error('QR não carregou')); document.head.appendChild(s); });
  const q = window.qrcode(0, 'M'); q.addData(texto); q.make(); const n = q.getModuleCount(); let p = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c + 4},${r + 4}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n + 8} ${n + 8}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#000"/></svg>`;
}
const reduzFoto = file => new Promise((ok, err) => {
  const img = new Image(), u = URL.createObjectURL(file);
  img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 200; const m = Math.min(img.width, img.height); c.getContext('2d').drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, 200, 200); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', 0.7)); };
  img.onerror = () => { URL.revokeObjectURL(u); err(new Error('Foto inválida')); }; img.src = u;
});

// ---------- textos ----------
function textoResultado() {
  const m = mesSel(), l = [`*DESTAQUE DO MÊS — ${nomeMes(m).toUpperCase()}*`, 'Colégio Vita', ''];
  const w = vencedores(m); if (!w.length) return l.concat('Ainda não há destaques neste mês.').join('\n');
  w.forEach(({ k, r }) => l.push(`🏆 ${CATS[k][0]}: ${r.p.nome}${r.p.setor ? ' (' + r.p.setor + ')' : ''}`));
  l.push('', 'Parabéns a todos! Viva a educação do jeito Vita.');
  return l.join('\n');
}
function textoHoras() {
  const m = mesSel(), l = [`*BANCO DE HORAS — ${nomeMes(m).toUpperCase()}*`, 'Colégio Vita'];
  calcular(m).filter(r => r.min).forEach(r => { l.push('', `${r.p.nome}: ${fmtMin(r.min)}`); D.horas.filter(x => x.pid === r.p.id && x.mes === m && x.status === 'aprovada').forEach(x => l.push(`  • ${dia(x.dia)} ${fmtMin(x.min)} — ${x.motivo}`)); });
  return l.length > 2 ? l.join('\n') : 'Nenhuma hora extra aprovada neste mês.';
}
const fechadaAviso = () => { if (!(D.cfg.aberta && D.cfg.mes)) h.toast('A votação está fechada. Toque em Abrir votação para o QR Code aceitar notas.'); };
const zap = t => window.open('https://wa.me/?text=' + encodeURIComponent(t), '_blank');
const copiar = (t, ok) => navigator.clipboard?.writeText(t).then(() => h.toast(ok), () => h.toast('Não foi possível copiar'));

// ---------- ações ----------
export const dsActs = {
  dsCartaz: async () => {
    try { await sincPublico(); fechadaAviso(); } catch (e) { h.toast('Não foi possível preparar a votação: ' + e.message); }
    h.abrir(`${h.cab('Card para colar na escola', 'Tamanho A4 · com QR Code para os colaboradores votarem')}<div class="body ds-cvbox"><canvas id="dsCz" width="1080" height="1528"></canvas></div>
      <footer><button type="button" class="btn ghost" data-act="fechar">Fechar</button><span class="grow"></span><button type="button" class="btn" data-act="dsCartazImprimir">${h.ic('baixar')}Imprimir</button><button type="button" class="btn primary" data-act="dsCartazBaixar">${h.ic('baixar')}Baixar imagem</button></footer>`);
    setTimeout(() => { const cv = document.getElementById('dsCz'); if (cv) desenhaCartaz(cv).catch(e => h.toast('Não foi possível desenhar: ' + e.message)); }, 30);
  },
  dsCartazBaixar: async () => { const cv = document.getElementById('dsCz'); if (!cv) return; const b = await blobCard(cv), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `cartaz-votacao-destaque-${mesSel()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); h.toast('Card baixado'); },
  dsCartazImprimir: () => {
    const cv = document.getElementById('dsCz'); if (!cv) return; const w = window.open('', '_blank'); if (!w) return h.toast('Libere os pop-ups para imprimir, ou baixe a imagem.');
    w.document.write(`<!doctype html><title>Card da votação</title><style>@page{size:A4;margin:0}html,body{margin:0}img{width:100%;display:block}</style><img src="${cv.toDataURL('image/png')}" onload="setTimeout(()=>print(),300)">`); w.document.close();
  },
  dsMeuVoto: () => dMeuVoto(),
  dsTv: () => tv(),
  dsImagem: () => {
    imgK = ''; const w = vencedores(mesSel()), pl = () => `<button type="button" class="pill ${!imgK ? 'on' : ''}" data-act="dsImgQual" data-k="">Todos juntos</button>` + w.map(o => `<button type="button" class="pill ${imgK === o.k ? 'on' : ''}" data-act="dsImgQual" data-k="${o.k}">${h.esc(o.r.p.nome.split(' ')[0])}</button>`).join('');
    h.abrir(`${h.cab('Imagem do Destaque do Mês', nomeMes(mesSel()) + ' · com a foto e a arte de destaque')}<div class="body"><div class="pills" id="dsImgSel" style="margin-bottom:10px">${pl()}</div><div class="ds-cvbox"><canvas id="dsCv" width="1080" height="1350"></canvas></div></div>
      <footer><button type="button" class="btn ghost" data-act="fechar">Fechar</button><span class="grow"></span><button type="button" class="btn" data-act="dsCompartilharImg">${h.ic('enviar')}Compartilhar</button><button type="button" class="btn primary" data-act="dsBaixarImg">${h.ic('baixar')}Baixar imagem</button></footer>`);
    setTimeout(() => { const cv = document.getElementById('dsCv'); if (cv) desenha(cv).catch(e => h.toast('Não foi possível desenhar: ' + e.message)); }, 30);
  },
  dsImgQual: el => {
    imgK = el.dataset.k || ''; document.querySelectorAll('#dsImgSel .pill').forEach(b => b.classList.toggle('on', (b.dataset.k || '') === imgK));
    const cv = document.getElementById('dsCv'); if (cv) desenha(cv).catch(e => h.toast('Não foi possível desenhar: ' + e.message));
  },
  dsBaixarImg: async () => { const cv = document.getElementById('dsCv'); if (!cv) return; const b = await blobCard(cv), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = nomeImg(); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); h.toast('Imagem baixada'); },
  dsCompartilharImg: async () => {
    const cv = document.getElementById('dsCv'); if (!cv) return; const b = await blobCard(cv), f = new File([b], nomeImg(), { type: 'image/png' });
    if (navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f], title: 'Destaque do Mês' }); } catch {} return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = f.name; a.click(); h.toast('Este aparelho não compartilha direto: a imagem foi baixada. Anexe no WhatsApp.');
  },
  dsPessoa: el => {
    if (el.classList?.contains('ds-b-win') && !matchMedia('(prefers-reduced-motion: reduce)').matches) { for (let i = 0; i < 24; i++) { const q = document.createElement('i'); q.className = 'ds-fx'; q.style.cssText = `--x:${Math.round((Math.random() - .5) * 360)}px;--y:${Math.round(-40 - Math.random() * 150)}px;--r:${Math.round(Math.random() * 540)}deg;background:${['#D2FB17', '#fff', '#B79CFF'][i % 3]};left:${15 + Math.random() * 12}%`; el.appendChild(q); setTimeout(() => q.remove(), 1100); } const d = { dataset: { p: el.dataset.p } }; setTimeout(() => dsActs.dsPessoa(d), 480); return; }
    const m = mesSel(), r = calcular(m).find(x => x.p.id === el.dataset.p); if (!r) return;
    const crit = (t, v, ex) => `<div class="ds-crit"><span>${t}${ex ? ` <small>${ex}</small>` : ''}</span><div class="ds-barra"><i style="width:${Math.round(10 * Math.max(0, Math.min(10, v)))}%"></i></div><b>${f1(v)}</b></div>`;
    h.abrir(`${h.cab(r.p.nome, CATS[r.p.cat][1] + ' · ' + areaDe(r.p) + ' · ' + nomeMes(m))}<div class="body"><div class="ds-pnota">${avatar(r.p)}<div><b>${f1(r.nf)}</b><small>nota final do mês</small></div></div>
      ${crit('Pontualidade', r.np, r.doPonto ? 'automática, do ponto' : '')}${crit('Colegas', r.nc, r.vt + ' voto' + (r.vt === 1 ? '' : 's'))}${crit('Pró-atividade', r.nr)}${crit('Gestor', r.ng)}
      <p class="muted">${r.at} atraso${r.at === 1 ? '' : 's'} · ${r.fa} falta${r.fa === 1 ? '' : 's'} · ${r.ju} justificada${r.ju === 1 ? '' : 's'}</p></div>
      <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Fechar</button><button type="button" class="btn" data-act="dsImagemDe" data-k="${h.esc(r.p.cat)}">${h.ic('baixar')}Gerar imagem</button><button type="button" class="btn primary" data-act="dsSub" data-s="ranking">Ver ranking</button></footer>`);
  },
  dsImagemDe: el => { dsActs.dsImagem(); dsActs.dsImgQual({ dataset: { k: el.dataset.k } }); },
  dsLinha: el => { U().aberto = U().aberto === el.dataset.p ? '' : el.dataset.p; h.render(); },
  dsSub: el => { U().sub = el.dataset.s; h.ui.anim = true; h.render(); window.scrollTo(0, 0); },
  dsCat: el => { U().cat = el.dataset.c; U().area = ''; h.render(); },
  dsArea: el => { U().area = el.dataset.a || ''; h.render(); },
  dsMes: el => { U().mes = somaMes(mesSel(), +el.dataset.n); h.render(); },
  dsAtualizar: () => { dsLimparPonto(); carregar(true); },
  dsNova: () => dPessoa(null),
  dsEditar: el => { const p = pessoa(el.dataset.id); if (p) dPessoa(p); },
  dsExcluir: async el => {
    const p = pessoa(el.dataset.id); if (!p || !confirm(`Excluir ${p.nome}? Os lançamentos dela continuam guardados, mas ela some do ranking. Não dá para desfazer.`)) return;
    try { const { F, db } = nuvem(); await F.deleteDoc(F.doc(db, ...base(), 'pessoas', p.id)); D.pessoas = D.pessoas.filter(x => x !== p); await salvarAcesso(); h.fechar(); h.render(); h.toast('Pessoa excluída'); } catch (e) { h.toast('Não foi possível excluir: ' + e.message); }
  },
  dsImportarApoio: async () => {
    const ap = state.apoio?.pessoas || [], ja = new Set(D.pessoas.map(p => p.nome.trim().toLowerCase())), novos = ap.filter(p => p.nome && !p.vaga && !ja.has(p.nome.trim().toLowerCase()));
    if (!novos.length) return h.toast(ap.length ? 'Todos da equipe de apoio já estão aqui.' : 'Não há ninguém no Time Jandson para importar.');
    if (!confirm(`Trazer ${novos.length} pessoa(s) da equipe de apoio? Depois é só colocar foto e e-mail de cada uma.`)) return;
    try {
      const { F, db } = nuvem();
      for (const p of novos) { const id = uid(), d = { nome: p.nome.slice(0, 60), cat: 'apoio', setor: String(p.setor || p.funcao || '').slice(0, 60), email: '', eh: '', foto: '', ativo: true }; await F.setDoc(F.doc(db, ...base(), 'pessoas', id), d); D.pessoas.push({ id, ...d }); }
      D.pessoas.sort((a, z) => a.nome.localeCompare(z.nome)); h.render(); h.toast(`${novos.length} pessoas importadas`);
    } catch (e) { h.toast('Não foi possível importar: ' + e.message); }
  },
  dsLancNovo: () => { if (!D.pessoas.length) return h.toast('Cadastre as pessoas primeiro.'); dLanc(''); },
  dsLancApagar: async el => {
    if (!confirm('Apagar este lançamento?')) return;
    try { const { F, db } = nuvem(); await F.deleteDoc(F.doc(db, ...base(), 'lanc', el.dataset.id)); D.lanc = D.lanc.filter(x => x.id !== el.dataset.id); h.render(); } catch (e) { h.toast('Não foi possível apagar: ' + e.message); }
  },
  dsHoraNova: () => { if (!D.pessoas.length) return h.toast('Cadastre as pessoas primeiro.'); dHora(); },
  dsHora: async el => {
    const x = D.horas.find(i => i.id === el.dataset.id), s = el.dataset.s; if (!x || !['aprovada', 'recusada'].includes(s)) return;
    try { const { F, db } = nuvem(); await F.updateDoc(F.doc(db, ...base(), 'horas', x.id), { status: s }); x.status = s; h.render(); h.toast(s === 'aprovada' ? 'Horas aprovadas' : 'Pedido recusado'); } catch (e) { h.toast('Não foi possível salvar: ' + e.message); }
  },
  dsHoraApagar: async el => {
    if (!confirm('Apagar este registro de horas?')) return;
    try { const { F, db } = nuvem(); await F.deleteDoc(F.doc(db, ...base(), 'horas', el.dataset.id)); D.horas = D.horas.filter(x => x.id !== el.dataset.id); h.render(); } catch (e) { h.toast('Não foi possível apagar: ' + e.message); }
  },
  dsAbrirVotacao: async () => {
    const c = D.cfg, m = mesSel(); const abrir = !(c.aberta && c.mes === m);
    c.aberta = abrir; if (abrir) c.mes = m;
    try { await salvarCfg(); await sincPublico(); h.render(); h.toast(abrir ? `Votação de ${nomeMes(m)} aberta. O QR Code já aceita notas.` : 'Votação encerrada. O QR Code não aceita mais notas.'); } catch (e) { h.toast('Não foi possível salvar: ' + e.message); }
  },
  dsQr: async el => {
    const t = el.dataset.t, url = t === 'h' ? linkHoras() : linkVoto();
    try {
      if (t !== 'h') { await sincPublico(); fechadaAviso(); }
      const svg = await qrSvg(url);
      h.abrir(`${h.cab(t === 'h' ? 'QR Code · horas extras' : 'QR Code · votação do Destaque do Mês', 'Imprima e cole no mural ou mande pelo WhatsApp.')}<div class="body ds-qr">${svg}<p class="muted">${h.esc(url)}</p></div>
        <footer><button type="button" class="btn" data-act="dsCopiarLink" data-t="${t}">${h.ic('copiar')}Copiar link</button><span class="grow"></span><button type="button" class="btn" onclick="window.print()">Imprimir</button><button type="button" class="btn primary" data-act="fechar">Fechar</button></footer>`);
    } catch (e) { h.toast(e.message); }
  },
  dsCopiarLink: el => copiar(el.dataset.t === 'h' ? linkHoras() : linkVoto(), 'Link copiado'),
  dsZapVoto: () => { sincPublico().catch(() => {}); zap(`*Destaque do Mês — Colégio Vita*\nVote nos colegas de ${nomeMes(D.cfg.mes || mesHoje())}. Entre com a sua conta Google e dê nota de 5 a 10 aos colegas (vale para funcionários e alunos):\n${linkVoto()}`); },
  dsZapHoras: () => zap(`*Horas extras — Colégio Vita*\nInforme aqui as horas extras que você fez (data, horário e motivo). Entre com o seu e-mail Google:\n${linkHoras()}`),
  dsCopiar: () => copiar(textoResultado(), 'Resultado copiado'),
  dsZapResultado: () => zap(textoResultado()),
  dsCopiarHoras: () => copiar(textoHoras(), 'Banco de horas copiado'),
};

export const dsForms = {
  async dsMeuVoto(v, f) {
    const email = String(cloud.user?.email || '').toLowerCase(); if (!email) return h.toast('Entre com o Google para votar.');
    const m = mesSel(), n = {}; f.querySelectorAll('input[type=range][data-on="1"]').forEach(i => { n[i.name.slice(2)] = Math.max(5, Math.min(10, Math.round(+i.value))); });
    if (!Object.keys(n).length) return h.toast('Dê nota a pelo menos uma pessoa.');
    const { F, db } = nuvem(), id = m + '_' + email;
    try {
      await F.setDoc(F.doc(db, ...base(), 'votos', id), { mes: m, email, v: {}, n, ts: F.serverTimestamp() });
      const doc = { id, mes: m, email, v: {}, n }, i = D.votos.findIndex(x => x.id === id); if (i >= 0) D.votos[i] = doc; else D.votos.push(doc);
      h.fechar(); h.render(); h.toast('Suas notas foram registradas');
    } catch (e) { h.toast('Não foi possível salvar: ' + e.message); }
  },
  async dsPessoa(v, f) {
    const nome = String(v.nome || '').trim().slice(0, 60); if (!nome) return h.toast('Informe o nome.');
    const email = String(v.email || '').trim().toLowerCase().slice(0, 120);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return h.toast('E-mail inválido.');
    const id = f.dataset.id || uid(), ex = pessoa(id);
    const d = { nome, cat: CATS[v.cat] ? v.cat : 'apoio', setor: String(v.setor || '').trim().slice(0, 60), email, eh: email ? await hashEmail(email) : '', foto: fotoTmp ?? ex?.foto ?? '', ativo: v.ativo === 'on' };
    try {
      const { F, db } = nuvem(); await F.setDoc(F.doc(db, ...base(), 'pessoas', id), d, { merge: true });
      if (ex) Object.assign(ex, d); else D.pessoas.push({ id, ...d });
      D.pessoas.sort((a, z) => a.nome.localeCompare(z.nome)); await salvarAcesso(); fotoTmp = null; h.fechar(); h.render(); h.toast(ex ? 'Pessoa atualizada' : 'Pessoa adicionada');
    } catch (e) { h.toast('Não foi possível salvar: ' + e.message); }
  },
  async dsLanc(v) {
    const p = pessoa(v.pid), tipo = TIPOS[v.tipo] ? v.tipo : '', diaV = /^\d{4}-\d{2}-\d{2}$/.test(v.dia) ? v.dia : ''; if (!p || !tipo || !diaV) return h.toast('Confira pessoa, tipo e data.');
    const nota = v.nota === '' || v.nota == null ? null : Math.max(0, Math.min(10, +v.nota)); if ((tipo === 'pro' || tipo === 'ges') && nota == null) return h.toast('Informe a nota de 0 a 10.');
    const d = { pid: p.id, mes: diaV.slice(0, 7), tipo, dia: diaV, nota: tipo === 'pro' || tipo === 'ges' ? nota : null, obs: String(v.obs || '').trim().slice(0, 120) };
    try { const { F, db } = nuvem(), id = uid(); await F.setDoc(F.doc(db, ...base(), 'lanc', id), d); D.lanc.push({ id, ...d }); U().mes = d.mes; h.fechar(); h.render(); h.toast('Lançado'); } catch (e) { h.toast('Não foi possível lançar: ' + e.message); }
  },
  async dsHora(v) {
    const p = pessoa(v.pid), diaV = /^\d{4}-\d{2}-\d{2}$/.test(v.dia) ? v.dia : '', [a, b] = [String(v.ini || ''), String(v.fim || '')];
    const mm = t => { const x = t.match(/^(\d\d):(\d\d)$/); return x ? +x[1] * 60 + +x[2] : NaN; };
    const min = mm(b) - mm(a); if (!p || !diaV || !(min > 0 && min <= 960)) return h.toast('Confira a data e o horário (saída depois da entrada).');
    const d = { email: (p.email || '').toLowerCase(), pid: p.id, mes: diaV.slice(0, 7), dia: diaV, ini: a, fim: b, min, motivo: String(v.motivo || '').trim().slice(0, 200), status: 'aprovada' };
    if (!d.motivo) return h.toast('Informe o motivo.');
    try { const { F, db } = nuvem(), id = uid(); await F.setDoc(F.doc(db, ...base(), 'horas', id), d); D.horas.push({ id, ...d }); U().mes = d.mes; h.fechar(); h.render(); h.toast('Horas lançadas'); } catch (e) { h.toast('Não foi possível lançar: ' + e.message); }
  },
  async dsAjustes(v) {
    const n = k => Number(String(v[k]).replace(',', '.')), c = D.cfg;
    const pesos = { pont: n('pont'), col: n('col'), pro: n('pro'), ges: n('ges') };
    if (Object.values(pesos).some(x => !(x >= 0)) || !(pesos.pont + pesos.col + pesos.pro + pesos.ges > 0)) return h.toast('Os pesos precisam somar mais que zero.');
    const nums = { penAtraso: n('penAtraso'), penFalta: n('penFalta'), bonusHora: n('bonusHora'), bonusMax: n('bonusMax'), base: n('base'), meta: n('meta'), premioMeta: n('premioMeta'), premioDestaque: n('premioDestaque') };
    if (Object.values(nums).some(x => !Number.isFinite(x) || x < 0) || nums.meta > 10 || nums.base > 10) return h.toast('Confira os números: nota vai de 0 a 10 e valores não podem ser negativos.');
    Object.assign(c, nums, { pesos });
    try { await salvarCfg(); h.render(); h.toast('Regras salvas'); } catch (e) { h.toast('Não foi possível salvar: ' + e.message); }
  },
};
export const dsInputs = { dsBusca: t => { U().busca = t.value; h.render(); } };
export const dsChanges = {
  async dsFoto(t) {
    const f = t.files?.[0]; t.value = ''; if (!f) return;
    try { fotoTmp = await reduzFoto(f); const el = document.getElementById('dsPrev'); if (el) el.innerHTML = `<img class="ds-img" src="${fotoTmp}" alt="">`; } catch (e) { h.toast(e.message); }
  },
};
