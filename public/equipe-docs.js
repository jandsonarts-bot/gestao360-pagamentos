// Documentos da aba "Equipe de apoio": imprimir, baixar em PDF e enviar pelo WhatsApp (relatório individual, geral do dia,
// semana, sábados e escala de serviço). Tudo grátis: o PDF é montado no próprio aparelho (pdf-lib) e o WhatsApp abre com o texto pronto.
import { state } from './store.js';
import * as C from './equipe-calc.js';
import { initAvulsa, vAvulsa, vHistorico, nHistorico, docAvulsa, docPrevia, avActs, avChanges } from './escala-avulsa.js';

let h; // utilidades do app.js
export const initDocs = util => { h = util; initAvulsa({ h, A, save, uid, botoes }); };

const A = () => (state.apoio ??= { pessoas: [], sabado: {}, checklists: {}, reg: {} });
const R = (iso, id) => A().reg?.[iso]?.[id];
const DATA_OK = /^\d{4}-\d{2}-\d{2}$/;
const br = iso => iso.split('-').reverse().join('/');
const curto = iso => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const nomeDia = iso => C.DIAS_NOME[C.DIAS[C.dow(iso)]];
const CURTO = { dom: 'Dom', seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb' };
const FEITO = '[ X ]', NAO = '[    ]';

// ---------- montagem dos documentos ----------
// doc = { titulo, sub, info: [texto], secoes: [{ titulo, cols, larg, linhas }], obs, ass: [texto], arq, texto, paisagem }
function itensDia(p, iso) {
  const a = A(), st = C.statusDia(p, iso, a.sabado), ts = C.tarefasDia(p, iso, a.sabado), feitos = new Set(R(iso, p.id)?.f || []);
  const itens = ts.map(t => ({ ini: C.minutos(t.ini), t }));
  for (let i = 0; i + 1 < st.turno.length; i++) itens.push({ ini: C.minutos(st.turno[i][1]), pausa: [st.turno[i][1], st.turno[i + 1][0]] });
  itens.sort((x, y) => x.ini - y.ini);
  return { st, ts, feitos, itens };
}

function docRel(p, iso) {
  const { st, ts, feitos, itens } = itensDia(p, iso), o = R(iso, p.id)?.o || '', nf = ts.filter(t => feitos.has(t.id)).length;
  const linhas = itens.map(i => i.pausa ? [`${i.pausa[0]}–${i.pausa[1]}`, 'Intervalo', '', ''] : [`${i.t.ini}–${i.t.fim}`, i.t.txt, feitos.has(i.t.id) ? FEITO : NAO, '']);
  return { titulo: 'Relatório do dia', nome: p.nome,
    sub: [p.funcao, p.setor, p.grupo ? 'Grupo ' + p.grupo : ''].filter(Boolean).join(' · '),
    info: [`${nomeDia(iso)}, ${br(iso)} — ${st.rotulo}`, st.turno.length ? `Horário: ${C.fmtTurno(st.turno)} (${C.fmtHoras(C.horasMin(st.turno))})` : ''].filter(Boolean),
    secoes: ts.length ? [{ cols: ['Horário', 'Atividade', 'Feito', 'Visto'], larg: [16, 56, 14, 14], linhas }] : [],
    vazio: ts.length ? '' : 'Sem tarefas neste dia.', resumo: ts.length ? `${nf} de ${ts.length} tarefas feitas.` : '',
    obs: o, ass: [`${p.nome}\nResponsável pelas tarefas`, 'Coordenação\nConferido'],
    arq: `Relatorio ${p.nome} ${iso}`,
    texto: [`*RELATÓRIO DO DIA — ${p.nome}*`, `${nomeDia(iso)}, ${br(iso)} · Colégio Vita (Gestão 360)`, [p.funcao, p.setor].filter(Boolean).join(' · '),
      `${st.rotulo}${st.turno.length ? ` · Horário: ${C.fmtTurno(st.turno)}` : ''}`,
      ts.length ? `\nTarefas (${nf}/${ts.length}):\n${ts.map(t => `${feitos.has(t.id) ? '✔' : '○'} ${t.ini}–${t.fim} ${t.txt}`).join('\n')}` : '',
      o ? `\nObservação: ${o}` : ''].filter(x => x !== '').join('\n') };
}

function docGeral(iso) {
  const a = A(), secoes = [], resumo = [], txt = [];
  for (const p of a.pessoas) {
    const { st, ts, feitos } = itensDia(p, iso), nf = ts.filter(t => feitos.has(t.id)).length, o = R(iso, p.id)?.o || '';
    resumo.push([p.nome + (p.vaga ? ' (vaga)' : ''), p.funcao || '', st.turno.length ? C.fmtTurno(st.turno) : '—', st.tipo === 'trabalha' || st.tipo === 'sabado' ? st.rotulo : st.rotulo.split(' — ')[0].split(' · ')[0], ts.length ? `${nf}/${ts.length}` : '—', o]);
    txt.push(`• ${p.nome}: ${st.turno.length ? C.fmtTurno(st.turno) : st.rotulo.split(' · ')[0]}${ts.length ? ` — ${nf}/${ts.length} tarefas` : ''}${o ? ` — Obs.: ${o}` : ''}`);
  }
  secoes.push({ titulo: 'Resumo da equipe', cols: ['Pessoa', 'Função', 'Horário', 'Situação', 'Tarefas', 'Observação'], larg: [20, 16, 18, 18, 9, 28], linhas: resumo });
  for (const p of a.pessoas) {
    const { ts, feitos, itens } = itensDia(p, iso);
    if (!ts.length) continue;
    secoes.push({ titulo: p.nome, cols: ['Horário', 'Atividade', 'Feito', 'Visto'], larg: [16, 56, 14, 14],
      linhas: itens.map(i => i.pausa ? [`${i.pausa[0]}–${i.pausa[1]}`, 'Intervalo', '', ''] : [`${i.t.ini}–${i.t.fim}`, i.t.txt, feitos.has(i.t.id) ? FEITO : NAO, '']) });
  }
  return { titulo: 'Relatório geral do dia', nome: 'Equipe de apoio', sub: `${nomeDia(iso)}, ${br(iso)}`, info: [], secoes, obs: '',
    ass: ['Supervisão\nConferido', 'Coordenação\nVisto'], arq: `Relatorio geral ${iso}`,
    texto: [`*RELATÓRIO GERAL — EQUIPE DE APOIO*`, `${nomeDia(iso)}, ${br(iso)} · Colégio Vita (Gestão 360)`, '', ...txt].join('\n') };
}

function docSemana(seg, titulo = 'Horários da semana') {
  const a = A(), dias = [0, 1, 2, 3, 4, 5].map(i => C.addDias(seg, i));
  const linhas = a.pessoas.map(p => [p.nome + (p.grupo ? ` (G${p.grupo})` : ''), ...dias.map(d => {
    const st = C.statusDia(p, d, a.sabado);
    return st.turno.length ? C.fmtTurno(st.turno).replace(' e ', '\n') : (st.tipo === 'compensatoria' ? 'Folga comp.' : 'Folga');
  }), C.fmtHoras(C.horasSemana(p, seg, a.sabado))]);
  linhas.push(['Presentes', ...dias.map(d => String(a.pessoas.filter(p => C.statusDia(p, d, a.sabado).turno.length).length)), '']);
  const g = C.grupoPlantao(dias[5], a.sabado);
  return { titulo, nome: titulo, sub: `Semana de ${curto(seg)} a ${curto(dias[5])}${g ? ` · plantão de sábado: grupo ${g}` : ''}`, info: ['Teto de 42h por semana. Quem trabalha no sábado folga um dia útil da mesma semana.'],
    secoes: [{ cols: ['Pessoa', ...dias.map(d => `${CURTO[C.DIAS[C.dow(d)]]} ${curto(d)}`), 'Semana'], larg: [17, 12.5, 12.5, 12.5, 12.5, 12.5, 12.5, 8], linhas }],
    obs: '', ass: ['Supervisão', 'Coordenação'], paisagem: true, arq: `${titulo} ${seg}`,
    texto: [`*${titulo.toUpperCase()} — EQUIPE DE APOIO*`, `Semana de ${curto(seg)} a ${curto(dias[5])} · Colégio Vita`, '',
      ...dias.map(d => `*${CURTO[C.DIAS[C.dow(d)]]} ${curto(d)}*: ${a.pessoas.filter(p => C.statusDia(p, d, a.sabado).turno.length).map(p => `${p.nome} ${C.fmtTurno(C.statusDia(p, d, a.sabado).turno).replace(' e ', ' / ')}`).join('; ') || '—'}`)].join('\n') };
}

function docSabados() {
  const a = A(), s = a.sabado || {}, ini = C.addDias(C.segundaDe(h.hoje()), 5), lista = [];
  for (let i = 0; i < 10; i++) { const d = C.addDias(ini, 7 * i); if (d >= (s.inicio || '')) lista.push(d); }
  const linhas = lista.map(d => { const g = C.grupoPlantao(d, s), q = a.pessoas.filter(p => p.grupo === g);
    return [`${curto(d)}`, g || '—', q.map(p => `${p.nome} — ${p.areaSab || 'área a definir'} (folga ${C.DIAS_NOME[p.folga]?.toLowerCase() || 'na semana'})`).join('\n')]; });
  return { titulo: 'Rodízio de sábados', nome: 'Rodízio de sábados', sub: `Turno: ${C.fmtTurno(s.turno)} (${C.fmtHoras(C.horasMin(s.turno))})`, info: [`Ciclo ${(s.ordem || []).join(' → ')}`],
    secoes: [{ cols: ['Sábado', 'Grupo', 'Equipe do plantão'], larg: [12, 10, 78], linhas }], obs: '', ass: ['Supervisão', 'Coordenação'], arq: 'Rodizio de sabados',
    texto: [`*RODÍZIO DE SÁBADOS — EQUIPE DE APOIO*`, `Turno: ${C.fmtTurno(s.turno)}`, '', ...lista.map(d => `*${curto(d)}* grupo ${C.grupoPlantao(d, s)}: ${a.pessoas.filter(p => p.grupo === C.grupoPlantao(d, s)).map(p => p.nome).join(', ')}`)].join('\n') };
}

// ---------- gerador de escala de serviço ----------
const E = () => (A().escalas ??= {});
export const areaPadrao = (p, st) => st.tipo === 'sabado' ? (p.areaSab || '') : (p.setor || '');
export const areaEscala = (p, iso, st) => E()[iso]?.a?.[p.id] ?? areaPadrao(p, st);

function docEscalaDia(iso) {
  const a = A(), trab = [], folga = [];
  for (const p of a.pessoas) {
    const st = C.statusDia(p, iso, a.sabado);
    (st.turno.length ? trab : folga).push({ p, st });
  }
  trab.sort((x, y) => C.minutos(x.st.turno[0][0]) - C.minutos(y.st.turno[0][0]) || x.p.nome.localeCompare(y.p.nome));
  const nota = E()[iso]?.n || '', sat = C.dow(iso) === 6, g = sat ? C.grupoPlantao(iso, a.sabado) : '';
  const linhas = trab.map(({ p, st }) => [p.nome + (p.vaga ? ' (vaga)' : ''), p.funcao || '', C.fmtTurno(st.turno), areaEscala(p, iso, st), NAO]);
  const secoes = [{ cols: ['Pessoa', 'Função', 'Horário', 'Serviço / área', 'Ciente'], larg: [22, 16, 22, 30, 10], linhas }];
  if (folga.length) secoes.push({ titulo: 'Folga neste dia', cols: ['Pessoa', 'Motivo'], larg: [40, 60], linhas: folga.map(({ p, st }) => [p.nome, st.rotulo]) });
  return { titulo: 'Escala de serviço', nome: `${nomeDia(iso)}, ${br(iso)}`, sub: sat ? (g ? `Sábado de plantão do grupo ${g}` : 'Sábado') : 'Equipe de apoio',
    info: [`${trab.length} pessoa${trab.length === 1 ? '' : 's'} escalada${trab.length === 1 ? '' : 's'}`], secoes, obs: nota, ass: ['Supervisão', 'Coordenação'], arq: `Escala de servico ${iso}`,
    texto: [`*ESCALA DE SERVIÇO — ${nomeDia(iso).toUpperCase()} ${br(iso)}*`, 'Equipe de apoio · Colégio Vita', '',
      ...trab.map(({ p, st }) => `• ${p.nome} — ${C.fmtTurno(st.turno).replace(' e ', ' / ')}${areaEscala(p, iso, st) ? ` — ${areaEscala(p, iso, st)}` : ''}`),
      folga.length ? `\nFolga: ${folga.map(f => f.p.nome).join(', ')}` : '', nota ? `\nAviso: ${nota}` : '', '\nResponda *OK* para confirmar que viu a escala.'].filter(x => x !== '').join('\n') };
}

// programação de uma pessoa (semana ou mês) com os horários que o app encaixa em cada serviço
function docProg(p, ini, fim, titulo) {
  const a = A(), linhas = [], txt = [];
  for (let d = ini; d <= fim; d = C.addDias(d, 1)) {
    if (C.dow(d) === 0) continue;
    const st = C.statusDia(p, d, a.sabado), ts = C.tarefasDia(p, d, a.sabado), nome = `${CURTO[C.DIAS[C.dow(d)]]} ${curto(d)}`;
    if (!ts.length) { linhas.push([nome, '', st.tipo === 'trabalha' ? 'Sem serviços programados' : st.rotulo.split(' — ')[0], '']); continue; }
    ts.forEach((t, i) => linhas.push([i ? '' : nome, `${t.ini}–${t.fim}`, t.txt, NAO]));
    txt.push(`*${nome}*\n${ts.map(t => `○ ${t.ini}–${t.fim} ${t.txt}`).join('\n')}`);
  }
  const per = `${br(ini)} a ${br(fim)}`;
  return { titulo, nome: p.nome, sub: [p.funcao, p.setor].filter(Boolean).join(' · '),
    info: [`Período: ${per}`, 'Os horários são sugeridos pelo app: cada serviço entra no tempo livre do turno, depois das tarefas fixas.'],
    secoes: [{ cols: ['Dia', 'Horário', 'Serviço', 'Feito'], larg: [13, 17, 58, 12], linhas }],
    obs: '', ass: [`${p.nome}\nResponsável pelos serviços`, 'Coordenação\nConferido'], arq: `${titulo} ${p.nome} ${ini}`,
    texto: [`*${titulo.toUpperCase()} — ${p.nome}*`, `${per} · Colégio Vita (Gestão 360)`, '', ...txt].join('\n') };
}

export function construir(chave) {
  const [tipo, a, b] = String(chave || '').split(':');
  if (tipo === 'rel') { const p = A().pessoas.find(x => x.id === a); return p && DATA_OK.test(b) ? docRel(p, b) : null; }
  if (tipo === 'progsem' || tipo === 'progmes') {
    const p = A().pessoas.find(x => x.id === a); if (!p || !DATA_OK.test(b)) return null;
    if (tipo === 'progsem') { const seg = C.segundaDe(b); return docProg(p, seg, C.addDias(seg, 5), 'Programação da semana'); }
    const ini = b.slice(0, 8) + '01', ult = new Date(+b.slice(0, 4), +b.slice(5, 7), 0).getDate();
    return docProg(p, ini, b.slice(0, 8) + String(ult).padStart(2, '0'), 'Programação do mês');
  }
  if (tipo === 'geral') return DATA_OK.test(a) ? docGeral(a) : null;
  if (tipo === 'semana') return DATA_OK.test(a) ? docSemana(a) : null;
  if (tipo === 'sabados') return docSabados();
  if (tipo === 'escdia') return DATA_OK.test(a) ? docEscalaDia(a) : null;
  if (tipo === 'avulsa') return docAvulsa(a);
  if (tipo === 'avprev') return docPrevia();
  if (tipo === 'escsem') return DATA_OK.test(a) ? docSemana(a, 'Escala de serviço da semana') : null;
  return null;
}

// ---------- impressão ----------
const CSS = `body{font:13px/1.5 system-ui,Arial,sans-serif;color:#111;margin:24px;max-width:${'980px'}}
.top{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #1e6bff;padding-bottom:10px;margin-bottom:14px}.top b{font-size:19px}.top small{color:#667085;display:block;text-align:right}
h2{margin:6px 0 2px;font-size:18px}h3{margin:16px 0 4px;font-size:14px}.sub{color:#667085;margin-bottom:8px}.info{margin:2px 0}
table{width:100%;border-collapse:collapse;border:1px solid #c9d1e3;margin:6px 0}th{background:#eef2fb;text-align:left}th,td{padding:5px 7px;border:1px solid #d9dfeb;vertical-align:top}
.obs{margin-top:12px;border:1px solid #d9dfeb;border-radius:8px;padding:8px 10px;min-height:38px}
.ass{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:44px}.ass div{border-top:1px solid #111;padding-top:4px;text-align:center;font-size:12px;white-space:pre-line}
tr{page-break-inside:avoid}@media print{body{margin:10mm}}`;
const cel = t => h.esc(t).replace(/\n/g, '<br>');

function htmlDoc(d) {
  return `<div class="top"><b>Gestão 360</b><small>Colégio Vita<br>${h.esc(d.titulo)}</small></div>
    <h2>${h.esc(d.nome)}</h2>${d.sub ? `<div class="sub">${h.esc(d.sub)}</div>` : ''}${(d.info || []).map(i => `<div class="info">${h.esc(i)}</div>`).join('')}
    ${d.secoes.map(s => `${s.titulo ? `<h3>${h.esc(s.titulo)}</h3>` : ''}<table><thead><tr>${s.cols.map((c, i) => `<th style="width:${s.larg[i]}%">${h.esc(c)}</th>`).join('')}</tr></thead>
      <tbody>${s.linhas.map(r => `<tr>${r.map(c => `<td>${cel(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}
    ${d.vazio ? `<p>${h.esc(d.vazio)}</p>` : ''}${d.resumo ? `<p>${h.esc(d.resumo)}</p>` : ''}
    <div class="obs"><b>Observações:</b> ${d.obs ? h.esc(d.obs) : ''}</div>
    <div class="ass">${d.ass.map(x => `<div>${h.esc(x)}</div>`).join('')}</div>`;
}

export function imprimir(d) {
  const w = window.open('', '_blank');
  if (!w) return h.toast('Permita pop-ups para imprimir ou salvar em PDF.');
  w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${h.esc(d.titulo)} · ${h.esc(d.nome)}</title><style>${CSS}${d.paisagem ? '@page{size:A4 landscape}' : ''}</style></head><body>${htmlDoc(d)}</body></html>`);
  w.document.close(); w.focus(); setTimeout(() => w.print(), 400);
}

// ---------- PDF (pdf-lib, no próprio aparelho) ----------
let _lib;
const carregarPdfLib = () => window.PDFLib ? Promise.resolve(window.PDFLib) : (_lib ??= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'pdf-lib.min.js';
  s.onload = () => ok(window.PDFLib);
  s.onerror = () => { _lib = null; no(new Error('não consegui carregar o gerador de PDF (sem internet?).')); };
  document.head.append(s);
}));
const latin = s => String(s ?? '').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/→/g, '>').replace(/[•·]/g, '-').replace(/\r\n?/g, '\n').replace(/[^\n\x20-\x7e\xa1-\xff]/g, '?');

export async function pdfBytes(d) {
  const { PDFDocument, StandardFonts, rgb } = await carregarPdfLib();
  const doc = await PDFDocument.create();
  try { doc.setTitle(latin(`${d.titulo} - ${d.nome}`)); doc.setAuthor('Gestao 360 - Colegio Vita'); doc.setLanguage('pt-BR'); } catch {}   // leitores de tela usam título e idioma
  const f = await doc.embedFont(StandardFonts.Helvetica), b = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = d.paisagem ? 841.89 : 595.28, H = d.paisagem ? 595.28 : 841.89, M = 36, LW = W - 2 * M;
  const preto = rgb(.1, .1, .14), cinza = rgb(.4, .42, .5);
  let pg, y, pags = 0;
  const nova = () => {
    pg = doc.addPage([W, H]); pags++;
    if (pags === 1) {
      pg.drawRectangle({ x: 0, y: H - 56, width: W, height: 56, color: rgb(.12, .42, 1) });
      pg.drawText('Gestão 360', { x: M, y: H - 28, size: 18, font: b, color: rgb(1, 1, 1) });
      pg.drawText(latin(`Colégio Vita - ${d.titulo}`), { x: M, y: H - 45, size: 10, font: f, color: rgb(.85, .92, 1) });
      y = H - 56 - 22;
    } else { pg.drawText(latin(`${d.titulo} - ${d.nome}`), { x: M, y: H - 22, size: 8.5, font: f, color: cinza }); y = H - 40; }
  };
  const quebra = (txt, tam, fonte, larg) => {
    const out = [];
    for (const par of latin(txt).split('\n')) {
      let atual = '';
      for (let pal of par.split(' ')) {
        while (fonte.widthOfTextAtSize(pal, tam) > larg) {   // palavra maior que a coluna: parte em pedaços
          let n = pal.length; while (n > 1 && fonte.widthOfTextAtSize(pal.slice(0, n), tam) > larg) n--;
          if (atual) { out.push(atual); atual = ''; }
          out.push(pal.slice(0, n)); pal = pal.slice(n);
        }
        const t = atual ? `${atual} ${pal}` : pal;
        if (atual && fonte.widthOfTextAtSize(t, tam) > larg) { out.push(atual); atual = pal; } else atual = t;
      }
      out.push(atual);
    }
    return out;
  };
  const texto = (txt, { tam = 10.5, fonte = f, cor = preto, esp = 1.4 } = {}) => {
    for (const l of quebra(txt, tam, fonte, LW)) { if (y < M + 20) nova(); pg.drawText(l, { x: M, y, size: tam, font: fonte, color: cor }); y -= tam * esp; }
  };
  nova();
  texto(d.nome, { tam: 17, fonte: b }); y -= 2;
  if (d.sub) texto(d.sub, { tam: 11, cor: cinza });
  (d.info || []).forEach(i => texto(i, { tam: 10.5 }));
  y -= 6;
  for (const s of d.secoes) {
    if (s.titulo) { if (y < M + 60) nova(); texto(s.titulo, { tam: 12, fonte: b }); y -= 2; }
    const tam = d.grande ? 11 : s.cols.length > 6 ? 8 : 9.5, pad = 4, soma = s.larg.reduce((x, c) => x + c, 0), lw = s.larg.map(x => x / soma * LW), lh = tam * 1.3;
    const cab = () => {
      const alt = lh + pad * 2;
      if (y - alt < M) nova();
      pg.drawRectangle({ x: M, y: y - alt, width: LW, height: alt, color: rgb(.93, .95, .99) });
      let x = M; s.cols.forEach((c, i) => { pg.drawText(latin(c), { x: x + pad, y: y - pad - tam, size: tam, font: b, color: preto }); x += lw[i]; });
      y -= alt;
    };
    cab();
    for (const r of s.linhas) {
      const cs = r.map((c, i) => quebra(c, tam, f, lw[i] - pad * 2)), n = Math.max(1, ...cs.map(l => l.length)), alt = n * lh + pad * 2;
      if (y - alt < M) { nova(); cab(); }
      let x = M; cs.forEach((ls, i) => { ls.forEach((l, k) => pg.drawText(l, { x: x + pad, y: y - pad - tam - k * lh, size: tam, font: f, color: preto })); x += lw[i]; });
      pg.drawLine({ start: { x: M, y: y - alt }, end: { x: M + LW, y: y - alt }, thickness: .5, color: rgb(.8, .83, .9) });
      y -= alt;
    }
    y -= 12;
  }
  if (d.vazio) texto(d.vazio);
  if (d.resumo) texto(d.resumo, { fonte: b });
  y -= 4; texto('Observações:', { tam: 10.5, fonte: b });
  if (d.obs) texto(d.obs); else y -= 30;
  if (y < M + 70) nova();
  y -= 36;
  const col = (LW - 30) / 2;
  d.ass.forEach((a, i) => {
    const x = M + i * (col + 30);
    pg.drawLine({ start: { x, y }, end: { x: x + col, y }, thickness: .8, color: preto });
    quebra(a, 9, f, col).forEach((l, k) => pg.drawText(l, { x: x + (col - f.widthOfTextAtSize(l, 9)) / 2, y: y - 12 - k * 11, size: 9, font: f, color: preto }));
  });
  return doc.save();
}

const nomeArq = d => `${latin(d.arq).replace(/[\\/:*?"<>|]/g, '-').trim()}.pdf`;
async function arquivoPdf(d) { return new File([await pdfBytes(d)], nomeArq(d), { type: 'application/pdf' }); }
function baixarArquivo(file) {
  const u = URL.createObjectURL(file), l = document.createElement('a');
  l.href = u; l.download = file.name; document.body.append(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(u), 8000);
}

export async function baixarPdf(d) {
  try { h.toast('Montando o PDF...'); baixarArquivo(await arquivoPdf(d)); h.toast('PDF baixado'); }
  catch (e) { h.toast('Não foi possível gerar o PDF: ' + (e.message || e)); }
}

// Celular: abre o menu de compartilhar já com o PDF (escolhe o WhatsApp). Computador: baixa o PDF e abre o WhatsApp com o texto pronto.
export async function enviarZap(d) {
  const podeArquivo = !!navigator.canShare?.({ files: [new File(['x'], 'a.pdf', { type: 'application/pdf' })] });
  const w = podeArquivo ? null : window.open('', '_blank');   // a janela abre agora, no toque; o endereço entra depois
  try {
    h.toast('Montando o PDF...');
    const file = await arquivoPdf(d);
    if (podeArquivo && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], text: d.texto }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    baixarArquivo(file);
    const url = h.zapUrl('', d.texto);
    if (w && !w.closed) w.location.href = url; else window.open(url, '_blank', 'noopener');
    h.toast('PDF baixado: anexe-o na conversa do WhatsApp.');
  } catch (e) { w?.close(); h.toast('Não foi possível enviar: ' + (e.message || e)); }
}

// E-mail: no celular abre o compartilhar já com o PDF (escolhe o app de e-mail). No computador baixa o PDF e abre o e-mail com o texto pronto.
export async function enviarEmail(d) {
  const assunto = `${d.titulo || 'Relatório'}${d.nome ? ' — ' + d.nome : ''} · Colégio Vita`;
  const corpo = String(d.texto || '').replace(/\*/g, '');
  try {
    h.toast('Montando o PDF...');
    const file = await arquivoPdf(d);
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: assunto, text: corpo }); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    baixarArquivo(file);
    location.href = `mailto:?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
    h.toast('PDF baixado: anexe-o no e-mail.');
  } catch (e) { h.toast('Não foi possível preparar o e-mail: ' + (e.message || e)); }
}

// botões comuns (Imprimir, PDF, WhatsApp) de cada tela
export const botoes = (chave, peq = true) => `<span class="eq-docbtns">
  <button type="button" class="btn ${peq ? 'sm' : ''}" data-act="eqDoc" data-k="imprimir" data-doc="${h.esc(chave)}">${h.ic('baixar')}Imprimir</button>
  <button type="button" class="btn ${peq ? 'sm' : ''}" data-act="eqDoc" data-k="pdf" data-doc="${h.esc(chave)}">${h.ic('baixar')}PDF</button>
  <button type="button" class="btn ${peq ? 'sm' : ''}" data-act="eqDoc" data-k="zap" data-doc="${h.esc(chave)}">${h.ic('enviar')}WhatsApp</button>
  <button type="button" class="btn ${peq ? 'sm' : ''}" data-act="eqDoc" data-k="email" data-doc="${h.esc(chave)}">${h.ic('enviar')}E-mail</button></span>`;

export function acaoDoc(el) {
  const d = construir(el.dataset.doc);
  if (!d) return h.toast('Não foi possível montar o documento.');
  const k = el.dataset.k;
  if (k === 'imprimir') imprimir(d); else if (k === 'pdf') baixarPdf(d); else if (k === 'zap') enviarZap(d); else if (k === 'email') enviarEmail(d);
}

// ---------- aba "Gerar escala" ----------
import { save, uid } from './store.js';
const U = () => (h.ui.eq ??= { sub: 'equipe', dia: '', busca: '', sem: '' });

function podarEscalas() {
  const lim = C.addDias(h.hoje(), -90), e = E();
  for (const d of Object.keys(e)) if (d < lim) delete e[d];
}
const proximoPlantao = () => {
  const a = A();
  for (let i = 0; i < 12; i++) { const d = C.addDias(C.segundaDe(h.hoje()), 5 + 7 * i); if (d >= h.hoje() && C.grupoPlantao(d, a.sabado)) return d; }
  return '';
};

function tabelaHtml(s) {
  return `<div class="card eq-scroll"><table class="eq-tab"><thead><tr>${s.cols.map(c => `<th>${h.esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${s.linhas.map(r => `<tr>${r.map((c, i) => i ? `<td class="eq-c">${cel(c)}</td>` : `<th scope="row">${h.esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

export function vGerador(u) {
  const a = A(), modo = u.gm === 'semana' ? 'semana' : u.gm === 'avulsa' ? 'avulsa' : u.gm === 'hist' ? 'hist' : 'dia', iso = DATA_OK.test(u.gd || '') ? u.gd : h.hoje(), seg = C.segundaDe(iso);
  const pill = (k, t) => `<button class="pill ${modo === k ? 'on' : ''}" data-act="escModo" data-m="${k}">${t}</button>`;
  const topo = `<div class="tools imp-subs"><div class="pills">${pill('dia', 'Escala do dia')}${pill('semana', 'Escala da semana')}${pill('avulsa', 'Escala avulsa')}${pill('hist', 'Histórico de escalas' + (nHistorico() ? ` (${nHistorico()})` : ''))}</div><span class="grow"></span></div>`;
  if (modo === 'hist') return `${topo}${vHistorico()}`;
  if (!a.pessoas.length) return `${topo}<div class="card">${h.vazio('Nenhuma pessoa cadastrada', 'Cadastre ou importe a equipe de apoio para gerar a escala.')}</div>`;
  const nav = `<div class="mes eq-dia"><button data-act="escNav" data-n="-${modo === 'dia' ? 1 : 7}" aria-label="Anterior">${h.ic('esq')}</button>
    <button class="lbl" data-act="escHoje" title="Voltar para hoje">${modo === 'dia' ? `${nomeDia(iso)}, ${curto(iso)}` : `${curto(seg)} a ${curto(C.addDias(seg, 5))}`}</button>
    <button data-act="escNav" data-n="${modo === 'dia' ? 1 : 7}" aria-label="Próximo">${h.ic('dir')}</button></div>`;
  if (modo === 'avulsa') return `${topo}${vAvulsa()}`;
  if (modo === 'semana') {
    const d = docSemana(seg, 'Escala de serviço da semana');
    return `${topo}<div class="tools">${nav}<input type="date" class="eq-data" value="${iso}" data-change="escData" aria-label="Escolher data"><span class="grow"></span>${botoes(`escsem:${seg}`)}</div>
      <p class="muted eq-resumo">${h.esc(d.sub)}. Gerada automaticamente com os horários, o rodízio de sábado e as folgas de cada pessoa.</p>${tabelaHtml(d.secoes[0])}`;
  }
  const d = docEscalaDia(iso), prox = proximoPlantao(), e = E()[iso] || {};
  const lista = a.pessoas.map(p => ({ p, st: C.statusDia(p, iso, a.sabado) }));
  const trab = lista.filter(x => x.st.turno.length).sort((x, y) => C.minutos(x.st.turno[0][0]) - C.minutos(y.st.turno[0][0]) || x.p.nome.localeCompare(y.p.nome)), folga = lista.filter(x => !x.st.turno.length);
  return `${topo}<div class="tools">${nav}<input type="date" class="eq-data" value="${iso}" data-change="escData" aria-label="Escolher data">
      ${prox ? `<button class="btn sm" data-act="escSabado" data-d="${prox}">Próximo sábado de plantão (${curto(prox)})</button>` : ''}<span class="grow"></span>${botoes(`escdia:${iso}`)}</div>
    <p class="muted eq-resumo">${h.esc(d.sub)} · ${h.esc(d.info[0])}. Horários e folgas vêm da escala de cada pessoa; edite o serviço/área de cada uma e o aviso antes de imprimir ou enviar.</p>
    ${trab.length ? `<div class="card eq-scroll"><table class="eq-tab eq-esc"><thead><tr><th>Pessoa</th><th>Função</th><th>Horário</th><th>Serviço / área</th></tr></thead><tbody>
      ${trab.map(({ p, st }) => `<tr><th scope="row">${h.esc(p.nome)}${p.vaga ? ' <small>(vaga)</small>' : ''}<small>${p.grupo ? 'Grupo ' + h.esc(p.grupo) : ''}</small></th><td class="eq-c">${h.esc(p.funcao || '')}</td>
        <td class="eq-c">${h.esc(C.fmtTurno(st.turno))}<small>${C.fmtHoras(C.horasMin(st.turno))}</small></td>
        <td><input class="eq-area" maxlength="80" value="${h.esc(areaEscala(p, iso, st))}" placeholder="Ex.: banheiros do 2º pavimento" data-change="escArea" data-d="${iso}" data-id="${h.esc(p.id)}" aria-label="Serviço de ${h.esc(p.nome)}"></td></tr>`).join('')}
      </tbody></table></div>` : `<div class="card">${h.vazio('Ninguém escalado neste dia', 'Domingo ou dia sem expediente para a equipe.')}</div>`}
    ${folga.length ? `<p class="muted eq-resumo"><b>Folga:</b> ${folga.map(({ p, st }) => `${h.esc(p.nome)} (${h.esc(st.rotulo.split(' · ')[0])})`).join('; ')}</p>` : ''}
    <label class="f"><span>Aviso para a equipe (aparece na escala impressa, no PDF e na mensagem)</span><textarea rows="2" maxlength="300" data-change="escNota" data-d="${iso}" placeholder="Ex.: trazer o uniforme completo; reunião às 07:00">${h.esc(e.n || '')}</textarea></label>`;
}

const setaData = iso => { if (DATA_OK.test(iso)) U().gd = iso; };
export const escActs = {
  ...avActs,
  escModo: el => { U().gm = ['semana', 'avulsa', 'hist'].includes(el.dataset.m) ? el.dataset.m : 'dia'; h.render(); },
  escNav: el => { const n = +el.dataset.n; if (Number.isFinite(n)) { setaData(C.addDias(U().gd || h.hoje(), n)); h.render(); } },
  escHoje: () => { U().gd = ''; h.render(); },
  escSabado: el => { setaData(el.dataset.d); U().gm = 'dia'; h.render(); },
};
export const escChanges = {
  ...avChanges,
  escData: t => { setaData(t.value); h.render(); },
  escArea: t => {
    const iso = t.dataset.d, p = A().pessoas.find(x => x.id === t.dataset.id);
    if (!p || !DATA_OK.test(iso)) return;
    const st = C.statusDia(p, iso, A().sabado), v = t.value.trim().slice(0, 80), e = (E()[iso] ??= { a: {}, n: '' });
    e.a ??= {};
    if (v === areaPadrao(p, st)) delete e.a[p.id]; else e.a[p.id] = v;
    if (!Object.keys(e.a).length && !e.n) delete E()[iso];
    podarEscalas(); save();
  },
  escNota: t => {
    const iso = t.dataset.d; if (!DATA_OK.test(iso)) return;
    const e = (E()[iso] ??= { a: {}, n: '' });
    e.n = t.value.trim().slice(0, 300);
    if (!Object.keys(e.a || {}).length && !e.n) delete E()[iso];
    podarEscalas(); save();
  },
};
