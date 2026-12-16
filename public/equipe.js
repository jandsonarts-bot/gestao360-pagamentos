// Aba "Equipe de apoio": cada pessoa tem horário (já com a escala 5x2 de 42h e o sábado em rodízio),
// a rotina do dia e o relatório do dia, com as tarefas que ela marca como feitas.
// Os nomes e horários ficam na conta do usuário (state.apoio) e entram pelo botão "Importar escala": nada disso vai para o código.
import { state, save, uid } from './store.js';
import * as C from './equipe-calc.js';
import * as D from './equipe-docs.js';

let h; // utilidades do app.js
export function initEquipe(util) { h = util; D.initDocs(util); }

const A = () => (state.apoio ??= { pessoas: [], sabado: {}, checklists: {}, reg: {} });
const U = () => (h.ui.eq ??= { sub: 'equipe', dia: '', busca: '', sem: '' });
const pessoa = id => A().pessoas.find(p => p.id === id);
const diaSel = () => U().dia || h.hoje();
const semSel = () => U().sem || C.segundaDe(h.hoje());
const R = (iso, id) => A().reg?.[iso]?.[id];
const DIAS_CURTO = { dom: 'Dom', seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb' };
const DATA_OK = /^\d{4}-\d{2}-\d{2}$/;
const fmtCurto = iso => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const nomeDia = iso => C.DIAS_NOME[C.DIAS[C.dow(iso)]];
const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
const inicial = nome => (String(nome).replace(/\(.*$/, '').trim()[0] || '?').toUpperCase();

function feitosDe(p, iso, tarefas) {
  const f = new Set(R(iso, p.id)?.f || []);
  return tarefas.filter(t => f.has(t.id)).length;
}

// só guarda os últimos 45 dias de registros, para não pesar no documento da conta
function podar() {
  const lim = C.addDias(h.hoje(), -45), reg = A().reg;
  for (const d of Object.keys(reg)) if (d < lim) delete reg[d];
}

// ---------- telas ----------
function resumo() {
  const a = A(), vagas = a.pessoas.filter(p => p.vaga).length;
  const proximo = (() => { for (let i = 0; i < 8; i++) { const d = C.addDias(C.segundaDe(h.hoje()), 5 + 7 * i); if (d >= h.hoje() && C.grupoPlantao(d, a.sabado)) return d; } return ''; })();
  const g = proximo ? C.grupoPlantao(proximo, a.sabado) : '';
  return `${plural(a.pessoas.length, 'pessoa', 'pessoas')}${vagas ? ` · ${plural(vagas, 'vaga a contratar', 'vagas a contratar')}` : ''}${g ? ` · próximo sábado de plantão: grupo ${g} (${fmtCurto(proximo)})` : ''}`;
}

function badgeStatus(st, feitos, total) {
  if (st.tipo === 'trabalha') return total ? `<span class="badge ${feitos === total ? 'pago' : feitos ? 'hoje' : 'pendente'}">${feitos}/${total} tarefas</span>` : '<span class="badge pendente">Trabalha</span>';
  if (st.tipo === 'sabado') return `<span class="badge enviado">Sábado ${feitos}/${total}</span>`;
  if (st.tipo === 'compensatoria') return '<span class="badge hoje">Folga compensatória</span>';
  return '<span class="badge">Folga</span>';
}

function card(p, iso) {
  const a = A(), st = C.statusDia(p, iso, a.sabado), ts = C.tarefasDia(p, iso, a.sabado);
  const dia = C.horasMin(st.turno), sem = C.horasSemana(p, C.segundaDe(iso), a.sabado);
  return `<div class="person eq-card ${st.tipo}" data-act="eqAbrir" data-id="${h.esc(p.id)}" role="button" tabindex="0">
    <div class="av">${h.esc(inicial(p.nome))}</div>
    <div class="info"><strong>${h.esc(p.nome)}</strong><span>${h.esc(p.funcao)}${p.setor ? ' · ' + h.esc(p.setor) : ''}</span>
      <span class="eq-hr">${st.turno.length ? `${h.esc(C.fmtTurno(st.turno))} · ${C.fmtHoras(dia)}` : h.esc(st.rotulo)}</span></div>
    ${badgeStatus(st, feitosDe(p, iso, ts), ts.length)}
    <div class="eq-rodape"><span>${p.grupo ? `Grupo ${h.esc(p.grupo)}` : 'Sem grupo'}</span><span class="${sem > C.TETO_MIN ? 'eq-alerta' : ''}">${C.fmtHoras(sem)} na semana${sem > C.TETO_MIN ? ' · acima de 42h' : ''}</span></div>
  </div>`;
}

function navDia() {
  const d = diaSel();
  return `<div class="mes eq-dia"><button data-act="eqDia" data-n="-1" aria-label="Dia anterior">${h.ic('esq')}</button>
    <button class="lbl" data-act="eqDia" data-n="0" title="Voltar para hoje">${nomeDia(d)}, ${fmtCurto(d)}${d === h.hoje() ? ' · hoje' : ''}</button>
    <button data-act="eqDia" data-n="1" aria-label="Próximo dia">${h.ic('dir')}</button></div>`;
}

function vLista() {
  const a = A(), q = U().busca.trim().toLowerCase(), iso = diaSel();
  const l = a.pessoas.filter(p => !q || [p.nome, p.funcao, p.setor, p.grupo].join(' ').toLowerCase().includes(q));
  const setores = [...new Set(l.map(p => p.setor || 'Sem setor'))];
  return `<div class="tools"><input id="eqBusca" class="search" type="search" placeholder="Buscar por nome, função ou setor..." value="${h.esc(U().busca)}" data-input="eqBusca">
      ${navDia()}<button class="btn primary" data-act="eqNova">${h.ic('mais')}Nova pessoa</button>
      ${a.pessoas.length ? `<span class="eq-docrot">Relatório geral do dia:</span>${D.botoes('geral:' + iso)}` : ''}</div>
    <p class="muted eq-resumo">${h.esc(resumo())}</p>
    ${l.length ? setores.map(s => `<h4 class="eq-setor">${h.esc(s)}</h4><div class="people">${l.filter(p => (p.setor || 'Sem setor') === s).map(p => card(p, iso)).join('')}</div>`).join('')
      : `<div class="card">${h.vazio(q ? 'Nada encontrado' : 'Nenhuma pessoa cadastrada', q ? 'Tente outra palavra na busca.' : 'Use "Importar escala" para carregar a equipe de apoio com horários e rotinas, ou cadastre uma pessoa por vez.')}</div>`}`;
}

function vSemana() {
  const a = A(), seg = semSel(), dias = [0, 1, 2, 3, 4, 5].map(i => C.addDias(seg, i));
  const cel = (p, d) => {
    const st = C.statusDia(p, d, a.sabado);
    if (st.tipo === 'trabalha' || st.tipo === 'sabado') return `<td class="eq-c ${st.tipo}">${h.esc(C.fmtTurno(st.turno).replace(' e ', ' · '))}</td>`;
    return `<td class="eq-c folga">${st.tipo === 'compensatoria' ? 'Folga comp.' : 'Folga'}</td>`;
  };
  const presentes = d => a.pessoas.filter(p => C.statusDia(p, d, a.sabado).turno.length).length;
  return `<div class="tools"><div class="mes eq-dia"><button data-act="eqSem" data-n="-1" aria-label="Semana anterior">${h.ic('esq')}</button>
      <button class="lbl" data-act="eqSem" data-n="0" title="Voltar para a semana atual">${fmtCurto(seg)} a ${fmtCurto(dias[5])}</button>
      <button data-act="eqSem" data-n="1" aria-label="Próxima semana">${h.ic('dir')}</button></div>
      <span class="grow muted">Teto de 42h por semana. Quem trabalha no sábado folga um dia útil da mesma semana.</span>${a.pessoas.length ? D.botoes('semana:' + seg) : ''}</div>
    ${a.pessoas.length ? `<div class="card eq-scroll"><table class="eq-tab"><thead><tr><th>Pessoa</th>${dias.map(d => `<th>${DIAS_CURTO[C.DIAS[C.dow(d)]]} ${fmtCurto(d)}</th>`).join('')}<th>Semana</th></tr></thead>
      <tbody>${a.pessoas.map(p => { const sem = C.horasSemana(p, seg, a.sabado); return `<tr><th scope="row"><button class="link" data-act="eqAbrir" data-id="${h.esc(p.id)}" data-dia="${seg}">${h.esc(p.nome)}</button><small>${p.grupo ? 'Grupo ' + h.esc(p.grupo) : ''}</small></th>${dias.map(d => cel(p, d)).join('')}<td class="eq-c total ${sem > C.TETO_MIN ? 'acima' : ''}">${C.fmtHoras(sem)}</td></tr>`; }).join('')}</tbody>
      <tfoot><tr><th>Presentes</th>${dias.map(d => `<td class="eq-c">${presentes(d)}</td>`).join('')}<td></td></tr></tfoot></table></div>`
      : `<div class="card">${h.vazio('Nenhuma pessoa cadastrada', 'Importe a escala para ver a semana.')}</div>`}`;
}

function vSabados() {
  const a = A(), s = a.sabado || {};
  if (!s.inicio || !(s.ordem || []).length) return `<div class="card">${h.vazio('Rodízio de sábado não configurado', 'Importe a escala para carregar o primeiro sábado, a ordem dos grupos e o turno de sábado.')}</div>`;
  const ini = C.addDias(C.segundaDe(h.hoje()), 5), lista = [];
  for (let i = 0; i < 10; i++) { const d = C.addDias(ini, 7 * i); if (d >= s.inicio) lista.push(d); }
  const prim = lista.length ? lista : [s.inicio];
  return `<div class="tools"><span class="grow muted">Sábado: ${h.esc(C.fmtTurno(s.turno))} (${C.fmtHoras(C.horasMin(s.turno))}). Ciclo ${h.esc(s.ordem.join(' → '))}, a partir de ${C.addDias(s.inicio, 0).split('-').reverse().join('/')}.</span>${D.botoes('sabados')}</div>
    <div class="people eq-sab">${prim.map(d => {
      const g = C.grupoPlantao(d, s), q = a.pessoas.filter(p => p.grupo === g);
      return `<div class="person doc eq-sab-card"><div class="av">${h.esc(g)}</div>
        <div class="info"><strong>${nomeDia(d)}, ${fmtCurto(d)}</strong><span>Plantão do grupo ${h.esc(g)} · ${plural(q.length, 'pessoa', 'pessoas')}</span></div>
        <ul class="eq-lista">${q.map(p => `<li><button class="link" data-act="eqAbrir" data-id="${h.esc(p.id)}" data-dia="${d}">${h.esc(p.nome)}</button> — ${h.esc(p.areaSab || 'área a definir')} <small>(folga na ${C.DIAS_NOME[p.folga]?.toLowerCase() || 'semana'}, ${fmtCurto(C.addDias(C.segundaDe(d), C.DIAS.indexOf(p.folga) - 1))})</small></li>`).join('')}</ul></div>`;
    }).join('')}</div>`;
}

export function vEquipe() {
  const u = U(), a = A();
  const pill = (k, t, n) => `<button class="pill ${u.sub === k ? 'on' : ''}" data-act="eqSub" data-s="${k}">${t}${n != null ? ` <em>${n}</em>` : ''}</button>`;
  return `<div class="tools imp-subs"><div class="pills">${pill('equipe', 'Equipe', a.pessoas.length)}${pill('semana', 'Semana')}${pill('sabados', 'Sábados')}${pill('gerador', 'Gerar escala')}</div>
      <span class="grow"></span>
      <label class="btn sm" title="Carregar a escala (arquivo .json)">${h.ic('baixar')}Importar escala<input type="file" accept=".json,application/json" hidden data-change="eqImportar"></label>
      ${a.pessoas.length ? `<button class="btn sm" data-act="eqAjustar42" title="Cada dia fica com 8h24: 5 dias = 42h por semana">${h.ic('check')}Ajustar todos para 42h</button><button class="btn sm" data-act="eqExportar">${h.ic('copiar')}Exportar escala</button>` : ''}</div>
    ${u.sub === 'semana' ? vSemana() : u.sub === 'sabados' ? vSabados() : u.sub === 'gerador' ? D.vGerador(u) : vLista()}`;
}

// ---------- relatório do dia (diálogo) ----------
function linhasDia(p, iso) {
  const a = A(), st = C.statusDia(p, iso, a.sabado), ts = C.tarefasDia(p, iso, a.sabado), feitos = new Set(R(iso, p.id)?.f || []);
  const itens = ts.map(t => ({ ini: C.minutos(t.ini), t }));
  for (let i = 0; i + 1 < st.turno.length; i++) itens.push({ ini: C.minutos(st.turno[i][1]), pausa: [st.turno[i][1], st.turno[i + 1][0]] });
  itens.sort((x, y) => x.ini - y.ini);
  return { st, ts, feitos, itens };
}

function dRel(p, iso) {
  const a = A(), { st, ts, feitos, itens } = linhasDia(p, iso), r = R(iso, p.id) || {};
  const futuro = iso > h.hoje(), sem = C.horasSemana(p, C.segundaDe(iso), a.sabado), nf = ts.filter(t => feitos.has(t.id)).length;
  const pct = ts.length ? Math.round(nf / ts.length * 100) : 0;
  const nav = `<div class="mes eq-dia"><button data-act="eqRelDia" data-id="${h.esc(p.id)}" data-d="${C.addDias(iso, -1)}" aria-label="Dia anterior">${h.ic('esq')}</button>
    <button class="lbl" data-act="eqRelDia" data-id="${h.esc(p.id)}" data-d="${h.hoje()}" title="Ir para hoje">${nomeDia(iso)}, ${fmtCurto(iso)}${iso === h.hoje() ? ' · hoje' : ''}</button>
    <button data-act="eqRelDia" data-id="${h.esc(p.id)}" data-d="${C.addDias(iso, 1)}" aria-label="Próximo dia">${h.ic('dir')}</button></div>`;
  h.abrir(`${h.cab(h.esc(p.nome), h.esc([p.funcao, p.setor, p.grupo ? 'Grupo ' + p.grupo : ''].filter(Boolean).join(' · ')))}
    <form data-form="eqObs" data-id="${h.esc(p.id)}" data-d="${iso}"><div class="body">
      <div class="eq-topo">${nav}</div>
      <div class="eq-docrow">${D.botoes(`rel:${p.id}:${iso}`)}<button type="button" class="btn sm" data-act="eqCopiar" data-id="${h.esc(p.id)}" data-d="${iso}">${h.ic('copiar')}Copiar</button></div>
      <div class="eq-status ${st.tipo}"><b>${h.esc(st.rotulo)}</b>
        <span>${st.turno.length ? `${h.esc(C.fmtTurno(st.turno))} · ${C.fmtHoras(C.horasMin(st.turno))} no dia` : 'Sem expediente neste dia'} · ${C.fmtHoras(sem)} na semana (teto 42h)</span></div>
      ${ts.length ? `<div class="eq-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${ts.length}" aria-valuenow="${nf}"><i style="width:${pct}%"></i></div>
        <p class="eq-progtxt">${nf} de ${ts.length} tarefas feitas${futuro ? ' · só dá para marcar hoje ou dias passados' : ''}</p>
        <div class="eq-linhas">${itens.map(i => i.pausa
          ? `<div class="eq-pausa"><span>${i.pausa[0]}–${i.pausa[1]}</span><em>Intervalo</em></div>`
          : `<button type="button" class="eq-t ${feitos.has(i.t.id) ? 'ok' : ''}" data-act="eqFeito" data-id="${h.esc(p.id)}" data-t="${h.esc(i.t.id)}" data-d="${iso}" ${futuro ? 'disabled' : ''} aria-pressed="${feitos.has(i.t.id)}">
              <span class="eq-chk">${feitos.has(i.t.id) ? h.ic('check') : ''}</span><span class="eq-h">${i.t.ini}–${i.t.fim}</span><span class="eq-x">${h.esc(i.t.txt)}</span></button>`).join('')}</div>`
        : `<p class="muted eq-vazio">${st.tipo === 'trabalha' ? 'Nenhuma tarefa cadastrada para esta pessoa. Use Editar para adicionar a rotina.' : 'Sem tarefas neste dia.'}</p>`}
      ${ts.length ? `<label class="f"><span>Observação do dia</span><textarea name="obs" rows="3" maxlength="500" placeholder="Ex.: faltou sabonete no 2º pavimento; sala 12 com vazamento">${h.esc(r.o || '')}</textarea></label>` : ''}
      ${(p.prog || []).length ? `<details class="eq-chk-ref"><summary>Serviços programados (${p.prog.length})</summary><div class="eq-docrow"><span class="eq-docrot">Programação da semana, com horários:</span>${D.botoes(`progsem:${p.id}:${iso}`)}</div><div class="eq-docrow"><span class="eq-docrot">Programação do mês, com horários:</span>${D.botoes(`progmes:${p.id}:${iso}`)}</div>${p.prog.map(g => { const nx = C.proximaData(g, p, h.hoje(), a.sabado); return `<h4>${h.esc(g.txt)}</h4><p>${C.durTexto(g) === '?' ? 'duração a definir' : C.durTexto(g)} · ${h.esc(C.regraLegivel(g.r))} · próximo: ${nx ? `${nomeDia(nx)}, ${fmtCurto(nx)}` : 'sem data nos próximos meses'}</p>`; }).join('')}</details>` : ''}
      ${Object.keys(a.checklists || {}).length ? `<details class="eq-chk-ref"><summary>Checklist de cada tipo de local</summary>${Object.entries(a.checklists).map(([k, v]) => `<h4>${h.esc(k)}</h4><p>${v.map(h.esc).join(' · ')}</p>`).join('')}</details>` : ''}
    </div><footer><button type="button" class="btn ghost" data-act="eqEditar" data-id="${h.esc(p.id)}">Editar</button><span class="grow"></span>
      ${ts.length ? '<button class="btn primary" type="submit">Salvar observação</button>' : `<button type="button" class="btn ghost" data-act="fechar">Fechar</button>`}</footer></form>`);
}

function textoRel(p, iso) {
  const { st, ts, feitos } = linhasDia(p, iso), r = R(iso, p.id) || {}, nf = ts.filter(t => feitos.has(t.id)).length;
  return [`RELATÓRIO DO DIA — ${p.nome}`, `${nomeDia(iso)}, ${iso.split('-').reverse().join('/')} · Colégio Vita (Gestão 360)`,
    `${[p.funcao, p.setor].filter(Boolean).join(' · ')}`, `${st.rotulo}${st.turno.length ? ` · Horário: ${C.fmtTurno(st.turno)} (${C.fmtHoras(C.horasMin(st.turno))})` : ''}`,
    ts.length ? `\nTarefas (${nf}/${ts.length}):\n${ts.map(t => `${feitos.has(t.id) ? '✔' : '○'} ${t.ini}–${t.fim} ${t.txt}`).join('\n')}` : '',
    r.o ? `\nObservação: ${r.o}` : ''].filter(x => x !== '').join('\n');
}

// ---------- cadastro e edição ----------
function dPessoa(p) {
  const a = A(), v = p || { nome: '', funcao: 'Serviços gerais', setor: '', grupo: '', folga: '', turno: [['07:00', '11:00'], ['12:00', '16:00']], areaSab: '', tarefas: [], vaga: false };
  const t1 = v.turno[0] || ['', ''], t2 = v.turno[1] || ['', ''];
  const grupos = [...new Set([...(a.sabado.ordem || []), ...a.pessoas.map(x => x.grupo).filter(Boolean)])];
  const opt = (lista, sel, rot) => lista.map(x => `<option value="${h.esc(x)}" ${x === sel ? 'selected' : ''}>${h.esc(rot ? rot(x) : x)}</option>`).join('');
  h.abrir(`${h.cab(p ? 'Editar pessoa' : 'Nova pessoa', 'Horário, grupo do sábado e rotina do dia.')}
    <form data-form="eqSalvar" data-id="${p ? h.esc(p.id) : ''}"><div class="body">
      <div class="g2">${h.campo('Nome', `<input name="nome" required maxlength="60" value="${h.esc(v.nome)}" autocomplete="off">`, 'full')}
        ${h.campo('Função', `<input name="funcao" maxlength="60" value="${h.esc(v.funcao)}" autocomplete="off">`)}
        ${h.campo('Setor', `<input name="setor" maxlength="60" value="${h.esc(v.setor)}" autocomplete="off">`)}
        ${h.campo('Grupo do sábado', `<select name="grupo"><option value="">Sem grupo</option>${opt(grupos, v.grupo)}</select>`)}
        ${h.campo('Folga na semana de sábado', `<select name="folga"><option value="">—</option>${opt(['seg', 'ter', 'qua', 'qui', 'sex'], v.folga, x => C.DIAS_NOME[x])}</select>`)}
        ${h.campo('1º período · entrada', `<input name="t1a" type="time" value="${h.esc(t1[0])}">`)}
        ${h.campo('1º período · saída', `<input name="t1b" type="time" value="${h.esc(t1[1])}">`)}
        ${h.campo('2º período · entrada', `<input name="t2a" type="time" value="${h.esc(t2[0])}">`)}
        ${h.campo('2º período · saída', `<input name="t2b" type="time" value="${h.esc(t2[1])}">`)}</div>
      ${h.campo('Área no sábado de plantão', `<input name="areaSab" maxlength="160" value="${h.esc(v.areaSab)}" autocomplete="off">`)}
      ${h.campo('Rotina de segunda a sexta: hora inicial-hora final | tarefa (uma por linha)', `<textarea name="tarefas" rows="8" placeholder="07:00-07:30 | Ronda dos banheiros do 2º pavimento">${h.esc(C.tarefasTexto(v.tarefas))}</textarea>`)}
      ${h.campo('Serviços programados: serviço | duração | quando repete (um por linha)', `<textarea name="prog" rows="9" placeholder="Manutenção do jardim | 3h | a cada 10 dias desde 2026-12-17&#10;Jardim da frente | 2h | toda segunda&#10;Palmeiras | 4h | 1 vez por mês">${h.esc(C.progTexto(v.prog))}</textarea>`)}
      <p class="muted eq-ajuda">Quando repete: <i>todo dia</i>, <i>a cada 10 dias</i>, <i>toda segunda</i>, <i>a cada 2 semanas na terça</i>, <i>1 vez por mês</i> (ou <i>1 vez por mês no sábado</i>). Use <i>desde AAAA-MM-DD</i> para dizer quando começa a contar. Duração <i>?</i> = a definir. O app coloca cada serviço no dia certo, no tempo livre do turno.</p>
      <button type="button" class="btn sm" data-act="eqModelo">${h.ic('copiar')}Carregar modelo de jardim e manutenção</button>
      <button type="button" class="btn sm" data-act="eqRodizio" title="Banheiros, bebedouros, grades (por dia da semana) e aquecedor (a cada 15 dias)">${h.ic('copiar')}Carregar rodízio de manutenção (banheiros, bebedouros, grades, aquecedor)</button>
      <label class="f"><span><input type="checkbox" name="vaga" ${v.vaga ? 'checked' : ''}> Vaga a contratar (ainda sem nome definitivo)</span></label>
    </div><footer>${p ? `<button type="button" class="btn danger" data-act="eqExcluir" data-id="${h.esc(p.id)}">Excluir</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Salvar</button></footer></form>`);
}

// ---------- ações ----------
export const eqActs = {
  eqSub: el => { U().sub = el.dataset.s; h.ui.anim = true; h.render(); window.scrollTo(0, 0); },
  eqDia: el => { const n = +el.dataset.n; U().dia = n ? C.addDias(diaSel(), n) : ''; h.render(); },
  eqSem: el => { const n = +el.dataset.n; U().sem = n ? C.addDias(semSel(), 7 * n) : ''; h.render(); },
  eqNova: () => dPessoa(null),
  eqAbrir: el => { const p = pessoa(el.dataset.id); if (p) dRel(p, el.dataset.dia || diaSel()); },
  eqRelDia: el => { const p = pessoa(el.dataset.id); if (p && /^\d{4}-\d{2}-\d{2}$/.test(el.dataset.d)) dRel(p, el.dataset.d); },
  eqEditar: el => { const p = pessoa(el.dataset.id); if (p) dPessoa(p); },
  eqFeito: el => {
    const p = pessoa(el.dataset.id), iso = el.dataset.d;
    if (!p || iso > h.hoje() || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    if (!C.tarefasDia(p, iso, A().sabado).some(t => t.id === el.dataset.t)) return;   // só tarefas que existem neste dia
    const obs = document.querySelector('form[data-form=eqObs] textarea[name=obs]')?.value;   // não perde a observação digitada
    const reg = ((A().reg[iso] ??= {})[p.id] ??= { f: [], o: '' });
    const i = reg.f.indexOf(el.dataset.t);
    if (i >= 0) reg.f.splice(i, 1); else reg.f.push(el.dataset.t);
    if (obs !== undefined) reg.o = obs.slice(0, 500);
    podar(); save(); dRel(p, iso);
  },
  eqCopiar: el => {
    const p = pessoa(el.dataset.id); if (!p || !DATA_OK.test(el.dataset.d)) return;
    navigator.clipboard?.writeText(textoRel(p, el.dataset.d)).then(() => h.toast('Relatório copiado'), () => h.toast('Não foi possível copiar'));
  },
  eqModelo: () => {
    const t = document.querySelector('form[data-form=eqSalvar] textarea[name=prog]'); if (!t) return;
    if (t.value.trim() && !confirm('Já existem serviços programados nesta pessoa. Substituir pelo modelo?')) return;
    t.value = C.modeloProg(h.hoje()); h.toast('Modelo carregado. Ajuste o que precisar e toque em Salvar.');
  },
  eqRodizio: () => {
    const f = document.querySelector('form[data-form=eqSalvar]'), tp = f?.querySelector('textarea[name=prog]'), tt = f?.querySelector('textarea[name=tarefas]'); if (!tp || !tt) return;
    const novas = C.modeloRodizio(h.hoje()).split('\n'), chave = x => x.split('|')[0].trim();
    const velhas = tp.value.split('\n').filter(x => x.trim() && !novas.some(n => chave(n) === chave(x)));
    const fixas = tt.value.split('\n').filter(x => C.RODIZIO_FIXAS.test(x)).length;
    if (!confirm(`Colocar o rodízio de manutenção (segunda: térreo, terça: 1º pav., quarta: 2º pav., quinta: 3º pav., sexta: ginásio; grades; aquecedor a cada 15 dias)?${fixas ? `\n\n${fixas} tarefa(s) fixa(s) repetidas por dia serão tiradas da rotina diária.` : ''}`)) return;
    tt.value = tt.value.split('\n').filter(x => !C.RODIZIO_FIXAS.test(x)).join('\n');
    tp.value = [...velhas, ...novas].join('\n');
    h.toast('Rodízio carregado. Confira e toque em Salvar.');
  },
  eqDoc: D.acaoDoc,
  ...D.escActs,
  eqAjustar42: () => {
    const a = A();
    if (!a.pessoas.length) return h.toast('Cadastre ou importe a equipe primeiro.');
    if (!confirm(`Deixar todos com 42h semanais?\n\nCada dia passa a ter 8h24 (semana normal: 5 dias = 42h; semana de plantão: 4 dias + sábado = 42h). Entradas e intervalos continuam; muda só a última saída de cada pessoa e a do turno de sábado.`)) return;
    let n = 0;
    for (const p of a.pessoas) { const novo = C.ajustarDia(p.turno); if (C.fmtTurno(novo) !== C.fmtTurno(p.turno)) n++; p.turno = novo; }
    if (a.sabado?.turno?.length) a.sabado.turno = C.ajustarDia(a.sabado.turno);
    save(); h.render();
    const seg = C.segundaDe(h.hoje()), fora = [];
    for (const p of a.pessoas) for (let i = 0; i < 8; i++) { if (C.horasSemana(p, C.addDias(seg, 7 * i), a.sabado) !== C.TETO_MIN) { fora.push(p.nome); break; } }
    h.toast(fora.length ? `${n} horários ajustados. Conferir (não fecham 42h): ${fora.join(', ')}` : `Pronto: ${a.pessoas.length} pessoas com 42h semanais`);
  },
  eqExcluir: el => {
    const p = pessoa(el.dataset.id);
    if (!p || !confirm(`Excluir ${p.nome} da equipe de apoio? Os relatórios já registrados dela também saem. Não dá para desfazer.`)) return;
    const a = A(); a.pessoas = a.pessoas.filter(x => x !== p);
    for (const d of Object.keys(a.reg)) if (a.reg[d][p.id]) delete a.reg[d][p.id];
    save(); h.fechar(); h.toast('Pessoa excluída');
  },
  eqExportar: () => {
    const a = A(), blob = new Blob([JSON.stringify({ versao: 1, sabado: a.sabado, checklists: a.checklists, pessoas: a.pessoas }, null, 1)], { type: 'application/json' });
    const u = URL.createObjectURL(blob), l = document.createElement('a');
    l.href = u; l.download = `equipe-apoio-${h.hoje()}.json`; document.body.appendChild(l); l.click(); l.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000); h.toast('Escala exportada (arquivo de backup)');
  },
};

export const eqForms = {
  eqSalvar(v, f) {
    const a = A(), id = f.dataset.id, ex = id ? pessoa(id) : null;
    const nome = String(v.nome || '').trim().slice(0, 60);
    if (!nome) return h.toast('Informe o nome.');
    const turno = C.limparTurno([[v.t1a, v.t1b], [v.t2a, v.t2b]]);
    if (!turno.length) return h.toast('Informe ao menos um período de trabalho (entrada antes da saída).');
    const dados = { nome, funcao: String(v.funcao || '').trim().slice(0, 60), setor: String(v.setor || '').trim().slice(0, 60),
      grupo: String(v.grupo || '').slice(0, 4), folga: C.DIAS.slice(1, 6).includes(v.folga) ? v.folga : '', turno,
      areaSab: String(v.areaSab || '').trim().slice(0, 160), tarefas: C.parseTarefas(v.tarefas), prog: C.parseProg(v.prog, h.hoje()), vaga: v.vaga === 'on' };
    if (!ex && a.pessoas.length >= C.MAX_PESSOAS) return h.toast(`Máximo de ${C.MAX_PESSOAS} pessoas.`);
    if (ex) Object.assign(ex, dados); else a.pessoas.push({ id: uid(), ...dados });
    save(); h.fechar(); h.toast(ex ? 'Pessoa atualizada' : 'Pessoa adicionada');
  },
  eqObs(v, f) {
    const p = pessoa(f.dataset.id), iso = f.dataset.d;
    if (!p || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
    const reg = ((A().reg[iso] ??= {})[p.id] ??= { f: [], o: '' });
    reg.o = String(v.obs || '').trim().slice(0, 500);
    if (!reg.f.length && !reg.o) { delete A().reg[iso][p.id]; if (!Object.keys(A().reg[iso]).length) delete A().reg[iso]; }
    podar(); save(); h.fechar(); h.toast('Observação salva');
  },
};

export const eqInputs = {
  eqBusca: t => { U().busca = t.value; h.render(); },
};

export const eqChanges = {
  ...D.escChanges,
  async eqImportar(t) {
    const arq = t.files?.[0]; t.value = '';
    if (!arq) return;
    try {
      if (arq.size > 300 * 1024) throw new Error('Arquivo grande demais para ser uma escala.');
      const novo = C.validarImport(JSON.parse(await arq.text()), uid), a = A();
      const msg = a.pessoas.length ? `Trocar a equipe atual (${a.pessoas.length} pessoas) pela do arquivo (${novo.pessoas.length})? Os relatórios do dia já marcados são mantidos para quem tiver o mesmo código.`
        : `Carregar ${novo.pessoas.length} pessoas da escala?`;
      if (!confirm(msg)) return;
      a.pessoas = novo.pessoas; a.sabado = novo.sabado; a.checklists = novo.checklists;
      save(); U().sub = 'equipe'; h.render(); h.toast(`Escala importada: ${novo.pessoas.length} pessoas`);
    } catch (e) { h.toast('Não foi possível importar: ' + (e.message || 'arquivo inválido')); }
  },
};
