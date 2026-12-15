// Aba "Relatório de cadeiras": consulta das planilhas de cadeiras e mesas (resumo por série, por turma, Link, Flex Form etc.).
// Os dados ficam em cadeiras-dados.js (gerado das planilhas) e não dependem de login nem de internet.
import { CADEIRAS } from './cadeiras-dados.js';

let h; // utilidades do app.js
export function initCadeiras(util) { h = util; }

const U = () => (h.ui.cadeiras ??= { aba: CADEIRAS[0].id, busca: '' });
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const REAL = n => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const vazios = r => r.filter(c => c !== '').length;

function celula(v, cab) {
  if (v === '') return '';
  if (typeof v === 'number') return /valor|total|custo|pre[cç]o/i.test(cab || '') ? REAL(v) : v.toLocaleString('pt-BR');
  return h.esc(v);
}

function tabela(s, q) {
  const L = s.linhas;
  const iCab = L.findIndex(r => vazios(r) >= 3);                 // primeira linha com 3+ colunas preenchidas = cabeçalho
  const cab = iCab >= 0 ? L[iCab] : [];
  const titulos = L.slice(0, Math.max(iCab, 0)).map(r => r.filter(c => c !== '').join(' · ')).filter(Boolean);
  const corpo = L.slice(iCab + 1);
  const ok = r => !q || norm(r.join(' ')).includes(q);
  let secao = '', saida = [], n = 0;
  for (const r of corpo) {
    if (vazios(r) === 1) { secao = r.find(c => c !== ''); continue; }   // linha com 1 célula = seção (ex.: TÉRREO)
    if (!ok(r) && !(secao && norm(secao).includes(q))) continue;
    if (secao) { saida.push(`<tr class="cad-sec"><td colspan="${cab.length || r.length}">${h.esc(secao)}</td></tr>`); secao = ''; }
    saida.push(`<tr>${r.map((c, i) => `<td${typeof c === 'number' ? ' class="num"' : ''}>${celula(c, cab[i])}</td>`).join('')}</tr>`); n++;
  }
  const topo = titulos.length ? `<p class="muted cad-tit">${titulos.map(h.esc).join(' · ')}</p>` : '';
  if (!n) return `<div class="card">${h.vazio('Nada encontrado', 'Tente outra busca ou outra aba.')}</div>`;
  return `<div class="card cad-card">${topo}<div class="cad-wrap"><table class="cad">
    <thead><tr>${cab.map(c => `<th>${h.esc(c)}</th>`).join('')}</tr></thead><tbody>${saida.join('')}</tbody></table></div>
    <p class="muted cad-rod">${n.toLocaleString('pt-BR')} linha(s) · fonte: ${h.esc(s.fonte)}</p></div>`;
}

export function vCadeiras() {
  const u = U(), q = norm(u.busca.trim());
  const s = CADEIRAS.find(x => x.id === u.aba) || CADEIRAS[0];
  const pill = x => `<button class="pill ${x.id === s.id ? 'on' : ''}" data-act="cadAba" data-id="${x.id}">${h.esc(x.nome)}</button>`;
  return `<div class="tools"><input id="cadBusca" class="search" type="search" placeholder="Buscar por turma, modelo, cor ou valor nesta aba..." value="${h.esc(u.busca)}" data-input="cadBusca"></div>
    <div class="tools imp-subs"><div class="pills">${CADEIRAS.map(pill).join('')}</div></div>
    ${tabela(s, q)}`;
}

export const cadeirasActs = {
  cadAba(f) { const u = U(); u.aba = f.dataset.id; h.render(); },
};

export const cadeirasInputs = {
  cadBusca: t => { U().busca = t.value; h.render(); },
};
