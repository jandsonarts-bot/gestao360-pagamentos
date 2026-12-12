// Reconhecimento facial do quiosque do Ponto virtual.
// Roda inteiro no aparelho do quiosque (biblioteca e modelos ficam em /face, sem custo e sem enviar imagem para fora).
// Usa as fotos que já estão cadastradas em Destaque do Mês → Pessoas; os "números do rosto" ficam só neste aparelho.
const DIST = 0.5, MARGEM = 0.06, SEGUIDAS = 3, MIN_LARG = 0.18, FOTO_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const carregaScript = src => new Promise((ok, erro) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => erro(new Error('biblioteca facial')); document.head.appendChild(s); });

export async function criaFacial(o) {
  if (!window.faceapi) await carregaScript('face/face-api.js');
  const fa = window.faceapi, det = new fa.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 }), tam = [224, 160, 320, 128];
  // O detector pequeno falha com rostos muito grandes na imagem (fotos de perfil bem recortadas): tenta vários tamanhos e, por último, a foto com margem.
  async function acha(img) {
    for (const t of tam) { const r = await fa.detectSingleFace(img, new fa.TinyFaceDetectorOptions({ inputSize: t, scoreThreshold: 0.4 })).withFaceLandmarks(true).withFaceDescriptor(); if (r) return r; }
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, w / 2, h / 2, w, h);
    return fa.detectSingleFace(c, new fa.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 })).withFaceLandmarks(true).withFaceDescriptor();
  }
  await Promise.all([fa.nets.tinyFaceDetector.loadFromUri('face/'), fa.nets.faceLandmark68TinyNet.loadFromUri('face/'), fa.nets.faceRecognitionNet.loadFromUri('face/')]);
  let ref = [], semRosto = [], ativo = false, timer = 0, ult = { id: null, n: 0 }; const frio = {};
  async function cadastra(pessoas) {
    ref = []; semRosto = [];
    for (const p of pessoas) {
      if (!p.foto || !FOTO_OK.test(p.foto)) { semRosto.push(p.nome); continue; }
      const chave = `facial:${p.id}:${await o.sha(p.foto)}`; let d = null;
      try { d = JSON.parse(localStorage.getItem(chave) || 'null'); } catch {}
      if (!Array.isArray(d) || d.length !== 128) {
        try {
          const img = new Image(); img.src = p.foto; await img.decode();
          const r = await acha(img);
          d = r ? Array.from(r.descriptor) : null;
          if (d) { try { Object.keys(localStorage).filter(k => k.startsWith(`facial:${p.id}:`)).forEach(k => localStorage.removeItem(k)); localStorage.setItem(chave, JSON.stringify(d)); } catch {} }
        } catch { d = null; }
      }
      if (d) ref.push({ id: p.id, d: Float32Array.from(d) }); else semRosto.push(p.nome);
    }
    return { total: ref.length, semRosto };
  }
  async function camera(video) {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = s; await video.play().catch(() => {}); return s;
  }
  const agenda = ms => { clearTimeout(timer); if (ativo) timer = setTimeout(passo, ms); };
  async function passo() {
    if (!ativo) return;
    const v = o.video;
    if (!o.livre() || document.hidden || v.readyState < 2 || !ref.length) { ult = { id: null, n: 0 }; return agenda(700); }
    let r = null;
    try {
      const todos = await fa.detectAllFaces(v, det).withFaceLandmarks(true).withFaceDescriptors();
      r = todos.sort((a, z) => z.detection.box.width - a.detection.box.width)[0] || null;
    } catch { return agenda(1000); }
    if (!r || r.detection.box.width / (v.videoWidth || 640) < MIN_LARG) { ult = { id: null, n: 0 }; o.estado('procura'); return agenda(350); }
    const ds = ref.map(x => ({ id: x.id, d: fa.euclideanDistance(x.d, r.descriptor) })).sort((a, z) => a.d - z.d);
    const b = ds[0], s = ds[1], ok = b && b.d < DIST && (!s || s.d - b.d > MARGEM) && !(frio[b.id] > Date.now());
    if (!ok) { ult = { id: null, n: 0 }; o.estado(b && b.d < DIST && frio[b.id] > Date.now() ? 'espera' : 'desconhecido'); return agenda(450); }
    ult = ult.id === b.id ? { id: b.id, n: ult.n + 1 } : { id: b.id, n: 1 };
    if (ult.n >= SEGUIDAS) { ult = { id: null, n: 0 }; o.estado('achou'); o.aoReconhecer(b.id); return agenda(1500); }
    agenda(250);
  }
  return {
    cadastra, camera,
    liga() { ativo = true; ult = { id: null, n: 0 }; agenda(300); },
    desliga() { ativo = false; clearTimeout(timer); },
    esfria(id, ms) { frio[id] = Date.now() + ms; },
    get semRosto() { return semRosto; }
  };
}
