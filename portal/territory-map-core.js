/* Territory Map rules (pure, tested in src/lib/__tests__/territoryMap.test.ts). Owner: Jack (built by Claude 2026-12-22).
   Who visits which office, on which day. The areas come from territory-map-areas.js; who holds them is a list of saved changes that only grows.
     officesFor()   THE ONE FUNCTION WALK DAY USES: the offices one person may visit on one day
     ownerOf()      the one person for one office on one day, and why: a manager moved it, an open follow-up, or the area
     areaOf()       every office is in exactly one area, also one that is not on the list yet
     daysOf()       days of work, with Walk Day's own route and minutes
     outlook()      plays the days ahead with Walk Day's own planner: who runs out when
     suggestJoin(), suggestLeave()   which areas should move; problems() refuses a plan that leaves an office with nobody
     results()      counts by area and by person, only from things that happened
   state: { map, changes, visits, settings: {times, skipDowntown, hold}, group, cities, people: {id: {name, sample}} }
   change: { seq, batch, kind, from, at, by, note } plus  join {who, perDay}  leave {who}  area {area, to}  office {key, to}  undo {undoes}
     from = the first day it counts. leave: from = the first day they are gone. Nothing is ever edited or removed; undo is one more line.
   The server follows the same rules: territory_owner() in the migration. Nothing here reads a clock, a phone or the network. */
(function (root) {
  "use strict";
  var need = function (g, f) { return root[g] || (typeof require !== "undefined" ? require(f) : null); };
  var D = need("WalkDayData", "./walk-day-data.js"), C = need("WalkDayCore", "./walk-day-core.js");
  /* Questions for Jack. Each has a starting answer that can be changed on the page, and stays marked "Jack has not decided" until the owner says so. options: [value, words]
     hold: days an office stays with the person who left a packet or talked there (0 = until a manager moves it). 24: Walk Day's last follow-up call is 22 days after the visit; two more cover a weekend. */
  var ASKS = [
    { key: "hold", start: 24, ask: "How long does an office stay with the person who visited?", options: [[24, "24 days, until the three calls are done"], [12, "12 days"], [0, "Until a manager moves it"]] },
    { key: "marketers", start: 1, ask: "How many field marketers start in February?", options: [[0, "None yet"], [1, "One"], [2, "Two"], [3, "Three"]] },
    { key: "cities", start: 15, ask: "When should this page ask for the next cities?", options: [[10, "10 working days before the list ends"], [15, "15 working days before"], [25, "25 working days before"], [0, "Never"]] },
    { key: "downtown", start: 0, ask: "Do people walk into downtown shared buildings?", options: [[0, "No, most need a badge"], [1, "Yes"]] }];
  function answers(rows) {   // the newest answer for each question: {key: {value, decided, by, at}}
    var o = {}; ASKS.forEach(function (q) { o[q.key] = { value: q.start, decided: false }; }); (rows || []).forEach(function (r) { if (o[r.key]) o[r.key] = { value: r.value, decided: !!r.decided, by: r.by, at: r.at }; }); return o;
  }
  function holdFrom(rows) { return answers(rows).hold.value; }
  var HOLD_DAYS = ASKS[0].start;
  // When to warn. One place, plain numbers.
  var WARN = { areaDays: 3, personDays: 10, gapDays: 5, gapTimes: 1.5 };
  var SAMPLE = "Sample";

  // ------------------------------------------------------------------ areas
  function area(map, id) { for (var i = 0; i < map.areas.length; i++) if (map.areas[i].id === id) return map.areas[i]; return null; }
  function areaOf(map, p) {   // the saved list first; an office that is not on it goes by its ZIP code or its place on the map
    var b = p.building || C.toPlace(Object.assign({}, p)).building, a = map.buildings[b]; if (a) return a;
    var best = null, v = Infinity;
    for (var i = 0; i < map.areas.length; i++) { var z = map.areas[i]; if (z.zips) { if (p.zip && z.zips.indexOf(p.zip) >= 0) return z.id; continue; } if (typeof p.lat !== "number" || typeof p.lng !== "number") continue; var q = pull(map, z, p.lat, p.lng); if (q < v) { v = q; best = z.id; } }
    return best;
  }
  function pull(map, z, lat, lng) { return Math.pow((z.lng - lng) * map.scale.lng, 2) + Math.pow((z.lat - lat) * map.scale.lat, 2) - z.pull; }
  function stand(map, p) { var s = map.spots[p.building]; return s && (p.lat !== s[0] || p.lng !== s[1]) ? Object.assign({}, p, { lat: s[0], lng: s[1] }) : p; }   // the building's real spot, when one listing has it wrong
  // The shape to draw: everything nearer to this center (less its pull) than to any other, inside the outline.
  function shapes(map, outline) {
    var out = {};
    map.areas.forEach(function (a) {
      if (a.zips) return; var poly = outline.slice();
      map.areas.forEach(function (o) {
        if (o === a || o.zips || !poly.length) return;
        var f = function (p) { return pull(map, a, p[0], p[1]) - pull(map, o, p[0], p[1]); }, next = [];
        poly.forEach(function (p, i) { var q = poly[(i + 1) % poly.length], x = f(p), y = f(q); if (x <= 0) next.push(p); if ((x < 0 && y > 0) || (x > 0 && y < 0)) { var t = x / (x - y); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } });
        poly = next;
      });
      out[a.id] = poly;
    });
    return out;
  }
  function outline(points, miles) {   // the hull around the offices, pushed out a little. points: [lat, lng]
    var sx = 48.96, sy = 69, p = []; points.forEach(function (q) { for (var i = 0; i < 12; i++) p.push([q[0] + Math.sin(i * Math.PI / 6) * miles / sy, q[1] + Math.cos(i * Math.PI / 6) * miles / sx]); });
    p.sort(function (a, b) { return a[1] - b[1] || a[0] - b[0]; });
    var turn = function (o, a, b) { return (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]); }, half = function (l) { var h = []; l.forEach(function (q) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }); h.pop(); return h; };
    return half(p).concat(half(p.slice().reverse()));
  }

  // ------------------------------------------------------------------ changes -> who holds what
  function live(changes) { var off = {}; changes.forEach(function (c) { if (c.kind === "undo") off[c.undoes] = 1; }); return changes.filter(function (c) { return c.kind !== "undo" && !off[c.batch]; }); }
  function newest(a, b) { return a.from === b.from ? a.seq - b.seq : a.from < b.from ? -1 : 1; }   // the later first day wins; same day, the later save
  // Read once, ask often. Every question below goes through this.
  function book(state) {
    var l = live(state.changes).sort(newest), b = { areas: {}, offices: {}, who: {}, last: {}, hold: state.settings && state.settings.hold != null ? state.settings.hold : HOLD_DAYS };
    l.forEach(function (c) {
      if (c.kind === "area") (b.areas[c.area] = b.areas[c.area] || []).push(c);
      if (c.kind === "office") (b.offices[c.key] = b.offices[c.key] || []).push(c);
      if (c.kind === "join" || c.kind === "leave") (b.who[c.who] = b.who[c.who] || []).push(c);
    });
    C.latest(state.visits || []).sort(function (x, y) { return x.day === y.day ? (x.at < y.at ? -1 : 1) : x.day < y.day ? -1 : 1; }).forEach(function (v) { (b.last[v.key] = b.last[v.key] || []).push(v); });
    return b;
  }
  function on(list, day) { var r = null; (list || []).forEach(function (c) { if (c.from <= day) r = c; }); return r; }
  function working(b, who, day) { var c = on(b.who[who], day); return !!c && c.kind === "join"; }
  function areaOwner(b, id, day) { var c = on(b.areas[id], day); return c ? c.to : null; }
  // An office someone is still following up stays with them. "Come back" and "walkthrough wanted" stay until a manager moves them; a packet or a talk for the length of the call series.
  function followUp(b, key, day) {
    var v = null; (b.last[key] || []).forEach(function (x) { if (x.day <= day) v = x; });
    if (!v || C.isNote(v) || !(D.CHANNELS[v.channel] || {}).facility) return null;
    if (v.outcome === "come_back" || v.outcome === "walkthrough") return v;
    return /^(left_card|met_manager)$/.test(v.outcome) && (!b.hold || C.diff(v.day, day) <= b.hold) ? v : null;
  }
  function owner(state, b, p, day) {
    var m = on(b.offices[p.key], day); if (m && working(b, m.to, day)) return { who: m.to, why: "moved" };
    var f = followUp(b, p.key, day); if (f && !f.walker) return { who: null, why: "follow-up", visit: f };   // the server hides who from other walkers: not theirs
    if (f && working(b, f.walker, day)) return { who: f.walker, why: "follow-up", visit: f };
    var a = areaOf(state.map, p), w = a && areaOwner(b, a, day);
    return w && working(b, w, day) ? { who: w, why: "area", area: a } : { who: null, why: "nobody", area: a };
  }
  function ownerOf(state, p, day) { return owner(state, book(state), p, day); }
  // The one function Walk Day asks. pool: Walk Day's places. Everything it returns belongs to this person that day and to nobody else.
  function officesFor(state, who, day, pool) { var b = book(state); return pool.filter(function (p) { return owner(state, b, p, day).who === who; }); }

  function people(state, day) {   // everyone who has a line, with their dates
    var b = book(state); return Object.keys(b.who).map(function (id) {
      var l = b.who[id], j = l.filter(function (c) { return c.kind === "join"; }), lv = l.filter(function (c) { return c.kind === "leave"; }), first = j[0], now = on(l, day) || first || l[0], info = (state.people || {})[id] || {};
      var gone = lv.filter(function (c) { return !j.some(function (x) { return newest(c, x) < 0; }); })[0];
      return { id: id, name: info.name || "Someone", sample: !!info.sample, from: first ? first.from : null, perDay: (now.kind === "join" ? now : first || {}).perDay || 50, last: gone ? C.addDays(gone.from, -1) : null, working: working(b, id, day), areas: state.map.areas.filter(function (a) { return areaOwner(b, a.id, day) === id; }).map(function (a) { return a.id; }) };
    }).sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : a.name < b.name ? -1 : 1; });
  }
  // What is wrong with a plan, in plain words. Empty = every area has one working person from the first day on.
  function problems(state) {
    var b = book(state), days = {}, out = [], start = null;
    live(state.changes).forEach(function (c) { days[c.from] = 1; if (c.kind === "join" && (!start || c.from < start)) start = c.from; });
    if (!start) return [];
    Object.keys(days).sort().forEach(function (d) {
      if (d < start) return; var none = state.map.areas.filter(function (a) { var w = areaOwner(b, a.id, d); return !w || !working(b, w, d); });
      if (none.length) out.push((none.length === 1 ? "Area " + none[0].n + " has" : none.length + " areas have") + " nobody from " + C.shortDate(d) + ".");
    });
    return out;
  }
  function nextSeq(changes) { return changes.reduce(function (a, c) { return Math.max(a, c.seq); }, 0) + 1; }
  /* A save = one batch of lines. today: nothing that already counts can be changed, so history stays true. Throws in plain words; returns the new list. */
  function save(state, rows, info) {
    if (!rows.length) throw new Error("Nothing changed.");
    rows.forEach(function (r) {
      if (!/^\d{4}-\d\d-\d\d$/.test(r.from || "")) throw new Error("Pick a day.");
      if (r.from < info.today) throw new Error("That day has passed. Pick today or later.");
      if (r.kind === "area" && !area(state.map, r.area)) throw new Error("That area is not on the map.");
    });
    var n = nextSeq(state.changes), next = state.changes.concat(rows.map(function (r, i) { return Object.assign({ seq: n + i, batch: info.batch, at: info.at, by: info.by, note: info.note || "" }, r); }));
    var bad = problems(Object.assign({}, state, { changes: next })); if (bad.length) throw new Error(bad[0]);
    return next;
  }
  function undo(state, batch, info) {
    var rows = state.changes.filter(function (c) { return c.batch === batch; });
    if (!rows.length || !live(state.changes).some(function (c) { return c.batch === batch; })) throw new Error("That change is already undone.");
    if (rows.some(function (c) { return c.from <= info.today; })) throw new Error("That change has already started. Make a new change instead, so the history stays true.");
    var next = state.changes.concat([{ seq: nextSeq(state.changes), batch: info.batch, at: info.at, by: info.by, note: "", kind: "undo", undoes: batch, from: info.today }]);
    var bad = problems(Object.assign({}, state, { changes: next })); if (bad.length) throw new Error("Undo the later change first. " + bad[0]);
    return next;
  }

  // ------------------------------------------------------------------ offices left and days of work
  // Why an office is not on the to-do list: badge (downtown shared building), postcard (January list), blocked (city), visited, closed. "" = still to visit.
  function outOf(state, p, seen) {
    var x = seen[p.key];
    if (x && (x.never || x.stopped)) return "closed"; if (x && !x.back) return "visited";
    if (C.apart(p, state.group)) return "postcard";
    if (state.settings.skipDowntown !== false && C.isTower(p)) return "badge";
    if (((state.cities || {})[p.city] || {}).blocked) return "blocked";
    return "";
  }
  function isOffice(p) { return !!D.CHANNELS[p.channel].facility && p.kind !== "group_home"; }
  function seenOn(state, day) { return C.seenFrom((state.visits || []).filter(function (v) { return v.day <= day; }), logTo(state, day)); }
  function logTo(state, day) { return (state.va || []).filter(function (l) { return String(l.at || l.visited).slice(0, 10) <= day; }); }   // a no or a yes by phone closes the door too, as in Walk Day
  function left(state, pool, day) { var s = seenOn(state, day); return pool.filter(function (p) { return isOffice(p) && !outOf(state, p, s); }); }
  var memo = {}, kept = 0;
  /* Days of work for one set of offices: Walk Day's own route and minutes, or the visits-a-day number, whichever is slower. The drive out is counted every day. */
  function daysOf(state, places, perDay, base) {
    if (!places.length) return 0;
    var t = Object.assign({}, C.TIMES, state.settings.times), k = perDay + JSON.stringify(state.settings.times || 0) + C.mark(places.map(function (p) { return p.key; }).sort().join()); if (memo[k] != null) return memo[k];
    var r = C.route(places.map(function (p) { return stand(state.map, p); }), base, t), e = C.estimate(r, base, t), out = C.miles(base, r.spots[0]) * 1.3 / t.driveMph * 60, hm = function (x) { return +x.slice(0, 2) * 60 + +x.slice(3, 5); };
    var room = Math.max(60, hm(t.end) - hm(t.start) - t.lunch - out), d = Math.max(places.length / perDay, (e.travel + e.doors - out) / room);
    if (++kept > 4000) { memo = {}; kept = 0; } return memo[k] = d;
  }
  function byArea(state, places) { var o = {}; state.map.areas.forEach(function (a) { o[a.id] = []; }); places.forEach(function (p) { var a = areaOf(state.map, p); if (a) o[a].push(p); }); return o; }

  /* Plays Walk Day forward, day by day: each person gets their own offices and Walk Day builds the route. No list of postcard offices = no route, the same as Walk Day.
     until: stop before this day and say what is left. Returns {ok, done: {key: {who, day}}, ends: {who: last day with work}, areaEnds: {area: day}, days: {who: n}, left} */
  function outlook(state, pool, from, base, until) {
    var b = book(state), out = { ok: true, done: {}, ends: {}, short: {}, areaEnds: {}, days: {} }, day = C.onOrAfter(from), todo = left(state, pool, from).map(function (p) { return stand(state.map, p); }), areaIn = {}, n = 0, stop = until || C.addDays(from, 900);
    if (!state.group) return { ok: false, done: {}, ends: {}, short: {}, areaEnds: {}, days: {}, left: todo };
    todo.forEach(function (p) { areaIn[p.key] = areaOf(state.map, p); });
    var lastChange = live(state.changes).reduce(function (a, c) { return c.from > a ? c.from : a; }, "");
    while (todo.length && day < stop && n++ < 600) {
      var mine = {}, took = {}, any = false;
      todo.forEach(function (p) { var w = owner(state, b, p, day).who; if (w) (mine[w] = mine[w] || []).push(p); });
      Object.keys(mine).forEach(function (w) {
        var per = on(b.who[w], day).perDay || 50, r = C.planDay(mine[w], { walker: w, day: day, start: base, target: per, addOns: 0, skipDowntown: state.settings.skipDowntown !== false, times: state.settings.times, ctx: { group: state.group, cities: state.cities } });
        if (!r.stops.length) return; any = true; out.days[w] = (out.days[w] || 0) + 1; out.ends[w] = day; if (r.stops.length < per && !out.short[w]) out.short[w] = day;
        r.stops.forEach(function (p) { took[p.key] = 1; out.done[p.key] = { who: w, day: day }; out.areaEnds[areaIn[p.key]] = day; });
      });
      if (any) todo = todo.filter(function (p) { return !took[p.key]; });
      else if (day >= lastChange && C.dow(day) > 1 && C.dow(day) < 5) break;   // nobody can take what is left (churches are Tuesday to Thursday, so a Monday or Friday proves nothing)
      day = C.onOrAfter(C.addDays(day, 1));
    }
    var open = {}; todo.forEach(function (p) { open[areaIn[p.key]] = 1; }); Object.keys(open).forEach(function (a) { delete out.areaEnds[a]; });
    out.left = todo; return out;
  }

  // ------------------------------------------------------------------ who should get what
  function loads(state, pool, day, base, today) {   // days of work left in every area on a day: what is there now, less what Walk Day will have done by then
    var l = day > today && state.group ? outlook(state, pool, today, base, day).left : left(state, pool, day), by = byArea(state, l), o = {};
    state.map.areas.forEach(function (a) { o[a.id] = { places: by[a.id], offices: by[a.id].length, days: daysOf(state, by[a.id], 50, base) }; }); return o;
  }
  function near(map, id, ids) { var a = area(map, id).at, m = 0; if (!ids.length) return 0; ids.forEach(function (x) { m += C.miles(a, area(map, x).at); }); return m / ids.length; }
  /* Moves areas from the person with the most days to the one with the least, for as long as that makes the longest list shorter.
     from: only these people give areas up (null = anyone). to: only these people get them. Prefers areas next to what the person already has. */
  function balance(map, load, have, pace, give, get) {
    var t = function (w) { return have[w].reduce(function (a, x) { return a + load[x].days; }, 0) * 50 / pace[w]; }, moves = {}, guard = 0;
    while (guard++ < 200) {
      var top = null, low = null; give.forEach(function (w) { if (!top || t(w) > t(top)) top = w; }); get.forEach(function (w) { if (!low || t(w) < t(low)) low = w; });
      if (!top || !low || top === low) break;
      var best = null; have[top].forEach(function (x) {
        if (!load[x].offices) return; var a = t(top) - load[x].days * 50 / pace[top], b = t(low) + load[x].days * 50 / pace[low]; if (Math.max(a, b) >= t(top) - 0.05) return;
        var s = Math.max(a, b) + near(map, x, have[low]) * 0.35 - near(map, x, have[top].filter(function (y) { return y !== x; })) * 0.12; if (!best || s < best.s) best = { s: s, x: x };
      });
      if (!best) break; have[top].splice(have[top].indexOf(best.x), 1); have[low].push(best.x); moves[best.x] = low;
    }
    return moves;
  }
  // Then trades areas, one or two at a time, while that makes the days more even or the driving shorter. An area only ever sits with the person who had it or with somebody new.
  function settle(map, load, had, have, pace, news) {
    var ids = [], at = {}, old = {}, team = Object.keys(have); Object.keys(had).forEach(function (w) { had[w].forEach(function (x) { old[x] = w; }); });
    team.forEach(function (w) { have[w].forEach(function (x) { at[x] = w; if (load[x].offices) ids.push(x); }); }); ids.sort();
    function spread(l) { var todo = l.slice(1), in_ = l.slice(0, 1), m = 0; while (todo.length) { var b = 1e9, k = 0; todo.forEach(function (x, i) { in_.forEach(function (y) { var d = C.miles(area(map, x).at, area(map, y).at); if (d < b) { b = d; k = i; } }); }); m += b; in_.push(todo.splice(k, 1)[0]); } return m; }   // the shortest line that joins them
    function cost() { var t = team.map(function (w) { return ids.reduce(function (a, x) { return a + (at[x] === w ? load[x].days : 0); }, 0) * 50 / pace[w]; }), gap = Math.max.apply(0, t) - Math.min.apply(0, t), miles = team.reduce(function (a, w) { return a + spread(ids.filter(function (x) { return at[x] === w; })); }, 0); return gap * 0.5 + Math.max(0, gap - 0.24 * Math.max.apply(0, t)) * 30 + miles; }
    function may(x, w) { return w === old[x] || news.indexOf(w) >= 0; }
    var best = cost(), again = true, n = 0;
    while (again && n++ < 60) {
      again = false; var pick = null, a, b;
      ids.forEach(function (x) { a = at[x]; team.forEach(function (w) { if (w === a || !may(x, w)) return; at[x] = w; var c = cost(); if (c < best - 1e-6) { best = c; pick = [[x, w]]; }
        ids.forEach(function (y) { b = at[y]; if (y === x) return; team.forEach(function (v) { if (v === b || !may(y, v)) return; at[y] = v; var d = cost(); if (d < best - 1e-6) { best = d; pick = [[x, w], [y, v]]; } }); at[y] = b; });
      }); at[x] = a; });
      if (pick) { pick.forEach(function (p) { at[p[0]] = p[1]; }); again = true; }
    }
    var o = {}; ids.forEach(function (x) { if (at[x] !== old[x]) o[x] = at[x]; }); return o;
  }
  function holding(state, day) { var o = {}, pace = {}; people(state, day).forEach(function (p) { if (p.working) { o[p.id] = p.areas.slice(); pace[p.id] = p.perDay; } }); return { have: o, pace: pace }; }
  // joins: [{who, perDay}], all starting on `day`. Returns the lines to save.
  function suggestJoin(state, pool, joins, day, base, today) {
    var h = holding(state, day), rows = joins.map(function (j) { return { kind: "join", who: j.who, perDay: j.perDay, from: day }; }), old = Object.keys(h.have);
    joins.forEach(function (j) { h.have[j.who] = h.have[j.who] || []; h.pace[j.who] = j.perDay; });
    if (!old.length) return rows.concat(state.map.areas.map(function (a) { return { kind: "area", area: a.id, to: joins[0].who, from: day }; }));   // the first person holds everything
    var load = loads(state, pool, day, base, today), news = joins.map(function (j) { return j.who; }), had = {}; old.forEach(function (w) { had[w] = h.have[w].slice(); });
    balance(state.map, load, h.have, h.pace, old, news); var m = settle(state.map, load, had, h.have, h.pace, news);
    return rows.concat(Object.keys(m).map(function (a) { return { kind: "area", area: a, to: m[a], from: day }; }));
  }
  // last: their last day. Their areas go to the people who have the least, from the next day. Areas promised to them for later move too.
  function suggestLeave(state, pool, who, last, base, today) {
    var day = C.addDays(last, 1), h = holding(state, day), mine = h.have[who] || [], rows = [{ kind: "leave", who: who, from: day }], load = loads(state, pool, day, base, today), b = book(state); delete h.have[who];
    var team = Object.keys(h.have); if (!team.length) return rows;
    var t = function (w) { return h.have[w].reduce(function (a, x) { return a + load[x].days; }, 0) * 50 / h.pace[w]; };
    mine.slice().sort(function (a, c) { return load[c].days - load[a].days; }).forEach(function (x) { var to = team.slice().sort(function (p, q) { return (t(p) + near(state.map, x, h.have[p]) * 0.25) - (t(q) + near(state.map, x, h.have[q]) * 0.25); })[0]; h.have[to].push(x); rows.push({ kind: "area", area: x, to: to, from: day }); });
    state.map.areas.forEach(function (a) { (b.areas[a.id] || []).forEach(function (c) { if (c.to === who && c.from > day) rows.push({ kind: "area", area: a.id, to: (rows.filter(function (r) { return r.area === a.id; })[0] || { to: areaOwner(b, a.id, day) }).to, from: c.from }); }); });
    return rows;
  }
  // Before and after, for the same day. {people: [{id, before: {areas, offices, days}, after: {...}}], follow: offices that stay behind because of an open follow-up}
  function effect(state, next, pool, day, base, today) {
    var load = loads(state, pool, day, base, today), ids = {}, A = people(state, day), B = people(next, day), sum = function (p) { var o = { areas: p && p.working ? p.areas : [], offices: 0, days: 0 }; o.areas.forEach(function (a) { o.offices += load[a].offices; o.days += load[a].days * 50 / p.perDay; }); return o; };
    A.concat(B).forEach(function (p) { ids[p.id] = p; }); var get = function (l, id) { return l.filter(function (p) { return p.id === id; })[0]; };
    var b0 = book(state), b1 = book(next), stay = {}, pass = {}; Object.keys(b1.last).forEach(function (k) {
      var f = followUp(b1, k, day); if (!f) return; var p = { key: k, building: k.split("|").slice(0, 2).join("|"), lat: null }, was = owner(state, b0, p, day), is = owner(next, b1, p, day), a = areaOf(state.map, p);
      if (is.who && was.who !== is.who) pass[is.who] = (pass[is.who] || 0) + 1; else if (is.why === "follow-up" && a && areaOwner(b1, a, day) !== is.who && areaOwner(b0, a, day) === is.who) stay[is.who] = (stay[is.who] || 0) + 1;
    });
    return { day: day, people: Object.keys(ids).map(function (id) { var x = get(A, id), y = get(B, id); return { id: id, name: ids[id].name, sample: ids[id].sample, before: sum(x), after: sum(y), working: !!(y && y.working) }; }).filter(function (p) { return p.before.areas.length || p.after.areas.length || p.working; }), stay: stay, pass: pass };
  }

  // ------------------------------------------------------------------ warnings
  // rows: [{id, name, working, days}] people; areas: [{id, n, name, days, offices, total, who}]
  function warnings(rows, areas) {
    var out = [], p = rows.filter(function (r) { return r.working; }), d1 = function (n) { return n < 0.1 ? "less than an hour" : n < 1 ? "less than a day" : Math.round(n * 10) / 10 + " days"; };
    p.forEach(function (r) { if (r.days <= WARN.personDays) out.push({ kind: "person", id: r.id, line: r.days ? r.name + " has " + d1(r.days) + " of work left" + (r.ends ? ", through " + C.shortDate(r.ends) : "") + "." : r.name + " has no offices left.", fix: "Give them another area, or load more cities." }); });
    if (p.length > 1) {
      var s = p.slice().sort(function (a, b) { return b.days - a.days; }), hi = s[0], lo = s[s.length - 1];
      if (hi.days - lo.days >= WARN.gapDays && hi.days >= lo.days * WARN.gapTimes) out.push({ kind: "gap", id: hi.id, line: hi.name + " has " + d1(hi.days) + " of work left. " + lo.name + " has " + d1(lo.days) + ".", fix: "Move an area from the first to the second." });
    }
    areas.forEach(function (a) { if (a.total && a.days <= WARN.areaDays && !a.badge) out.push({ kind: "area", id: a.id, line: "Area " + a.n + ", " + a.name + ", " + (a.offices ? "has " + a.offices + " office" + (a.offices === 1 ? "" : "s") + " left, " + d1(a.days) + " of work." : "is finished."), fix: "" }); });
    return out;
  }

  // The list ends: when to load the next cities. ends: the last day with work; lead: working days before it (0 = never ask).
  function nextCities(ends, lead) { if (!ends || !lead) return null; var d = ends, n = 0; while (n < lead) { d = C.addDays(d, -1); if (C.isWorkday(d)) n++; } return d; }

  // ------------------------------------------------------------------ results: only things that happened
  var COUNTS = ["visits", "talks", "wanted", "booked", "proposals", "signed"];
  function zero() { var o = {}; COUNTS.forEach(function (k) { o[k] = 0; }); return o; }
  /* visits: Walk Day's visits. va: what the VA logged about them. proposals: Same-day proposal's walkthroughs. A visit counts for the person who made it and the area the office is in,
     also after the area moves. A proposal or a signature counts for the last person who visited that office before it; with no visit it goes on its own line. */
  function results(state, day) {
    var o = { areas: {}, people: {}, other: zero(), outside: zero(), all: zero(), sample: 0 }, info = {}, by = {}, booked = {};
    state.map.areas.forEach(function (a) { o.areas[a.id] = zero(); });
    function add(k, areaId, who) { o.all[k]++; (o.areas[areaId] || o.outside)[k]++; (who ? (o.people[who] = o.people[who] || zero()) : o.other)[k]++; }
    var place = function (key) { return { key: key, building: key.split("|").slice(0, 2).join("|") }; };
    C.latest(state.visits || []).filter(function (v) { return v.day <= day && (D.CHANNELS[v.channel] || {}).facility; }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }).forEach(function (v) {
      var a = areaOf(state.map, Object.assign(place(v.key), { zip: (v.place || {}).zip })), x = info[v.key + "|" + v.day] = { area: a, who: v.walker, key: v.key, day: v.day }; (by[v.key] = by[v.key] || []).push(x);
      if (v.sample) o.sample++; add("visits", a, v.walker); if (/^(met_manager|walkthrough)$/.test(v.outcome)) add("talks", a, v.walker); if (v.outcome === "walkthrough") add("wanted", a, v.walker);
    });
    var said = {}; logTo(state, day).forEach(function (l) { said[l.key + "|" + l.visited + "|" + l.step] = l; });   // the newest answer to each call; "reopened" takes a booking back
    Object.keys(said).forEach(function (k) { var l = said[k], x = info[l.key + "|" + l.visited]; if (x && l.result === "booked" && !booked[l.key]) { booked[l.key] = 1; add("booked", x.area, x.who); } });
    (state.proposals || []).forEach(function (r) {
      var key = null, id = String(r.id || ""), addr = /^(.*?),\s*([^,]+?),?\s*MN\b/i.exec(r.address || ""), p = addr ? C.toPlace({ channel: "walk_ins", kind: "office", name: r.business || "", address: addr[1], city: C.cityName(addr[2]) }) : null;
      Object.keys(by).some(function (k) { if (id === "wd-" + k || id === "wd-" + C.proposalKey(k) || (p && p.key === k)) { key = k; return true; } return false; });
      var a = key ? by[key][0].area : p ? areaOf(state.map, p) : null, d = function (s) { return String(s || "").slice(0, 10); }, who = function (on_) { var w = null; (by[key] || []).forEach(function (x) { if (x.day <= on_) w = x.who; }); return w; };
      var slot = d(r.booked_at) || d(r.walked_at) || d(r.slot && r.slot.start); if (slot && !(key && booked[key])) { slot = slot > day && !d(r.booked_at) ? day : slot; if (slot <= day) { if (key) booked[key] = 1; add("booked", a, who(slot)); } }
      if (d(r.sent_at) && d(r.sent_at) <= day) add("proposals", a, who(d(r.sent_at)));
      if (r.outcome === "won" && d(r.outcome_at || r.sent_at) && d(r.outcome_at || r.sent_at) <= day) add("signed", a, who(d(r.outcome_at || r.sent_at)));
      if (r.sample) o.sample++;
    });
    return o;
  }
  // Doors on saved Walk Day routes that now belong to someone else that day. The route has to be built again. plans: Walk Day's saved days.
  function clashes(state, plans, today) {
    var b = book(state), out = []; (plans || []).forEach(function (pl) { if (pl.day < today || pl.status === "passed") return; var n = pl.stops.filter(function (p) { return owner(state, b, p, pl.day).who !== pl.walker; }).length; if (n) out.push({ day: pl.day, walker: pl.walker, doors: n, of: pl.stops.length }); }); return out;
  }

  var api = { ASKS: ASKS, answers: answers, holdFrom: holdFrom, nextCities: nextCities, HOLD_DAYS: HOLD_DAYS, WARN: WARN, SAMPLE: SAMPLE, COUNTS: COUNTS, area: area, areaOf: areaOf, stand: stand, shapes: shapes, outline: outline, live: live, book: book, working: working, areaOwner: areaOwner, followUp: followUp, ownerOf: ownerOf, officesFor: officesFor, people: people, problems: problems,
    save: save, undo: undo, outOf: outOf, isOffice: isOffice, seenOn: seenOn, left: left, daysOf: daysOf, byArea: byArea, outlook: outlook, loads: loads, suggestJoin: suggestJoin, suggestLeave: suggestLeave, effect: effect, warnings: warnings, results: results, clashes: clashes };
  root.TerritoryMap = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
