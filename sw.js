/* 인터넷이 끊겨도 앱이 열리게 함. 인터넷이 될 때는 항상 새 파일을 먼저 씁니다. 회원 사진은 여기에 저장하지 않습니다. */
const VERSION = 'coachk-send-v3';
const CORE = ['./', './index.html', './app.css', './app.js', './manifest.webmanifest', './icons/icon-192.png', './icons/apple-touch-icon.png', './icons/favicon-32.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('coachk-send-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION);
    const res = await fetch(e.request, { cache: 'no-cache' }).catch(() => null);
    if (res && res.ok) { if (res.status === 200 && !u.search) e.waitUntil(c.put(e.request, res.clone()).catch(() => {})); return res; }
    if (res && res.status < 500) return res;
    return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('./index.html')) || res || Response.error();
  })());
});
