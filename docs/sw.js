const V = 'compra-19';
const BASE = ['./', 'index.html', 'estilo.css', 'relieve.webp', 'letra/inter.woff2', 'letra/grotesk.woff2', 'app.js', 'arrastra.js', 'datos.js', 'texto.js', 'voz.js', 'tique.js', 'catala.js', 'leetique.js', 'sinc.js', 'config.js', 'manifest.webmanifest', 'naranja-180.png', 'naranja-192.png', 'naranja-512.png', 'naranja-recorte.png', 'lib/zxing.js', 'lib/zxing_reader.wasm'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('compra-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // Lo que pesa (leer PDF y fotos) se baja la primera vez que se usa y se queda guardado.
  const pesa = /\/lib\/(pdf|tess|spa)/.test(e.request.url);
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(f => { if (pesa && f.ok) { const c = f.clone(); e.waitUntil(caches.open('lector-1').then(k => k.put(e.request, c))); } return f; })));
});
