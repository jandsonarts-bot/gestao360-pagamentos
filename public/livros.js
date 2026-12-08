// Aba "Livros": cadastro dos livros (título, autor, categoria, local, quantidade) com busca e controle de empréstimos.
// Os dados ficam na conta do usuário (state.livros) e seguem o mesmo salvamento das outras abas.
import { state, save, uid } from './store.js';

let h; // utilidades do app.js
export function initLivros(util) { h = util; }

const L = () => (state.livros ??= []);
const U = () => (h.ui.livros ??= { f: 'todos', busca: '' });
const livro = id => L().find(x => x.id === id);
const livres = b => Math.max(0, b.qtd - b.emp.length);
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const atrasado = e => e.prazo && e.prazo < h.hoje();
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const garantir = b => { b.emp ??= []; b.qtd = Math.max(1, +b.qtd || 1); return b; };

export function vLivros() {
  const u = U(), q = norm(u.busca.trim());
  const todos = L().map(garantir);
  const emprest = todos.reduce((s, b) => s + b.emp.length, 0);
  const atras = todos.reduce((s, b) => s + b.emp.filter(atrasado).length, 0);
  const lista = todos.filter(b => (u.f === 'todos' || (u.f === 'disp' && livres(b) > 0) || (u.f === 'emp' && b.emp.length > 0))
    && (!q || norm([b.titulo, b.autor, b.cat, b.local].join(' ')).includes(q)))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
  const pill = (k, t, n) => `<button class="pill ${u.f === k ? 'on' : ''}" data-act="livFiltro" data-f="${k}">${t} <em>${n}</em></button>`;
  return `<div class="tools"><input id="livBusca" class="search" type="search" placeholder="Buscar por título, autor, categoria ou local..." value="${h.esc(u.busca)}" data-input="livBusca">
      <button class="btn primary" data-act="livNovo">${h.ic('mais')}Novo livro</button></div>
    <div class="tools imp-subs"><div class="pills">${pill('todos', 'Todos', todos.length)}${pill('disp', 'Disponíveis', todos.filter(b => livres(b) > 0).length)}${pill('emp', 'Emprestados', todos.filter(b => b.emp.length).length)}</div>
      <span class="grow muted">${plural(todos.reduce((s, b) => s + b.qtd, 0), 'exemplar', 'exemplares')} · ${plural(emprest, 'emprestado', 'emprestados')}${atras ? ` · ${atras} atrasado(s)` : ''}</span></div>
    ${lista.length ? `<div class="people">${lista.map(b => `<div class="person doc">
      <div class="av">${h.ic('livros')}</div>
      <div class="info"><strong>${h.esc(b.titulo)}</strong><span>${[b.autor, b.cat, b.local && 'Local: ' + b.local].filter(Boolean).map(h.esc).join(' · ') || 'Sem detalhes'}</span>
        ${b.emp.map(e => `<span>${atrasado(e) ? '⚠ ' : ''}Com ${h.esc(e.quem)}${e.prazo ? ' · devolver até ' + h.fmtData(e.prazo) : ''}</span>`).join('')}</div>
      <span class="badge ${b.emp.some(atrasado) ? 'atrasado' : livres(b) ? 'pago' : 'hoje'}">${livres(b)}/${b.qtd} disponível</span>
      <div class="pa">${livres(b) ? `<button class="btn sm primary" data-act="livEmprestar" data-id="${b.id}">Emprestar</button>` : ''}
        ${b.emp.map((e, i) => `<button class="btn sm" data-act="livDevolver" data-id="${b.id}" data-i="${i}">Devolver (${h.esc(e.quem)})</button>`).join('')}
        <button class="btn sm" data-act="livEditar" data-id="${b.id}">Editar</button>
        <span class="grow"></span><button class="btn sm danger" data-act="livExcluir" data-id="${b.id}">Excluir</button></div></div>`).join('')}</div>`
      : `<div class="card">${h.vazio(q || u.f !== 'todos' ? 'Nenhum livro neste filtro' : 'Nenhum livro cadastrado', q || u.f !== 'todos' ? 'Tente outra busca ou filtro.' : 'Use o botão Novo livro para cadastrar o primeiro. Dá para controlar quem está com cada exemplar.')}</div>`}`;
}

function dForm(b) {
  const v = b || { titulo: '', autor: '', cat: '', local: '', qtd: 1, obs: '' };
  h.abrir(`${h.cab(b ? 'Editar livro' : 'Novo livro', 'Preencha o que souber; só o título é obrigatório.')}
    <form data-form="livSalvar" data-id="${b ? b.id : ''}"><div class="body">
      <div class="g2">${h.campo('Título', `<input name="titulo" required value="${h.esc(v.titulo)}" autocomplete="off">`, 'full')}
        ${h.campo('Autor', `<input name="autor" value="${h.esc(v.autor)}" autocomplete="off">`)}
        ${h.campo('Categoria', `<input name="cat" value="${h.esc(v.cat)}" placeholder="Ex.: Didático, Literatura, Infantil" autocomplete="off">`)}
        ${h.campo('Local (estante/sala)', `<input name="local" value="${h.esc(v.local)}" autocomplete="off">`)}
        ${h.campo('Quantidade de exemplares', `<input name="qtd" type="number" min="${b ? Math.max(1, b.emp.length) : 1}" required value="${+v.qtd || 1}">`)}</div>
      ${h.campo('Observações', `<textarea name="obs" rows="3">${h.esc(v.obs)}</textarea>`)}
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span>
      <button class="btn primary" type="submit">Salvar livro</button></footer></form>`);
}

function dEmprestar(b) {
  h.abrir(`${h.cab('Emprestar livro', h.esc(b.titulo))}
    <form data-form="livEmprestar" data-id="${b.id}"><div class="body">
      ${h.campo('Quem está levando', `<input name="quem" required autocomplete="off" placeholder="Nome do aluno, professor ou setor">`)}
      ${h.campo('Devolver até', `<input name="prazo" type="date">`)}
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span>
      <button class="btn primary" type="submit">Registrar empréstimo</button></footer></form>`);
}

export const livrosActs = {
  livFiltro: el => { U().f = el.dataset.f; h.render(); },
  livNovo: () => dForm(null),
  livEditar: el => { const b = livro(el.dataset.id); if (b) dForm(b); },
  livEmprestar: el => { const b = livro(el.dataset.id); if (b) dEmprestar(garantir(b)); },
  livDevolver: el => {
    const b = livro(el.dataset.id), e = b?.emp[+el.dataset.i];
    if (!e) return;
    b.emp.splice(+el.dataset.i, 1); save(); h.toast(`Devolvido por ${e.quem}`);
  },
  livExcluir: el => {
    const b = livro(el.dataset.id);
    if (!b || !confirm(`Excluir o livro "${b.titulo}"? Não dá para desfazer.`)) return;
    state.livros = L().filter(x => x !== b); save(); h.toast('Livro excluído');
  },
};

export const livrosForms = {
  livSalvar(v, f) {
    const id = f.dataset.id, ex = id ? livro(id) : null;
    const dados = { titulo: v.titulo.trim(), autor: (v.autor || '').trim(), cat: (v.cat || '').trim(), local: (v.local || '').trim(), qtd: Math.max(1, +v.qtd || 1), obs: (v.obs || '').trim() };
    if (!dados.titulo) return;
    if (ex) { Object.assign(ex, dados); garantir(ex); }
    else L().push({ id: uid(), criado: h.hoje(), emp: [], ...dados });
    save(); h.fechar(); h.toast(ex ? 'Livro atualizado' : 'Livro salvo');
  },
  livEmprestar(v, f) {
    const b = livro(f.dataset.id); if (!b) return;
    garantir(b);
    if (!livres(b)) return h.toast('Todos os exemplares já estão emprestados.');
    b.emp.push({ quem: v.quem.trim(), data: h.hoje(), prazo: v.prazo || '' });
    save(); h.fechar(); h.toast('Empréstimo registrado');
  },
};

export const livrosInputs = {
  livBusca: t => { U().busca = t.value; h.render(); },
};
