// Documento offscreen: o service worker não acessa geolocalização nem bateria, este documento sim.
chrome.runtime.onMessage.addListener((msg, _sender, responder) => {
  if (msg !== 'coletar') return;
  const r = { lat: null, lng: null, bateria: null };
  const bat = navigator.getBattery ? navigator.getBattery().then(b => { r.bateria = Math.round(b.level * 100); }).catch(() => {}) : Promise.resolve();
  const geo = new Promise(res => {
    if (!navigator.geolocation) return res();
    navigator.geolocation.getCurrentPosition(
      p => { r.lat = p.coords.latitude; r.lng = p.coords.longitude; res(); },
      () => res(),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  });
  Promise.all([bat, geo]).then(() => responder(r));
  return true; // resposta assíncrona
});
