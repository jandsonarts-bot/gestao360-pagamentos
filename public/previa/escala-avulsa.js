// Escala avulsa da aba "Gerar escala": o usuário escolhe os dias e horários, as pessoas e as áreas; o app distribui as pessoas
// automaticamente, mostra a prévia (sempre com as horas de cada pessoa) e só grava quando clicar em "Aplicar escala".
// Dá para criar duas escalas ao mesmo tempo (turma 1 e turma 2, cada uma com seu horário) dividindo a equipe.
import * as C from '../equipe-calc.js';

let h, A, save, uid, botoes;   // ligados por equipe-docs.js (initAvulsa)
export const initAvulsa = x => ({ h, A, save, uid, botoes } = x);

const DATA_OK = /^\d{4}-\d{2}-\d{2}$/;
const br = iso => iso.split('-').reverse().join('/');
const curto = iso => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const nomeDia = iso => C.DIAS_NOME[C.DIAS[C.dow(iso)]];
const AV = () => (A().avulsas ??= {});
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const pausaOk = v => Math.min(Math.max(Math.round(+v || 0), 0), 600);
// horário padrão (o que vale para os dias que forem escolhidos no calendário) e dias da semana incluídos pelo botão "Semana"
const rascunho = () => {
  const r = (h.ui.eq.av ??= { nome: '', dias: [], sel: null, areas: '', modo: 'rodizio', pular: true, dividir: false, trocar: false, turma: {} });
  r.pad ??= { ini: '07:00', fim: '11:00', ib: '12:00', fb: '16:00', pausa: 0, ini2: '09:00', fim2: '13:00', ib2: '14:00', fb2: '18:00', pausa2: 0 };
  r.meta ??= 8;   // horas por dia que cada turma deve fechar (0 = sem meta)
  r.sem ??= ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
  r.sab ??= 'igual';        // horário dos sábados: 'igual' ao padrão, '4' (só um período de 4h) ou '8' (2 períodos, 8h com 1h de intervalo)
  r.aba ??= 'nova'; r.passo ??= 1; r.editId ??= ''; r.ajusta ??= {}; r.verHist ??= '';
  r.porSetor ??= false;     // uma escala separada para cada setor, todas ao mesmo tempo
  r.areasSetor ??= {};      // áreas de cada setor (um por linha); setor sem lista usa as áreas gerais
  r.turma ??= {};
  return r;
};
const marcada = (r, p) => r.sel === null || r.sel.includes(p.id);
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const SEMANA = [['seg', 'Segunda'], ['ter', 'Terça'], ['qua', 'Quarta'], ['qui', 'Quinta'], ['sex', 'Sexta'], ['sab', 'Sábado'], ['dom', 'Domingo']];
const addMin = (hhmm, n) => fmtMin(Math.min(Math.max(C.minutos(hhmm) + n, 0), 23 * 60 + 59));
// nomes dos campos de cada turma
const CAMPOS = { 1: { ini: 'ini', fim: 'fim', ib: 'ib', fb: 'fb', pausa: 'pausa' }, 2: { ini: 'ini2', fim: 'fim2', ib: 'ib2', fb: 'fb2', pausa: 'pausa2' } };
const minTurma = (o, t) => { const f = CAMPOS[t]; return C.minutosAvulso(o[f.ini], o[f.fim], o[f.pausa], o[f.ib], o[f.fb]); };
// completa a meta de horas com um 2º período que começa 1h depois do fim do 1º (ex.: almoço); false se não couber no dia
function completar(o, t, metaMin) {
  const f = CAMPOS[t], base = C.minutosAvulso(o[f.ini], o[f.fim], o[f.pausa]);
  if (!base) { h.toast('Corrija a entrada e a saída do 1º período primeiro.'); return false; }
  const falta = metaMin - base;
  if (falta <= 0) { delete o[f.ib]; delete o[f.fb]; return true; }
  const ib = addMin(o[f.fim], 60), fb = addMin(ib, falta);
  if (C.minutos(fb) - C.minutos(ib) < falta) { h.toast('As horas que faltam não cabem no mesmo dia. Ajuste os horários.'); return false; }
  o[f.ib] = ib; o[f.fb] = fb; return true;
}
const fmtMin = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const ehSab = iso => C.DIAS[C.dow(iso)] === 'sab';
const setorDe = p => p.setor || 'Sem setor';
// meta de horas do dia: sábado de 4h fecha 4h; nos demais vale a meta geral (0 = sem meta)
const metaDe = (r, o) => (o && o.d && ehSab(o.d) && r.sab === '4') ? 240 : (+r.meta || 0) * 60;
const fmtMeta = min => String(Math.round(min / 6) / 10).replace('.', ',');
// horário do sábado a partir do horário padrão: 4h = só o 1º período (entrada + 4h); 8h = dois períodos de 4h com 1h de intervalo
function sabadoBase(base, modo) {
  if (modo !== '4' && modo !== '8') return base;
  const out = { ...base };
  for (const t of [1, 2]) {
    const f = CAMPOS[t]; if (!out[f.ini]) continue;
    out[f.fim] = addMin(out[f.ini], 240); out[f.pausa] = 0; delete out[f.ib]; delete out[f.fb];
    if (modo === '8') { out[f.ib] = addMin(out[f.fim], 60); out[f.fb] = addMin(out[f.ib], 240); }
  }
  return out;
}
const sabadoOk = (b, r) => [1, 2].every(t => t === 2 && !r.dividir || minTurma(b, t) === (r.sab === '4' ? 240 : 480));
const CHAVES_HOR = ['ini', 'fim', 'pausa', 'ib', 'fb', 'ini2', 'fim2', 'pausa2', 'ib2', 'fb2'];

// "07:00–13:00 (pausa 30 min)": serve para um dia, uma turma ou uma pessoa (qualquer objeto com ini, fim e pausa)
const horarioTxt = x => `${x.ini}–${x.fim}${x.ib ? ` e ${x.ib}–${x.fb}` : ''}${x.pausa ? ` (pausa ${x.pausa} min)` : ''}`;
const dividido = d => !!d.ini2;
const turmaTxt = (d, t) => horarioTxt(t === 1 ? d : { ini: d.ini2, fim: d.fim2, pausa: d.pausa2, ib: d.ib2, fb: d.fb2 });
const diaTit = d => dividido(d) ? `Turma 1 ${turmaTxt(d, 1)} · Turma 2 ${turmaTxt(d, 2)}` : horarioTxt(d);
const celHorario = (d, it) => `${dividido(d) ? `Turma ${it.turma} · ` : ''}${horarioTxt(it)}`;
const horasDia = d => dividido(d) ? `Turma 1 ${C.fmtHoras(d.min)}, Turma 2 ${C.fmtHoras(d.min2)}` : `${C.fmtHoras(d.min)} por pessoa`;

// escala gerada a partir do rascunho (é a prévia)
function gerar(pessoasSel, areas) {
  const a = A(), r = rascunho();
  const pessoas = pessoasSel || a.pessoas.filter(p => marcada(r, p));
  const dias = C.gerarAvulsa({ dias: r.dias, pessoas, areas: areas ?? r.areas, modo: r.modo, pularFolga: r.pular, dividir: r.dividir, turmaDe: r.turma, trocar: r.trocar }, a.sabado);
  const metaAv = [];
  for (const d of dias) {
    const meta = metaDe(r, d); if (!meta) continue;
    for (const t of dividido(d) ? [1, 2] : [1]) {
      const min = t === 1 ? d.min : d.min2;
      if (d.itens.some(i => i.turma === t) && min < meta) metaAv.push(`${nomeDia(d.d)}, ${curto(d.d)}${dividido(d) ? ` (turma ${t})` : ''}: ${C.fmtHoras(min)}, faltam ${C.fmtHoras(meta - min)}`);
    }
  }
  return { dias, pessoas, totais: C.totaisAvulsa(dias), avisos: C.avisosAvulsa(dias, pessoas, a.sabado), metaAv, meta: r.meta };
}
// uma prévia só, ou uma por setor quando "uma escala para cada setor" está ligado
function gerarTudo() {
  const r = rascunho(), sel = A().pessoas.filter(p => marcada(r, p));
  if (!r.porSetor) return [{ setor: '', areas: r.areas, g: gerar(sel, r.areas) }];
  return [...new Set(sel.map(setorDe))].map(s => { const ar = String(r.areasSetor[s] || '').trim() ? r.areasSetor[s] : r.areas; return { setor: s, areas: ar, g: gerar(sel.filter(p => setorDe(p) === s), ar) }; });
}

const tabela = (cols, linhas) => `<div class="card eq-scroll"><table class="eq-tab eq-esc"><thead><tr>${cols.map(c => `<th>${h.esc(c)}</th>`).join('')}</tr></thead>
  <tbody>${linhas.map(l => `<tr>${l.map((c, i) => i ? `<td class="eq-c">${h.esc(c)}</td>` : `<th scope="row">${h.esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// Entrada, saída para o intervalo, retorno e saída: o mesmo conjunto serve para o horário padrão e para cada dia da lista
const ROT = [['ini', 'Entrada'], ['fim', 'Saída p/ intervalo'], ['ib', 'Retorno'], ['fb', 'Saída']];
function horariosHtml(r, o, t, attr, alvo) {
  const f = CAMPOS[t], min = minTurma(o, t), meta = metaDe(r, o);
  const interv = o[f.ib] && C.minutos(o[f.ib]) > C.minutos(o[f.fim]) ? C.minutos(o[f.ib]) - C.minutos(o[f.fim]) : 0;
  return `${r.dividir ? `<span class="esc-av-t">Turma ${t}</span>` : ''}${ROT.map(([k, rot]) => `<label>${rot} <input type="time" class="eq-data" value="${h.esc(o[f[k]] || '')}" ${attr(f[k])}></label>`).join('')}
    ${min ? `<span class="esc-av-horas">${C.fmtHoras(min)}${interv ? ` · intervalo ${C.fmtHoras(interv)}` : ''}</span>` : '<span class="esc-av-horas erro">revise os horários</span>'}
    ${min && meta && min < meta ? `<span class="esc-av-falta">faltam ${C.fmtHoras(meta - min)} para ${fmtMeta(meta)}h</span><button type="button" class="btn sm" data-act="avCompletar" data-t="${t}" data-i="${alvo}">Completar ${fmtMeta(meta)}h</button>` : ''}`;
}

// calendário do mês: toque em um dia para marcar/desmarcar; "Semana" marca a semana inteira (nos dias da semana escolhidos)
function calendario(r) {
  const mes = /^\d{4}-\d{2}$/.test(r.cal || '') ? r.cal : h.hoje().slice(0, 7), [y, m] = mes.split('-').map(Number);
  const fimMes = `${mes}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`, marcados = new Set(r.dias.map(d => d.d)), hoje = h.hoje();
  let linhas = '';
  for (let seg = C.segundaDe(`${mes}-01`); seg <= fimMes; seg = C.addDias(seg, 7)) {
    const dias = Array.from({ length: 7 }, (_, i) => C.addDias(seg, i));
    linhas += `<button type="button" class="btn sm esc-av-semana" data-act="avSemCal" data-d="${seg}" title="Marcar ou desmarcar a semana de ${curto(seg)} a ${curto(dias[6])}">Semana</button>`
      + dias.map(d => `<button type="button" class="esc-av-cel ${marcados.has(d) ? 'on' : ''} ${d.slice(0, 7) !== mes ? 'fora' : ''} ${d === hoje ? 'hoje' : ''}" data-act="avDiaCal" data-d="${d}" aria-pressed="${marcados.has(d)}" aria-label="${nomeDia(d)}, ${br(d)}">${+d.slice(8)}</button>`).join('');
  }
  return `<div class="esc-av-cal"><div class="mes eq-dia"><button type="button" data-act="avMes" data-n="-1" aria-label="Mês anterior">${h.ic('esq')}</button><span class="lbl">${MESES[m - 1]} de ${y}</span><button type="button" data-act="avMes" data-n="1" aria-label="Próximo mês">${h.ic('dir')}</button></div>
    <div class="esc-av-grade"><span></span>${SEMANA.map(([, t]) => `<b>${t.slice(0, 3)}</b>`).join('')}${linhas}</div>
    <p class="muted eq-resumo">Toque em um dia para escolher. Toque em "Semana" para escolher a semana inteira.</p></div>`;
}

function blocoPessoas(r) {
  const a = A(), setores = [...new Set(a.pessoas.map(setorDe))];
  const pessoa = p => `<div class="esc-av-pp"><label class="esc-av-p"><input type="checkbox" data-change="avPessoa" data-id="${h.esc(p.id)}" ${marcada(r, p) ? 'checked' : ''}> ${h.esc(p.nome)}${p.vaga ? ' <small>(vaga)</small>' : ''}</label>
      ${r.dividir && marcada(r, p) ? `<select class="eq-data esc-av-sel" data-change="avTurma" data-id="${h.esc(p.id)}" aria-label="Turma de ${h.esc(p.nome)}"><option value="" ${!r.turma[p.id] ? 'selected' : ''}>Automática</option><option value="1" ${r.turma[p.id] === '1' ? 'selected' : ''}>Turma 1</option><option value="2" ${r.turma[p.id] === '2' ? 'selected' : ''}>Turma 2</option></select>` : ''}</div>`;
  const lista = setores.length > 1
    ? setores.map(s => { const ps = a.pessoas.filter(p => setorDe(p) === s), n = ps.filter(p => marcada(r, p)).length;
      return `<div class="esc-av-setor"><h4 class="esc-av-dia-t">${h.esc(s)} <small class="muted">${n} de ${ps.length} marcados</small></h4>
        <div class="esc-av-linha"><button type="button" class="btn sm" data-act="avSetor" data-s="${h.esc(s)}" data-v="1">Marcar o setor</button><button type="button" class="btn sm" data-act="avSetor" data-s="${h.esc(s)}" data-v="0">Desmarcar o setor</button></div>
        <div class="esc-av-pessoas">${ps.map(pessoa).join('')}</div></div>`; }).join('')
    : `<div class="esc-av-pessoas">${a.pessoas.map(pessoa).join('')}</div>`;
  return `<div class="card esc-av-sec"><h3>Quem entra na escala</h3>
    ${setores.length > 1 ? `<label class="esc-av-p esc-av-dividir"><input type="checkbox" data-change="avPorSetor" ${r.porSetor ? 'checked' : ''}> Criar uma escala para cada setor ao mesmo tempo (cada setor com as suas pessoas e as suas áreas)</label>` : ''}
    ${r.dividir ? '<p class="muted eq-resumo">Deixe em "Automática" para o app dividir a equipe em duas turmas com o mesmo número de pessoas, ou fixe a turma de quem precisa.</p>' : ''}
    ${lista}
    <div class="esc-av-linha"><button type="button" class="btn sm" data-act="avTodos" data-v="1">Marcar todos</button><button type="button" class="btn sm" data-act="avTodos" data-v="0">Desmarcar todos</button></div></div>`;
}

function blocoRegras(r) {
  const setores = r.porSetor ? [...new Set(A().pessoas.filter(p => marcada(r, p)).map(setorDe))] : [];
  return `<div class="card esc-av-sec"><h3>Áreas e distribuição</h3>
    <label class="f"><span>${setores.length ? 'Áreas ou serviços gerais (usadas pelos setores sem lista própria)' : 'Áreas ou serviços (um por linha)'}</span><textarea rows="4" maxlength="1600" data-change="avAreas" placeholder="Térreo&#10;1º pavimento&#10;2º pavimento&#10;3º pavimento&#10;Área de esportes">${h.esc(r.areas)}</textarea></label>
    ${setores.map(s => `<label class="f"><span>Áreas de ${h.esc(s)} (um por linha)</span><textarea rows="3" maxlength="1600" data-change="avAreasSetor" data-s="${h.esc(s)}">${h.esc(r.areasSetor[s] || '')}</textarea></label>`).join('')}
    <div class="esc-av-linha"><label>Distribuição <select class="eq-data" data-change="avModo"><option value="rodizio" ${r.modo === 'rodizio' ? 'selected' : ''}>Rodízio: a área muda a cada dia</option><option value="fixo" ${r.modo === 'fixo' ? 'selected' : ''}>Fixa: cada pessoa fica na mesma área</option></select></label>
      <label class="esc-av-p"><input type="checkbox" data-change="avPular" ${r.pular ? 'checked' : ''}> Não escalar quem está de folga naquele dia</label></div></div>`;
}

function blocoPrevia(r, g, acoes = true, titulo = 'Prévia da escala') {
  if (!g.dias.length) return `<div class="card">${h.vazio('A prévia aparece aqui', r.dividir ? 'Adicione ao menos um dia com os dois horários válidos e marque as pessoas.' : 'Adicione ao menos um dia com horário válido e marque as pessoas.')}</div>`;
  const totalMin = g.totais.reduce((s, t) => s + t.min, 0);
  const porDia = g.dias.map(d => {
    const n1 = d.itens.filter(i => i.turma === 1).length, n2 = d.itens.length - n1;
    return `<h4 class="esc-av-dia-t">${h.esc(nomeDia(d.d))}, ${curto(d.d)}: ${h.esc(diaTit(d))}, ${h.esc(horasDia(d))}${dividido(d) ? ` · ${n1} + ${n2} pessoas` : ''}</h4>
    ${d.itens.length ? tabela(['Pessoa', 'Horário', 'Horas', 'Serviço / área'], d.itens.map(it => [it.nome + (it.funcao ? ` · ${it.funcao}` : ''), celHorario(d, it), C.fmtHoras(it.min), it.area || 'sem área definida']))
      : `<div class="card">${h.vazio('Ninguém escalado neste dia', 'Todas as pessoas marcadas estão de folga. Desmarque a opção de folga ou escolha outro dia.')}</div>`}
    ${d.fora.length ? `<p class="muted eq-resumo"><b>Fora por folga:</b> ${d.fora.map(f => `${h.esc(f.nome)} (${h.esc(f.motivo)})`).join('; ')}</p>` : ''}`;
  }).join('');
  return `<div class="esc-av-prev"><h3>${h.esc(titulo)}</h3>
    <p class="muted eq-resumo">${g.dias.length} dia${g.dias.length > 1 ? 's' : ''} · ${g.totais.length} pessoa${g.totais.length === 1 ? '' : 's'} · ${C.fmtHoras(totalMin)} no total</p>
    ${porDia}
    <h4 class="esc-av-dia-t">Horas de cada pessoa</h4>
    ${tabela(['Pessoa', 'Dias', 'Total de horas'], g.totais.map(t => [t.nome, String(t.dias), C.fmtHoras(t.min)]))}
    ${g.metaAv.length ? `<div class="card esc-av-aviso"><b>Abaixo da meta de horas por dia</b><ul>${g.metaAv.map(x => `<li>${h.esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${g.avisos.length ? `<div class="card esc-av-aviso"><b>Atenção ao teto de 42h</b><ul>${g.avisos.map(x => `<li>${h.esc(x)}</li>`).join('')}</ul></div>` : ''}
    ${acoes ? acoesPrevia(false) : ''}</div>`;
}
const acoesPrevia = multi => `<div class="esc-av-linha"><button type="button" class="btn primary" data-act="avSalvar">${multi ? 'Aplicar as escalas de todos os setores' : rascunho().editId ? 'Salvar nova versão' : 'Aplicar escala'}</button><button type="button" class="btn" data-act="avLimpar">Limpar</button></div>
    <p class="muted eq-resumo">PDF desta prévia, gerado no próprio aparelho (sem internet e sem custo), com letra grande:</p>
    <div class="esc-av-linha">${botoes('avprev')}</div>`;
function previaTudo(r, gs) {
  if (!r.porSetor || !gs.length) return blocoPrevia(r, (gs[0] || { g: gerar([], r.areas) }).g);
  if (!gs.some(x => x.g.dias.length)) return blocoPrevia(r, gs[0].g);
  return gs.map(x => blocoPrevia(r, x.g, false, `Prévia: ${x.setor}`)).join('') + `<div class="esc-av-prev">${acoesPrevia(true)}</div>`;
}


const quando = t => new Date(t || 0).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const periodo = dias => { const d0 = dias[0]?.d, d1 = dias[dias.length - 1]?.d; return d0 ? (d0 === d1 ? br(d0) : `${br(d0)} a ${br(d1)}`) : ''; };

// ---------- passo a passo ----------
function resumoPassos(r, gs) {
  const sel = A().pessoas.filter(p => marcada(r, p)), nSet = new Set(sel.map(setorDe)).size, base = minTurma(r.pad, 1);
  const total = gs.reduce((t, x) => t + x.g.totais.reduce((s, y) => s + y.min, 0), 0);
  return [
    `${r.dividir ? 'duas turmas · ' : ''}${base ? C.fmtHoras(base) : 'revisar'}${r.sab !== 'igual' ? ` · sábado ${r.sab}h` : ''}`,
    r.dias.length ? plural(r.dias.length, 'dia', 'dias') : 'nenhum dia',
    sel.length ? `${plural(sel.length, 'pessoa', 'pessoas')}${r.porSetor ? ` · ${plural(nSet, 'setor', 'setores')}` : ''}` : 'ninguém',
    total ? `${C.fmtHoras(total)} no total` : 'conferir',
  ];
}
function passosHtml(r, gs) {
  const res = resumoPassos(r, gs), nomes = ['Nome e horário', 'Dias', 'Equipe', 'Revisar'];
  return `<ol class="esc-av-passos">${nomes.map((n, i) => `<li><button type="button" class="${r.passo === i + 1 ? 'on' : ''} ${r.passo > i + 1 ? 'ok' : ''}" data-act="avPasso" data-n="${i + 1}" aria-current="${r.passo === i + 1 ? 'step' : 'false'}"><span class="n">${r.passo > i + 1 ? '✓' : i + 1}</span><b>${n}</b><small>${h.esc(res[i])}</small></button></li>`).join('')}</ol>`;
}
const navHtml = r => `<div class="esc-av-nav">${r.passo > 1 ? '<button type="button" class="btn" data-act="avVoltar">Voltar</button>' : '<span></span>'}${r.passo < 4 ? '<button type="button" class="btn primary" data-act="avAvancar">Continuar</button>' : ''}</div>`;

function passoHorario(r) {
  const attr = f => `data-change="avPad" data-f="${f}"`;
  return `<div class="card esc-av-sec"><label class="f"><span>Nome da escala</span><input class="eq-area" maxlength="60" value="${h.esc(r.nome)}" data-change="avNome" placeholder="Ex.: Sábado de limpeza geral, Mutirão de dezembro"></label>
      <p class="muted eq-resumo">O nome aparece no histórico, no PDF e na mensagem para a equipe.</p></div>
    <div class="card esc-av-sec"><h3>Horário padrão</h3>
      <p class="muted eq-resumo">Vale para todos os dias que você escolher no próximo passo. Depois dá para ajustar um dia específico.</p>
      <div class="esc-av-dia">${horariosHtml(r, r.pad, 1, attr, 'pad')}${r.dividir ? `<span class="esc-av-quebra"></span>${horariosHtml(r, r.pad, 2, attr, 'pad')}` : ''}
        <label>Meta por dia (h) <input type="number" min="0" max="24" step="0.5" class="eq-data esc-av-num" value="${+r.meta || 0}" data-change="avMeta"></label></div>
      <label class="esc-av-p esc-av-dividir"><input type="checkbox" data-change="avDividir" ${r.dividir ? 'checked' : ''}> Dividir a equipe em duas turmas com horários diferentes</label>
      ${r.dividir ? `<label class="esc-av-p"><input type="checkbox" data-change="avTrocar" ${r.trocar ? 'checked' : ''}> Trocar os horários das turmas de um dia para o outro</label>` : ''}</div>
    <div class="card esc-av-sec"><h3>Sábados</h3>
      <p class="muted eq-resumo">Escolha como fica o horário dos sábados desta escala.</p>
      <div class="seg" role="group" aria-label="Horário dos sábados">${[['igual', 'Igual aos outros dias'], ['4', 'Sábado de 4 horas'], ['8', 'Sábado de 8 horas']].map(([k, t]) => `<button type="button" class="${r.sab === k ? 'on' : ''}" data-act="avSabSet" data-v="${k}" aria-pressed="${r.sab === k}">${t}</button>`).join('')}</div>
      <p class="muted eq-resumo">${{ igual: 'O sábado usa o mesmo horário dos outros dias.', 4: 'Um período só, começando na entrada padrão e durando 4 horas (sem intervalo).', 8: 'Dois períodos de 4 horas, com 1 hora de intervalo no meio.' }[r.sab]}</p></div>`;
}

function passoDias(r) {
  const linhas = r.dias.map((d, i) => {
    const attr = f => `data-change="avDia" data-i="${i}" data-f="${f}"`, aberto = !!r.ajusta[d.d];
    const horas = dividido(d) ? `turma 1 ${C.fmtHoras(minTurma(d, 1))} · turma 2 ${C.fmtHoras(minTurma(d, 2))}` : C.fmtHoras(minTurma(d, 1));
    return `<div class="esc-av-diarow"><div class="esc-av-diaresumo"><b>${h.esc(nomeDia(d.d).slice(0, 3))} ${curto(d.d)}</b><span>${h.esc(diaTit(d))}</span><small class="muted">${h.esc(horas)}</small></div>
      <div class="esc-av-linha"><button type="button" class="btn sm" data-act="avAjusta" data-d="${d.d}" aria-expanded="${aberto}">${aberto ? 'Fechar' : 'Ajustar horário'}</button><button type="button" class="btn sm" data-act="avRemDia" data-i="${i}" aria-label="Remover ${h.esc(curto(d.d))}">Remover</button></div>
      ${aberto ? `<div class="esc-av-dia">${horariosHtml(r, d, 1, attr, i)}${r.dividir ? `<span class="esc-av-quebra"></span>${horariosHtml(r, d, 2, attr, i)}` : ''}</div>` : ''}</div>`;
  }).join('');
  return `<div class="card esc-av-sec"><h3>Escolha os dias</h3>
      <div class="esc-av-novo">${calendario(r)}
      <fieldset class="esc-av-sem"><legend>Dias da semana que o botão "Semana" e o período incluem</legend>${SEMANA.map(([k, t]) => `<label class="esc-av-p"><input type="checkbox" data-change="avSemDia" data-k="${k}" ${r.sem.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}
        <span class="esc-av-linha"><button type="button" class="btn sm" data-act="avSem" data-p="util">Segunda a sexta</button><button type="button" class="btn sm" data-act="avSem" data-p="fim">Sábado e domingo</button><button type="button" class="btn sm" data-act="avSem" data-p="todos">Todos</button></span></fieldset>
      <details class="esc-av-per"><summary>Ou adicione um período de datas</summary><div class="esc-av-dia">
        <label>De <input type="date" class="eq-data" data-f="de" value="${h.hoje()}"></label><label>Até <input type="date" class="eq-data" data-f="ate"></label>
        <button type="button" class="btn sm" data-act="avAddDia">Adicionar período</button></div></details></div></div>
    <div class="card esc-av-sec"><h3>Dias escolhidos <small class="muted">${r.dias.length}</small></h3>
      ${linhas || '<p class="muted">Nenhum dia ainda. Toque nos dias do calendário acima.</p>'}</div>`;
}

function passoEquipe(r) {
  return `${blocoPessoas(r)}${blocoRegras(r)}`;
}

function passoRevisar(r, gs) {
  const fora = gs.reduce((n, x) => n + x.g.dias.reduce((t, d) => t + d.fora.length, 0), 0);
  const aviso = fora ? `<div class="card esc-av-aviso"><b>${plural(fora, 'folga deixou alguém', 'folgas deixaram gente')} de fora</b>
      <p class="muted eq-resumo">Quem está de folga (ou fora do plantão de sábado) não entra na escala. Para um mutirão ou um sábado extra, escale todos mesmo assim.</p>
      <button type="button" class="btn sm" data-act="avIncluirFolgas">Escalar todos, mesmo de folga</button></div>` : '';
  return `${aviso}${previaTudo(r, gs)}`;
}

// ---------- histórico ----------
function blocoHistorico(r) {
  const lista = Object.values(AV()).sort((x, y) => (y.atualizado || y.criado || 0) - (x.atualizado || x.criado || 0));
  if (!lista.length) return `<div class="card">${h.vazio('Nenhuma escala guardada ainda', 'Quando você aplicar uma escala ela fica aqui, com o histórico de cada mudança.')}<div class="esc-av-linha"><button type="button" class="btn primary" data-act="avAba" data-v="nova">Criar a primeira escala</button></div></div>`;
  return `<div class="esc-av-hist">${lista.map(e => {
    const tot = C.totaisAvulsa(e.dias), min = tot.reduce((s, t) => s + t.min, 0), aberto = r.verHist === e.id, v = e.ver || 1;
    const log = (e.hist || [{ t: e.criado, txt: 'Criada (antes do histórico)' }]).slice().reverse();
    return `<article class="card esc-av-salva"><header><div><b>${h.esc(e.nome)}</b>${e.setor ? ` <span class="chip">${h.esc(e.setor)}</span>` : ''}<span class="chip pago">Aplicada</span>${v > 1 ? ` <span class="chip">versão ${v}</span>` : ''}</div>
        <small class="muted">${h.esc(periodo(e.dias))} · ${plural(e.dias.length, 'dia', 'dias')} · ${plural(tot.length, 'pessoa', 'pessoas')}${e.dias.some(dividido) ? ' · 2 turmas' : ''} · ${C.fmtHoras(min)} no total · atualizada em ${quando(e.atualizado || e.criado)}</small></header>
      <div class="esc-av-linha">${botoes(`avulsa:${e.id}`)}</div>
      <div class="esc-av-linha"><button type="button" class="btn sm" data-act="avVer" data-id="${h.esc(e.id)}" aria-expanded="${aberto}">${aberto ? 'Esconder detalhes' : 'Ver detalhes e histórico'}</button>
        <button type="button" class="btn sm" data-act="avEditar" data-id="${h.esc(e.id)}">Editar</button><button type="button" class="btn sm" data-act="avDuplicar" data-id="${h.esc(e.id)}">Usar de novo em outros dias</button>
        <button type="button" class="btn sm danger" data-act="avExcluir" data-id="${h.esc(e.id)}">Excluir</button></div>
      ${aberto ? `<div class="esc-av-det"><h4 class="esc-av-dia-t">Histórico</h4><ol class="esc-av-log">${log.map(x => `<li><time>${quando(x.t)}</time><span>${h.esc(x.txt)}</span></li>`).join('')}</ol>
        <h4 class="esc-av-dia-t">Dias</h4>${tabela(['Dia', 'Horário', 'Pessoas'], e.dias.map(d => [`${nomeDia(d.d)}, ${curto(d.d)}`, diaTit(d), String(d.itens.length)]))}
        <h4 class="esc-av-dia-t">Horas de cada pessoa</h4>${tabela(['Pessoa', 'Dias', 'Total de horas'], tot.map(t => [t.nome, String(t.dias), C.fmtHoras(t.min)]))}</div>` : ''}</article>`;
  }).join('')}</div>`;
}

export function vAvulsa() {
  const r = rascunho(), gs = gerarTudo(), n = Object.keys(AV()).length;
  const abas = `<div class="seg esc-av-abas" role="group" aria-label="Escala avulsa"><button type="button" class="${r.aba === 'nova' ? 'on' : ''}" data-act="avAba" data-v="nova">${r.editId ? 'Editando escala' : 'Nova escala'}</button><button type="button" class="${r.aba === 'hist' ? 'on' : ''}" data-act="avAba" data-v="hist">Histórico${n ? ` (${n})` : ''}</button></div>`;
  if (r.aba === 'hist') return `<div class="esc-av">${abas}${blocoHistorico(r)}</div>`;
  const corpo = [passoHorario, passoDias, passoEquipe][r.passo - 1];
  return `<div class="esc-av">${abas}${r.editId ? '<p class="muted eq-resumo esc-av-edit">Você está editando uma escala já aplicada. Ao salvar, o histórico registra uma nova versão.</p>' : ''}${passosHtml(r, gs)}
    ${r.passo === 4 ? passoRevisar(r, gs) : corpo(r)}${navHtml(r)}</div>`;
}

// documento para imprimir / PDF / WhatsApp / e-mail (letra grande e título de cada dia claro, para leitura fácil)
function docDe(e) {
  const tot = C.totaisAvulsa(e.dias), min = tot.reduce((s, t) => s + t.min, 0);
  const secoes = e.dias.map(d => ({ titulo: `${nomeDia(d.d)}, ${br(d.d)} · ${diaTit(d)} · ${horasDia(d)}`,
    cols: ['Pessoa', 'Função', 'Horário', 'Horas', 'Serviço / área', 'Ciente'], larg: [20, 14, 25, 8, 25, 8],
    linhas: d.itens.map(it => [it.nome, it.funcao || '', celHorario(d, it), C.fmtHoras(it.min), it.area || '', '[    ]']) }));
  secoes.push({ titulo: 'Horas de cada pessoa', cols: ['Pessoa', 'Dias', 'Total de horas'], larg: [50, 20, 30], linhas: tot.map(t => [t.nome, String(t.dias), C.fmtHoras(t.min)]) });
  const d0 = e.dias[0]?.d, d1 = e.dias[e.dias.length - 1]?.d, duas = e.dias.some(dividido);
  const linhaZap = it => `• ${it.nome} — ${C.fmtHoras(it.min)}${it.area ? ` — ${it.area}` : ''}`;
  const zapDia = d => [`*${nomeDia(d.d)} ${curto(d.d)}${dividido(d) ? '' : ` · ${horarioTxt(d)}`}*`,
    ...(dividido(d) ? [1, 2].flatMap(t => { const its = d.itens.filter(i => i.turma === t); return its.length ? [`_Turma ${t} · ${turmaTxt(d, t)}_`, ...its.map(linhaZap)] : []; }) : d.itens.map(linhaZap)), ''];
  return { titulo: 'Escala avulsa', nome: e.nome, grande: true, sub: `${d0 ? (d0 === d1 ? br(d0) : `${br(d0)} a ${br(d1)}`) : ''}${duas ? ' · duas turmas' : ''}`,
    info: [`${tot.length} pessoa${tot.length === 1 ? '' : 's'} · ${C.fmtHoras(min)} no total`],
    secoes, obs: '', ass: ['Supervisão', 'Coordenação'], arq: `Escala avulsa ${e.nome} ${d0 || ''}`.trim(),
    texto: [`*ESCALA — ${e.nome.toUpperCase()}*`, 'Equipe de apoio · Colégio Vita', '', ...e.dias.flatMap(zapDia),
      '*Horas de cada pessoa*', ...tot.map(t => `• ${t.nome}: ${C.fmtHoras(t.min)} em ${t.dias} dia${t.dias > 1 ? 's' : ''}`), '', 'Responda *OK* para confirmar que viu a escala.'].join('\n') };
}
export const docAvulsa = id => { const e = AV()[id]; return e ? docDe(e) : null; };
// PDF da prévia, antes de aplicar
export function docPrevia() {
  const r = rascunho(), base = clip(r.nome, 60) || 'Prévia da escala';
  const docs = gerarTudo().map(x => ({ setor: x.setor, dias: x.g.dias.filter(d => d.itens.length) })).filter(x => x.dias.length)
    .map(x => ({ setor: x.setor, d: docDe({ nome: r.porSetor ? clip(`${base} · ${x.setor}`, 60) : base, dias: x.dias }) }));
  if (!docs.length) return null;
  if (docs.length === 1) return docs[0].d;
  // vários setores: um PDF só, com as seções de cada setor identificadas pelo nome do setor
  const d0 = docs[0].d;
  return { ...d0, nome: base, secoes: docs.flatMap(x => x.d.secoes.map(sc => ({ ...sc, titulo: `${x.setor} · ${sc.titulo}` }))),
    info: [`${docs.length} setores · ${docs.map(x => x.setor).join(', ')}`], arq: `Escala avulsa ${base} setores`,
    texto: docs.map(x => x.d.texto).join('\n\n') };
}

// horário padrão válido (com a turma 2, quando as duas escalas estão ligadas); mostra aviso e devolve null se não estiver
function horarioPadrao(r) {
  const p = r.pad, aviso = 'Horário padrão inválido: confira entrada, saída para o intervalo, retorno e saída (cada horário depois do anterior). Para um dia sem intervalo, deixe Retorno e Saída em branco.';
  if (!C.minutosAvulso(p.ini, p.fim, 0, p.ib, p.fb)) { h.toast(aviso); return null; }
  const base = { ini: C.hora(p.ini), fim: C.hora(p.fim), pausa: 0, ...(p.ib || p.fb ? { ib: C.hora(p.ib), fb: C.hora(p.fb) } : {}) };
  if (r.dividir) {
    if (!C.minutosAvulso(p.ini2, p.fim2, 0, p.ib2, p.fb2)) { h.toast('Turma 2: ' + aviso); return null; }
    Object.assign(base, { ini2: C.hora(p.ini2), fim2: C.hora(p.fim2), pausa2: 0, ...(p.ib2 || p.fb2 ? { ib2: C.hora(p.ib2), fb2: C.hora(p.fb2) } : {}) });
  }
  return base;
}
function incluir(r, datas, base) {
  const tem = new Set(r.dias.map(d => d.d));
  let n = 0;
  for (const d of datas) { if (tem.has(d) || r.dias.length >= C.MAX_DIAS_AV) continue; r.dias.push({ d, ...(ehSab(d) ? sabadoBase(base, r.sab) : base) }); tem.add(d); n++; }
  r.dias.sort((x, y) => x.d.localeCompare(y.d));
  return n;
}


// valida o passo antes de avançar (mostra o motivo e não deixa seguir se faltar algo)
function passoOk(r, de, para) {
  if (de <= 1 && para >= 2 && !horarioPadrao(r)) return false;
  if (de <= 2 && para >= 3 && !r.dias.length) { h.toast('Escolha ao menos um dia no calendário.'); return false; }
  if (de <= 3 && para >= 4 && !A().pessoas.some(p => marcada(r, p))) { h.toast('Marque ao menos uma pessoa.'); return false; }
  return true;
}
// abre uma escala guardada no passo a passo: editar (mesma escala, nova versão) ou usar de novo (cópia sem dias)
function carregar(id, editar) {
  const e = AV()[id]; if (!e) return;
  const c = e.cfg || {}, ids = [...new Set(e.dias.flatMap(d => d.itens.map(i => i.id)))];
  const p0 = e.dias[0] || {};
  h.ui.eq.av = null; const r = rascunho();
  Object.assign(r, { aba: 'nova', passo: editar ? 4 : 1, editId: editar ? id : '', nome: editar ? e.nome : clip(`${e.nome} (cópia)`, 60), modo: e.modo || 'rodizio',
    dias: editar ? e.dias.map(d => ({ ...d })) : [], meta: c.meta ?? 8, sab: c.sab || 'igual', dividir: c.dividir ?? e.dias.some(dividido), trocar: !!c.trocar, pular: c.pular ?? true,
    areas: c.areas || '', turma: { ...(c.turma || {}) }, sel: c.sel !== undefined ? c.sel : ids, porSetor: false });
  r.pad = c.pad ? { ...r.pad, ...c.pad } : { ...r.pad, ...Object.fromEntries(['ini', 'fim', 'ib', 'fb', 'ini2', 'fim2', 'ib2', 'fb2'].map(k => [k, p0[k] || r.pad[k]])) };
  h.render(); h.toast(editar ? 'Editando: mexa no que precisar e salve como nova versão.' : 'Copiada sem os dias: escolha as novas datas.');
}

export const avActs = {
  avAddDia: el => {
    const caixa = el.closest('.esc-av-novo'), r = rascunho(), de = caixa.querySelector('[data-f=de]')?.value, ate = caixa.querySelector('[data-f=ate]')?.value || de;
    if (!DATA_OK.test(de) || !DATA_OK.test(ate) || ate < de) return h.toast('Escolha a data inicial e uma data final igual ou depois dela.');
    const base = horarioPadrao(r); if (!base) return;
    const datas = []; for (let d = de; d <= ate && datas.length < 400; d = C.addDias(d, 1)) if (r.sem.includes(C.DIAS[C.dow(d)])) datas.push(d);
    const n = incluir(r, datas, base);
    h.toast(n ? `${n} dia${n > 1 ? 's' : ''} adicionado${n > 1 ? 's' : ''}` : 'Nenhum dia novo: já estão na lista ou não caem nos dias da semana marcados'); h.render();
  },
  avDiaCal: el => {
    const r = rascunho(), d = el.dataset.d, i = r.dias.findIndex(x => x.d === d);
    if (!DATA_OK.test(d)) return;
    if (i >= 0) r.dias.splice(i, 1); else { const base = horarioPadrao(r); if (!base || !incluir(r, [d], base)) return; }
    h.render();
  },
  avSemCal: el => {
    const r = rascunho(), seg = el.dataset.d; if (!DATA_OK.test(seg)) return;
    const datas = Array.from({ length: 7 }, (_, i) => C.addDias(seg, i)).filter(d => r.sem.includes(C.DIAS[C.dow(d)]));
    if (!datas.length) return h.toast('Marque ao menos um dia da semana.');
    if (datas.every(d => r.dias.some(x => x.d === d))) r.dias = r.dias.filter(x => !datas.includes(x.d));   // semana já marcada: desmarca
    else { const base = horarioPadrao(r); if (!base) return; incluir(r, datas, base); }
    h.render();
  },
  avMes: el => { const r = rascunho(), [y, m] = (r.cal || h.hoje().slice(0, 7)).split('-').map(Number), n = +el.dataset.n || 0, d = new Date(y, m - 1 + n, 1); r.cal = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; h.render(); },
  avSem: el => {
    const alvo = { util: ['seg', 'ter', 'qua', 'qui', 'sex'], fim: ['sab', 'dom'], todos: SEMANA.map(([k]) => k) }[el.dataset.p] || [];
    rascunho().sem = alvo; h.render();
  },
  avCompletar: el => {
    const r = rascunho(), t = el.dataset.t === '2' ? 2 : 1, alvo = el.dataset.i === 'pad' ? r.pad : r.dias[+el.dataset.i];
    if (alvo && completar(alvo, t, metaDe(r, alvo))) h.render();
  },
  avRemDia: el => { const r = rascunho(), i = +el.dataset.i; if (i >= 0 && i < r.dias.length) { r.dias.splice(i, 1); h.render(); } },
  avSetor: el => {
    const r = rascunho(), a = A(), ids = a.pessoas.filter(p => setorDe(p) === el.dataset.s).map(p => p.id), todos = a.pessoas.map(p => p.id);
    const atual = new Set(r.sel === null ? todos : r.sel), marcar = el.dataset.v === '1';
    for (const id of ids) { if (marcar) atual.add(id); else atual.delete(id); }
    r.sel = atual.size === todos.length ? null : [...atual]; h.render();
  },
  avTodos: el => { rascunho().sel = el.dataset.v === '1' ? null : []; h.render(); },
  avLimpar: () => { h.ui.eq.av = null; h.render(); },
  avSalvar: () => {
    const r = rascunho(), gs = gerarTudo().map(x => ({ setor: x.setor, dias: x.g.dias.filter(d => d.itens.length) })).filter(x => x.dias.length);
    if (!gs.length) return h.toast('Nenhuma pessoa escalada: marque pessoas ou escolha outros dias.');
    const ed = r.editId && AV()[r.editId] ? AV()[r.editId] : null;
    if (!ed && Object.keys(AV()).length + gs.length > C.MAX_AVULSAS) return h.toast(`Máximo de ${C.MAX_AVULSAS} escalas salvas: exclua alguma antes.`);
    const base = clip(r.nome, 60), agora = Date.now(), sel = r.sel === null ? null : r.sel.slice(0, 200);
    const cfg = { pad: { ...r.pad }, meta: +r.meta || 0, sab: r.sab, dividir: !!r.dividir, trocar: !!r.trocar, pular: !!r.pular, areas: clip(r.areas, 1600), turma: { ...r.turma }, sel };
    const monta = (id, nome, setor, dias, antes) => {
      const n = (dias || []).length, pessoas = new Set(dias.flatMap(d => d.itens.map(i => i.id))).size;
      const txt = antes ? `Editada: ${plural(n, 'dia', 'dias')}, ${plural(pessoas, 'pessoa', 'pessoas')}` : `Criada: ${plural(n, 'dia', 'dias')}, ${plural(pessoas, 'pessoa', 'pessoas')}${setor ? ` (setor ${setor})` : ''}`;
      return { id, nome, criado: antes?.criado || agora, atualizado: agora, ver: (antes?.ver || 1) + (antes ? 1 : 0), modo: r.modo, ...(setor ? { setor } : {}), cfg,
        hist: [...(antes?.hist || (antes ? [{ t: antes.criado, txt: 'Criada (antes do histórico)' }] : [])), { t: agora, txt }].slice(-30),
        dias: dias.map(d => ({ d: d.d, ini: d.ini, fim: d.fim, pausa: d.pausa, min: d.min, ...(d.ib ? { ib: d.ib, fb: d.fb } : {}), ...(dividido(d) ? { ini2: d.ini2, fim2: d.fim2, pausa2: d.pausa2, min2: d.min2, ...(d.ib2 ? { ib2: d.ib2, fb2: d.fb2 } : {}) } : {}),
          itens: d.itens.map(it => ({ id: clip(it.id, 40), nome: clip(it.nome, 60), funcao: clip(it.funcao, 60), area: clip(it.area, 80), turma: it.turma, ini: it.ini, fim: it.fim, pausa: it.pausa, ...(it.ib ? { ib: it.ib, fb: it.fb } : {}), min: it.min })) })) };
    };
    if (ed) { const g = gs[0]; AV()[ed.id] = monta(ed.id, clip(base || ed.nome, 60), ed.setor || '', g.dias, ed); }
    else for (const { setor, dias } of gs) { const id = uid(); AV()[id] = monta(id, clip(r.porSetor ? `${base || `Escala de ${br(dias[0].d)}`} · ${setor}` : base || `Escala de ${br(dias[0].d)}`, 60), r.porSetor ? setor : '', dias, null); }
    h.ui.eq.av = null; rascunho().aba = 'hist'; save(); h.render();
    h.toast(ed ? 'Nova versão salva no histórico.' : gs.length > 1 ? `${gs.length} escalas aplicadas (uma por setor). Veja no Histórico.` : 'Escala aplicada e guardada no Histórico.');
  },
  avAba: el => { rascunho().aba = el.dataset.v === 'hist' ? 'hist' : 'nova'; h.render(); },
  avPasso: el => { const r = rascunho(), n = Math.min(Math.max(+el.dataset.n || 1, 1), 4); if (n <= r.passo || passoOk(r, r.passo, n)) { r.passo = n; h.render(); } },
  avAvancar: () => { const r = rascunho(); if (passoOk(r, r.passo, r.passo + 1)) { r.passo = Math.min(r.passo + 1, 4); h.render(); } },
  avVoltar: () => { const r = rascunho(); r.passo = Math.max(r.passo - 1, 1); h.render(); },
  avSabSet: el => avChanges.avSab({ value: el.dataset.v }),
  avAjusta: el => { const r = rascunho(), d = el.dataset.d; if (r.ajusta[d]) delete r.ajusta[d]; else r.ajusta[d] = 1; h.render(); },
  avIncluirFolgas: () => { rascunho().pular = false; h.render(); },
  avVer: el => { const r = rascunho(); r.verHist = r.verHist === el.dataset.id ? '' : el.dataset.id; h.render(); },
  avEditar: el => carregar(el.dataset.id, true),
  avDuplicar: el => carregar(el.dataset.id, false),
  avExcluir: el => {
    const e = AV()[el.dataset.id]; if (!e) return;
    if (!confirm(`Excluir a escala "${e.nome}"? Isso não pode ser desfeito.`)) return;
    delete AV()[e.id]; save(); h.render(); h.toast('Escala excluída');
  },
};

export const avChanges = {
  avPorSetor: t => { rascunho().porSetor = !!t.checked; h.render(); },
  avAreasSetor: t => { rascunho().areasSetor[String(t.dataset.s || '').slice(0, 60)] = String(t.value).slice(0, 1600); h.render(); },
  avSab: t => {   // muda também os sábados que já estão na lista (volta ao horário padrão e aplica o de sábado)
    const r = rascunho(); r.sab = ['4', '8'].includes(t.value) ? t.value : 'igual';
    const base = horarioPadrao(r); if (!base) { h.render(); return; }
    const novo = sabadoBase(base, r.sab);
    if (r.sab !== 'igual' && !sabadoOk(novo, r)) h.toast('Com essa entrada o sábado passa da meia-noite. Use uma entrada mais cedo.');
    for (const d of r.dias) if (ehSab(d.d)) { for (const k of CHAVES_HOR) delete d[k]; Object.assign(d, novo); }
    h.render();
  },
  avPad: t => {   // sem redesenhar a tela, para não perder o toque seguinte
    const r = rascunho(), f = t.dataset.f;
    if (['ini', 'fim', 'ini2', 'fim2'].includes(f)) r.pad[f] = C.hora(t.value) || r.pad[f];
    else if (['ib', 'fb', 'ib2', 'fb2'].includes(f)) r.pad[f] = C.hora(t.value);
  },
  avMeta: t => { rascunho().meta = Math.min(Math.max(+String(t.value).replace(',', '.') || 0, 0), 24); h.render(); },
  avSemDia: t => { const r = rascunho(), k = t.dataset.k, i = r.sem.indexOf(k); if (t.checked && i < 0) r.sem.push(k); else if (!t.checked && i >= 0) r.sem.splice(i, 1); },
  avNome: t => { rascunho().nome = clip(t.value, 60); },
  avAreas: t => { rascunho().areas = String(t.value).slice(0, 1600); h.render(); },
  avModo: t => { rascunho().modo = t.value === 'fixo' ? 'fixo' : 'rodizio'; h.render(); },
  avPular: t => { rascunho().pular = !!t.checked; h.render(); },
  avTrocar: t => { rascunho().trocar = !!t.checked; h.render(); },
  avDividir: t => {
    const r = rascunho(); r.dividir = !!t.checked;
    // turma 2 = horário da turma 1 deslocado em 2h; ajuste depois, se precisar
    if (r.dividir) for (const d of r.dias) if (!d.ini2) Object.assign(d, { ini2: addMin(d.ini, 120), fim2: addMin(d.fim, 120), pausa2: 0, ...(d.ib ? { ib2: addMin(d.ib, 120), fb2: addMin(d.fb, 120) } : {}) });
    h.render();
  },
  avTurma: t => { const r = rascunho(); if (t.value === '1' || t.value === '2') r.turma[t.dataset.id] = t.value; else delete r.turma[t.dataset.id]; h.render(); },
  avPessoa: t => {
    const r = rascunho(), todos = A().pessoas.map(p => p.id);
    const atual = new Set(r.sel === null ? todos : r.sel);
    if (t.checked) atual.add(t.dataset.id); else atual.delete(t.dataset.id);
    r.sel = atual.size === todos.length ? null : [...atual];
    h.render();
  },
  avDia: t => {
    const r = rascunho(), d = r.dias[+t.dataset.i], f = t.dataset.f; if (!d) return;
    if (['ini', 'fim', 'ini2', 'fim2'].includes(f)) d[f] = C.hora(t.value) || d[f];
    else if (['ib', 'fb', 'ib2', 'fb2'].includes(f)) { if (C.hora(t.value)) d[f] = C.hora(t.value); else delete d[f]; }   // vazio = sem 2º período
    h.render();
  },
};
