// Lets the same-day proposal page open with no signal. Scope is this page only. Its own files and the fonts: newest when online, the saved copy when not.
// It never touches Supabase calls or any other page.
const CACHE = 'same-day-proposal-v3';
const FILES = ['same-day-proposal.html', 'same-day-proposal.css', 'same-day-proposal-app.js', 'same-day-proposal-doc.js', 'same-day-proposal-picture.js', 'same-day-proposal-samples.js',
  'same-day-proposal-core/sameDayProposal.js', 'same-day-proposal-core/commercialRateCard.js', 'same-day-proposal-core/commercialBid.js',
  '/assets/fonts/league-spartan-700.woff', '/assets/fonts/inter-latin.woff2'];
const mine = new Set(FILES.map((f) => new URL(f, self.location).pathname));
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(FILES.map((f) => c.add(f)))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('same-day-proposal-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !mine.has(u.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await Promise.race([fetch(e.request), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 4000))]);
      if (r.ok) cache.put(u.pathname, r.clone());
      return r;
    } catch (err) {
      const hit = await cache.match(u.pathname);
      if (hit) return hit;
      throw err;
    }
  })());
});
