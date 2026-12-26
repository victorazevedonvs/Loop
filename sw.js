// Loop — service worker: guarda o app para abrir sem internet.
// Com internet, a página principal sempre vem nova do site (é assim que as atualizações chegam).
// Ao mudar algum arquivo além do index.html, troque o número da VERSAO.
const VERSAO = 'loop-30';
const ARQUIVOS = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png', './icons/favicon-48.png'];

self.addEventListener('install', ev => {
  ev.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', ev => {
  ev.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (new URL(req.url).pathname.includes('/conteudo/')) return; // catálogo e pacotes: sempre do site (o app guarda os pacotes por conta própria)
  const raiz = new URL('./', self.registration.scope).pathname, cam = new URL(req.url).pathname;
  if (req.mode === 'navigate' && cam !== raiz && cam !== raiz + 'index.html') return; // outra página (privacidade): não pode ocupar o lugar do app guardado
  if (req.mode === 'navigate') {
    // página: tenta a versão nova (até 4 s); sem internet, usa a guardada
    ev.respondWith((async () => {
      const cache = await caches.open(VERSAO);
      try {
        const resp = await Promise.race([fetch(req, { cache: 'no-cache' }),
          new Promise((_, nao) => setTimeout(() => nao(new Error('tempo')), 4000))]);
        if (resp.ok) cache.put('./index.html', resp.clone());
        return resp;
      } catch (e) {
        return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
      }
    })());
    return;
  }
  // ícones e manifesto: do cache, atualizando em segundo plano
  ev.respondWith(caches.open(VERSAO).then(async cache => {
    const guardado = await cache.match(req);
    const rede = fetch(req).then(r => { if (r.ok) cache.put(req, r.clone()); return r; }).catch(() => guardado);
    return guardado || rede;
  }));
});
