/* VA Desk page (module va-desk, 2026-12-22, owner Jack). Draws the day and saves each tap as one more line in the log.
   Modes: sample (default, nothing kept) | browser (rows the other tools saved here; taps kept in "va-desk.v1") | live (4232 applied, switch on, signed in).
   In live mode a tap is also passed to Walk Day and Radar through walk_day_va_mark() and radar_log_add(), so their lists agree.
   There is no dial, send or post anywhere in this file. */
(function () {
  "use strict";
  const V = window.VaDesk, Q = window.VaDeskSources, q = new URLSearchParams(location.search), $ = id => document.getElementById(id), KEY = "va-desk.v1", OUTBOX = "va-desk.outbox.v1", TELL = "va-desk.tell.v1", APP = "https://app.twohourmaids.com/va";
  // Tools the task names but whose page is not on the site yet: no button, so nobody lands on a page that is not found. Take one out when its page goes on the site list.
  const NOT_ON_SITE = ["listing-sync.html", "media-desk.html", "partner-pages.html", "block-builder.html", "radar.html", "same-day-proposal.html"];
  const URL_ = "https://isbhlmihbibdnajvicrj.supabase.co", ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzYmhsbWloYmliZG5hanZpY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0MzU4NDMsImV4cCI6MjEwNTAxMTg0M30.VOKtXSF8z8A9_NiaI6zq1w_qXcrgHdW4DjiT-C4haK0";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), pl = (n, a, b) => `${n.toLocaleString("en-US")} ${n === 1 ? a : b || a + "s"}`, uid = () => window.crypto && crypto.randomUUID ? crypto.randomUUID() : "x" + Date.now() + Math.random().toString(36).slice(2, 10);
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } };
  const now = new Date(), LOCAL = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const TABS = [["today", "Today"], ["calls", "Call list"], ["callers", "Callers needed"], ["done", "Done today"], ["permits", "City permits"], ["words", "Words"], ["sources", "Sources"]];
  const S = { mode: "sample", today: LOCAL, log: [], set: V.settings({}), ok: {}, src: {}, status: [], raw: {}, caller: "", tab: TABS.some(t => t[0] === q.get("tab")) ? q.get("tab") : "today", sec: q.get("sec") || "", at: {}, pick: null, end: false, more: {}, find: "", owner: true, manager: true, sb: null, on: {}, cities: {}, city: "", seat: true, since: "" };
  let D = null;
  const TICK = '<svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-label="Done"><path d="M4 10.5l4 4 8-9"/></svg>';

  // ------------------------------------------------------------------ where the rows come from
  const script = f => new Promise(ok => { const s = document.createElement("script"); s.src = f; s.onload = () => ok(true); s.onerror = () => { s.remove(); ok(false); }; document.head.append(s); });
  // Reads Walk Day's store on this device. If Walk Day was never opened here, the open is called off so no empty store is left behind.
  const walkStore = () => new Promise(ok => { if (!window.indexedDB) return ok(null); const r = indexedDB.open("walk-day"); r.onupgradeneeded = () => r.transaction.abort(); r.onerror = e => { e.preventDefault(); ok(null); }; r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains("kv")) { db.close(); return ok(null); } const g = k => new Promise(y => { const x = db.transaction("kv").objectStore("kv").get(k); x.onsuccess = () => y(x.result || null); x.onerror = () => y(null); }); Promise.all([g("visits"), g("state")]).then(a => { db.close(); ok({ visits: a[0] || (a[1] && a[1].visits) || [], va: (a[1] && a[1].va) || [], cities: (a[1] && a[1].cities) || {}, walkers: (a[1] && a[1].walkers) || [] }); }); }; });
  async function gather() {   // browser and live share this; live asks the server first, and a tool that is not there yet is simply reported as such
    const live = S.mode === "live", ask = async (fn, args) => { if (!live) return null; const r = await S.sb.rpc(fn, args || {}); return r.error ? null : r.data; }, st = [], add = (name, feeds, state, n) => st.push({ name, feeds, state, n });
    const [ls, md, pp, pool] = await Promise.all([script("listing-sync-core.js").then(a => a && script("listing-sync-data.js")), script("media-desk-core.js").then(a => a && script("media-desk-data.js")), script("partner-pages-core.js"), script("radar-pool.js")]);
    const from = V.add(S.today, -120), [r1, w1, l1, m1, p1, work, convs, homeList] = await Promise.all([ask("radar_state"), ask("walk_day_state", { p_from: from, p_to: S.today }), ask("listing_sync_state"), ask("media_desk_events"), ask("partner_pages_list"), ask("va_work"), ask("va_conversations", { p_limit: 60 }), ask("va_call_list", { p_refresh: false })]);
    S.on = { radar: !!(r1 && r1.enabled), walk: !!(w1 && w1.enabled) };
    const rlog = S.on.radar ? r1.log : read("radar.log.v1", []), w = S.on.walk ? w1 : (await walkStore()) || {}, P = pool ? window.RADAR_POOL : null, safe = (f, d) => { try { return f(); } catch (e) { console.warn("VA Desk: a source was skipped", e); return d; } };
    const ro = Q.radar(rlog, P), wo = Q.walk(w), offices = Q.addPhones(V.mergeOffices(wo.concat(ro)), P); S.cities = w.cities || {}; S.raw = { walk: wo.length, radar: ro.filter(o => o.visited).length };
    add("Walk Day", "Offices, notes, saved city answers", S.on.walk ? "Live" : wo.length ? "This browser" : "No visits yet", wo.length); add("Radar", "Offices, interest, main lines, mail batches", S.on.radar ? "Live" : ro.length ? "This browser" : pool ? "Phone list only" : "Not on the site yet", ro.length);
    const db = read("listing-sync-v1", null); if (l1 && l1.on) { const x = { items: {} }; l1.records.forEach(r => { if (r.kind === "item") x.items[r.key] = r.data; if (r.kind === "profile") x.profile = r.data; }); Object.assign(db || {}, x); S.lsdb = x; } else S.lsdb = db;
    const listings = ls ? safe(() => Q.listings(window.ListingSync, window.ListingSyncData, S.lsdb, S.today), []) : []; add("Listing Sync", "Listings to fix", ls ? (l1 && l1.on ? "Live" : "This browser") : "Not on the site yet", listings.length);
    const ads = md ? safe(() => Q.ads(window.MediaDeskCore, window.MediaDeskData, m1 && m1.on ? m1.events : read("media-desk-practice-v1", []), S.today), []) : []; add("Media Desk", "Ad deadlines", md ? (m1 && m1.on ? "Live" : "This browser") : "Not on the site yet", ads.length);
    const partners = pp && window.PartnerCore ? safe(() => Q.partners(window.PartnerCore, p1 ? p1.partners : read("partner-pages-demo-v1", []), p1 && p1.offers, Date.parse(S.today + "T18:00:00Z")), []) : []; add("Partner Pages", "Partner check-ins", pp ? (p1 ? "Live" : "This browser") : "Not on the site yet", partners.length);
    const mail = Q.mail((read("block-builder-v1", {}).blocks || []).filter(b => !live || b.live), rlog, work, S.today); add("Block Builder", "Mail batches", "This browser", mail.length);
    add("Assistant desk", "Texts, business replies, home lead calls", work ? "Live" : "Opens there", (work || []).length); const homeN = (homeList || []).filter(x => !x.outcome).length;
    S.status = st; S.src = { offices, home: homeN ? { n: homeN } : null, replies: Q.replies(work, convs), mail, listings, ads, partners };
  }
  async function start() {
    const want = q.get("mode");
    if (want !== "sample" && window.supabase) try {
      let data; S.why = "signin";
      for (const storageKey of ["tdm-channel-control", "tdm-manager-portal"]) {   // the sign-ins Walk Day and the manager pages keep; ours goes with Walk Day's
        const sb = window.supabase.createClient(URL_, ANON, { auth: { persistSession: true, autoRefreshToken: true, storageKey } }), r = await sb.auth.getSession(); S.sb = S.sb || sb;
        if (r.data.session) { S.sb = sb; data = r.data; break; }
      }
      if (data && await pull()) { S.mode = "live"; await gather(); flush(); }
    } catch (_) { /* the sample keeps working */ }
    if (S.mode !== "live" && want === "browser") { S.mode = "browser"; const x = read(KEY, {}); S.log = x.log || []; S.set = V.settings(x.settings); S.ok = {}; await gather(); }
    if (S.mode === "sample") {
      const x = window.VaDeskSample.make(); S.today = x.today; S.log = x.log; S.set = V.settings(x.settings); S.src = x.src; S.raw = x.src.raw;
      S.status = [["Walk Day", "Offices, notes, saved city answers", x.src.raw.walk], ["Radar", "Offices, interest, main lines, mail batches", x.src.raw.radar], ["Listing Sync", "Listings to fix", 3], ["Media Desk", "Ad deadlines", 2], ["Partner Pages", "Partner check-ins", 3], ["Block Builder", "Mail batches", 1], ["Assistant desk", "Texts, business replies, home lead calls", 9]].map(a => ({ name: a[0], feeds: a[1], state: "Sample", n: a[2] }));
    } else if (V.isDay(q.get("day"))) S.today = q.get("day");
    S.caller = q.get("caller") || (S.mode === "sample" ? "" : read("va-desk.me", "")); S.seat = S.mode !== "live" || S.manager; if (S.mode === "live" && !S.manager && S.caller) await sit(S.caller); await split(); draw();
  }
  // One list, one person. A caller claims a list for the day; the server says no if another sign-in has it. Managers may look at any list.
  async function sit(id) { const { data, error } = await S.sb.rpc("va_desk_add", { p_row: { id: uid(), at: new Date().toISOString(), day: S.today, kind: "seat", caller: id, title: "List claimed" } }); S.seat = !error && !(data && data.taken); if (S.seat) { S.caller = id; keep("va-desk.me", id); } else toast(error ? "No connection. Try again in a minute." : "Somebody else has that list today. Pick another one."); }
  // Fixes today's split once. If another screen saved it first, that one is used.
  async function split() {
    if (S.mode === "sample") return; const d = V.newDeal(offices(), S.log, S.today, S.set, S.src.home ? S.src.home.n : 0); if (!d) return; const e = Object.assign({ id: uid(), at: new Date().toISOString(), title: "Calls split", caller: S.caller || S.set.callers[0].id }, d);
    if (S.mode === "browser") return save(e); const { data, error } = await S.sb.rpc("va_desk_add", { p_row: e }); if (!error && data && !data.taken) S.log.push(e); else if (!error) await pull();
  }
  async function pull() { const { data, error } = await S.sb.rpc("va_desk_state", { p_since: S.since || null }); if (error || !data || !data.on) { S.why = !error ? "off" : /office staff/.test(error.message) ? "role" : /find the function|PGRST202/.test(error.message + error.code) ? "off" : "net"; return false; } const by = {}; (S.since ? S.log : []).concat(data.log, read(OUTBOX, [])).forEach(e => { by[e.id] = e; }); S.log = Object.values(by); S.since = data.now; S.set = V.settings(data.settings); S.ok = data.words || {}; S.owner = !!data.is_owner; S.manager = !!data.is_manager; return true; }

  // ------------------------------------------------------------------ saving. Live taps wait in an outbox until the server has them
  function save(e) {
    S.log.push(e);
    if (S.mode === "browser") { if (!keep(KEY, { log: S.log, settings: S.set })) toast("This browser is not keeping changes. Leave the page open."); }
    if (S.mode === "live") { keep(OUTBOX, read(OUTBOX, []).concat(e)); flush(); }
  }
  let busy = false;
  async function flush() {
    if (busy || S.mode !== "live") return; busy = true; let cut = false;
    try { for (let e; (e = read(OUTBOX, [])[0]);) {
      const { data, error } = await S.sb.rpc("va_desk_add", { p_row: e }); if (error) { cut = true; break; }       // offline: try again later
      keep(OUTBOX, read(OUTBOX, []).filter(x => x.id !== e.id));
      if (data && data.taken) { S.log = S.log.filter(x => x.id !== e.id); toast(`${e.title} was already called today by ${data.by || "somebody else"}. Yours was not counted.`); await pull(); draw(); continue; }
      const base = e.kind === "undo" ? S.log.find(x => x.id === e.undoes) : e, o = base && S.src.offices.find(x => x.keys.includes(base.office));
      if (base) keep(TELL, read(TELL, []).concat((base.kind === "city" ? V.mirrorCity(base, S.cities, e.kind === "undo") : V.mirror(base, o, e.kind === "undo")).filter(m => S.on[m.app])));
    } await tell(); } finally { busy = false; }
    if (!cut && read(OUTBOX, []).length) flush();   // a tap made while the last one was on its way
  }
  // What Walk Day and Radar still have to hear. A row leaves only when they took it, and an office's rows always go in order.
  async function tell() {
    const held = {}, of = m => m.app + (m.args.p_key || m.args.p_city || (m.args.p_rows && m.args.p_rows[0].ids[0]) || "");
    for (const m of read(TELL, [])) {
      if (!S.on[m.app] || held[of(m)]) { held[of(m)] = 1; continue; }
      const { error } = await S.sb.rpc(m.fn, m.args); if (error) { held[of(m)] = 1; continue; }
      const left = read(TELL, []), i = left.findIndex(x => JSON.stringify(x) === JSON.stringify(m)); left.splice(i, i < 0 ? 0 : 1); keep(TELL, left);
    }
  }
  function saveSettings(s) {
    S.set = V.settings(s); if (S.mode === "browser") keep(KEY, { log: S.log, settings: S.set });
    if (S.mode === "live") S.sb.rpc("va_desk_set", { p_settings: S.set }).then(r => { if (r.error) toast("That did not save. Try again in a minute."); });
    split().then(draw); draw();
  }
  function tap(t, r, until) {
    const f = $("note"), note = f ? f.value.trim() : "", e = { id: uid(), at: new Date().toISOString(), day: S.today, sec: t.sec, task: t.id, office: t.office || "", step: t.step || "", result: r, title: t.sec === "ads" ? `${t.title}: ${t.sub}` : t.title, note, until: until || V.comesBack(t.sec, r, S.today), caller: D.caller.id }; if (t.o) e.keys = t.o.keys;
    S.pick = null; save(e); draw(); toast(`${t.title}: ${V.outcomeLabel(t.sec, r).toLowerCase()}${e.until ? ", back " + V.short(e.until) : ""}`, e.id); const v = document.querySelector(".card h2, .end h2"); if (v) { v.tabIndex = -1; v.focus({ preventScroll: true }); }
    if (innerWidth < 760) scrollTo({ top: 0 });
  }
  function undo(id) { const e = S.log.find(x => x.id === id); if (!e) return; save({ id: uid(), at: new Date().toISOString(), day: S.today, kind: "undo", undoes: id, title: e.title, caller: D.caller.id }); S.end = false; if (e.sec) { S.sec = e.sec; S.want = e.task; } draw(); toast(e.kind === "city" ? `Undone. ${e.title} is as it was.` : "Undone. " + e.title + " is back."); }
  let tt; function toast(m, id) { document.querySelectorAll(".toast").forEach(n => n.remove()); const d = document.createElement("div"); d.className = "toast"; d.setAttribute("role", "status"); d.innerHTML = `<span>${esc(m)}</span>${id ? `<button data-undo="${esc(id)}">Undo</button>` : ""}`; document.body.append(d); clearTimeout(tt); tt = setTimeout(() => d.remove(), id ? 9000 : 4000); }

  // ------------------------------------------------------------------ drawing
  function offices() { const p = {}; V.live(S.log).forEach(e => { if (e.kind === "phone") p[e.office] = e.note; }); return (S.src.offices || []).map(o => p[o.key] ? Object.assign({}, o, { phone: p[o.key] }) : o); }
  const WHY = { signin: "", off: " <b>You are signed in, but VA Desk is not turned on yet.</b>", role: " <b>That sign-in is not on the office team, so it can't open the real day.</b>", net: " <b>No connection, so your real day did not load. Try again in a minute.</b>" };
  const signin = () => `<form id="signin" class="panel empty" style="max-width:430px"><h2>Sign in</h2><p class="lead">With your work phone and PIN.</p><label>Phone<input type="tel" id="sphone" autocomplete="username" required style="display:block;width:100%;margin:3px 0 12px"></label><label>PIN<input type="password" id="spin" inputmode="numeric" autocomplete="current-password" required style="display:block;width:100%;margin:3px 0 12px"></label><p role="alert" id="serr"></p><button class="btn main">Sign in</button></form>`;
  async function signIn() {
    let n = $("sphone").value.replace(/\D/g, ""); if (n.length === 10) n = "1" + n; const { error } = await S.sb.auth.signInWithPassword({ email: n + "@staff.franchise-os.local", password: "pin-" + $("spin").value });
    if (error) { $("serr").textContent = navigator.onLine === false || /fetch|network/i.test(error.message) ? "No connection. Try again in a minute." : "That phone and PIN did not match. Try once more."; return; }
    q.delete("mode"); location.search = q;
  }
  function draw() {
    if (!S.set.callers.some(c => c.id === S.caller)) S.caller = S.set.callers[0].id;
    D = V.buildDay(Object.assign({}, S.src, { offices: offices() }), S.log, S.today, S.set, S.ok, S.caller);
    const strip = { sample: `Sample day. Every business, name and number is made up, and nothing is kept.${WHY[S.why] || ""} ${S.sb && S.why !== "off" ? `<button data-signin>Sign in for your real day</button> ` : ""}<button data-mode="browser">Use what is saved in this browser</button>`, browser: 'Saved in this browser only. The other callers cannot see it yet. <button data-mode="sample">See the sample day</button>', live: "" }[S.mode];
    $("strip").hidden = !strip; $("strip").innerHTML = strip;
    $("tabs").innerHTML = TABS.map(t => `<button role="tab" aria-selected="${S.tab === t[0]}" data-tab="${t[0]}">${t[1]}</button>`).join("");
    const bar = $("tabs"), sel = bar.querySelector("[aria-selected=true]"); if (sel && bar.scrollWidth > bar.clientWidth) bar.scrollLeft = sel.offsetLeft - bar.offsetLeft - 60;
    $("who").innerHTML = `<label for="me"><span>Whose day </span><select id="me" aria-label="Whose day">${S.set.callers.map((c, i) => `<option value="${esc(c.id)}"${c.id === S.caller ? " selected" : ""}>${esc(V.callerName(c, i))}</option>`).join("")}</select></label><a href="${APP}" target="_blank" rel="noopener">Assistant desk</a>`;
    $("view").innerHTML = S.form ? signin() : S.seat || S.tab !== "today" ? VIEW[S.tab]() : `<div class="panel empty"><h2>Whose list are you working today?</h2><p class="lead">Each list has one person, so no office gets two calls.</p><div style="display:flex;gap:10px;flex-wrap:wrap">${S.set.callers.map((c, i) => `<button class="btn main" data-sit="${esc(c.id)}">${esc(V.callerName(c, i))}</button>`).join("")}</div></div>`;
  }
  const VIEW = {};
  const count = s => s.tasks.length ? `${pl(s.tasks.length, s.one, s.many)}, ${V.clock(s.left)}` : s.done ? `${s.done} done` : "Nothing today";
  VIEW.today = function () {
    let i = D.sections.findIndex(s => s.key === S.sec); if (i < 0 || (!D.sections[i].tasks.length && !S.stay)) { const n = D.sections.findIndex(s => s.tasks.length); i = n < 0 ? 0 : n; } S.stay = false;
    const sec = D.sections[i], h = `<div class="dhead"><h2>${esc(V.long(S.today))}</h2><p>${D.left ? `${pl(D.left, "thing")} to do, about ${V.clock(D.minutes)}. ${D.done ? D.done + " done." : ""}` : `${D.done} done.`}</p></div>`;
    const rail = `<div><ol class="route">${D.sections.map((s, n) => `<li><button data-sec="${s.key}" aria-current="${!S.end && !D.finished && n === i}" class="${s.tasks.length ? "" : s.done ? "fin" : "none"}"><i>${s.tasks.length || !s.done ? n + 1 : TICK}</i><span><b>${s.name}</b><small>${count(s)}</small>${s.tasks.some(t => t.now) ? `<small class="clock">One by ${time(s.tasks.find(t => t.now).clock)}</small>` : ""}</span></button></li>`).join("")}</ol>${D.finished || S.end ? "" : '<p class="fin-l"><button class="link" data-end>Finish the day</button></p>'}</div>`;
    if (S.end || D.finished) return h + `<div class="day">${rail}<div class="endc">${endView()}</div></div>`;
    let k = sec.tasks.findIndex(t => t.id === (S.want || S.at[sec.key])); if (k < 0) k = 0; S.want = ""; const t = sec.tasks[k]; if (t) S.at[sec.key] = t.id; S.cur = t;
    return h + `<div class="day">${rail}<section class="panel">${t ? card(t, sec, k) : blank(sec)}</section>${side(sec, k)}</div>`;
  };
  const time = c => { const m = /^(\d+):(\d+)/.exec(c); return m ? `${(+m[1] + 11) % 12 + 1}${m[2] === "00" ? "" : ":" + m[2]} ${+m[1] < 12 ? "AM" : +m[1] === 12 && m[2] === "00" ? "noon" : "PM"}`.replace("12 noon", "noon") : c; };
  function side(sec, k) {
    const from = Math.max(0, Math.min(k, sec.tasks.length - 9)), rows = sec.tasks.slice(from, from + 9);
    return `<aside class="next"><h3>${sec.name}</h3>${rows.length ? `<ol>${rows.map((t, n) => `<li aria-current="${from + n === k}"><button data-task="${esc(t.id)}"><b>${esc(t.title)}</b><small>${esc(t.o && t.why ? `${t.nth}. ${t.why[0] && t.why[0].n > 8 ? t.why[0].t : "Packet at the desk"}` : t.clock ? "By " + time(t.clock) + ". " + t.sub : t.sub)}</small></button></li>`).join("")}</ol>` : ""}
      <p class="wait">${[sec.tasks.length > from + 9 ? `${sec.tasks.length - from - 9} more today.` : "", sec.waiting ? sec.key === "calls" ? `${pl(sec.waiting, "more call")} due than the callers here today can make. <button class="link" data-tab="callers">See callers needed</button>` : `${sec.waiting} more wait for another day, so today stays doable.` : "", sec.key === "listings" && S.src.listings.held ? `${S.src.listings.held} more need Jack's own sign-in.` : "", sec.key === "ads" && S.src.ads.jack ? `${S.src.ads.jack} are waiting on Jack.` : ""].filter(Boolean).join(" ") || esc(sec.why)}</p></aside>`;
  }
  const blank = sec => `<div class="empty"><h2>${sec.done ? "All done here" : "Nothing here today"}</h2><p class="muted">${{ calls: "Calls come due 17, 19 and 22 days after an office is visited.", listings: "Every fact we can see matches." }[sec.key] || esc(sec.why)}</p></div>`;
  const draft = w => w.approved ? '<span class="tag good">Approved</span>' : '<span class="tag draft">Draft, waiting on Jack</span>';
  const locked = t => S.mode === "live" && (t.words || []).some(w => !w.approved);
  function words(w, long) { return `<div class="say${long ? " long" : ""}"><div class="hd"><h3>${long ? w.label : "Say"}</h3>${draft(w)}</div><blockquote>${esc(w.text)}</blockquote></div>`; }
  function tried(st) { const l = []; if (st.kind === "callback") l.push(`Promised a call back${st.promise ? ": " + st.promise : "."}`); else if (st.tries) l.push(`Tried ${st.tries === 1 ? "once" : st.tries === 2 ? "twice" : st.tries + " times"}${st.lastDay ? ", last " + V.short(st.lastDay) : ""}.`); if (st.vm) l.push("A voicemail is already there, so hang up if nobody answers."); return l.join(" "); }
  function card(t, sec) {
    const o = t.o, call = sec.key === "calls", lock = locked(t), w = t.words || [], phone = call ? o.phone : t.phone;
    let h = `<div class="card"><div class="topline">${call ? `<span class="tag yel">${t.nth}</span>` : t.clock && t.now ? `<span class="tag yel">Today by ${time(t.clock)}</span>` : t.late ? `<span class="tag yel">From ${V.short(t.due)}</span>` : t.due && t.due > S.today ? `<span class="tag">By ${V.short(t.due)}</span>` : ""}${o && o.merged ? '<span class="tag">Radar and Walk Day, one office</span>' : ""}${t.sample ? '<span class="tag">Sample</span>' : ""}</div>`;
    h += `<div class="duo"><div><h2>${esc(t.title)}</h2><p class="place">${esc(t.sub)}</p>${o && o.also && o.also.length ? `<p class="small muted">Same phone line: ${esc(o.also.slice(0, 4).join(", "))}</p>` : ""}${call && tried(t.st) ? `<p style="margin-top:9px">${esc(tried(t.st))}</p>` : ""}</div>${phone ? (lock ? `<div class="tel" style="color:var(--muted)">${esc(phone)}<small>Opens when Jack approves the words</small></div>` : `<a class="tel" href="tel:+1${V.digits(phone)}">${esc(phone)}<small>Tap to call from the business line</small></a>`) : ""}</div>`;
    if (call && !phone) h += `<form class="pickday" id="phoneform"><b>No phone number yet.</b> Find the main line on their own website, then save it here.<div class="row" style="display:flex;gap:8px"><input id="ph" type="tel" aria-label="Main line" placeholder="763 555 0100"><button class="btn">Save number</button></div></form>`;
    if (o) h += o.notes.length ? o.notes.map(n => `<div class="slip"><small>${esc(n.by || "Radar")}${n.on ? ", " + V.short(n.on) : ""}${o.contact && n === o.notes[0] ? ". Met " + esc(o.contact) : ""}</small>${esc(n.text)}</div>`).join("") : `<div class="slip bare"><small>${esc(o.by || "Visited")}${o.visited ? ", " + V.short(o.visited) : ""}</small>${o.contact ? `Met ${esc(o.contact)}. No other note.` : "No note. The packet is at the front desk."}</div>`;
    if (t.quote) h += `<div class="slip"><small>They wrote</small>${esc(t.quote)}</div>`;
    if (t.contact && !o) h += `<p style="margin-top:14px">Ask for <b>${esc(t.contact)}</b>.</p>`;
    if (t.know) h += `<div class="slip bare"><small>What the city page says</small>${esc(t.know)} <a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Read it</a></div>`;
    if (call) h += words(w[0]) + (w[1] ? `<details><summary>If it goes to voicemail</summary><blockquote>${esc(w[1].text)}</blockquote></details>` : "") + `<details><summary>If they say...</summary><dl>${V.IF_THEY_SAY.map(x => `<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join("")}</dl></details>`;
    if (t.facts && t.facts.length) h += `<table class="facts"><thead><tr><th>Fact</th><th>Shows now</th><th>Should say</th></tr></thead><tbody>${t.facts.map(f => `<tr><td><b>${esc(f[0])}</b></td><td>${esc(f[1])}</td><td>${esc(f[2])}</td></tr>`).join("")}</tbody></table>`;
    if (t.steps) h += `<ol class="steps">${t.steps.map(s => `<li><span>${esc(s)}</span></li>`).join("")}</ol>`;
    if (!call && w[0]) h += words(w[0], true) + `<p style="margin-top:12px;display:flex;gap:9px;flex-wrap:wrap"><button class="btn sm" data-copy="${esc(w[0].text)}"${lock ? " disabled" : ""}>Copy the words</button>${t.url && !t.know ? `<a class="btn sm" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">Search on LinkedIn</a>` : ""}</p>`;
    if (t.open && !(t.open.page && NOT_ON_SITE.includes(t.open.page))) h += `<p style="margin-top:14px"><a class="btn sm" target="_blank" rel="noopener" href="${t.open.page ? esc(t.open.page) : `${APP}?tab=${t.open.tab}`}">${esc(t.open.label)}</a></p>`;
    h += `<div class="tap"><label>Note, if there is something to remember<input id="note" autocomplete="off" maxlength="300" placeholder="${call ? "Agreement ends in April" : ""}"></label><div class="row">${V.outcomes(sec.key).map((x, n) => `<button class="btn ${x.main ? "main" : x.quiet ? "quiet" : ""}" data-r="${x.r}">${/^home:/.test(t.id) && x.r === "answered" ? "Done" : x.label} <kbd>${n + 1}</kbd></button>`).join("")}</div>`;
    if (S.pick === t.id) { const a = [["Tomorrow", V.workAfter(S.today, 1)], ["In two days", V.workAfter(S.today, 2)], ["Next week", V.workOn(V.add(S.today, 7))]]; h += `<div class="pickday" role="group" aria-label="Call back day"><b>Which day did they say?</b><div class="row">${a.map(x => `<button class="btn sm" data-back="${x[1]}">${x[0]}, ${V.short(x[1])}</button>`).join("")}<input type="date" id="backday" min="${V.add(S.today, 1)}" aria-label="Another day"></div></div>`; }
    return h + "</div></div>";
  }
  function endView() {
    const s = V.summary(D, S.log, S.today), w = D.left, closed = V.live(S.log).some(e => e.kind === "close" && e.day === S.today && e.caller === D.caller.id);
    return `<div class="end"><h2>${w ? "Stopping here" : s.total ? "That is the day" : "Nothing planned today"}</h2><p style="margin-top:8px;font-size:18px">${w ? `${pl(w, "thing")} carry over by themselves. The warmest offices come up first tomorrow.` : s.total ? "Everything planned for today is done." : "Follow-up calls start about two weeks after Emily (sales)'s first visits."}</p><div class="nums"><div><b>${s.total}</b>things done</div><div><b>${s.calls}</b>calls made</div><div><b>${s.reached}</b>people reached</div><div><b>${s.booked}</b>${s.booked === 1 ? "walkthrough" : "walkthroughs"}</div></div><pre id="rep">${esc(V.report(s, S.today, D.caller.name))}</pre><div class="row">${closed ? '<span style="align-self:center;font-weight:650">Saved. See you next time.</span>' : '<button class="btn main" data-close>Save and close the day</button>'}<button class="btn" data-copyrep>Copy the summary for Jack</button>${w ? '<button class="btn" data-reopen>Keep going</button>' : ""}</div></div>`;
  }

  VIEW.calls = function () {
    const C = D.calls, f = S.find.trim().toLowerCase(), all = {}; C.all.forEach(x => { all[x.o.key] = x; });
    const made = V.live(S.log).filter(e => e.sec === "calls" && e.day === S.today), name = {}; C.lists.forEach(l => { name[l.id] = l.name; });
    let h = `<h2>One list, no office twice</h2><p class="lead">Walk Day has ${S.raw.walk || 0} visited offices and Radar has ${S.raw.radar || 0}. Matched by door and phone, that is ${pl((S.src.offices || []).filter(o => o.visited).length, "office")}. Calls are dealt each morning, warmest first, and an office stays with the caller who knows it.</p><div class="tools"><label>Find an office, a person or a number<input id="find" type="search" value="${esc(S.find)}" placeholder="Someone is calling back"></label><p class="muted" style="padding-bottom:9px">${pl(C.all.length, "call")} due now, ${C.made} made today${C.waiting.length ? `, ${C.waiting.length} waiting` : ""}</p></div>`;
    if (f) {
      const hit = offices().filter(o => [o.name, o.contact, o.street, o.city, V.digits(o.phone)].join(" ").toLowerCase().includes(/^[\d\s().-]{4,}$/.test(f) ? f.replace(/\D/g, "") : f)).slice(0, 25);
      return h + `<ul class="lines panel">${hit.map(o => { const st = V.callState(o, V.live(S.log).filter(e => e.sec === "calls" && o.keys.includes(e.office)), S.today, S.set), ow = C.owner[o.key] || st.caller; return `<li><div><b>${esc(o.name)}</b><small>${esc([o.street, o.city, o.phone].filter(Boolean).join(", "))}</small>${o.note ? `<blockquote>${esc(o.by)}: ${esc(o.note)}</blockquote>` : ""}</div><div style="text-align:right">${st.end ? `<b>${{ booked: "Walkthrough booked", said_no: "Said no", do_not_contact: "Do not call", replied: "Replied" }[st.end]}</b>` : st.step ? `<b>${st.due > S.today ? "Next call " + V.short(st.due) : "Due now"}</b>` : "<b>Calls finished</b>"}<small>${ow ? esc(name[ow] || "") : "Not dealt yet"}</small></div></li>`; }).join("") || "<li>Nobody by that name yet.</li>"}</ul>`;
    }
    const row = (x, n) => `<li><span>${n}</span><div><b>${esc(x.o.name)}</b><small>${esc(x.st.kind === "walkthrough" ? "Set the walkthrough" : x.st.kind === "callback" ? "Call back" : x.st.of > 1 ? `Call ${x.st.n} of ${x.st.of}` : "One call")}. ${esc(x.why[0] && x.why[0].n > 8 ? x.why.filter(y => y.n > 8).slice(0, 2).map(y => y.t).join(". ") : "Packet at the desk")}${x.o.phone ? "" : ". Needs a number"}</small></div></li>`;
    h += `<div class="cols">${C.lists.map(l => { const n = S.more[l.id] ? l.today.length : 7; return `<section class="panel col"><div class="ch"><h3><span>${esc(l.name)}</span><span>${l.made} of ${l.made + l.today.length}</span></h3><div class="meter"><i style="width:${l.dealt ? Math.min(100, l.made / Math.max(1, l.made + l.today.length) * 100) : 0}%"></i></div><p class="small muted" style="margin-top:7px">${l.away ? "Away today. The others have the list." : `Limit ${l.cap} a day${l.desk && l.room < l.cap ? `, ${l.cap - l.room} go to home leads` : ""}`}</p></div><ol>${l.today.slice(0, n).map((x, i) => row(x, l.made + i + 1)).join("")}</ol>${l.today.length > 7 ? `<button class="more" data-more="${esc(l.id)}">${S.more[l.id] ? "Show fewer" : `Show all ${l.today.length}`}</button>` : ""}</section>`; }).join("")}</div>`;
    if (C.waiting.length) h += `<div class="sech"><h3>Waiting for a caller: ${C.waiting.length}</h3><p class="lead" style="margin-bottom:0">Every office still gets its calls. These move up tomorrow, or today if another caller joins.</p></div><div class="panel col"><ol>${C.waiting.slice(0, S.more.wait ? 400 : 4).map((x, i) => row(x, i + 1)).join("")}</ol>${C.waiting.length > 4 ? `<button class="more" data-more="wait">${S.more.wait ? "Show fewer" : `Show all ${C.waiting.length}`}</button>` : ""}</div>`;
    if (C.letGo.length) h += `<div class="sech"><h3>Off the call list: ${C.letGo.length}</h3><p class="lead">One-call offices that waited more than ${S.set.letGo} days. Mail is not changed. Switch to three calls and they come back.</p></div>`;
    return h;
  };

  VIEW.callers = function () {
    const w = V.workload(S.set, S.today, 10), max = Math.max(w.team, w.full, ...w.rows.map(r => r.due)) * 1.14, pc = n => (n / max * 100).toFixed(2), last = w.hires[w.hires.length - 1], dis = S.mode === "live" && !S.manager ? " disabled" : "", lines = []; for (let n = 1; n * w.cap <= max; n++) lines.push(n);
    const list = w.hires.map(x => `caller ${x.n} by ${V.short(x.by)}`), txt = w.hires.length ? `Add ${list.length > 1 ? list.slice(0, -1).join(", ") + " and " + list[list.length - 1] : list[0]}. Allow time to train them first.` : "The callers you have cover every week shown.";
    let h = `<div class="headline"><div class="sp">${w.need}</div><div><h2>${w.need === 1 ? "caller covers" : "callers cover"} ${w.top} visits a day</h2><p>${S.set.rule === "three" ? `Three calls to every office is up to ${w.full} calls a day.` : `The lighter rule is about ${w.full} calls a day.`} One caller makes ${w.cap}, about ${w.hours} hours on the phone. ${txt}</p></div></div>`;
    h += `<div class="need"><div class="stack"><section class="panel box"><h3>Calls due each day, by week</h3><p class="muted">Emily (sales) visits first; the calls follow 17, 19 and 22 days later.</p><div class="wk axis" style="margin-top:14px"><span></span><div class="bar">${lines.map(n => `<span style="left:${pc(n * w.cap)}%">${n * w.cap}</span>`).join("")}</div><span></span></div>${w.rows.map(r => { const a = Math.min(r.due, w.team); return `<div class="wk"><span>${V.short(r.from).slice(4)}</span><div class="bar">${lines.map(n => `<u style="left:${pc(n * w.cap)}%"></u>`).join("")}<i class="a" style="width:${pc(a)}%"></i>${r.due > a ? `<i class="o" style="left:${pc(a)}%;width:${pc(r.due - a)}%"></i>` : ""}<em style="left:${pc(r.due)}%">${r.due}</em></div><b>${pl(r.need, "caller")}</b></div>`; }).join("")}<div class="key"><span><i></i>${w.have === 1 ? "The caller you have" : `The ${w.have} callers you have`}</span><span><i class="o"></i>Needs another caller</span><span>Dashed lines: one more caller each</span></div><p class="small muted" style="margin-top:12px">The most it can be: it counts every visited office, and some will say no or book early.</p></section>
      <section class="panel box"><h3>Visits a day</h3><p class="muted">A starting guess for how Emily (sales) builds up. Field marketers in February and March go here too.</p><form id="ramp" style="margin-top:8px">${S.set.ramp.map((x, i) => `<div class="rm"><label>From<input type="date" data-ramp="${i}" data-k="from" value="${x.from}"${dis}></label><label>Visits a day<input type="number" min="0" max="200" data-ramp="${i}" data-k="visits" value="${x.visits}"${dis}></label>${S.set.ramp.length > 1 ? `<button type="button" class="x" data-rampx="${i}" aria-label="Remove this step"${dis}>&times;</button>` : ""}</div>`).join("")}<button type="button" class="link" data-rampadd${dis}>Add a step</button></form></section></div>
      <div class="stack"><section class="panel box"><h3>Callers</h3><p class="muted">No office is ever on two lists.</p>${S.set.callers.map((c, i) => `<div class="cr"><label>Name<input type="text" maxlength="40" data-c="${i}" data-k="name" value="${esc(c.name)}" placeholder="${esc(V.callerName(c, i))}"${dis}></label><label>A day<input type="number" min="5" max="200" data-c="${i}" data-k="cap" value="${c.cap}"${dis}></label>${S.set.callers.length > 1 ? `<button class="x" data-cx="${i}" aria-label="Remove ${esc(V.callerName(c, i))}"${dis}>&times;</button>` : "<span></span>"}<div class="chk"><label><input type="checkbox" data-c="${i}" data-k="desk"${c.desk ? " checked" : ""}${dis}>Also does mail and the lists</label><label><input type="checkbox" data-c="${i}" data-k="away"${c.away === S.today ? " checked" : ""}${dis}>Away today</label></div></div>`).join("")}<button class="btn" data-cadd style="margin-top:8px"${dis}>Add a caller</button></section>
      <section class="panel box"><fieldset class="rule"><legend class="sp" style="font-size:21px;color:var(--blue);padding:0 0 8px">Calls after each visit</legend><label><input type="radio" name="rule" value="three"${S.set.rule === "three" ? " checked" : ""}${dis}><span><b>Three calls to every office</b><br>Up to ${w.heavy} calls a day at ${w.top} visits. Jack chose this on Dec 22.</span></label><label><input type="radio" name="rule" value="smart"${S.set.rule === "smart" ? " checked" : ""}${dis}><span><b>Three where Emily (sales) met someone or left a note, one for the rest</b><br>About ${w.light} calls a day, if that is <input type="number" id="met" min="0" max="100" value="${S.set.met}" aria-label="Percent met or with a note" style="width:74px;height:34px;min-height:34px;padding:3px 8px"${dis}> percent of visits${seenShare()}.</span></label></fieldset></section></div></div>`;
    return h;
  };
  function seenShare() { const v = (S.src.offices || []).filter(o => o.visited), n = v.filter(o => o.met || o.note).length; return v.length >= 50 ? ` (${Math.round(n / v.length * 100)} percent so far${S.mode === "sample" ? ", sample" : ""})` : " (a guess until 50 visits are in)"; }

  VIEW.done = function () {
    const L = V.live(S.log).filter(e => e.day === S.today && e.sec).reverse(), nm = {}; S.set.callers.forEach((c, i) => { nm[c.id] = V.callerName(c, i); });
    return `<h2>Done today</h2><p class="lead">${L.length ? "Everybody's taps, newest first. Undo puts the office or task back where it was." : "Each tap shows here, and each one can be undone."}</p>${L.length ? `<ul class="lines panel">${L.map(e => `<li><div><b>${esc(e.title)}</b><small>${esc(V.outcomeLabel(e.sec, e.result))}${e.until ? ", back " + V.short(e.until) : ""}. ${esc(nm[e.caller] || "")}, ${new Date(e.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</small>${e.note ? `<blockquote>${esc(e.note)}</blockquote>` : ""}</div><button class="btn sm" data-undo="${esc(e.id)}">Undo</button></li>`).join("")}</ul>` : ""}`;
  };
  const blanks = t => t.replace(/\{(\w+)\}/g, (m, k) => ({ first: "[first name]", me: "[your name]", by: "[who visited]", day: "[visit day]" })[k] || m);
  VIEW.words = function () {
    const okd = Object.keys(V.WORDS).filter(k => S.ok[k] === V.digest(V.WORDS[k].text)).length;
    return `<h2>The words we use</h2><p class="lead">${okd ? `${okd} of ${Object.keys(V.WORDS).length} approved.` : "Nothing here is approved yet."} ${S.mode === "live" ? "Until Jack approves a line, its phone link and copy button stay closed. Changing a line sends it back to draft." : "On the live desk, a call opens only after Jack approves its words."}</p><ul class="lines panel">${Object.keys(V.WORDS).map(k => { const w = V.WORDS[k], ok = S.ok[k] === V.digest(w.text); return `<li><div><b>${w.label}</b> ${draft({ approved: ok })}<blockquote>${esc(blanks(w.text))}</blockquote><small style="margin-top:6px">From: ${esc(w.src)}</small></div>${S.mode === "live" && S.owner ? `<button class="btn sm${ok ? "" : " main"}" data-ok="${k}">${ok ? "Take back" : "Approve"}</button>` : "<span></span>"}</li>`; }).join("")}</ul>`;
  };
  VIEW.permits = function () {
    const rows = V.cityAnswers(Q.CITIES, S.log, S.cities), n = rows.filter(c => c.answer).length;
    return `<h2>City permits</h2><p class="lead">For reference. There is nothing to call or send here. Each line is what we found on ${V.long(Q.CITIES_CHECKED)}, with its source. ${n ? `${pl(n, "city has", "cities have")} written to us.` : "No city has written to us yet."}</p><ul class="lines panel cities">${rows.map(c => {
      const a = c.answer, open = S.city === c.city;
      return `<li><div><b>${esc(c.city)}</b> <span class="tag">${esc(Q.CITY_STATUS[c.status])}</span>${c.read || c.status === "unverified" ? "" : ' <span class="tag">Page not read</span>'}<p>${esc(c.need)}</p><small>Cost: ${esc(c.cost)}. Hours: ${esc(c.hours)}. How: ${esc(c.how)}. Contact: ${esc(c.contact)}. <a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Source page</a></small>${a ? `<div class="slip"><small>${esc(a.by)} wrote${a.on ? ", " + V.short(a.on) : ""}${a.from ? ". Saved in " + a.from : ""}</small><b>${esc(V.CITY_SAID[a.result] || "Still not clear")}</b>${a.note ? ". " + esc(a.note) : ""}</div>` : ""}</div>${open ? "" : `<div class="cb"><button class="btn sm quiet" data-city="${esc(c.city)}" aria-label="Save what ${esc(c.city)} wrote">${a ? "Change" : "They wrote to us"}</button>${a && a.id ? `<button class="btn sm quiet" data-undo="${esc(a.id)}">Undo</button>` : ""}</div>`}
        ${open ? `<form id="cityform" class="pickday"><fieldset class="rule"><legend><b>What did ${esc(c.city)} say?</b></legend>${Object.keys(V.CITY_SAID).map(k => `<label><input type="radio" name="said" value="${k}"><span>${V.CITY_SAID[k]}</span></label>`).join("")}</fieldset><div class="cf"><label>Who wrote<input id="cby" maxlength="80" autocomplete="off"></label><label>Day they wrote<input id="con" type="date" max="${S.today}"></label></div><label>Their words, short<input id="cnote" maxlength="400" autocomplete="off"></label><div class="cf"><button class="btn main">Save the answer</button><button type="button" class="btn quiet" data-city="">Cancel</button></div></form>` : ""}</li>`; }).join("")}</ul>`;
  };
  VIEW.sources = function () {
    return `<h2>Where the day comes from</h2><p class="lead">Each tool keeps its own rules and its own list. The desk reads them and puts the day in order. Texts, home lead calls, the schedule and customers stay in the Assistant desk.</p><ul class="lines panel">${S.status.map(s => `<li><div><b>${esc(s.name)}</b><small>${esc(s.feeds)}</small></div><div style="text-align:right"><span class="tag${/Live/.test(s.state) ? " good" : ""}">${esc(s.state)}</span><small>${s.n ? s.n.toLocaleString("en-US") + (/Walk|Radar/.test(s.name) ? " offices" : " open") : ""}</small></div></li>`).join("")}</ul>`;
  };

  // ------------------------------------------------------------------ taps and keys
  document.addEventListener("click", ev => {
    const b = ev.target.closest("button"); if (!b || b.disabled) return; const d = b.dataset, t = S.cur;
    if ("signin" in d) { S.form = true; draw(); $("sphone").focus(); } else if (d.tab) { S.form = false; S.tab = d.tab; draw(); scrollTo(0, 0); } else if (d.sec) { S.sec = d.sec; S.stay = true; S.end = false; S.pick = null; draw(); }
    else if (d.task) { S.want = d.task; S.sec = D.sections.find(s => s.tasks.some(x => x.id === d.task)).key; S.pick = null; draw(); scrollTo({ top: 0 }); }
    else if (d.r && t) { const o = V.outcomes(t.sec).find(x => x.r === d.r); if (o.pick) { const n = $("note").value; S.pick = t.id; draw(); $("note").value = n; document.querySelector(".pickday button[data-back]").focus(); } else tap(t, d.r); }
    else if ("city" in d) { S.city = d.city; draw(); const f = document.querySelector("#cityform input"); if (f) f.focus(); } else if (d.sit) sit(d.sit).then(draw); else if (d.back) tap(t, "callback", d.back); else if (d.undo) undo(d.undo);
    else if ("end" in d) { S.end = true; draw(); } else if ("reopen" in d) { S.end = false; draw(); }
    else if ("close" in d) { save({ id: uid(), at: new Date().toISOString(), day: S.today, kind: "close", caller: D.caller.id, title: "Day closed", note: $("rep").textContent.slice(0, 2000) }); draw(); }
    else if (d.copy || "copyrep" in d) (navigator.clipboard ? navigator.clipboard.writeText(d.copy || $("rep").textContent) : Promise.reject()).then(() => toast("Copied."), () => toast("Copy is blocked here. Select the text and copy it by hand."));
    else if (d.more) { S.more[d.more] = !S.more[d.more]; draw(); } else if (d.mode) { q.set("mode", d.mode); location.search = q; }
    else if ("cadd" in d) saveSettings(Object.assign({}, S.set, { callers: S.set.callers.concat({ id: uid().slice(0, 8), name: "", cap: 40 }) })); else if (d.cx) saveSettings(Object.assign({}, S.set, { callers: S.set.callers.filter((_, i) => i !== +d.cx) }));
    else if ("rampadd" in d) { const l = S.set.ramp[S.set.ramp.length - 1]; saveSettings(Object.assign({}, S.set, { ramp: S.set.ramp.concat({ from: V.add(l.from, 14), visits: l.visits }) })); } else if (d.rampx) saveSettings(Object.assign({}, S.set, { ramp: S.set.ramp.filter((_, i) => i !== +d.rampx) }));
    else if (d.ok) { const g = V.digest(V.WORDS[d.ok].text), on = S.ok[d.ok] !== g; S.sb.rpc("va_desk_approve", { p_key: d.ok, p_digest: on ? g : "" }).then(r => { if (r.error) return toast("That did not save."); if (on) S.ok[d.ok] = g; else delete S.ok[d.ok]; draw(); }); }
  });
  document.addEventListener("change", ev => {
    const t = ev.target, d = t.dataset;
    if (t.id === "me" && S.mode === "live" && !S.manager) { sit(t.value).then(draw); } else if (t.id === "me") { S.caller = t.value; if (S.mode !== "sample") keep("va-desk.me", S.caller); S.sec = ""; S.end = false; draw(); } else if (t.id === "backday" && t.value > S.today) tap(S.cur, "callback", t.value);
    else if (t.name === "rule") saveSettings(Object.assign({}, S.set, { rule: t.value })); else if (t.id === "met") saveSettings(Object.assign({}, S.set, { met: t.value }));
    else if (d.c) saveSettings(Object.assign({}, S.set, { callers: S.set.callers.map((c, i) => i === +d.c ? Object.assign({}, c, { [d.k]: d.k === "away" ? (t.checked ? S.today : "") : t.type === "checkbox" ? t.checked : t.value }) : c) }));
    else if (d.ramp && (d.k !== "from" || V.isDay(t.value))) saveSettings(Object.assign({}, S.set, { ramp: S.set.ramp.map((x, i) => i === +d.ramp ? Object.assign({}, x, { [d.k]: t.value }) : x) }));
  });
  document.addEventListener("input", ev => { if (ev.target.id === "find") { const p = ev.target.selectionStart; S.find = ev.target.value; draw(); $("find").focus(); try { $("find").setSelectionRange(p, p); } catch (_) { /* search boxes in some browsers */ } } });
  document.addEventListener("submit", ev => { ev.preventDefault(); if (ev.target.id === "signin") return signIn(); if (ev.target.id === "cityform") { const p = ev.target.querySelector("[name=said]:checked"), a = { result: p ? p.value : "", by: $("cby").value.trim(), on: $("con").value, note: $("cnote").value.trim() }, bad = V.cityProblem(a); if (bad) return toast(bad); const e = Object.assign({ id: uid(), at: new Date().toISOString(), day: S.today, kind: "city", city: S.city, title: S.city, caller: D.caller.id }, a); S.city = ""; save(e); draw(); return toast(`${e.title}: answer saved`, e.id); }
    if (ev.target.id === "phoneform") { const n = V.digits($("ph").value); if (!n) return toast("That needs ten digits."); save({ id: uid(), at: new Date().toISOString(), day: S.today, kind: "phone", office: S.cur.office, title: S.cur.title, note: `(${n.slice(0, 3)}) ${n.slice(3, 6)}-${n.slice(6)}`, caller: D.caller.id }); draw(); toast("Number saved."); } });
  document.addEventListener("keydown", ev => { if (S.tab !== "today" || S.end || !S.cur || ev.metaKey || ev.ctrlKey || ev.altKey || /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName) || !/^[1-9]$/.test(ev.key)) return; const b = document.querySelectorAll(".tap > .row [data-r]")[ev.key - 1]; if (b) { ev.preventDefault(); b.click(); } });
  addEventListener("online", flush); document.addEventListener("visibilitychange", () => { if (document.hidden || S.mode === "sample") return; const n = new Date(); if (n.toDateString() !== now.toDateString() && !q.get("day")) return location.reload(); if (S.mode !== "live") return; flush().then(pull).then(() => { const f = $("note"); if (!f || !f.value) draw(); }); });
  start();
})();
