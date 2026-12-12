// Cálculo do ponto (sem tela e sem Firebase, para poder ser testado): batidas -> dias -> atrasos, faltas e saldo de horas.
// Hora de Alagoas/Sergipe/Brasília = UTC-3 o ano todo (sem horário de verão).
export const PT0 = { tol: 10, inter: 60, folgas: '' };   // tolerância (min), intervalo (min), folgas "AAAA-MM-DD, ..."
const OFF = 3 * 3600e3;
export const dataLocal = ms => new Date(ms - OFF).toISOString();
export const diaDe = ms => dataLocal(ms).slice(0, 10);
export const horaDe = ms => dataLocal(ms).slice(11, 16);
export const msDe = (dia, hora) => Date.parse(`${dia}T${hora || '12:00'}:00-03:00`);
export const tm = hhmm => { const x = /^(\d\d):(\d\d)$/.exec(String(hhmm || '')); return x ? +x[1] * 60 + +x[2] : NaN; };
export const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.round(m) % 60).padStart(2, '0')}`;
export const mesDe = ms => diaDe(ms).slice(0, 7);
export const limitesMes = mes => ({ ini: msDe(`${mes}-01`, '00:00'), fim: msDe(`${somaMes(mes, 1)}-01`, '00:00') });
export function somaMes(m, n) { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1)); return d.toISOString().slice(0, 7); }
const folgasSet = cfg => new Set(String(cfg.folgas || '').split(/[\s,;]+/).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x)));
export const temJornada = p => !!p && Number.isFinite(tm(p.e)) && Number.isFinite(tm(p.s)) && tm(p.s) > tm(p.e);
export const jornadaMin = (p, cfg) => tm(p.s) - tm(p.e) - (cfg.inter ?? PT0.inter);
// dias de trabalho do mês até "ateIso" (inclusive): dias da semana marcados na pessoa (padrão seg-sex), sem folgas
export function diasDoMes(mes, p, cfg, ateIso) {
  const dias = String(p.dias || '12345'), fol = folgasSet(cfg), out = [], n = new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate();
  for (let d = 1; d <= n; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`; if (iso > ateIso) break;
    const w = new Date(iso + 'T12:00:00Z').getUTCDay();
    if (dias.includes(String(w)) && !fol.has(iso)) out.push(iso);
  }
  return out;
}
// batidas: [{ms, pid?, email?, via}] ; justs: [{pid, d, mot}]
export const dasPessoa = (batidas, p) => batidas.filter(b => (b.pid && b.pid === p.id) || (b.email && p.email && String(b.email).toLowerCase() === String(p.email).toLowerCase()));
export function umDia(p, iso, bs, justs, cfg, hojeIso) {
  const c = { ...PT0, ...cfg }, J = jornadaMin(p, c), r = bs.filter(b => diaDe(b.ms) === iso).sort((a, z) => a.ms - z.ms);
  const jus = justs.find(j => j.pid === p.id && j.d === iso);
  const o = { d: iso, n: r.length, E: r.length ? horaDe(r[0].ms) : '', S: r.length > 1 ? horaDe(r[r.length - 1].ms) : '', J, atraso: 0, saldo: 0, falta: false, jus: jus ? jus.mot || 'Justificada' : '', aberto: false, semSaida: false, trab: 0, extra: 0, vias: [...new Set(r.map(b => b.via))] };
  if (!r.length) { if (iso >= hojeIso) { o.aberto = iso === hojeIso; return o; } if (!jus) { o.falta = true; o.saldo = -J; } return o; }
  const ea = tm(o.E) - tm(p.e); if (ea > c.tol) o.atraso = ea;
  if (r.length < 2) { if (iso === hojeIso) o.aberto = true; else o.semSaida = true; return o; }
  o.trab = tm(o.S) - tm(o.E) - c.inter;
  let s = o.trab - J; if (Math.abs(s) <= c.tol) s = 0; o.saldo = s;
  const ex = tm(o.S) - tm(p.s); if (ex >= 30) o.extra = ex;   // ficou 30 min ou mais depois do fim da jornada
  return o;
}
export function resumoMes(p, mes, batidas, justs, cfg, hojeIso) {
  const c = { ...PT0, ...cfg }, bs = dasPessoa(batidas, p), r = { sal: 0, prev: 0, trab: 0, at: 0, atm: 0, fa: 0, ju: 0, sem: 0, ant: +p.ant || 0, dias: [] };
  if (!temJornada(p)) return { ...r, semJornada: true, acum: r.ant };
  diasDoMes(mes, p, c, hojeIso).forEach(iso => {
    const x = umDia(p, iso, bs, justs, c, hojeIso); r.dias.push(x);
    if (x.atraso) { r.at++; r.atm += x.atraso; }
    if (x.semSaida) r.sem++;
    if (x.aberto || x.semSaida) return;
    if (x.jus && !x.n) { r.ju++; return; }
    r.prev += x.J; r.trab += x.trab; r.sal += x.saldo; if (x.falta) r.fa++;
  });
  r.acum = r.ant + r.sal; return r;
}
export function tipoDaBatida(bsDoDia, ms) { const i = bsDoDia.findIndex(b => b.ms === ms); return i === 0 ? 'Entrada' : i === bsDoDia.length - 1 && bsDoDia.length > 1 ? 'Saída' : 'Batida'; }
export const fmtSaldo = m => { const s = m < 0 ? '−' : m > 0 ? '+' : '', a = Math.abs(Math.round(m)), hh = Math.floor(a / 60), mm = a % 60; return s + (hh ? hh + ' h' : '') + (mm || !hh ? (hh ? ' ' : '') + mm + ' min' : ''); };
export const fmtDur = m => { m = Math.round(m); const hh = Math.floor(Math.abs(m) / 60), mm = Math.abs(m) % 60; return hh + ' h' + (mm ? ' ' + mm + ' min' : ''); };
