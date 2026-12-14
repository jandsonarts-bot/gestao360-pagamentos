// Aviso de chegada do Ponto virtual (Gestão360): quando alguém bate a primeira entrada do dia, aparece um aviso na tela,
// uma notificação do navegador (se estiver ativada no sino) e o nome com o horário entra na lista do sino.
// Gratuito: usa só o Firestore que o ponto já usa. Os avisos chegam com o app aberto; para receber no celular,
// instale o app e ative as notificações.
import { cloud, nuvem } from './store.js';
import { dsGet, dsBase } from './destaque.js';
import { PT0, horaDe } from './ponto-calc.js';

let h, unsub = null, chave = '', pronto = false;
let lista = [];                                   // chegadas de hoje: { pid, nome, ms }
export function initChegadas(util) { h = util; }

const cfgP = () => ({ ...PT0, ...(dsGet().cfg?.ponto || {}) });
const kVistas = dia => 'g360_cheg_vistas_' + dia;
const nomeDe = pid => { const p = (dsGet().pessoas || []).find(x => x.id === pid && x.ativo !== false); return p ? p.nome : ''; };

function avisar(x) {
  const txt = `${x.nome} chegou às ${horaDe(x.ms)}`;
  try { h.toast(txt); } catch {}
  try { if (window.Notification && Notification.permission === 'granted') new Notification('Gestão360 · Ponto', { body: txt, tag: 'g360-cheg-' + x.pid }); } catch {}
}

function processar(snap, dia) {
  const inicio = cfgP().inicio;
  const antes = lista.map(x => x.pid + ':' + x.ms).join('|');
  const ja = new Set(lista.map(x => x.pid));
  if (inicio && dia < inicio) { lista = []; pronto = true; return; }   // antes da data em que o ponto começa a valer
  const primeira = new Map();
  snap.docs.forEach(d => {
    const x = d.data(); if (x.k !== 'b' || !x.pid) return;
    const ms = x.ts?.toMillis ? x.ts.toMillis() : +x.ts; if (!ms) return;
    if (!primeira.has(x.pid) || ms < primeira.get(x.pid)) primeira.set(x.pid, ms);
  });
  const nova = [], novas = [];
  primeira.forEach((ms, pid) => { const nome = nomeDe(pid); if (!nome) return; const it = { pid, nome, ms }; nova.push(it); if (!ja.has(pid)) novas.push(it); });
  nova.sort((a, b) => a.ms - b.ms);
  lista = nova;
  if (pronto) novas.sort((a, b) => a.ms - b.ms).forEach(avisar);   // o primeiro carregamento só preenche a lista, sem avisar
  pronto = true;
  if (antes !== lista.map(x => x.pid + ':' + x.ms).join('|')) h.render();
}

// chamado a cada desenho da tela: começa a ouvir as batidas de hoje (uma vez por dia) e não faz nada se já está ouvindo
export function vigiarChegadas() {
  try {
    const D = dsGet();
    if (!cloud.user || !D.pronto || !D.dono || cloud.papel === 'funcionario') return;
    const dia = h.hoje(), k = D.dono + '|' + dia;
    if (unsub && chave === k) return;
    if (unsub) { try { unsub(); } catch {} }
    chave = k; pronto = false; lista = [];
    const { F, db } = nuvem();
    const ini = new Date(dia + 'T00:00:00');
    unsub = F.onSnapshot(F.query(F.collection(db, ...dsBase(), 'ponto'), F.where('ts', '>=', ini)), snap => processar(snap, dia), () => {});
  } catch {}
}

export const chegadasHoje = () => lista.slice();
export function chegadasNaoVistas() {
  try { const v = +(localStorage.getItem(kVistas(h.hoje())) || 0); return Math.max(0, lista.length - v); } catch { return 0; }
}
export function marcarChegadasVistas() { try { localStorage.setItem(kVistas(h.hoje()), String(lista.length)); } catch {} }
export function chegadasHtml() {
  if (!lista.length) return '';
  return `<h4 class="sec">Chegadas de hoje <em>${lista.length}</em></h4>` + lista.map(x =>
    `<div class="row"><div class="info"><strong>${h.esc(x.nome)}</strong><span>Chegou às ${horaDe(x.ms)}</span></div></div>`).join('');
}
