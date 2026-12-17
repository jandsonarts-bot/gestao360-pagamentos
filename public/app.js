import { souFuncionario, state, save, onChange, cloud, initCloud, login, logout, addAnexo, urlAnexo, delAnexo, arquivoAnexo, criarEnvioPublico, avisoZapAgora, restaurar, salvarEquipe, uid, novoIdLeitura, salvarLeitura, apagarLeitura } from './store.js';
import * as IC from './imp-calc.js';
import { CAT_ESCOLA, ESCOLA, ESCOLA_PEND, escolaDia, escolaEntre, arte } from './calendario.js';
import { ilu } from './arte.js';
import { initImp, vImpressoras, impActs, impForms, impChanges, impInputs, agendaDia, agendaPainel, avisoPainel, notificarImp, aberturaAuto } from './impressoras.js';
import { alertasForaEscola, vigiarForaEscola } from './rastreio.js';
import { initChegadas, vigiarChegadas, chegadasNaoVistas, marcarChegadasVistas, chegadasHtml } from './chegadas.js';
import { initPat, vPatrimonio, patActs, patForms, patChanges, patInputs } from './patrimonio.js';
import { initAtas, vAtas, atasActs, atasForms, atasInputs } from './atas.js';
import { initLivros, vLivros, livrosActs, livrosForms, livrosInputs } from './livros.js';
import { initMat, vMaterial, matActs, matForms, matInputs } from './material.js';
import { initCadeiras, vCadeiras, cadeirasActs, cadeirasInputs } from './cadeiras.js';
import { initEquipe, vEquipe, eqActs, eqForms, eqInputs, eqChanges } from './equipe.js';
import * as EC from './equipe-calc.js';
import { initDestaque, vDestaque, dsActs, dsForms, dsInputs, dsChanges } from './destaque.js';
import { initPonto, vPonto, ptActs, ptForms, ptChanges } from './ponto.js';
import { initAnotacoes, vAnotacoes, anotActs, anotForms, anotInputs } from './anotacoes.js';

// ---------- utilidades ----------
const app = document.getElementById('app');
const dlg = document.getElementById('dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoje = () => iso(new Date());
const fmtData = s => s ? s.split('-').reverse().join('/') : '—';
const diff = v => Math.round((new Date(v + 'T00:00') - new Date(hoje() + 'T00:00')) / 864e5);
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const FORMAS = ['PIX', 'BOLETO', 'TRANSFERÊNCIA', 'CARTÃO', 'DINHEIRO'];
const addMes = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const nomeMes = ym => `${MESES[+ym.slice(5) - 1]} ${ym.slice(0, 4)}`;

const I = {
  painel: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  mensais: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/>',
  pedidos: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  prestadores: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 7M18 14.5a6 6 0 013.5 5.5"/>',
  sino: '<path d="M6 9a6 6 0 0112 0c0 6 2.5 7 2.5 7h-17S6 15 6 9zM10 20a2 2 0 004 0"/>',
  clip: '<path d="M20 11.5l-8 8a5 5 0 01-7-7l8.5-8.5a3.3 3.3 0 014.7 4.7L9.7 17.2a1.7 1.7 0 01-2.4-2.4L15 7"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  esq: '<path d="M15 5l-7 7 7 7"/>', dir: '<path d="M9 5l7 7-7 7"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  copiar: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 012-2h9"/>',
  enviar: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  documentos: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V18a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
  zap: '<path d="M4 20l1.3-4A8 8 0 1112 20a8 8 0 01-3.9-1z"/>',
  paleta: '<path d="M12 3a9 9 0 100 18c1.2 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.2A3.8 3.8 0 0021 10.6C21 6.4 17 3 12 3z"/><circle cx="7.5" cy="11.5" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="15" cy="7.5" r="1"/>',
  baixar: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  nuvem: '<path d="M7 18a4.5 4.5 0 01-.6-9A6 6 0 0118 10.5a3.8 3.8 0 01-.5 7.5z"/>',
  patrimonio: '<rect x="3" y="5" width="18" height="11" rx="2"/><path d="M8 20h8M12 16v4"/>',
  ponto: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  destaque: '<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>',
  equipe: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M17 14c2.5 0 4.5 1.8 4.5 4.5"/>',
  material: '<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>',
  cadeiras: '<path d="M7 3v8h10V3M5 11h14M8 11v10M16 11v10M8 16h8"/>',
  livros: '<path d="M4 5a2 2 0 012-2h13v15H6a2 2 0 00-2 2z"/><path d="M4 20a2 2 0 012-2h13v3H6a2 2 0 01-2-2zM9 7h6"/>',
  atas: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7M9 9h2"/>',
  anotacoes: '<path d="M6 3h11a2 2 0 0 1 2 2v16H8a2 2 0 0 1-2-2z"/><path d="M6 19a2 2 0 0 1 2-2h11M10 8h5M10 12h5"/>',
  impressoras: '<path d="M7 8V3h10v5M7 17H5a2 2 0 01-2-2v-4a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>',
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

const MENU_K = 'gestao360:menu-lateral';
const ui = { menuEsc: (() => { try { return localStorage.getItem(MENU_K) === '1'; } catch { return false; } })(), view: 'painel', mes: hoje().slice(0, 7), dia: null, filtro: 'todos', busca: '', fPed: 'abertos', anim: true, escola: true };
let ctx = null;
let instalar = null; // convite de instalação que o navegador entrega quando o app pode ser instalado
const instalado = () => matchMedia('(display-mode: standalone)').matches; // item aberto no diálogo

// ---------- aparência (cor e modo ficam salvos neste aparelho) ----------
const CORES = {
  azul: ['Azul 360', '#2476ff', '#22d3ee'],
  violeta: ['Violeta', '#7c3aed', '#c084fc'],
  esmeralda: ['Esmeralda', '#059669', '#34d399'],
  laranja: ['Laranja', '#ea580c', '#f59e0b'],
  rosa: ['Rosa', '#db2777', '#fb7185'],
  grafite: ['Grafite', '#475569', '#94a3b8'],
};
const TEMA_K = 'gestao360:tema';
let tema = (() => { try { return JSON.parse(localStorage.getItem(TEMA_K)) || {}; } catch { return {}; } })();
function aplicarTema() {
  const r = document.documentElement;
  const livre = /^#[0-9a-f]{6}$/i.test(tema.custom || '') ? tema.custom : null;
  const [, c1, c2] = CORES[tema.cor] || (livre ? ['', livre, `color-mix(in srgb, ${livre} 55%, #fff)`] : CORES.azul);
  r.style.setProperty('--c1', c1); r.style.setProperty('--c2', c2);
  if (tema.modo === 'claro' || tema.modo === 'escuro') r.dataset.tema = tema.modo; else delete r.dataset.tema;
  try { localStorage.setItem(TEMA_K, JSON.stringify(tema)); } catch {}
}
function contar(el) {
  const txt = el.textContent, n = parseFloat(txt.replace(/[^\d,]/g, '').replace(',', '.'));
  const moeda = txt.includes('R$');
  if (!moeda && !/^[\d.]+$/.test(txt.trim())) return;   // só anima dinheiro ou número inteiro
  if (!isFinite(n) || !n || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now();
  const passo = t => {
    const p = Math.min(1, (t - t0) / 650);
    const v = n * (1 - Math.pow(1 - p, 3));
    el.textContent = p < 1 ? (moeda ? brl(v) : Math.round(v).toLocaleString('pt-BR')) : txt;
    if (p < 1 && el.isConnected) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600);
}

// ---------- modelo ----------
function itensDoMes(ym) {
  const [y, m] = ym.split('-').map(Number);
  const ult = new Date(y, m, 0).getDate();
  const out = [];
  for (const e of state.empresas) {
    if (e.cat !== 'mensal') continue;
    const key = `${e.id}_${ym}`, p = state.pagamentos[key] || {};
    out.push({
      kind: 'mensal', key, titulo: e.nome, sub: e.area, tipo: e.tipo, forma: e.forma,
      valor: p.pago ? p.valor : e.valor, venc: `${ym}-${pad(Math.min(e.dia || 1, ult))}`,
      pago: !!p.pago, dataPago: p.data, enviado: p.enviado, anexos: p.anexos || [], e,
    });
  }
  for (const d of state.pedidos) {
    if (d.venc.slice(0, 7) !== ym) continue;
    out.push({
      kind: 'pedido', key: d.id, titulo: d.fornecedor, sub: d.descricao, tipo: 'PEDIDO', forma: d.forma,
      valor: d.valor, venc: d.venc, pago: !!d.pago, dataPago: d.dataPago, enviado: d.enviado, anexos: d.anexos || [], d,
    });
  }
  return out.sort((a, b) => a.venc.localeCompare(b.venc) || a.titulo.localeCompare(b.titulo));
}

function status(it) {
  if (it.pago) return 'pago';
  if (it.enviado) return 'enviado';   // já está com o financeiro: não cobra mais atraso nem alerta
  const d = diff(it.venc);
  if (d < 0) return 'atrasado';
  if (d === 0) return 'hoje';
  return d <= state.config.diasAlerta ? 'proximo' : 'pendente';
}

function alertas() {
  const lim = new Date(); lim.setDate(lim.getDate() + state.config.diasAlerta);
  const fim = iso(lim).slice(0, 7);
  const inicio = state.inicio || hoje().slice(0, 7);
  let ini = inicio;
  for (const d of state.pedidos) if (!d.pago && d.venc.slice(0, 7) < ini) ini = d.venc.slice(0, 7);
  const out = [];
  for (let c = ini, i = 0; c <= fim && i < 36; c = addMes(c, 1), i++) out.push(...itensDoMes(c).filter(x => x.kind === 'pedido' || c >= inicio));
  return out.filter(i => ['atrasado', 'hoje', 'proximo'].includes(status(i))).sort((a, b) => a.venc.localeCompare(b.venc));
}

// ---------- link de leitura (relatório da manhã) ----------
// Resumo só de leitura: pagamentos em aberto (inclusive atrasados) e a agenda dos próximos LEIT_DIAS dias.
// Vai para leituras/{id}; a página leitura.html mostra. Sem anexos, telefones, observações nem botões de editar.
const LEIT_DIAS = 14;
const somaDias = (dia, n) => { const d = new Date(dia + 'T12:00'); d.setDate(d.getDate() + n); return iso(d); };
function resumoLeitura() {
  const de = hoje(), ate = somaDias(de, LEIT_DIAS), inicio = state.inicio || de.slice(0, 7);
  let ini = inicio;
  for (const d of state.pedidos) if (!d.pago && d.venc.slice(0, 7) < ini) ini = d.venc.slice(0, 7);
  const pagamentos = [];
  for (let c = ini, i = 0; c <= ate.slice(0, 7) && i < 36; c = addMes(c, 1), i++) {
    for (const x of itensDoMes(c)) {
      if (x.kind !== 'pedido' && c < inicio) continue;
      if (x.venc > ate || (x.pago && x.venc < de)) continue;   // pagos só entram se forem da agenda (hoje em diante)
      pagamentos.push({ t: x.titulo, s: x.sub || '', v: Number(x.valor) || 0, venc: x.venc, pago: !!x.pago,
        env: x.enviado ? (typeof x.enviado === 'string' && x.enviado.length === 10 ? x.enviado : 'sim') : '',
        tipo: x.kind === 'pedido' ? 'pedido' : 'mensal', forma: x.forma || '' });
    }
  }
  const lembretes = state.lembretes.filter(l => l.data >= de && l.data <= ate)
    .map(l => ({ t: l.titulo, d: l.data, h: l.hora || '', feito: !!l.feito }));
  const impressoras = [];
  for (let dia = de; dia <= ate; dia = somaDias(dia, 1)) {
    try { const a = agendaDia(dia); if (a) a.itens.forEach(i => impressoras.push({ d: dia, t: i.rotulo })); } catch { /* aba sem dados */ }
  }
  const escola = escolaEntre(de, ate).map(e => ({ t: e.t, d: e.d, e: e.e, s: e.s || '', l: e.l || '' }));
  return { de, ate, diasAlerta: state.config.diasAlerta, pagamentos, lembretes, impressoras, escola, equipe: equipeLeitura(de) };
}
// Demanda do Time Jandson para o relatório da manhã: por pessoa, o horário e os serviços de cada dia (hoje e os próximos dias),
// calculados pelas mesmas regras da aba. Leva só nome, função, setor, horários e serviços (nada de telefone, documentos ou observações).
// Vários dias à frente para a rotina achar o dia certo mesmo se o app ficar alguns dias sem ser aberto.
const EQ_DIAS = 10, EQ_MAX = 300000;
function equipeLeitura(de) {
  const a = state.apoio;
  if (!a?.pessoas?.length) return null;
  const cfg = a.sabado || {}, pessoas = a.pessoas.filter(p => !p.vaga);
  const monta = n => pessoas.map(p => {
    const dias = [];
    for (let i = 0; i < n; i++) {
      const d = EC.addDias(de, i);
      let st, ts;
      try { st = EC.statusDia(p, d, cfg); ts = EC.tarefasDia(p, d, cfg); } catch { continue; }
      const feitos = new Set(a.reg?.[d]?.[p.id]?.f || []);
      dias.push({ d, tipo: st.tipo, rot: st.rotulo, turno: st.turno.length ? EC.fmtTurno(st.turno) : '', min: EC.horasMin(st.turno),
        s: ts.map(t => ({ ini: t.ini, fim: t.fim, t: t.txt, ...(t.prog ? { prog: 1 } : {}), ...(feitos.has(t.id) ? { ok: 1 } : {}) })) });
    }
    return { nome: p.nome, funcao: p.funcao || '', setor: p.setor || '', grupo: p.grupo || '', dias };
  });
  const cabe = o => JSON.stringify(o).length <= EQ_MAX;
  let n = EQ_DIAS, out = monta(n);
  while (n > 1 && !cabe(out)) out = monta(n = Math.max(1, n - 3));   // equipe grande: menos dias
  if (!cabe(out)) out = out.filter(p => p.dias.some(d => d.s.some(s => s.prog)));   // ainda grande: só quem tem serviço programado
  return cabe(out) ? { dias: n, pessoas: out } : { dias: 0, pessoas: [], aviso: 'equipe grande demais para o resumo' };
}
const linkLeitura = id => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}leitura.html#${id}`;
const apiLeitura = id => `https://firestore.googleapis.com/v1/projects/gestao360-pagamentos/databases/(default)/documents/leituras/${id}`;
let leitUlt = '', leitErro = '';
async function syncLeitura(forcar) {
  const id = state.config.leitura?.id;
  if (!id || !cloud.user || souFuncionario() || !cloud.dadosProntos) return false;
  const json = JSON.stringify(resumoLeitura());
  if (!forcar && json === leitUlt) return true;
  leitUlt = json;
  try { await salvarLeitura(id, json); leitErro = ''; return true; }
  catch (e) { leitUlt = ''; leitErro = e.message; console.warn('Link de leitura não atualizou:', e.message); return false; }
}
function dLeitura() {
  const id = state.config.leitura?.id;
  abrir(`${cab('Link de leitura', 'Para o relatório da manhã ler a agenda e os pagamentos sem entrar na conta.')}
    <div class="body">
      ${id ? `${campo('Link (abre só a página de leitura)', `<input readonly value="${esc(linkLeitura(id))}" onclick="this.select()">`)}
      <div class="g2"><button class="btn" data-act="copiarLeitura">${ic('copiar')}Copiar link</button>
        <button class="btn" data-act="atualizarLeitura">${ic('nuvem')}Atualizar agora</button></div>
      <p class="nota" style="margin-top:10px">A página mostra pagamentos em aberto e a agenda dos próximos ${LEIT_DIAS} dias. Não tem anexos, telefones, observações nem botões de editar. O resumo se atualiza sozinho sempre que o app é aberto ou algo muda.${leitErro ? `<br><b>Última tentativa falhou:</b> ${esc(leitErro)}` : ''}</p>
      <p class="nota">Quem tiver o link consegue ver esse resumo. Se ele vazar, toque em Trocar link: o antigo para de funcionar na hora.</p>
      </div><footer><button type="button" class="btn danger" data-act="desligarLeitura">Desativar</button><span class="grow"></span>
        <button type="button" class="btn" data-act="trocarLeitura">Trocar link</button></footer>`
      : `<p class="nota">Cria um endereço secreto, só de leitura, com o resumo de pagamentos e agenda. Ninguém consegue editar nada por ele.</p>
      </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span>
        <button type="button" class="btn primary" data-act="criarLeitura">Criar link de leitura</button></footer>`}`);
}

function achar(kind, key) {
  if (kind === 'pedido') {
    const d = state.pedidos.find(x => x.id === key);
    return d && itensDoMes(d.venc.slice(0, 7)).find(i => i.kind === 'pedido' && i.key === key);
  }
  return itensDoMes(key.slice(key.lastIndexOf('_') + 1)).find(i => i.key === key);
}

// registro gravável do item (pagamento do mês ou o próprio pedido)
function rec(it) {
  const r = it.kind === 'pedido' ? state.pedidos.find(d => d.id === it.key) : (state.pagamentos[it.key] ??= { pago: false });
  r.anexos ??= [];
  return r;
}

async function subir(files) {
  const out = [];
  for (const f of files || []) {
    if (f.size > 10 * 1048576) { toast(`${f.name} passa de 10 MB e não foi anexado`); continue; }
    out.push(await addAnexo(f));
  }
  return out;
}

// ---------- componentes ----------
function badge(it) {
  const s = status(it), d = diff(it.venc);
  const t = s === 'pago' ? 'Pago' : s === 'enviado' ? `Enviado ao financeiro${it.enviado.length === 10 ? ' · ' + fmtData(it.enviado).slice(0, 5) : ''}` : s === 'atrasado' ? `Atrasado ${-d}d` : s === 'hoje' ? 'Vence hoje'
    : s === 'proximo' ? (d === 1 ? 'Vence amanhã' : `Vence em ${d}d`) : 'A vencer';
  return `<span class="badge ${s}">${t}</span>`;
}
const ref = it => `data-kind="${it.kind}" data-key="${esc(it.key)}"`;
const btnFin = it => it.pago || it.enviado ? '' : `<button class="btn sm ico fin" data-act="enviarFin" ${ref(it)} title="Enviar ao financeiro">${ic('enviar')}<span>Financeiro</span></button>`;
const btnBaixa = it => it.pago || it.enviado ? '' : `<button class="btn sm primary ico" data-act="pagar" ${ref(it)} title="Dar baixa">${ic('check')}<span>Dar baixa</span></button>`;
const acoes = it => btnFin(it) + btnBaixa(it);

// ---------- WhatsApp ----------
const ZAP_FIN_PADRAO = '557996277729';   // WhatsApp do financeiro (+55 79 9627-7729)
const zapFin = () => state.config.zapFin || ZAP_FIN_PADRAO;
const zapUrl = (num, txt) => {
  let n = String(num || '').replace(/\D/g, '');
  if (n.length === 10 || n.length === 11) n = '55' + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(txt)}`;
};
function msgFin(it) {
  const e = it.e || state.empresas.find(x => x.nome === it.titulo);
  return ['*Pagamento para o financeiro*', `Fornecedor: ${it.titulo}`, it.sub && `Referente: ${it.sub}`,
    `Valor: ${brl(it.valor)}`, `Vencimento: ${fmtData(it.venc)}`,
    it.forma && `Forma: ${it.forma}${e?.dados ? ' — ' + e.dados : ''}`, e?.cnpj && `CNPJ: ${e.cnpj}`,
    it.d?.obs && `Observações: ${it.d.obs}`,
    it.anexos.length && `Anexos: ${it.anexos.length} arquivo(s)`].filter(Boolean).join('\n');
}
// Celular: compartilha texto + arquivos pelo menu do sistema. Computador: abre o WhatsApp só com o texto.
async function compartilhar(txt, metas, num, w) {
  metas = metas || [];
  if (metas.length && navigator.share && navigator.canShare) {
    const files = (await Promise.all(metas.map(arquivoAnexo))).filter(Boolean);
    if (files.length && navigator.canShare({ files })) {
      try { await navigator.share({ text: txt, files }); return 'share'; }
      catch (e) { if (e.name === 'AbortError') return null; }
    }
  }
  // w = janela já aberta no toque: depois de esperar, o navegador bloquearia uma janela nova (e o envio "não iria").
  if (w && !w.closed) w.location.href = zapUrl(num, txt); else window.open(zapUrl(num, txt), '_blank');
  return metas.length ? 'zap+arquivos' : 'zap';
}
const AVISO_ARQ = 'No computador o WhatsApp não recebe o arquivo sozinho: anexe-o na conversa.';

// ---------- link para o financeiro: tela do pagamento com botão Baixar em cada NF e boleto (grátis, via Firestore) ----------
async function criarEnvio(it) {
  const e = it.e || state.empresas.find(x => x.nome === it.titulo);
  const files = [], sem = [];
  for (const m of it.anexos) { const f = await arquivoAnexo(m); f ? files.push(f) : sem.push(`${m.nome} (está em outro aparelho)`); }
  if (!files.length) throw new Error('os anexos estão em outro aparelho');
  const r = await criarEnvioPublico({ t: it.titulo, s: it.sub || '', v: +it.valor, d: it.venc, f: [it.forma, e?.dados].filter(Boolean).join(' - '), o: it.d?.obs || '', e: hoje() }, files);
  return { url: new URL('envio.html', location.href).href + '?i=' + r.id, fora: [...sem, ...r.fora.map(n => `${n} (grande demais para o link)`)] };
}
const errLink = e => {
  const m = String(e?.code || e?.message || e);
  if (/permission|insufficient/i.test(m)) return 'o Firebase recusou a gravação (regras do Firestore). Publique de novo com o publicar.bat.';
  if (/outro aparelho/.test(m)) return 'o boleto foi anexado em outro aparelho (celular). Anexe-o de novo aqui.';
  if (/Google/.test(m)) return 'entre com a conta Google no app.';
  if (/grandes demais/.test(m)) return 'o arquivo é grande demais para o link (limite ~6 MB).';
  return m;
};
// A janela do WhatsApp é aberta antes da espera (o navegador só deixa abrir com o toque) e recebe o endereço depois.
const abrirZap = () => window.open('', '_blank');
const irZap = (w, url) => { if (w && !w.closed) w.location.href = url; else window.open(url, '_blank'); };
// Mensagem + link; se não der para gerar o link, cai no envio antigo (arquivos pelo menu do celular).
async function zapComLink(it, texto, w) {
  if (!it.anexos.length) { irZap(w, zapUrl(zapFin(), texto)); return { r: 'zap', aviso: '' }; }
  try {
    const l = await criarEnvio(it);
    irZap(w, zapUrl(zapFin(), `${texto}\n\nNF e boletos para baixar:\n${l.url}`));
    return { r: 'zap', aviso: l.fora.length ? `Atenção: não foram no link: ${l.fora.join('; ')}.` : '' };
  } catch (err) {
    const r = await compartilhar(texto, it.anexos, zapFin(), w);
    if (!r) w?.close();
    return r ? { r, aviso: `Link não gerado: ${errLink(err)}` } : null;
  }
}

// ---------- PDF único para o financeiro: capa com os dados e as observações + NF/boletos anexados ----------
let _pdfLib;
const carregarPdfLib = () => window.PDFLib ? Promise.resolve(window.PDFLib) : (_pdfLib ??= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'pdf-lib.min.js';
  s.onload = () => ok(window.PDFLib);
  s.onerror = () => { _pdfLib = null; no(new Error('não consegui carregar o gerador de PDF (sem internet?).')); };
  document.head.append(s);
}));
const latin = s => String(s ?? '').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[ \t]/g, ' ').replace(/\r\n?/g, '\n').replace(/[^\n\x20-\x7e\xa1-\xff]/g, '?');
async function montarPdfFin(it) {
  const { PDFDocument, StandardFonts, rgb } = await carregarPdfLib();
  const doc = await PDFDocument.create();
  const fonte = await doc.embedFont(StandardFonts.Helvetica), neg = await doc.embedFont(StandardFonts.HelveticaBold);
  const A4 = [595.28, 841.89], dentro = [], fora = [];
  for (const meta of it.anexos) {
    const f = await arquivoAnexo(meta);
    if (!f) { fora.push(`${meta.nome} (anexado em outro aparelho)`); continue; }
    const tipo = (f.type || '').toLowerCase(), nome = f.name.toLowerCase();
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      if (tipo === 'application/pdf' || nome.endsWith('.pdf')) {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        (await doc.copyPages(src, src.getPageIndices())).forEach(p => doc.addPage(p));
      } else if (tipo === 'image/png' || tipo === 'image/jpeg' || /\.(png|jpe?g)$/.test(nome)) {
        const img = tipo === 'image/png' || nome.endsWith('.png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const k = Math.min(555 / img.width, 800 / img.height, 1), w = img.width * k, h = img.height * k, pg = doc.addPage(A4);
        pg.drawImage(img, { x: (A4[0] - w) / 2, y: (A4[1] - h) / 2, width: w, height: h });
      } else { fora.push(`${meta.nome} (tipo que não entra no PDF: mande à parte)`); continue; }
      dentro.push(meta.nome);
    } catch { fora.push(`${meta.nome} (não consegui incluir)`); }
  }
  // capa
  const e = it.e || state.empresas.find(x => x.nome === it.titulo);
  let n = 0, pg = doc.insertPage(n++, A4), y = 800;
  const nova = () => { pg = doc.insertPage(n++, A4); y = 800; };
  const linhas = (txt, tam, f, larg) => {
    const out = [];
    for (const par of latin(txt).split('\n')) {
      let atual = '';
      for (const pal of par.split(' ')) {
        const t = atual ? atual + ' ' + pal : pal;
        if (f.widthOfTextAtSize(t, tam) > larg && atual) { out.push(atual); atual = pal; } else atual = t;
      }
      out.push(atual);
    }
    return out;
  };
  const texto = (txt, { tam = 11, f = fonte, cor = rgb(.12, .12, .16), x = 50, larg = 495, esp = 1.35 } = {}) => {
    for (const l of linhas(txt, tam, f, larg)) { if (y < 60) nova(); pg.drawText(l, { x, y, size: tam, font: f, color: cor }); y -= tam * esp; }
  };
  const rotulo = t => { y -= 6; texto(t.toUpperCase(), { tam: 8.5, f: neg, cor: rgb(.45, .45, .55) }); };
  pg.drawRectangle({ x: 0, y: 770, width: A4[0], height: 72, color: rgb(.14, .46, 1) });
  pg.drawText('Pagamento para o financeiro', { x: 50, y: 800, size: 20, font: neg, color: rgb(1, 1, 1) });
  pg.drawText(latin(`Gestão 360 · enviado em ${fmtData(hoje())}`), { x: 50, y: 782, size: 10, font: fonte, color: rgb(.85, .92, 1) });
  y = 740;
  rotulo('Fornecedor'); texto(it.titulo, { tam: 16, f: neg });
  if (it.sub) { rotulo('Referente a'); texto(it.sub, { tam: 12 }); }
  rotulo('Valor'); texto(brl(it.valor), { tam: 20, f: neg, cor: rgb(.14, .46, 1) });
  rotulo('Vencimento'); texto(fmtData(it.venc), { tam: 13, f: neg });
  if (it.forma) { rotulo('Forma de pagamento'); texto(`${it.forma}${e?.dados ? ' - ' + e.dados : ''}`, { tam: 12 }); }
  if (e?.cnpj) { rotulo('CNPJ'); texto(e.cnpj, { tam: 12 }); }
  if (it.d?.obs) { rotulo('Observações'); texto(it.d.obs, { tam: 12 }); }
  rotulo(`Neste arquivo (${dentro.length} documento${dentro.length === 1 ? '' : 's'} após esta capa)`);
  dentro.forEach((d, i) => texto(`${i + 1}. ${d}`, { tam: 11 }));
  if (!dentro.length) texto('Nenhum anexo.', { tam: 11 });
  if (fora.length) { rotulo('Não incluídos'); fora.forEach(d => texto(`- ${d}`, { tam: 10.5, cor: rgb(.75, .2, .2) })); }
  return { bytes: await doc.save(), fora };
}
async function pdfFin(it) {
  toast('Montando o PDF...');
  const { bytes, fora } = await montarPdfFin(it);
  const nome = latin(`Financeiro - ${it.titulo} - ${it.venc}.pdf`).replace(/[\\/:*?"<>|]/g, '-');
  const file = new File([bytes], nome, { type: 'application/pdf' });
  const legenda = `*Pagamento para o financeiro*\n${it.titulo} · ${brl(it.valor)} · vence ${fmtData(it.venc)}`;
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text: legenda }); return { r: 'share', fora }; }
    catch (err) { if (err.name === 'AbortError') return null; }
  }
  const u = URL.createObjectURL(file), l = document.createElement('a');
  l.href = u; l.download = nome; document.body.append(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(u), 8000);
  window.open(zapUrl(zapFin(), legenda), '_blank', 'noopener');
  return { r: 'zap+pdf', fora };
}
const avisoPdf = ({ r, fora }) => `${r === 'zap+pdf' ? 'PDF baixado: anexe-o na conversa do WhatsApp. ' : ''}${fora.length ? `Atenção: ${fora.length} anexo(s) não entraram no PDF.` : ''}`.trim();

function linha(it) {
  const [, m, d] = it.venc.split('-');
  return `<div class="row" data-act="detalhe" ${ref(it)}>
    <div class="dt ${status(it)}"><b>${d}</b><span>${MESES[m - 1].slice(0, 3)}</span></div>
    <div class="info"><strong>${esc(it.titulo)}</strong>
      <span>${esc(it.sub || '')}${it.forma ? ' · ' + esc(it.forma) : ''}${it.anexos.length ? ` · ${ic('clip')}${it.anexos.length}` : ''}</span>
      <span class="quando">${it.pago && it.dataPago ? `Pago em ${fmtData(it.dataPago)}` : `Vence em ${fmtData(it.venc)}`}</span></div>
    <div class="val"><b>${brl(it.valor)}</b>${badge(it)}</div>
    ${acoes(it)}
  </div>`;
}
const vazio = (t, s = '') => `<div class="empty"><b>${t}</b><span>${s}</span></div>`;

// ---------- telas ----------

// ---------- gráfico interativo dos últimos 3 meses (Painel) ----------
const G_MODOS = { total: 'Pago x A pagar', tipo: 'Por tipo', imp: 'Impressoras' };
let gDados = [];
const impNf = r => (r.info.valorPago && IC.dec4(r.info.valorPago) != null ? IC.centavos(IC.dec4(r.info.valorPago)) : null);
function dadosMes(m) {
  const its = itensDoMes(m), soma = f => its.filter(f).reduce((s, i) => s + (+i.valor || 0), 0);
  const pago = soma(i => i.pago), total = soma(() => true);
  const imp = IC.resumoMes(state.imp, addMes(m, -1));   // folha do mês anterior, paga neste mês
  return { m, total, pago, aberto: total - pago, n: its.length, FIXO: soma(i => i.tipo === 'FIXO'), VARIAVEL: soma(i => i.tipo === 'VARIÁVEL'), PEDIDO: soma(i => i.tipo === 'PEDIDO'),
    imp: !imp.temDado ? 0 : impNf(imp) != null ? impNf(imp) / 100 : imp.total / 100, impNf: impNf(imp) != null, impFolha: addMes(m, -1),
    impPag: imp.pagCor + imp.pagPb, impCor: imp.pagCor, impPb: imp.pagPb, impParcial: imp.temDado && imp.parcial };
}
function grafico3() {
  const modo = (ui.g ??= { modo: 'total' }).modo;
  gDados = [-2, -1, 0].map(n => dadosMes(addMes(ui.mes, n)));
  const SERIES = {
    total: [['pago', 'Pago', 'var(--ok)'], ['aberto', 'A pagar', 'var(--c1)']],
    tipo: [['FIXO', 'Fixos', 'var(--c1)'], ['VARIAVEL', 'Variáveis', 'var(--warn)'], ['PEDIDO', 'Pedidos', 'var(--fin)']],
    imp: [['imp', 'Impressoras (COPYGRAF)', 'var(--c2)']],
  }[modo];
  const tot = d => SERIES.reduce((s, [k]) => s + (d[k] || 0), 0);
  const topo = (() => { const mx = Math.max(...gDados.map(tot), 1), p = 10 ** Math.floor(Math.log10(mx)), r = mx / p; return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * p; })();
  const W = 720, H = 250, L = 66, R = 14, T = 26, B = 34, gw = (W - L - R) / 3, bw = Math.min(120, gw * .62), y = v => T + (H - T - B) * (1 - v / topo);
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = topo * i / 4; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g-linha"/><text x="${L - 8}" y="${y(v) + 4}" class="g-eixo" text-anchor="end">${v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : Math.round(v)}</text>`; }
  gDados.forEach((d, i) => {
    const x = L + gw * i + (gw - bw) / 2, atual = d.m === ui.mes;
    let base = 0;
    g += `<g class="gbar ${atual ? 'sel' : ''}" data-act="gmes" data-mes="${d.m}" data-gmes="${d.m}" role="button" tabindex="0" aria-label="${nomeMes(d.m)}: ${brl(tot(d))}">`;
    g += `<rect x="${x - 10}" y="${T - 14}" width="${bw + 20}" height="${H - B - T + 14}" class="g-fundo"/>`;
    for (const [k, , cor] of SERIES) {
      const v = d[k] || 0; if (v <= 0) continue;
      g += `<rect x="${x}" y="${y(base + v)}" width="${bw}" height="${Math.max(2, y(base) - y(base + v))}" rx="6" fill="${cor}"/>`;
      base += v;
    }
    g += `<text x="${x + bw / 2}" y="${y(base) - 8}" class="g-val" text-anchor="middle">${brl(base)}</text>`;
    g += `<text x="${x + bw / 2}" y="${H - 11}" class="g-eixo ${atual ? 'g-atual' : ''}" text-anchor="middle">${MESES[+d.m.slice(5) - 1].slice(0, 3)}/${d.m.slice(2, 4)}</text></g>`;
  });
  const pill = ([k, t]) => `<button class="pill ${modo === k ? 'on' : ''}" data-act="gmodo" data-m="${k}">${t}</button>`;
  return `<div class="card grafico3"><div class="g3-topo"><h3>Valores dos últimos 3 meses</h3><div class="pills">${Object.entries(G_MODOS).map(pill).join('')}</div></div>
    <svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Valores mensais dos últimos 3 meses">${g}</svg>
    <div class="legend">${SERIES.map(([, t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}</div>
    <div class="g-tip" id="gtip" aria-live="polite">${tipoGrafico(gDados.find(d => d.m === ui.mes), modo)}</div>
    ${modo === 'imp' ? proximoImp() : ''}
    <p class="nota">Passe o mouse ou toque numa barra para ver os valores; clique para abrir aquele mês.</p></div>`;
}
function proximoImp() {
  const f = ui.mes, r = IC.resumoMes(state.imp, f), nf = impNf(r);
  if (!r.temDado) return '';
  return `<div class="g-prox"><span>Próximo pagamento da COPYGRAF · <b>${MESES[+addMes(f, 1).slice(5) - 1]}</b></span><b>${brl((nf ?? r.total) / 100)}</b><small>folha de ${MESES[+f.slice(5) - 1]}, leitura do dia 05 (ou próximo dia útil)${r.parcial && r.status !== 'FECHADO' ? ' · ainda parcial' : ''}</small></div>`;
}
function tipoGrafico(d, modo) {
  if (!d) return '';
  const L = (t, v) => `<span><em>${t}</em><b>${brl(v)}</b></span>`;
  const corpo = modo === 'tipo' ? L('Fixos', d.FIXO) + L('Variáveis', d.VARIAVEL) + L('Pedidos', d.PEDIDO) + L('Total', d.total)
    : modo === 'imp' ? L(`COPYGRAF · folha de ${nomeMes(d.impFolha)}`, d.imp) + `<span><em>Coloridas</em><b>${d.impCor.toLocaleString('pt-BR')}</b></span><span><em>P&B</em><b>${d.impPb.toLocaleString('pt-BR')}</b></span><span><em>Valor</em><b>${d.impNf ? 'da NF paga' : d.impParcial ? 'calculado (parcial)' : 'calculado'}</b></span>`
    : L('Previsto', d.total) + L('Pago', d.pago) + L('A pagar', d.aberto) + `<span><em>Pagamentos</em><b>${d.n}</b></span>`;
  return `<strong>${nomeMes(d.m)}</strong>${corpo}`;
}
document.addEventListener('pointerover', ev => {
  const b = ev.target.closest?.('[data-gmes]'), tip = document.getElementById('gtip');
  if (b && tip) tip.innerHTML = tipoGrafico(gDados.find(d => d.m === b.dataset.gmes), ui.g?.modo || 'total');
});

function vPainel() {
  const its = itensDoMes(ui.mes);
  const soma = f => its.filter(f).reduce((s, i) => s + (+i.valor || 0), 0);
  const total = soma(() => true), pago = soma(i => i.pago);
  const atras = its.filter(i => status(i) === 'atrasado');
  const env = its.filter(i => i.enviado && !i.pago), aEnviar = its.filter(i => !i.enviado && !i.pago);
  const pct = total ? Math.round((total - soma(i => !i.enviado && !i.pago)) / total * 100) : 0;
  const al = alertas();
  const alKeys = new Set(al.map(i => i.key));
  const prox = its.filter(i => !i.pago && !alKeys.has(i.key)).slice(0, 6);
  const tipos = [['FIXO', 'Fixos'], ['VARIÁVEL', 'Variáveis'], ['PEDIDO', 'Pedidos']]
    .map(([k, n]) => [n, soma(i => i.tipo === k)]).filter(t => t[1] > 0);
  return `
  ${instalar ? `<div class="card inst"><img class="logo" src="icon-192.png" alt=""><div><b>Instale o Gestão 360 neste aparelho</b><span>Abre em janela própria, com ícone na área de trabalho.</span></div>
    <button class="btn primary" data-act="instalar">${ic('baixar')}Instalar</button></div>` : ''}
  ${avisoPainel()}
  ${vEscolaPainel()}
  ${vLembretesPainel()}
  <div class="kpis">
    <button class="kpi" data-act="kpi" data-f="todos"><span>Previsto no mês</span><b>${brl(total)}</b><small>${its.length} pagamentos</small></button>
    <button class="kpi ok" data-act="kpi" data-f="financeiro"><span>Enviado ao financeiro</span><b>${brl(env.reduce((s, i) => s + +i.valor, 0))}</b><small>${env.length} enviado${env.length === 1 ? '' : 's'}${its.some(i => i.pago) ? ` · ${its.filter(i => i.pago).length} já pago${its.filter(i => i.pago).length === 1 ? '' : 's'}` : ''}</small></button>
    <button class="kpi" data-act="kpi" data-f="aenviar"><span>A enviar</span><b>${brl(aEnviar.reduce((s, i) => s + +i.valor, 0))}</b><small>${aEnviar.length} ainda sem envio ao financeiro</small></button>
    <button class="kpi ${atras.length ? 'bad' : ''}" data-act="kpi" data-f="atrasados"><span>Atrasado</span><b>${brl(atras.reduce((s, i) => s + +i.valor, 0))}</b><small>${atras.length ? atras.length + ' vencido' + (atras.length > 1 ? 's, sem envio' : ', sem envio') : 'nada vencido sem envio'}</small></button>
  </div>
  <div class="card prog"><div class="prog-h"><span>Progresso de ${nomeMes(ui.mes)}</span><b>${pct}% enviado</b></div>
    <div class="bar"><i style="width:${pct}%"></i></div></div>
  ${grafico3()}
  <div class="cols">
    <div class="card"><h3>Precisa de atenção <em class="${al.length ? 'warn' : ''}">${al.length}</em></h3>
      ${al.length ? al.map(linha).join('') : vazio('Tudo em dia', `Nenhum pagamento vencido ou vencendo em ${state.config.diasAlerta} dias.`)}</div>
    <div>
      <div class="card"><h3>Próximos do mês</h3>
        ${prox.length ? prox.map(linha).join('') : vazio('Sem pendências futuras', 'Nada mais em aberto neste mês.')}</div>
      <div class="card"><h3>Para onde vai o dinheiro</h3>
        ${tipos.map(([n, v]) => `<div class="tipo"><div><span>${n}</span><b>${brl(v)}</b></div><div class="bar thin"><i style="width:${total ? v / total * 100 : 0}%"></i></div></div>`).join('')}</div>
    </div>
  </div>`;
}


// ---------- lembretes da agenda (sem pagamento) ----------
const lembretesDoDia = dia => state.lembretes.filter(l => l.data === dia).sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99') || a.titulo.localeCompare(b.titulo));
function lembRow(l) {
  return `<div class="row lemb ${l.feito ? 'feito' : ''}">
    <button class="lb-check" data-act="feitoLembrete" data-id="${l.id}" aria-pressed="${!!l.feito}" aria-label="${l.feito ? 'Desmarcar' : 'Marcar como feito'}">${ic('check')}</button>
    <div class="info" data-act="editarLembrete" data-id="${l.id}"><strong>${esc(l.titulo)}</strong>
      <span>${l.hora ? esc(l.hora) + ' · ' : ''}${esc(l.desc || 'Lembrete')}</span></div>
    <span class="badge lembrete">Lembrete</span></div>`;
}
function vLembretesPainel() {
  const h0 = hoje(), lim = iso(new Date(Date.now() + 7 * 864e5));
  const l = state.lembretes.filter(x => !x.feito && x.data >= h0 && x.data <= lim)
    .sort((a, b) => a.data.localeCompare(b.data) || (a.hora || '99').localeCompare(b.hora || '99'));
  if (!l.length) return '';
  return `<div class="card"><h3>${ic('sino')}Lembretes dos próximos 7 dias <em>${l.length}</em></h3>${l.map(x => `<div class="row lemb">
      <div class="dt lembrete"><b>${x.data.slice(8)}</b><span>${MESES[+x.data.slice(5, 7) - 1].slice(0, 3)}</span></div>
      <div class="info" data-act="irDia" data-dia="${x.data}"><strong>${esc(x.titulo)}</strong><span>${x.hora ? esc(x.hora) + ' · ' : ''}${esc(x.desc || 'Lembrete')}</span></div>
      <button class="lb-check" data-act="feitoLembrete" data-id="${x.id}" aria-pressed="false" aria-label="Marcar como feito">${ic('check')}</button></div>`).join('')}</div>`;
}
function dLembrete(l, pre = {}) {
  const n = !l; l ??= { data: pre.data || hoje(), titulo: pre.titulo || '', desc: pre.desc || '', hora: '' };
  abrir(`${cab(n ? 'Novo lembrete' : 'Editar lembrete', 'Aparece na agenda, sem valor e sem entrar nas contas.')}
    <form data-form="lembrete" data-id="${l.id || ''}"><div class="body">
      ${campo('Título', `<input name="titulo" required value="${esc(l.titulo)}" placeholder="Ex.: Aula da Saudade" autocomplete="off">`)}
      <div class="g2">${campo('Data', `<input name="data" type="date" required value="${l.data}">`)}${campo('Hora (opcional)', `<input name="hora" type="time" value="${esc(l.hora)}">`)}</div>
      ${campo('Detalhes', `<textarea name="desc" rows="3" placeholder="Ex.: Prof. Joelma, sala 09">${esc(l.desc)}</textarea>`)}
    </div><footer>${n ? '' : `<button type="button" class="btn danger" data-act="delLembrete" data-id="${l.id}">Excluir</button>`}
      <span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><button class="btn primary" type="submit">Salvar</button></footer></form>`);
}

const escCor = e => CAT_ESCOLA[e.c][1];
const escSub = e => [e.s, e.l, e.o].filter(Boolean).map(esc).join(' · ');
function escRow(e) {
  return `<div class="row lemb"><span class="arte-g" style="--ec:${escCor(e)}">${ilu(e, 34)}</span>
    <div class="info"><strong>${esc(e.t)}</strong><span>${escSub(e) || CAT_ESCOLA[e.c][0]}</span></div>
    <span class="badge escola" style="--ec:${escCor(e)}">${CAT_ESCOLA[e.c][0]}</span></div>`;
}
function vEscolaPainel() {
  if (!ui.escola) return '';
  const h0 = hoje(), lim = iso(new Date(Date.now() + 7 * 864e5)), ev = escolaEntre(h0, lim);
  if (!ev.length) return '';
  return `<div class="card"><h3>${ic('agenda')}Calendário escolar: próximos 7 dias <em>${ev.length}</em></h3>${ev.map(e => `<div class="row lemb">
      <div class="dt escola" style="--ec:${escCor(e)}"><b>${(e.d < h0 ? h0 : e.d).slice(8)}</b><span>${MESES[+(e.d < h0 ? h0 : e.d).slice(5, 7) - 1].slice(0, 3)}</span></div>
      <div class="info" data-act="irDia" data-dia="${e.d < h0 ? h0 : e.d}"><strong>${ilu(e, 18)} ${esc(e.t)}</strong><span>${escSub(e) || CAT_ESCOLA[e.c][0]}</span></div></div>`).join('')}</div>`;
}
function vEscolaPend() {
  return `<div class="card"><h3>${ic('sino')}Eventos escolares sem data <em>${ESCOLA_PEND.length}</em></h3>${ESCOLA_PEND.map((p, i) => `<div class="row lemb">
    <div class="info"><strong>${esc(p.t)}</strong><span>${[p.s, p.o].filter(Boolean).map(esc).join(' · ')}</span></div>
    <button class="btn ghost" data-act="pendEscola" data-i="${i}">Definir data</button></div>`).join('')}</div>`;
}

// ---------- impressão da agenda (calendário escolar e pagamentos, cada um na sua folha) ----------
const mesImp = () => dlg.querySelector('#impMes')?.value || ui.mes;
function dImprimir() {
  abrir(`${cab('Imprimir agenda', 'Calendário escolar e pagamentos saem em folhas separadas.')}
    <div class="body">
      ${campo('Mês', `<input id="impMes" type="month" value="${ui.mes}">`)}
      <div class="card" style="margin:0"><h3>🎭 Calendário escolar</h3>
        <button class="btn block" data-act="impEscolaMes">Imprimir o mês (grade + lista)</button>
        <button class="btn block" data-act="impEscolaAno">Imprimir o ano 2027 inteiro</button></div>
      <div class="card" style="margin:12px 0 0"><h3>💳 Pagamentos</h3>
        <button class="btn block" data-act="impPag">Imprimir pagamentos do mês</button></div>
    </div>`);
}
function imprimirDoc(html) {
  fechar();
  document.getElementById('printDoc')?.remove();
  const d = document.createElement('div');
  d.id = 'printDoc'; d.className = 'print-doc'; d.innerHTML = html;
  document.body.appendChild(d); document.body.classList.add('imprimindo');
  const fim = () => { document.body.classList.remove('imprimindo'); d.remove(); window.removeEventListener('afterprint', fim); };
  window.addEventListener('afterprint', fim);
  setTimeout(() => window.print(), 150);
}
const pcab = (t, s) => `<header class="pd-cab"><img src="logo.png" alt="" onerror="this.remove()"><div><h1>${t}</h1><p>${s}</p></div><small>Emitido em ${fmtData(hoje())}</small></header>`;
const pEv = e => `<tr><td class="pd-d">${e.d === e.e ? fmtData(e.d).slice(0, 5) : fmtData(e.d).slice(0, 5) + ' a ' + fmtData(e.e).slice(0, 5)}</td><td class="pd-a">${ilu(e, 28)}</td>
  <td><b>${esc(e.t)}</b>${escSub(e) ? `<br><small>${escSub(e)}</small>` : ''}</td><td class="pd-c"><i style="background:${escCor(e)}"></i>${CAT_ESCOLA[e.c][0]}</td></tr>`;
function docEscolaMes(ym) {
  const [y, m] = ym.split('-').map(Number), n = new Date(y, m, 0).getDate(), ini = new Date(y, m - 1, 1).getDay();
  let cel = '<td class="vz"></td>'.repeat(ini), c = ini;
  for (let d = 1; d <= n; d++) {
    const data = `${ym}-${pad(d)}`, ev = escolaDia(data);
    cel += `<td><b>${d}</b>${ev.map(e => `<span class="pd-ev" style="--ec:${escCor(e)}">${ilu(e, 14)} ${esc(e.t)}</span>`).join('')}</td>`;
    if (++c % 7 === 0 && d < n) cel += '</tr><tr>';
  }
  cel += '<td class="vz"></td>'.repeat((7 - c % 7) % 7);
  const lista = escolaEntre(`${ym}-01`, `${ym}-${pad(n)}`);
  return `${pcab('Calendário escolar · ' + nomeMes(ym), 'Colégio Vita')}
    <table class="pd-grade"><thead><tr>${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody><tr>${cel}</tr></tbody></table>
    ${lista.length ? `<table class="pd-lista">${lista.map(pEv).join('')}</table>` : '<p>Sem eventos escolares neste mês.</p>'}`;
}
function docEscolaAno() {
  const meses = [...new Set(ESCOLA.flatMap(e => [e.d.slice(0, 7), e.e.slice(0, 7)]))].sort();
  return pcab('Calendário escolar 2027', 'Colégio Vita') + meses.map(ym => {
    const [y, m] = ym.split('-').map(Number), ev = escolaEntre(`${ym}-01`, `${ym}-${pad(new Date(y, m, 0).getDate())}`);
    return `<section class="pd-mes"><h2>${nomeMes(ym)}</h2><table class="pd-lista">${ev.map(pEv).join('')}</table></section>`;
  }).join('') + (ESCOLA_PEND.length ? `<section class="pd-mes"><h2>Sem data definida</h2><table class="pd-lista">${ESCOLA_PEND.map(p => `<tr><td class="pd-d">—</td><td class="pd-a">📌</td><td><b>${esc(p.t)}</b><br><small>${[p.s, p.o].filter(Boolean).map(esc).join(' · ')}</small></td><td></td></tr>`).join('')}</table></section>` : '');
}
function docPagamentos(ym) {
  const its = itensDoMes(ym), tot = its.reduce((s, i) => s + +i.valor, 0), pagos = its.filter(i => i.pago).reduce((s, i) => s + +i.valor, 0);
  const rot = { pago: 'Pago', enviado: 'No financeiro', atrasado: 'Atrasado', hoje: 'Vence hoje', proximo: 'Vence em breve', pendente: 'A vencer' };
  return `${pcab('Pagamentos · ' + nomeMes(ym), 'Gestão 360 · Colégio Vita')}
    <table class="pd-lista pd-pag"><thead><tr><th>Venc.</th><th>Favorecido</th><th>Descrição</th><th>Forma</th><th>Situação</th><th class="r">Valor</th></tr></thead><tbody>
    ${its.map(i => `<tr><td class="pd-d">${fmtData(i.venc).slice(0, 5)}</td><td><b>${esc(i.titulo)}</b></td><td>${esc(i.sub || '')}</td><td>${esc(i.forma || '')}</td><td>${rot[status(i)]}</td><td class="r">${brl(i.valor)}</td></tr>`).join('') || '<tr><td colspan="6">Nenhum pagamento neste mês.</td></tr>'}
    </tbody></table>
    <p class="pd-tot"><b>Total do mês: ${brl(tot)}</b> · Pago: ${brl(pagos)} · Em aberto: ${brl(tot - pagos)}</p>`;
}

function vAgenda() {
  const [y, m] = ui.mes.split('-').map(Number);
  const n = new Date(y, m, 0).getDate(), ini = new Date(y, m - 1, 1).getDay();
  const its = itensDoMes(ui.mes), porDia = {};
  its.forEach(i => (porDia[+i.venc.slice(8)] ??= []).push(i));
  const h = hoje();
  if (!ui.dia || ui.dia.slice(0, 7) !== ui.mes) {
    ui.dia = h.slice(0, 7) === ui.mes ? h : (its.find(i => !i.pago) || its[0])?.venc || `${ui.mes}-01`;
  }
  let cel = '<i></i>'.repeat(ini);
  for (let d = 1; d <= n; d++) {
    const data = `${ui.mes}-${pad(d)}`, l = porDia[d] || [], lb = lembretesDoDia(data), imp = agendaDia(data), ev = ui.escola ? escolaDia(data) : []; // imp: dia de leitura das impressoras
    cel += `<button class="day ${data === h ? 'today' : ''} ${data === ui.dia ? 'sel' : ''}" data-act="dia" data-dia="${data}">
      <span class="num">${d}</span>${ev.length ? `<span class="arte" title="${esc(ev[0].t)}">${ilu(ev[0], 32)}</span>` : ''}
      <span class="chips">${ev.slice(0, 1).map(x => `<span class="chip escola" style="--ec:${escCor(x)}">${ilu(x, 14)} ${esc(x.t)}</span>`).join('')}${ev.length > 1 ? `<span class="more">+${ev.length - 1} escola</span>` : ''}${imp ? imp.itens.map(i => `<span class="chip ${i.st}">${i.rotulo}</span>`).join('') : ''}${lb.slice(0, 2).map(x => `<span class="chip lembrete ${x.feito ? 'feito' : ''}">${x.hora ? esc(x.hora) + ' ' : ''}${esc(x.titulo)}</span>`).join('')}${l.slice(0, 3).map(i => `<span class="chip ${status(i)}">${esc(i.titulo)}</span>`).join('')}${l.length > 3 ? `<span class="more">+${l.length - 3}</span>` : ''}</span>
      <span class="dots">${ev.slice(0, 3).map(x => `<i class="escola" style="background:${escCor(x)}"></i>`).join('')}${imp ? imp.itens.map(i => `<i class="${i.st}"></i>`).join('') : ''}${lb.slice(0, 2).map(() => '<i class="lembrete"></i>').join('')}${l.slice(0, 5).map(i => `<i class="${status(i)}"></i>`).join('')}</span>
    </button>`;
  }
  const sel = porDia[+ui.dia.slice(8)] || [], lembDia = lembretesDoDia(ui.dia), evDia = ui.escola ? escolaDia(ui.dia) : [];
  return `<div class="cols agenda">
    <div class="card cal"><div class="dow">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="grid">${cel}</div>
      <div class="legend"><span><i class="pago"></i>Pago</span><span><i class="pendente"></i>A vencer</span><span><i class="enviado"></i>No financeiro</span><span><i class="proximo"></i>Vence em breve</span><span><i class="atrasado"></i>Atrasado</span><span><i class="lembrete"></i>Lembrete</span><button type="button" class="btn ghost" data-act="togEscola" aria-pressed="${ui.escola}">${ui.escola ? 'Ocultar' : 'Mostrar'} calendário escolar</button><button type="button" class="btn ghost" data-act="imprimir">${ic('impressoras')}Imprimir</button></div></div>
    <div class="card"><h3>${fmtData(ui.dia)} <em>${brl(sel.reduce((s, i) => s + +i.valor, 0))}</em></h3>
      ${agendaPainel(ui.dia)}
      ${evDia.map(escRow).join('')}
      ${lembDia.map(lembRow).join('')}
      ${sel.length ? sel.map(linha).join('') : (lembDia.length || evDia.length || agendaPainel(ui.dia) ? '' : vazio('Dia livre', 'Nada agendado neste dia.'))}
      <button class="btn block" data-act="novoLembrete" data-data="${ui.dia}">${ic('sino')}Adicionar lembrete neste dia</button>
      <button class="btn block" data-act="novoPedido" data-venc="${ui.dia}">${ic('mais')}Agendar pagamento neste dia</button></div>
    ${ui.escola ? vEscolaPend() : ''}
  </div>`;
}

function vMensais() {
  const q = ui.busca.trim().toLowerCase();
  const todos = itensDoMes(ui.mes).filter(i => i.kind === 'mensal');
  const its = todos.filter(i => {
    const s = status(i);
    if (ui.filtro === 'abertos' && i.pago) return false;
    if (ui.filtro === 'pagos' && !i.pago) return false;
    if (ui.filtro === 'atrasados' && s !== 'atrasado') return false;
    if (ui.filtro === 'financeiro' && !(i.enviado && !i.pago)) return false;
    if (ui.filtro === 'aenviar' && (i.enviado || i.pago)) return false;
    return !q || `${i.titulo} ${i.sub} ${i.e.cnpj}`.toLowerCase().includes(q);
  });
  const chip = (k, t) => `<button class="pill ${ui.filtro === k ? 'on' : ''}" data-act="filtro" data-f="${k}">${t}</button>`;
  return `<div class="tools">
      <input id="busca" class="search" type="search" placeholder="Buscar empresa, área ou CNPJ" value="${esc(ui.busca)}" data-input="busca">
      <div class="pills">${chip('todos', 'Todos')}${chip('aenviar', 'A enviar')}${chip('financeiro', 'Enviados ao financeiro')}${chip('abertos', 'Em aberto')}${chip('pagos', 'Pagos')}${chip('atrasados', 'Atrasados')}</div>
      <button class="btn primary" data-act="novaEmpresa" data-cat="mensal">${ic('mais')}Empresa</button>
    </div>
    <div class="card so-cel">${its.length ? its.map(linha).join('') + `<div class="tot"><span>${its.length} de ${todos.length} contratos</span><b>${brl(its.reduce((s, i) => s + +i.valor, 0))}</b></div>` : vazio('Nada por aqui', 'Ajuste a busca ou o filtro.')}</div>
    <div class="card flush so-tela">${its.length ? `<table>
      <thead><tr><th>Empresa</th><th class="h-md">CNPJ</th><th class="h-sm">Tipo</th><th>Vence</th><th class="h-md">Forma</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead>
      <tbody>${its.map(i => `<tr data-act="detalhe" ${ref(i)}>
        <td><strong>${esc(i.titulo)}</strong><small>${esc(i.sub)}</small></td>
        <td class="h-md mono">${esc(i.e.cnpj) || '—'}</td>
        <td class="h-sm"><span class="tag ${i.tipo === 'FIXO' ? 'fx' : 'vr'}">${i.tipo === 'FIXO' ? 'Fixo' : 'Variável'}</span></td>
        <td class="mono">${fmtData(i.venc)}</td>
        <td class="h-md">${esc(i.forma)}</td>
        <td class="r mono"><b>${brl(i.valor)}</b></td>
        <td>${badge(i)}${i.anexos.length ? `<span class="clipn">${ic('clip')}${i.anexos.length}</span>` : ''}</td>
        <td class="r acts">${acoes(i)}</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="8"><span>${its.length} de ${todos.length} contratos</span><b>${brl(its.reduce((s, i) => s + +i.valor, 0))}</b></td></tr></tfoot>
    </table>` : vazio('Nada por aqui', 'Ajuste a busca ou o filtro.')}</div>`;
}

function vPedidos() {
  const todos = state.pedidos.map(d => achar('pedido', d.id)).filter(Boolean);
  const its = todos.filter(i => ui.fPed === 'todos' || (ui.fPed === 'pagos') === i.pago)
    .sort((a, b) => ui.fPed === 'abertos' ? a.venc.localeCompare(b.venc) : b.venc.localeCompare(a.venc));
  const chip = (k, t) => `<button class="pill ${ui.fPed === k ? 'on' : ''}" data-act="fPed" data-f="${k}">${t}</button>`;
  return `<div class="tools">
      <div class="pills">${chip('abertos', 'Em aberto')}${chip('pagos', 'Pagos')}${chip('todos', 'Todos')}</div>
      <span class="grow"></span>
      <button class="btn primary" data-act="novoPedido">${ic('mais')}Pagamento único</button>
    </div>
    <div class="card">${its.length ? its.map(linha).join('')
      : vazio(todos.length ? 'Nenhum pedido neste filtro' : 'Nenhum pedido ainda', 'Anexe o pedido, a nota ou o boleto e defina o vencimento — ele entra na agenda e nos alertas.')}</div>`;
}

function vPrestadores() {
  const l = state.empresas.filter(e => e.cat === 'prestador').sort((a, b) => a.nome.localeCompare(b.nome));
  return `<div class="tools"><span class="grow muted">${l.length} prestadores cadastrados</span>
      <button class="btn primary" data-act="novaEmpresa" data-cat="prestador">${ic('mais')}Prestador</button></div>
    <div class="people">${l.map(e => `<div class="person">
      <div class="av">${esc(e.nome.slice(0, 2))}</div>
      <div class="info"><strong>${esc(e.nome)}</strong><span>${esc(e.area)}</span>${e.contato ? `<span>${esc(e.contato)}</span>` : ''}</div>
      <div class="pa"><button class="btn sm" data-act="novoPedido" data-forn="${esc(e.nome)}">Novo pedido</button>
      <button class="btn sm ghost" data-act="editarEmpresa" data-id="${e.id}">Editar</button></div></div>`).join('')}</div>`;
}

function vDocs() {
  const l = [...state.docs].sort((a, b) => b.data.localeCompare(a.data) || b.id.localeCompare(a.id));
  return `<div class="tools"><span class="grow muted">${l.length} documento${l.length === 1 ? '' : 's'} arquivado${l.length === 1 ? '' : 's'}</span>
      <button class="btn primary" data-act="novoDoc">${ic('mais')}Arquivar documento</button></div>
    ${l.length ? `<div class="people">${l.map(d => `<div class="person doc">
      <div class="av">${ic('pedidos')}</div>
      <div class="info"><strong>${esc(d.titulo)}</strong><span>${fmtData(d.data)} · ${esc(d.anexo.nome)}</span></div>
      ${d.descricao ? `<p class="desc">${esc(d.descricao)}</p>` : ''}
      ${d.enviadoEm ? `<span class="badge enviado">Enviado em ${fmtData(d.enviadoEm)}</span>` : ''}
      <div class="pa"><button class="btn sm" data-act="verDoc" data-id="${d.id}">Ver</button>
        <button class="btn sm" data-act="baixarDoc" data-id="${d.id}">${ic('baixar')}Baixar</button>
        <button class="btn sm primary" data-act="enviarDoc" data-id="${d.id}">${ic('enviar')}Enviar</button>
        <span class="grow"></span><button class="btn sm danger" data-act="excluirDoc" data-id="${d.id}">Excluir</button></div></div>`).join('')}</div>`
      : `<div class="card">${vazio('Nenhum documento arquivado', 'Guarde contratos, notas e comprovantes com uma descrição e envie quando precisar.')}</div>`}`;
}

const VIEWS = {
  painel: ['Painel', vPainel], agenda: ['Agenda', vAgenda], mensais: ['Mensais', vMensais],
  pedidos: ['Pedidos', vPedidos], documentos: ['Documentos', vDocs, 'Docs'], prestadores: ['Prestadores', vPrestadores, 'Prestad.'],
  impressoras: ['Impressoras', vImpressoras, 'Impress.'],
  patrimonio: ['Patrimônio Vita', vPatrimonio, 'Patrim.'],
  atas: ['Atas de reunião', vAtas, 'Atas'],
  anotacoes: ['Anotações', vAnotacoes, 'Notas'],
  livros: ['Cadeiras', vLivros],
  material: ['Material escolar', vMaterial, 'Material'],
  cadeiras: ['Relatório de cadeiras', vCadeiras, 'Cadeiras'],
  equipe: ['Time Jandson', vEquipe, 'Equipe'],
  destaque: ['Destaque do Mês', vDestaque, 'Destaque'],
  ponto: ['Ponto virtual', vPonto, 'Ponto'],
};

function render() {
  const act = document.activeElement, fid = act?.id, pos = act?.selectionStart;
  if (cloud.ativo && (!cloud.user || cloud.carregando)) {
    app.innerHTML = `<div class="login"><div class="card"><img class="logo big" src="logo.png" alt="Gestão 360"><h1>Gestão 360</h1>
      <p>Pagamentos, pedidos e agenda em um só lugar.</p>
      ${cloud.pronto && !cloud.user ? `<button class="btn primary block" data-act="login">Entrar com Google</button>` : '<p class="muted">Conectando…</p>'}
      ${cloud.erro ? `<p class="err">${esc(cloud.erro)}</p>` : ''}</div></div>`;
    return;
  }
  const func = souFuncionario();                       // funcionário: só a aba Impressoras
  if (func) ui.view = 'impressoras';
  if (!func) vigiarForaEscola();
  if (!func) vigiarChegadas();
  const nAl = func ? 0 : alertas().length + alertasForaEscola().length + chegadasNaoVistas();
  const VV = func ? { impressoras: VIEWS.impressoras } : VIEWS;
  const nav = cls => Object.entries(VV).map(([k, [t, , curto]]) =>
    `<button class="${cls} ${ui.view === k ? 'on' : ''}" data-act="ir" data-v="${k}">${ic(k)}<span>${cls === 'tab' && curto || t}</span></button>`).join('');
  const comMes = !['pedidos', 'prestadores', 'documentos', 'patrimonio', 'atas', 'anotacoes', 'livros', 'material', 'cadeiras', 'equipe', 'destaque', 'ponto'].includes(ui.view);
  const anim = ui.anim ? 'in' : ''; ui.anim = false;
  app.innerHTML = `<div class="shell ${ui.menuEsc ? 'menu-esc' : ''}">
    <aside class="side">
      <div class="brand"><img class="logo" src="logo.png" alt="Gestão 360"><div><b>Gestão 360</b><span>Pagamentos · v1.0</span></div></div>
      <nav>${nav('nav')}</nav>
      <div class="cloud">${ic('nuvem')}<div>${func
        ? `<b>Acesso de funcionário</b><span>${esc(cloud.user.email || '')}</span><button class="link" data-act="logout">Sair</button>`
        : cloud.user
        ? `<b>${cloud.equipe ? `Compartilhado · ${cloud.equipe.membros.length} pessoa${cloud.equipe.membros.length > 1 ? 's' : ''}` : 'Sincronizado'}</b><span>${esc(cloud.user.email || '')}</span><button class="link" data-act="equipe">Compartilhar</button><button class="link" data-act="logout">Sair</button>`
        : `<b>Modo local</b><span>Dados só neste navegador</span>`}${func ? '' : '<button class="link" data-act="backup">Backup</button>'}</div></div>
    </aside>
    <main>
      <header class="top">
        <h1>${VIEWS[ui.view][0]}</h1>
        ${comMes ? `<div class="mes"><button data-act="mes" data-d="-1" aria-label="Mês anterior">${ic('esq')}</button>
          <button class="lbl" data-act="mes" data-d="0" title="Voltar para o mês atual">${nomeMes(ui.mes)}</button>
          <button data-act="mes" data-d="1" aria-label="Próximo mês">${ic('dir')}</button></div>` : '<span class="grow"></span>'}
        ${func ? '' : `<button class="btn primary novo" data-act="novo" title="Novo pagamento">${ic('mais')}<span>Novo pagamento</span></button>`}
        <button class="bell tema" data-act="tema" aria-label="Aparência: cor e modo" title="Aparência">${ic('paleta')}</button>
        ${func ? '' : `<button class="bell ${nAl ? 'on' : ''}" data-act="alertas" aria-label="Alertas">${ic('sino')}${nAl ? `<em>${nAl}</em>` : ''}</button>`}
      </header>
      <section class="view ${anim}">${VIEWS[ui.view][1]()}</section>
    </main>
    <nav class="tabs" ${func ? 'style="grid-template-columns:1fr"' : ''}><button class="tab tab-esconde" data-act="menu" aria-label="Esconder o menu">${ic('esq')}</button>${nav('tab')}</nav>
    <button class="tabs-puxa" data-act="menu" aria-label="Mostrar o menu">${ic('dir')}</button>
  </div>`;
  if (anim) app.querySelectorAll('.kpi b').forEach(contar);
  if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch {} } }
}

// ---------- diálogos ----------
function abrir(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
const fechar = () => { if (dlg.open) dlg.close(); ctx = null; };
const cab = (t, s = '') => `<header><div><h2>${t}</h2>${s ? `<p>${s}</p>` : ''}</div><button class="xbtn" data-act="fechar" aria-label="Fechar">${ic('x')}</button></header>`;
const campo = (l, html, cls = '') => `<label class="f ${cls}"><span>${l}</span>${html}</label>`;
const opts = (l, v) => l.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('');

function dDetalhe(it) {
  ctx = { kind: it.kind, key: it.key };
  const e = it.e, d = it.d;
  const dados = e?.dados || '';
  const info = (l, v) => v ? `<div><span>${l}</span><b>${v}</b></div>` : '';
  abrir(`${cab(esc(it.titulo), esc(it.sub || ''))}
    <div class="body">
      <div class="hero"><div><span>${it.pago ? 'Valor pago' : 'Valor'}</span><b>${brl(it.valor)}</b></div>${badge(it)}</div>
      <div class="infos">
        ${info('Vencimento', fmtData(it.venc))}
        ${info('Pago em', it.pago ? fmtData(it.dataPago) : '')}
        ${info('Enviado ao financeiro', it.enviado ? fmtData(it.enviado) : '')}
        ${info('Forma', esc(it.forma))}
        ${info('Tipo', it.kind === 'pedido' ? 'Pedido avulso' : it.tipo === 'FIXO' ? 'Mensal fixo' : 'Mensal variável')}
        ${info('CNPJ', esc(e?.cnpj))}
        ${info('Contato', esc(e?.contato))}
      </div>
      ${dados ? `<div class="pix"><div><span>Dados para pagamento (${esc(it.forma)})</span><b class="mono">${esc(dados)}</b></div>
        <button class="btn sm" data-act="copiar" data-t="${esc(dados)}">${ic('copiar')}Copiar</button></div>` : ''}
      ${d?.obs ? `<p class="obs">${esc(d.obs)}</p>` : ''}
      <h4>Anexos</h4>
      <div class="files">${it.anexos.map(a => `<div class="file"><button class="link" data-act="ver" data-aid="${a.id}">${ic('clip')}${esc(a.nome)}</button>
        <button class="btn sm" data-act="baixarAnexo" data-aid="${a.id}">${ic('baixar')}Baixar</button>
        <button class="xbtn sm" data-act="delAnexo" data-aid="${a.id}" aria-label="Remover anexo">${ic('x')}</button></div>`).join('') || '<p class="muted">Nenhum arquivo anexado.</p>'}</div>
      <label class="drop">${ic('clip')}<span>Anexar pedido, boleto, nota ou comprovante</span><input type="file" multiple data-change="anexar" accept="image/*,.pdf,.xml,.doc,.docx,.xls,.xlsx"></label>
    </div>
    <footer>
      <button class="btn ghost" data-act="${it.kind === 'pedido' ? 'editarPedido' : 'editarEmpresa'}" data-id="${it.kind === 'pedido' ? it.key : e.id}">Editar</button>
      ${it.kind === 'pedido' && !it.pago ? `<button class="btn ghost" data-act="virarLembrete" data-id="${it.key}" title="Tira o valor e deixa só o aviso na agenda">Virar lembrete</button>` : ''}
      <span class="grow"></span>
      ${it.anexos.length || it.d?.obs ? `<button class="btn ghost" data-act="pdfFin" ${ref(it)} title="Capa com os dados e observações + NF e boletos em um PDF só">${ic('clip')}PDF único</button>` : ''}
      ${it.pago ? `<button class="btn" data-act="desfazer">Desfazer baixa</button>` : `${it.enviado ? `<button class="btn" data-act="enviarFin" ${ref(it)}>Reenviar</button><button class="btn" data-act="desfazerEnvio">Desfazer envio</button>` : `<button class="btn fin" data-act="enviarFin" ${ref(it)}>${ic('enviar')}Financeiro</button>`}
        <button class="btn ${it.enviado ? '' : 'primary'}" data-act="pagar" ${ref(it)} title="Use só quando o financeiro confirmar o pagamento">${ic('check')}${it.enviado ? 'Financeiro pagou' : 'Dar baixa'}</button>`}
    </footer>`);
}

function dPagar(it) {
  ctx = { kind: it.kind, key: it.key };
  abrir(`${cab('Dar baixa no pagamento', `${esc(it.titulo)} · vence ${fmtData(it.venc)}`)}
    <form data-form="pagar"><div class="body">
      <div class="g2">
        ${campo('Valor pago (R$)', `<input name="valor" type="number" step="0.01" min="0" required value="${(+it.valor || 0).toFixed(2)}">`)}
        ${campo('Data do pagamento', `<input name="data" type="date" required value="${hoje()}">`)}
      </div>
      ${it.tipo === 'VARIÁVEL' ? '<p class="hint">Conta variável: confira o valor da fatura deste mês.</p>' : ''}
      ${campo('Comprovante (opcional)', `<input name="arq" type="file" multiple accept="image/*,.pdf">`)}
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span>
      <button class="btn primary" type="submit">${ic('check')}Confirmar pagamento</button></footer></form>`);
}

function dEmpresa(e, cat) {
  const n = !e; e ??= { cat, tipo: 'FIXO', forma: 'PIX', dia: 10 };
  const mensal = e.cat === 'mensal';
  abrir(`${cab(n ? (mensal ? 'Nova empresa mensal' : 'Novo prestador') : 'Editar cadastro')}
    <form data-form="empresa" data-id="${e.id || ''}" data-cat="${e.cat}"><div class="body">
      ${campo('Nome', `<input name="nome" required value="${esc(e.nome)}" autocomplete="off">`)}
      ${campo(mensal ? 'Área de manutenção' : 'Serviço', `<input name="area" value="${esc(e.area)}">`)}
      <div class="g2">
        ${campo('CNPJ / CPF', `<input name="cnpj" value="${esc(e.cnpj)}">`)}
        ${campo('Contato', `<input name="contato" value="${esc(e.contato)}" placeholder="Telefone ou e-mail">`)}
      </div>
      ${mensal ? `<div class="g3">
        ${campo('Valor (R$)', `<input name="valor" type="number" step="0.01" min="0" required value="${e.valor ?? ''}">`)}
        ${campo('Dia do vencimento', `<input name="dia" type="number" min="1" max="31" required value="${e.dia}">`)}
        ${campo('Tipo', `<select name="tipo">${opts(['FIXO', 'VARIÁVEL'], e.tipo)}</select>`)}
      </div>
      <div class="g2">
        ${campo('Forma de pagamento', `<select name="forma">${opts(FORMAS, e.forma)}</select>`)}
        ${campo('Chave PIX / dados', `<input name="dados" value="${esc(e.dados)}">`)}
      </div>` : campo('Chave PIX / dados de pagamento', `<input name="dados" value="${esc(e.dados)}">`)}
    </div><footer>${n ? '' : `<button type="button" class="btn danger" data-act="excluirEmpresa" data-id="${e.id}">Excluir</button>`}
      <span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button>
      <button class="btn primary" type="submit">Salvar</button></footer></form>`);
}

function dPedido(d, pre = {}) {
  const n = !d; d ??= { fornecedor: pre.forn || '', venc: pre.venc || hoje(), forma: 'PIX', valor: pre.valor, descricao: pre.descricao };
  abrir(`${cab(n ? 'Novo pagamento único' : 'Editar pagamento', 'Entra na agenda e nos alertas pelo vencimento.')}
    <form data-form="pedido" data-id="${d.id || ''}"><div class="body">
      ${campo('Fornecedor', `<input name="fornecedor" required list="forn" value="${esc(d.fornecedor)}" autocomplete="off">
        <datalist id="forn">${state.empresas.map(e => `<option value="${esc(e.nome)}">`).join('')}</datalist>`)}
      ${campo('Descrição', `<input name="descricao" required value="${esc(d.descricao)}" placeholder="Ex.: troca de vidro da portaria">`)}
      <div class="g3">
        ${campo('Valor (R$)', `<input name="valor" type="number" step="0.01" min="0" required value="${d.valor ?? ''}">`)}
        ${campo('Vencimento', `<input name="venc" type="date" required value="${d.venc}">`)}
        ${campo('Forma', `<select name="forma">${opts(FORMAS, d.forma)}</select>`)}
      </div>
      ${campo('Observações', `<textarea name="obs" rows="2">${esc(d.obs)}</textarea>`)}
      ${campo(n ? 'Anexar pedido / nota / boleto' : 'Adicionar anexos', `<input name="arq" type="file" multiple accept="image/*,.pdf,.xml,.doc,.docx,.xls,.xlsx">`)}
    </div><footer>${n ? '' : `<button type="button" class="btn danger" data-act="excluirPedido" data-id="${d.id}">Excluir</button>`}
      <span class="grow"></span><button type="button" class="btn ghost" data-act="fechar">Cancelar</button>
      <button class="btn primary" type="submit">Salvar pagamento</button></footer></form>`);
}

function foraHtml() {
  const f = alertasForaEscola(); if (!f.length) return '';
  const q = ts => ts ? new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'sem horário';
  return `<h4 class="sec">Fora da escola <em>${f.length}</em></h4>${f.map(a => `<div class="row"><div class="info"><strong>${esc(a.pat)}${a.resp ? ' · ' + esc(a.resp) : ''}</strong><span>${a.on ? 'Online agora' : 'Último sinal ' + q(a.ts)} · ${a.ssid ? 'Wi-Fi ' + esc(a.ssid) : 'IP ' + esc(a.ip || '?')}</span></div><button class="btn sm" data-act="rasLocal" data-id="${esc(a.id)}">Ver local</button>${Number.isFinite(+a.lat) && a.lat != null ? `<a class="btn sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${+a.lat},${+a.lng}">Mapa</a>` : ''}</div>`).join('')}`;
}
function dAlertas() {
  const al = alertas();
  const cheg = chegadasHtml(); marcarChegadasVistas();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  abrir(`${cab('Alertas', al.length ? `${al.length} pagamentos pedem atenção` : 'Pagamentos em dia')}
    <div class="body">
      <div class="cfg">
        <label>Avisar com <select data-change="dias">${[1, 2, 3, 5, 7, 10].map(n => `<option value="${n}" ${n === state.config.diasAlerta ? 'selected' : ''}>${n} dia${n > 1 ? 's' : ''}</option>`).join('')}</select> de antecedência</label>
        ${perm === 'granted' ? '<span class="badge pago">Notificações ativas</span>'
          : perm === 'default' ? `<button class="btn sm" data-act="notif">${ic('sino')}Ativar notificações</button>`
          : '<span class="muted">Notificações bloqueadas no navegador</span>'}
      </div>
      ${cheg}
      ${foraHtml()}
      ${al.length ? `<h4 class="sec">Pagamentos</h4>` + al.map(linha).join('') : vazio('Nenhum pagamento em alerta', 'Nada vencido nem vencendo no período.')}
      ${instalado() ? '' : `<h4 class="sec">Aplicativo</h4>
      <button class="btn block" style="margin-top:0" data-act="instalar">${ic('baixar')}Instalar o app neste aparelho</button>`}
      <h4 class="sec">Dados</h4>
      ${cloud.user ? `<button class="btn block primary" style="margin:0 0 8px" data-act="equipe">${ic('prestadores')}Compartilhar com outras pessoas</button>` : ''}
      <button class="btn block" style="margin-top:0" data-act="backup">Backup: baixar ou restaurar os dados</button>
      ${cloud.user && !souFuncionario() ? `<button class="btn block" style="margin-top:8px" data-act="leitura">${ic('documentos')}Link de leitura (relatório da manhã)</button>` : ''}
      <h4 class="sec">WhatsApp</h4>
      <div class="g2">
        ${campo('Meu WhatsApp (com DDD)', `<input type="tel" data-change="zapMeu" value="${esc(state.config.zapMeu)}" placeholder="(79) 90000-0000">`)}
        ${campo('WhatsApp do financeiro', `<input type="tel" data-change="zapFin" value="${esc(zapFin())}" placeholder="(79) 90000-0000">`)}
      </div>
      <button class="btn block zapc" data-act="zapResumo">${ic('zap')}Enviar resumo dos alertas no meu WhatsApp</button>
      <div class="auto"><div><b>Aviso automático</b><span>${cloud.user ? 'Todo dia às 8h o resumo chega no seu WhatsApp, mesmo com o app fechado.' : 'Todo dia às 8h, mesmo com o app fechado. Fica disponível depois de conectar ao Firebase.'}</span></div>
        ${cloud.user ? `<button class="btn sm" data-act="zapTeste">Testar agora</button>` : ''}</div>
    </div>`);
}

function dNovo() {
  abrir(`${cab('Novo pagamento', 'Que tipo de pagamento você quer criar?')}
    <div class="body opts">
      <button class="opt" data-act="novoPedido">${ic('pedidos')}<b>Pagamento único</b><span>Pedido, nota ou boleto com data de vencimento. Dá para anexar o documento.</span></button>
      <button class="opt" data-act="novoLembrete">${ic('sino')}<b>Lembrete</b><span>Compromisso na agenda sem valor: aula, reunião, visita. Não entra nas contas.</span></button>
      <button class="opt" data-act="novaEmpresa" data-cat="mensal">${ic('mensais')}<b>Mensal recorrente</b><span>Contrato que se repete todo mês no mesmo dia, fixo ou variável.</span></button>
    </div>`);
}

function dEnviar(it) {
  ctx = { kind: it.kind, key: it.key };
  const num = zapFin();
  abrir(`${cab('Enviar ao financeiro', `${esc(it.titulo)} · ${brl(it.valor)}`)}
    <form data-form="enviar"><div class="body">
      ${campo('Mensagem', `<textarea name="msg" rows="8">${esc(msgFin(it))}</textarea>`)}
      <p class="nota">${it.anexos.length ? `${it.anexos.length} anexo(s): o WhatsApp leva a mensagem e um <b>link com a tela do pagamento e botão Baixar</b> para cada NF e boleto (vale 30 dias, sem login).` : 'Este pagamento não tem anexos.'}
        <b>Enviar PDF único</b> junta uma capa (dados e observações) com a NF e os boletos em um arquivo só.
        Destino: ${esc(num)}.</p>
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span>
      <button class="btn" type="submit" value="marcar">Só marcar como enviado</button>
      <button class="btn" type="submit" value="pdf" title="Junta capa com os dados e observações + NF e boletos em um PDF só">${ic('clip')}Enviar PDF único</button>
      <button class="btn zapc" type="submit" value="zap">${ic('zap')}Enviar ao financeiro (WhatsApp)</button></footer></form>`);
}

function dDoc() {
  abrir(`${cab('Arquivar documento', 'Guarde o arquivo com uma descrição e envie quando quiser.')}
    <form data-form="doc"><div class="body">
      ${campo('Título', `<input name="titulo" required placeholder="Ex.: Contrato de manutenção do elevador" autocomplete="off">`)}
      ${campo('Descrição', `<textarea name="descricao" rows="3" placeholder="O que é, de quem, para quê"></textarea>`)}
      ${campo('Arquivo', `<input name="arq" type="file" required accept="image/*,.pdf,.xml,.doc,.docx,.xls,.xlsx">`)}
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Cancelar</button><span class="grow"></span>
      <button class="btn" type="submit" value="arquivar">Só arquivar</button>
      <button class="btn primary" type="submit" value="enviar">${ic('enviar')}Arquivar e enviar</button></footer></form>`);
}

async function enviarDoc(d) {
  const r = await compartilhar(`*${d.titulo}*${d.descricao ? '\n' + d.descricao : ''}`, [d.anexo], zapFin());
  if (!r) return;
  d.enviadoEm = hoje(); save();
  toast(r === 'zap+arquivos' ? AVISO_ARQ : 'Documento enviado');
}

function dTema() {
  const atual = tema.cor || (tema.custom ? '' : 'azul');
  abrir(`${cab('Aparência', 'A cor e o modo ficam salvos neste aparelho.')}
    <div class="body">
      <h4>Cor do app</h4>
      <div class="swatches">
        ${Object.entries(CORES).map(([k, [n, a, b]]) => `<button class="sw ${atual === k ? 'on' : ''}" data-act="cor" data-c="${k}"><i style="background:linear-gradient(135deg,${a},${b})"></i><span>${n}</span></button>`).join('')}
        <label class="sw ${atual ? '' : 'on'}"><i style="background:${atual ? 'conic-gradient(#f43f5e,#f59e0b,#22c55e,#06b6d4,#6366f1,#d946ef,#f43f5e)' : esc(tema.custom)}"></i><span>Outra cor</span>
          <input type="color" data-input="corLivre" value="${esc(tema.custom || '#2476ff')}"></label>
      </div>
      <h4 class="sec">Modo</h4>
      <div class="seg">${[['', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([k, n]) => `<button class="${(tema.modo || '') === k ? 'on' : ''}" data-act="modo" data-m="${k}">${n}</button>`).join('')}</div>
    </div>`);
}

async function baixar(meta) {
  const u = await urlAnexo(meta);
  if (!u) return toast('Este arquivo foi anexado em outro aparelho.');
  const a = document.createElement('a');
  a.href = u; a.download = meta.nome; a.target = '_blank'; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
  toast(`Baixando ${meta.nome}`);
}

function dEquipe(lista) {
  const eq = cloud.equipe, eu = (cloud.user?.email || '').toLowerCase();
  const souDono = !eq || eq.id === cloud.user.uid;
  const membros = lista || (eq ? eq.membros : [eu]);
  abrir(`${cab('Compartilhar dados', souDono ? 'Quem estiver na lista vê e edita os mesmos pagamentos.' : `Você usa os dados compartilhados por ${esc(eq.donoEmail)}.`)}
    <form data-form="equipe"><div class="body">
      <h4>Pessoas com acesso</h4>
      <div class="files">${membros.map(m => `<div class="file"><span class="mail">${esc(m)}${m === (eq?.donoEmail || eu) ? ' <em class="badge pago">dono</em>' : ''}</span>
        ${souDono && m !== eu ? `<button type="button" class="xbtn sm" data-act="tirarMembro" data-m="${esc(m)}" aria-label="Remover ${esc(m)}">${ic('x')}</button>` : ''}
        <input type="hidden" name="m" value="${esc(m)}"></div>`).join('')}</div>
      ${souDono ? `${campo('Adicionar pessoa (e-mail da conta Google dela)', `<input name="novo" type="email" placeholder="nome@gmail.com" autocomplete="off">`)}
      <p class="nota">A pessoa abre o app, entra com esse e-mail e já cai nos dados compartilhados. Anexos continuam em cada aparelho.</p>` : '<p class="nota">Só quem criou o compartilhamento pode incluir ou remover pessoas.</p>'}
    </div><footer><button type="button" class="btn ghost" data-act="fechar">Fechar</button><span class="grow"></span>
      ${souDono ? '<button class="btn primary" type="submit">Salvar</button>' : ''}</footer></form>`);
}

async function dVer(a) {
  const u = await urlAnexo(a);
  if (!u) return toast('Este arquivo foi anexado em outro aparelho.');
  const img = (a.tipo || '').startsWith('image/');
  abrir(`${cab(esc(a.nome))}<div class="body viewer">${img ? `<img src="${u}" alt="">` : `<iframe src="${u}" title="${esc(a.nome)}"></iframe>`}</div>
    <footer><button class="btn ghost" data-act="voltar">Voltar</button><span class="grow"></span><a class="btn primary" href="${u}" download="${esc(a.nome)}">Baixar</a></footer>`);
}

// ---------- ações ----------
const atual = () => ctx && achar(ctx.kind, ctx.key);
const reabrir = () => { const it = atual(); it ? dDetalhe(it) : fechar(); };

const acts = {
  novoLembrete: el => dLembrete(null, { data: el.dataset.data }),
  imprimir: () => dImprimir(),
  impEscolaMes: () => imprimirDoc(docEscolaMes(mesImp())),
  impEscolaAno: () => imprimirDoc(docEscolaAno()),
  impPag: () => imprimirDoc(docPagamentos(mesImp())),
  togEscola: () => { ui.escola = !ui.escola; render(); },
  pendEscola: el => { const p = ESCOLA_PEND[+el.dataset.i]; if (p) dLembrete(null, { titulo: p.t, desc: [p.s, p.o].filter(Boolean).join(' · ') }); },
  editarLembrete: el => { const l = state.lembretes.find(x => x.id === el.dataset.id); if (l) dLembrete(l); },
  feitoLembrete: el => { const l = state.lembretes.find(x => x.id === el.dataset.id); if (l) { l.feito = !l.feito; save(); } },
  delLembrete: el => {
    const l = state.lembretes.find(x => x.id === el.dataset.id);
    if (!l || !confirm(`Excluir o lembrete "${l.titulo}"?`)) return;
    state.lembretes = state.lembretes.filter(x => x !== l); save(); fechar(); toast('Lembrete excluído');
  },
  irDia: el => { ui.view = 'agenda'; ui.mes = el.dataset.dia.slice(0, 7); ui.dia = el.dataset.dia; ui.anim = true; render(); window.scrollTo(0, 0); },
  virarLembrete: el => {
    const d = state.pedidos.find(x => x.id === el.dataset.id);
    if (!d) return;
    const anex = (d.anexos || []).length;
    if (!confirm(`Transformar "${d.fornecedor}" em lembrete?\nO valor${anex ? ` e ${anex} anexo(s)` : ''} saem do pagamento; fica só o aviso na agenda.`)) return;
    (d.anexos || []).forEach(delAnexo);
    state.lembretes.push({ id: uid(), titulo: d.fornecedor, data: d.venc, hora: '', desc: [d.descricao, d.obs].filter(Boolean).join(' · ') });
    state.pedidos = state.pedidos.filter(x => x !== d);
    ui.mes = d.venc.slice(0, 7); ui.dia = d.venc; save(); fechar(); toast('Virou lembrete na agenda');
  },
  gmodo: el => { (ui.g ??= {}).modo = el.dataset.m; render(); },
  gmes: el => { ui.mes = el.dataset.mes; ui.dia = null; ui.anim = false; render(); },
  ir: el => { ui.view = el.dataset.v; ui.anim = true; render(); window.scrollTo(0, 0); },
  kpi: el => { ui.view = 'mensais'; ui.filtro = el.dataset.f; ui.anim = true; render(); window.scrollTo(0, 0); },
  novo: dNovo,
  tema: dTema,
  instalar: async () => {
    if (!instalar) return toast('No Chrome ou Edge: menu ⋮ → "Instalar Gestão 360". No iPhone: Compartilhar → "Adicionar à Tela de Início".');
    instalar.prompt();
    await instalar.userChoice.catch(() => {});
    instalar = null; render();
  },
  equipe: () => dEquipe(),
  leitura: () => dLeitura(),
  criarLeitura: async el => {
    el.disabled = true;
    state.config.leitura = { id: novoIdLeitura(), criado: hoje() }; save();
    const ok = await syncLeitura(true);
    dLeitura(); toast(ok ? 'Link de leitura criado' : 'Link criado, mas não sincronizou: ' + leitErro);
  },
  copiarLeitura: async () => {
    const id = state.config.leitura?.id; if (!id) return;
    try { await navigator.clipboard.writeText(linkLeitura(id)); toast('Link copiado'); } catch { toast('Toque no link e copie'); }
  },
  atualizarLeitura: async el => { el.disabled = true; const ok = await syncLeitura(true); el.disabled = false; toast(ok ? 'Resumo atualizado' : 'Não atualizou: ' + leitErro); },
  trocarLeitura: async el => {
    const velho = state.config.leitura?.id;
    if (!velho || !confirm('Trocar o link? O link antigo para de funcionar e a rotina da manhã precisa do novo.')) return;
    el.disabled = true;
    try { await apagarLeitura(velho); } catch (e) { toast('Não apagou o link antigo: ' + e.message); el.disabled = false; return; }
    state.config.leitura = { id: novoIdLeitura(), criado: hoje() }; save();
    const ok = await syncLeitura(true);
    dLeitura(); toast(ok ? 'Link novo criado. Atualize a rotina com ele.' : 'Link novo criado, mas não sincronizou: ' + leitErro);
  },
  desligarLeitura: async el => {
    const id = state.config.leitura?.id;
    if (!id || !confirm('Desativar o link de leitura? A página para de funcionar e o relatório da manhã fica sem agenda e pagamentos.')) return;
    el.disabled = true;
    try { await apagarLeitura(id); } catch (e) { toast('Não desativou: ' + e.message); el.disabled = false; return; }
    delete state.config.leitura; leitUlt = ''; save(); fechar(); toast('Link de leitura desativado');
  },
  tirarMembro: el => dEquipe([...dlg.querySelectorAll('input[name=m]')].map(i => i.value).filter(m => m !== el.dataset.m)),
  cor: el => { tema = { ...tema, cor: el.dataset.c, custom: null }; aplicarTema(); dTema(); },
  modo: el => { tema = { ...tema, modo: el.dataset.m }; aplicarTema(); dTema(); },
  enviarFin: el => { const it = achar(el.dataset.kind, el.dataset.key); if (it) dEnviar(it); },
  pdfFin: async el => {
    const it = achar(el.dataset.kind, el.dataset.key); if (!it) return;
    try { const p = await pdfFin(it); if (p) toast(avisoPdf(p) || 'PDF pronto'); } catch (err) { toast('Não foi possível montar o PDF: ' + err.message); }
  },
  desfazerEnvio: () => { const it = atual(); if (!it) return; delete rec(it).enviado; save(); reabrir(); toast('Envio desfeito'); },
  novoDoc: dDoc,
  verDoc: el => { const d = state.docs.find(x => x.id === el.dataset.id); if (d) dVer(d.anexo); },
  enviarDoc: el => { const d = state.docs.find(x => x.id === el.dataset.id); if (d) enviarDoc(d); },
  excluirDoc: el => {
    const d = state.docs.find(x => x.id === el.dataset.id);
    if (!d || !confirm(`Excluir "${d.titulo}" e o arquivo?`)) return;
    delAnexo(d.anexo); state.docs = state.docs.filter(x => x !== d); save(); toast('Documento excluído');
  },
  backup: () => abrir(`${cab('Backup dos dados', 'Guarde uma cópia ou traga os dados de outro lugar.')}
    <div class="body">
      <button class="btn block" data-act="exportar">Baixar cópia dos dados (.json)</button>
      <label class="drop">${ic('clip')}<span>Restaurar de um arquivo de backup</span><input type="file" accept=".json,application/json" data-change="importar"></label>
      <p class="nota" style="margin-top:10px">Restaurar troca todos os cadastros e pagamentos atuais pelos do arquivo. Os anexos não entram no backup.</p>
    </div>`),
  exportar: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    a.download = `gestao360-backup-${hoje()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  zapTeste: async el => {
    el.disabled = true;
    try { const r = await avisoZapAgora(); toast(r.enviado ? `Resumo enviado: ${r.quantidade} pagamento(s)` : r.motivo); }
    catch (e) { toast('Não foi possível enviar: ' + e.message); }
    finally { el.disabled = false; }
  },
  zapResumo: () => {
    const al = alertas();
    const linhas = al.map(i => `${status(i) === 'atrasado' ? '🔴' : '🟡'} ${fmtData(i.venc).slice(0, 5)} · ${i.titulo} · ${brl(i.valor)}`);
    const txt = al.length ? `*Gestão 360 · Alertas de pagamento*\n${linhas.join('\n')}\n\nTotal: ${brl(al.reduce((s, i) => s + +i.valor, 0))}`
      : '*Gestão 360*\nTudo em dia: nenhum pagamento vencido ou vencendo.';
    window.open(zapUrl(state.config.zapMeu, txt), '_blank', 'noopener');
  },
  mes: el => { ui.mes = +el.dataset.d ? addMes(ui.mes, +el.dataset.d) : hoje().slice(0, 7); ui.dia = null; render(); },
  dia: el => { ui.dia = el.dataset.dia; render(); },
  filtro: el => { ui.filtro = el.dataset.f; render(); },
  fPed: el => { ui.fPed = el.dataset.f; render(); },
  fechar, voltar: reabrir,
  alertas: dAlertas,
  login: () => login().catch(e => toast(e.message)),
  logout: () => logout(),
  detalhe: el => { const it = achar(el.dataset.kind, el.dataset.key); if (it) dDetalhe(it); },
  pagar: el => { const it = achar(el.dataset.kind, el.dataset.key); if (it) dPagar(it); },
  desfazer: () => { const it = atual(); if (!it) return; rec(it).pago = false; save(); reabrir(); toast('Baixa desfeita'); },
  novaEmpresa: el => dEmpresa(null, el.dataset.cat),
  editarEmpresa: el => dEmpresa(state.empresas.find(e => e.id === el.dataset.id)),
  excluirEmpresa: el => {
    const e = state.empresas.find(x => x.id === el.dataset.id);
    if (!e || !confirm(`Excluir ${e.nome}? O histórico de pagamentos dela também sai da agenda.`)) return;
    state.empresas = state.empresas.filter(x => x !== e); save(); fechar(); toast('Cadastro excluído');
  },
  novoPedido: el => dPedido(null, { forn: el.dataset.forn, venc: el.dataset.venc }),
  editarPedido: el => dPedido(state.pedidos.find(d => d.id === el.dataset.id)),
  excluirPedido: el => {
    const d = state.pedidos.find(x => x.id === el.dataset.id);
    if (!d || !confirm('Excluir este pedido e seus anexos?')) return;
    (d.anexos || []).forEach(delAnexo);
    state.pedidos = state.pedidos.filter(x => x !== d); save(); fechar(); toast('Pedido excluído');
  },
  copiar: el => navigator.clipboard.writeText(el.dataset.t).then(() => toast('Copiado'), () => toast('Não foi possível copiar')),
  ver: el => { const a = atual()?.anexos.find(x => x.id === el.dataset.aid); if (a) dVer(a); },
  baixarAnexo: el => { const a = atual()?.anexos.find(x => x.id === el.dataset.aid); if (a) baixar(a); },
  baixarDoc: el => { const d = state.docs.find(x => x.id === el.dataset.id); if (d) baixar(d.anexo); },
  delAnexo: el => {
    const it = atual(); if (!it) return;
    const r = rec(it), a = r.anexos.find(x => x.id === el.dataset.aid);
    if (!a || !confirm(`Remover ${a.nome}?`)) return;
    delAnexo(a); r.anexos = r.anexos.filter(x => x !== a); save(); reabrir();
  },
  notif: async () => { await Notification.requestPermission(); dAlertas(); notificar(true); },
};

const forms = {
  lembrete(v, f) {
    const dados = { titulo: v.titulo.trim(), data: v.data, hora: v.hora || '', desc: (v.desc || '').trim() };
    const l = state.lembretes.find(x => x.id === f.dataset.id);
    if (l) Object.assign(l, dados); else state.lembretes.push({ id: uid(), ...dados });
    ui.view = 'agenda'; ui.mes = v.data.slice(0, 7); ui.dia = v.data;
    save(); fechar(); toast('Lembrete salvo na agenda');
  },
  async equipe(v, f) {
    const lista = [...f.querySelectorAll('input[name=m]')].map(i => i.value);
    if (v.novo?.trim()) lista.push(v.novo);
    await salvarEquipe(lista);
    toast('Compartilhamento salvo'); dEquipe();
  },
  async enviar(v, f, sub) {
    const it = atual(); if (!it) return;
    let r = 'marcar';
    let aviso = '';
    if (sub?.value === 'zap') {
      const w = it.anexos.length ? abrirZap() : null;
      if (w) toast('Preparando os arquivos...');
      const z = await zapComLink(it, v.msg, w); if (!z) return;
      r = z.r; aviso = z.aviso;
    }
    else if (sub?.value === 'pdf') {
      let p; try { p = await pdfFin(it); } catch (err) { return toast('Não foi possível montar o PDF: ' + err.message); }
      if (!p) return; r = p.r; aviso = avisoPdf(p);
    }
    rec(it).enviado = hoje(); save(); fechar();
    toast(aviso || (r === 'zap+arquivos' ? AVISO_ARQ : `${it.titulo}: enviado ao financeiro`));
  },
  async doc(v, f, sub) {
    const [anexo] = await subir(f.arq.files);
    if (!anexo) return;
    const d = { id: uid(), titulo: v.titulo.trim(), descricao: (v.descricao || '').trim(), data: hoje(), anexo };
    state.docs.push(d); ui.view = 'documentos'; save(); fechar();
    if (sub?.value === 'enviar') await enviarDoc(d); else toast('Documento arquivado');
  },
  async pagar(v, f) {
    const it = atual(); if (!it) return;
    const novos = await subir(f.arq.files);
    const r = rec(it);
    r.pago = true; r.valor = +v.valor; r.anexos.push(...novos);
    if (it.kind === 'pedido') r.dataPago = v.data; else r.data = v.data;
    save(); fechar(); toast(`Pagamento de ${it.titulo} registrado`);
  },
  empresa(v, f) {
    const dados = { nome: v.nome.trim(), area: (v.area || '').trim(), cnpj: (v.cnpj || '').trim(), contato: (v.contato || '').trim(), dados: (v.dados || '').trim() };
    if (f.dataset.cat === 'mensal') Object.assign(dados, { valor: +v.valor, dia: Math.min(31, Math.max(1, +v.dia)), tipo: v.tipo, forma: v.forma });
    const e = state.empresas.find(x => x.id === f.dataset.id);
    if (e) Object.assign(e, dados); else state.empresas.push({ id: uid(), cat: f.dataset.cat, ...dados });
    save(); fechar(); toast('Cadastro salvo');
  },
  async pedido(v, f) {
    const novos = await subir(f.arq.files);
    const dados = { fornecedor: v.fornecedor.trim(), descricao: v.descricao.trim(), valor: +v.valor, venc: v.venc, forma: v.forma, obs: (v.obs || '').trim() };
    const d = state.pedidos.find(x => x.id === f.dataset.id);
    if (d) { Object.assign(d, dados); (d.anexos ??= []).push(...novos); }
    else state.pedidos.push({ id: uid(), pago: false, criado: hoje(), anexos: novos, ...dados });
    ui.mes = v.venc.slice(0, 7); ui.dia = v.venc;
    save(); fechar(); toast('Pedido salvo na agenda');
  },
};

// aba Impressoras: ações e formulários ficam em impressoras.js
Object.assign(acts, impActs);
Object.assign(forms, impForms);
// aba Patrimônio Vita: ações e formulários ficam em patrimonio.js
Object.assign(acts, patActs);
Object.assign(forms, patForms);
// aba Atas de reunião: ações e formulários ficam em atas.js
Object.assign(acts, atasActs);
Object.assign(forms, atasForms);
Object.assign(acts, livrosActs);
Object.assign(forms, livrosForms);
Object.assign(acts, matActs);
Object.assign(forms, matForms);
Object.assign(acts, cadeirasActs);
// aba Equipe de apoio: escala, rotina e relatório do dia ficam em equipe.js
Object.assign(acts, eqActs);
Object.assign(acts, dsActs);
Object.assign(acts, ptActs);
Object.assign(acts, anotActs);

// menu lateral do celular: esconde na borda e volta puxando (toque na aba ou arrastando para o lado)
acts.menu = (_el, _ev, forcar) => {
  ui.menuEsc = typeof forcar === 'boolean' ? forcar : !ui.menuEsc;
  try { localStorage.setItem(MENU_K, ui.menuEsc ? '1' : '0'); } catch {}
  document.querySelector('.shell')?.classList.toggle('menu-esc', ui.menuEsc);
};
(() => {
  let x0 = 0, y0 = 0;
  document.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!matchMedia('(max-width: 820px)').matches || dlg.open) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dy) > 45 || Math.abs(dx) < 55) return;
    if (ui.menuEsc && x0 < 36 && dx > 0) acts.menu(null, null, false);
    else if (!ui.menuEsc && x0 < 84 && dx < 0) acts.menu(null, null, true);
  }, { passive: true });
})();
Object.assign(forms, eqForms);
Object.assign(forms, dsForms);
Object.assign(forms, ptForms);
Object.assign(forms, anotForms);

document.addEventListener('click', ev => {
  if (ev.target === dlg) return fechar();
  const el = ev.target.closest('[data-act]');
  // funcionário só usa a aba Impressoras e a aparência; qualquer outra ação é ignorada
  if (el && souFuncionario() && !/^(imp|fechar$|logout$|login$|tema$|cor$|modo$|mes$|voltar$|instalar$|menu$)/.test(el.dataset.act)) return;
  if (el && acts[el.dataset.act]) acts[el.dataset.act](el, ev);
});
document.addEventListener('submit', async ev => {
  ev.preventDefault();
  const f = ev.target, h = forms[f.dataset.form];
  if (!h) return;
  const b = f.querySelector('[type=submit]'); b.disabled = true;
  try { await h(Object.fromEntries(new FormData(f)), f, ev.submitter); }
  catch (e) { console.error(e); toast('Não foi possível salvar: ' + e.message); }
  finally { b.disabled = false; }
});
document.addEventListener('input', ev => {
  impInputs[ev.target.dataset.input]?.(ev.target);
  patInputs[ev.target.dataset.input]?.(ev.target);
  atasInputs[ev.target.dataset.input]?.(ev.target);
  livrosInputs[ev.target.dataset.input]?.(ev.target);
  matInputs[ev.target.dataset.input]?.(ev.target);
  cadeirasInputs[ev.target.dataset.input]?.(ev.target);
  eqInputs[ev.target.dataset.input]?.(ev.target);
  dsInputs[ev.target.dataset.input]?.(ev.target);
  anotInputs[ev.target.dataset.input]?.(ev.target);
  if (ev.target.dataset.input === 'busca') { ui.busca = ev.target.value; render(); }
  if (ev.target.dataset.input === 'corLivre') {
    tema = { ...tema, cor: null, custom: ev.target.value }; aplicarTema();
    dlg.querySelectorAll('.sw').forEach(s => s.classList.toggle('on', s.contains(ev.target)));
    ev.target.previousElementSibling.previousElementSibling.style.background = ev.target.value;
  }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (impChanges[t.dataset.change]) return impChanges[t.dataset.change](t);
  if (patChanges[t.dataset.change]) return patChanges[t.dataset.change](t);
  if (eqChanges[t.dataset.change]) return eqChanges[t.dataset.change](t);
  if (dsChanges[t.dataset.change]) return dsChanges[t.dataset.change](t);
  if (ptChanges[t.dataset.change]) return ptChanges[t.dataset.change](t);
  if (t.dataset.change === 'zapMeu' || t.dataset.change === 'zapFin') { state.config[t.dataset.change] = t.value.trim(); save(); toast('Número salvo'); }
  if (t.dataset.change === 'importar' && t.files[0]) {
    try {
      const dados = JSON.parse(await t.files[0].text());
      if (!confirm(`Trocar os dados atuais pelos do backup (${(dados.empresas || []).length} cadastros)?`)) return;
      restaurar(dados); fechar(); toast('Backup restaurado');
    } catch (e) { toast('Não foi possível restaurar: ' + e.message); }
  }
  if (t.dataset.change === 'dias') { state.config.diasAlerta = +t.value; save(); dAlertas(); }
  if (t.dataset.change === 'anexar') {
    const it = atual(); if (!it || !t.files.length) return;
    t.closest('.drop').classList.add('busy');
    const novos = await subir(t.files);
    rec(it).anexos.push(...novos); save(); reabrir();
    if (novos.length) toast(`${novos.length} arquivo${novos.length > 1 ? 's' : ''} anexado${novos.length > 1 ? 's' : ''}`);
  }
});
dlg.addEventListener('close', () => { ctx = null; });

// ---------- lembretes ----------
function notificarLembretes() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const l = state.lembretes.filter(x => x.data === hoje() && !x.feito);
  const k = 'gestao360:notif-lemb';
  if (!l.length || localStorage.getItem(k) === hoje()) return;
  localStorage.setItem(k, hoje());
  try { new Notification('Gestão 360 · Lembretes de hoje', { body: l.map(x => (x.hora ? x.hora + ' ' : '') + x.titulo).join(' · '), tag: 'gestao360-lemb' }); } catch {}
}
function notificar(forcar) {
  notificarLembretes();
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const al = alertas(); if (!al.length) return;
  const k = 'gestao360:notif';
  if (!forcar && localStorage.getItem(k) === hoje()) return;
  localStorage.setItem(k, hoje());
  const c = s => al.filter(i => status(i) === s).length;
  const partes = [[c('atrasado'), 'atrasado(s)'], [c('hoje'), 'vence(m) hoje'], [c('proximo'), 'vence(m) em breve']].filter(p => p[0]).map(p => p.join(' '));
  try { new Notification('Gestão 360 · Pagamentos', { body: `${partes.join(' · ')} — total ${brl(al.reduce((s, i) => s + +i.valor, 0))}`, tag: 'gestao360' }); } catch {}
}

// ---------- interações ----------
const semMes = () => ['pedidos', 'prestadores', 'documentos', 'patrimonio', 'atas', 'anotacoes', 'livros', 'material', 'cadeiras', 'equipe', 'destaque', 'ponto'].includes(ui.view);
const mudarMes = n => { ui.mes = addMes(ui.mes, n); ui.dia = null; ui.anim = true; render(); };
// brilho que acompanha o cursor nos cartões
document.addEventListener('pointermove', ev => {
  const el = ev.target.closest?.('.kpi, .person, .opt, .card');
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', `${ev.clientX - r.left}px`);
  el.style.setProperty('--my', `${ev.clientY - r.top}px`);
});
// teclado: setas trocam o mês, N cria pagamento
document.addEventListener('keydown', ev => {
  if (dlg.open || ev.ctrlKey || ev.metaKey || ev.altKey || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName) || document.body.classList.contains('nasa-aberto') || ev.target.closest?.('.nasa-svg')) return;
  if (!app.querySelector('.shell')) return;
  if (!semMes() && ev.key === 'ArrowLeft') mudarMes(-1);
  else if (!semMes() && ev.key === 'ArrowRight') mudarMes(1);
  else if (ev.key.toLowerCase() === 'n' && !souFuncionario()) dNovo();
});
// celular: deslizar para os lados troca o mês
let tx = null, ty = 0;
document.addEventListener('touchstart', ev => { tx = dlg.open || ev.target.closest?.('.imp-scroll') ? null : ev.touches[0].clientX; ty = ev.touches[0].clientY; }, { passive: true });
document.addEventListener('touchend', ev => {
  if (tx === null) return;
  const dx = ev.changedTouches[0].clientX - tx, dy = ev.changedTouches[0].clientY - ty;
  tx = null;
  if (Math.abs(dx) < 80 || Math.abs(dy) > 50 || dlg.open || semMes() || !app.querySelector('.shell')) return;
  mudarMes(dx < 0 ? 1 : -1);
}, { passive: true });

window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); instalar = ev; render(); });
window.addEventListener('appinstalled', () => { instalar = null; render(); toast('App instalado'); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

const util = { zapUrl, esc, ic, abrir, fechar, cab, campo, toast, render, ui, subir, dVer, baixar, dPedido, hoje, fmtData, nomeMes, MESES, vazio };
initImp(util);
initPat(util);
initAtas(util);
initLivros(util);
initMat({ ...util, zapUrl });
initCadeiras(util);
initEquipe(util);
initDestaque(util);
initPonto(util);
initAnotacoes(util);
initChegadas(util);
aplicarTema();
onChange(render);
onChange(() => setTimeout(aberturaAuto, 600));
onChange(() => { clearTimeout(syncLeitura.t); syncLeitura.t = setTimeout(() => syncLeitura(), 1500); });
render();
setTimeout(aberturaAuto, 1200);
initCloud();
notificar(); notificarImp();
setInterval(() => { render(); notificar(); notificarImp(); syncLeitura(); }, 30 * 60 * 1000);

// ---------- atualização automática ----------
// Compara o código publicado com o que está rodando; se mudou, recarrega sozinho (sem formulário aberto).
const ARQ_APP = ['index.html', 'sw.js', 'app.js', 'arte.js', 'calendario.js', 'styles.css', 'store.js', 'impressoras.js', 'imp-calc.js', 'patrimonio.js', 'rastreio.js', 'atas.js', 'livros.js', 'cadeiras.js', 'cadeiras-dados.js', 'equipe.js', 'equipe-calc.js', 'equipe-docs.js', 'destaque.js', 'ponto.js', 'ponto-calc.js', 'anotacoes.js', 'nasa-charts.js', 'nasa.css', 'xlsx.js'];
const assinatura = async () => {
  const partes = await Promise.all(ARQ_APP.map(f => fetch(`${f}?_=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.text() : '').catch(() => '')));
  let h = 0; const t = partes.join('\u0001');
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0;
  return t.length ? `${t.length}:${h}` : '';
};
const BUILD = '2026-12-17-a';   // igual ao de versao.json: se diferir, o código aberto é antigo e o app se recarrega
let assinaturaInicial = '', atualizando = false;
const verificarVersao = async () => {
  if (atualizando || document.hidden || !navigator.onLine) return;
  try {
    const v = await fetch(`versao.json?_=${Date.now()}`, { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (v?.build && v.build !== BUILD && !dlg.open) {
      atualizando = true; toast('Nova versão disponível. Atualizando…');
      try { const regs = await navigator.serviceWorker?.getRegistrations?.(); await Promise.all((regs || []).map(r => r.update())); } catch { /* sem service worker */ }
      setTimeout(() => location.reload(), 1200); return;
    }
    const s = await assinatura();
    if (!s) return;
    if (!assinaturaInicial) { assinaturaInicial = s; return; }
    if (s !== assinaturaInicial && !dlg.open) {
      atualizando = true; toast('Nova versão disponível. Atualizando…');
      try { const regs = await navigator.serviceWorker?.getRegistrations?.(); await Promise.all((regs || []).map(r => r.update())); } catch { /* sem service worker */ }
      setTimeout(() => location.reload(), 1200);
    }
  } catch { /* offline: tenta depois */ }
};
setTimeout(verificarVersao, 3000);
setInterval(verificarVersao, 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) verificarVersao(); });
