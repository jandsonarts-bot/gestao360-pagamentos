// Aba "Relatório de cadeiras": consulta das planilhas de cadeiras e mesas (resumo por série, por turma, Link, Flex Form etc.).
// Os dados ficam em cadeiras-dados.js (gerado das planilhas) e não dependem de login nem de internet.
import { CADEIRAS } from './cadeiras-dados.js';
import { imprimir, baixarPdf, enviarZap } from './equipe-docs.js';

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


// ---------- imprimir, PDF e WhatsApp (mesmo gerador da aba Equipe de apoio; grátis, o PDF é montado no aparelho) ----------
const txt = (v, cab) => v === '' ? '' : typeof v === 'number' ? (/valor|total|custo|pre[cç]o/i.test(cab || '') ? REAL(v) : v.toLocaleString('pt-BR')) : String(v);

function docAba(s, q) {
  const L = s.linhas, iCab = L.findIndex(r => vazios(r) >= 3), cab = iCab >= 0 ? L[iCab] : [];
  const titulos = L.slice(0, Math.max(iCab, 0)).map(r => r.filter(c => c !== '').join(' · ')).filter(Boolean);
  const nc = cab.length || (L[0] || []).length;
  const secoes = []; let atual = null, secao = '', n = 0;
  for (const r of L.slice(iCab + 1)) {
    if (vazios(r) === 1) { secao = r.find(c => c !== ''); continue; }
    if (q && !norm(r.join(' ')).includes(q) && !(secao && norm(secao).includes(q))) continue;
    if (!atual || secao) { atual = { titulo: secao || atual?.titulo || '', cols: cab.map(String), linhas: [] }; secoes.push(atual); secao = ''; }
    atual.linhas.push(r.map((c, i) => txt(c, cab[i]))); n++;
  }
  for (const x of secoes) {   // largura de cada coluna pelo maior texto (entre 6% e 40%)
    const pesos = x.cols.map((c, i) => Math.max(9, c.length * 1.55, Math.min(34, ...[Math.max(...x.linhas.map(r => String(r[i] ?? '').length))]) * 0.9));
    x.larg = pesos;
  }
  const hoje = new Date().toLocaleDateString('pt-BR');
  const linhasZap = secoes.flatMap(x => [x.titulo ? `\n*${x.titulo}*` : '', ...x.linhas.map(r => '• ' + r.filter(Boolean).slice(0, 4).join(' · '))]).filter(Boolean);
  let corpo = '', cortou = false;
  for (const l of linhasZap) { if ((corpo + l).length > 1100) { cortou = true; break; } corpo += l + '\n'; }
  return {
    n, titulo: 'Relatório de cadeiras', nome: s.nome, sub: titulos.join(' · ') || s.fonte,
    info: [`Fonte: ${s.fonte}`, `${n.toLocaleString('pt-BR')} linha(s)${q ? ` · filtro: "${U().busca.trim()}"` : ''} · gerado em ${hoje}`],
    secoes, paisagem: nc > 5, grande: false, obs: '', ass: ['Responsável', 'Conferido por'],
    arq: `Relatorio de cadeiras - ${s.nome}`,
    texto: `*Relatório de cadeiras - ${s.nome}*\nColégio Vita · ${hoje}${q ? `\nFiltro: ${U().busca.trim()}` : ''}\n${n} linha(s)\n\n${corpo.trim()}${cortou ? '\n…\n(lista completa no PDF em anexo)' : ''}`
  };
}

function docAtual() {
  const u = U(), s = CADEIRAS.find(x => x.id === u.aba) || CADEIRAS[0];
  const d = docAba(s, norm(u.busca.trim()));
  if (!d.n) { h.toast('Não há linhas para imprimir. Mude a busca ou a aba.'); return null; }
  return d;
}

export function vCadeiras() {
  const u = U(), q = norm(u.busca.trim());
  const s = CADEIRAS.find(x => x.id === u.aba) || CADEIRAS[0];
  const pill = x => `<button class="pill ${x.id === s.id ? 'on' : ''}" data-act="cadAba" data-id="${x.id}">${h.esc(x.nome)}</button>`;
  return `<div class="tools"><input id="cadBusca" class="search" type="search" placeholder="Buscar por turma, modelo, cor ou valor nesta aba..." value="${h.esc(u.busca)}" data-input="cadBusca"></div>
    <div class="tools imp-subs"><div class="pills">${CADEIRAS.map(pill).join('')}</div>
      <span class="eq-docbtns cad-docbtns">
        <button type="button" class="btn sm" data-act="cadDoc" data-k="imprimir">${h.ic('baixar')}Imprimir</button>
        <button type="button" class="btn sm" data-act="cadDoc" data-k="pdf">${h.ic('baixar')}PDF</button>
        <button type="button" class="btn sm" data-act="cadDoc" data-k="zap">${h.ic('enviar')}WhatsApp</button></span></div>
    ${tabela(s, q)}`;
}

export const cadeirasActs = {
  cadAba(f) { const u = U(); u.aba = f.dataset.id; h.render(); },
  cadDoc(f) { const d = docAtual(); if (!d) return; const k = f.dataset.k; if (k === 'imprimir') imprimir(d); else if (k === 'pdf') baixarPdf(d); else if (k === 'zap') enviarZap(d); },
};

export const cadeirasInputs = {
  cadBusca: t => { U().busca = t.value; h.render(); },
};
