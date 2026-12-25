/* Walk Day storage: works with no signal. Owner: Jack (built by Claude 2026-12-22). Tested in src/lib/__tests__/walkDay.test.ts.
   Every tap is written to the phone first (IndexedDB), then sent when there is signal. Each visit carries its own id made on the phone, and the
   server ignores an id it already has, so sending twice never counts twice. Nothing leaves the queue until the server names it back.
   Storage adapters: idb(name) in the browser, memory() for tests. Remote: {send(visits) -> Promise<[accepted ids]>}. */
(function (root) {
  "use strict";
  function memory() {
    var m = {};
    return { get: function (k) { return Promise.resolve(m[k] === undefined ? null : JSON.parse(JSON.stringify(m[k]))); }, set: function (k, v) { m[k] = JSON.parse(JSON.stringify(v)); return Promise.resolve(); } };
  }
  function idb(name) {
    if (typeof indexedDB === "undefined") return memory();
    var ready = new Promise(function (ok, no) {
      var r = indexedDB.open(name, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("kv"); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); };
    });
    function run(mode, fn) {
      return ready.then(function (db) { return new Promise(function (ok, no) { var t = db.transaction("kv", mode), q = fn(t.objectStore("kv")); t.oncomplete = function () { ok(q.result === undefined ? null : q.result); }; t.onerror = t.onabort = function () { no(t.error); }; }); });
    }
    return { get: function (k) { return run("readonly", function (s) { return s.get(k); }); }, set: function (k, v) { return run("readwrite", function (s) { return s.put(v, k); }); } };
  }
  function uuid() {
    var c = root.crypto || (typeof crypto !== "undefined" ? crypto : null);
    if (c && c.randomUUID) return c.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, function () { return Math.floor(Math.random() * 16).toString(16); });
  }
  // One writer at a time, so two quick taps never overwrite each other.
  function create(disk, remote) {
    var visits = [], queue = [], chain = Promise.resolve(), busy = null;
    function save() { chain = chain.then(function () { return disk.set("visits", visits); }).then(function () { return disk.set("queue", queue); }); return chain; }
    return {
      load: function () { return Promise.all([disk.get("visits"), disk.get("queue")]).then(function (r) { visits = r[0] || []; queue = r[1] || []; return visits; }); },
      all: function () { return visits; },
      waiting: function () { return queue.length; },
      add: function (v) { v.id = v.id || uuid(); visits.push(v); queue.push(v.id); return save().then(function () { return v; }); },
      // add details to a visit still on the phone: same row. Already sent: a new row that replaces it (history is never rewritten).
      amend: function (id, more) {
        var v = visits.filter(function (x) { return x.id === id; })[0]; if (!v) return Promise.resolve(null);
        if (queue.indexOf(id) >= 0 && !busy) { Object.assign(v, more); return save().then(function () { return v; }); }
        var n = Object.assign({}, v, more, { id: uuid(), replaces: id, at: more.at || new Date().toISOString() });
        return this.add(n);
      },
      merge: function (rows) { var have = {}; visits.forEach(function (v) { have[v.id] = 1; }); (rows || []).forEach(function (v) { if (!have[v.id]) visits.push(v); }); return save(); },
      sync: function () {
        if (busy) return busy;
        if (!queue.length) return Promise.resolve({ sent: 0, left: 0 });
        var ids = queue.slice(0, 25), batch = visits.filter(function (v) { return ids.indexOf(v.id) >= 0; }), self = this;
        busy = Promise.resolve().then(function () { return remote.send(batch); }).then(function (ok) {
          queue = queue.filter(function (id) { return ok.indexOf(id) < 0; }); busy = null;
          return save().then(function () {
            if (ok.length && queue.length) return self.sync().then(function (r) { return { sent: r.sent + ok.length, left: r.left }; });
            return { sent: ok.length, left: queue.length };
          });
        }, function (e) { busy = null; return { sent: 0, left: queue.length, error: String((e && e.message) || e) }; });
        return busy;
      }
    };
  }
  // Shrinks a photo so it is small enough to keep on the phone and send later: longest side 1280, JPEG. Drops the camera's location data too.
  function shrink(file) {
    return new Promise(function (ok, no) {
      var u = URL.createObjectURL(file), i = new Image();
      i.onload = function () { var k = Math.min(1, 1280 / Math.max(i.width, i.height)), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.72)); };
      i.onerror = no; i.src = u;
    });
  }
  var api = { memory: memory, idb: idb, create: create, uuid: uuid, shrink: shrink };
  root.WalkDayStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
