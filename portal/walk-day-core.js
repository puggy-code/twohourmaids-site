/* Walk Day rules (pure, tested in src/lib/__tests__/walkDay.test.ts). Owner: Jack (built by Claude 2026-12-22).
   A day is built building by building: park once, walk every suite, move on. Nothing here reads a clock, a phone or the network.
     permitFor()   what the city says: shown and warned about, never a block unless a manager blocked that city
     gate()        may this door be knocked? office said yes; booked; not a "no soliciting", "no" or do-not-contact door; city not blocked
     readGroup()   the January postcard offices, scrambled; inGroup() is this door one of them? No list = no route
     planDay()     dense buildings first until the day is full, skipping closed doors and doors anyone else holds or has seen
     planWeeks()   the same, day after working day, for several walkers off one shared list
     estimate()    minutes for the route and whether it fits the hours
     handoff()     what a visit does to the facilities 7-touch (visit = touch 4; src/lib/touchSequences.ts, bridge-os team/bos_cadence.py FAC_SEQ)
     readRadar()   doors picked in Radar; proposalList() offices that want a walkthrough, for Same-day proposal
     vaList()      the VA's calls and LinkedIn notes that come out of the visits */
(function (root) {
  "use strict";
  var D = root.WalkDayData || (typeof require !== "undefined" ? require("./walk-day-data.js") : null);

  var OUTCOMES = {
    left_card: { label: "Left packet", done: true },
    met_manager: { label: "Met manager", done: true },
    walkthrough: { label: "Walkthrough wanted", done: true },
    come_back: { label: "Come back", done: false },
    no_soliciting: { label: "No soliciting", done: false },
    said_no: { label: "They said no", done: true },
    do_not_contact: { label: "Do not contact", done: false }
  };
  var MAIN = ["left_card", "met_manager", "walkthrough", "come_back", "no_soliciting"];

  // Minutes. Starting guesses, shown as such and editable on the Day tab.
  var TIMES = { drop: 3, talk: 10, talkShare: 0.1, building: 4, park: 4, walkMph: 3, driveMph: 20, start: "09:00", end: "16:30", lunch: 30 };

  // ------------------------------------------------------------------ dates (plain YYYY-MM-DD, no time zone surprises)
  function dt(iso) { return new Date(iso + "T12:00:00Z"); }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function addDays(day, n) { var d = dt(day); d.setUTCDate(d.getUTCDate() + n); return iso(d); }
  function dow(day) { return dt(day).getUTCDay(); }
  function isWorkday(day) { var w = dow(day); return w > 0 && w < 6 && !D.HOLIDAYS[day]; }
  function onOrAfter(day) { while (!isWorkday(day)) day = addDays(day, 1); return day; }
  function workdays(from, n) { var out = [], day = from; while (out.length < n) { day = onOrAfter(day); out.push(day); day = addDays(day, 1); } return out; }
  function diff(a, b) { return Math.round((dt(b) - dt(a)) / 864e5); }

  // ------------------------------------------------------------------ places
  var SHORT = [["highway", "hwy"], ["boulevard", "blvd"], ["avenue", "ave"], ["street", "st"], ["drive", "dr"], ["road", "rd"], ["parkway", "pkwy"], ["lane", "ln"], ["north", "n"], ["south", "s"], ["east", "e"], ["west", "w"]];
  function splitAddress(address) {
    var a = String(address || ""), m = /(?:#|\b(?:suite|ste|unit|apt)\b\.?)\s*#?\s*([a-z0-9-]+)/i.exec(a) || /,\s*(\d+[a-z]?)$/i.exec(a);
    var street = (m ? a.slice(0, m.index) : a).replace(/[,\s]+$/, "");
    return { street: street, suite: m ? m[1].toUpperCase() : "" };
  }
  function streetKey(street) {
    var s = String(street).toLowerCase().replace(/\./g, "").replace(/,/g, " ");
    SHORT.forEach(function (p) { s = s.replace(new RegExp("\\b" + p[0] + "\\b", "g"), p[1]); });
    return s.replace(/\s+/g, " ").trim();
  }
  function nameKey(name) { return String(name).toLowerCase().replace(/[^a-z0-9]/g, ""); }
  // One door = one stop. A suite is the door; with no suite, the name is. Two lists naming the same door share a key.
  function cityName(c) { c = String(c || "").trim().replace(/^(saint|st\.?) /i, "St "); return c === "St Paul" ? "Saint Paul" : c; }
  /* Finished routes from a file: {walk_day_routes: 1, days: [{day, stops: [{name, address, city, zip, kind, lat, lng}]}]}. All or nothing: one bad row and none is used. */
  function readRoutes(input) {
    var r = input; if (typeof r === "string") try { r = JSON.parse(r); } catch (e) { r = null; }
    if (!r || r.walk_day_routes !== 1 || !Array.isArray(r.days) || !r.days.length) throw new Error("That is not a route file.");
    var days = {}; r.days.forEach(function (d) {
      if (!d || !/^\d{4}-\d\d-\d\d$/.test(d.day) || days[d.day] || !isWorkday(d.day) || !Array.isArray(d.stops) || !d.stops.length || d.stops.length > 80) throw new Error("The route file has a day that can't be used" + (d && d.day ? ": " + d.day : "") + ".");
      var used = {}; days[d.day] = d.stops.map(function (s) {
        var ch = s && D.KIND_CHANNEL[s.kind] || (s && s.kind === "pm" ? "packet_drops" : "");
        if (!ch || !s.name || !/^\s*\d/.test(s.address || "") || !s.city || !/^\d{5}$/.test(s.zip || "") || typeof s.lat !== "number" || typeof s.lng !== "number") throw new Error("The route file has a stop that can't be read on " + shortDate(d.day) + ".");
        return toPlace({ channel: ch, kind: s.kind, name: String(s.name), address: s.address.trim(), city: cityName(s.city), zip: s.zip, lat: s.lat, lng: s.lng, source: "route file" });
      }).filter(function (p) { if (used[p.key]) return false; used[p.key] = 1; return true; });
    });
    return { days: Object.keys(days).sort().map(function (k) { return { day: k, stops: days[k] }; }) };
  }
  function placeKey(p) {
    var a = splitAddress(p.address);
    return p.city.toLowerCase() + "|" + streetKey(a.street) + "|" + (a.suite ? "#" + a.suite.toLowerCase() : nameKey(p.name));
  }
  function buildingKey(p) { return p.city.toLowerCase() + "|" + streetKey(splitAddress(p.address).street); }
  function toPlace(r) {   // a generated row or an EXTRA row -> a place
    var p = !Array.isArray(r) ? r : typeof r[3] === "number" ? { channel: D.KIND_CHANNEL[r[5]], kind: r[5], name: r[0], address: r[1], city: r[2], lat: r[3], lng: r[4], zip: r[6] || "" }
      : { channel: r[0], kind: r[1], name: r[2], address: r[3], city: r[4], lat: r[5], lng: r[6], source: r[7] };
    var a = splitAddress(p.address);
    p.street = a.street; p.suite = a.suite; p.key = placeKey(p); p.building = buildingKey(p);
    return p;
  }
  /* The January postcard offices (group A) stay off the routes until Jack mixes the two groups (2026-12-22). The list comes from the seven-touch module
     through scripts/build-walk-day-postcard-group.py as scrambled marks: the office, the building address, the email domain. */
  function mark(s) {   // cyrb53, 53 bits: short, the same everywhere, and no name or address in the file
    var a = 0xdeadbeef, b = 0x41c6ce57, i, c;
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }
  function doorMarks(p) {
    var st = streetKey(splitAddress(p.address).street), city = cityName(p.city).toLowerCase(), dom = String(p.domain || String(p.email || "").split("@")[1] || "").toLowerCase().replace(/^www\./, "");
    var o = { office: [mark("o|" + nameKey(p.name) + "|" + st + "|" + city)], building: [mark("b|" + st + "|" + city)], domain: dom ? [mark("d|" + dom)] : [] };
    if (p.zip) o.building.push(mark("b|" + st + "|" + p.zip));
    if (p.radar_id || p.id) o.office.push(mark("i|" + (p.radar_id || p.id)));
    return o;
  }
  // for the script: rows of {id, name, address, city, zip, building: true, office: false for "the address only"} or {domain} -> one sorted list of marks
  function marksFor(rows) {
    var o = {};
    rows.forEach(function (r) { var m = r.address || r.name ? doorMarks(r) : { office: [], building: [], domain: [mark("d|" + r.domain)] }; (r.office === false ? [] : m.office).concat(r.building && /^\s*\d/.test(r.address) ? m.building : [], r.domain ? m.domain : []).forEach(function (x) { o[x] = 1; }); });
    return Object.keys(o).sort();
  }
  var known = new WeakMap(), marked = new WeakMap();
  function readGroup(input) {   // the file's text, or what was saved from it. Throws, in plain words, when it can't be trusted.
    var g = input; if (typeof g === "string") try { g = JSON.parse(g); } catch (e) { g = null; }
    if (!g || g.walk_day_postcards !== 1 || !Array.isArray(g.marks)) throw new Error("That is not the postcard list Walk Day needs.");
    if (!(g.offices > 0) || g.marks.length < g.offices || !g.marks.every(function (m) { return typeof m === "string" && m; }) || !/^\d{4}-\d\d-\d\d$/.test(g.built) || typeof g.mixed !== "boolean") throw new Error("The postcard list is empty or cut short.");
    var o = { walk_day_postcards: 1, built: g.built, offices: g.offices, mixed: g.mixed, marks: g.marks }, has = {}; g.marks.forEach(function (m) { has[m] = 1; }); known.set(o, has); return o;
  }
  function allMarks(p) { var m = marked.get(p), d; if (!m) { d = doorMarks(p); marked.set(p, m = d.office.concat(d.building, d.domain)); } return m; }
  function inGroup(p, group) { var has = known.get(group); return !!has && allMarks(p).some(function (m) { return has[m] === 1; }); }
  var asksGroup = function (channel) { var c = D.CHANNELS[channel]; return c.facility && c.permit !== "invited"; };   // offices. A board on a wall and a booked walk-through are not part of it.
  // Is a visit here only a note? True while the groups are apart.
  function apart(p, group) { return !!group && !group.mixed && asksGroup(p.channel) && inGroup(p, group); }
  var UNREAD = "The January postcard list can't be read, so no route is built.";
  function miles(a, b) {
    var r = Math.PI / 180, x = Math.pow(Math.sin((b.lat - a.lat) * r / 2), 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.pow(Math.sin((b.lng - a.lng) * r / 2), 2);
    return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(x)));
  }

  // ------------------------------------------------------------------ permits and gates
  /* Jack 2026-12-22: show every stop and warn, don't block, until cities answer. ok is false only for a city a manager blocked.
     level: "clear" (permit held, or the city said none is needed), "strong" (the city's own page looks like it needs one, or ours ran out), "soft" (not known), "blocked".
     cities: { city: {status: "clear"|"needed"|"unknown", blocked} } (tab edits win over the data file); permits: [{walker, city, no, from, to, sample}] */
  function permitFor(city, walker, day, ctx) {
    var c = Object.assign({ status: "unknown", say: "Not checked yet.", ask: city + " city office", phone: "", url: "" }, D.CITIES[city], (ctx.cities || {})[city]), need = String(c.say).split(" Cost:")[0];
    function out(level, code, label, line, more) { return Object.assign({ ok: level !== "blocked", level: level, code: code, city: city, info: c, url: c.url || "", label: label, line: line }, more); }
    var mine = (ctx.permits || []).filter(function (p) { return p.city === city && p.walker === walker; }).sort(function (a, b) { return a.to < b.to ? 1 : -1; });
    var live = mine.filter(function (p) { return p.from <= day && day <= p.to; })[0];
    if (c.blocked) return out("blocked", "blocked", "Blocked", "A manager blocked this city." + (c.note ? " " + c.note : ""));
    if (live) return out("clear", "held", "Permit held", (live.sample ? "Sample permit " : "Permit ") + live.no + ", good through " + shortDate(live.to), { permit: live });
    if (c.status === "clear") return out("clear", "clear", "No permit needed", c.note || "The city said no permit is needed for front-desk visits.");
    if (mine.length) return out("strong", "expired", mine[0].to < day ? "Permit ran out" : "Permit not started", "Permit " + mine[0].no + (mine[0].to < day ? " ended " + shortDate(mine[0].to) : " starts " + shortDate(mine[0].from)) + ". We don't have a current one.");
    if (c.status === "needed") return out("strong", "missing", "Looks like a permit is needed", "We don't have one yet. " + (c.note || (c.read === false ? "" : "The city's page: ") + need));
    return out("soft", "unknown", "Not known yet", c.note || need);
  }
  // ctx: {group: from readGroup(), cities, permits, seen: {placeKey: {last, count, never, byWalker}}, channels: {key: bool}, notes: {placeKey: {office_yes, library_ok, booked}}}
  function gate(p, walker, day, ctx) {
    var ch = D.CHANNELS[p.channel], note = Object.assign({}, (ctx.notes || {})[p.key], p.flags || {}), seen = (ctx.seen || {})[p.key];
    if (asksGroup(p.channel) && !known.has(ctx.group || {})) return { ok: false, code: "group_unread", why: UNREAD };
    if (apart(p, ctx.group)) return { ok: false, code: "postcard_office", why: "On the January postcard list, so not on this route." };
    if (ctx.channels && ctx.channels[p.channel] === false) return { ok: false, code: "channel_off", why: ch.name + " is switched off in Channel Control." };
    if (seen && seen.never) return { ok: false, code: seen.never, why: seen.never === "no_soliciting" ? "No soliciting sign on an earlier visit. We don't go back." : "They asked us not to return." };
    if (seen && seen.stopped) return { ok: false, code: "stopped", why: "The series has stopped: " + seen.stopped + "." };
    if (seen && seen.count >= ch.max) return { ok: false, code: "max_visits", why: "Visited " + seen.count + " times already, the most for this channel." };
    if (seen && seen.last && diff(seen.last, day) < (seen.back ? 1 : ch.again)) return { ok: false, code: "too_soon", why: "Visited " + shortDate(seen.last) + (seen.walker ? " by " + seen.walker : "") + ". Wait " + ch.again + " days." };
    if (ch.gate === "booked" && !note.booked) return { ok: false, code: "not_booked", why: "Booked walk-throughs only. Nothing is booked here." };
    if (ch.gate === "office_yes" && !note.office_yes) return { ok: false, code: "office_yes", why: "The church office has not said yes to a card yet." };
    if (ch.gate === "library_ok" && p.kind === "library" && !note.library_ok) return { ok: false, code: "library_ok", why: "The branch has not OK'd a card yet. Ask the desk for the posting form." };
    var pm = ch.permit === "invited" ? null : permitFor(p.city, walker, day, ctx);
    if (pm && !pm.ok) return { ok: false, code: "city_blocked", why: pm.line, permit: pm };
    return { ok: true, permit: pm };
  }

  // ------------------------------------------------------------------ buildings, parking, order
  function suiteOrder(a, b) {   // ride up, walk down: highest floor first, then suite number
    var fa = floorOf(a.suite), fb = floorOf(b.suite);
    return fb - fa || (parseInt(a.suite.replace(/\D/g, ""), 10) || 0) - (parseInt(b.suite.replace(/\D/g, ""), 10) || 0) || (a.name < b.name ? -1 : 1);
  }
  function floorOf(suite) { var n = parseInt(String(suite).replace(/\D/g, ""), 10); return n >= 100 && n < 10000 ? Math.floor(n / 100) : 1; }
  function buildings(places) {
    var by = {}, out = [];
    places.forEach(function (p) {
      var b = by[p.building];
      if (!b) { b = by[p.building] = { key: p.building, street: p.street, city: p.city, lat: p.lat, lng: p.lng, stops: [] }; out.push(b); }
      b.stops.push(p);
    });
    out.forEach(function (b) { var s = spotOf(b.stops); b.lat = s.lat; b.lng = s.lng; b.stops.sort(suiteOrder); });
    return out;
  }
  // Where a building stands: the map point most of its listings agree on (within a quarter mile). One listing with a wrong point does not move the building, also when it comes first.
  function spotOf(stops) {
    var best = stops[0], most = 0; if (stops.length < 3) return best;
    stops.forEach(function (p) { var n = 0; stops.forEach(function (q) { if (miles(p, q) <= 0.25) n++; }); if (n > most) { most = n; best = p; } });
    return best;
  }
  var PARK_ONCE = 0.12;   // miles: walk, don't move the car
  function parks(blds) {
    var left = blds.slice().sort(function (a, b) { return b.stops.length - a.stops.length; }), out = [];
    while (left.length) {
      var head = left.shift(), spot = { lat: head.lat, lng: head.lng, city: head.city, buildings: [head] };
      left = left.filter(function (b) { if (miles(head, b) <= PARK_ONCE && spot.buildings.length < 12) { spot.buildings.push(b); return false; } return true; });
      spot.buildings = nearest(spot.buildings, head);
      out.push(spot);
    }
    return out;
  }
  function nearest(list, from) {
    var left = list.slice(), here = from, out = [];
    while (left.length) {
      var bi = 0; left.forEach(function (x, i) { if (miles(here, x) < miles(here, left[bi])) bi = i; });
      here = left.splice(bi, 1)[0]; out.push(here);
    }
    return out;
  }
  function tour(list, from) { var t = 0, h = from; list.forEach(function (x) { t += miles(h, x); h = x; }); return t + (list.length ? miles(h, from) : 0); }
  function order(spots, from) {   // nearest next, then undo crossings (2-opt), ending back at the start
    var r = nearest(spots, from), best = tour(r, from), again = true;
    while (again) {
      again = false;
      for (var i = 0; i < r.length - 1; i++) for (var j = i + 1; j < r.length; j++) {
        var t = r.slice(0, i).concat(r.slice(i, j + 1).reverse(), r.slice(j + 1)), l = tour(t, from);
        if (l < best - 1e-6) { r = t; best = l; again = true; }
      }
    }
    return r;
  }
  // A booked stop (p.time "13:30") is its own parking stop, slotted in where the walker would arrive closest to that time.
  function route(stops, start, times) {
    var timed = stops.filter(function (p) { return p.time; }), r = number(order(parks(buildings(stops.filter(function (p) { return !p.time; }))), start), start);
    timed.forEach(function (p) {
      var best = null, spot = parks(buildings([p]))[0], tries = [];
      for (var i = 0; i <= r.spots.length; i++) tries.push({ list: r.spots.slice(0, i).concat([spot], r.spots.slice(i)), split: 0 });
      // or leave a big cluster between two of its buildings and come back: one more parking stop, so only when it lands over 10 minutes closer
      r.spots.forEach(function (s, n) { for (var k = 1; k < s.buildings.length; k++) tries.push({ list: r.spots.slice(0, n).concat([part(s.buildings.slice(0, k)), spot, part(s.buildings.slice(k))], r.spots.slice(n + 1)), split: 10 }); });
      tries.forEach(function (x) { estimate(number(x.list, start), start, times); var off = Math.abs(spot.buildings[0].at - mins(p.time)) + x.split; if (!best || off < best.off) best = { off: off, list: x.list }; });
      r = number(best.list, start);
    });
    return r;
  }
  function part(blds) { return { lat: blds[0].lat, lng: blds[0].lng, city: blds[0].city, buildings: blds }; }
  function number(spots, start) {
    var flat = [];
    spots.forEach(function (s, si) { s.n = si + 1; s.buildings.forEach(function (b) { b.spot = si + 1; b.stops.forEach(function (p) { flat.push(p); }); }); });
    return { spots: spots, buildings: spots.reduce(function (a, s) { return a.concat(s.buildings); }, []), stops: flat, miles: Math.round(tour(spots, start) * 1.3 * 10) / 10 };
  }

  function mins(hhmm) { var m = /^(\d+):(\d+)/.exec(hhmm); return +m[1] * 60 + +m[2]; }
  function clock(m) { m = Math.round(m); var h = Math.floor(m / 60) % 24, x = m % 60; return ((h + 11) % 12 + 1) + ":" + (x < 10 ? "0" : "") + x + (h < 12 ? " am" : " pm"); }
  function estimate(r, start, times) {
    var t = Object.assign({}, TIMES, times || {}), at = mins(t.start), travel = 0, here = start, lunched = false, lunchAt = null;
    var perStop = t.drop + t.talk * t.talkShare;
    r.spots.forEach(function (s) {
      var d = miles(here, s) * 1.3 / t.driveMph * 60 + t.park; travel += d; at += d; here = s;
      s.buildings.forEach(function (b, i) {
        if (!lunched && at >= 12 * 60 && t.lunch) { lunched = true; lunchAt = clock(at); at += t.lunch; }
        var w = t.building + (i ? miles(s.buildings[i - 1], b) * 1.3 / t.walkMph * 60 : 0); travel += w; at += w;
        b.at = at; b.eta = clock(at); at += b.stops.length * perStop;
      });
    });
    if (r.spots.length && !lunched && at > 13 * 60 && t.lunch) at += t.lunch;
    var room = mins(t.end) - mins(t.start), used = at - mins(t.start), over = Math.round(used - room);
    var fits = r.stops.length && over > 0 ? Math.max(0, Math.floor(r.stops.length - over / (perStop + travel / r.stops.length))) : r.stops.length;
    return { minutes: Math.round(used), travel: Math.round(travel), doors: Math.round(r.stops.length * perStop), perStop: perStop, finish: clock(at), lunchAt: lunchAt, over: Math.max(0, over), spare: Math.max(0, -over), fits: fits,
      warning: over > 0 ? r.stops.length + " stops will not fit. At " + round1(perStop) + " minutes a door the day ends at " + clock(at) + ", " + over + " minutes late. About " + fits + " fit." : "" };
  }
  function round1(n) { return Math.round(n * 10) / 10; }

  // ------------------------------------------------------------------ building the day
  var NOT_THEIRS = { ok: false, code: "not_theirs", why: "On the Territory Map this office is with someone else that day." };
  /* places: the pool. opts: {walker, day, start, target, channels: {key: true}, ctx, skipGate, taken: {placeKey: true}, mine}
     mine(places, walker, day): the ones this person may visit that day (Territory Map's officesFor). Left out = one shared list, as before.
     Dense first: a building scores by the doors within one parking spot, less the drive to it. */
  function isTower(p) { return D.CHANNELS[p.channel].facility && D.DOWNTOWN.indexOf(p.zip) >= 0; }   // a shared building downtown; the list holds only shared buildings
  // How sure we are about a day: its weakest city. {level, strong: [cities], soft: [cities]}
  function dayPermits(stops, walker, day, ctx) {
    var c = {}, o = { level: "clear", strong: [], soft: [] };
    stops.forEach(function (p) { if (D.CHANNELS[p.channel].permit !== "invited") c[p.city] = (c[p.city] || 0) + 1; });
    Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).forEach(function (x) { var l = permitFor(x, walker, day, ctx || {}).level; if (o[l]) o[l].push(x); });
    o.level = o.strong.length ? "strong" : o.soft.length ? "soft" : "clear"; return o;
  }
  function planDay(places, opts) {
    var held = [], open = [], used = {}, ctx = opts.ctx || {}, w = dow(opts.day), first = [], skipped = 0;
    if (!known.has(ctx.group || {})) { var none = route([], opts.start, opts.times); return Object.assign(none, { stopped: UNREAD, held: [], heldAll: [], first: 0, asked: (opts.first || []).length, apart: 0, day: opts.day, walker: opts.walker }); }
    var theirs = null; if (opts.mine) { theirs = {}; opts.mine(opts.first || [], opts.walker, opts.day).forEach(function (p) { theirs[p.key] = 1; }); places = opts.mine(places, opts.walker, opts.day); }
    // doors Radar picked for this day go in before anything else; the same gates apply
    (opts.first || []).forEach(function (p) {
      if (used[p.key] || (opts.taken || {})[p.key]) return; used[p.key] = 1;
      var g = D.CHANNELS[p.channel].days.indexOf(w) < 0 ? { ok: false, code: "wrong_day", why: D.CHANNELS[p.channel].name + ": Tuesday to Thursday only." } : theirs && !theirs[p.key] ? NOT_THEIRS : gate(p, opts.walker, opts.day, ctx);
      if (g.ok) first.push(p); else held.push({ place: Object.assign({}, p, { pinned: true }), gate: g });
    });
    if (opts.fill === false) places = [];
    places.forEach(function (p) {
      var ch = D.CHANNELS[p.channel];
      if (opts.channels && !opts.channels[p.channel]) return;
      if (used[p.key] || (opts.taken || {})[p.key]) return;
      if (ch.days.indexOf(w) < 0) return;
      if (opts.skipDowntown && isTower(p)) return;
      var g = gate(p, opts.walker, opts.day, ctx);
      used[p.key] = 1;
      if (g.ok) open.push(p);
      else if (g.code === "postcard_office") skipped++;   // counted, not listed: there are hundreds near any route
      else if (g.code !== "too_soon" && g.code !== "max_visits") held.push({ place: p, gate: g });
    });
    // add-on stops (boards, churches) only join when they are near a building already on the route
    var core = open.filter(function (p) { return D.CHANNELS[p.channel].facility && p.kind !== "church"; }), extra = open.filter(function (p) { return core.indexOf(p) < 0; });
    if (!core.length) { core = extra; extra = []; }
    var blds = buildings(core), near = blds.map(function (b) { return { b: b, doors: 0 }; });
    near.forEach(function (x) { blds.forEach(function (o) { if (Math.abs(x.b.lat - o.lat) < 0.002 && Math.abs(x.b.lng - o.lng) < 0.0027 && miles(x.b, o) <= PARK_ONCE) x.doors += o.stops.length; }); });
    var ease = {}, pick = first.slice(), here = pick[pick.length - 1] || opts.start, city = pick.length ? pick[pick.length - 1].city : null, room = opts.target - pick.length;
    while (room > 0 && near.length) {
      var best = null, bs = -1e9;
      near.forEach(function (x) {
        var away = miles(here, x.b), s = Math.min(x.doors, room) - away * (pick.length ? 14 : 4) - (city && x.b.city !== city ? 9 : 0) + (ease[x.b.city] == null ? (ease[x.b.city] = { clear: 6, soft: 0, strong: -4 }[permitFor(x.b.city, opts.walker, opts.day, ctx).level]) : ease[x.b.city]) - (x.b.stops.length > room ? 3 : 0);
        if (s > bs) { bs = s; best = x; }
      });
      near.splice(near.indexOf(best), 1);
      var take = best.b.stops.slice(0, room);
      take.forEach(function (p) { pick.push(p); });
      room -= take.length; here = best.b; city = city || best.b.city;
    }
    var adds = extra.filter(function (p) { return p.channel === "group_homes" || pick.some(function (q) { return miles(p, q) < 0.6; }); }).slice(0, opts.addOns == null ? 5 : opts.addOns);
    if (adds.length && pick.length + adds.length > opts.target) pick = pick.slice(0, Math.max(first.length, opts.target - adds.length));
    var r = route(pick.concat(adds), opts.start, opts.times);
    // held back: only what sat near this route, or was asked for by name
    r.held = held.filter(function (h) { return h.place.pinned || r.stops.some(function (q) { return miles(h.place, q) < 0.5; }); });
    r.first = first.length; r.asked = (opts.first || []).length; r.heldAll = held; r.apart = skipped; r.day = opts.day; r.walker = opts.walker;
    return r;
  }

  /* walkers: [{id, name, from, perDay, start}]. One shared list: a door given to one walker on any day is gone for everyone else.
     Cities with a held or clear permit get a head start; every other day is planned too and carries its city warning. */
  function planWeeks(places, walkers, opts) {
    var taken = Object.assign({}, opts.taken || {}), out = [], days = workdays(opts.from, opts.days);
    var picks = opts.picks || {}, promised = {};   // doors Radar handed to a day stay with that day, unless they are someone else's
    Object.keys(picks).forEach(function (k) { var x = k.split("|"); (opts.mine ? opts.mine(picks[k], x[0], x[1]) : picks[k]).forEach(function (p) { promised[p.key] = k; }); });
    places = places.filter(function (p) { return !promised[p.key]; });
    days.forEach(function (day) {
      walkers.forEach(function (w) {
        if (w.from > day) return;
        var base = { walker: w.id, day: day, start: w.start || opts.start, target: w.perDay, channels: opts.channels, ctx: opts.ctx, taken: taken, addOns: 0, first: picks[w.id + "|" + day], fill: opts.fill, skipDowntown: opts.skipDowntown, mine: opts.mine };
        var r = planDay(places, base);
        r.stops.forEach(function (p) { taken[p.key] = 1; });
        if (!r.stops.length) return;
        var t = {}; r.stops.forEach(function (p) { t[p.city] = (t[p.city] || 0) + 1; });
        out.push({ day: day, walker: w.id, name: w.name, count: r.stops.length, short: r.stops.length < w.perDay, buildings: r.buildings.length, spots: r.spots.length, permits: dayPermits(r.stops, w.id, day, opts.ctx),
          cities: Object.keys(t).sort(function (a, b) { return t[b] - t[a]; }), lead: r.buildings.slice().sort(function (a, b) { return b.stops.length - a.stops.length; })[0], est: estimate(r, w.start || opts.start, opts.times), mail: mailDates(day, opts.mailFrom), keys: r.stops.map(function (p) { return p.key; }) });
      });
    });
    return out;
  }
  // How many working days a list lasts, and the last day, with each walker starting on their own date.
  function runway(total, walkers, from) {
    var left = total, day = onOrAfter(from), n = 0, last = null;
    while (left > 0 && n < 2000) {
      var take = walkers.reduce(function (a, w) { return a + (w.from <= day ? w.perDay : 0); }, 0);
      if (take) { left -= take; n++; last = day; }
      if (left > 0) day = onOrAfter(addDays(day, 1));
    }
    return { days: n, last: last };
  }

  // ------------------------------------------------------------------ the facilities 7-touch around a visit (visit = touch 4, day 21)
  function mailDates(visit, mailFrom) {
    var m = { card1: addDays(visit, -21), card2: addDays(visit, -14), letter: addDays(visit, -7) };
    m.missed = mailFrom ? [["card1", 1], ["card2", 2], ["letter", 3]].filter(function (x) { return m[x[0]] < mailFrom; }).map(function (x) { return x[1]; }) : [];
    return m;
  }
  function touchesAfter(visit) {   // offsets from the drop: series days 24, 31, 34, 38, 40, 43 less 21; weekends and holidays move to the next working day
    return [{ n: 5, step: "email_packet", what: "Email with the packet", who: "Mac", on: onOrAfter(addDays(visit, 3)) },
      { n: 6, step: "fpc3", what: "Book a walkthrough card", who: "Mail", on: onOrAfter(addDays(visit, 10)) },
      { n: 6, step: "email_book", what: "Book a walkthrough email", who: "Mac", on: onOrAfter(addDays(visit, 13)) },
      { n: 7, step: "call2", what: "Follow-up call 1", who: "VA", on: onOrAfter(addDays(visit, 17)) },
      { n: 7, step: "call3", what: "Follow-up call 2", who: "VA", on: onOrAfter(addDays(visit, 19)) },
      { n: 7, step: "call4", what: "Follow-up call 3", who: "VA", on: onOrAfter(addDays(visit, 22)) }];
  }
  /* action: advance (touch 4 done), hold (touch 4 again on `on`), skip (touch 4 can't happen, the mail goes on), stop (everything ends). */
  /* note: a visit at a January postcard office while the groups are apart. It is written down and starts nothing: that office already has its own series.
     A walkthrough they asked for, a no and a do-not-contact still count. */
  function handoff(outcome, day, channel, followUp, note) {
    var ch = D.CHANNELS[channel];
    if (note && outcome === "no_soliciting") return { action: "note", next: [], on: null, who: null, line: "Never visited again. Their postcards go on." };
    if (note && /^(left_card|met_manager|come_back)$/.test(outcome)) return { action: "note", next: [], on: null, who: null, line: "Kept as a note. This office is on the January postcard list, so nothing new starts." };
    if (!ch.facility) {
      if (outcome === "left_card") return { action: "refresh", on: onOrAfter(addDays(day, ch.again)), who: "Walker", line: "Check the card again " + shortDate(onOrAfter(addDays(day, ch.again))) + "." };
      if (outcome === "come_back") return { action: "hold", on: followUp || onOrAfter(addDays(day, 1)), who: "Walker", line: "Back on the list for " + shortDate(followUp || onOrAfter(addDays(day, 1))) + "." };
      if (outcome === "walkthrough") return { action: "stop", stop: "walkthrough", lead: "interested", on: onOrAfter(addDays(day, 1)), who: "VA", line: "The VA calls " + shortDate(onOrAfter(addDays(day, 1))) + " to set the walkthrough." };
      if (outcome === "met_manager") return { action: "refresh", on: onOrAfter(addDays(day, ch.again)), who: "Walker", line: "Noted. Check back " + shortDate(onOrAfter(addDays(day, ch.again))) + "." };
      return { action: "stop", stop: outcome, on: null, who: null, line: "Off the board list for good." };
    }
    if (outcome === "walkthrough") return { action: "stop", stop: "walkthrough", lead: "interested", on: onOrAfter(addDays(day, 1)), who: "VA", line: "All other touches stop. The VA calls " + shortDate(onOrAfter(addDays(day, 1))) + " to set the walkthrough." };
    if (outcome === "said_no") return { action: "stop", stop: "said no", lead: "lost", on: null, who: null, line: "All other touches stop." };
    if (outcome === "do_not_contact") return { action: "stop", stop: "do not contact", lead: "do_not_contact", on: null, who: null, line: "Nobody contacts them again: no visits, mail, email or calls." };
    if (outcome === "come_back") return { action: "hold", touch: 4, on: followUp || onOrAfter(addDays(day, 1)), who: "Walker", line: "Touch 4 waits. Back on the route " + shortDate(followUp || onOrAfter(addDays(day, 1))) + "." };
    var next = touchesAfter(day);
    if (outcome === "no_soliciting") return { action: "skip", touch: 4, next: next, on: next[0].on, who: next[0].who, line: "Never visited again. The mail series goes on." };
    if (channel === "group_homes") return { action: "advance", touch: 4, next: [], on: onOrAfter(addDays(day, 2)), who: "VA", line: "Written quote due " + shortDate(onOrAfter(addDays(day, 2))) + ", after Jack approves the price." };
    return { action: "advance", touch: 4, next: next, on: next[0].on, who: next[0].who, line: "Touch 4 done. Next: packet email " + shortDate(next[0].on) + ", then the card and 3 VA calls." };
  }

  // visits: newest per door wins (a correction is a new row that replaces the old one)
  function latest(visits) {
    var by = {};
    visits.slice().sort(function (a, b) { return a.at < b.at ? -1 : 1; }).forEach(function (v) { by[v.key + "|" + v.day] = v; });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (v) { return v.outcome !== "undone"; });
  }
  function isNote(v) { return !!(v.place && v.place.postcard); }
  // What the calls ended: {key: result}. A row marked "reopened" takes that step's answer back. do_not_contact beats the rest.
  function vaEnds(log) {
    var last = {}, out = {};
    (log || []).forEach(function (l) { last[l.key + "|" + l.visited + "|" + l.step] = l; });
    Object.keys(last).forEach(function (k) { var l = last[k]; if (/^(booked|said_no|do_not_contact|replied)$/.test(l.result) && out[l.key] !== "do_not_contact") out[l.key] = l.result; });
    return out;
  }
  var ENDED = { booked: "walkthrough booked", said_no: "said no", replied: "they answered" };
  function seenFrom(visits, va) {
    var s = {}, ends = vaEnds(va);
    latest(visits).sort(function (a, b) { return a.day < b.day ? -1 : 1; }).forEach(function (v) {
      var x = s[v.key] || (s[v.key] = { count: 0 }), h = handoff(v.outcome, v.day, v.channel, v.follow, isNote(v));
      x.last = v.day; x.walker = v.walkerName; x.back = v.outcome === "come_back";
      if (v.outcome !== "come_back") x.count++;
      if (v.outcome === "no_soliciting" || v.outcome === "do_not_contact") x.never = v.outcome;
      if (h.action === "stop" && !x.never) x.stopped = h.stop;
    });
    Object.keys(ends).forEach(function (k) { var x = s[k] || (s[k] = { count: 0 }); if (ends[k] === "do_not_contact") x.never = ends[k]; else if (!x.never) x.stopped = x.stopped || ENDED[ends[k]]; });   // a no by phone closes the door too
    return s;
  }
  var LINKEDIN_A_DAY = 10;
  // The VA's list: walkthroughs to set (first), then the three calls, then LinkedIn notes for named people, at most 10 a working day.
  function vaList(visits) {
    var out = [], li = [], all = latest(visits), top = {};
    all.forEach(function (v) { if (!top[v.key] || v.day > top[v.key]) top[v.key] = v.day; });   // a second visit starts the calls again: one series an office, never two
    all.forEach(function (v) {
      var h = handoff(v.outcome, v.day, v.channel, v.follow, isNote(v)), base = { key: v.key, name: v.name, contact: v.contact || "", note: v.note || "", from: v.walkerName, visited: v.day, channel: v.channel, outcome: v.outcome, sample: !!v.sample };
      if (v.day === top[v.key] && v.outcome === "walkthrough") out.push(Object.assign({ kind: "walkthrough", step: "set_walkthrough", what: "Set the walkthrough", on: h.on }, base));
      if (v.day === top[v.key]) (h.next || []).forEach(function (t) { if (t.who === "VA") out.push(Object.assign({ kind: "call", what: t.what, on: t.on, step: t.step }, base)); });
      if (v.outcome === "met_manager" && !isNote(v) && v.contact && D.CHANNELS[v.channel].facility) li.push({ v: v, base: base });
    });
    var used = {};
    li.sort(function (a, b) { return a.v.at < b.v.at ? -1 : 1; }).forEach(function (x) {
      var on = onOrAfter(addDays(x.v.day, 1)); while ((used[on] || 0) >= LINKEDIN_A_DAY) on = onOrAfter(addDays(on, 1));
      used[on] = (used[on] || 0) + 1;
      out.push(Object.assign({ kind: "linkedin", step: "linkedin", what: "LinkedIn note, by hand", on: on }, x.base));
    });
    var rank = { walkthrough: 0, call: 1, linkedin: 2 };
    return out.sort(function (a, b) { return a.on < b.on ? -1 : a.on > b.on ? 1 : rank[a.kind] - rank[b.kind]; });
  }
  // log: [{key, visited, step, result}] in time order. A finished step leaves the list; a yes, a no or do-not-contact clears that office's whole list.
  function vaOpen(list, log) {
    var done = {}, ended = vaEnds(log);
    (log || []).forEach(function (l) { done[l.key + "|" + l.visited + "|" + l.step] = l.result !== "reopened"; });
    return list.filter(function (t) { return !ended[t.key] && !done[t.key + "|" + t.visited + "|" + t.step]; });
  }
  // Every office gets all three calls, so the calls are split between callers. An office keeps the same caller for all three.
  function shareCalls(list, callers) {
    var who = {}, n = 0; callers = Math.max(1, callers || 1);
    list.forEach(function (t) { if (t.kind === "linkedin") return; if (who[t.key] == null) who[t.key] = n++ % callers; t.caller = who[t.key] + 1; });
    return list;
  }
  function callersFor(calls, perCaller) { return Math.max(1, Math.ceil(calls / Math.max(1, perCaller))); }

  // ------------------------------------------------------------------ hand-offs with the tools next door
  // Radar -> Walk Day. The file (or the copy Radar leaves in this browser) lists doors for one day. web/radar-core.js WALK_COLS.
  var RADAR_KEY = "radar.handoff.walkday.v1", NEED = ["radar_id", "day", "kind", "name", "address", "city", "lat", "lng"];
  var KIND_OF = { medical: "medical_offices", church: "churches", realty: "packet_drops", pm: "packet_drops" };
  function parseCsv(text) {
    var rows = [], row = [], v = "", q = false, i, c; text = String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    for (i = 0; i < text.length; i++) {
      c = text[i];
      if (q) { if (c !== '"') v += c; else if (text[i + 1] === '"') { v += '"'; i++; } else q = false; }
      else if (c === '"') q = true; else if (c === ",") { row.push(v); v = ""; } else if (c === "\n") { row.push(v); rows.push(row); row = []; v = ""; } else v += c;
    }
    if (v || row.length) { row.push(v); rows.push(row); }
    var head = (rows.shift() || []).map(function (h) { return h.trim(); });
    return rows.filter(function (r) { return r.join("").trim(); }).map(function (r) { var o = {}; head.forEach(function (h, k) { o[h] = String(r[k] == null ? "" : r[k]).replace(/^'(?=[=+@-])/, "").trim(); }); return o; });
  }
  function readRadar(input) {   // CSV text or Radar's {day, rows} -> {places, bad}. Throws when it is not a Radar file.
    var rows = typeof input === "string" ? parseCsv(input) : (input && input.rows) || [], bad = 0, places = [];
    if (!rows.length) throw new Error("That file has no doors in it.");
    if (NEED.some(function (k) { return !(k in rows[0]); })) throw new Error("That is not a Radar hand-off file. In Radar, use Hand a day to Walk Day.");
    rows.slice(0, 1000).forEach(function (r) {
      var lat = Number(r.lat), lng = Number(r.lng), day = String(r.day);
      if (!/^\d{4}-\d\d-\d\d$/.test(day) || isNaN(dt(day)) || !r.radar_id || !r.name || !/^\d/.test(r.address) || !r.city || !(lat > 43 && lat < 50) || !(lng > -98 && lng < -89)) { bad++; return; }
      var kind = D.KINDS[r.kind] ? r.kind : "office", ch = KIND_OF[kind] || "walk_ins";
      var p = toPlace({ channel: ch, kind: kind, name: String(r.name).slice(0, 120), address: String(r.address).slice(0, 160), city: cityName(r.city), zip: String(r.zip || "").slice(0, 5), lat: lat, lng: lng });
      p.radar_id = String(r.radar_id).slice(0, 80); p.radarDay = day; p.why = String(r.why || "").slice(0, 200); places.push(p);
    });
    return { places: places, bad: bad };
  }
  // have: doors handed over before. busy: keys and radar ids already planned or visited. A door goes in once, whatever day the second file names.
  function addRadar(have, incoming, busy, walkerId) {
    var known = Object.assign({}, busy), added = [], already = 0;
    have.forEach(function (p) { known[p.key] = 1; known[p.radar_id] = 1; });
    incoming.forEach(function (p) { if (known[p.key] || known[p.radar_id]) { already++; return; } known[p.key] = known[p.radar_id] = 1; added.push(Object.assign({}, p, { radarWalker: walkerId })); });
    return { rows: have.concat(added), added: added.length, already: already };
  }
  function radarPicks(rows) { var o = {}; rows.forEach(function (p) { var k = p.radarWalker + "|" + p.radarDay; (o[k] = o[k] || []).push(p); }); return o; }

  // Walk Day -> Same-day proposal: one row for each office that wants a walkthrough. docs/SAME-DAY-PROPOSAL.md has the contract.
  var PROPOSAL_KEY = "fos.walkthrough-wanted.v1";
  function proposalKey(key) { return key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 76); }
  function proposalRow(v) {
    var p = v.place || {}, a = p.address ? p.address + ", " + p.city + ", MN" + (p.zip ? " " + p.zip : "") : "";
    var note = [v.note, v.cleaner && "Cleaned now by " + v.cleaner + ".", v.contract && "Contract ends " + v.contract + "."].filter(Boolean).join(" ");
    return { key: proposalKey(v.key), name: v.name || p.name || "", address: a, zip: p.zip || "", contact: v.contact || "", title: v.role || "", phone: v.phone || "", note: note, channel: v.channel, at: v.at, wanted_at: v.at, source: "Walk Day" };
  }
  // rows: what is in the shared list now. Adds or refreshes ours, leaves everyone else's alone. gone: offices whose walkthrough was undone here.
  function proposalList(rows, visits, skipId, gone) {
    rows = Array.isArray(rows) ? rows.slice() : [];
    var drop = {}; (gone || []).forEach(function (k) { drop[proposalKey(k)] = 1; });
    rows = rows.filter(function (r) { return !(r && drop[r.key] && r.source === "Walk Day"); });
    latest(visits).forEach(function (v) {
      if (v.outcome !== "walkthrough" || v.id === skipId) return; var n = proposalRow(v); if (!n.name) return;
      var i = rows.findIndex(function (r) { return r && r.key === n.key; }); if (i < 0) rows.push(n); else rows[i] = Object.assign({}, rows[i], n);
    });
    return rows;
  }

  // Follow-up calls a day once the walkers are in full swing, less the share that stops.
  function vaLoad(perDay, stopShare) { return Math.round(perDay * 3 * (1 - (stopShare || 0))); }

  function results(visits) {
    var by = {};
    latest(visits).forEach(function (v) {
      var r = by[v.channel] || (by[v.channel] = { channel: v.channel, visits: 0, left_card: 0, met_manager: 0, walkthrough: 0, come_back: 0, no_soliciting: 0, said_no: 0, do_not_contact: 0, photos: 0 });
      r.visits++; r[v.outcome]++; if (v.photo) r.photos++;
    });
    return Object.keys(D.CHANNELS).filter(function (k) { return by[k]; }).map(function (k) { return by[k]; });
  }
  function insertFor(p) { return D.KIT.channels.indexOf(p.channel) < 0 ? null : D.KIT.insert[p.kind] || "office"; }
  // mode "kit": Emily's desk packets, and folders only for the managers she is likely to meet. Anything else: each channel's own pieces.
  function packing(stops, mode, talkShare) {
    if (mode !== "kit") return pieces(stops);
    var by = {}, n = 0, out = [], more = function (x) { return Math.ceil(+(x * 1.1).toFixed(6)); };
    stops.forEach(function (p) { var k = insertFor(p); if (k) { by[k] = (by[k] || 0) + 1; n++; } });
    ["office", "building"].forEach(function (k) { if (by[k]) out.push({ item: "Desk packet, " + k + " insert", need: by[k], take: more(by[k]), note: D.KIT.packet }); });
    var met = Math.ceil(+(n * (talkShare == null ? TIMES.talkShare : talkShare)).toFixed(6)); if (met) out.push({ item: "Manager folder", need: met, take: more(met), note: D.KIT.folder });
    return out.concat(pieces(stops.filter(function (p) { return !insertFor(p); })));
  }
  function handOver(p, mode) {
    var k = mode === "kit" && insertFor(p); if (k) return "Leave the desk packet with the " + k + " insert. Meet the manager? Add the folder.";
    return "Hand over: " + D.CHANNELS[p.channel].bring.map(function (b) { return b[0]; }).join(", ") + ".";
  }
  function pieces(stops) {   // what goes in the bag, plus 10 percent spare on paper
    var by = {};
    stops.forEach(function (p) { D.CHANNELS[p.channel].bring.forEach(function (b) { by[b[0]] = (by[b[0]] || 0) + b[1]; }); });
    return Object.keys(by).map(function (k) { var once = /insurance|sanitizer/i.test(k), n = once ? 1 : by[k]; return { item: k, need: n, take: once ? 1 : n + Math.ceil(n * 0.1) }; }).sort(function (a, b) { return b.take - a.take; });
  }
  function lineFor(p, me, crewNear) {
    var k = D.KINDS[p.kind];
    return { say: k.say.replace(/\[\[(.*?)\]\]/g, crewNear ? "$1" : "").replace("{me}", me), ask: k.ask, src: k.src, label: k.label, window: k.window };
  }
  function dropLabel(p) { return D.CHANNELS[p.channel].drop; }
  function outcomeLabel(o, channel) { return o === "left_card" && channel ? D.CHANNELS[channel].drop : OUTCOMES[o].label; }

  var WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MO = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function shortDate(day) { var d = dt(day); return WD[d.getUTCDay()] + " " + MO[d.getUTCMonth()] + " " + d.getUTCDate(); }

  var api = { mark: mark, marksFor: marksFor, readGroup: readGroup, allMarks: allMarks, inGroup: inGroup, apart: apart, isNote: isNote, UNREAD: UNREAD,
    OUTCOMES: OUTCOMES, MAIN: MAIN, TIMES: TIMES, LINKEDIN_A_DAY: LINKEDIN_A_DAY, addDays: addDays, dow: dow, isWorkday: isWorkday, onOrAfter: onOrAfter, workdays: workdays, diff: diff, splitAddress: splitAddress,
    cityName: cityName, insertFor: insertFor, handOver: handOver, shareCalls: shareCalls, callersFor: callersFor, RADAR_KEY: RADAR_KEY, readRadar: readRadar, addRadar: addRadar, radarPicks: radarPicks, readRoutes: readRoutes,
    PROPOSAL_KEY: PROPOSAL_KEY, proposalKey: proposalKey, proposalRow: proposalRow, proposalList: proposalList, placeKey: placeKey, toPlace: toPlace, miles: miles, permitFor: permitFor, dayPermits: dayPermits, isTower: isTower, gate: gate, NOT_THEIRS: NOT_THEIRS, spotOf: spotOf, buildings: buildings, route: route, estimate: estimate, planDay: planDay, planWeeks: planWeeks, runway: runway,
    mailDates: mailDates, touchesAfter: touchesAfter, handoff: handoff, latest: latest, seenFrom: seenFrom, vaEnds: vaEnds, vaList: vaList, vaOpen: vaOpen, vaLoad: vaLoad, results: results, packing: packing, lineFor: lineFor,
    dropLabel: dropLabel, outcomeLabel: outcomeLabel, shortDate: shortDate, clock: clock, floorOf: floorOf };
  root.WalkDayCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
