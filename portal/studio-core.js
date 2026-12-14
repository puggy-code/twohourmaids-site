/* Studio core (module studio; owner: Claude for Jack, 2026-12-13).
 * What every Studio page shares: signing in (same session as the manager page), the media Library (dated folders made on the Mac by
 * scripts/studio-media-library.py, stored in the private `studio` bucket), and saving designs (migration 3700 RPCs; this browser's
 * own storage until that migration is applied). Sends, posts, charges and mails nothing.
 *
 *   StudioCore.connect()            -> {mode: 'db'|'local'|'demo', sb, org, why}
 *   StudioCore.library()            -> {folders, items, byFolder, made} (Jack's folder names win over the Mac's labels)
 *   StudioCore.urls(items, size)    -> Promise<{id: url}>  size 't' (grid) or 'v' (view copy, 1600 px)
 *   StudioCore.labelFolder(id, label, cover)
 *   StudioCore.designs.list() / get(id) / save(rec) / archive(id)
 *   StudioCore.uploadLibrary(files, onProgress)   Add media: the folder the Mac script wrote (owner and managers)
 *   StudioCore.addMedia(files, onProgress)        Add photos or videos from any computer or phone (anyone on the team)
 *   StudioCore.signIn(phone, pin) / signOut()     the app phone + PIN, same accounts as the staff app and manager page
 * Who (Jack 2026-12-13): owner, managers and all active staff. Staff see and use the Library, add media, and see their own designs
 * plus ones a manager shares; only owner and managers rename folders, set covers, run the Mac upload and share designs.
 * Modes: ?local=<url of the studio-library folder> (straight from the Mac), ?demo=1, otherwise the signed-in team member.
 */
(function (root) {
  "use strict";
  var SUPABASE_URL = "https://isbhlmihbibdnajvicrj.supabase.co";
  var SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzYmhsbWloYmliZG5hanZpY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0MzU4NDMsImV4cCI6MjEwNTAxMTg0M30.VOKtXSF8z8A9_NiaI6zq1w_qXcrgHdW4DjiT-C4haK0";
  var Q = new URLSearchParams(location.search);
  var S = { mode: "demo", sb: null, org: null, why: "", local: (Q.get("local") || "").replace(/\/$/, ""), lib: null, signed: {}, hasDesignRpc: null };

  function connect() {
    if (S._conn) return S._conn;
    S._conn = (async function () {
      if (S.local) { S.mode = "local"; return S; }
      if (Q.get("demo") === "1" || !root.supabase) { S.mode = "demo"; S.why = Q.get("demo") === "1" ? "" : "Could not reach the sign-in service."; return S; }
      var key = root.STUDIO_ANON_KEY || SUPABASE_ANON_KEY;
      var sb = root.supabase.createClient(SUPABASE_URL, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "tdm-manager-portal" } });
      var s = await sb.auth.getSession();
      S.client = sb;
      if (!(s.data && s.data.session)) { S.mode = "demo"; S.needSignIn = true; S.why = "Sign in with your app phone and PIN to see the company Library and save designs. Showing the demo until then."; return S; }
      S.sb = sb; S.mode = "db";
      var r = await sb.rpc("studio_library_state");
      if (r.error) {
        if (/only/.test(r.error.message)) { S.mode = "demo"; S.why = "The Studio is for the owner, managers and active staff."; return S; }
        S.libState = null; S.needsMigration = true;       // 3700 not applied yet: designs save in this browser, Library needs it
        var v = await sb.rpc("studio_video_state");
        if (!v.error && v.data) { S.org = v.data.org; S.manager = true; }
      } else { S.libState = r.data; S.org = r.data.org; S.manager = !!r.data.manager; S.me = r.data.me; S.name = r.data.name; }
      return S;
    })();
    return S._conn;
  }

  // Sign in with the app phone + PIN (the same accounts as the staff app and the manager page; the person types their own PIN).
  var AUTH_EMAIL_DOMAIN = "staff.franchise-os.local"; // src/lib/auth.ts
  async function signIn(phone, pin) {
    await connect();
    if (!S.client) throw new Error("Could not reach the sign-in service.");
    var d = String(phone || "").replace(/\D/g, "");
    if (d.length === 10) d = "1" + d;
    if (d.length !== 11) throw new Error("Enter your 10-digit phone number.");
    if (!/^\d{4}$/.test(String(pin || ""))) throw new Error("PIN is 4 digits.");
    var r = await S.client.auth.signInWithPassword({ email: d + "@" + AUTH_EMAIL_DOMAIN, password: "pin-" + pin });
    if (r.error) throw new Error("Phone number or PIN is incorrect.");
    return true;
  }
  async function signOut() { await connect(); if (S.client) await S.client.auth.signOut(); }

  /* ------------------------------------------------------------------ Library */
  async function fetchManifest() {
    if (S.mode === "local") { var r = await fetch(S.local + "/manifest.json", { cache: "no-store" }); if (!r.ok) throw new Error("No manifest.json in " + S.local); return r.json(); }
    if (S.mode === "db" && S.org && !S.needsMigration) {
      var d = await S.sb.storage.from("studio").download(S.org + "/library/manifest.json");
      if (d.error) return null;
      return JSON.parse(await d.data.text());
    }
    return null;
  }
  // Demo: the Ad Factory's photo bench (already on the site) as one folder, so every page works before anything is uploaded.
  function demoManifest() {
    var items = [];
    for (var i = 1; i <= 59; i++) {
      var id = "p" + String(i).padStart(2, "0");
      items.push({ id: id, kind: "Photos", type: "photo", date: "2026-12-13", folder: "2026-12-13-photos", w: 1400, h: 933, view: true, liked: i <= 12, name: id + ".jpg", src: "web/ad-factory/p/" + id + ".jpg", demo: "ad-factory/p/" + id + ".jpg" });
    }
    return { made: "", items: items, folders: [{ id: "2026-12-13-photos", date: "2026-12-13", kind: "Photos", label: "Dec 13 2026: Ad Factory photo bench", cover: "p01", count: items.length }] };
  }
  async function library(force) {
    if (S.lib && !force) return S.lib;
    await connect();
    var m = null;
    try { m = await fetchManifest(); } catch (e) { S.libError = e.message; }
    S.libEmpty = !m;
    if (!m) m = demoManifest();
    var names = (S.libState && S.libState.folders) || {};
    var byFolder = {}, byId = {};
    m.items.forEach(function (x) { (byFolder[x.folder] = byFolder[x.folder] || []).push(x); byId[x.id] = x; });
    m.folders.forEach(function (f) {
      f.auto = f.label;
      var mine = names[f.id];
      if (mine && mine.label) f.label = mine.label;
      if (mine && mine.cover && byId[mine.cover]) f.cover = mine.cover;
    });
    // What the team added from the page (3700 studio_library_adds): one folder per day per person.
    var adds = (S.libState && S.libState.adds) || [];
    if (adds.length && S.libEmpty) { m = { made: "", items: [], folders: [] }; byFolder = {}; byId = {}; }
    adds.forEach(function (a) {
      if (byId[a.id]) return;
      var x = { id: a.id, kind: a.type === "video" ? "Videos" : "Photos", type: a.type, date: a.date, folder: a.folder, w: a.w, h: a.h, secs: a.secs,
                view: true, liked: false, name: a.name, src: "Added by " + (a.by || "the team"), added: true, video: a.video, mine: a.mine };
      m.items.push(x); byId[x.id] = x; (byFolder[x.folder] = byFolder[x.folder] || []).push(x);
      if (!m.folders.some(function (f) { return f.id === a.folder; })) {
        var dt = new Date(a.date + "T12:00:00");
        var lab = dt.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).replace(",", "") + ": Added by " + (a.by || "the team");
        var mine = names[a.folder];
        m.folders.push({ id: a.folder, date: a.date, kind: "Added", label: mine && mine.label ? mine.label : lab, auto: lab, cover: (mine && mine.cover) || a.id, count: 0 });
      }
    });
    m.folders.forEach(function (f) { if (f.kind === "Added") { f.count = (byFolder[f.id] || []).length; var c = byFolder[f.id] || []; if (!byId[f.cover]) f.cover = c.length ? c[0].id : f.cover; } });
    if (adds.length) { S.libEmpty = false; m.folders.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : (b.count || 0) - (a.count || 0); }); }
    S.lib = { made: m.made, folders: m.folders, items: m.items, byFolder: byFolder, byId: byId, empty: S.libEmpty };
    return S.lib;
  }
  async function urls(items, size) {
    size = size === "v" ? "v" : "t";
    var out = {}, want = [];
    items.forEach(function (x) {
      if (x.demo) out[x.id] = x.demo;
      else if (S.mode === "local") out[x.id] = S.local + "/" + size + "/" + x.id + ".webp";
      else if (S.signed[size + x.id]) out[x.id] = S.signed[size + x.id];
      else want.push(x.id);
    });
    if (want.length && S.mode === "db") {
      for (var i = 0; i < want.length; i += 200) {
        var paths = want.slice(i, i + 200).map(function (id) { var it = S.lib && S.lib.byId[id]; return S.org + "/library/" + (it && it.added ? "added/" : "") + size + "/" + id + ".webp"; });
        var r = await S.sb.storage.from("studio").createSignedUrls(paths, 36000);
        (r.data || []).forEach(function (row, k) { if (row.signedUrl) { var id = want[i + k]; S.signed[size + id] = row.signedUrl; out[id] = row.signedUrl; } });
      }
    }
    return out;
  }
  async function labelFolder(id, label, cover) {
    await connect();
    var f = S.lib && S.lib.folders.find(function (x) { return x.id === id; });
    if (f) { f.label = label || f.auto; if (cover) f.cover = cover; }
    if (S.mode !== "db" || S.needsMigration) {
      var all = JSON.parse(localStorage.getItem("studio-folder-names") || "{}"); all[id] = { label: label, cover: cover || null };
      localStorage.setItem("studio-folder-names", JSON.stringify(all)); return "browser";
    }
    var r = await S.sb.rpc("studio_library_label", { p_folder: id, p_label: label || "", p_cover: cover || null });
    if (r.error) throw r.error;
    return "saved";
  }
  // Add media: upload the folder the Mac script wrote (manifest.json, t/, v/, and m/ for videos) to <org>/library/. Skips files
  // already there. m/<id>.mp4 is the small playable copy of a video (studio-library-video-copies.py); originals stay on the Mac.
  async function uploadLibrary(files, onProgress) {
    await connect();
    if (S.mode !== "db") throw new Error("Sign in first (the manager page), then come back.");
    if (S.needsMigration) throw new Error("The Library needs migration 3700 applied first.");
    var have = {};
    for (var sub of ["t", "v", "m"]) {
      for (var off = 0; ; off += 1000) {
        var l = await S.sb.storage.from("studio").list(S.org + "/library/" + sub, { limit: 1000, offset: off });
        (l.data || []).forEach(function (o) { have[sub + "/" + o.name] = 1; });
        if (!l.data || l.data.length < 1000) break;
      }
    }
    var todo = [], manifest = null;
    files.forEach(function (f) {
      var rel = (f.webkitRelativePath || f.name).split("/").slice(1).join("/") || f.name;
      if (rel === "manifest.json") manifest = f;
      else if ((/^(t|v)\/[0-9a-f]{12}\.webp$/.test(rel) || /^m\/[0-9a-f]{12}\.mp4$/.test(rel)) && !have[rel]) todo.push([rel, f]);
    });
    if (!manifest) throw new Error("That folder has no manifest.json. Pick the studio-library folder the Mac script made.");
    // Send only the copies the manifest lists (older runs can leave unused copies in the folder).
    var want = {};
    (JSON.parse(await manifest.text()).items || []).forEach(function (it) { want["t/" + it.id + ".webp"] = 1; want["v/" + it.id + ".webp"] = 1; if (it.m) want["m/" + it.id + ".mp4"] = 1; });
    todo = todo.filter(function (j) { return want[j[0]]; });
    todo.sort(function (a, b) { return (a[0][0] === "m") - (b[0][0] === "m"); });   // every picture first, then the video copies
    var done = 0, failed = 0, i = 0;
    async function worker() {
      while (i < todo.length) {
        var job = todo[i++];
        var r = await S.sb.storage.from("studio").upload(S.org + "/library/" + job[0], job[1], { upsert: true, contentType: job[0][0] === "m" ? "video/mp4" : "image/webp" });
        if (r.error) failed++;
        done++; if (onProgress) onProgress(done, todo.length, failed);
      }
    }
    await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
    var mr = await S.sb.storage.from("studio").upload(S.org + "/library/manifest.json", manifest, { upsert: true, contentType: "application/json" });
    if (mr.error) throw mr.error;
    return { uploaded: done - failed, failed: failed, skipped: Object.keys(have).length };
  }

  // Add photos or videos from this computer or phone (anyone on the team). Makes the same two small copies the Mac script makes
  // (360px and 1600px webp) in the browser; a video also keeps its original file. Same file twice is skipped (id = its content).
  async function fileId(f) {
    var head = await f.slice(0, 262144).arrayBuffer();
    var size = new TextEncoder().encode(String(f.size) + ":");
    var buf = new Uint8Array(size.length + head.byteLength); buf.set(size, 0); buf.set(new Uint8Array(head), size.length);
    var h = await crypto.subtle.digest("SHA-1", buf);
    return Array.from(new Uint8Array(h)).map(function (b) { return b.toString(16).padStart(2, "0"); }).join("").slice(0, 12);
  }
  function webp(src, w0, h0, max) {
    var k = Math.min(1, max / Math.max(w0, h0)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
    return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/webp", 0.82); });
  }
  function videoFrame(f) {
    return new Promise(function (ok, bad) {
      var v = document.createElement("video"), url = URL.createObjectURL(f);
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
      v.onloadedmetadata = function () { v.currentTime = Math.min(1, (v.duration || 2) / 2); };
      v.onseeked = function () { ok({ el: v, w: v.videoWidth, h: v.videoHeight, secs: Math.round(v.duration || 0), done: function () { URL.revokeObjectURL(url); } }); };
      v.onerror = function () { URL.revokeObjectURL(url); bad(new Error("This browser can't read " + f.name + ".")); };
    });
  }
  async function addMedia(files, onProgress) {
    await connect();
    if (S.mode !== "db") throw new Error("Sign in first.");
    if (S.needsMigration) throw new Error("Adding to the Library needs migration 3700 applied first.");
    var done = 0, failed = [], added = 0;
    for (var f of files) {
      try {
        var isVideo = /^video\//.test(f.type) || /\.(mov|mp4|m4v)$/i.test(f.name);
        var isPhoto = /^image\/(jpeg|png|webp|heic|heif)$/.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name);
        if (!isVideo && !isPhoto) throw new Error(f.name + ": photos and videos only.");
        if (f.size > 500 * 1024 * 1024) throw new Error(f.name + " is over 500 MB.");
        var id = await fileId(f), base = S.org + "/library/added/", w, h, secs = null, src, cleanup = function () {};
        if (isVideo) { var fr = await videoFrame(f); src = fr.el; w = fr.w; h = fr.h; secs = fr.secs; cleanup = fr.done; }
        else { src = await createImageBitmap(f); w = src.width; h = src.height; cleanup = function () { src.close && src.close(); }; }
        var t = await webp(src, w, h, 360), v = await webp(src, w, h, 1600); cleanup();
        var st = S.sb.storage.from("studio"), r;
        r = await st.upload(base + "t/" + id + ".webp", t, { upsert: true, contentType: "image/webp" }); if (r.error) throw r.error;
        r = await st.upload(base + "v/" + id + ".webp", v, { upsert: true, contentType: "image/webp" }); if (r.error) throw r.error;
        var vpath = null;
        if (isVideo) {
          var ext = /\.mov$/i.test(f.name) || f.type === "video/quicktime" ? "mov" : "mp4";
          vpath = base + "m/" + id + "." + ext;
          r = await st.upload(vpath, f, { upsert: true, contentType: ext === "mov" ? "video/quicktime" : "video/mp4" }); if (r.error) throw r.error;
        }
        var day = new Date(f.lastModified || Date.now()); day = day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0");
        r = await S.sb.rpc("studio_library_add", { p_id: id, p_type: isVideo ? "video" : "photo", p_name: f.name, p_day: day, p_w: w, p_h: h, p_secs: secs, p_video_path: vpath });
        if (r.error) throw r.error;
        added++;
      } catch (e) { failed.push((e && e.message) || String(e)); }
      done++; if (onProgress) onProgress(done, files.length, failed.length);
    }
    var st2 = await S.sb.rpc("studio_library_state"); if (!st2.error) S.libState = st2.data;
    S.lib = null;
    return { added: added, failed: failed };
  }
  async function hideAdded(id, hidden) {
    await connect();
    var r = await S.sb.rpc("studio_library_hide", { p_id: id, p_hidden: hidden !== false }); if (r.error) throw r.error;
    var st = await S.sb.rpc("studio_library_state"); if (!st.error) S.libState = st.data;
    S.lib = null;
  }
  // A video's playable copy: what the team added (item.video), or a Mac library video's small copy (item.m: <org>/library/m/<id>.mp4).
  async function videoUrl(item) {
    if (!item) return null;
    if (item.m && !item.added && S.mode === "local") return S.local + "/m/" + item.id + ".mp4";
    var p = item.added ? item.video : item.m ? S.org + "/library/m/" + item.id + ".mp4" : null;
    if (!p || S.mode !== "db") return null;
    var r = await S.sb.storage.from("studio").createSignedUrl(p, 3600);
    return r.data ? r.data.signedUrl : null;
  }

  /* ------------------------------------------------------------------ Designs */
  var IDB = null;
  function idb() {
    if (IDB) return IDB;
    IDB = new Promise(function (ok, bad) {
      var r = indexedDB.open("studio-designs", 1);
      r.onupgradeneeded = function () { r.result.createObjectStore("designs", { keyPath: "id" }); r.result.createObjectStore("versions", { autoIncrement: true }); };
      r.onsuccess = function () { ok(r.result); }; r.onerror = function () { bad(r.error); };
    });
    return IDB;
  }
  function tx(store, mode, fn) {
    return idb().then(function (db) { return new Promise(function (ok, bad) { var t = db.transaction(store, mode); var res = fn(t.objectStore(store)); t.oncomplete = function () { ok(res && res.result !== undefined ? res.result : res); }; t.onerror = function () { bad(t.error); }; }); });
  }
  function useDb() { return S.mode === "db" && !S.needsMigration; }
  var designs = {
    where: function () { return useDb() ? "the Studio (saved for the office)" : "this browser"; },
    list: async function (archived) {
      await connect();
      if (useDb()) { var r = await S.sb.rpc("studio_design_list", { p_archived: !!archived }); if (r.error) throw r.error; return r.data || []; }
      var all = await tx("designs", "readonly", function (s) { return s.getAll(); });
      return (all || []).filter(function (d) { return !!d.archived === !!archived; }).sort(function (a, b) { return b.at < a.at ? -1 : 1; })
        .map(function (d) { return { id: d.id, name: d.name, format: d.format, thumb: d.thumb, at: d.at, archived: d.archived }; });
    },
    get: async function (id, version) {
      await connect();
      if (useDb()) { var r = await S.sb.rpc("studio_design_get", { p_id: id, p_version: version || null }); if (r.error) throw r.error; return r.data; }
      return tx("designs", "readonly", function (s) { return s.get(id); });
    },
    save: async function (rec) {
      await connect();
      if (useDb()) {
        var r = await S.sb.rpc("studio_design_save", { p_id: rec.id && !/^local-/.test(rec.id) ? rec.id : null, p_name: rec.name, p_format: rec.format, p_doc: rec.doc, p_thumb: rec.thumb || null });
        if (r.error) throw r.error; return r.data;
      }
      var id = rec.id || "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      var at = new Date().toISOString();
      var row = { id: id, name: rec.name, format: rec.format, doc: rec.doc, thumb: rec.thumb, at: at, archived: false };
      await tx("designs", "readwrite", function (s) { return s.put(row); });
      await tx("versions", "readwrite", function (s) { return s.add({ id: id, at: at, doc: rec.doc, name: rec.name, format: rec.format }); });
      return { id: id, at: at };
    },
    share: async function (id, shared) {
      await connect();
      if (!useDb()) throw new Error("Sharing needs the Studio saved for the office (migration 3700).");
      var r = await S.sb.rpc("studio_design_share", { p_id: id, p_shared: shared !== false }); if (r.error) throw r.error;
    },
    archive: async function (id, archived) {
      await connect();
      if (useDb()) { var r = await S.sb.rpc("studio_design_archive", { p_id: id, p_archived: archived !== false }); if (r.error) throw r.error; return; }
      var d = await tx("designs", "readonly", function (s) { return s.get(id); });
      if (d) { d.archived = archived !== false; await tx("designs", "readwrite", function (s) { return s.put(d); }); }
    },
  };

  root.StudioCore = { connect: connect, state: S, signIn: signIn, signOut: signOut, library: library, urls: urls, labelFolder: labelFolder,
    uploadLibrary: uploadLibrary, addMedia: addMedia, hideAdded: hideAdded, videoUrl: videoUrl, designs: designs,
    esc: function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); } };
})(window);
