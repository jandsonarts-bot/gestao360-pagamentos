// Aba "Cadeiras": controle de cadeiras por turma/sala (dados da planilha do patrimônio), com busca e filtros.
// Substitui a antiga aba "Livros" (os livros cadastrados continuam guardados na conta, só não aparecem mais aqui).
let h; // utilidades do app.js
export function initLivros(util) { h = util; }

// [pavimento, turma/sala, quantidade, modelo, cor, valor unitário] (null = não informado)
const R = [
  ["TÉRREO","G1 A",10,"BANCO MESA TRI","VERDE PRIMAVERA",461.8],
  ["TÉRREO","G1 B",10,"BANCO MESA TRI","VERDE PISTACHE",null],
  ["TÉRREO","G2 A",15,"CADEIRA SUMMER N°2","VERDE PRIMAVERA",76.5],
  ["TÉRREO","G2 B",15,"CADEIRA SUMMER N°2","AZUL",76.5],
  ["TÉRREO","G2 C",18,"CADEIRA LINK LR PP INFANTIL ESPECIAL T1","ARGILA",242.13],
  ["TÉRREO","G3 A",18,"CADEIRA LINK LR PP INFANTIL ESPECIAL T1","ARGILA",242.13],
  ["TÉRREO","G3 B",15,"CADEIRA LINK LR PP INFANTIL ESPECIAL T1","ARGILA",242.13],
  ["TÉRREO","G3 C",null,"CADEIRA DO G2 C","NÃO INFORMADA",null],
  ["TÉRREO","G4 A",17,"CADEIRA LINK LR PP INFANTIL ESPECIAL T2","VERDE BABY",242.13],
  ["TÉRREO","G4 B",20,"CADEIRA LINK LR PP INFANTIL T2","AZUL BABY",242.13],
  ["TÉRREO","G5 A",10,"CADEIRA LINK LR PP INFANTIL","VERDE BABY",242.13],
  ["TÉRREO","G5 B",12,"CADEIRA SUMMER N°4 AZUL ROYAL","AZUL ROYAL",103.38],
  ["1° PAVIMENTO","1° ANO A",25,"CADEIRA LINK LR PP T3","LARANJA",295.39],
  ["1° PAVIMENTO","1° ANO B",25,"CADEIRA LINK LR PP T3","LARANJA",295.39],
  ["1° PAVIMENTO","1° ANO C",25,"CADEIRA LINK LR PP T3","LARANJA",295.39],
  ["1° PAVIMENTO","1° ANO D",25,"CADEIRA LINK LR PP T3","LARANJA",295.39],
  ["1° PAVIMENTO","2° ANO A",25,"CADEIRA LINK LR PP T3","NÃO INFORMADA",null],
  ["1° PAVIMENTO","2° ANO B",25,"CADEIRA LINK LR PP T3","NÃO INFORMADA",null],
  ["1° PAVIMENTO","2° ANO C",25,"CADEIRA LINK LR PP T3","NÃO INFORMADA",null],
  ["1° PAVIMENTO","2° ANO D",25,"CADEIRA LINK LR PP T3","NÃO INFORMADA",null],
  ["1° PAVIMENTO","3° ANO A",30,"CADEIRA LINK LR PP T4","VERDE ACQUA",295.39],
  ["1° PAVIMENTO","3° ANO B",30,"CADEIRA LINK LR PP T4","VERDE ACQUA",295.39],
  ["1° PAVIMENTO","3° ANO C",30,"CADEIRA LINK LR PP T4","VERDE ACQUA",null],
  ["1° PAVIMENTO","3° ANO D",30,"CADEIRA LINK LR PP T4","VERDE ACQUA",null],
  ["1° PAVIMENTO","4° ANO A",30,"CADEIRA LINK LR PP T4","A DEFINIR",null],
  ["1° PAVIMENTO","4° ANO B",30,"CADEIRA LINK LR PP T4","A DEFINIR",null],
  ["1° PAVIMENTO","4° ANO C",30,"CADEIRA LINK LR PP T4","A DEFINIR",null],
  ["1° PAVIMENTO","4° ANO D",30,"CADEIRA LINK LR PP T4","A DEFINIR",null],
  ["1° PAVIMENTO","5° ANO A",30,"CADEIRA LINK UNIVERSITÁRIA LR PP T5","VERDE LINEA",738.99],
  ["1° PAVIMENTO","5° ANO B",30,"CADEIRA LINK UNIVERSITÁRIA LR PP T5","VERDE LINEA",738.99],
  ["1° PAVIMENTO","5° ANO C",30,"CADEIRA LINK UNIVERSITÁRIA LR PP T5","VERDE LINEA",738.99],
  ["1° PAVIMENTO","5° ANO D",30,"CADEIRA LINK UNIVERSITÁRIA LR PP T5","VERDE LINEA",738.99],
  ["2° PAVIMENTO","6° ANO A",35,"CADEIRA LINK UNIVERSITÁRIA T5","VERDE LINEA",738.99],
  ["2° PAVIMENTO","6° ANO B",35,"CADEIRA LINK UNIVERSITÁRIA T5","VERDE LINEA",738.99],
  ["2° PAVIMENTO","6° ANO C",20,"CADEIRA LINK UNIVERSITÁRIA T5","VERDE LINEA",738.99],
  ["2° PAVIMENTO","6° ANO D",null,"CADEIRA LINK UNIVERSITÁRIA T5","VERDE LINEA",null],
  ["2° PAVIMENTO","7° ANO A",35,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE LINEA",760],
  ["2° PAVIMENTO","7° ANO B",35,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE LINEA",760],
  ["2° PAVIMENTO","7° ANO C",10,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE LINEA",760],
  ["2° PAVIMENTO","7° ANO D",null,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE LINEA",null],
  ["2° PAVIMENTO","8° ANO A",35,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE BANDEIRA",null],
  ["2° PAVIMENTO","8° ANO B",34,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE BANDEIRA",null],
  ["2° PAVIMENTO","8° ANO C",null,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE BANDEIRA",null],
  ["2° PAVIMENTO","8° ANO D",null,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE BANDEIRA",null],
  ["2° PAVIMENTO","9° ANO A",35,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE ACQUA",760],
  ["2° PAVIMENTO","9° ANO B",35,"CADEIRA LINK UNIVERSITÁRIA T6","VERDE ACQUA",760],
  ["2° PAVIMENTO","9° ANO C",10,"ROBÓTICA","VERDE ACQUA",null],
  ["2° PAVIMENTO","9° ANO D",null,"ROBÓTICA TREINAMENTO","NÃO INFORMADA",null],
  ["3° PAVIMENTO","SALA 01 1° ANO MÉDIO",35,"CADEIRA LINK UNIVERSITÁRIA T6","AZUL",760],
  ["3° PAVIMENTO","SALA 02 1° ANO MÉDIO",35,"CADEIRA LINK UNIVERSITÁRIA T6","AZUL",760],
  ["3° PAVIMENTO","SALA 03 1° ANO MÉDIO",null,"CADEIRA LINK UNIVERSITÁRIA T6","NÃO INFORMADA",null],
  ["3° PAVIMENTO","SALA 04 2° ANO MÉDIO",35,"CADEIRA LINK UNIVERSITÁRIA T6","CINZA",760],
  ["3° PAVIMENTO","SALA 05 2° ANO MÉDIO",35,"CADEIRA LINK UNIVERSITÁRIA T6","CINZA",760],
  ["3° PAVIMENTO","SALA 06 2° ANO MÉDIO",10,"CADEIRA LINK UNIVERSITÁRIA T6","CINZA",760],
  ["3° PAVIMENTO","SALA 07 3° ANO MÉDIO",null,"CADEIRA LINK UNIVERSITÁRIA T6","A DEFINIR",null],
  ["3° PAVIMENTO","SALA 08 3° ANO MÉDIO",null,"CADEIRA LINK UNIVERSITÁRIA T6","A DEFINIR",null],
  ["3° PAVIMENTO","SALA 09 3° ANO MÉDIO",null,"CADEIRA LINK UNIVERSITÁRIA T6","A DEFINIR",null]
];
const PAV = ['TÉRREO', '1° PAVIMENTO', '2° PAVIMENTO', '3° PAVIMENTO'];
const U = () => (h.ui.cadeiras ??= { f: 'todos', pav: 'todos', busca: '' });
const num = v => typeof v === 'number';
const st = r => (!num(r[2]) ? 'qtd' : !num(r[5]) ? 'val' : 'ok');
const tot = r => (num(r[2]) && num(r[5]) ? r[2] * r[5] : 0);
const qtd = r => (num(r[2]) ? r[2] : 0);
const brl = v => 'R$ ' + (v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const soma = (lista, f) => lista.reduce((s, r) => s + f(r), 0);

export function vLivros() {
  const u = U(), q = norm(u.busca.trim());
  const base = R.filter(r => u.pav === 'todos' || r[0] === u.pav);
  const lista = base.filter(r => (u.f === 'todos' || st(r) === u.f) && (!q || norm(r.join(' ')).includes(q)));
  const pill = (k, t, n) => `<button class="pill ${u.f === k ? 'on' : ''}" data-act="cadFiltro" data-f="${k}">${t} <em>${n}</em></button>`;
  const pillP = (k, t) => `<button class="pill ${u.pav === k ? 'on' : ''}" data-act="cadPav" data-p="${k}">${t}</button>`;
  const modelos = {};
  base.forEach(r => { const k = r[3] || 'Sem modelo'; (modelos[k] ??= [0, 0]); modelos[k][0] += qtd(r); modelos[k][1] += tot(r); });
  const resumo = Object.entries(modelos).sort((a, b) => b[1][0] - a[1][0])
    .map(([k, v]) => `<span>${h.esc(k)}: <strong>${v[0]}</strong>${v[1] ? ' · ' + brl(v[1]) : ''}</span>`).join('');
  return `<div class="tools"><input id="cadBusca" class="search" type="search" placeholder="Buscar turma, modelo ou cor..." value="${h.esc(u.busca)}" data-input="cadBusca"></div>
    <div class="tools imp-subs"><div class="pills">${pillP('todos', 'Todos os andares')}${PAV.map(p => pillP(p, p.replace(' PAVIMENTO', ' pav.').replace('TÉRREO', 'Térreo'))).join('')}</div></div>
    <div class="tools imp-subs"><div class="pills">${pill('todos', 'Todos', base.length)}${pill('ok', 'Completos', base.filter(r => st(r) === 'ok').length)}${pill('val', 'Falta valor', base.filter(r => st(r) === 'val').length)}${pill('qtd', 'Falta quantidade', base.filter(r => st(r) === 'qtd').length)}</div>
      <span class="grow muted">${soma(base, qtd).toLocaleString('pt-BR')} cadeiras · ${brl(soma(base, tot))}</span></div>
    <div class="card"><div class="info"><strong>Por modelo</strong>${resumo}</div></div>
    ${lista.length ? `<div class="people">${lista.map(r => `<div class="person doc">
      <div class="av">${h.ic('livros')}</div>
      <div class="info"><strong>${h.esc(r[1])}</strong><span>${[r[3], r[4], r[0]].filter(Boolean).map(h.esc).join(' · ')}</span>
        <span>${num(r[5]) ? 'Unitário ' + brl(r[5]) + (num(r[2]) ? ' · Total ' + brl(tot(r)) : '') : 'Valor unitário não informado'}</span></div>
      <span class="badge ${st(r) === 'ok' ? 'pago' : st(r) === 'val' ? 'hoje' : 'atrasado'}">${num(r[2]) ? r[2] + ' cadeiras' : 'sem quantidade'}</span></div>`).join('')}</div>`
      : `<div class="card">${h.vazio('Nenhuma cadeira neste filtro', 'Tente outra busca ou filtro.')}</div>`}
    <p class="muted" style="margin-top:12px">Dados da planilha de cadeiras e mesas. Linhas sem valor unitário entram com valor 0, então o total está subestimado até preencher.</p>`;
}

export const livrosActs = {
  cadFiltro: el => { U().f = el.dataset.f; h.render(); },
  cadPav: el => { U().pav = el.dataset.p; h.render(); },
};
export const livrosForms = {};
export const livrosInputs = {
  cadBusca: t => { U().busca = t.value; h.render(); },
};
