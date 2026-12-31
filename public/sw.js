// 한 번 연 화면을 이 기기에 저장해 두고, 통신이 끊기면 저장한 것을 보여준다. 이어져 있으면 언제나 새 것을 먼저 받는다.
// 자료와 기록(/api)은 저장하지 않는다. 브라우저 규칙 때문에 https 주소와 이 PC(localhost)에서만 작동한다.
const BOX = 'dam-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== BOX) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => { // 서비스 워커가 켜지기 전에 받은 파일도 저장한다
  if (Array.isArray(e.data)) e.waitUntil(caches.open(BOX).then(b => Promise.allSettled(e.data.map(u => b.add(u)))));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith((async () => {
    const box = await caches.open(BOX);
    try { const r = await fetch(e.request); if (r.ok && r.type === 'basic') box.put(e.request, r.clone()); return r; } catch (err) {
      const old = await box.match(e.request, { ignoreVary: true }) ?? (e.request.mode === 'navigate' ? await box.match('/', { ignoreVary: true }) : undefined);
      if (old) return old; throw err;
    }
  })());
});
