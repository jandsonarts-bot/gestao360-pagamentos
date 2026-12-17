// Aba "Anotações": caderno de folha pautada com tópicos (ex.: "Manutenção e solicitações de compras nas férias").
// Cada tópico é uma página de texto livre. Os dados ficam na conta do usuário (state.anotacoes) e sincronizam como o resto do app.
import { state, save, uid } from './store.js';

let h; // utilidades do app.js
let tm = null, sujo = false;
const A = () => (state.anotacoes ??= []);
const U = () => (h.ui.anot ??= { sel: '' });
const ordenadas = () => [...A()].sort((a, b) => (a.ord || 0) - (b.ord || 0));
const atual = () => ordenadas().find(x => x.id === U().sel) || ordenadas()[0] || null;
const SUG = 'Manutenção e solicitações de compras nas férias';
const fmtDT = ms => { const d = new Date(ms); return isNaN(d) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };

export function initAnotacoes(util) {
  h = util;
  const st = document.createElement('style');
  st.textContent = `
.anot-pg { padding: 0; overflow: hidden; }
.anot-bar { display: flex; align-items: center; gap: 8px; padding: 14px 16px 2px; flex-wrap: wrap; }
.anot-bar h3 { margin: 0; font-size: 17px; line-height: 1.25; }
.anot-sub { display: block; padding: 0 16px 6px; color: var(--muted); font-size: 12px; min-height: 18px; }
.anot-txt { display: block; width: 100%; min-height: 62vh; border: 0; outline: 0; resize: vertical; background-color: transparent; color: var(--text);
  font: 18px/32px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive, system-ui; padding: 6px 16px 24px 50px; border-radius: 0; box-sizing: border-box;
  background-attachment: local;
  background-image: linear-gradient(to right, transparent 38px, rgba(230, 70, 110, .5) 38px, rgba(230, 70, 110, .5) 40px, transparent 40px),
    repeating-linear-gradient(to bottom, transparent 0, transparent 31px, rgba(120, 130, 165, .3) 31px, rgba(120, 130, 165, .3) 32px); }
.anot-novo { border-style: dashed; color: var(--accent); }`;
  document.head.appendChild(st);
  document.addEventListener('focusout', ev => { if (ev.target && ev.target.id === 'anotTxt') gravar(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) gravar(); });
  window.addEventListener('pagehide', gravar);
}

function gravar() {
  clearTimeout(tm); tm = null;
  if (!sujo) return;
  sujo = false; save();
}

export function vAnotacoes() {
  const l = ordenadas(), c = atual();
  const tabs = l.map(x => `<button class="pill ${c && x.id === c.id ? 'on' : ''}" data-act="anotSel" data-id="${x.id}">${h.esc(x.nome)}</button>`).join('')
    + `<button class="pill anot-novo" data-act="anotNovo">＋ Novo tópico</button>`;
  const topo = `<div class="tools imp-subs"><div class="pills">${tabs}</div></div>`;
  if (!c) {
    return `${topo}<div class="card">${h.vazio('Nenhum tópico ainda', 'Crie um tópico e escreva nas linhas do caderno, como as solicitações de compras e a manutenção das férias.')}
      <div style="padding:0 16px 16px"><button class="btn primary" data-act="anotSug">Criar “${SUG}”</button></div></div>`;
  }
  return `${topo}<div class="card anot-pg">
    <div class="anot-bar"><h3>${h.esc(c.nome)}</h3><span class="grow"></span>
      <button class="btn" data-act="anotImprimir" data-t="um">${h.ic('baixar')}Imprimir / PDF</button>
      ${l.length > 1 ? '<button class="btn" data-act="anotImprimir" data-t="todos">Imprimir todos</button>' : ''}
      <button class="btn" data-act="anotRen">Renomear</button><button class="btn danger" data-act="anotDel">Apagar</button></div>
    <small class="anot-sub">${c.em ? 'Editado em ' + fmtDT(c.em) : ''}</small>
    <textarea id="anotTxt" class="anot-txt" data-input="anotTxt" data-id="${c.id}" spellcheck="true" placeholder="Escreva aqui, linha por linha…">${h.esc(c.texto || '')}</textarea></div>`;
}

function dNome(c) {
  h.abrir(`${h.cab(c ? 'Renomear tópico' : 'Novo tópico')}
    <form data-form="anotSalvar" data-id="${c ? c.id : ''}"><div class="body">
      ${h.campo('Nome do tópico', `<input name="nome" required maxlength="80" value="${h.esc(c ? c.nome : '')}" placeholder="Ex: Manutenção nas férias" autofocus>`)}
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span><button type="submit" class="btn primary">Salvar</button></footer></form>`);
}

// ---------- impressão (folha pautada com a logo do Gestão 360 e o nome do Colégio Vita) ----------
const CSS_IMP = `body{font:14px/1.5 system-ui,Arial,sans-serif;color:#111;margin:22px}
.top{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1e6bff;padding-bottom:8px;margin-bottom:10px}
.lg{display:flex;align-items:center;gap:8px;font-size:19px}.lg img{width:34px;height:34px;border-radius:8px}
.es{text-align:right;color:#0a2e8a;font-size:14px}.es small{display:block;color:#667085;font-size:11px;font-weight:600}
.pg{page-break-after:always}.pg:last-child{page-break-after:auto}
h2{margin:8px 0 2px;font-size:17px}.dt{color:#667085;font-size:12px;margin-bottom:8px}
.fl{white-space:pre-wrap;word-break:break-word;font:16px/32px "Segoe Print","Bradley Hand","Comic Sans MS",cursive,system-ui;min-height:640px;padding:0 6px 0 46px;
 background-image:linear-gradient(to right,transparent 36px,rgba(230,70,110,.55) 36px,rgba(230,70,110,.55) 38px,transparent 38px),repeating-linear-gradient(to bottom,transparent 0,transparent 31px,#b9c6dc 31px,#b9c6dc 32px);
 -webkit-print-color-adjust:exact;print-color-adjust:exact}
.pe{display:flex;justify-content:space-between;color:#667085;font-size:11px;margin-top:8px}
@page{margin:12mm}`;
function folha(c) {
  const logo = new URL('logo.png', location.href).href;
  return `<div class="pg"><div class="top"><div class="lg"><img src="${logo}" alt="Gestão 360"><b>Gestão 360</b></div><div class="es"><b>Colégio Vita</b><small>Anotações</small></div></div>
    <h2>${h.esc(c.nome)}</h2><div class="dt">Atualizado em ${fmtDT(c.em)}</div>
    <div class="fl">${h.esc(c.texto || '')}</div>
    <div class="pe"><span>Gestão 360 · Colégio Vita</span><span>${h.esc(c.nome)}</span></div></div>`;
}

function criar(nome) {
  gravar();
  const o = { id: uid(), nome, texto: '', ord: Date.now(), em: Date.now() };
  A().push(o); U().sel = o.id; save(); h.toast('Tópico criado');
}

export const anotActs = {
  anotSel: el => { gravar(); U().sel = el.dataset.id; h.ui.anim = false; h.render(); },
  anotImprimir: el => {
    gravar();
    const lista = el.dataset.t === 'todos' ? ordenadas() : [atual()].filter(Boolean);
    if (!lista.length) return h.toast('Não há anotação para imprimir.');
    const w = window.open('', '_blank');
    if (!w) return h.toast('Permita pop-ups para imprimir ou salvar em PDF.');
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Anotações · Colégio Vita</title><style>${CSS_IMP}</style></head><body>${lista.map(folha).join('')}</body></html>`);
    w.document.close(); w.focus(); setTimeout(() => w.print(), 400);
  },
  anotNovo: () => dNome(null),
  anotSug: () => criar(SUG),
  anotRen: () => { const c = atual(); if (c) dNome(c); },
  anotDel: () => {
    const c = atual();
    if (!c || !confirm(`Apagar o tópico "${c.nome}"? O texto será perdido e não dá para desfazer.`)) return;
    sujo = false; clearTimeout(tm);
    state.anotacoes = A().filter(x => x !== c); U().sel = ''; save(); h.toast('Tópico apagado');
  },
};

export const anotForms = {
  anotSalvar(v, f) {
    const nome = String(v.nome || '').trim(); if (!nome) return;
    const id = f.dataset.id, c = id ? A().find(x => x.id === id) : null;
    if (c) { c.nome = nome; c.em = Date.now(); h.fechar(); save(); h.toast('Tópico renomeado'); }
    else { h.fechar(); criar(nome); }
  },
};

export const anotInputs = {
  anotTxt: t => {
    const c = A().find(x => x.id === t.dataset.id); if (!c) return;
    c.texto = t.value; c.em = Date.now(); sujo = true;
    clearTimeout(tm); tm = setTimeout(gravar, 800);
  },
};
