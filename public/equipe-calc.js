// Cálculos da aba "Equipe de apoio" (sem tela, sem acesso ao navegador: dá para testar no Node).
// Escala 5x2 com teto de 42h/semana e sábado em rodízio de grupos; quem trabalha no sábado folga um dia útil da mesma semana.

export const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
export const DIAS_NOME = { dom: 'Domingo', seg: 'Segunda', ter: 'Terça', qua: 'Quarta', qui: 'Quinta', sex: 'Sexta', sab: 'Sábado' };
export const TETO_MIN = 42 * 60;
export const MAX_PESSOAS = 60, MAX_TAREFAS = 40;

const RE_HORA = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const pad = n => String(n).padStart(2, '0');

export const toDate = iso => new Date(iso + 'T12:00:00');
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDias = (iso, n) => { const d = toDate(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const dow = iso => toDate(iso).getDay();

export const hora = s => { const m = RE_HORA.exec(String(s || '').trim()); return m ? `${pad(+m[1])}:${m[2]}` : ''; };
export const minutos = s => { const m = RE_HORA.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : NaN; };

// turno = [[ini, fim], ...]; devolve só os períodos válidos e em ordem
export function limparTurno(t) {
  return (Array.isArray(t) ? t : []).map(p => [hora(p?.[0]), hora(p?.[1])])
    .filter(([a, b]) => a && b && minutos(b) > minutos(a)).sort((x, y) => minutos(x[0]) - minutos(y[0])).slice(0, 4);
}
export const horasMin = turno => limparTurno(turno).reduce((s, [a, b]) => s + minutos(b) - minutos(a), 0);
export const fmtHoras = min => { const h = Math.floor(min / 60), m = Math.round(min % 60); return m ? `${h}h${pad(m)}` : `${h}h`; };
export const fmtTurno = turno => limparTurno(turno).map(([a, b]) => `${a}–${b}`).join(' e ') || 'sem horário';

// Sábado de plantão: grupo da vez, contando de cfg.inicio (um sábado) em ciclos semanais pela ordem dos grupos.
export function grupoPlantao(satISO, cfg) {
  const ordem = Array.isArray(cfg?.ordem) ? cfg.ordem.filter(Boolean) : [];
  if (!ordem.length || !cfg?.inicio || !satISO || satISO < cfg.inicio) return '';   // antes do 1º sábado não há rodízio nem folga compensatória
  const n = Math.round((toDate(satISO) - toDate(cfg.inicio)) / (7 * 864e5));
  return ordem[((n % ordem.length) + ordem.length) % ordem.length];
}
export const sabadoDaSemana = iso => { const d = dow(iso); return d === 0 ? null : addDias(iso, 6 - d); };

// Situação da pessoa num dia: trabalha, folga compensatória, sábado de plantão, folga de sábado ou domingo.
export function statusDia(p, iso, cfg) {
  const d = dow(iso);
  if (d === 0) return { tipo: 'domingo', turno: [], rotulo: 'Domingo — sem expediente' };
  const sat = sabadoDaSemana(iso), plantao = grupoPlantao(sat, cfg);
  if (d === 6) {
    if (plantao && p.grupo === plantao) return { tipo: 'sabado', turno: limparTurno(cfg.turno), rotulo: `Sábado de plantão · grupo ${p.grupo}` };
    return { tipo: 'folga', turno: [], rotulo: plantao ? `Sábado de folga · plantão do grupo ${plantao}` : 'Sábado sem escala' };
  }
  if (plantao && p.grupo === plantao && p.folga === DIAS[d]) return { tipo: 'compensatoria', turno: [], rotulo: `Folga compensatória do sábado ${sat.slice(8)}/${sat.slice(5, 7)}` };
  return { tipo: 'trabalha', turno: limparTurno(p.turno), rotulo: 'Dia de trabalho' };
}

// Horas da semana (segunda a sábado) da pessoa, para conferir o teto de 42h
export function horasSemana(p, segISO, cfg) {
  let t = 0;
  for (let i = 0; i < 6; i++) t += horasMin(statusDia(p, addDias(segISO, i), cfg).turno);
  return t;
}
export const segundaDe = iso => { const d = dow(iso); return addDias(iso, d === 0 ? -6 : 1 - d); };

// identificador estável da tarefa (hora + resumo do texto), para o "feito" não se perder se a lista for editada
export function taskId(t) {
  let h = 0; for (const c of String(t.txt)) h = (h * 31 + c.charCodeAt(0)) | 0;
  return `${String(t.ini).replace(':', '')}${(h >>> 0).toString(36).slice(0, 3)}`;
}

// ---------- serviços programados (repetem por regra: todo dia, a cada N dias, toda semana/quinzena, uma vez por mês) ----------
// prog = { id, txt, dur (min), semDur, r: { t: 'dia'|'sem'|'mes', n, d, ref } }
const SEM = { seg: 'seg', ter: 'ter', qua: 'qua', qui: 'qui', sex: 'sex', sab: 'sab' };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const diasEntre = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5);
const diaSemana = s => { const m = /\b(seg|ter|qua|qui|sex|sab)[a-z]*/.exec(norm(s)); return m ? SEM[m[1]] : ''; };

export function parseDur(s) {
  const t = norm(s).replace(',', '.').trim();
  if (!t || t === '?') return { dur: 60, semDur: true };
  let m = /^(\d+(?:\.\d+)?)\s*h(?:oras?)?\s*(?:e\s*)?(\d{1,2})?\s*(?:min\w*)?$/.exec(t);
  if (m) return { dur: Math.round(+m[1] * 60 + (m[2] ? +m[2] : 0)), semDur: false };
  m = /^(\d+)\s*(?:min\w*)?$/.exec(t);
  if (m) return { dur: +m[1], semDur: false };
  return { dur: 60, semDur: true };
}

export function parseRegra(s, hoje) {
  const t = norm(s);
  let ref = hoje;
  const iso = /desde\s+(\d{4}-\d{2}-\d{2})/.exec(t), br = /desde\s+(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/.exec(t);
  if (iso) ref = iso[1];
  else if (br) ref = `${br[3] || hoje.slice(0, 4)}-${pad(+br[2])}-${pad(+br[1])}`;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ref) || isNaN(toDate(ref))) ref = hoje;
  const d = diaSemana(t.replace(/desde.*$/, ''));
  let m;
  if (/mes|mensal/.test(t) && !/a cada \d+ (dias|semanas)/.test(t)) return { t: 'mes', n: 1, d, ref };
  if ((m = /(?:a cada|cada)\s+(\d+)\s+semanas?/.exec(t)) || /quinzena|quinzenal/.test(t)) {
    const n = m ? Math.min(8, Math.max(1, +m[1])) : 2;
    return d ? { t: 'sem', n, d, ref } : { t: 'dia', n: n * 7, d: '', ref };
  }
  if ((m = /a cada\s+(\d+)\s+dias?/.exec(t))) return { t: 'dia', n: Math.min(120, Math.max(1, +m[1])), d: '', ref };
  if (/toda|todas|semanal|semana/.test(t)) return d ? { t: 'sem', n: 1, d, ref } : { t: 'dia', n: 7, d: '', ref };
  return { t: 'dia', n: 1, d: '', ref };
}

export function regraTexto(r) {
  const fmt = iso => iso.split('-').reverse().join('/');
  const nome = d => DIAS_NOME[d]?.toLowerCase() || '';
  const base = r.t === 'mes' ? `1 vez por mês${r.d ? ' no ' + nome(r.d) : ''}`
    : r.t === 'sem' ? (r.n === 1 ? `toda ${nome(r.d)}` : `a cada ${r.n} semanas na ${nome(r.d)}`)
    : r.n === 1 ? 'todo dia' : `a cada ${r.n} dias`;
  return r.n === 1 && r.t === 'dia' ? base : `${base} desde ${r.ref}`;
}
export const regraLegivel = r => regraTexto(r).replace(/ desde (\d{4}-\d{2}-\d{2})/, (_, i) => ` (desde ${i.split('-').reverse().slice(0, 2).join('/')})`);

const hashId = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return 'g' + (h >>> 0).toString(36); };

// "Manutenção do jardim | 3h | a cada 10 dias desde 2026-12-16" (um por linha)
export function parseProg(txt, hoje) {
  const out = [], vistos = new Set();
  for (const l of String(txt || '').split('\n')) {
    const partes = l.split('|').map(x => x.trim());
    if (partes.length < 3 || !partes[0]) continue;
    const { dur, semDur } = parseDur(partes[1]);
    const r = parseRegra(partes.slice(2).join(' '), hoje);
    let id = hashId(partes[0]); while (vistos.has(id)) id += 'x'; vistos.add(id);
    out.push({ id, txt: partes[0].slice(0, 160), dur: Math.min(720, Math.max(5, dur)), semDur, r });
  }
  return out.slice(0, MAX_TAREFAS);
}
export const durTexto = g => g.semDur ? '?' : g.dur % 60 ? (g.dur >= 60 ? `${Math.floor(g.dur / 60)}h${pad(g.dur % 60)}` : `${g.dur}min`) : `${g.dur / 60}h`;
export const progTexto = ps => (ps || []).map(g => `${g.txt} | ${durTexto(g)} | ${regraTexto(g.r)}`).join('\n');

const apto = (st, sabOk) => st.tipo === 'trabalha' || (sabOk && st.tipo === 'sabado');
// primeiro dia, a partir de 'de', em que a pessoa trabalha (no máximo 7 dias à frente)
function proximoUtil(p, de, cfg) {
  for (let i = 0; i < 7; i++) { const d = addDias(de, i); if (statusDia(p, d, cfg).tipo === 'trabalha') return d; }
  return '';
}

// modelo de rotina de jardim e manutenção; as datas de início são espalhadas a partir de hoje para os serviços não caírem todos no mesmo dia
export function modeloProg(hoje) {
  const prox = (d, de) => { for (let i = 0; i < 8; i++) { const x = addDias(de, i); if (DIAS[dow(x)] === d) return x; } return de; };
  const a = addDias(hoje, 1), l = (txt, dur, regra, desde) => `${txt} | ${dur} | ${regra} desde ${desde}`;
  return [
    `Alimentar os animais | 25min | todo dia`,
    `Jardineiras do estacionamento (1 por dia, todas externas) | 1h30 | todo dia`,
    l('Manutenção do jardim área 1 (casa do lixo até frente da escola, portaria 02)', '3h', 'a cada 10 dias', a),
    l('Manutenção do jardim da frente da escola até o Dahma', '2h', 'toda segunda', prox('seg', a)),
    l('Manutenção das palmeiras arecas (reparo de folhas e limpeza)', '4h', '1 vez por mês', addDias(hoje, 6)),
    l('Manutenção do jardim do fundo do ginásio até a área das bicicletas', '?', 'a cada 15 dias', addDias(hoje, 3)),
    l('Manutenção da jardineira 1 do 3º pavimento', '?', 'a cada 2 semanas na terça', prox('ter', a)),
    l('Manutenção da jardineira 2 do 3º pavimento', '?', 'a cada 2 semanas na quarta', prox('qua', a)),
    l('Manutenção do estacionamento (sábado de plantão)', '?', '1 vez por mês no sábado', a),
    l('Limpeza do depósito, junto com o Luciano', '?', 'a cada 15 dias', addDias(hoje, 4)),
    l('Oliveira: ver galhos secos e regar', '?', 'toda semana', addDias(hoje, 2)),
  ].join('\n');
}

// rodízio de manutenção por dia da semana: banheiros/descargas e bebedouros (seg térreo, ter 1º, qua 2º, qui 3º pavimento, sex ginásio),
// grades (térreo seg/qua/sex, 3º pavimento ter/qui) e aquecedor a cada 15 dias (começa na próxima segunda)
export const RODIZIO_FIXAS = /conferir banheiros|manuten[cç][aã]o dos bebedouros|manuten[cç][aã]o (?:do )?aquecedor|manuten[cç][aã]o das grades/i;
export function modeloRodizio(hoje) {
  const seg = addDias(hoje, ((8 - dow(hoje)) % 7) || 7);   // próxima segunda-feira (depois de hoje)
  const locais = [['segunda', 'Térreo'], ['terça', '1º pavimento'], ['quarta', '2º pavimento'], ['quinta', '3º pavimento'], ['sexta', 'Ginásio']];
  const grades = { segunda: 'Térreo', terça: '3º pavimento', quarta: 'Térreo', quinta: '3º pavimento', sexta: 'Térreo' };
  const l = (txt, dur, regra, desde) => `${txt} | ${dur} | ${regra} desde ${desde}`;
  return [
    ...locais.map(([d, loc]) => l(`CONFERIR BANHEIROS · DESCARGAS/TORNEIRAS/RALOS/CHUVEIROS · ${loc.toUpperCase()}`, '1h', `toda ${d}`, hoje)),
    ...locais.map(([d, loc]) => l(`MANUTENÇÃO DOS BEBEDOUROS · ${loc.toUpperCase()}`, '1h', `toda ${d}`, hoje)),
    ...Object.entries(grades).map(([d, loc]) => l(`MANUTENÇÃO DAS GRADES · ${loc.toUpperCase()} (passar vaselina)`, '1h30', `toda ${d}`, hoje)),
    l('MANUTENÇÃO AQUECEDOR · MANUTENÇÃO PREVENTIVA', '1h', 'a cada 15 dias', seg),
  ].join('\n');
}

// o serviço cai neste dia? (regra que cai em dia sem expediente passa para o próximo dia de trabalho)
export function vence(g, p, iso, cfg) {
  const r = g.r, st = statusDia(p, iso, cfg);
  if (iso < r.ref) return false;
  if (r.t === 'dia') {
    if (st.tipo !== 'trabalha') return false;
    for (let i = 0; i < 7; i++) {
      const c = addDias(iso, -i);
      if (c >= r.ref && diasEntre(r.ref, c) % r.n === 0 && proximoUtil(p, c, cfg) === iso) return true;
    }
    return false;
  }
  if (r.t === 'sem') {
    if (DIAS[dow(iso)] !== r.d || diasEntre(segundaDe(r.ref), segundaDe(iso)) / 7 % r.n !== 0) return r.d === 'sab' ? false : semDeslocado(g, p, iso, cfg);
    return apto(st, r.d === 'sab') || semDeslocado(g, p, iso, cfg);
  }
  // mensal: primeiro dia do mês (a partir da referência) que serve para o serviço
  if (!apto(st, r.d === 'sab')) return false;
  if (r.d && DIAS[dow(iso)] !== r.d) return false;
  const ini = iso.slice(0, 8) + '01', de = ini < r.ref ? r.ref : ini;
  for (let d = de; d.slice(0, 7) === iso.slice(0, 7); d = addDias(d, 1)) {
    const s = statusDia(p, d, cfg);
    if (apto(s, r.d === 'sab') && (!r.d || DIAS[dow(d)] === r.d)) return d === iso;
  }
  return false;
}
// semanal que caiu em folga: faz no próximo dia de trabalho da mesma semana
function semDeslocado(g, p, iso, cfg) {
  const r = g.r; if (r.d === 'sab' || statusDia(p, iso, cfg).tipo !== 'trabalha') return false;
  const seg = segundaDe(iso);
  const alvo = addDias(seg, DIAS.indexOf(r.d) - 1);
  if (alvo >= iso || diasEntre(segundaDe(r.ref), seg) / 7 % r.n !== 0 || alvo < r.ref) return false;
  return statusDia(p, alvo, cfg).tipo !== 'trabalha' && proximoUtil(p, alvo, cfg) === iso;
}

export function proximaData(g, p, de, cfg, max = 130) {
  for (let i = 0; i < max; i++) { const d = addDias(de, i); if (vence(g, p, d, cfg)) return d; }
  return '';
}

// encaixa os serviços programados no tempo livre do turno (descontando tarefas fixas); um serviço pode atravessar o intervalo
function encaixar(turno, fixas, servicos) {
  let livres = limparTurno(turno).map(([a, b]) => [minutos(a), minutos(b)]);
  for (const f of fixas) {
    const a = minutos(f.ini), b = minutos(f.fim), novo = [];
    for (const [x, y] of livres) {
      if (b <= x || a >= y) { novo.push([x, y]); continue; }
      if (a > x) novo.push([x, a]);
      if (b < y) novo.push([b, y]);
    }
    livres = novo;
  }
  const fmt = m => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`, out = [];
  let fimTurno = limparTurno(turno).length ? minutos(limparTurno(turno).slice(-1)[0][1]) : 0;
  for (const g of servicos) {
    let falta = g.dur, ini = null, fim = 0, excede = false;
    while (falta > 0 && livres.length) {
      const [x, y] = livres[0], uso = Math.min(falta, y - x);
      if (ini === null) ini = x;
      fim = x + uso; falta -= uso;
      if (x + uso >= y) livres.shift(); else livres[0] = [x + uso, y];
    }
    if (falta > 0) { excede = true; if (ini === null) ini = fimTurno; fim = Math.min(23 * 60 + 59, Math.max(fim, fimTurno) + falta); fimTurno = fim; }
    out.push({ ini: fmt(ini), fim: fmt(Math.max(fim, ini + 1)), txt: g.txt + (g.semDur ? ' (duração a definir)' : '') + (excede ? ' (passa do horário)' : ''), id: 'p' + g.id, prog: true });
  }
  return out;
}

export function tarefasDia(p, iso, cfg) {
  const st = statusDia(p, iso, cfg);
  const devidos = () => (p.prog || []).filter(g => vence(g, p, iso, cfg));
  if (st.tipo === 'trabalha') {
    const fixas = (p.tarefas || []).map(t => ({ ...t, id: taskId(t) }));
    return [...fixas, ...encaixar(st.turno, fixas, devidos())].sort((a, b) => minutos(a.ini) - minutos(b.ini));
  }
  if (st.tipo === 'sabado' && st.turno.length) {
    const ini = st.turno[0][0], fim = st.turno[st.turno.length - 1][1];
    const extras = encaixar(st.turno, [], devidos());
    const comeco = extras.length ? extras[extras.length - 1].fim : ini;
    const t = { ini: comeco < fim ? comeco : ini, fim, txt: `Limpeza geral — ${p.areaSab || 'área definida na escala de sábado'}` };
    return [...extras, { ...t, id: taskId({ ini, txt: t.txt }) }];
  }
  return [];
}

// "07:00-07:30 | Ronda dos banheiros" (uma por linha) -> tarefas
export function parseTarefas(txt) {
  const out = [];
  for (const l of String(txt || '').split('\n')) {
    const m = /^\s*(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})\s*\|\s*(.+?)\s*$/.exec(l);
    if (!m) continue;
    const ini = hora(m[1]), fim = hora(m[2]);
    if (ini && fim && minutos(fim) > minutos(ini)) out.push({ ini, fim, txt: m[3].slice(0, 160) });
  }
  return out.slice(0, MAX_TAREFAS);
}
export const tarefasTexto = ts => (ts || []).map(t => `${t.ini}-${t.fim} | ${t.txt}`).join('\n');

const txt = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

// Confere e limpa o arquivo importado (nada de HTML, tamanhos limitados). Lança erro com mensagem em português.
export function validarImport(dados, novoId) {
  if (!dados || typeof dados !== 'object' || !Array.isArray(dados.pessoas)) throw new Error('Arquivo sem a lista "pessoas".');
  if (!dados.pessoas.length) throw new Error('A lista de pessoas está vazia.');
  if (dados.pessoas.length > MAX_PESSOAS) throw new Error(`Máximo de ${MAX_PESSOAS} pessoas.`);
  const ids = new Set();
  const pessoas = dados.pessoas.map((p, i) => {
    const nome = txt(p?.nome, 60);
    if (!nome) throw new Error(`Pessoa ${i + 1} sem nome.`);
    let id = txt(p.id, 40).replace(/[^\w-]/g, '') || novoId();
    while (ids.has(id)) id = novoId();
    ids.add(id);
    const folga = DIAS.slice(1, 6).includes(p.folga) ? p.folga : '';
    return { id, nome, funcao: txt(p.funcao, 60), setor: txt(p.setor, 60), grupo: txt(p.grupo, 4).toUpperCase(), folga, vaga: !!p.vaga,
      turno: limparTurno(p.turno), areaSab: txt(p.areaSab, 160),
      tarefas: (Array.isArray(p.tarefas) ? p.tarefas : []).slice(0, MAX_TAREFAS).map(t => ({ ini: hora(t?.ini), fim: hora(t?.fim), txt: txt(t?.txt, 160) }))
        .filter(t => t.ini && t.fim && t.txt && minutos(t.fim) > minutos(t.ini)),
      prog: (Array.isArray(p.prog) ? p.prog : []).slice(0, MAX_TAREFAS).map(g => {
        const r = g?.r || {}, tt = ['dia', 'sem', 'mes'].includes(r.t) ? r.t : 'dia', ref = /^\d{4}-\d{2}-\d{2}$/.test(r.ref || '') ? r.ref : '';
        return { id: txt(g?.id, 12).replace(/[^\w]/g, '') || hashId(g?.txt), txt: txt(g?.txt, 160), dur: Math.min(720, Math.max(5, +g?.dur || 60)), semDur: !!g?.semDur,
          r: { t: tt, n: Math.min(120, Math.max(1, +r.n || 1)), d: DIAS.slice(1, 7).includes(r.d) ? r.d : '', ref } };
      }).filter(g => g.txt && g.r.ref) };
  });
  const s = dados.sabado || {};
  const inicio = /^\d{4}-\d{2}-\d{2}$/.test(s.inicio || '') && dow(s.inicio) === 6 ? s.inicio : '';
  const sabado = { inicio, ordem: (Array.isArray(s.ordem) ? s.ordem : []).map(g => txt(g, 4).toUpperCase()).filter(Boolean).slice(0, 8), turno: limparTurno(s.turno) };
  const checklists = {};
  for (const [k, v] of Object.entries(dados.checklists && typeof dados.checklists === 'object' ? dados.checklists : {}).slice(0, 12))
    if (Array.isArray(v)) checklists[txt(k, 40)] = v.slice(0, 20).map(x => txt(x, 80)).filter(Boolean);
  return { pessoas, sabado, checklists };
}

// 42h por semana: 8h24 por dia. Semana sem sábado = 5 dias; semana de plantão = 4 dias + sábado (também 8h24).
export const DIA_42_MIN = 504;
// Mantém as entradas e o intervalo e acerta só a última saída para o dia fechar em 8h24. Se não couber no dia, devolve igual.
export function ajustarDia(turno, alvo = DIA_42_MIN) {
  const t = limparTurno(turno);
  if (!t.length) return t;
  const antes = t.slice(0, -1).reduce((s, [a, b]) => s + minutos(b) - minutos(a), 0), ini = minutos(t[t.length - 1][0]), fim = ini + alvo - antes;
  if (fim <= ini || fim > 23 * 60 + 59) return t;
  return [...t.slice(0, -1), [t[t.length - 1][0], `${pad(Math.floor(fim / 60))}:${pad(fim % 60)}`]];
}

// ---------- escala avulsa (dias e horários escolhidos na hora; as pessoas são distribuídas pelas áreas) ----------
export const MAX_DIAS_AV = 31, MAX_AREAS_AV = 20, MAX_AVULSAS = 30;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

// Horas de um dia da escala avulsa (em minutos): 1º período (saída menos entrada, descontada a pausa) mais o 2º período, se houver.
// O 2º período precisa ser válido e começar depois do fim do 1º; se não for, devolve 0 (a tela mostra o erro).
export function minutosAvulso(ini, fim, pausa = 0, ib = '', fb = '') {
  const a = minutos(hora(ini)), b = minutos(hora(fim)), p = Math.min(Math.max(Math.round(+pausa || 0), 0), 600);
  if (!(Number.isFinite(a) && Number.isFinite(b) && b > a)) return 0;
  let m = b - a - p;
  if (ib || fb) {
    const c = minutos(hora(ib)), d = minutos(hora(fb));
    if (!(Number.isFinite(c) && Number.isFinite(d) && d > c && c >= b)) return 0;
    m += d - c;
  }
  return Math.max(0, m);
}

// Limpa os dias digitados: data válida, horário válido, sem repetir data, em ordem.
// Com dividir (duas escalas ao mesmo tempo), o 2º horário (ini2, fim2, pausa2) também precisa ser válido.
const pausaOk = v => Math.min(Math.max(Math.round(+v || 0), 0), 600);
export function limparDiasAv(dias, dividir = false) {
  const vistos = new Set(), out = [];
  for (const x of Array.isArray(dias) ? dias : []) {
    const d = String(x?.d || '');
    if (!DATA_RE.test(d) || vistos.has(d)) continue;
    const item = { d, ini: hora(x?.ini), fim: hora(x?.fim), pausa: pausaOk(x?.pausa) };
    if (x?.ib || x?.fb) Object.assign(item, { ib: hora(x.ib), fb: hora(x.fb) });   // 2º período preenchido pela metade: o dia fica de fora até corrigir
    if (!minutosAvulso(item.ini, item.fim, item.pausa, item.ib, item.fb)) continue;
    if (dividir) {
      const t2 = { ini2: hora(x?.ini2), fim2: hora(x?.fim2), pausa2: pausaOk(x?.pausa2) };
      if (x?.ib2 || x?.fb2) Object.assign(t2, { ib2: hora(x.ib2), fb2: hora(x.fb2) });
      if (!minutosAvulso(t2.ini2, t2.fim2, t2.pausa2, t2.ib2, t2.fb2)) continue;
      Object.assign(item, t2);
    }
    vistos.add(d); out.push(item);
  }
  return out.sort((a, b) => a.d.localeCompare(b.d)).slice(0, MAX_DIAS_AV);
}
export const areasDeTexto = t => (Array.isArray(t) ? t : String(t || '').split('\n')).map(s => String(s).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 80)).filter(Boolean).slice(0, MAX_AREAS_AV);

// Distribui as pessoas pelas áreas de cada dia. modo 'rodizio': a área gira a cada dia; 'fixo': cada um fica sempre na mesma área.
// pularFolga: quem está de folga (ou folga compensatória) naquele dia não entra e vai para "fora".
// dividir: duas escalas ao mesmo tempo (turma 1 e turma 2, cada uma com seu horário). turmaDe = { idDaPessoa: '1' | '2' } fixa a turma de alguém;
// as demais são repartidas para as turmas ficarem com o mesmo número de pessoas. trocar: de um dia para o outro as duas turmas trocam de horário.
export function gerarAvulsa({ dias, pessoas, areas, modo = 'rodizio', pularFolga = true, dividir = false, turmaDe = {}, trocar = false }, cfg) {
  const ordem = [...pessoas].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
  const ars = areasDeTexto(areas);
  return limparDiasAv(dias, dividir).map((dia, k) => {
    const hor = { 1: { ini: dia.ini, fim: dia.fim, pausa: dia.pausa, ib: dia.ib, fb: dia.fb }, 2: dividir ? { ini: dia.ini2, fim: dia.fim2, pausa: dia.pausa2, ib: dia.ib2, fb: dia.fb2 } : null };
    const min = minutosAvulso(dia.ini, dia.fim, dia.pausa, dia.ib, dia.fb), min2 = dividir ? minutosAvulso(dia.ini2, dia.fim2, dia.pausa2, dia.ib2, dia.fb2) : 0, fora = [], lista = [];
    for (const p of ordem) {
      const tipo = statusDia(p, dia.d, cfg).tipo;
      if (pularFolga && (tipo === 'folga' || tipo === 'compensatoria')) fora.push({ nome: p.nome, motivo: tipo === 'folga' ? 'folga' : 'folga compensatória' });
      else lista.push(p);
    }
    const turma = new Map();
    if (!dividir) lista.forEach(p => turma.set(p.id, 1));
    else {
      const n = { 1: 0, 2: 0 };
      for (const p of lista) { const t = String(turmaDe?.[p.id] || ''); if (t === '1' || t === '2') { turma.set(p.id, +t); n[t]++; } }
      for (const p of lista) if (!turma.has(p.id)) { const t = n[1] <= n[2] ? 1 : 2; turma.set(p.id, t); n[t]++; }
      if (trocar && k % 2) for (const id of turma.keys()) turma.set(id, 3 - turma.get(id));   // dias ímpares: as duas turmas trocam de horário
    }
    const pos = { 1: 0, 2: 0 };
    const itens = lista.map(p => {
      const t = turma.get(p.id), i = pos[t]++, h = hor[t];
      return { id: p.id, nome: p.nome, funcao: p.funcao || '', turma: t, ini: h.ini, fim: h.fim, pausa: h.pausa, ...(h.ib ? { ib: h.ib, fb: h.fb } : {}), min: t === 1 ? min : min2,
        area: ars.length ? ars[(modo === 'fixo' ? i : i + k) % ars.length] : '' };
    }).sort((a, b) => a.turma - b.turma);
    return { ...dia, min, min2, itens, fora };
  });
}

// Total de horas de cada pessoa em todos os dias da escala.
export function totaisAvulsa(dias) {
  const m = new Map();
  for (const d of dias) for (const it of d.itens) {
    const t = m.get(it.id) || { id: it.id, nome: it.nome, funcao: it.funcao, dias: 0, min: 0 };
    t.dias++; t.min += it.min; m.set(it.id, t);
  }
  return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Avisos de teto: soma, por semana, o expediente normal da pessoa com as horas da escala avulsa nos dias em que ela não trabalharia.
export function avisosAvulsa(dias, pessoas, cfg) {
  const porId = new Map(pessoas.map(p => [p.id, p])), sem = new Map(), out = [];
  for (const d of dias) for (const it of d.itens) {
    const p = porId.get(it.id); if (!p) continue;
    const seg = segundaDe(d.d), k = `${it.id}|${seg}`, r = sem.get(k) || { p, seg, extra: 0 };
    if (!statusDia(p, d.d, cfg).turno.length) r.extra += it.min;   // dia sem expediente normal: as horas somam na semana
    sem.set(k, r);
  }
  const grupos = new Map();   // semana + total de horas -> nomes
  for (const { p, seg, extra } of sem.values()) {
    if (!extra) continue;
    const total = horasSemana(p, seg, cfg) + extra;
    if (total <= TETO_MIN) continue;
    const k = `${seg}|${total}`, g = grupos.get(k) || { seg, total, nomes: [] };
    g.nomes.push(p.nome); grupos.set(k, g);
  }
  for (const g of [...grupos.values()].sort((x, y) => x.seg.localeCompare(y.seg) || x.total - y.total))
    out.push(`Semana de ${g.seg.slice(8)}/${g.seg.slice(5, 7)}: ${g.nomes.sort((x, y) => x.localeCompare(y, 'pt-BR')).join(', ')} ${g.nomes.length > 1 ? 'chegam' : 'chega'} a ${fmtHoras(g.total)}`);
  return out;
}
