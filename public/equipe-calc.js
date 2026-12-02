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

export function tarefasDia(p, iso, cfg) {
  const st = statusDia(p, iso, cfg);
  if (st.tipo === 'trabalha') return (p.tarefas || []).map(t => ({ ...t, id: taskId(t) })).sort((a, b) => minutos(a.ini) - minutos(b.ini));
  if (st.tipo === 'sabado' && st.turno.length) {
    const ini = st.turno[0][0], fim = st.turno[st.turno.length - 1][1];
    const t = { ini, fim, txt: `Limpeza geral — ${p.areaSab || 'área definida na escala de sábado'}` };
    return [{ ...t, id: taskId(t) }];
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
        .filter(t => t.ini && t.fim && t.txt && minutos(t.fim) > minutos(t.ini)) };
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
