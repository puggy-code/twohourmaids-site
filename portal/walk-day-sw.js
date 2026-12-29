/* Walk Day offline copy. Owner: Jack (built by Claude 2026-12-22). Registered by walk-day.html with a scope that covers only addresses starting with
   "walk-day", so no other page is touched. Keeps the page, its scripts and its font on the phone; never stores Supabase answers. */
var CACHE = "walk-day-v6";
var FILES = ["walk-day.html", "walk-day-permits.js", "walk-day-data.js", "walk-day-places.js", "walk-day-core.js", "walk-day-store.js", "office-price.js", "walk-day-font.woff"];
var MAPS = ["territory-map-core.js", "territory-map-areas.js"];   // who has which office (Territory Map). Walk Day also works without them
var LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js";
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES).then(function () { return Promise.all(MAPS.concat(LIB).map(function (f) { return c.add(f).catch(function () {}); })); }); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf("walk-day-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url), mine = u.origin === location.origin && /\/(walk-day[^/]*|office-price\.js|territory-map-(core|areas)\.js)$/.test(u.pathname);
  if (e.request.method !== "GET" || !(mine || u.href === LIB)) return;
  // newest copy when there is signal, the saved one after 3 seconds or with none
  e.respondWith(caches.open(CACHE).then(function (c) {
    var key = mine ? u.origin + u.pathname : e.request, saved = function () { return c.match(key, { ignoreSearch: true }); };
    var net = fetch(e.request).then(function (r) { if (r.ok) c.put(key, r.clone()); return r; });
    var slow = new Promise(function (ok) { setTimeout(function () { saved().then(function (r) { if (r) ok(r); }); }, 3000); });
    return Promise.race([net, slow]).catch(function () { return saved().then(function (r) { return r || Response.error(); }); });
  }));
});
