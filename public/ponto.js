// Aba "Ponto": ponto virtual da equipe (porteiros, inspetores, equipe de apoio). As batidas chegam do quiosque
// (celular fixo na portaria, quiosque.html) ou do QR Code que muda a cada 40 s (ponto.html). Aqui o gestor vê quem está na
// escola, o saldo de horas do mês (positivo ou negativo), a folha de cada pessoa, ajustes e o relatório mensal para o RH.
// A pontualidade do Destaque do Mês sai daqui. Tudo no Firestore em destaque/{dono}/ponto (plano gratuito).
import { cloud, nuvem, uid, state } from './store.js';
import { dsGet, dsCarregar, dsBase, carregarPonto, dsLimparPonto, dsSalvarCfg, dsSalvarAcesso } from './destaque.js';
import { limparTurno, horasMin, minutos } from './equipe-calc.js';
import { PT0, perfil, resumoMes, umDia, dasPessoa, temJornada, jornadaMin, diasDoMes, diaDe, horaDe, msDe, tm, hm, somaMes, fmtSaldo, fmtDur } from './ponto-calc.js';

let h;
export function initPonto(util) { h = util; }
const CATS = { porteiro: 'Porteiros', inspetor: 'Inspetores', apoio: 'Equipe de apoio' };
const DIAS_SEM = [['1', 'seg'], ['2', 'ter'], ['3', 'qua'], ['4', 'qui'], ['5', 'sex'], ['6', 'sáb'], ['0', 'dom']];
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const U = () => (h.ui.pt ??= { sub: 'hoje', mes: '', fp: '', pins: null });
const D = () => dsGet();
const cfgP = () => ({ ...PT0, ...(D().cfg.ponto || {}) });
const mesHoje = () => h.hoje().slice(0, 7);
const mesSel = () => U().mes || mesHoje();
const dd = iso => iso.slice(8) + '/' + iso.slice(5, 7);
const dow = iso => SEM[new Date(iso + 'T12:00:00Z').getUTCDay()];
const cls = m => (m > 0 ? 'pos' : m < 0 ? 'neg' : '');
const ativos = () => D().pessoas.filter(p => p.ativo !== false);
const comJornada = () => ativos().filter(p => temJornada(p, cfgP()));
const dadosMes = m => D().ponto[m] || { bats: [], justs: [] };
const esc = s => h.esc(String(s ?? ''));
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const nomeMes = m => `${MESES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
const sha = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const hashPin = (pid, pin) => sha(`${D().dono}:${pid}:${pin}`);
const linkQuiosque = () => new URL('quiosque.html', location.href).href + '?d=' + encodeURIComponent(D().dono);
const recarrega = m => { delete D().ponto[m]; carregarPonto(m, true); };
const souFunc = () => cloud.papel === 'funcionario';
const resumos = m => { const P = dadosMes(m); return comJornada().map(p => ({ p, r: resumoMes(p, m, P.bats, P.justs, cfgP(), h.hoje()) })); };
const origem = v => v === 'QR' ? '<span class="badge">QR</span>' : v === 'manual' ? '<span class="badge hoje">ajuste</span>' : v === 'facial' ? '<span class="badge">facial</span>' : '<span class="badge">quiosque</span>';

// ---------- tela ----------
export function vPonto() {
  if (!nuvem() || !cloud.user) return `<div class="card">${h.vazio('Entre com sua conta', 'O ponto guarda as batidas na nuvem. Entre com o Google para usar.')}</div>`;
  if (souFunc()) return `<div class="card">${h.vazio('Sem acesso', 'Esta aba é só para o gestor.')}</div>`;
  dsCarregar(false); const d = D();
  if (d.erro) return `<div class="card">${h.vazio('Não foi possível abrir', esc(d.erro))}<div class="tools"><button class="btn" data-act="ptAtualizar">Tentar de novo</button></div></div>`;
  if (!d.pronto) return `<div class="card">${h.vazio('Carregando…', 'Buscando pessoas e batidas.')}</div>`;
  const u = U(), m = u.sub === 'hoje' ? mesHoje() : mesSel(); carregarPonto(m);
  const pill = (k, t) => `<button class="pill ${u.sub === k ? 'on' : ''}" data-act="ptSub" data-s="${k}">${t}</button>`;
  const nav = ['saldo', 'folha', 'extras', 'rh', 'ajustes'].includes(u.sub) ? `<span class="grow"></span><div class="mes"><button data-act="ptMes" data-n="-1" aria-label="Mês anterior">${h.ic('esq')}</button><span class="lbl">${nomeMes(m)}</span><button data-act="ptMes" data-n="1" aria-label="Próximo mês">${h.ic('dir')}</button></div>` : '<span class="grow"></span>';
  const topo = `<div class="tools imp-subs"><div class="pills">${pill('hoje', 'Hoje')}${pill('saldo', 'Saldo do mês')}${pill('folha', 'Folha')}${pill('extras', 'Horas a mais')}${pill('rh', 'Relatório RH')}${pill('ajustes', 'Ajustes')}${pill('pessoas', 'Pessoas e regras')}${pill('quiosque', 'Quiosque')}</div>${nav}<button class="btn sm" data-act="ptAtualizar">${h.ic('baixar')}Atualizar</button></div>`;
  const carr = !d.ponto[m] && u.sub !== 'pessoas' && u.sub !== 'quiosque' ? `<p class="muted">Buscando as batidas de ${nomeMes(m)}…</p>` : '';
  const erroPt = d.ponto[m]?.erro ? `<div class="card">${h.vazio('Batidas indisponíveis', esc(d.ponto[m].erro) + ' Publique as regras do Firestore (publicar.bat).')}</div>` : '';
  const sem = !comJornada().length && u.sub !== 'pessoas' && u.sub !== 'quiosque' ? `<div class="card">${h.vazio('Ninguém com jornada cadastrada', 'Abra "Pessoas e regras" e informe entrada e saída de cada pessoa.')}<div class="tools"><button class="btn primary" data-act="ptSub" data-s="pessoas">Cadastrar jornadas</button></div></div>` : '';
  const f = { hoje: vHoje, saldo: vSaldo, folha: vFolha, extras: vExtras, rh: vRh, ajustes: vAjustes, pessoas: vPessoas, quiosque: vQuiosque }[u.sub] || vHoje;
  return topo + (erroPt || sem || (carr + f()));
}
function vHoje() {
  const hoje = h.hoje(), P = dadosMes(mesHoje()), agora = tm(horaDe(Date.now())), c = cfgP();
  const lin = comJornada().map(p => {
    const bs = dasPessoa(P.bats, p).filter(b => diaDe(b.ms) === hoje).sort((a, z) => a.ms - z.ms), x = umDia(p, hoje, dasPessoa(P.bats, p), P.justs, c, hoje), atr = agora - tm(perfil(p, hoje, c).e);
    const antes = !!c.inicio && hoje < c.inicio, st = !bs.length ? (antes ? 'antes' : x.jus ? 'just' : atr > c.tol ? 'atrasado' : 'espera') : bs.length === 1 ? 'dentro' : 'saiu';
    return { p, bs, x, st, atr };
  });
  const n = k => lin.filter(o => o.st === k).length, tag = o => o.st === 'dentro' ? '<span class="badge pago">Na escola</span>' : o.st === 'saiu' ? `<span class="badge">Saiu ${horaDe(o.bs[o.bs.length - 1].ms)}</span>` : o.st === 'atrasado' ? `<span class="badge atrasado">Atrasado ${o.atr} min</span>` : o.st === 'just' ? `<span class="badge">Justificada: ${esc(o.x.jus)}</span>` : o.st === 'antes' ? `<span class="badge">Conta a partir de ${dd(c.inicio)}</span>` : '<span class="badge hoje">Ainda não chegou</span>';
  return `<div class="pt-kpis"><div><b>${n('dentro')}</b><span>Na escola agora</span></div><div><b>${n('espera') + n('atrasado')}</b><span>Ainda não chegaram</span></div><div><b class="${n('atrasado') || lin.filter(o => o.x.atraso).length ? 'neg' : ''}">${lin.filter(o => o.x.atraso).length}</b><span>Atrasos hoje</span></div></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Pessoa</th><th>Situação</th><th>Entrada</th><th>Origem</th></tr>${lin.map(o => `<tr><td><b>${esc(o.p.nome)}</b><br><small class="muted">${esc(o.p.setor || CATS[o.p.cat])} · ${perfil(o.p, hoje, c).e || '—'}</small></td><td>${tag(o)}${o.x.atraso ? ` <span class="badge atrasado">atraso ${o.x.atraso} min</span>` : ''}</td><td>${o.bs.length ? horaDe(o.bs[0].ms) : '—'}</td><td>${o.bs.length ? origem(o.bs[0].via) : ''}</td></tr>`).join('')}</table></div>
  ${c.inicio && hoje < c.inicio ? `<p class="muted pt-nota"><b>O ponto só começa a contar em ${dd(c.inicio)}.</b> Até lá não entra atraso, falta nem horas. Para mudar, abra Pessoas e regras.</p>` : ''}
  <p class="muted pt-nota">Pontualidade e faltas já alimentam o Destaque do Mês. Diferença de até ${c.tol} min não conta.</p>`;
}
function vSaldo() {
  const m = mesSel(), l = resumos(m), tot = l.reduce((a, o) => a + o.r.acum, 0);
  return `<div class="pt-kpis"><div><b class="pos">${l.filter(o => o.r.acum > 0).length}</b><span>Com horas positivas</span></div><div><b class="neg">${l.filter(o => o.r.acum < 0).length}</b><span>Com horas negativas</span></div><div><b class="${cls(tot)}">${fmtSaldo(tot)}</b><span>Saldo da equipe</span></div></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Pessoa</th><th class="n">Previsto</th><th class="n">Trabalhado</th><th class="n">Mês</th><th class="n">Anterior</th><th class="n">Banco</th><th class="n">Atrasos</th><th class="n">Faltas</th></tr>${l.map(({ p, r }) => `<tr><td><b>${esc(p.nome)}</b><br><small class="muted">${esc(p.setor || CATS[p.cat])}</small></td><td class="n">${fmtDur(r.prev)}</td><td class="n">${fmtDur(r.trab)}</td><td class="n ${cls(r.sal)}">${fmtSaldo(r.sal)}</td><td class="n ${cls(r.ant)}">${fmtSaldo(r.ant)}</td><td class="n ${cls(r.acum)}"><b>${fmtSaldo(r.acum)}</b></td><td class="n">${r.at}</td><td class="n">${r.fa}${r.ju ? ` <small class="muted">(+${r.ju} just.)</small>` : ''}${r.sem ? ` <small class="neg">${r.sem} sem saída</small>` : ''}</td></tr>`).join('')}</table></div>
  <p class="muted pt-nota">Só dias já fechados entram no saldo. O dia de hoje conta depois da saída. "Anterior" é o saldo inicial do banco de horas de cada pessoa.</p>`;
}
function diasFolha(p, m) {
  const P = dadosMes(m), bs = dasPessoa(P.bats, p), c = cfgP(), hoje = h.hoje(), set = new Set(diasDoMes(m, p, c, hoje));
  bs.forEach(b => { if (diaDe(b.ms).startsWith(m)) set.add(diaDe(b.ms)); }); P.justs.filter(j => j.pid === p.id && j.d.startsWith(m)).forEach(j => set.add(j.d));
  return [...set].sort().map(iso => umDia(p, iso, bs, P.justs, c, hoje));
}
function vFolha() {
  const m = mesSel(), l = comJornada(), u = U(); if (!l.length) return '';
  const p = l.find(x => x.id === u.fp) || l[0], P = dadosMes(m), r = resumoMes(p, m, P.bats, P.justs, cfgP(), h.hoje()), dias = diasFolha(p, m);
  return `<div class="tools"><select class="pt-sel" data-change="ptFp">${l.map(x => `<option value="${esc(x.id)}" ${x.id === p.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Dia</th><th>Entrada</th><th>Saída</th><th class="n">Saldo</th><th>Observações</th></tr>${dias.map(x => `<tr><td>${dd(x.d)} <small class="muted">${dow(x.d)}</small></td><td>${x.E || '—'}</td><td>${x.S || '—'}</td><td class="n ${cls(x.saldo)}">${x.aberto || x.semSaida ? '—' : fmtSaldo(x.saldo)}</td><td>${x.falta ? '<span class="badge atrasado">Falta</span> ' : ''}${x.jus && !x.n ? `<span class="badge">Justificada: ${esc(x.jus)}</span> ` : ''}${x.atraso ? `<span class="badge atrasado">Atraso ${x.atraso} min</span> ` : ''}${x.semSaida ? '<span class="badge hoje">Sem saída, ajuste</span> ' : ''}${x.aberto && x.n ? '<span class="badge pago">Em andamento</span> ' : ''}${x.extra ? `<span class="badge">+${fmtDur(x.extra)} depois da jornada</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nenhuma batida neste mês.</td></tr>'}</table></div>
  <div class="card">Mês: <b class="${cls(r.sal)}">${fmtSaldo(r.sal)}</b> · Banco acumulado: <b class="${cls(r.acum)}">${fmtSaldo(r.acum)}</b> · ${r.at} atraso(s) · ${r.fa} falta(s)</div>`;
}
function extrasDoMes(m) {
  const P = dadosMes(m), c = cfgP(), hoje = h.hoje(), o = [];
  comJornada().forEach(p => { const bs = dasPessoa(P.bats, p); diasDoMes(m, p, c, hoje).forEach(iso => { const x = umDia(p, iso, bs, P.justs, c, hoje); if (x.extra) { const hid = `pt_${p.id}_${iso}`; o.push({ p, x, hid, ok: D().horas.some(i => i.id === hid && i.status === 'aprovada') }); } }); });
  return o;
}
function vExtras() {
  const m = mesSel(), l = extrasDoMes(m);
  return `<div class="card"><h3>Horas a mais vindas do ponto</h3><p class="muted">Quem saiu 30 minutos ou mais depois do fim da jornada aparece aqui. Ao aprovar, as horas entram no bônus de pró-atividade do Destaque do Mês e no banco de horas.</p></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Pessoa</th><th>Dia</th><th>Saída</th><th class="n">A mais</th><th></th></tr>${l.map(o => `<tr><td><b>${esc(o.p.nome)}</b></td><td>${dd(o.x.d)} <small class="muted">${dow(o.x.d)}</small></td><td>${o.x.S} <small class="muted">(jornada até ${o.p.s})</small></td><td class="n">${fmtDur(o.x.extra)}</td><td class="n">${o.ok ? '<span class="badge pago">Aprovada</span>' : `<button class="btn pt-bt primary" data-act="ptExtra" data-pid="${esc(o.p.id)}" data-d="${o.x.d}">Aprovar</button>`}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nenhuma hora a mais neste mês.</td></tr>'}</table></div>`;
}
function textoRh(m) {
  const l = resumos(m);
  return `*Relatório de ponto · Colégio Vita*\n${nomeMes(m)}\n\n` + l.map(({ p, r }) => `*${p.nome}* (${CATS[p.cat]})\nPrevisto ${fmtDur(r.prev)} · Trabalhado ${fmtDur(r.trab)}\nSaldo do mês ${fmtSaldo(r.sal)} · Banco ${fmtSaldo(r.acum)}\nAtrasos ${r.at} · Faltas ${r.fa}${r.ju ? ' · Justificadas ' + r.ju : ''}`).join('\n\n');
}
function vRh() {
  const m = mesSel(), l = resumos(m);
  return `<div class="card"><h3>Relatório mensal para o RH</h3><p class="muted">${nomeMes(m)}. Fica pronto sempre no mesmo formato.</p>
    <div class="tools"><button class="btn primary" data-act="ptCsv">${h.ic('baixar')}Baixar planilha (CSV)</button><button class="btn" onclick="window.print()">Imprimir ou salvar em PDF</button><button class="btn" data-act="ptCopiar">Copiar texto</button><button class="btn" data-act="ptZap">WhatsApp</button></div></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Colaborador</th><th>Função</th><th class="n">Previsto</th><th class="n">Trabalhado</th><th class="n">Saldo do mês</th><th class="n">Banco</th><th class="n">Atrasos</th><th class="n">Faltas</th></tr>${l.map(({ p, r }) => `<tr><td><b>${esc(p.nome)}</b></td><td>${CATS[p.cat]}</td><td class="n">${fmtDur(r.prev)}</td><td class="n">${fmtDur(r.trab)}</td><td class="n ${cls(r.sal)}">${fmtSaldo(r.sal)}</td><td class="n ${cls(r.acum)}"><b>${fmtSaldo(r.acum)}</b></td><td class="n">${r.at}</td><td class="n">${r.fa}${r.ju ? ` (+${r.ju})` : ''}</td></tr>`).join('')}</table></div>`;
}
function vAjustes() {
  const m = mesSel(), P = dadosMes(m), nome = id => D().pessoas.find(p => p.id === id)?.nome || '—';
  const pessoaDe = b => D().pessoas.find(p => dasPessoa([b], p).length);
  const bats = [...P.bats].sort((a, z) => z.ms - a.ms).slice(0, 40);
  return `<div class="card"><h3>Ajuste manual</h3><p class="muted">Para esquecimento, celular fora do ar ou falta justificada. Fica registrado com o motivo.</p><div class="tools"><button class="btn primary" data-act="ptAjuste">${h.ic('mais')}Lançar ajuste</button></div></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Quando</th><th>Pessoa</th><th>Origem</th><th></th></tr>${bats.map(b => `<tr><td>${dd(diaDe(b.ms))} ${horaDe(b.ms)}</td><td>${esc(pessoaDe(b)?.nome || '—')}${b.mot ? `<br><small class="muted">${esc(b.mot)}</small>` : ''}</td><td>${origem(b.via)}</td><td class="n"><button class="btn pt-bt danger" data-act="ptApagar" data-id="${esc(b.id)}" data-m="${m}">Apagar</button></td></tr>`).join('')}${P.justs.map(j => `<tr><td>${dd(j.d)}</td><td>${esc(nome(j.pid))}<br><small class="muted">${esc(j.mot)}</small></td><td><span class="badge">falta justificada</span></td><td class="n"><button class="btn pt-bt danger" data-act="ptApagar" data-id="${esc(j.id)}" data-m="${m}">Apagar</button></td></tr>`).join('') || ''}${!bats.length && !P.justs.length ? '<tr><td colspan="4" class="muted">Nenhuma batida neste mês.</td></tr>' : ''}</table></div><p class="muted pt-nota">Mostra as 40 batidas mais recentes do mês. Apagar uma batida errada recalcula tudo.</p>`;
}
function celJornada(p, c) {
  const hoje = h.hoje(), f = perfil(p, hoje, c);
  if (f.esp) { const base = p.e && p.s ? `depois: ${p.e} às ${p.s}` : 'depois: sem horário base'; return `${f.e} às ${f.s}<br><small class="muted">${fmtDur(jornadaMin(p, c, hoje))} por dia · especial até ${dd(c.espAte)} · ${base}</small>`; }
  if (temJornada(p, { ...c, espAte: '' })) return `${p.e} às ${p.s}<br><small class="muted">${fmtDur(jornadaMin(p, c, hoje))} por dia</small>`;
  return '<span class="badge hoje">sem jornada</span>';
}
function vPessoas() {
  const l = ativos(), c = cfgP();
  return `<div class="card"><h3>Jornada de cada pessoa</h3><p class="muted">Quem tem entrada e saída cadastradas entra no ponto e na pontualidade do Destaque. Para incluir alguém novo, use o botão abaixo. A foto e outras mudanças ficam em Destaque do Mês → Pessoas.</p><div class="tools"><button class="btn primary" data-act="ptNovo">${h.ic('mais')}Cadastrar funcionário</button></div></div>
  <div class="card flush pt-scroll"><table class="pt-t"><tr><th>Pessoa</th><th>Jornada</th><th>Dias</th><th>PIN</th><th></th></tr>${l.map(p => `<tr><td><b>${esc(p.nome)}</b><br><small class="muted">${esc(p.setor || CATS[p.cat])}</small></td><td>${celJornada(p, c)}</td><td>${DIAS_SEM.filter(([k]) => String(p.dias || '12345').includes(k)).map(([, t]) => t).join(' ')}</td><td>${U().pins ? (U().pins[p.id] ? '<span class="badge pago">definido</span>' : '<span class="badge hoje">sem PIN</span>') : '…'}</td><td class="n"><button class="btn pt-bt" data-act="ptEditar" data-id="${esc(p.id)}">Editar</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Cadastre as pessoas em Destaque do Mês → Pessoas.</td></tr>'}</table></div>
  <div class="card"><h3>Horário depois do período especial</h3><p class="muted">Copia da escala do Time Jandson o horário de cada pessoa (entrada, saída e intervalo, de segunda a sexta). Vale depois de ${c.espAte ? dd(c.espAte) : 'o período especial'} e para quem não está no horário especial.</p><div class="tools"><button class="btn primary" data-act="ptPuxar">Puxar horários do Time Jandson</button><button class="btn" data-act="ptHorarioApoio">Dar o horário da equipe de apoio a quem está sem jornada</button><button class="btn" data-act="ptIgualarLimpeza">Igualar equipe de limpeza: 08:00 às 17:24</button></div></div>
  <div class="card"><h3>Regras do ponto</h3><form data-form="ptRegras"><div class="g2">
    ${h.campo('Começar a contar o ponto em (deixe vazio para contar desde o início do mês)', `<input name="inicio" type="date" value="${esc(c.inicio)}">`, 'full')}${h.campo('Tolerância (minutos)', `<input name="tol" type="number" min="0" max="30" value="${c.tol}">`)}${h.campo('Intervalo de almoço (minutos)', `<input name="inter" type="number" min="0" max="180" value="${c.inter}">`)}
    ${h.campo('Folgas e feriados (datas AAAA-MM-DD separadas por vírgula)', `<input name="folgas" value="${esc(c.folgas)}" placeholder="2026-12-25, 2027-01-01">`, 'full')}</div>
    <p class="muted">Horário especial da equipe de apoio (segunda a sexta, 1 h de intervalo). Deixe a data vazia para desligar.</p>
    <div class="g2">${h.campo('Vale a partir de', `<input name="espDe" type="date" value="${esc(c.espDe)}">`)}${h.campo('Vale até', `<input name="espAte" type="date" value="${esc(c.espAte)}">`)}${h.campo('Entrada', `<input name="espE" type="time" value="${esc(c.espE)}">`)}${h.campo('Saída', `<input name="espS" type="time" value="${esc(c.espS)}">`)}</div>
    <label class="f"><span><input type="checkbox" name="auto" ${D().cfg.pontoAuto !== false ? 'checked' : ''}> Pontualidade do Destaque do Mês vem do ponto</span></label>
    <div class="tools"><button class="btn primary" type="submit">Salvar regras</button></div></form></div>`;
}
function vQuiosque() {
  return `<div class="card"><h3>Quiosque no celular da portaria</h3>
  <p class="muted">Um celular ou tablet fixo, ligado na tomada, vira o ponto da escola. A câmera frontal reconhece o rosto de quem está cadastrado (usa a foto de Destaque do Mês → Pessoas) e registra sozinha, sem digitar nada; quem não for reconhecido não registra. Como alternativa, a pessoa toca na foto e digita o PIN. O QR Code na tela muda a cada 40 segundos para quem prefere registrar pelo próprio celular.</p>
  <ol class="pt-passos"><li>No celular da portaria, abra o link abaixo no Chrome e entre com a conta Google do gestor.</li><li>No menu do Chrome, toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>). Ele abre em tela cheia, como um tablet.</li><li>Deixe na tomada, num suporte, em lugar com boa luz. O app mantém a tela ligada.</li><li>Cadastre a jornada e o PIN de cada pessoa em <b>Pessoas e regras</b>.</li></ol>
  <div class="tools"><button class="btn primary" data-act="ptQrQuiosque">Mostrar QR do quiosque</button><button class="btn" data-act="ptCopiarLink">Copiar link</button><a class="btn" href="${esc(linkQuiosque())}" target="_blank" rel="noopener">Abrir aqui</a></div>
  <p class="muted pt-nota">Para registrar pelo QR, o colaborador entra com o Google do e-mail cadastrado em Pessoas. Quem não tem celular usa a foto e o PIN no quiosque.</p></div>`;
}

// ---------- diálogos ----------
function dAjuste() {
  const l = comJornada(); if (!l.length) return h.toast('Cadastre a jornada das pessoas primeiro.');
  h.abrir(`${h.cab('Lançar ajuste de ponto', 'Entrada, saída ou falta justificada, sempre com o motivo.')}<form data-form="ptAjuste"><div class="body"><div class="g2">
    ${h.campo('Pessoa', `<select name="pid" required>${l.map(p => `<option value="${esc(p.id)}">${esc(p.nome)}</option>`).join('')}</select>`, 'full')}
    ${h.campo('O que', `<select name="t"><option value="b">Batida (entrada ou saída)</option><option value="j">Justificar falta</option></select>`)}${h.campo('Dia', `<input name="d" type="date" required value="${h.hoje()}">`)}
    ${h.campo('Hora', `<input name="hora" type="time" value="07:20">`)}${h.campo('Motivo', `<input name="mot" required maxlength="120" placeholder="Esqueceu de bater" autocomplete="off">`)}</div></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Lançar</button></footer></form>`);
}
function dPessoa(p) {
  const v = { e: p.e || '', s: p.s || '', dias: p.dias || '12345', ant: p.ant || 0 };
  const ant = (v.ant < 0 ? '-' : '') + Math.floor(Math.abs(v.ant) / 60) + ':' + String(Math.abs(v.ant) % 60).padStart(2, '0');
  h.abrir(`${h.cab(`Jornada · ${esc(p.nome)}`, 'Horário, dias de trabalho e PIN do quiosque.')}<form data-form="ptPessoa" data-id="${esc(p.id)}"><div class="body"><div class="g2">
    ${h.campo('Entrada', `<input name="e" type="time" value="${v.e}">`)}${h.campo('Saída', `<input name="s" type="time" value="${v.s}">`)}${h.campo('Intervalo (min)', `<input name="int" type="number" min="0" max="240" value="${p.int ?? ''}" placeholder="padrão ${cfgP().inter}">`)}</div>
    <div class="pt-dias">${DIAS_SEM.map(([k, t]) => `<label><input type="checkbox" name="d${k}" ${v.dias.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
    <div class="g2">${h.campo('Saldo inicial do banco (h:mm, pode ser negativo)', `<input name="ant" value="${ant}" placeholder="0:00">`)}
    ${h.campo('Novo PIN (4 dígitos)', `<input name="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="deixe vazio para manter" id="ptPin" autocomplete="off">`)}</div>
    <button type="button" class="btn sm" data-act="ptGerarPin">Gerar PIN</button> <span class="muted">Anote o PIN e passe para a pessoa. Depois de salvo ele não aparece mais.</span></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Salvar</button></footer></form>`);
}
function dNova() {
  const fun = [...new Set([...D().pessoas.map(p => String(p.setor || '').trim()).filter(Boolean), 'Auxiliar de Patrimônio', 'Limpeza', 'Portaria'])].sort((a, z) => a.localeCompare(z));
  h.abrir(`${h.cab('Cadastrar funcionário', 'Entra no ponto, no quiosque e no Destaque do Mês. A foto você coloca depois em Destaque do Mês → Pessoas.')}<form data-form="ptNova"><div class="body"><div class="g2">
    ${h.campo('Nome', `<input name="nome" required maxlength="60" autocomplete="off" placeholder="Nome completo">`, 'full')}
    ${h.campo('Função ou posto', `<input name="setor" maxlength="60" list="ptFuncoes" autocomplete="off" placeholder="Ex.: Auxiliar de Patrimônio">`)}
    ${h.campo('Categoria', `<select name="cat">${Object.entries(CATS).map(([k, t]) => `<option value="${k}" ${k === 'apoio' ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}
    ${h.campo('E-mail Google (para bater o ponto pelo QR; opcional)', `<input name="email" type="email" maxlength="120" autocomplete="off" placeholder="nome@gmail.com">`, 'full')}
    ${h.campo('Entrada', `<input name="e" type="time">`)}${h.campo('Saída', `<input name="s" type="time">`)}${h.campo('Intervalo (min)', `<input name="int" type="number" min="0" max="240" placeholder="padrão ${cfgP().inter}">`)}</div>
    <p class="muted">Deixe entrada e saída vazias se ainda não souber: a pessoa fica cadastrada, mas só entra no ponto depois que a jornada for preenchida (botão Editar).</p>
    <div class="pt-dias">${DIAS_SEM.map(([k, t]) => `<label><input type="checkbox" name="d${k}" ${'12345'.includes(k) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
    <div class="g2">${h.campo('PIN do quiosque (4 dígitos, opcional)', `<input name="pin" inputmode="numeric" maxlength="4" pattern="[0-9]{4}" placeholder="ou toque em Gerar PIN" id="ptPin" autocomplete="off">`)}</div>
    <button type="button" class="btn sm" data-act="ptGerarPin">Gerar PIN</button> <span class="muted">Anote o PIN e passe para a pessoa. Depois de salvo ele não aparece mais.</span>
    <datalist id="ptFuncoes">${fun.map(f => `<option value="${esc(f)}">`).join('')}</datalist></div>
    <footer><span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Cadastrar</button></footer></form>`);
}
async function qrSvg(texto) {
  if (!window.qrcode) await new Promise((ok, err) => { const s = document.createElement('script'); s.src = 'vqr.js'; s.onload = ok; s.onerror = () => err(new Error('QR não carregou')); document.head.appendChild(s); });
  const q = window.qrcode(0, 'M'); q.addData(texto); q.make(); const n = q.getModuleCount(); let p = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c + 4},${r + 4}h1v1h-1z`;
  return `<svg class="ds-qr-svg" viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${p}" fill="#19172b"/></svg>`;
}
const copiar = (t, ok) => navigator.clipboard?.writeText(t).then(() => h.toast(ok), () => h.toast('Não foi possível copiar'));
async function carregarPins() {
  if (U().pins) return;
  try { const { F, db } = nuvem(), s = await F.getDoc(F.doc(db, ...dsBase(), 'priv', 'pins')); U().pins = s.exists() ? Object.fromEntries(Object.keys(s.data()).map(k => [k, true])) : {}; } catch { U().pins = {}; }
  h.render();
}

// ---------- ações ----------
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const ptActs = {
  // Põe a equipe de limpeza (setor "Limpeza") no mesmo horário: entrada 08:00, saída 17:24. Mantém os dias de trabalho e o intervalo de cada pessoa.
  async ptIgualarLimpeza() {
    const E = '08:00', S = '17:24', l = ativos().filter(p => semAcento(p.setor).includes('limpeza'));
    if (!l.length) return h.toast('Não achei ninguém no setor Limpeza.');
    const mudam = l.filter(p => p.e !== E || p.s !== S);
    if (!mudam.length) return h.toast(`A equipe de limpeza já está das ${E} às ${S}.`);
    if (!confirm(`Colocar a equipe de limpeza das ${E} às ${S}?\n\nVão mudar: ${mudam.map(p => p.nome).join(', ')}\n\nOs dias de trabalho e o intervalo de cada pessoa ficam como estão.`)) return;
    const { F, db } = nuvem();
    for (const p of mudam) { const d = { e: E, s: S, dias: p.dias || '12345' }; await F.setDoc(F.doc(db, ...dsBase(), 'pessoas', p.id), d, { merge: true }); Object.assign(p, d); }
    h.render(); h.toast(`${mudam.length} pessoa(s) da limpeza agora das ${E} às ${S}`);
  },
  // Copia o horário que a maioria da equipe de apoio já tem (entrada, saída e intervalo) para quem ainda está sem jornada. Não mexe em quem já tem horário.
  async ptHorarioApoio() {
    const apoio = ativos().filter(p => p.cat === 'apoio'), base = x => x.e && x.s && tm(x.e) < tm(x.s);
    const com = apoio.filter(base), sem = apoio.filter(x => !base(x));
    if (!com.length) return h.toast('Ninguém da equipe de apoio tem horário cadastrado para servir de modelo.');
    if (!sem.length) return h.toast('Toda a equipe de apoio já tem horário.');
    const cont = {}; com.forEach(x => { const k = `${x.e}|${x.s}|${x.int ?? ''}`; cont[k] = (cont[k] || 0) + 1; });
    const [e, s, int] = Object.entries(cont).sort((a, z) => z[1] - a[1])[0][0].split('|'), intv = int === '' ? null : +int;
    if (!confirm(`Dar o horário ${e} às ${s} (segunda a sexta${intv != null ? `, ${intv} min de intervalo` : ''}) para ${sem.length} pessoa(s) sem jornada?\n\n${sem.map(x => x.nome).join(', ')}\n\nQuem já tem horário não muda.`)) return;
    const { F, db } = nuvem();
    for (const p of sem) { const d = { e, s, dias: '12345', int: intv }; await F.setDoc(F.doc(db, ...dsBase(), 'pessoas', p.id), d, { merge: true }); Object.assign(p, d); }
    h.render(); h.toast(`Horário ${e} às ${s} aplicado a ${sem.length} pessoa(s)`);
  },
  async ptPuxar() {
    const ap = state.apoio?.pessoas || [];
    if (!ap.length) return h.toast('A escala do Time Jandson está vazia. Importe a escala primeiro.');
    const { F, db } = nuvem(); let n = 0; const sem = [];
    for (const p of ativos()) {
      const q = ap.find(x => semAcento(x.nome) === semAcento(p.nome)); if (!q) { if (p.cat === 'apoio') sem.push(p.nome.split(' ')[0]); continue; }
      const tu = limparTurno(q.turno); if (!tu.length) { sem.push(p.nome.split(' ')[0]); continue; }
      const e = tu[0][0], s = tu[tu.length - 1][1], int = Math.max(0, minutos(s) - minutos(e) - horasMin(tu)), d = { e, s, dias: '12345', int };
      await F.setDoc(F.doc(db, ...dsBase(), 'pessoas', p.id), d, { merge: true }); Object.assign(p, d); n++;
    }
    h.render(); h.toast(`${n} horários copiados da escala${sem.length ? `. Sem horário na escala: ${sem.join(', ')}` : ''}`);
  },
  ptSub: el => { U().sub = el.dataset.s; if (el.dataset.s === 'pessoas') carregarPins(); h.ui.anim = true; h.render(); window.scrollTo(0, 0); },
  ptMes: el => { U().mes = somaMes(mesSel(), +el.dataset.n); h.render(); },
  ptAtualizar: () => { dsLimparPonto(); U().pins = null; dsCarregar(true); },
  ptAjuste: () => dAjuste(),
  ptNovo: () => dNova(),
  ptEditar: el => { const p = D().pessoas.find(x => x.id === el.dataset.id); if (p) dPessoa(p); },
  ptGerarPin: () => { let n; do { n = String(1000 + Math.floor(Math.random() * 9000)); } while (/^(\d)\1{3}$/.test(n) || '0123456789'.includes(n) || '9876543210'.includes(n)); const i = document.getElementById('ptPin'); if (i) i.value = n; },
  ptApagar: async el => {
    if (!confirm('Apagar este registro? Não dá para desfazer.')) return;
    try { const { F, db } = nuvem(); await F.deleteDoc(F.doc(db, ...dsBase(), 'ponto', el.dataset.id)); recarrega(el.dataset.m); h.toast('Registro apagado'); } catch (e) { h.toast('Não foi possível apagar: ' + e.message); }
  },
  ptExtra: async el => {
    const p = D().pessoas.find(x => x.id === el.dataset.pid), m = el.dataset.d.slice(0, 7), P = dadosMes(m); if (!p) return;
    const x = umDia(p, el.dataset.d, dasPessoa(P.bats, p), P.justs, cfgP(), h.hoje()); if (!x.extra) return;
    const id = `pt_${p.id}_${el.dataset.d}`, doc = { email: (p.email || '').toLowerCase(), pid: p.id, mes: m, dia: el.dataset.d, ini: perfil(p, el.dataset.d, cfgP()).s, fim: x.S, min: x.extra, motivo: 'Horas a mais registradas no ponto', status: 'aprovada', ponto: true };
    try { const { F, db } = nuvem(); await F.setDoc(F.doc(db, ...dsBase(), 'horas', id), { ...doc, ts: F.serverTimestamp() }); const hs = D().horas, i = hs.findIndex(i2 => i2.id === id); if (i >= 0) hs[i] = { id, ...doc }; else hs.push({ id, ...doc }); h.render(); h.toast('Horas aprovadas. Bônus somado no Destaque.'); } catch (e) { h.toast('Não foi possível aprovar: ' + e.message); }
  },
  ptCsv: () => {
    const m = mesSel(), rows = [['Colaborador', 'Função', 'Previsto', 'Trabalhado', 'Saldo do mês', 'Banco', 'Atrasos', 'Faltas', 'Faltas justificadas']].concat(resumos(m).map(({ p, r }) => [p.nome, CATS[p.cat], fmtDur(r.prev), fmtDur(r.trab), fmtSaldo(r.sal), fmtSaldo(r.acum), r.at, r.fa, r.ju]));
    const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `ponto-${m}.csv`; document.body.appendChild(a); a.click(); a.remove(); h.toast('Planilha gerada');
  },
  ptCopiar: () => copiar(textoRh(mesSel()), 'Relatório copiado'),
  ptZap: () => window.open('https://wa.me/?text=' + encodeURIComponent(textoRh(mesSel())), '_blank'),
  ptCopiarLink: () => copiar(linkQuiosque(), 'Link do quiosque copiado'),
  ptQrQuiosque: async () => {
    try { const svg = await qrSvg(linkQuiosque()); h.abrir(`${h.cab('QR do quiosque', 'Escaneie com o celular da portaria para abrir e instalar.')}<div class="body ds-qr">${svg}<p class="muted">${esc(linkQuiosque())}</p></div><footer><button type="button" class="btn" data-act="ptCopiarLink">Copiar link</button><span class="grow"></span><button type="button" class="btn primary" data-act="fechar">Fechar</button></footer>`); } catch (e) { h.toast(e.message); }
  },
};
export const ptChanges = { ptFp: t => { U().fp = t.value; h.render(); } };
export const ptForms = {
  async ptAjuste(v) {
    const p = D().pessoas.find(x => x.id === v.pid), d = /^\d{4}-\d{2}-\d{2}$/.test(v.d) ? v.d : '', mot = String(v.mot || '').trim().slice(0, 120);
    if (!p || !d || !mot) return h.toast('Confira pessoa, dia e motivo.');
    const { F, db } = nuvem(), id = uid(), email = (p.email || '').toLowerCase();
    if (v.t === 'j') await F.setDoc(F.doc(db, ...dsBase(), 'ponto', id), { k: 'j', pid: p.id, email, d, mot, ts: new Date(msDe(d, '12:00')) });
    else { if (!Number.isFinite(tm(v.hora))) return h.toast('Informe a hora.'); await F.setDoc(F.doc(db, ...dsBase(), 'ponto', id), { k: 'b', pid: p.id, email, via: 'manual', mot, ts: new Date(msDe(d, v.hora)) }); }
    U().mes = d.slice(0, 7); recarrega(d.slice(0, 7)); h.fechar(); h.toast('Ajuste lançado');
  },
  async ptNova(v) {
    const nome = String(v.nome || '').trim().replace(/\s+/g, ' ').slice(0, 60); if (!nome) return h.toast('Informe o nome.');
    if (D().pessoas.some(p => semAcento(p.nome) === semAcento(nome))) return h.toast('Já existe uma pessoa com esse nome. Use o botão Editar na lista.');
    const email = String(v.email || '').trim().toLowerCase().slice(0, 120);
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return h.toast('E-mail inválido.');
    if (email && D().pessoas.some(p => String(p.email || '').toLowerCase() === email)) return h.toast('Esse e-mail já está cadastrado em outra pessoa.');
    const e = v.e || '', s = v.s || '', dias = DIAS_SEM.map(([k]) => k).filter(k => v['d' + k] === 'on').join('');
    if ((e || s) && !(tm(e) < tm(s))) return h.toast('Informe entrada e saída, e a saída precisa ser depois da entrada.');
    if (!dias) return h.toast('Marque ao menos um dia de trabalho.');
    const pin = String(v.pin || '').trim(); if (pin && !/^\d{4}$/.test(pin)) return h.toast('O PIN tem 4 números.');
    const id = uid(), cat = CATS[v.cat] ? v.cat : 'apoio', { F, db } = nuvem();
    const d = { nome, cat, setor: String(v.setor || '').trim().slice(0, 60), email, eh: email ? await sha(email) : '', foto: '', ativo: true, e, s, dias, ant: 0, int: v.int === '' || v.int == null ? null : Math.max(0, Math.min(240, Math.round(+v.int || 0))) };
    try {
      await F.setDoc(F.doc(db, ...dsBase(), 'pessoas', id), d);
      D().pessoas.push({ id, ...d }); D().pessoas.sort((a, z) => a.nome.localeCompare(z.nome));
      await dsSalvarAcesso();
      if (pin) { await F.setDoc(F.doc(db, ...dsBase(), 'priv', 'pins'), { [id]: await hashPin(id, pin) }, { merge: true }); (U().pins ??= {})[id] = true; }
    } catch (err) { h.render(); return h.toast('Não foi possível cadastrar: ' + err.message); }
    h.fechar(); h.render(); h.toast(`${nome.split(' ')[0]} cadastrado${pin ? '. PIN: ' + pin : ''}${e && s ? '' : '. Falta preencher a jornada (Editar).'}`);
  },
  async ptPessoa(v, f) {
    const p = D().pessoas.find(x => x.id === f.dataset.id); if (!p) return;
    const e = v.e || '', s = v.s || '', dias = DIAS_SEM.map(([k]) => k).filter(k => v['d' + k] === 'on').join('');
    if ((e || s) && !(tm(e) < tm(s))) return h.toast('A saída precisa ser depois da entrada.');
    if (!dias) return h.toast('Marque ao menos um dia de trabalho.');
    const am = /^(-)?(\d{1,3}):([0-5]\d)$/.exec(String(v.ant || '0:00').trim()); if (!am) return h.toast('Saldo inicial no formato 1:30 ou -0:45.');
    const ant = (am[1] ? -1 : 1) * (+am[2] * 60 + +am[3]), pin = String(v.pin || '').trim();
    if (pin && !/^\d{4}$/.test(pin)) return h.toast('O PIN tem 4 números.');
    const { F, db } = nuvem(), d = { e, s, dias, ant, int: v.int === '' || v.int == null ? null : Math.max(0, Math.min(240, Math.round(+v.int || 0))) };
    await F.setDoc(F.doc(db, ...dsBase(), 'pessoas', p.id), d, { merge: true }); Object.assign(p, d);
    if (pin) { await F.setDoc(F.doc(db, ...dsBase(), 'priv', 'pins'), { [p.id]: await hashPin(p.id, pin) }, { merge: true }); (U().pins ??= {})[p.id] = true; }
    h.fechar(); h.render(); h.toast(pin ? `Salvo. PIN de ${p.nome.split(' ')[0]}: ${pin}` : 'Jornada salva');
  },
  async ptRegras(v) {
    const n = k => Math.max(0, Math.min(k === 'tol' ? 30 : 180, Math.round(+v[k] || 0))), c = D().cfg;
    const dok = /^\d{4}-\d{2}-\d{2}$/.test(String(v.espAte || '')), hok = x => /^\d\d:\d\d$/.test(String(x || ''));
    c.ponto = { inicio: /^\d{4}-\d{2}-\d{2}$/.test(String(v.inicio || '')) ? v.inicio : '', tol: n('tol'), inter: n('inter'), folgas: String(v.folgas || '').replace(/[^0-9,\-\s;]/g, '').slice(0, 600), espDe: /^\d{4}-\d{2}-\d{2}$/.test(String(v.espDe || '')) ? v.espDe : '', espAte: dok ? v.espAte : '', espE: hok(v.espE) ? v.espE : PT0.espE, espS: hok(v.espS) ? v.espS : PT0.espS, espCat: 'apoio' }; c.pontoAuto = v.auto === 'on';
    await dsSalvarCfg(); dsLimparPonto(); h.render(); h.toast('Regras salvas');
  },
};
