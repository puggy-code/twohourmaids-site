/* VA Desk rules (pure, tested in src/lib/__tests__/vaDesk.test.ts). Module va-desk. Owner: Jack (built by Claude 2026-12-22, channel-apps-1222).
   One person's marketing day, in one fixed order: replies, follow-up calls, LinkedIn by hand, mail, listings, ads, partners.
     mergeOffices()  Radar and Walk Day each know some of the same offices; here an office exists once, with every note and every call already made
     callList()      which offices are due a call today, best first, dealt to the callers so no office is on two lists
     workload()      how many callers the coming weeks need as Emily (sales) builds up to 50 visits a day
     buildDay()      every section with its tasks, what is done and what waits
     mirror()        the rows Walk Day and Radar need so their own lists agree (their functions, never their tables)
   Nothing here dials, sends, posts, reads a clock or touches the network. */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(); else root.VaDesk = make(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ------------------------------------------------------------------ dates: plain YYYY-MM-DD; same holidays as Walk Day, which sets the visit dates
  const HOLIDAYS = { "2026-12-25": "Christmas", "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King Jr. Day", "2027-02-15": "Presidents Day", "2027-05-31": "Memorial Day", "2027-06-18": "Juneteenth (observed)", "2027-07-05": "Independence Day (observed)", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving", "2027-11-26": "Day after Thanksgiving", "2027-12-24": "Christmas Eve" };
  const dt = s => new Date(s + "T12:00:00Z"), iso = d => d.toISOString().slice(0, 10);
  const add = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const diff = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
  const isWork = s => { const w = dt(s).getUTCDay(); return w > 0 && w < 6 && !HOLIDAYS[s]; };
  const workOn = s => { while (!isWork(s)) s = add(s, 1); return s; };
  const workAfter = (s, n) => { while (n > 0) { s = add(s, 1); if (isWork(s)) n--; } return s; };
  const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], WDL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MOL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const short = s => { const d = dt(s); return `${WD[d.getUTCDay()]} ${MO[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const long = s => { const d = dt(s); return `${WDL[d.getUTCDay()]}, ${MOL[d.getUTCMonth()]} ${d.getUTCDate()}`; };
  const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s || "") && iso(dt(s)) === s;

  // ------------------------------------------------------------------ settings. guess = a starting number nobody has measured yet
  // rule "three" (Jack, 2026-12-22): every visited office gets all three calls, and callers are added. "smart" is the lighter option.
  const DEFAULTS = { rule: "three", letGo: 14, linkedin: 10, listings: 2, partners: 5, minCall: 4, met: 25,
    callers: [{ id: "va", name: "", cap: 40, desk: true }],
    ramp: [{ from: "2027-01-15", visits: 15 }, { from: "2027-01-25", visits: 25 }, { from: "2027-02-01", visits: 35 }, { from: "2027-02-08", visits: 50 }] };
  const CAP = [5, 200], LIMITS = { letGo: [5, 60], linkedin: [0, 10], listings: [0, 10], partners: [0, 20], minCall: [1, 15], met: [0, 100] };
  function settings(s) {
    const o = Object.assign({}, DEFAULTS, s || {});
    Object.keys(LIMITS).forEach(k => { const n = Math.round(Number(o[k])); o[k] = Number.isFinite(n) ? Math.max(LIMITS[k][0], Math.min(LIMITS[k][1], n)) : DEFAULTS[k]; });
    if (o.rule !== "smart") o.rule = "three";
    const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; }, ids = {};
    o.callers = (Array.isArray(o.callers) ? o.callers : []).filter(c => c && c.id && !ids[c.id] && (ids[c.id] = 1)).slice(0, 12).map(c => ({ id: String(c.id), name: String(c.name || "").slice(0, 40), cap: num(c.cap, CAP[0], CAP[1], 40), desk: !!c.desk, away: isDay(c.away) ? c.away : "" }));
    if (!o.callers.length) o.callers = DEFAULTS.callers.map(c => Object.assign({}, c));
    if (!o.callers.some(c => c.desk)) o.callers[0].desk = true;   // somebody always has the rest of the day: replies, mail and the lists
    o.ramp = (Array.isArray(o.ramp) ? o.ramp : []).filter(x => x && isDay(x.from)).map(x => ({ from: x.from, visits: num(x.visits, 0, 200, 0) })).sort((a, b) => a.from < b.from ? -1 : 1);
    if (!o.ramp.length) o.ramp = DEFAULTS.ramp.slice();
    return o;
  }
  const callerName = (c, i) => c.name || (i ? "Caller " + (i + 1) : "VA");
  const visitsOn = (s, day) => { let n = 0; s.ramp.forEach(x => { if (x.from <= day) n = x.visits; }); return n; };

  const SECTIONS = [
    { key: "replies", name: "Replies", one: "reply", many: "replies", mins: 4, why: "Somebody is waiting on us." },
    { key: "calls", name: "Follow-up calls", one: "call", many: "calls", mins: 4, why: "Best between 10 and 3, Tuesday to Thursday." },
    { key: "linkedin", name: "LinkedIn, by hand", one: "invite", many: "invites", mins: 2, why: "Ten a day at most. One at a time, never a tool." },
    { key: "mail", name: "Mail batches", one: "batch", many: "batches", mins: 20, why: "Cards have to leave on their day to land before the visit." },
    { key: "listings", name: "Listings to fix", one: "listing", many: "listings", mins: 10, why: "Two a day keeps every public page right." },
    { key: "ads", name: "Ad deadlines", one: "ad", many: "ads", mins: 8, why: "Papers close early. A missed day costs an issue." },
    { key: "partners", name: "Partner check-ins", one: "partner", many: "partners", mins: 5, why: "A short hello keeps the cards out." }
  ];

  // ------------------------------------------------------------------ one office, one row
  const DROP = /\b(the|inc|llc|pllc|ltd|co|company|corp|corporation|pa|pc|of|and|group|office|suite)\b|&/g;
  const nameKey = s => String(s || "").toLowerCase().replace(/[.,'’]/g, "").replace(DROP, " ").replace(/[^a-z0-9]+/g, " ").trim();
  const digits = s => { const d = String(s || "").replace(/\D/g, "").slice(-10); return d.length === 10 ? d : ""; };
  const STREET = { avenue: "ave", street: "st", road: "rd", drive: "dr", lane: "ln", boulevard: "blvd", parkway: "pkwy", highway: "hwy", court: "ct", place: "pl", circle: "cir", trail: "trl", terrace: "ter", north: "n", south: "s", east: "e", west: "w", northeast: "ne", northwest: "nw", southeast: "se", southwest: "sw" };
  const SUITE = /(?:\b(?:suite|ste|unit|fl|floor|rm|room)\b\.?\s*#?\s*|#\s*)([\w-]+)/i;
  const suiteKey = (suite, addr) => { const m = SUITE.exec(suite || "") || SUITE.exec(addr || ""); return (m ? m[1] : String(suite || "").replace(/[^\w-]/g, "")).toLowerCase(); };
  const streetKey = a => String(a || "").split(",")[0].replace(SUITE, " ").toLowerCase().replace(/\./g, "").replace(/[a-z]+/g, w => STREET[w] || w).replace(/[^a-z0-9]+/g, " ").trim();
  const cityKey = c => String(c || "").toLowerCase().replace(/\bsaint\b/g, "st").replace(/[^a-z]+/g, " ").trim();
  const blankName = s => !nameKey(s) || /^(ste|suite|#)?\s*\d*\w?$/.test(nameKey(s));
  function sameName(a, b) {
    if (blankName(a) || blankName(b)) return true;
    const x = nameKey(a), y = nameKey(b); if (x === y || x.startsWith(y + " ") || y.startsWith(x + " ")) return true;
    const own = n => n.split(" ").filter(w => w.length > 2 && !COMMON.has(w)), A = own(x), B = own(y), few = A.length < B.length ? A : B, more = few === A ? B : A;
    return few.length >= 2 && few.every(w => more.includes(w));                       // two law firms on one floor share "law firm", not a name
  }
  // Words that say the trade or the town. They never make two names the same office.
  const COMMON = new Set("law firm legal attorney attorneys dental dentistry dentist orthodontics clinic clinics medical medicine health healthcare wellness chiropractic chiropractor therapy physical counseling psychology mental family care primary center centre services service solutions consulting insurance agency financial advisors wealth management investments investment capital partners associates professionals accounting tax mortgage title real estate realty properties property holdings enterprises international technologies systems design studio child childcare school academy church minnesota midwest northeast northwest southeast southwest north south east west minneapolis paul saint louis park bloomington plymouth edina minnetonka hopkins eagan burnsville wayzata golden valley eden prairie maple grove brooklyn woodbury richfield roseville twin cities".split(" "));
  function sameOffice(a, b) {
    if (a.key === b.key) return true;
    if ((a.ids || []).some(x => (b.ids || []).includes(x))) return true;
    const sa = streetKey(a.street), here = sa && sa === streetKey(b.street) && cityKey(a.city) === cityKey(b.city);
    const ua = suiteKey(a.suite, a.street), ub = suiteKey(b.suite, b.street), pa = digits(a.phone), phone = pa && pa === digits(b.phone);
    if (here && ua && ub) return ua === ub ? sameName(a.name, b.name) || !!phone : false;       // next-door suites are never merged, even on a shared main line
    if (here) return !!phone || (!blankName(a.name) && !blankName(b.name) && sameName(a.name, b.name));
    return !!phone && !blankName(a.name) && nameKey(a.name) === nameKey(b.name) && (!sa || !streetKey(b.street));   // same chain, two addresses: two offices
  }
  const MET = { met_manager: 1, walkthrough: 1 };
  /* records: one per office per source. {src, key, ids, name, street, suite, city, phone, kind, visited, outcome, contact, note, by, warm, stop, stopWhy, calls:[{day, step, result}], linkedin, sample} */
  function mergeOffices(records) {
    const idx = {}, groups = [];
    records.forEach(r => {   // only records sharing a street, a phone or an id are ever compared
      const ks = ["k" + r.key].concat((r.ids || []).map(i => "i" + i), streetKey(r.street) ? "s" + streetKey(r.street) + "|" + cityKey(r.city) : [], digits(r.phone) ? "p" + digits(r.phone) : []);
      const u = suiteKey(r.suite, r.street), fits = (g, s) => !s || !g.suite || g.suite === s || g.rows.some(x => x.key === r.key);   // one office never spans two suites
      const hits = []; ks.forEach(k => (idx[k] || []).forEach(g => { while (g.into) g = g.into; if (!hits.includes(g) && fits(g, u) && g.rows.some(x => sameOffice(x, r))) hits.push(g); }));
      let g = hits[0]; if (!g) { g = { rows: [], suite: "" }; groups.push(g); }
      g.suite = g.suite || u; hits.slice(1).filter(h => fits(g, h.suite)).forEach(h => { g.suite = g.suite || h.suite; g.rows.push(...h.rows); h.into = g; h.rows = []; });
      g.rows.push(r); ks.forEach(k => (idx[k] = idx[k] || []).push(g));
    });
    return groups.filter(g => !g.into).map(g => join(g.rows));
  }
  function join(rows) {
    const pick = (k, ok) => { const r = rows.slice().sort((a, b) => (a.src === "walk" ? 0 : 1) - (b.src === "walk" ? 0 : 1) || ((b.visited || "") > (a.visited || "") ? 1 : -1)).find(x => x[k] && (!ok || ok(x[k]))); return r ? r[k] : ""; };
    const visits = rows.filter(r => r.visited).sort((a, b) => a.visited < b.visited ? 1 : -1), last = visits[0] || {};
    const notes = []; rows.forEach(r => { if (r.note && !notes.some(n => n.text === r.note)) notes.push({ text: r.note, by: r.by || "", on: r.visited || r.on || "", src: r.src }); });
    const stop = rows.find(r => r.stop === "do_not_contact") || rows.find(r => r.stop);
    const also = []; rows.forEach(r => { if (!blankName(r.name) && !also.concat(pick("name", n => !blankName(n))).some(n => sameName(n, r.name))) also.push(r.name); });
    return { also, key: (rows.find(r => r.src === "walk") || rows[0]).key, keys: [...new Set(rows.map(r => r.key))], ids: [...new Set(rows.flatMap(r => r.ids || []))], walk: rows.filter(r => r.src === "walk").map(r => ({ key: r.key, visited: r.visited })), radar: rows.find(r => r.src === "radar") || null,
      name: pick("name", n => !blankName(n)) || pick("name") || "Office", street: pick("street"), suite: pick("suite"), city: pick("city"), phone: pick("phone"), kind: pick("kind") || "office", contact: pick("contact"), role: pick("role"),
      by: last.by || pick("by"), visited: last.visited || "", outcome: (rows.find(r => r.visited === last.visited && MET[r.outcome]) || rows.find(r => r.outcome === "come_back" && r.visited === last.visited) || last).outcome || "", met: rows.some(r => MET[r.outcome] || r.contact), warm: rows.some(r => r.warm),
      notes, note: notes.length ? notes[0].text : "", stop: stop ? stop.stop : "", srcs: [...new Set(rows.map(r => r.src))], merged: rows.length > 1, calls: rows.flatMap(r => (r.calls || []).map(c => Object.assign({ src: r.src }, c))), linkedin: rows.some(r => r.linkedin), liDays: rows.map(r => r.linkedin).filter(Boolean), dense: Math.max(0, ...rows.map(r => r.dense || 0)), sample: rows.some(r => r.sample) };
  }

  // ------------------------------------------------------------------ what people tapped (append-only; an undo is one more row)
  const live = log => { const gone = new Set((log || []).filter(e => e.kind === "undo").map(e => e.undoes)); return (log || []).filter(e => e.kind !== "undo" && !gone.has(e.id)); };
  const ENDS = { booked: "walkthrough booked", said_no: "said no", do_not_contact: "do not contact", replied: "replied" };

  // ------------------------------------------------------------------ calls. Days after the visit: 7-touch days 38, 40 and 43, less the visit on day 21
  const CALLS = [{ step: "call2", after: 17 }, { step: "call3", after: 19 }, { step: "call4", after: 22 }];
  const threeCalls = (o, rule) => rule === "three" || o.met || !!o.note || o.warm;
  function callState(o, log, today, set) {
    const mine = log.filter(e => e.sec === "calls" && o.keys.includes(e.office)).sort((a, b) => a.at < b.at ? -1 : 1), done = {}, days = {};
    let caller = "", end = o.stop, tries = 0, vm = false, lastDay = "", back = null, talked = false;
    const take = (step, day, result) => { if (step) done[step] = 1; if (day) { days[day] = 1; if (day > lastDay) lastDay = day; } tries++; if (result === "voicemail") vm = true; if (result === "talked" || result === "done") talked = true; if (ENDS[result]) end = end || result; };
    mine.forEach(e => { caller = e.caller || caller; take(e.result === "callback" ? "" : e.step, e.day, e.result); back = e.result === "callback" ? { on: e.until, note: e.note } : null; });
    const seen = new Set(mine.map(e => e.step));
    o.calls.filter(c => c.src === "walk" && !seen.has(c.step)).forEach(c => take(c.step, c.day, c.result));
    o.calls.filter(c => c.src === "radar" && !days[c.day]).sort((a, b) => a.day < b.day ? -1 : 1).forEach(c => { const s = CALLS.find(x => !done[x.step]); take(s && s.step, c.day, c.result); });
    const base = { tries, vm, talked, lastDay, end, caller }, n3 = threeCalls(o, set.rule), steps = n3 ? CALLS : CALLS.slice(0, 1);
    if (end || !o.visited || o.outcome === "come_back") return Object.assign(base, { step: "" });
    const after = d => lastDay && d <= lastDay ? workAfter(lastDay, 1) : d;
    if (back) return Object.assign(base, { step: "callback", kind: "callback", due: workOn(back.on), n: tries + 1, of: steps.length, promise: back.note });
    if (o.outcome === "walkthrough") return Object.assign(base, { step: "set_walkthrough", kind: "walkthrough", due: after(workOn(add(o.visited, 1))), n: tries + 1, of: 0 });
    const i = steps.findIndex(s => !done[s.step]); if (i < 0) return Object.assign(base, { step: "" });
    return Object.assign(base, { step: steps[i].step, kind: "call", due: after(workOn(add(o.visited, steps[i].after))), n: i + 1, of: steps.length });
  }
  function rankCall(o, st, today) {   // points, each with the reason shown to the VA
    const why = [], p = (n, t) => { why.push({ n, t }); return n; }; let s = 0;
    if (st.kind === "walkthrough") s += p(1000, `Asked ${o.by || "us"} for a walkthrough`);
    if (st.kind === "callback") s += p(900, "You promised a call back");
    if (o.outcome === "met_manager" || o.contact) s += p(60, o.contact ? `${o.by || "We"} met ${o.contact}` : `${o.by || "We"} met the manager`);
    if (o.note) s += p(30, "Has a note from the visit");
    if (o.warm) s += p(35, "Showed interest before");
    if (/clinic|medical|childcare/.test(o.kind)) s += p(8, "Clinics and child care need steady cleaning");
    if (o.dense >= 5) s += p(6, `${o.dense} offices in the building`);
    if (st.n > 1 && st.kind === "call") s += p(-10 * (st.n - 1), `Call ${st.n}: a first call elsewhere comes first`);
    const wait = Math.max(0, diff(st.due, today)); if (wait) s += p(Math.min(10, wait), `Due ${short(st.due)}`);
    return { score: s, why };
  }
  const firstWord = s => String(s || "").trim().split(/\s+/)[0] || "";
  /* The day's calls are dealt once, from how things stood this morning, so a tap by one caller never moves an office onto somebody else's list.
     Best first, each to the caller who already knows that office, or else to whoever has the fewest. Nobody is dealt more than their limit.
     prior = what was dealt earlier today {office: caller}. Those stay put when a caller joins; only a caller marked away gives theirs up. */
  function deal(due, callers, home, today, prior) {
    const lists = {}, here = callers.filter(c => c.away !== today); here.forEach((c, i) => { lists[c.id] = { caller: c, rows: [], room: Math.max(0, c.cap - (c.desk && c === here.find(x => x.desk) ? home || 0 : 0)) }; });
    const waiting = [], held = {}, at = x => prior && x.o.keys.map(k => prior[k]).find(Boolean);
    Object.keys(prior || {}).forEach(k => { const l = lists[prior[k]]; if (l) { held[prior[k]] = (held[prior[k]] || 0) + 1; } });
    Object.keys(lists).forEach(k => { lists[k].room = Math.max(0, lists[k].room - (held[k] || 0)); });
    due.forEach(x => {
      if (lists[at(x)]) return;
      const own = lists[x.st.caller], promise = x.st.kind === "callback" && own;
      const to = own && (promise || own.rows.length < own.room) ? own : Object.values(lists).filter(l => l.rows.length < l.room).sort((a, b) => a.rows.length - b.rows.length)[0];
      if (to) to.rows.push(x); else waiting.push(x);
    });
    return { lists, waiting };
  }
  const LOOKBACK = 120;   // days. The live log goes back a little further, so a finished office never comes round again
  function dueCalls(offices, L, today, set) {
    const due = [], letGo = [], coming = {}, by = {}; L.forEach(e => { if (e.sec === "calls") (by[e.office] = by[e.office] || []).push(e); });
    offices.forEach(o => {
      if (o.visited && diff(o.visited, today) > LOOKBACK) return;
      const st = callState(o, o.keys.flatMap(k => by[k] || []), today, set); if (!st.step) return;
      if (st.due > today) { coming[st.due] = (coming[st.due] || 0) + 1; return; }
      if (st.kind === "call" && st.of === 1 && diff(st.due, today) > set.letGo) { letGo.push({ o, st }); return; }   // lighter rule only: one-call offices do not wait for ever
      const r = rankCall(o, st, today); due.push({ o, st, score: r.score, why: r.why });
    });
    due.sort((a, b) => b.score - a.score || (a.st.due < b.st.due ? -1 : a.st.due > b.st.due ? 1 : 0) || (a.o.key < b.o.key ? -1 : 1));
    return { due, letGo, coming };
  }
  const byOffice = offices => { const m = {}; offices.forEach(o => o.keys.forEach(k => { m[k] = o; })); return m; };
  const morningOf = (offices, L, today, set) => dueCalls(offices.map(o => Object.assign({}, o, { calls: o.calls.filter(c => c.day !== today) })), L.filter(e => e.day < today), today, set).due;
  const sign = (set, today) => set.callers.filter(c => c.away !== today).map(c => c.id + ":" + c.cap).join(",");
  const dealRow = (log, today) => live(log).filter(e => e.kind === "deal" && e.day === today).pop() || null;
  /* The row that fixes today's split, or null when the saved one still fits the callers. Saved once, so every screen reads the same split. */
  function newDeal(offices, log, today, set, home) {
    const was = dealRow(log, today), s = sign(set, today); if (was && was.sign === s) return null;
    const L = live(log), prior = was ? was.map : null, d = deal(was ? dueCalls(offices, L, today, set).due : morningOf(offices, L, today, set), set.callers, home, today, prior), map = {};
    Object.keys(prior || {}).forEach(k => { if (d.lists[prior[k]]) map[k] = prior[k]; }); Object.keys(d.lists).forEach(id => d.lists[id].rows.forEach(x => { map[x.o.key] = id; }));
    return { kind: "deal", day: today, sign: s, map, base: was ? was.id : "" };
  }
  function callList(offices, log, today, set, home) {
    const L = live(log), now = dueCalls(offices, L, today, set), row = dealRow(log, today), at = byOffice(offices), owner = {};
    if (row) Object.keys(row.map).forEach(k => { owner[at[k] ? at[k].key : k] = row.map[k]; });
    else { const d = deal(morningOf(offices, L, today, set), set.callers, home, today); Object.keys(d.lists).forEach(id => d.lists[id].rows.forEach(x => { owner[x.o.key] = id; })); }
    const made = L.filter(e => e.sec === "calls" && e.day === today), desk = set.callers.find(c => c.desk && c.away !== today), here = {};
    const lists = set.callers.map((c, i) => { here[c.id] = c.away !== today; return { id: c.id, name: callerName(c, i), cap: c.cap, desk: c.desk, away: c.away === today, room: Math.max(0, c.cap - (c === desk ? home || 0 : 0)), dealt: Object.values(owner).filter(x => x === c.id).length, made: made.filter(e => (e.caller || set.callers[0].id) === c.id).length, today: c.away === today ? [] : now.due.filter(x => owner[x.o.key] === c.id) }; });
    return { lists, waiting: now.due.filter(x => !here[owner[x.o.key]]), all: now.due, owner, letGo: now.letGo, coming: now.coming, made: made.length, noPhone: now.due.filter(x => !x.o.phone).length };
  }

  /* How many callers the coming weeks need. Visits follow the ramp; each visited office comes due 17, 19 and 22 days later (moved to a working day).
     Counts assume nobody drops out early, so they are the most it can be. */
  function workload(set, from, weeks) {
    const perHot = 3, m = set.rule === "three" ? 1 : set.met / 100, due = {}, put = (d, k, n) => { (due[d] = due[d] || { hot: 0, cold: 0 })[k] += n; };
    let d = workOn(set.ramp[0].from); const start = d, first = workOn(add(d, CALLS[0].after)), begin = monday(from && from > first ? from : first), end = add(begin, 7 * (weeks || 10));
    for (; d < end; d = workAfter(d, 1)) { const v = visitsOn(set, d); CALLS.forEach((c, j) => { put(workOn(add(d, c.after)), "hot", v * m); if (!j) put(workOn(add(d, c.after)), "cold", v * (1 - m)); }); }
    const team = set.callers.reduce((a, c) => a + c.cap, 0), cap = team / set.callers.length, rows = []; let hot = 0, cold = [];
    for (let w = begin; w < end; w = add(w, 7)) {
      const r = { from: w, due: 0, made: 0, gone: 0, days: 0, visits: 0 };
      for (let i = 0; i < 5; i++) {
        const day = add(w, i); if (!isWork(day)) continue;
        const x = due[day] || { hot: 0, cold: 0 }; r.due += x.hot + x.cold; r.visits += visitsOn(set, day); hot += x.hot; if (x.cold) cold.push({ day, n: x.cold });
        let room = team; const h = Math.min(room, hot); hot -= h; room -= h; r.made += h;
        cold.forEach(c => { const t = Math.min(room, c.n); c.n -= t; room -= t; r.made += t; });
        cold = cold.filter(c => { if (c.n > 0.001 && diff(c.day, day) >= set.letGo) { r.gone += c.n; return false; } return c.n > 0.001; }); r.days++;
      }
      const n = Math.max(1, r.days); r.waiting = Math.round(hot + cold.reduce((a, c) => a + c.n, 0)); r.total = Math.round(r.due); r.due = Math.round(r.due / n); r.made = Math.round(r.made / n); r.visits = Math.round(r.visits / n); r.gone = Math.round(r.gone);
      r.need = Math.max(r.due ? 1 : 0, Math.ceil(r.due / cap - 0.05)); rows.push(r);   // a few calls over the limit is not one more person
    }
    const top = Math.max(...set.ramp.map(x => x.visits)), per = m === 1 ? perHot : 1 + 2 * m, full = Math.round(top * per), hires = []; let have = set.callers.length;
    rows.forEach(r => { while (r.need > have) { have++; hires.push({ n: have, by: workOn(r.from) }); } });
    return { rows, start, first, top, full, need: Math.ceil(full / cap - 0.05), have: set.callers.length, team, cap: Math.round(cap), covers: Math.floor(team / per), hires, light: Math.round(top * (1 + 2 * set.met / 100)), heavy: top * 3, hours: Math.round(cap * set.minCall / 6) / 10 };
  }
  const monday = s => add(s, -((dt(s).getUTCDay() + 6) % 7));

  // ------------------------------------------------------------------ words. Every line here is a draft until Jack approves that exact text
  const DRAFT_SRC = "drafted from COLD-CALL-SCRIPTS.md and Radar's call line";
  const WORDS = {
    call_first: { label: "First call", sec: "calls", src: DRAFT_SRC, text: "Hi, this is {me} with Two Hour Maids. {by} from our team left a packet at your front desk on {day}. Who looks after cleaning there? We can walk through the space with you and send a written price after." },
    call_met: { label: "First call, she met someone", sec: "calls", src: DRAFT_SRC, text: "Hi {first}, this is {me} with Two Hour Maids. You met {by} from our team on {day}. I'm calling to see if the packet raised any questions. The next step is a 15 minute walkthrough, and you get a written price after it. Would this week or next week work?" },
    call_second: { label: "Second call", sec: "calls", src: "COLD-CALL-SCRIPTS.md, voicemail 2", text: "Hi {first}, it's {me} with Two Hour Maids again, about the packet {by} left. One quick question: when does your cleaning agreement renew? If you tell me the month, I'll check back before then." },
    call_last: { label: "Last call", sec: "calls", src: "COLD-CALL-SCRIPTS.md, voicemail 3", text: "Hi {first}, it's {me} with Two Hour Maids. This is my last call about cleaning at your office. If it comes up later, we're at 763-230-6795. Is there anything you'd like me to send before I let you go?" },
    call_back: { label: "Call back", sec: "calls", src: DRAFT_SRC, text: "Hi {first}, it's {me} with Two Hour Maids. You asked me to call back today. Is now still a good time?" },
    call_walk: { label: "Set the walkthrough", sec: "calls", src: "COLD-CALL-SCRIPTS.md, section 4", text: "Hi {first}, this is {me} with Two Hour Maids. {by} said you'd like a walkthrough. It takes 15 minutes. Which day works for you? And where should we park, and who should we ask for at the desk?" },
    voicemail: { label: "Voicemail", sec: "calls", src: "COLD-CALL-SCRIPTS.md, voicemail 1", text: "Hi {first}, this is {me} with Two Hour Maids. {by} left a packet at your front desk on {day}. If cleaning is something you look after, we can walk through the space with you and send a written price. We're at 763-230-6795. Again, 763-230-6795. Thank you." },
    linkedin: { label: "LinkedIn note", sec: "linkedin", src: "bos_truman.py tli1, same as Radar", text: "Hi {first}, I run Two Hour Maids, a local, owner-run cleaning company. Glad to connect. Jack" }
  };
  const IF_THEY_SAY = [
    ["We already have a cleaner.", "That's good. When does that agreement renew? I'll check in a couple of months before."],
    ["Just send me a price.", "Price follows the size, how often, and what you need cleaned, so I'd be guessing. A 15 minute walkthrough gets you a real price per visit."],
    ["Corporate handles that.", "Thanks. Who at corporate should I write to, and do they keep a vendor list?"],
    ["Don't call again.", "Understood, I'll take you off our list right now. (Then tap Do not call.)"]
  ];
  function digest(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  function say(key, vars, approvals) {
    const w = WORDS[key], v = vars || {};
    const text = w.text.replace(/Hi \{first\}/g, v.first ? "Hi " + v.first : key === "linkedin" ? "Hi [first name]" : "Hi").replace(/\{(\w+)\}/g, (m, k) => v[k] || { me: "[your name]", by: "Someone", day: "their visit day" }[k] || "");
    return { key, label: w.label, text, src: w.src, approved: !!(approvals && approvals[key] && approvals[key] === digest(w.text)) };
  }

  // ------------------------------------------------------------------ outcomes: one tap each. again = working days until it returns; pick = asks for a day
  const OUT = {
    calls: [["no_answer", "No answer"], ["voicemail", "Left voicemail"], ["talked", "Talked"], ["callback", "Call back", { pick: 1 }], ["booked", "Walkthrough", { main: 1 }], ["said_no", "Said no"], ["do_not_contact", "Do not call", { quiet: 1 }]],
    linkedin: [["sent_note", "Sent with the note", { main: 1 }], ["sent_blank", "Sent without a note"], ["not_found", "Could not find them"], ["replied", "They replied"]],
    mail: [["mailed", "Mailed", { main: 1 }], ["not_ready", "Not ready yet", { again: 1 }], ["skipped", "Skipped this one"]],
    listings: [["fixed", "Fixed", { main: 1 }], ["stuck", "Needs Jack", { again: 5 }], ["later", "Another day", { again: 1 }]],
    ads: [["done", "Done", { main: 1 }], ["stuck", "Needs Jack", { again: 1 }], ["later", "Tomorrow", { again: 1 }]],
    partners: [["checked", "Checked in", { main: 1 }], ["no_answer", "No answer", { again: 2 }], ["stuck", "Needs Jack", { again: 5 }]],
    replies: [["answered", "Answered", { main: 1 }], ["asked_jack", "Asked Jack"], ["later", "Later today", { again: 0 }]]
  };
  const outcomes = sec => OUT[sec].map(o => Object.assign({ r: o[0], label: o[1] }, o[2] || {}));
  const outcomeLabel = (sec, r) => (OUT[sec].find(o => o[0] === r) || [0, r])[1];
  // When a tapped task may come back: a day, or "" for never.
  function comesBack(sec, r, today) { const o = outcomes(sec).find(x => x.r === r); return o && o.again > 0 ? workAfter(today, o.again) : ""; }

  // ------------------------------------------------------------------ the day
  /* src: {offices, home:{n, sample}, replies, mail, listings, ads, partners}; every non-call list is [{id, title, sub, due, ...}] from va-desk-sources.js */
  function buildDay(src, log, today, set, approvals, callerId) {
    const at = Math.max(0, set.callers.findIndex(c => c.id === callerId)), who = set.callers[at], me = who.name;
    const L = live(log), last = {}; L.forEach(e => { if (e.task) last[e.task] = e; });
    const open = t => { const e = last[t.id]; return !e || (e.until && e.until <= today) || (e.result === "later" && e.sec === "replies"); };
    const doneIn = s => L.filter(e => e.sec === s && e.day === today && (s !== "calls" || (e.caller || set.callers[0].id) === who.id) && !(e.sec === "replies" && e.result === "later")).length, home = src.home && open({ id: "home:" + today }) ? src.home.n : 0;
    const C = callList(src.offices || [], log, today, set, src.home ? src.home.n : 0), my = C.lists[at], byDue = (a, b) => (a.due || "9") < (b.due || "9") ? -1 : (a.due || "9") > (b.due || "9") ? 1 : 0;
    const lists = {
      replies: (home ? [{ id: "home:" + today, title: `Take the ${home} home lead calls`, sub: "They ring in the Assistant desk, best lead first", steps: ["Open the Assistant desk, then Calls.", "Tap Start calling. The script and the open times are on that screen."], open: { label: "Open Calls", tab: "calls" }, sample: src.home.sample, mins: home * set.minCall }] : []).concat(src.replies || []).sort((a, b) => (last[a.id] ? 1 : 0) - (last[b.id] ? 1 : 0)),
      calls: my.today.map(x => callTask(x, approvals, me)), linkedin: linkedinList(src.offices || [], L, today, set, approvals), mail: (src.mail || []).slice().sort(byDue),
      listings: src.listings || [], ads: (src.ads || []).slice().sort(byDue), partners: src.partners || []
    };
    const sections = SECTIONS.filter(s => who.desk || s.key === "calls").map(s => {
      const done = doneIn(s.key), all = s.key === "calls" || s.key === "linkedin" ? lists[s.key] : lists[s.key].filter(open), cap = { listings: set.listings, partners: set.partners }[s.key];
      const tasks = cap == null ? all : all.slice(0, Math.max(0, cap - done)), each = s.key === "calls" ? set.minCall : s.mins;
      return Object.assign({}, s, { tasks: tasks.map(t => Object.assign({ sec: s.key, late: !!t.due && t.due < today && s.key !== "calls", now: t.due === today && !!t.clock }, t)), done, waiting: s.key === "calls" ? C.waiting.length : all.length - tasks.length, left: tasks.reduce((a, t) => a + (t.mins || each), 0) });
    });
    const left = sections.reduce((a, s) => a + s.tasks.length, 0), done = sections.reduce((a, s) => a + s.done, 0);
    return { caller: { id: who.id, name: callerName(who, at), desk: who.desk, away: my.away }, sections, calls: C, left, done, minutes: sections.reduce((a, s) => a + s.left, 0), timed: sections.flatMap(s => s.tasks.filter(t => t.now)), finished: left === 0 };
  }
  function callTask(x, approvals, me) {
    const o = x.o, st = x.st, v = { me, first: firstWord(o.contact), by: firstWord(o.by), day: o.visited ? long(o.visited) : "" };
    const key = st.kind === "walkthrough" ? "call_walk" : st.kind === "callback" ? "call_back" : st.n >= 3 ? "call_last" : st.n === 2 ? "call_second" : o.met ? "call_met" : "call_first";
    return { id: "call:" + o.key, office: o.key, step: st.step, o, st, why: x.why, score: x.score, title: o.name, sub: [o.suite && !SUITE.test(o.street) ? `${o.street}, ${/^(ste|suite|#)/i.test(o.suite) ? o.suite : "Suite " + o.suite}` : o.street, o.city].filter(Boolean).join(", "), due: st.due, sample: o.sample,
      words: [say(key, v, approvals)].concat(st.vm ? [] : [say("voicemail", v, approvals)]), nth: st.kind === "walkthrough" ? "Set the walkthrough" : st.kind === "callback" ? "Call back" : st.of > 1 ? `Call ${st.n} of ${st.of}` : "One call" };
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const ROLE = { clinic: "practice manager", medical: "practice manager", childcare: "director", building: "property manager", church: "administrator" };
  function linkedinList(offices, L, today, set, approvals) {
    const sent = L.filter(e => e.sec === "linkedin" && e.day === today && /^sent/.test(e.result)).length + offices.filter(o => o.liDays.includes(today) && !L.some(e => e.sec === "linkedin" && o.keys.includes(e.office))).length;
    const ended = new Set(L.filter(e => e.sec === "calls" && ENDS[e.result]).map(e => e.office)), had = new Set(L.filter(e => e.sec === "linkedin").map(e => e.office));
    return offices.filter(o => o.visited && !o.stop && !o.linkedin && diff(o.visited, today) >= 1 && diff(o.visited, today) <= 60 && !blankName(o.name) && !o.keys.some(k => had.has(k) || ended.has(k)))
      .sort((a, b) => (b.contact ? 1 : 0) - (a.contact ? 1 : 0) || (b.met ? 1 : 0) - (a.met ? 1 : 0) || (a.visited < b.visited ? 1 : a.visited > b.visited ? -1 : 0) || (a.key < b.key ? -1 : 1)).slice(0, Math.max(0, set.linkedin - sent))
      .map(o => { const who = o.contact || `the ${ROLE[o.kind] || "office manager"}`; return { id: "li:" + o.key, office: o.key, o, title: o.contact || o.name, sub: o.contact ? (o.role ? `${cap(o.role)}, ${o.name}` : o.name) : `Look for ${who}`, sample: o.sample,
        words: [say("linkedin", { first: firstWord(o.contact) }, approvals)], url: "https://www.linkedin.com/search/results/people/?keywords=" + encodeURIComponent((o.contact ? o.contact : ROLE[o.kind] || "office manager") + " " + o.name),
        steps: [`Search for ${who} at ${o.name}.`, "Check it is the right person and company.", "Send the invite yourself, with or without the note, then tap what you did."] }; });
  }

  // ------------------------------------------------------------------ telling Walk Day and Radar, through their own functions
  const TO_WALK = { no_answer: "no_answer", voicemail: "no_answer", talked: "done", callback: "done", booked: "booked", said_no: "said_no", do_not_contact: "do_not_contact", sent_note: "done", sent_blank: "done", not_found: "done", replied: "replied" };
  const TO_RADAR = { no_answer: "no_answer", voicemail: "left_message", talked: "talked", callback: "talked", booked: "interested", said_no: "not_interested", do_not_contact: "do_not_contact", sent_note: "none", sent_blank: "none", replied: "talked" };
  const rid = id => "vd" + String(id).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 36);
  function mirror(e, o, undo) {
    if (!o || (e.sec !== "calls" && e.sec !== "linkedin")) return [];
    const out = [], step = e.sec === "linkedin" ? "linkedin" : e.step, w = o.walk.slice().sort((a, b) => a.visited < b.visited ? 1 : -1)[0];
    if (w && step) out.push({ app: "walk", fn: "walk_day_va_mark", args: { p_key: w.key, p_visited: w.visited, p_step: step, p_result: undo ? "reopened" : TO_WALK[e.result], p_note: e.note || "" } });
    const r = o.radar; if (r && r.ch && TO_RADAR[e.result]) out.push({ app: "radar", fn: "radar_log_add", args: { p_rows: [Object.assign({ ids: r.ids, name: o.name, seg: r.seg || "", srcs: r.srcs || [], ch: r.ch, on: e.day, outcome: "none" }, undo ? { rid: rid(e.id + "u"), kind: "undo", undoes: rid(e.id) } : { rid: rid(e.id), kind: e.sec === "linkedin" ? "linkedin" : "call", outcome: TO_RADAR[e.result], note: e.note || null })] } });
    return out;
  }

  /* City permits are a reference page, never a task (Jack, 2026-12-22: "No need to call. Please just place them on there."). An answer is saved only when
     a city writes to us, by a person who picks what it said. Nothing here fills one in. Walk Day gets the same answer; an undo gives it back what it had. */
  const CITY_SAID = { needed: "A permit is needed", clear: "No permit needed", unknown: "Still not clear" };
  function cityProblem(a) { return !CITY_SAID[a.result] ? "Pick what the city said." : String(a.by || "").trim().length < 2 ? "Add who answered." : !isDay(a.on) ? "Add the day they wrote." : ""; }
  function cityAnswers(cities, log, walk) {
    const mine = {}, theirs = {}; live(log).filter(e => e.kind === "city").sort((a, b) => a.at < b.at ? -1 : 1).forEach(e => { mine[e.city] = { result: e.result, by: e.by, on: e.on, note: e.note, id: e.id }; });
    Object.keys(walk || {}).forEach(c => { const w = walk[c]; if (w && w.answered_by) theirs[cityKey(c)] = { result: w.status, by: w.answered_by, on: w.answered_on || "", note: w.note || "", from: "Walk Day" }; });
    return cities.map(c => Object.assign({}, c, { answer: mine[c.city] || theirs[cityKey(c.city)] || null }));
  }
  function mirrorCity(e, walk, undo) {
    const name = e.city === "St. Paul" ? "Saint Paul" : e.city.replace(/\./g, ""), was = (walk || {})[name], a = undo ? (was && was.answered_by ? { result: was.status, note: was.note, by: was.answered_by, on: was.answered_on } : { result: "unknown", note: "", by: "", on: null }) : e;
    return [{ app: "walk", fn: "walk_day_set_city", args: { p_city: name, p_status: a.result, p_note: a.note || "", p_answered_by: a.by || "", p_on: a.on || null } }];
  }

  // ------------------------------------------------------------------ end of day
  function summary(day, log, today) {
    const L = live(log).filter(e => e.day === today && e.sec && (day.caller.desk && e.sec !== "calls" ? true : e.sec === "calls" && (!e.caller || e.caller === day.caller.id))), n = f => L.filter(f).length, calls = L.filter(e => e.sec === "calls");
    return { total: day.done, calls: calls.length, reached: calls.filter(e => /talked|callback|booked|said_no|do_not_contact/.test(e.result)).length, booked: calls.filter(e => e.result === "booked").length, linkedin: n(e => /^sent/.test(e.result)),
      lines: day.sections.filter(s => s.done || s.tasks.length || s.waiting).map(s => ({ key: s.key, name: s.name, done: s.done, left: s.tasks.length, waiting: s.waiting })), jack: L.filter(e => e.result === "stuck" || e.result === "asked_jack" || e.result === "do_not_contact").map(e => ({ title: e.title, note: e.note || "", what: e.result === "do_not_contact" ? "asked us not to call. Please add them to do-not-contact everywhere." : "needs you" })), left: day.left, letGo: day.calls.letGo.length };
  }
  function report(s, today, me) {
    const l = [`VA day, ${long(today)}${me ? ", " + me : ""}`, `Calls: ${s.calls} made, ${s.reached} reached, ${s.booked} ${s.booked === 1 ? "walkthrough" : "walkthroughs"}`].concat(s.lines.filter(x => x.key !== "calls" && x.done).map(x => `${x.name}: ${x.done} done`));
    const w = s.lines.filter(x => x.left + x.waiting); if (w.length) l.push("Carries over: " + w.map(x => `${x.left + x.waiting} ${x.key === "linkedin" ? "LinkedIn invites" : x.name.toLowerCase()}`).join(", "));
    if (s.letGo) l.push(`Off the call list after waiting too long, still on the mail list: ${s.letGo}`);
    if (s.jack.length) l.push("For Jack:", ...s.jack.map(j => `- ${j.title} ${j.what}${j.note ? ": " + j.note : ""}`));
    return l.join("\n");
  }
  const clock = m => { m = Math.round(m); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? " " + (m % 60) + " min" : ""}`; };

  return { DEFAULTS, LIMITS, SECTIONS, WORDS, IF_THEY_SAY, CALLS, HOLIDAYS, settings, CAP, callerName, visitsOn, deal, newDeal, dealRow, add, diff, monday, isWork, workOn, workAfter, short, long, isDay, nameKey, digits, streetKey, suiteKey, cityKey, sameName, sameOffice, mergeOffices, live, callState, rankCall, callList, threeCalls, workload, digest, say, outcomes, outcomeLabel, comesBack, buildDay, mirror, CITY_SAID, cityProblem, cityAnswers, mirrorCity, summary, report, clock, firstWord };
});
