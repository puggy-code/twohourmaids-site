/* Postcard Studio storage (2770, 2026-12-01). The Studio editor (web/postcard-studio.html) keeps all its saving in one `store` object with
   two calls, exactly as in the bridge-os prototype:
     put(col, id, data)   save one document
     watch(col, fn)       call fn(docs) now and again whenever the collection may have changed
   In the artifact that object talked to the artifact database; here it talks to Franchise OS through the signed-in Supabase client, so
   RLS decides who may read and write (owner and managers of this franchise only). The editor's collections map to tables:
     studio_designs      -> postcard_designs              {name, front, back (JSON strings), at}
     variation_requests  -> postcard_variation_requests   {side, x, y, w, h (inches), note, status, design (JSON string), at}
   The editor's own ids ("d..." / "v...") are local; the database gives each row a uuid and watch() returns rows with those ids.
   memoryStore() is the same interface with nothing saved (?demo=1). Works in the browser (window.PostcardStudioStore) and in jest. */
(function (root) {
  "use strict";

  var TABLES = { studio_designs: "postcard_designs", variation_requests: "postcard_variation_requests" };
  var COLUMNS = {
    postcard_designs: "id, name, front_json, back_json, created_at",
    postcard_variation_requests: "id, side, x, y, w, h, note, status, design_json, created_at",
  };
  // How many rows a watch loads: the newest 50 designs (a design can carry uploaded photos, so they are big), 200 requests.
  var LIMITS = { postcard_designs: 50, postcard_variation_requests: 200 };
  var IN_W = 5.5, IN_H = 4.25;

  function parseObj(v, what) {
    var o = typeof v === "string" ? JSON.parse(v) : v;
    if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error(what + " must be a card layout object");
    return o;
  }
  function inches(v, what) {
    var n = Number(v);
    if (!isFinite(n)) throw new Error(what + " must be a number of inches");
    return Math.round(n * 1000) / 1000;
  }

  // Editor document -> table row. Throws on anything the table would refuse, so the editor can say "saved here only".
  function toRow(col, data) {
    data = data || {};
    if (col === "studio_designs") {
      var name = String(data.name || "").trim().slice(0, 200) || "Untitled design";
      return { name: name, front_json: parseObj(data.front, "front"), back_json: parseObj(data.back, "back") };
    }
    if (col === "variation_requests") {
      if (data.side !== "front" && data.side !== "back") throw new Error("side must be front or back");
      var row = {
        side: data.side,
        x: inches(data.x, "x"), y: inches(data.y, "y"), w: inches(data.w, "w"), h: inches(data.h, "h"),
        note: String(data.note || "").slice(0, 2000),
        design_json: parseObj(data.design, "design"),
      };
      if (row.w <= 0 || row.h <= 0) throw new Error("the circle needs a size");
      if (row.x < -1 || row.y < -1 || row.x > IN_W + 1 || row.y > IN_H + 1) throw new Error("the circle is off the card");
      return row; // status is always 'new' on insert (the table default; RLS refuses anything else)
    }
    throw new Error("unknown collection " + col);
  }

  // Table row -> editor document (the shape the prototype's watch() delivered).
  function fromRow(col, r) {
    if (col === "studio_designs") {
      return { id: r.id, name: r.name, front: JSON.stringify(r.front_json), back: JSON.stringify(r.back_json), at: r.created_at };
    }
    return {
      id: r.id, side: r.side, x: Number(r.x), y: Number(r.y), w: Number(r.w), h: Number(r.h), note: r.note || "", status: r.status,
      design: JSON.stringify(r.design_json), at: r.created_at,
    };
  }

  function table(col) { var t = TABLES[col]; if (!t) throw new Error("unknown collection " + col); return t; }

  // sb: a signed-in supabase-js client. opts.pollMs: how often watch() looks again (default 60 s; 0 = only after our own saves).
  function supabaseStore(sb, opts) {
    opts = opts || {};
    var pollMs = opts.pollMs == null ? 60000 : opts.pollMs;
    var watchers = {}; // col -> [fn]
    var timers = [];

    function load(col) {
      return sb.from(table(col)).select(COLUMNS[table(col)]).order("created_at", { ascending: false }).limit(LIMITS[table(col)])
        .then(function (r) { if (r.error) throw r.error; return (r.data || []).map(function (row) { return fromRow(col, row); }); });
    }
    function refresh(col) {
      var fns = watchers[col] || [];
      if (!fns.length) return Promise.resolve();
      return load(col).then(function (docs) { fns.forEach(function (fn) { fn(docs); }); }, function () { /* keep what is shown */ });
    }

    return {
      put: function (col, id, data) {
        var row;
        try { row = toRow(col, data); } catch (e) { return Promise.reject(e); }
        return sb.from(table(col)).insert(row).select("id").single().then(function (r) {
          if (r.error) throw r.error;
          refresh(col);
          return r.data;
        });
      },
      watch: function (col, fn) {
        table(col);
        (watchers[col] = watchers[col] || []).push(fn);
        refresh(col);
        if (pollMs > 0 && typeof setInterval === "function") {
          timers.push(setInterval(function () {
            if (typeof document === "undefined" || document.visibilityState !== "hidden") refresh(col);
          }, pollMs));
        }
      },
      // Mark a circled request done / open again (postcard_variation_set_status, 2770). Not used by the editor itself.
      setStatus: function (id, status) {
        return sb.rpc("postcard_variation_set_status", { p_id: id, p_status: status }).then(function (r) {
          if (r.error) throw r.error;
          refresh("variation_requests");
          return r.data;
        });
      },
      stop: function () { timers.forEach(clearInterval); timers = []; },
    };
  }

  // ?demo=1: same interface, kept in memory for this page only. Nothing leaves the browser.
  function memoryStore() {
    var data = { studio_designs: [], variation_requests: [] }, watchers = {}, n = 0;
    function emit(col) { (watchers[col] || []).forEach(function (fn) { fn(data[col].slice()); }); }
    return {
      put: function (col, id, doc) {
        var row;
        try { row = toRow(col, doc); } catch (e) { return Promise.reject(e); }
        var saved = fromRow(col, Object.assign({ id: "demo-" + (++n), status: "new", created_at: new Date().toISOString() }, row));
        data[col].unshift(saved);
        emit(col);
        return Promise.resolve({ id: saved.id });
      },
      watch: function (col, fn) { table(col); (watchers[col] = watchers[col] || []).push(fn); fn(data[col].slice()); },
      setStatus: function (id, status) {
        data.variation_requests.forEach(function (r) { if (r.id === id) r.status = status; });
        emit("variation_requests");
        return Promise.resolve(true);
      },
      stop: function () {},
    };
  }

  var api = { supabaseStore: supabaseStore, memoryStore: memoryStore, toRow: toRow, fromRow: fromRow, TABLES: TABLES, LIMITS: LIMITS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PostcardStudioStore = api;
})(typeof self !== "undefined" ? self : this);
