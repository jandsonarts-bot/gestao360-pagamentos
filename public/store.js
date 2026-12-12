// Camada de dados: localStorage sempre; Firestore + Storage quando o Firebase está configurado.
import { firebaseConfig, usarStorage } from './firebase-config.js';
import { normalizar as normalizarImp } from './imp-calc.js';

const LS = 'gestao360:v1';
const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
const listeners = new Set();

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// papel: 'dono' (vê tudo) | 'funcionario' (vê só a aba Impressoras, liberada pelo dono)
export const cloud = { ativo: !!firebaseConfig, pronto: !firebaseConfig, user: null, equipe: null, erro: null, papel: 'dono', impDono: null, carregando: false };
export let state = load();
export const souFuncionario = () => cloud.papel === 'funcionario';

let fb = null, unsub = null, timer = null, unsubImp = null, impRef = null, impPronto = false, timerImp = null;
let unsubMat = null, timerMat = null, matPronto = false, matDono = null, matLast = {};
const jsonImp = () => JSON.stringify({ ...state.imp, atualizado: 0 });
let impJson = jsonImp();
const temDadosImp = i => !!(i && (i.impressoras?.length || i.leituras?.length));

function seed() {
  // O app começa vazio: os cadastros ficam na conta de cada usuário, nunca no código.
  const d = new Date();
  return {
    v: 1, atualizado: 0,
    inicio: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
    config: { diasAlerta: 3, zapMeu: '', zapFin: '' },
    empresas: [], pagamentos: {}, pedidos: [], docs: [], lembretes: [],
    imp: normalizarImp(),
  };
}

function normalizar(s) {
  s.config ??= { diasAlerta: 3 };
  s.pagamentos ??= {};
  s.pedidos ??= [];
  s.docs ??= [];
  s.empresas ??= [];
  s.lembretes ??= [];   // lembretes da agenda (sem valor, não entram nas contas)
  s.imp = normalizarImp(s.imp); // controle de impressoras locadas (aba Impressoras)
  return s;
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(LS));
    if (s && Array.isArray(s.empresas)) return normalizar(s);
  } catch {}
  return seed();
}

const persistLocal = () => { try { localStorage.setItem(LS, JSON.stringify(state)); } catch {} };
const emit = () => listeners.forEach(f => f());
export const onChange = fn => listeners.add(fn);

export function save() {
  state.atualizado = Date.now();
  const j = jsonImp();
  if (j !== impJson) { impJson = j; state.imp.atualizado = Date.now(); clearTimeout(timerImp); timerImp = setTimeout(pushImp, 500); }
  persistLocal();
  emit();
  clearTimeout(timer);
  timer = setTimeout(pushCloud, 500);
  clearTimeout(timerMat); timerMat = setTimeout(pushMat, 800);
}

// Dados das impressoras: ficam também num documento só deles (impressoras/{dono}/dados/principal),
// que o dono pode liberar para funcionários sem mostrar o resto do sistema.
async function pushImp() {
  if (!fb || !cloud.user || !impRef || !impPronto) return;
  try { await fb.F.setDoc(impRef, JSON.parse(JSON.stringify(state.imp))); cloud.erroImp = null; }
  catch (e) { cloud.erroImp = e.message; if (souFuncionario()) { cloud.erro = e.message; emit(); } else console.warn('Impressoras: não sincronizou o documento próprio:', e.message); }
}

function assinarImp(dono) {
  const { F, db } = fb;
  unsubImp?.();
  impRef = F.doc(db, 'impressoras', dono, 'dados', 'principal');
  impPronto = false;
  unsubImp = F.onSnapshot(impRef, snap => {
    if (snap.metadata.hasPendingWrites) return;
    const d = snap.exists() ? snap.data() : null, atual = state.imp.atualizado || 0;
    impPronto = true;
    if (d && (d.atualizado || 0) > atual) {
      state.imp = normalizarImp(d); impJson = jsonImp(); persistLocal(); emit();
      if (!souFuncionario()) pushCloud();            // mantém a cópia dentro do documento principal em dia
    } else if ((!d && temDadosImp(state.imp)) || (d && (d.atualizado || 0) < atual)) pushImp();
  }, e => {
    impPronto = false; cloud.erroImp = e.message;
    if (souFuncionario()) { cloud.erro = e.message; emit(); } else console.warn('Impressoras: leitura do documento próprio falhou:', e.message);
  });
}

async function acharFuncionario() {
  const { F, db } = fb;
  try {
    const qs = await F.getDocs(F.query(F.collection(db, 'impressoras'), F.where('funcionarios', 'array-contains', meuEmail()), F.limit(1)));
    if (!qs.empty) return { id: qs.docs[0].id, ...qs.docs[0].data() };
  } catch (e) { console.warn('Acesso de funcionário não consultado:', e.message); }
  return null;
}

function entrarComoFuncionario(f) {
  cloud.papel = 'funcionario'; cloud.impDono = f.id; cloud.donoEmail = f.donoEmail || '';
  // nunca mostra os dados de outra pessoa que usou este navegador antes
  const mesmo = localStorage.getItem('gestao360:imp-dono') === f.id;
  const imp = mesmo ? state.imp : null;
  state = seed(); if (imp) state.imp = normalizarImp(imp);
  impJson = jsonImp();
  localStorage.setItem('gestao360:imp-dono', f.id); localStorage.setItem(LS_ORIGEM, '');
  persistLocal();
  assinarImp(f.id);
}

export async function lerFuncionarios() {
  if (!fb || !cloud.user) return [];
  const s = await fb.F.getDoc(fb.F.doc(fb.db, 'impressoras', cloud.user.uid));
  return s.exists() ? (s.data().funcionarios || []) : [];
}

// Só o dono (quem usa sozinho ou quem criou o compartilhamento) libera funcionários.
export async function salvarFuncionarios(emails) {
  if (!fb || !cloud.user) throw new Error('Entre na sua conta primeiro.');
  const eu = cloud.user;
  if (souFuncionario() || (cloud.equipe && cloud.equipe.id !== eu.uid)) throw new Error('Só o dono do sistema libera funcionários.');
  const lista = [...new Set(emails.map(e => e.trim().toLowerCase()).filter(Boolean))];
  const invalido = lista.find(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (invalido) throw new Error(`E-mail inválido: ${invalido}`);
  if (lista.includes(meuEmail())) throw new Error('Seu próprio e-mail não precisa ser incluído.');
  await fb.F.setDoc(fb.F.doc(fb.db, 'impressoras', eu.uid), { dono: eu.uid, donoEmail: meuEmail(), funcionarios: lista });
  return lista;
}

// ---------- Firebase ----------
// Os dados ficam em um destes lugares:
//   users/{uid}/dados/principal      -> uso individual
//   equipes/{dono}/dados/principal   -> compartilhado com os e-mails em equipes/{dono}.membros
const LS_ORIGEM = 'gestao360:origem'; // de qual documento veio a cópia local
let ref = null;

// Firestore não aceita lista dentro de lista (ex.: apoio.pessoas[].turno = [["06:00","10:00"],...]).
// Ao gravar, cada lista aninhada vira { __l: [...] }; ao ler, volta ao formato original.
const enc = (v, dentro = false) => Array.isArray(v)
  ? (dentro ? { __l: v.map(x => enc(x, true)) } : v.map(x => enc(x, true)))
  : (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v);
const dec = v => Array.isArray(v) ? v.map(dec)
  : (v && typeof v === 'object' ? (Array.isArray(v.__l) ? v.__l.map(dec) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)]))) : v);
// A aba Material escolar (muitos alunos) não cabe no documento principal (limite de 1 MB do Firestore):
// ela vai para documentos próprios em material/{dono}/dados/{cfg | al_<série>_<turma>}.
const paraNuvem = o => { const { material, ...resto } = o; return enc(JSON.parse(JSON.stringify(resto))); };
const slug = t => String(t || 'x').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '_') || 'x';
export function fatiasMaterial(m) {
  const out = { cfg: { cfg: m.cfg || {}, series: m.series || {} } };
  (m.alunos || []).forEach(a => { (out['al_' + slug(a.serie) + '_' + slug(a.turma)] ??= { alunos: [] }).alunos.push(a); });
  return out;
}
async function pushMat() {
  timerMat = null;
  if (!fb || !cloud.user || !matDono || !matPronto || !state.material) return;
  const { F, db } = fb, f = fatiasMaterial(state.material);
  try {
    for (const [id, v] of Object.entries(f)) {
      const j = JSON.stringify(v);
      if (matLast[id] === j) continue;
      await F.setDoc(F.doc(db, 'material', matDono, 'dados', id), enc(JSON.parse(j)));
      matLast[id] = j;
    }
    for (const id of Object.keys(matLast)) if (!(id in f)) { await F.deleteDoc(F.doc(db, 'material', matDono, 'dados', id)); delete matLast[id]; }
    cloud.erroMat = null;
  } catch (e) { cloud.erroMat = e.message; console.warn('Material: não sincronizou:', e.message); }
}
function assinarMat(dono) {
  const { F, db } = fb;
  unsubMat?.(); matPronto = false; matLast = {}; matDono = dono;
  const origem = 'material:' + dono;
  const ant = localStorage.getItem('gestao360:mat-origem');
  if (ant && ant !== origem) state.material = undefined;   // cópia local de outra conta: não mistura nem envia
  try { localStorage.setItem('gestao360:mat-origem', origem); } catch {}
  unsubMat = F.onSnapshot(F.collection(db, 'material', dono, 'dados'), snap => {
    if (snap.metadata.hasPendingWrites && matPronto) return;
    const docs = {}; snap.forEach(d => { docs[d.id] = dec(d.data()); });
    const temNuvem = Object.keys(docs).length > 0;
    if (!timerMat && temNuvem) {                          // há edição local ainda não enviada? então ela vence
      const m = state.material ??= { cfg: {}, series: {}, alunos: [] };
      if (docs.cfg) { m.cfg = docs.cfg.cfg || m.cfg; m.series = docs.cfg.series || m.series; }
      m.alunos = [];
      Object.entries(docs).forEach(([k, v]) => { if (k !== 'cfg') m.alunos.push(...(v.alunos || [])); });
      matLast = {}; Object.entries(fatiasMaterial(m)).forEach(([k, v]) => { matLast[k] = JSON.stringify(v); });
      persistLocal(); emit();
    }
    const primeira = !matPronto; matPronto = true;
    if (primeira && !temNuvem && state.material) pushMat();   // primeira vez: sobe o que já existe neste aparelho
  }, e => { cloud.erroMat = e.message; console.warn('Material: leitura falhou:', e.message); });
}

async function pushCloud() {
  if (!fb || !cloud.user || !ref) return;
  try {
    await fb.F.setDoc(ref, paraNuvem(state));
    cloud.erro = null;
  } catch (e) { cloud.erro = e.message; emit(); }
}

const meuEmail = () => (cloud.user?.email || '').toLowerCase();

async function acharEquipe() {
  const { F, db } = fb;
  try {
    const qs = await F.getDocs(F.query(F.collection(db, 'equipes'), F.where('membros', 'array-contains', meuEmail()), F.limit(1)));
    if (!qs.empty) return { id: qs.docs[0].id, ...qs.docs[0].data() };
  } catch (e) { console.warn('Equipe não consultada:', e.message); }
  return null;
}

function assinar(novoRef) {
  const { F } = fb;
  unsub?.();
  ref = novoRef;
  unsub = F.onSnapshot(ref, snap => {
    if (snap.metadata.hasPendingWrites) return;
    cloud.dadosProntos = true;                         // já recebeu os dados da nuvem (libera o link de leitura)
    const d = snap.exists() ? dec(snap.data()) : null;
    // A cópia local só pode ser enviada para o mesmo documento de onde veio.
    const mesmaOrigem = localStorage.getItem(LS_ORIGEM) === ref.path;
    if (d && (!mesmaOrigem || (d.atualizado || 0) > (state.atualizado || 0))) {
      const impAtual = state.imp;                      // a cópia das impressoras mais nova vence
      const matAtual = state.material;                 // o Material vive em documentos próprios
      state = normalizar(d); state.material = matAtual;
      if ((impAtual.atualizado || 0) > (state.imp.atualizado || 0) && (mesmaOrigem || !temDadosImp(state.imp))) state.imp = impAtual;
      impJson = jsonImp(); persistLocal(); localStorage.setItem(LS_ORIGEM, ref.path); emit();
    } else if (d && (d.atualizado || 0) < (state.atualizado || 0)) {
      pushCloud();
    } else if (!d && ref.path.startsWith('users/')) {
      // primeiro acesso desta conta: começa do zero, a menos que a cópia local já seja dela
      if (!mesmaOrigem && localStorage.getItem(LS_ORIGEM)) state = seed();
      state.atualizado = Date.now(); persistLocal(); localStorage.setItem(LS_ORIGEM, ref.path); emit();
      pushCloud();
    }
  }, e => { cloud.erro = e.message; emit(); });
}

export async function initCloud() {
  if (!firebaseConfig) return;
  try {
    const [{ initializeApp }, A, F, S] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'),
      import(FB + 'firebase-firestore.js'), import(FB + 'firebase-storage.js'),
    ]);
    const app = initializeApp(firebaseConfig);
    fb = { app, A, F, S, auth: A.getAuth(app), db: F.getFirestore(app), st: S.getStorage(app) };
    fb.st.maxUploadRetryTime = 8000; fb.st.maxOperationRetryTime = 8000;
    A.onAuthStateChanged(fb.auth, async user => {
      cloud.user = user; cloud.pronto = true; cloud.equipe = null; cloud.carregando = !!user;
      cloud.papel = 'dono'; cloud.impDono = null; cloud.erroImp = null; cloud.dadosProntos = false;
      unsubMat?.(); unsubMat = null; matPronto = false; matDono = null; pararRastreio(); unsub?.(); unsub = null; ref = null; unsubImp?.(); unsubImp = null; impRef = null; impPronto = false;
      emit();
      if (!user) return;
      cloud.equipe = await acharEquipe();
      if (cloud.user !== user) return; // saiu ou trocou de conta enquanto consultava
      if (!cloud.equipe) {
        const f = await acharFuncionario();
        if (cloud.user !== user) return;
        if (f && f.id !== user.uid) { entrarComoFuncionario(f); cloud.carregando = false; emit(); return; }
      }
      cloud.impDono = cloud.equipe ? cloud.equipe.id : user.uid;
      assinar(cloud.equipe
        ? F.doc(fb.db, 'equipes', cloud.equipe.id, 'dados', 'principal')
        : F.doc(fb.db, 'users', user.uid, 'dados', 'principal'));
      assinarImp(cloud.impDono);
      assinarMat(cloud.impDono);
      assinarRastreio(cloud.impDono);
      cloud.carregando = false;
      emit();
    });
  } catch (e) {
    cloud.pronto = true; cloud.erro = e.message; emit();
  }
}

export const nuvem = () => fb;   // Firestore/Auth já iniciados (usado pelo Destaque do Mês)
export const login = () => fb.A.signInWithPopup(fb.auth, new fb.A.GoogleAuthProvider());
export const logout = () => {
  if (souFuncionario()) { // não deixa dados no navegador de quem saiu
    for (const k of [LS, LS_ORIGEM, 'gestao360:imp-dono']) try { localStorage.removeItem(k); } catch {}
    state = seed(); impJson = jsonImp();
  }
  return fb.A.signOut(fb.auth);
};

// Dono define quem enxerga e edita os dados. Na primeira vez, os dados atuais viram os da equipe.
export async function salvarEquipe(emails) {
  if (!fb || !cloud.user) throw new Error('Entre na sua conta primeiro.');
  const { F, db } = fb, eu = cloud.user;
  if (cloud.equipe && cloud.equipe.id !== eu.uid) throw new Error(`Só ${cloud.equipe.donoEmail} pode mudar quem participa.`);
  const membros = [...new Set([meuEmail(), ...emails.map(e => e.trim().toLowerCase()).filter(Boolean)])];
  const invalido = membros.find(e => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e));
  if (invalido) throw new Error(`E-mail inválido: ${invalido}`);
  const jaExistia = cloud.equipe?.id === eu.uid;
  const equipe = { dono: eu.uid, donoEmail: meuEmail(), membros };
  await F.setDoc(F.doc(db, 'equipes', eu.uid), equipe);
  const dados = F.doc(db, 'equipes', eu.uid, 'dados', 'principal');
  if (!jaExistia) {
    const atual = await F.getDoc(dados);
    if (!atual.exists()) {
      state.atualizado = Date.now(); persistLocal();
      await F.setDoc(dados, paraNuvem(state));
    }
    await F.setDoc(F.doc(db, 'users', eu.uid, 'dados', 'principal'), { movidoParaEquipe: eu.uid }, { merge: true });
    localStorage.setItem(LS_ORIGEM, atual.exists() ? '' : dados.path);
    assinar(dados);
  }
  cloud.equipe = { id: eu.uid, ...equipe };
  emit();
}

// ---------- Anexos ----------
function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('gestao360', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('anexos');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function idbOp(modo, fn) {
  const db = await idb();
  return new Promise((ok, no) => {
    const req = fn(db.transaction('anexos', modo).objectStore('anexos'));
    req.onsuccess = () => ok(req.result);
    req.onerror = () => no(req.error);
  });
}

export async function addAnexo(file) {
  const meta = { id: uid(), nome: file.name, tipo: file.type || '', tam: file.size };
  if (usarStorage && fb && cloud.user) {
    try {
      const r = fb.S.ref(fb.st, `users/${cloud.user.uid}/anexos/${meta.id}-${file.name}`);
      await fb.S.uploadBytes(r, file);
      meta.url = await fb.S.getDownloadURL(r);
      meta.path = r.fullPath;
      return meta;
    } catch (e) { console.warn('Storage indisponível, guardando anexo neste aparelho:', e.message); }
  }
  await idbOp('readwrite', s => s.put(file, meta.id));
  return meta;
}

export async function urlAnexo(meta) {
  if (meta.url) return meta.url;
  const blob = await idbOp('readonly', s => s.get(meta.id));
  return blob ? URL.createObjectURL(blob) : null;
}

export async function delAnexo(meta) {
  try {
    if (meta.path && fb) await fb.S.deleteObject(fb.S.ref(fb.st, meta.path));
    else await idbOp('readwrite', s => s.delete(meta.id));
  } catch (e) { console.warn(e); }
}

// Envio ao financeiro por link: guarda os dados e os arquivos (até ~650 KB no total) num documento que só abre
// quem tem o link (id aleatório de 32 caracteres) e que vence em 30 dias. Gratuito: usa só o Firestore.
const base64De = f => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(r.error); r.readAsDataURL(f); });
export async function criarEnvioPublico(dados, files) {
  if (!fb || !cloud.user) throw new Error('entre com a conta Google para gerar o link');
  const LIM = 600000, MAXF = 8000000, CH = 700000;   // caracteres em base64; CH é múltiplo de 4 (partes se juntam sem erro)
  let usado = 0;
  const a = [], fora = [], partes = [];
  for (const f of files) {
    const b = await base64De(f);
    if (b.length > MAXF) { fora.push(f.name); continue; }
    const m = { n: f.name, t: f.type || 'application/octet-stream' };
    if (usado + b.length <= LIM) { usado += b.length; m.b = b; }
    else { m.k = Math.ceil(b.length / CH); for (let i = 0; i < m.k; i++) partes.push([`${a.length}-${i}`, b.slice(i * CH, (i + 1) * CH)]); }
    a.push(m);
  }
  if (!a.length) throw new Error('os arquivos são grandes demais para o link');
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
  const { F } = fb;
  const ref = F.doc(fb.db, 'envios', id);
  await F.setDoc(ref, { ...dados, a, dono: cloud.user.uid, criado: F.Timestamp.now(), expira: F.Timestamp.fromMillis(Date.now() + 30 * 86400000) });
  try { for (const [pid, b] of partes) await F.setDoc(F.doc(fb.db, 'envios', id, 'p', pid), { b }); }
  catch (e) { try { await F.deleteDoc(ref); } catch {} throw e; }
  return { id, fora };
}

// Link de leitura (relatório da manhã): um resumo só de leitura em leituras/{id}, que abre só com o link
// (id aleatório de 32 caracteres, sem listagem). Não leva anexos, telefones nem observações. Gratuito: só Firestore.
export const novoIdLeitura = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
export async function salvarLeitura(id, json) {
  if (!fb || !cloud.user || !cloud.impDono) throw new Error('entre com a conta Google para atualizar o link de leitura');
  const { F } = fb;
  await F.setDoc(F.doc(fb.db, 'leituras', id), { dono: cloud.impDono, json, gerado: F.serverTimestamp(), v: 1 });
}
export async function apagarLeitura(id) {
  if (!fb || !cloud.user) throw new Error('entre com a conta Google primeiro');
  await fb.F.deleteDoc(fb.F.doc(fb.db, 'leituras', id));
}

// Devolve o anexo como File (para compartilhar pelo celular).
export async function arquivoAnexo(meta) {
  try {
    const blob = meta.url ? await (await fetch(meta.url)).blob() : await idbOp('readonly', s => s.get(meta.id));
    return blob ? new File([blob], meta.nome, { type: meta.tipo || blob.type }) : null;
  } catch { return null; }
}

// Pede ao servidor o envio imediato do resumo de alertas pelo WhatsApp (API oficial).
export async function avisoZapAgora() {
  if (!fb || !cloud.user) throw new Error('Disponível depois de conectar ao Firebase.');
  const Fn = await import(FB + 'firebase-functions.js');
  const chamar = Fn.httpsCallable(Fn.getFunctions(fb.app, 'southamerica-east1'), 'enviarAlertasAgora');
  return (await chamar()).data;
}

// Atas de reunião: a IA do Claude (no servidor) transforma as anotações em uma ata estruturada.
export async function gerarAtaIA(texto) {
  if (!fb || !cloud.user) throw new Error('Disponível depois de conectar ao Firebase.');
  const Fn = await import(FB + 'firebase-functions.js');
  const chamar = Fn.httpsCallable(Fn.getFunctions(fb.app, 'southamerica-east1'), 'gerarAta', { timeout: 90000 });
  return (await chamar({ texto })).data;
}

// Backup: troca todos os dados pelos de um arquivo exportado antes.
export function restaurar(dados) {
  if (!dados || !Array.isArray(dados.empresas)) throw new Error('Arquivo de backup inválido.');
  state = normalizar(dados);
  save();
}

// ---------- Rastreio de notebooks ----------
//   rastreio/{dono}                  -> { aps: { "a4-2b-b0-11-22-33": "Sala 204" }, escola: { lat, lng, raioM } }
//   rastreio/{dono}/seg/token        -> token dos agentes (só o dono lê)
//   rastreio/{dono}/aparelhos/{id}   -> posição enviada pelos agentes (Windows e Chromebook)
export const rastreio = { aparelhos: {}, cfg: null, erro: null };
let unsubRasA = null, unsubRasC = null, rasDono = null;
export const rastreioDono = () => rasDono;
export function pararRastreio() {
  unsubRasA?.(); unsubRasC?.(); unsubRasA = unsubRasC = null; rasDono = null;
  rastreio.aparelhos = {}; rastreio.cfg = null; rastreio.erro = null;
}
export function assinarRastreio(dono) {
  const { F, db } = fb;
  pararRastreio(); rasDono = dono;
  const falha = e => { rastreio.erro = e.message; console.warn('Rastreio:', e.message); emit(); };
  unsubRasC = F.onSnapshot(F.doc(db, 'rastreio', dono), snap => { rastreio.cfg = snap.exists() ? snap.data() : null; rastreio.erro = null; emit(); }, falha);
  unsubRasA = F.onSnapshot(F.collection(db, 'rastreio', dono, 'aparelhos'), snap => {
    const o = {}; snap.forEach(d => { const { token, ...v } = d.data(); o[d.id] = { ...v, id: d.id }; });
    rastreio.aparelhos = o; emit();
  }, falha);
}
export const campoApagar = () => fb.F.deleteField();
export const salvarRastreioCfg = parte => fb.F.setDoc(fb.F.doc(fb.db, 'rastreio', rasDono), { ...parte, dono: rasDono }, { merge: true });
export const apagarAparelho = id => fb.F.deleteDoc(fb.F.doc(fb.db, 'rastreio', rasDono, 'aparelhos', id));
export async function lerTokenRastreio() {
  const s = await fb.F.getDoc(fb.F.doc(fb.db, 'rastreio', rasDono, 'seg', 'token'));
  return s.exists() ? s.data().token : null;
}
export async function gerarTokenRastreio() {
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map(x => x.toString(16).padStart(2, '0')).join('');
  await fb.F.setDoc(fb.F.doc(fb.db, 'rastreio', rasDono, 'seg', 'token'), { token });
  return token;
}
