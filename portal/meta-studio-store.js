/* Meta Ad Studio storage and rules (module meta-studio, 3895, 2026-12-14; owner: Claude for Jack).
   The page (web/meta-studio.html) keeps its saving in one store object with two calls, like the Postcard Studio store:
     load()               -> Promise of { <item id>: { v: 'yes' | 'no' | null, at } }   every saved verdict, cleared ones too
     set(id, v, meta)     -> Promise; v = 'yes', 'no' or null (not picked)
   supabaseStore(sb) talks to Franchise OS through the signed-in Supabase client (RPCs meta_studio_state / meta_studio_set, owner
   and managers only). localStore(storage) keeps the same thing on this phone or computer: every tap is written there FIRST, so a
   tap is never lost when the office copy cannot be reached, and pending taps are sent up the next time it can (syncUp).
   memoryStore() is the same interface with nothing kept (?demo=1). Nothing here deletes, sends, uploads to Meta or spends.
   Works in the browser (window.MetaStudioStore) and in jest. */
(function (root) {
  "use strict";

  var LOCAL_KEY = "fos-meta-studio-verdicts-v1";
  var FORMATS = ["1:1", "4:5", "9:16"];

  function norm(v) {
    v = v == null ? "" : String(v).trim().toLowerCase();
    if (v === "") return null;
    if (v !== "yes" && v !== "no") throw new Error("verdict must be yes, no or empty");
    return v;
  }

  // Tapping the button that is already on clears it (not picked); tapping the other one switches.
  function nextVerdict(current, tapped) { return current === tapped ? null : norm(tapped); }

  // What the page shows: a saved verdict (even a cleared one) wins over the verdict carried from the old pickers.
  function verdictOf(item, saved) {
    var s = saved && saved[item.id];
    if (s) return s.v || null;
    return item.seed ? item.seed.v : null;
  }

  // f: { set, kind, fmt, town, status, needsOk, launch, q }; '' or undefined means any.
  function matches(item, f, verdict) {
    f = f || {};
    if (f.set && item.set !== f.set) return false;
    if (f.kind && item.kind !== f.kind) return false;
    if (f.fmt && (f.fmt === "other" ? FORMATS.indexOf(item.fmt) >= 0 : item.fmt !== f.fmt)) return false;
    if (f.town && item.town !== f.town) return false;
    if (f.status === "yes" && verdict !== "yes") return false;
    if (f.status === "no" && verdict !== "no") return false;
    if (f.status === "unpicked" && verdict) return false;
    if (f.needsOk && !item.needs_ok) return false;
    if (f.launch && !(item.launch && item.launch.length)) return false;
    if (f.q) {
      var hay = [item.id, item.headline, item.town, item.series, item.photo, item.review, item.scenes, item.file].join(" ").toLowerCase();
      var words = String(f.q).toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (hay.indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function csvCell(s) {
    s = s == null ? "" : String(s);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  // The yes list, for the upload step later. Paths are the full Mac paths of the full-size files. Nothing is uploaded here.
  function yesCsv(items, saved, roots) {
    var head = ["id", "set", "kind", "format", "town", "series", "headline", "landing", "file"];
    var lines = [head.join(",")];
    items.forEach(function (it) {
      if (verdictOf(it, saved) !== "yes") return;
      var full = ((roots && roots[it.root]) || it.root) + "/" + it.file;
      lines.push([it.id, it.set, it.kind, it.fmt, it.town, it.series, it.headline, it.landing, full].map(csvCell).join(","));
    });
    return lines.join("\n") + "\n";
  }

  function tally(items, saved) {
    var t = { yes: 0, no: 0, unpicked: 0, all: items.length };
    items.forEach(function (it) { var v = verdictOf(it, saved); t[v || "unpicked"]++; });
    return t;
  }

  function supabaseStore(sb) {
    function call(fn, args) {
      return sb.rpc(fn, args).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; });
    }
    return {
      kind: "office",
      load: function () {
        return call("meta_studio_state", {}).then(function (st) {
          var out = {};
          ((st && st.verdicts) || []).forEach(function (r) { out[r.id] = { v: r.v || null, at: r.at }; });
          return out;
        });
      },
      set: function (id, v, meta) {
        var vv;
        try { vv = norm(v); } catch (e) { return Promise.reject(e); }
        return call("meta_studio_set", { p_item: String(id), p_verdict: vv, p_meta: meta || {} });
      },
    };
  }

  // storage: window.localStorage (or anything with getItem/setItem). Rows carry pending: true until the office has them.
  function localStore(storage) {
    function read() {
      try { return JSON.parse(storage.getItem(LOCAL_KEY) || "{}") || {}; } catch (e) { return {}; }
    }
    function write(all) { storage.setItem(LOCAL_KEY, JSON.stringify(all)); }
    return {
      kind: "local",
      load: function () { return Promise.resolve(read()); },
      set: function (id, v, meta) {
        var vv;
        try { vv = norm(v); } catch (e) { return Promise.reject(e); }
        var all = read();
        all[id] = { v: vv, at: new Date().toISOString(), pending: true, meta: meta || {} };
        write(all);
        return Promise.resolve(vv);
      },
      pending: function () {
        var all = read();
        return Object.keys(all).filter(function (k) { return all[k].pending; }).map(function (k) { return { id: k, v: all[k].v, meta: all[k].meta || {}, at: all[k].at }; });
      },
      markSent: function (id, at) {
        var all = read();
        if (all[id] && all[id].at === at) { all[id].pending = false; write(all); }
      },
    };
  }

  // Send this device's pending taps to the office, oldest first. A tap the office already has a newer verdict for is not sent.
  function syncUp(local, office, officeSaved) {
    var list = local.pending().sort(function (a, b) { return Date.parse(a.at) - Date.parse(b.at); });
    var sent = 0;
    return list.reduce(function (p, row) {
      return p.then(function () {
        var o = officeSaved && officeSaved[row.id];
        if (o && o.at && Date.parse(o.at) > Date.parse(row.at)) { local.markSent(row.id, row.at); return; }
        return office.set(row.id, row.v, row.meta).then(function () { local.markSent(row.id, row.at); sent++; });
      });
    }, Promise.resolve()).then(function () { return sent; });
  }

  function memoryStore() {
    var data = {};
    return {
      kind: "demo",
      load: function () { return Promise.resolve(JSON.parse(JSON.stringify(data))); },
      set: function (id, v) {
        var vv;
        try { vv = norm(v); } catch (e) { return Promise.reject(e); }
        data[id] = { v: vv, at: new Date().toISOString() };
        return Promise.resolve(vv);
      },
    };
  }

  var api = {
    supabaseStore: supabaseStore, localStore: localStore, memoryStore: memoryStore, syncUp: syncUp,
    nextVerdict: nextVerdict, verdictOf: verdictOf, matches: matches, yesCsv: yesCsv, tally: tally,
    LOCAL_KEY: LOCAL_KEY, FORMATS: FORMATS,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MetaStudioStore = api;
})(typeof self !== "undefined" ? self : this);
