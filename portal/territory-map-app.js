/* Territory Map, the screen (web/territory-map.html). Owner: Jack (built by Claude 2026-12-22). The rules are in territory-map-core.js; this file only shows them and saves.
   Live: territory_state/save/undo/load_map/set_answer (4297), walk_day_state (4225) and sdp_board (Same-day proposal), with the publishable key and the staff sign-in.
   Practice (?demo=1): this browser only. The practice plan is kept in "territory-map-demo", where walk-day.html?demo=1 reads it. */
(function () {
  "use strict";
  var D = WalkDayData, C = WalkDayCore, P = WalkDayPlaces, ST = WalkDayStore, TM = TerritoryMap, TA = TerritoryAreas, TB = TerritoryBase;
  var URL_ = "https://isbhlmihbibdnajvicrj.supabase.co", KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzYmhsbWloYmliZG5hanZpY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0MzU4NDMsImV4cCI6MjEwNTAxMTg0M30.VOKtXSF8z8A9_NiaI6zq1w_qXcrgHdW4DjiT-C4haK0";
  var q = new URLSearchParams(location.search), DEMO = q.get("demo") === "1", sb = null, $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function plural(n, w) { return num(n) + " " + w + (n === 1 ? "" : "s"); }
  function num(n) { return Number(n).toLocaleString("en-US"); }
  function d1(n) { return n && n < 0.05 ? "0.1" : (Math.round(n * 10) / 10).toFixed(1); }
  function later(a, b) { return a > b ? a : b; }
  function localDay(at) { var d = at ? new Date(at) : new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function longDate(day) { return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function short(day) { return C.shortDate(day).slice(4); }   // "Feb 16"
  function list(a) { return a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]; }

  var POOL = P.offices.concat(P.extra).map(C.toPlace).map(function (p) { return TM.stand(TA, p); }), BYKEY = {}; POOL.forEach(function (p) { BYKEY[p.key] = p; });
  var START = "2027-01-15", FEB = "2027-02-16", COLORS = ["#004AAD", "#B4500F", "#0B7A5B", "#7B3FA0", "#A3265A", "#55606E"];
  var S = { view: q.get("view") || (innerWidth < 760 ? "walk" : "desk"), tab: q.get("tab") || "map", today: q.get("today") || localDay(), day: null, mode: Math.min(3, +q.get("plan") || 0), sFrom: FEB, sPer: 40,
    changes: [], people: {}, answers: [], visits: [], va: [], proposals: [], settings: { skipDowntown: true, times: {} }, group: null, cities: {}, plans: [], team: [], me: null, edit: false, enabled: false, seen: 0, loaded: true, sdp: true, panel: null, sel: null, draft: null, find: "", msg: "", ok: "" };
  var disk = ST.idb(DEMO ? "territory-map-demo" + (q.get("fresh") ? ST.uuid() : "") : "territory-map");

  // ------------------------------------------------------------------ reading: the server (live) or this browser (practice)
  function rpc(fn, args) { return sb.rpc(fn, args).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function missing(e) { return /find the function|PGRST202/.test(e.message + e.code); }
  function takeState(t) {
    S.me = t.me; S.office = t.office; S.edit = t.edit; S.enabled = t.enabled; S.seen = t.seen; S.changes = t.changes || []; S.answers = t.answers || []; S.team = t.team || []; S.loaded = (t.areas || []).length > 0;
    Object.keys(t.people || {}).forEach(function (id) { S.people[id] = { name: t.people[id] }; });
    if (!S.office) S.view = "walk";
  }
  function useGroup(x) { try { S.group = C.readGroup(x); } catch (e) { S.group = null; } }
  function live() {
    return new Promise(function (ok, no) { var n = 0; (function wait() { if (window.supabase) return ok(); if (++n > 60) return no(new Error("No signal")); setTimeout(wait, 100); })(); }).then(function () {
      sb = sb || window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: "tdm-channel-control" } });
      return sb.auth.getSession();
    }).then(function (r) {
      if (!r.data.session) { S.need = "signin"; return; }
      S.need = null;
      return rpc("territory_state", {}).then(function (t) {
        return rpc("walk_day_state", { p_from: S.today, p_to: C.addDays(S.today, 120) }).then(function (w) {
          S.visits = w.visits || []; S.va = w.va || []; S.plans = w.plans || []; S.cities = w.cities || {}; Object.assign(S.settings, w.settings || {}); useGroup(w.group);
          (w.walkers || []).forEach(function (x) { S.people[x.id] = { name: x.name }; }); takeState(t);
          return !t.office ? null : rpc("sdp_board", {}).then(function (b) { S.proposals = (b && b.visits) || []; S.sdp = !!b; }, function () { S.sdp = false; });
        });
      });
    }).catch(function (e) { S.need = "off"; S.msg = missing(e) ? "Territory Map is built but not turned on yet." : /walker list/.test(e.message) ? "You are not on the walker list yet. Your manager can add you." : "The map could not load. Check your signal and try again."; });
  }
  function firstPlan(who, from, per) { return [{ kind: "join", who: who, perDay: per, from: from }].concat(TA.areas.map(function (a) { return { kind: "area", area: a.id, to: who, from: from }; })); }
  function demo() {
    S.team = [{ id: "emily", name: "Emily (sales)" }]; S.me = q.get("who") || "emily"; S.office = S.edit = S.enabled = true;
    var wd = ST.idb("walk-day-demo");
    return Promise.all([disk.get("plan"), wd.get("visits"), wd.get("demo"), wd.get("group")]).then(function (r) {
      var w = r[2] || {}; S.visits = r[1] || []; S.va = w.va || []; S.plans = w.plans || []; S.cities = w.cities || {}; Object.assign(S.settings, w.settings || {});
      useGroup(r[3] || { walk_day_postcards: 1, built: "2026-12-22", offices: 1, mixed: false, marks: C.marksFor([{ name: "Sample Office", address: "100 Sample St", city: "Sample City", zip: "00000", building: true }]) }); S.sampleGroup = !r[3];
      S.people = r[0] ? r[0].people : { emily: { name: "Emily (sales)" } }; S.answers = r[0] ? r[0].answers || [] : [];
      S.changes = r[0] ? r[0].changes : TM.save(state(), firstPlan("emily", START, 50), { today: "2026-12-22", batch: "first", at: "2026-12-22T21:00:00-06:00", by: "Practice", note: "First plan: Emily (sales) alone" });
      if (q.get("filled")) sampleVisits();
    });
  }
  // Practice only: made-up visits for every working day before today, on the routes Walk Day would have built. All marked sample, kept in memory.
  function sampleVisits() {
    var s = Object.assign(state(), { visits: [], va: [] }), done = TM.outlook(s, POOL, START, P.base, S.today).done, n = 0, w = 0; S.visits = []; S.va = []; S.proposals = [];
    Object.keys(done).filter(function (k) { return done[k].day < S.today; }).sort(function (a, b) { return done[a].day < done[b].day ? -1 : done[a].day > done[b].day ? 1 : a < b ? -1 : 1; }).forEach(function (k) {
      var i = n++ % 53, o = i === 17 ? "walkthrough" : i % 6 === 4 ? "met_manager" : i === 30 || i === 41 ? "no_soliciting" : i === 12 ? "come_back" : "left_card", p = BYKEY[k], day = done[k].day, on = C.onOrAfter(C.addDays(day, 1)), sent = C.onOrAfter(C.addDays(day, 4));
      S.visits.push({ id: "s" + n, key: k, day: day, at: day + "T16:00:00Z", channel: p.channel, outcome: o, walker: done[k].who, walkerName: who(done[k].who).name, name: p.name, place: { name: p.name, zip: p.zip }, sample: true });
      if (o !== "walkthrough" || on > S.today) return; w++;
      if (w % 4) S.va.push({ key: k, visited: day, step: "set_walkthrough", result: "booked", at: on + "T16:00:00Z", sample: true });
      if (w % 4 && w % 3 && sent <= S.today) S.proposals.push({ id: "wd-" + k, sent_at: sent, outcome: w % 7 === 1 ? "won" : "", outcome_at: w % 7 === 1 ? sent : "", sample: true });
    });
    S.filled = true;
  }
  function keep() { return DEMO ? disk.set("plan", { changes: S.changes, people: S.people, answers: S.answers, enabled: true }) : Promise.resolve(); }

  // ------------------------------------------------------------------ the plan on screen: in use, a sample, or a change being looked at
  function state() { return { map: TA, changes: S.changes, visits: S.visits, va: S.va, proposals: S.proposals, group: S.group, cities: S.cities, people: S.people, settings: { times: S.settings.times, skipDowntown: S.settings.skipDowntown, hold: TM.holdFrom(S.answers) } }; }
  function start() { var l = TM.live(S.changes).filter(function (c) { return c.kind === "join"; }).map(function (c) { return c.from; }).sort(); return l[0] || null; }
  function floor() { return later(S.today, start() || START); }   // the first day worth showing or changing
  var samples = {};
  function samplePlan(n) {   // the plan in use plus n made-up field marketers. Never saved unless someone says so in practice
    if (!n || !start()) return state();
    var from = later(S.sFrom, floor()), k = JSON.stringify([n, from, S.sPer, S.changes.length, S.visits.length, S.settings, TM.holdFrom(S.answers), S.today]); if (samples[k]) return samples[k];
    var s = state(), joins = [], people = Object.assign({}, S.people), i = 0; while (joins.length < n) { i++; if (!people["fm" + i]) { people["fm" + i] = { name: "Sample field marketer " + String.fromCharCode(64 + i), sample: true }; joins.push({ who: "fm" + i, perDay: S.sPer }); } }
    s.people = people; var rows = TM.suggestJoin(s, POOL, joins, from, P.base, S.today); s.sampleRows = rows; s.changes = TM.save(s, rows, { today: S.today, batch: "sample", at: "", by: "Sample", note: "" }); return samples[k] = s;
  }
  function shown() { return S.draft ? S.draft.next || S.draft.was : S.mode ? samplePlan(S.mode) : state(); }
  function onDay() { return S.draft ? S.draft.day : S.day; }

  // Everything the numbers on screen need, once for each plan and day.
  var memo = {}, order = [];
  function facts(st, day) {
    var k = JSON.stringify([st.changes.map(function (c) { return [c.seq, c.batch, c.kind, c.who, c.to, c.area, c.key, c.from, c.perDay]; }), day, S.today, st.visits.length, st.va.length, st.settings, !!st.group]); if (memo[k]) return memo[k];
    var load = TM.loads(st, POOL, day, P.base, S.today), out = TM.outlook(st, POOL, S.today, P.base), ppl = TM.people(st, day), total = {}, b = TM.book(st);
    TA.areas.forEach(function (a) { total[a.id] = 0; }); POOL.forEach(function (p) { if (TM.isOffice(p)) total[TM.areaOf(TA, p)]++; });
    var areas = TA.areas.map(function (a) { return { id: a.id, n: a.n, name: a.name, badge: a.badge && st.settings.skipDowntown !== false, total: total[a.id], offices: load[a.id].offices, days: load[a.id].days, places: load[a.id].places, who: TM.areaOwner(b, a.id, day), ends: out.areaEnds[a.id] }; });
    ppl.forEach(function (p) { p.offices = 0; p.days = 0; p.ends = out.ends[p.id]; if (p.working) areas.forEach(function (a) { if (a.who === p.id) { p.offices += a.offices; p.days += a.days * 50 / p.perDay; } }); });
    var last = Object.keys(out.ends).map(function (w) { return out.ends[w]; }).sort().pop() || null, warn = TM.warnings(ppl, areas), lead = TM.answers(S.answers).cities.value, by = TM.nextCities(last, lead);
    order.push(k); if (order.length > 30) delete memo[order.shift()];
    return memo[k] = { areas: areas, people: ppl, out: out, last: last, loadBy: by, warn: warn, load: load };
  }
  var tint = {};
  function who(id) { var i = S.people[id] || (shown().people || {})[id] || { name: "Someone" }; return i; }
  function look(id) {   // a person's color and letter. The letter says who it is without the color
    if (!id) return { c: "#8A97A8", l: "?" }; if (tint[id]) return tint[id]; var fm = DEMO || S.mode ? /^fm(\d)$/.exec(id) : null; if (fm) return { c: COLORS[+fm[1] % COLORS.length], l: String.fromCharCode(64 + +fm[1]) };   // the same color in every sample plan
    var name = who(id).name, l = /^Sample field marketer (\w)/.exec(name), used = Object.keys(tint).map(function (x) { return tint[x].l; }); l = l ? l[1] : name.charAt(0).toUpperCase(); if (used.indexOf(l) >= 0) l = l + (name.split(/\s+/)[1] || "2").charAt(0).toLowerCase();
    return tint[id] = { c: COLORS[Object.keys(tint).length % COLORS.length], l: l };
  }
  function badge(id, s) { var k = look(id); return '<span class="bd' + (s ? " s" : "") + '" style="background:' + k.c + '" aria-hidden="true">' + k.l + "</span>"; }

  // ------------------------------------------------------------------ the map, drawn here
  var K = 29, WEST = -93.632, NORTH = 45.214, W = 632, H = 850, basePaths = null, SHAPES = null, unsure = {}; TA.unsure.forEach(function (k) { unsure[k] = 1; });
  function X(lng) { return (lng - WEST) * TA.scale.lng * K; } function Y(lat) { return (NORTH - lat) * TA.scale.lat * K; }
  function ring(flat) { var s = "M"; for (var i = 0; i < flat.length; i += 2) s += (i ? "L" : "") + X(flat[i]).toFixed(1) + " " + Y(flat[i + 1]).toFixed(1); return s; }
  function ground() {
    if (basePaths) return basePaths; var minor = "", major = "";
    TB.roads.forEach(function (r) { r[1].forEach(function (l) { if (/^(35W|35E|35|94|394|494|694)$/.test(String(r[0]).replace(/^I-?/, ""))) major += ring(l); else minor += ring(l); }); });
    return basePaths = '<path d="' + TB.lakes.map(function (l) { return ring(l) + "Z"; }).join("") + '" fill="#C6DBEF"/><path d="' + minor + '" fill="none" stroke="#CBD5E1" stroke-width="1.6"/><path d="' + major + '" fill="none" stroke="#AEBCCD" stroke-width="2.8"/>';
  }
  function shapes() {
    if (SHAPES) return SHAPES; var pts = []; POOL.forEach(function (p) { if (!unsure[p.building]) pts.push([p.lat, p.lng]); });
    var o = TM.shapes(TA, TM.outline(pts, 0.7)); SHAPES = {}; Object.keys(o).forEach(function (id) { SHAPES[id] = o[id].map(function (p) { return [X(p[1]), Y(p[0])]; }); }); return SHAPES;
  }
  function areaPath(a) { return a.zips ? TB.zips.filter(function (z) { return a.zips.indexOf(z[0]) >= 0; }).map(function (z) { return z[1].map(function (r) { return ring(r) + "Z"; }).join(""); }).join("") : "M" + shapes()[a.id].map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join("L") + "Z"; }
  var BLD = null;
  function dots(f, only) {
    if (!BLD) { BLD = {}; POOL.forEach(function (p) { if (TM.isOffice(p) && !unsure[p.building]) (BLD[p.building] = BLD[p.building] || { x: X(p.lng), y: Y(p.lat), n: 0, a: TM.areaOf(TA, p) }).n++; }); }
    var left = {}, own = {}, by = {}; f.areas.forEach(function (a) { own[a.id] = a.who; a.places.forEach(function (p) { left[p.building] = 1; }); });
    Object.keys(BLD).forEach(function (k) { var b = BLD[k]; if (only && own[b.a] !== only) return; var c = left[k] ? look(own[b.a]).c : "#97A5B7", r = (0.9 + Math.sqrt(b.n) * 0.62).toFixed(1), g = c + "|" + r; by[g] = (by[g] || "") + "M" + b.x.toFixed(1) + " " + b.y.toFixed(1) + "h0"; });
    return Object.keys(by).map(function (g) { var x = g.split("|"); return '<path d="' + by[g] + '" stroke="' + x[0] + '" stroke-width="' + x[1] * 2 + '" stroke-linecap="round" stroke-opacity=".78" fill="none"/>'; }).join("");
  }
  function mapSvg(f, o) {
    o = o || {}; var u = o.u || 1, sh = "", mark = "", lab = f.areas.map(function (a) { var z = TM.area(TA, a.id).at; return { a: a, x: X(z.lng), y: Y(z.lat) - (a.id === "dt" ? 4 : 0) }; }).filter(function (l) { return !o.only || l.a.who === o.only; });
    f.areas.slice().sort(function (a, b) { return (a.id === "dt") - (b.id === "dt"); }).forEach(function (a) {
      var k = look(a.who), z = TM.area(TA, a.id), mine = !o.only || a.who === o.only, d = areaPath(z), sel = S.sel === a.id && !o.only;
      if (!mine) { sh += '<path d="' + d + '" fill="#DCE3EB" fill-opacity=".55" stroke="#fff" stroke-width="2"/>'; return; }
      sh += '<path class="shape" d="' + d + '" fill="' + k.c + '" fill-opacity="' + (sel ? 0.46 : a.badge ? 0.12 : 0.25) + '"' + (o.only ? "" : ' tabindex="0" role="button" data-a="area" data-id="' + a.id + '" aria-label="' + esc("Area " + a.n + ", " + a.name + ", " + (a.who ? who(a.who).name : "nobody") + ", " + (a.badge ? "needs a badge" : d1(a.days) + " days left")) + '"') + "/>";
      if (sel) mark += '<path d="' + d + '" fill="none" stroke="#0B2347" stroke-width="3.5" stroke-linejoin="round"/>';
      else if (o.moved && o.moved[a.id]) mark += '<path d="' + d + '" fill="none" stroke="#0B2347" stroke-width="2.4" stroke-dasharray="7 4" stroke-linejoin="round"/>';
    });
    var tight = o.only && lab.length > 9;
    for (var t = 0; t < 60; t++) lab.forEach(function (p) { lab.forEach(function (r) { if (p === r) return; var dx = p.x - r.x, dy = p.y - r.y, ox = (tight ? 32 : 62) * u - Math.abs(dx), oy = (tight ? 32 : 42) * u - Math.abs(dy); if (ox > 0 && oy > 0) { if (oy < ox) { p.y += (dy >= 0 ? 1 : -1) * Math.min(oy, 2) / 2; r.y -= (dy >= 0 ? 1 : -1) * Math.min(oy, 2) / 2; } else { p.x += (dx >= 0 ? 1 : -1) * Math.min(ox, 2) / 2; r.x -= (dx >= 0 ? 1 : -1) * Math.min(ox, 2) / 2; } } }); });
    var towns = TB.cities.map(function (c) { return { n: c[0], x: X(c[1]), y: Y(c[2]), s: c[3] }; }).filter(function (c) { return c.s > 0.0028 && c.x > 34 && c.x < W - 34 && c.y > 12 && c.y < H - 24 && !lab.some(function (l) { return Math.abs(l.x - c.x) < 80 * u && Math.abs(l.y - c.y) < 32 * u; }); }).map(function (c) { return '<text x="' + c.x.toFixed(0) + '" y="' + c.y.toFixed(0) + '" text-anchor="middle" font-size="' + 11 * u + '" fill="#5C6C82" stroke="#fff" stroke-opacity=".75" stroke-width="' + 2.6 * u + '" paint-order="stroke">' + esc(c.n) + "</text>"; }).join("");
    var labels = lab.map(function (l) { var k = look(l.a.who), x = l.x, y = l.y, words = l.a.badge ? "badge" : l.a.offices ? d1(l.a.days) + " days" : l.a.total ? "done" : ""; if (!l.a.who) words = ""; else if (!o.only) words = k.l + ", " + words; else if (tight) words = "";   // a small map with every area: the days are in the list right under it
      return '<g class="lb"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + 13 * u + '" fill="' + k.c + '" stroke="#fff" stroke-width="' + 2.5 * u + '"/><text x="' + x.toFixed(1) + '" y="' + (y + 5.6 * u).toFixed(1) + '" text-anchor="middle" font-size="' + 16 * u + '" fill="#fff">' + l.a.n + '</text><text x="' + x.toFixed(1) + '" y="' + (y + 27.5 * u).toFixed(1) + '" text-anchor="middle" font-size="' + 14 * u + '" fill="#0B2347" stroke="#fff" stroke-width="' + 3.6 * u + '" paint-order="stroke">' + esc(words) + "</text></g>"; }).join("");
    return '<svg viewBox="' + (o.box || [0, 0, W, H]).join(" ") + '" preserveAspectRatio="xMidYMid slice" role="group" aria-label="Map of the areas">' + ground() + sh + dots(f, o.only) + towns + mark + labels + '</svg><span class="cr">Map: Hennepin County GIS, Metropolitan Council. Offices: Overture Maps, © OpenStreetMap contributors</span>';
  }

  // ------------------------------------------------------------------ desk: the map tab
  function moved(st) { var a = TM.book(S.draft ? S.draft.was : state()), b = TM.book(st), o = {}, d = onDay(); TA.areas.forEach(function (x) { if (TM.areaOwner(a, x.id, d) !== TM.areaOwner(b, x.id, d)) o[x.id] = 1; }); return o; }
  function deskMap() {
    var st = shown(), day = onDay(), f = facts(st, day), planned = TM.answers(S.answers).marketers.value;
    var h = '<div class="pick"><span class="seg" role="group" aria-label="Plan">' + [0, 1, 2, 3].map(function (n) { return '<button data-a="mode" data-n="' + n + '" class="' + (S.mode === n ? "on" : "") + '" aria-pressed="' + (S.mode === n) + '"' + (S.draft ? " disabled" : "") + ">" + (n ? "Sample: " + n + " marketer" + (n > 1 ? "s" : "") : inUse()) + "</button>"; }).join("") + "</span>";
    if (S.mode) h += '<label>They start<input type="date" id="s-from" value="' + S.sFrom + '" min="' + floor() + '"></label><label>Visits a day, each<input type="number" id="s-per" min="1" max="80" value="' + S.sPer + '" style="width:76px"></label>';
    h += '<label style="margin-left:auto">Show the map on<input type="date" id="m-day" value="' + day + '" min="' + floor() + '"' + (S.draft ? " disabled" : "") + "></label></div>";
    h += '<div class="two"><div class="mapbox">' + mapSvg(f, { moved: S.draft || S.mode ? moved(st) : null }) + '</div><div class="side">' + (S.msg ? '<div class="warn" role="alert">' + esc(S.msg) + "</div>" : "") + (S.ok ? '<div class="fine" role="status">' + S.ok + "</div>" : "");
    if (S.mode && !S.draft) h += '<div class="card"><span class="tag sample">Sample plan</span> <b>Not saved. The added people are made up, and so is their start date.</b><p class="small muted" style="margin:6px 0 0">The days of work are split about evenly, and each person\'s areas are kept as close together as that allows. ' + (planned === S.mode ? "This is the number the plan expects for now. Jack has not decided it yet." : "") + "</p>" + (DEMO ? '<div class="acts" style="margin-top:10px"><button class="btn go" data-a="keepsample">Use this plan in practice</button></div>' : "") + "</div>";
    if (S.draft) h += preview(f); else if (S.panel) h += panel(st, f, day);
    return h + (S.draft ? "" : team(st, f, day)) + "</div></div>";
  }
  function inUse() { var p = TM.people(state(), S.day).filter(function (x) { return x.working; }); return p.length === 1 ? p[0].name.split(" (")[0] + " alone" : p.length ? "Plan in use, " + p.length + " people" : "Plan in use"; }
  function warnings(st, f, day) {
    var o = "", clash = S.mode || S.draft ? [] : TM.clashes(st, S.plans, S.today);
    TM.problems(st).forEach(function (x) { o += '<div class="warn"><b>' + esc(x) + "</b></div>"; });
    if (!st.group) o += '<div class="warn"><b>The January postcard list is not loaded in Walk Day.</b> Walk Day builds no routes without it, so there is no end date yet.</div>';
    clash.slice(0, 3).forEach(function (c) { o += '<div class="warn"><b>' + esc(who(c.walker).name) + "'s saved route for " + C.shortDate(c.day) + " has " + plural(c.doors, "office") + ' that now belong to someone else.</b> Walk Day leaves them out. <a href="walk-day.html' + (DEMO ? "?demo=1&view=desk" : "") + '">Build that day again</a></div>'; });
    if (clash.length > 3) o += '<div class="warn">' + (clash.length - 3) + " more saved days need building again.</div>";
    f.warn.filter(function (w) { return w.kind !== "area"; }).forEach(function (w) { o += '<div class="warn"><b>' + esc(w.line) + "</b> " + esc(w.fix) + "</div>"; });
    var low = f.warn.filter(function (w) { return w.kind === "area"; }); if (low.length) o += '<div class="warn"><b>' + (low.length === 1 ? esc(low[0].line) : low.length + " areas are nearly finished: " + list(low.map(function (w) { return TM.area(TA, w.id).n; })) + ".") + "</b></div>";
    if (f.last && f.loadBy) o += '<div class="' + (f.loadBy <= S.today ? "warn" : "fine") + '"><b>The list ends ' + short(f.last) + ".</b> Load the next cities " + (f.loadBy <= S.today ? "now" : "by " + short(f.loadBy)) + " so nobody runs out.</div>";
    return o;
  }
  function team(st, f, day) {
    var on = f.people.filter(function (p) { return p.working; }), soon = f.people.filter(function (p) { return !p.working && p.from > day; }), most = Math.max.apply(0, on.map(function (p) { return p.days; }).concat([1])), future = day > S.today;
    var h = '<div class="hd2"><div><h2>' + longDate(day) + "</h2><p>" + (on.length ? plural(on.length, "person").replace("persons", "people") + ", " + TA.areas.length + " areas, no office in two of them." : "Nobody is walking on this day.") + (future ? " Days left are a forecast." : "") + "</p></div>" + (S.edit && !S.mode ? '<div class="acts"><button class="btn go" data-a="panel" data-p="join">Add a person</button><button class="btn" data-a="panel" data-p="leave">Someone is leaving</button></div>' : "") + "</div>" + warnings(st, f, day);
    h += '<div class="who">' + on.map(function (p) {
      var k = look(p.id); return '<div class="pr">' + badge(p.id) + "<div><b>" + esc(p.name) + "</b>" + (p.sample ? '<span class="tag sample">Sample</span> ' : "") + '<span class="small muted">' + p.perDay + " visits a day" + (p.last ? ", last day " + short(p.last) : "") + '</span></div><div class="mid"><div class="len"><i style="width:' + Math.max(2, 100 * p.days / most) + "%;background:" + k.c + '"></i></div><div class="chips2">' + plural(p.offices, "office") + ", " + (p.areas.length === TA.areas.length ? "all " + p.areas.length + " areas" : "area" + (p.areas.length > 1 ? "s " : " ") + list(p.areas.map(function (a) { return TM.area(TA, a).n; }))) + '</div></div><div class="dd"><b>' + d1(p.days) + "</b><span>days left" + (p.ends ? "<br>through " + short(p.ends) : "") + "</span></div></div>";
    }).join("") + soon.map(function (p) { return '<div class="pr">' + badge(p.id) + "<div><b>" + esc(p.name) + "</b>" + (p.sample ? '<span class="tag sample">Sample</span> ' : "") + '<span class="small muted">Starts ' + short(p.from) + '</span></div><div class="mid small muted">Their areas change hands that day.</div><div class="dd"><button class="link small" data-a="day" data-d="' + p.from + '">Show it</button></div></div>'; }).join("") + "</div>";
    if (S.panel) return h;
    h += '<div class="find"><label class="small" for="find" style="font-weight:600">Whose office is it?</label><input type="text" id="find" autocomplete="off" placeholder="Name or street" value="' + esc(S.find) + '" style="margin-top:4px"><div id="hits">' + hits(st, day) + "</div></div>";
    return h + '<div class="scroll"><table class="t"><thead><tr><th></th><th>Area</th><th>Who</th><th class="r">Offices left</th><th class="r">Days of work</th><th>Finished about</th></tr></thead><tbody>' + f.areas.map(function (a) {
      return '<tr class="pickme' + (S.sel === a.id ? " sel" : "") + '" data-a="area" data-id="' + a.id + '"><td class="no">' + a.n + '</td><td><button class="nm" data-a="area" data-id="' + a.id + '">' + esc(a.name) + "</button></td><td>" + (a.who ? '<span style="white-space:nowrap">' + badge(a.who, 1) + esc(who(a.who).name.replace("Sample field marketer", "Sample")) + "</span>" : "Nobody") + '</td><td class="r">' + num(a.offices) + '</td><td class="r">' + (a.badge ? '<span class="z">0</span>' : d1(a.days)) + "</td><td>" + (a.badge ? '<span class="small muted">Left out, badge needed</span>' : a.ends ? short(a.ends) : a.offices ? '<span class="z">not set</span>' : "Finished") + "</td></tr>";
    }).join("") + '<tr class="sum"><td></td><td>All areas</td><td></td><td class="r">' + num(sum(f.areas, "offices")) + '</td><td class="r">' + d1(sum(f.areas, "days")) + '</td><td class="small muted">at 50 a day</td></tr></tbody></table></div>' + (S.sampleGroup ? '<p class="small muted">Practice uses a sample postcard list. With the real January list loaded in Walk Day, about 700 offices drop out, nearly all of them downtown.</p>' : "");
  }
  function sum(l, k) { return l.reduce(function (a, x) { return a + x[k]; }, 0); }
  function hits(st, day) {
    var t = S.find.trim().toLowerCase(); if (t.length < 3) return ""; var l = POOL.filter(function (p) { return (p.name + " " + p.address).toLowerCase().indexOf(t) >= 0; });
    return '<div class="hits">' + (l.length ? l.slice(0, 6).map(function (p) { var o = TM.ownerOf(st, p, day), a = TM.area(TA, TM.areaOf(TA, p)); return "<div><span><b>" + esc(p.name) + '</b><span class="small muted">' + esc(p.address) + ", " + esc(p.city) + ". Area " + a.n + '</span></span><span class="small">' + (o.who ? badge(o.who, 1) + "<b style=\"display:inline\">" + esc(who(o.who).name) + "</b>" : "Nobody yet") + ({ moved: ", moved by a manager", "follow-up": ", open follow-up" }[o.why] || "") + "</span>" + (S.edit && !S.mode ? '<button class="link small" data-a="office" data-k="' + esc(p.key) + '">Move it</button>' : "") + "</div>"; }).join("") + (l.length > 6 ? '<div class="small muted">' + (l.length - 6) + " more. Type a little more of the name.</div>" : "") : '<div class="small muted">No office with that name on the list.</div>') + "</div>";
  }

  // ------------------------------------------------------------------ desk: changes. A form, then what it does, then Save
  function choose(id, l, on) { return '<select name="' + id + '" required>' + l.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === on ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select>"; }
  function close() { return '<button class="link x" data-a="shut">Close</button>'; }
  function panel(st, f, day) {
    var staff = TM.people(st, day).filter(function (p) { return !p.last || p.last >= day; }), go = '<button class="btn go">See what changes</button>', k = S.panel, h = '<div class="card">' + close();
    if (k === "first") {
      return '<form class="card" data-f="first"><h3>Start the first plan</h3><p class="small muted" style="margin:6px 0 0">One person holds every area. Add people and move areas later; nothing here is lost.</p><div class="f"><label>Who' + choose("who", S.team, (S.team.filter(function (p) { return /^emily/i.test(p.name); })[0] || {}).id) + '</label><label>First day<input type="date" name="from" value="' + later(S.today, START) + '" min="' + S.today + '" required></label><label>Visits a day<input type="number" name="per" min="1" max="80" value="50" style="width:90px" required></label>' + go + "</div></form>";
    }
    if (k === "join") {
      var free = S.team.filter(function (p) { return !staff.some(function (x) { return x.id === p.id; }); });
      h += '<h3>Add a person</h3><p class="small muted" style="margin:6px 0 0">They get areas next to each other from whoever has the most work. You can change the areas before you save.</p><form class="f" data-f="join"><label>Who' + (DEMO ? '<input type="text" name="name" value="' + nextSample().name + '" required>' : choose("who", free)) + '</label><label>First day<input type="date" name="from" value="' + later(floor(), FEB) + '" min="' + floor() + '" required></label><label>Visits a day<input type="number" name="per" min="1" max="80" value="40" style="width:90px" required></label>' + go + "</form>" + (!DEMO && !free.length ? '<div class="warn" style="margin-top:12px">Nobody else on the staff list is in sales or field marketing. Add them to the team first.</div>' : "");
    }
    if (k === "leave") h += '<h3>Someone is leaving</h3><p class="small muted" style="margin:6px 0 0">Their areas and open follow-ups go to the people who stay. Their visits and results keep their name.</p><form class="f" data-f="leave"><label>Who' + choose("who", staff) + '</label><label>Last day<input type="date" name="last" value="' + floor() + '" min="' + floor() + '" required></label>' + go + "</form>";
    if (k === "office") { var p = BYKEY[S.office_], o = TM.ownerOf(st, p, day); h += "<h3>" + esc(p.name) + '</h3><p class="small muted" style="margin:6px 0 0">' + esc(p.address) + ", " + esc(p.city) + ". " + (o.who ? "With " + esc(who(o.who).name) + (o.why === "follow-up" ? ", because of an open follow-up." : o.why === "moved" ? ", moved by a manager." : ".") : "") + ' A moved office stays with the new person, also when its area moves.</p><form class="f" data-f="office"><label>Give it to' + choose("to", staff.filter(function (x) { return x.id !== o.who; })) + '</label><label>From<input type="date" name="from" value="' + later(day, floor()) + '" min="' + floor() + '" required></label>' + (staff.length > 1 ? go : "") + "</form>" + (staff.length < 2 ? '<div class="warn" style="margin-top:12px">Add a second person first.</div>' : ""); }
    if (k === "area") h += areaPanel(st, f, day, staff, go);
    return h + "</div>";
  }
  function areaPanel(st, f, day, staff, go) {
    var a = f.areas.filter(function (x) { return x.id === S.sel; })[0], z = {}, seen = TM.seenOn(st, S.today), blds = {}, now = 0; POOL.forEach(function (p) { if (!TM.isOffice(p) || TM.areaOf(TA, p) !== a.id) return; blds[p.building] = 1; var r = TM.outOf(st, p, seen); if (r) z[r] = (z[r] || 0) + 1; else now++; });
    var bits = [[z.visited, "visited so far"], [z.closed, "closed: said no, no soliciting, or a walkthrough is set"], [now - a.offices, "more visited by " + short(day) + ", if the plan holds"], [z.badge, "in downtown shared buildings that need a badge"], [z.postcard, "on the January postcard list"], [z.blocked, "in a city a manager blocked"]].filter(function (x) { return x[0] > 0; });
    var r = TM.results(st, S.today).areas[a.id], h = "<h3>Area " + a.n + ", " + esc(a.name) + '</h3><p style="margin:8px 0 0">' + (a.who ? badge(a.who, 1) + "<b>" + esc(who(a.who).name) + "</b>. " : "Nobody has it. ") + plural(a.offices, "office") + " left of " + num(a.total) + ", in " + plural(Object.keys(blds).length, "building") + ". " + (a.badge ? "" : d1(a.days) + " days of work at 50 a day.") + "</p>" + (bits.length ? '<p class="small muted" style="margin:6px 0 0">Not counted as left: ' + bits.map(function (b) { return num(b[0]) + " " + b[1]; }).join("; ") + ".</p>" : "");
    h += '<p class="small muted" style="margin:6px 0 0">So far: ' + plural(r.visits, "visit") + ", " + plural(r.talks, "talk") + ", " + plural(r.wanted, "walkthrough") + " wanted, " + plural(r.signed, "account") + " signed.</p>";
    if (!S.edit || S.mode) return h; var other = staff.filter(function (p) { return p.id !== a.who; });
    return h + (other.length ? '<form class="f" data-f="area"><label>Give this area to' + choose("to", other) + '</label><label>From<input type="date" name="from" value="' + later(day, floor()) + '" min="' + floor() + '" required></label>' + go + "</form>" : '<p class="small muted" style="margin:10px 0 0">To move it, add a second person first.</p>');
  }
  function nextSample() { var i = 1; while (S.people["fm" + i]) i++; return { id: "fm" + i, name: "Sample field marketer " + String.fromCharCode(64 + i) }; }
  // Works out the plan with the change in it. Nothing is saved here.
  function look2(d) {
    d.was = Object.assign(state(), { people: Object.assign({}, S.people, d.person || {}) }); d.error = "";
    try { d.next = Object.assign({}, d.was, { changes: TM.save(d.was, d.rows, { today: S.today, batch: "draft", at: "", by: "", note: "" }) }); d.effect = d.was.changes.length ? TM.effect(d.was, d.next, POOL, d.day, P.base, S.today) : null; }
    catch (e) { d.next = null; d.error = e.message; }
    S.draft = d; S.msg = S.ok = "";
  }
  function preview() {
    var d = S.draft, h = '<div class="card">' + close() + '<span class="tag">Not saved yet</span><h3 style="margin-top:8px">' + esc(d.title) + "</h3>";
    if (d.error) h += '<div class="warn" style="margin-top:12px"><b>' + esc(d.error) + "</b> " + (d.kind === "leave" ? "Add the next person first, or give these areas to someone who stays." : "Every area needs one person on every day.") + "</div>";
    if (d.effect) {
      h += '<table class="ba"><thead><tr><th>On ' + short(d.day) + '</th><th class="r">Areas now</th><th class="r">After</th><th class="r">Offices now</th><th class="r">After</th><th class="r">Days now</th><th class="r">After</th></tr></thead><tbody>' + d.effect.people.map(function (p) { var n = function (a, b, w) { return '<td class="r">' + w(a) + '</td><td class="r">' + (w(a) === w(b) ? w(b) : '<b class="up">' + w(b) + "</b>") + "</td>"; }; return "<tr><td>" + badge(p.id, 1) + "<b>" + esc(p.name) + "</b>" + (p.sample ? ' <span class="tag sample">Sample</span>' : "") + "</td>" + n(p.before.areas.length, p.after.areas.length, num) + n(p.before.offices, p.after.offices, num) + n(p.before.days, p.after.days, d1) + "</tr>"; }).join("") + "</tbody></table>";
      var fol = Object.keys(d.effect.stay).map(function (w) { return plural(d.effect.stay[w], "office") + " with an open follow-up " + (d.effect.stay[w] === 1 ? "stays" : "stay") + " with " + who(w).name; }).concat(Object.keys(d.effect.pass).map(function (w) { return plural(d.effect.pass[w], "open follow-up") + " " + (d.effect.pass[w] === 1 ? "goes" : "go") + " to " + who(w).name; }));
      h += '<p class="small muted" style="margin:10px 0 0">' + (fol.length ? esc(fol.join(". ")) + "." : "No open follow-ups are affected.") + (d.kind === "office" ? " Only this one office moves." : "") + "</p>";
      var c = TM.clashes(d.next, S.plans, S.today).length; if (c) h += '<div class="warn" style="margin-top:10px">' + plural(c, "saved Walk Day route") + " will need building again.</div>";
    } else if (d.next) h += '<p style="margin:10px 0 0">' + esc(who(d.rows[0].who).name) + " holds all " + TA.areas.length + " areas from " + longDate(d.day) + ".</p>";
    if (d.kind === "join" && d.effect) h += '<p style="margin:16px 0 0;font-weight:600">Areas they get. Tap to add or take away.</p><div class="ac">' + TA.areas.map(function (a) { var on = d.rows.some(function (r) { return r.area === a.id; }); return '<button data-a="swap" data-id="' + a.id + '" class="' + (on ? "on" : "") + '" aria-pressed="' + on + '">' + a.n + " " + esc(a.name) + "</button>"; }).join("") + "</div>";
    if (d.kind === "leave") { var l = d.rows.filter(function (r) { return r.kind === "area"; }), t = TM.people(d.was, d.day).filter(function (p) { return p.id !== d.who && (!p.last || p.last >= d.day); }); if (l.length && t.length) h += '<p style="margin:16px 0 4px;font-weight:600">Who gets each area</p>' + l.map(function (r, i) { return '<label class="small" style="display:grid;grid-template-columns:1fr 210px;gap:10px;align-items:center;padding:4px 0">' + TM.area(TA, r.area).n + " " + esc(TM.area(TA, r.area).name) + '<select data-heir="' + d.rows.indexOf(r) + '">' + t.map(function (p) { return '<option value="' + esc(p.id) + '"' + (p.id === r.to ? " selected" : "") + ">" + esc(p.name) + "</option>"; }).join("") + "</select></label>"; }).join(""); }
    return h + '<div class="f"><label style="flex:1">Note for the history<input type="text" id="note" maxlength="300" value="' + esc(d.note || "") + '" placeholder="Why, if it helps later"></label><button class="btn go" data-a="save"' + (d.next && !S.busy ? "" : " disabled") + ">Save</button></div></div>";
  }
  function refresh(t) { takeState(t); return keep(); }
  function done(msg) { S.draft = S.panel = S.sel = null; S.busy = false; S.ok = msg; S.day = later(S.day, floor()); paint(); }
  function failed(e) { S.busy = false; S.msg = /somebody else/.test(e.message) ? "Somebody else changed the map a moment ago. Here is the newest plan; make your change again." : e.message; if (!DEMO && /somebody else/.test(e.message)) { S.draft = null; return live().then(paint); } paint(); }
  function saveDraft() {
    var d = S.draft; if (!d || !d.next || S.busy) return; S.busy = true; d.batch = d.batch || ST.uuid();   // the same id on a second tap, so it saves once
    var msg = "<b>Saved.</b> " + esc(d.title) + "." + (d.day > S.day ? ' It counts from ' + short(d.day) + '. <button class="link" data-a="day" data-d="' + d.day + '">Show that day</button>' : "");
    if (DEMO) { try { S.changes = TM.save(d.was, d.rows, { today: S.today, batch: d.batch, at: new Date().toISOString(), by: "You, in practice", note: d.note }); } catch (e) { return failed(e); } S.people = d.was.people; return keep().then(function () { done(msg); }, failed); }
    rpc("territory_save", { p_batch: d.batch, p_seen: S.seen, p_rows: d.rows, p_note: d.note || "" }).then(refresh).then(function () { done(msg); }, failed);
  }
  function undoIt(batch) {
    if (DEMO) { try { S.changes = TM.undo(state(), batch, { today: S.today, batch: ST.uuid(), at: new Date().toISOString(), by: "You, in practice" }); } catch (e) { return failed(e); } return keep().then(function () { done("<b>Undone.</b> The change stays in the history."); }); }
    rpc("territory_undo", { p_batch: ST.uuid(), p_seen: S.seen, p_undoes: batch }).then(refresh).then(function () { done("<b>Undone.</b> The change stays in the history."); }, failed);
  }
  function answer(key, value, decided) {
    if (DEMO) { S.answers = S.answers.concat([{ key: key, value: value, decided: decided, by: "You, in practice", at: new Date().toISOString() }]); return keep().then(paint); }
    rpc("territory_set_answer", { p_key: key, p_value: value, p_decided: decided }).then(refresh).then(function () { S.msg = ""; paint(); }, failed);
  }

  // ------------------------------------------------------------------ desk: results, history, questions
  var COLS = [["visits", "Visits"], ["talks", "Talks with a manager"], ["wanted", "Walkthroughs wanted"], ["booked", "Walkthroughs booked"], ["proposals", "Proposals sent"], ["signed", "Accounts signed"]];
  function deskResults() {
    var st = state(), r = TM.results(st, S.today), f = facts(st, later(S.today, start() || S.today)), n = function (x) { return '<td class="r">' + (x ? num(x) : '<span class="z">0</span>') + "</td>"; }, row = function (x) { return COLS.map(function (c) { return n(x[c[0]]); }).join(""); }, head = COLS.map(function (c) { return '<th class="r">' + c[1] + "</th>"; }).join("");
    var h = '<main class="pg"><h2>Results so far</h2><p class="lead">Counted from Walk Day, the VA\'s calls and Same-day proposal, through ' + longDate(S.today) + ". A visit counts for the person who made it and the area the office is in, also after the area changes hands.</p>";
    if (r.sample) h += '<div class="warn" style="margin-bottom:18px"><b>Sample visits.</b> These numbers are made up to show the page. None of them happened.</div>';
    else if (!r.all.visits) h += '<div class="fine" style="margin-bottom:18px"><b>No visits yet.</b> ' + (start() ? "The first ones come in on " + short(start()) + "." : "") + (DEMO ? ' <a href="?demo=1&tab=results&filled=1&today=2027-03-03">See the page with sample visits</a>' : "") + "</div>";
    if (!S.sdp) h += '<div class="warn" style="margin-bottom:18px"><b>Same-day proposal is not turned on yet,</b> so proposals and signed accounts stay at 0 here.</div>';
    h += '<div class="nums">' + COLS.map(function (c) { return "<div><b>" + num(r.all[c[0]]) + "</b>" + c[1].toLowerCase() + "</div>"; }).join("") + "</div>";
    h += '<h3>By person</h3><div class="scroll"><table class="t"><thead><tr><th>Person</th>' + head + '<th class="r">Offices left</th><th class="r">Days left</th></tr></thead><tbody>' + f.people.map(function (p) { return "<tr><td>" + badge(p.id, 1) + "<b>" + esc(p.name) + "</b>" + (p.sample ? ' <span class="tag sample">Sample</span>' : "") + (p.last && p.last < S.today ? ' <span class="small muted">left ' + short(p.last) + "</span>" : "") + "</td>" + row(r.people[p.id] || {}) + '<td class="r">' + num(p.offices) + '</td><td class="r">' + d1(p.days) + "</td></tr>"; }).join("") + (any(r.other) ? "<tr><td>Nobody visited first</td>" + row(r.other) + "<td></td><td></td></tr>" : "") + "</tbody></table></div>";
    h += '<h3>By area</h3><div class="scroll"><table class="t"><thead><tr><th></th><th>Area</th><th>With now</th>' + head + '<th class="r">Offices left</th><th class="r">Days left</th></tr></thead><tbody>' + f.areas.map(function (a) { return '<tr><td class="no">' + a.n + "</td><td><b>" + esc(a.name) + "</b></td><td>" + (a.who ? badge(a.who, 1) : "") + "</td>" + row(r.areas[a.id]) + '<td class="r">' + num(a.offices) + '</td><td class="r">' + (a.badge ? '<span class="z">0</span>' : d1(a.days)) + "</td></tr>"; }).join("") + (any(r.outside) ? "<tr><td></td><td>Outside the areas</td><td></td>" + row(r.outside) + "<td></td><td></td></tr>" : "") + '<tr class="sum"><td></td><td>All</td><td></td>' + row(r.all) + '<td class="r">' + num(sum(f.areas, "offices")) + '</td><td class="r">' + d1(sum(f.areas, "days")) + "</td></tr></tbody></table></div>";
    return h + '<p class="small muted" style="margin-top:14px">Days left by area are at 50 visits a day; by person they use that person\'s own number. Offices in downtown shared buildings are not in "offices left" while Walk Day leaves them out.</p></main>';
  }
  function any(x) { return COLS.some(function (c) { return x[c[0]]; }); }
  function lines(l) {   // one saved change, in words
    var out = [], to = {}; l.forEach(function (c) { if (c.kind === "join") out.push(who(c.who).name + " starts, " + c.perDay + " visits a day"); if (c.kind === "leave") out.push(who(c.who).name + "'s last day is " + short(C.addDays(c.from, -1))); if (c.kind === "office") out.push(((BYKEY[c.key] || {}).name || "One office") + " goes to " + who(c.to).name); if (c.kind === "area") (to[c.to] = to[c.to] || []).push(TM.area(TA, c.area).n); });
    Object.keys(to).forEach(function (w) { var n = to[w].filter(function (x, i) { return to[w].indexOf(x) === i; }).sort(function (a, b) { return a - b; }); out.push(who(w).name + (n.length === TA.areas.length ? " gets all " + n.length + " areas" : " gets area" + (n.length > 1 ? "s " : " ") + list(n))); }); return out;
  }
  function deskHistory() {
    var by = {}, ids = [], off = {}; S.changes.forEach(function (c) { if (c.kind === "undo") { off[c.undoes] = c; return; } if (!by[c.batch]) { by[c.batch] = []; ids.push(c.batch); } by[c.batch].push(c); });
    var h = '<main class="pg"><h2>History</h2><p class="lead">Every change ever saved, newest first. A change that has not started yet can be undone. After that, make a new change, so the results always show who had what.</p>' + (S.msg ? '<div class="warn" role="alert" style="margin-bottom:14px">' + esc(S.msg) + "</div>" : "");
    return h + (ids.length ? '<div class="log">' + ids.reverse().map(function (b) { var l = by[b], c = l[0], u = off[b], from = l.map(function (x) { return x.from; }).sort()[0]; return '<div class="' + (u ? "gone" : "") + '"><span><b>' + (from > S.today ? "From " : "Since ") + short(from) + '</b><br><span class="small muted">' + from.slice(0, 4) + "</span></span><span><ul>" + lines(l).map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + '</ul><span class="small muted">Saved ' + (c.at ? short(localDay(c.at)) : "") + (c.by ? " by " + esc(c.by) : "") + (c.note ? ". " + esc(c.note) : "") + "</span></span><span>" + (u ? '<span class="tag">Undone ' + short(u.at ? localDay(u.at) : u.from) + "</span>" : from > S.today && S.edit ? '<button class="btn" data-a="undo" data-b="' + esc(b) + '">Undo</button>' : '<span class="tag ok">In force</span>') + "</span></div>"; }).join("") + "</div>" : '<div class="card">Nothing saved yet.</div>') + "</main>";
  }
  function held(st, day, hold) { var b = TM.book(Object.assign({}, st, { settings: Object.assign({}, st.settings, { hold: hold }) })); return Object.keys(b.last).filter(function (k) { return TM.followUp(b, k, day); }).length; }
  function deskAsks() {
    var a = TM.answers(S.answers), st = state(), h = '<main class="pg"><h2>Questions for Jack</h2><p class="lead">The map runs on these starting answers until Jack decides. Change one and the numbers change with it.</p>' + (S.msg ? '<div class="warn" role="alert" style="margin-bottom:14px">' + esc(S.msg) + "</div>" : "");
    TM.ASKS.forEach(function (q_) {
      var x = a[q_.key], down = q_.key === "downtown", v = down ? (S.settings.skipDowntown === false ? 1 : 0) : x.value;
      h += '<section class="ask"><div class="hd2"><b>' + esc(q_.ask) + "</b>" + (x.decided ? '<span class="tag ok">Decided' + (x.at ? " " + short(localDay(x.at)) : "") + "</span>" : '<span class="tag hold">Jack has not decided</span>') + '</div><div class="chips">' + q_.options.map(function (o) { return '<button data-a="ans" data-k="' + q_.key + '" data-v="' + o[0] + '" class="' + (v === o[0] ? "on" : "") + '" aria-pressed="' + (v === o[0]) + '"' + (down || !S.edit ? " disabled" : "") + ">" + esc(o[1]) + (o[0] === q_.start ? " (suggested)" : "") + "</button>"; }).join("") + "</div>";
      if (down) h += '<p class="small muted" style="margin:10px 0 0">Walk Day owns this one, so routes and this map always agree. <a href="walk-day.html' + (DEMO ? "?demo=1&view=desk" : "") + '">Change it in Walk Day</a>, under Build the day.</p>';
      if (q_.key === "hold") h += '<p class="small muted" style="margin:10px 0 0">On ' + short(S.day) + ", " + plural(held(st, S.day, v), "office") + (held(st, S.day, v) === 1 ? " is" : " are") + ' held this way. "Come back" and "walkthrough wanted" always stay until a manager moves them.</p>';
      if (q_.key === "marketers" && start()) h += compare();
      if (S.edit && !x.decided) h += '<button class="link small" data-a="decided" data-k="' + q_.key + '" data-v="' + v + '" style="margin-top:6px">Jack decided: keep this answer</button>';
      h += "</section>";
    }); return h + "</main>";
  }
  function compare() {
    var day = later(S.sFrom, floor());
    return '<div class="scroll"><table class="ba"><thead><tr><th>Sample plans, ' + S.sPer + " visits a day each, from " + short(day) + '</th><th class="r">Emily\'s days left</th><th class="r">Marketers\' days left</th><th class="r">The list ends</th></tr></thead><tbody>' + [0, 1, 2, 3].map(function (n) { var f = facts(samplePlan(n), day), p = f.people.filter(function (x) { return x.working; }), e = p.filter(function (x) { return !x.sample; }), m = p.filter(function (x) { return x.sample; }).map(function (x) { return x.days; }).sort(function (x, y) { return x - y; }); return "<tr><td><b>" + (n ? plural(n, "marketer") + " added" : inUse()) + '</b></td><td class="r">' + (e[0] ? d1(e[0].days) : "") + '</td><td class="r">' + (m.length ? d1(m[0]) + (m.length > 1 ? " to " + d1(m[m.length - 1]) : "") : "") + '</td><td class="r">' + (f.last ? short(f.last) : "not known") + "</td></tr>"; }).join("") + "</tbody></table></div>";
  }

  // ------------------------------------------------------------------ phone: one walker, only their own areas
  function phone() {
    var st = S.mode ? samplePlan(S.mode) : state(), p = TM.people(st, S.day).filter(function (x) { return x.id === S.me; })[0], top = function (h1, line) { return '<main id="walk"><header class="top"><div class="row"><span>' + esc(p ? p.name : "Territory Map") + "</span><span>" + C.shortDate(p ? day : S.day) + "</span></div><h1>" + h1 + "</h1><p>" + line + "</p></header>"; }, day = p ? later(S.day, p.from) : S.day;
    if (!p) return top("No areas yet", "Your manager gives you your areas here.") + "</main>";
    var f = facts(st, day), me = f.people.filter(function (x) { return x.id === S.me; })[0], mine = f.areas.filter(function (a) { return a.who === S.me && me.working; }), h;
    if (!mine.length) return top("No areas right now", p.last && p.last < day ? "Your last day was " + short(p.last) + "." : "Your manager gives you your areas here.") + "</main>";
    h = top(mine.length === TA.areas.length ? "You have all " + mine.length + " areas" : "Your " + (mine.length === 1 ? "area" : plural(mine.length, "area")), (p.from > S.today && p.from >= day ? "From " + longDate(p.from) + ". " : "") + plural(me.offices, "office") + " left, about " + plural(Math.max(1, Math.round(me.days)), "day") + " of work.");
    var xs = [], ys = []; mine.forEach(function (a) { (a.id === "dt" ? [[X(-93.29), Y(44.99)], [X(-93.25), Y(44.965)]] : shapes()[a.id]).forEach(function (c) { xs.push(c[0]); ys.push(c[1]); }); });
    var x0 = Math.min.apply(0, xs) - 14, x1 = Math.max.apply(0, xs) + 14, y0 = Math.min.apply(0, ys) - 14, y1 = Math.max.apply(0, ys) + 14, w = x1 - x0, hh = y1 - y0, r = 390 / 330; if (w / hh < r) { x0 -= (hh * r - w) / 2; w = hh * r; } else { y0 -= (w / r - hh) / 2; hh = w / r; }
    h += '<div class="mini">' + mapSvg(f, { only: S.me, box: [x0.toFixed(0), y0.toFixed(0), w.toFixed(0), hh.toFixed(0)], u: Math.max(0.5, w / 400) }) + "</div>";
    h += '<section class="sec"><div class="box">' + mine.map(function (a) { return "<div>" + badgeNo(a) + "<div><b>" + esc(a.name) + '</b><span class="small muted">' + (a.badge ? "Downtown shared buildings are left out. Most need a badge." : a.offices ? plural(a.offices, "office") + " left" : "Every office here is visited. Nice work.") + '</span></div><span class="q">' + (a.badge ? "" : d1(a.days) + "<span>days</span>") + "</span></div>"; }).join("") + "</div></section>";
    var b = TM.book(st), own = {}; mine.forEach(function (a) { own[a.id] = 1; }); var fol = Object.keys(b.last).filter(function (k) { var p_ = BYKEY[k] || { key: k, building: k.split("|").slice(0, 2).join("|") }, o = TM.ownerOf(st, p_, day); return o.who === S.me && o.why !== "area" && !own[TM.areaOf(TA, p_)]; });
    if (fol.length) h += '<section class="sec"><h2>Still yours</h2><p class="small muted" style="margin:0 0 10px">Outside your areas, and yours while the follow-up is open.</p><div class="box">' + fol.slice(0, 12).map(function (k) { var v = b.last[k][b.last[k].length - 1]; return "<div><div><b>" + esc((BYKEY[k] || v).name) + '</b><span class="small muted">' + esc(C.outcomeLabel(v.outcome, v.channel)) + ", " + short(v.day) + "</span></div></div>"; }).join("") + "</div>" + (fol.length > 12 ? '<p class="small muted">And ' + (fol.length - 12) + " more.</p>" : "") + "</section>";
    var next = ""; TM.live(st.changes).map(function (c) { return c.from; }).filter(function (d, i, l) { return d > day && l.indexOf(d) === i; }).sort().forEach(function (d) { var was = f.areas.filter(function (a) { return TM.areaOwner(b, a.id, C.addDays(d, -1)) === S.me; }).map(function (a) { return a.id; }), is = TA.areas.filter(function (a) { return TM.areaOwner(b, a.id, d) === S.me; }).map(function (a) { return a.id; }), plus = is.filter(function (x) { return was.indexOf(x) < 0; }), less = was.filter(function (x) { return is.indexOf(x) < 0; }), nm = function (l) { return l.map(function (id) { return esc(TM.area(TA, id).name); }).join("; "); }; if (plus.length || less.length) next += "<div><div><b>From " + short(d) + "</b>" + (plus.length ? '<span class="small">You also get: ' + nm(plus) + ".</span> " : "") + (less.length ? '<span class="small">A teammate takes over: ' + nm(less) + ".</span>" : "") + "</div></div>"; });
    if (next) h += '<section class="sec"><h2>Coming up</h2><div class="box">' + next + "</div></section>";
    return h + '<div class="foot"><a class="btn go big" href="walk-day.html' + (DEMO ? "?demo=1&view=walk" : "?view=walk") + '">Open today\'s route</a></div></main>';
  }
  function badgeNo(a) { return '<span class="bd" style="background:' + look(a.who).c + '">' + a.n + "</span>"; }

  // ------------------------------------------------------------------ draw + act
  var TABS = [["map", "Map"], ["results", "Results"], ["history", "History"], ["asks", "Questions for Jack"]];
  function paint() {
    var a = $("app"), h = DEMO ? '<div class="bar1">Practice copy. Real public businesses. Saved in this browser only, and nothing is sent.</div>' : "", y = scrollY, on = document.activeElement && document.activeElement.id;
    if (S.need === "signin") { a.innerHTML = '<form class="signin" data-f="signin"><h1 style="font-size:36px;color:var(--blue);margin-bottom:8px">Territory Map</h1><p class="muted">Sign in with your work phone and PIN.</p><label>Phone<input type="tel" name="phone" autocomplete="username" required></label><label>PIN<input type="password" name="pin" inputmode="numeric" autocomplete="current-password" required></label><p style="color:var(--hold)">' + esc(S.msg) + '</p><button class="btn go big">Sign in</button></form>'; return; }
    if (S.need === "off") { a.innerHTML = '<div class="signin"><h1 style="font-size:36px;color:var(--blue)">Territory Map</h1><p>' + esc(S.msg) + '</p><a class="btn go big" href="?demo=1">Open the practice copy</a></div>'; return; }
    if (S.view === "walk") { a.innerHTML = h + phone(); return; }
    var n = TM.ASKS.filter(function (x) { return !TM.answers(S.answers)[x.key].decided; }).length;
    h += '<header class="dtop"><h1>Territory Map</h1><nav class="tabs">' + TABS.map(function (t) { return '<button data-a="tab" data-t="' + t[0] + '" class="' + (S.tab === t[0] ? "on" : "") + '">' + t[1] + (t[0] === "asks" && n ? "<i>" + n + "</i>" : "") + "</button>"; }).join("") + '</nav><a href="walk-day.html' + (DEMO ? "?demo=1&view=desk" : "?view=desk") + '">Walk Day</a><a href="' + (DEMO ? "?demo=1&view=walk" : "?view=walk") + '">Phone view</a></header>';
    if (!S.enabled) h += '<div class="warn" style="margin:14px 28px 0"><b>Territory Map is off.</b> You can look around. Saving starts once Jack turns it on, and until then Walk Day keeps one shared list.</div>';
    if (!S.loaded && S.edit) h += '<div class="warn" style="margin:14px 28px 0"><b>The areas are not on the server yet.</b> <button class="link" data-a="loadmap">Load the ' + TA.areas.length + " areas</button></div>";
    if (S.tab === "map" && !start()) h += '<div class="two"><div class="mapbox">' + mapSvg(S.draft && S.draft.next ? facts(S.draft.next, S.draft.day) : blank()) + '</div><div class="side">' + (S.msg ? '<div class="warn">' + esc(S.msg) + "</div>" : "") + (S.draft ? preview() : S.edit && S.enabled && S.loaded ? (S.panel = "first", panel(state(), blank(), S.day)) : '<div class="card">No plan yet.</div>') + "</div></div>";
    else h += ({ results: deskResults, history: deskHistory, asks: deskAsks }[S.tab] || deskMap)();
    a.innerHTML = h; scrollTo(0, y); if (on && $(on)) { $(on).focus(); if (on === "find") $(on).setSelectionRange(99, 99); }
  }
  function blank() { return { areas: TA.areas.map(function (a) { return { id: a.id, n: a.n, name: a.name, badge: a.badge, total: 0, offices: 0, days: 0, places: [], who: null }; }), people: [], warn: [] }; }
  function act(b) {
    var d = b.dataset, a = d.a; if (a !== "save") { S.msg = ""; if (a !== "day") S.ok = ""; }
    if (a === "tab") { S.tab = d.t; S.draft = S.panel = S.sel = null; scrollTo(0, 0); }
    if (a === "mode") { S.mode = +d.n; S.panel = S.sel = null; if (S.mode) S.day = later(S.sFrom, floor()); }
    if (a === "day") { S.day = later(d.d, floor()); S.tab = "map"; S.panel = S.sel = null; }
    if (a === "area") { if (S.draft) { if (S.draft.kind === "join") swap(d.id); paint(); return; } S.sel = S.sel === d.id && S.panel === "area" ? null : d.id; S.panel = S.sel ? "area" : null; }
    if (a === "panel") { S.panel = d.p; S.sel = null; }
    if (a === "office") { S.panel = "office"; S.office_ = d.k; S.sel = null; }
    if (a === "shut") { S.draft = S.panel = S.sel = null; }
    if (a === "swap") swap(d.id);
    if (a === "save") { saveDraft(); return; }
    if (a === "undo") { undoIt(d.b); return; }
    if (a === "ans") { answer(d.k, +d.v, false); return; }
    if (a === "decided") { answer(d.k, +d.v, true); return; }
    if (a === "keepsample") { var s = samplePlan(S.mode), day = later(S.sFrom, floor()), ppl = {}; s.sampleRows.forEach(function (r) { if (r.kind === "join") ppl[r.who] = s.people[r.who]; }); S.mode = 0; look2({ kind: "sample", title: list(Object.keys(ppl).map(function (k) { return ppl[k].name; })) + (Object.keys(ppl).length > 1 ? " start " : " starts ") + short(day), day: day, rows: s.sampleRows, person: ppl }); }
    if (a === "loadmap") { rpc("territory_load_map", { p_map: { areas: TA.areas, buildings: TA.buildings } }).then(live).then(paint, failed); return; }
    paint();
  }
  function swap(id) {
    var d = S.draft, j = d.rows[0]; if (d.rows.some(function (r) { return r.area === id; })) d.rows = d.rows.filter(function (r) { return r.area !== id; }); else d.rows = d.rows.concat([{ kind: "area", area: id, to: j.who, from: d.day }]); grab(); look2(d);
  }
  function grab() { if (S.draft && $("note")) S.draft.note = $("note").value; }
  document.addEventListener("click", function (ev) { var b = ev.target.closest("[data-a]"); if (b && !b.disabled) { grab(); act(b); } });
  document.addEventListener("keydown", function (ev) { var b = ev.target.closest && ev.target.closest(".shape"); if (b && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); act(b); } if (ev.key === "Escape" && (S.draft || S.panel)) { S.draft = S.panel = S.sel = null; paint(); } });
  document.addEventListener("input", function (ev) { if (ev.target.id === "find") { S.find = ev.target.value; $("hits").innerHTML = hits(shown(), onDay()); } });
  document.addEventListener("change", function (ev) {
    var t = ev.target; if (t.id === "m-day" && t.value) { S.day = later(t.value, floor()); paint(); }
    if (t.id === "s-from" && t.value) { S.sFrom = S.day = later(t.value, floor()); paint(); } if (t.id === "s-per") { S.sPer = Math.max(1, Math.min(80, +t.value || 40)); paint(); }
    if (t.dataset.heir) { grab(); S.draft.rows[+t.dataset.heir].to = t.value; look2(S.draft); paint(); }
  });
  document.addEventListener("submit", function (ev) {
    ev.preventDefault(); var f = ev.target, e = f.elements, k = f.dataset.f, per = e.per ? Math.max(1, Math.min(80, +e.per.value || 40)) : 0;
    if (k === "signin") { var n = e.phone.value.replace(/\D/g, ""); if (n.length === 10) n = "1" + n; sb.auth.signInWithPassword({ email: n + "@staff.franchise-os.local", password: "pin-" + e.pin.value }).then(function (r) { S.msg = r.error ? /fetch|network/i.test(r.error.message) ? "No signal. Try again when you have some." : "That phone and PIN did not match. Try once more." : ""; return r.error ? null : live().then(ready); }).then(paint); return; }
    if (k === "first") look2({ kind: "first", title: who(e.who.value).name + " starts with every area", day: e.from.value, rows: firstPlan(e.who.value, e.from.value, per), person: named(e.who.value) });
    if (k === "join") { var id = DEMO ? nextSample().id : e.who.value, ppl = DEMO ? {} : named(id); if (DEMO) ppl[id] = { name: e.name.value.trim() || nextSample().name, sample: true }; var s = Object.assign(state(), { people: Object.assign({}, S.people, ppl) }); look2({ kind: "join", title: ppl[id].name + " starts " + short(e.from.value), day: e.from.value, rows: TM.suggestJoin(s, POOL, [{ who: id, perDay: per }], e.from.value, P.base, S.today), person: ppl }); }
    if (k === "leave") { var rows = TM.suggestLeave(state(), POOL, e.who.value, e.last.value, P.base, S.today); look2({ kind: "leave", who: e.who.value, title: who(e.who.value).name + "'s last day is " + short(e.last.value), day: C.addDays(e.last.value, 1), rows: rows }); }
    if (k === "area") look2({ kind: "area", title: "Area " + TM.area(TA, S.sel).n + " goes to " + who(e.to.value).name + " from " + short(e.from.value), day: e.from.value, rows: [{ kind: "area", area: S.sel, to: e.to.value, from: e.from.value }] });
    if (k === "office") look2({ kind: "office", title: BYKEY[S.office_].name + " goes to " + who(e.to.value).name + " from " + short(e.from.value), day: e.from.value, rows: [{ kind: "office", key: S.office_, to: e.to.value, from: e.from.value }] });
    S.panel = null; paint();
  });
  function named(id) { var o = {}; S.team.forEach(function (p) { if (p.id === id) o[id] = { name: p.name }; }); return o; }
  function ready() { S.day = later(q.get("on") || (S.mode ? S.sFrom : ""), floor()); Object.keys(S.people).forEach(look); if (q.get("area")) { S.sel = q.get("area"); S.panel = "area"; } if (q.get("panel")) S.panel = q.get("panel"); }
  (DEMO ? demo() : live()).then(function () { if (!S.need) ready(); paint(); });
})();
