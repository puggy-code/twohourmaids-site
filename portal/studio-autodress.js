/* Studio auto-dress (module video-studio-autodress; owner: Claude for Jack, 2026-12-14).
 * Jack 2026-12-14: "start building auto-dress now". One click turns a talk-only cut into a 90% draft: it reads Jack's words and
 *   - lays B-roll over the talking (matching the room / before-after / team he is talking about, and hiding the jump cuts),
 *   - puts his name tag up at the start and a small logo in the corner,
 *   - adds section titles, key points and value-driver badges when he says them,
 *   - ends with the video's call to action and the website, and turns captions on.
 * Only items it made itself (auto: "dress") are replaced when it runs again; anything Jack placed by hand stays and is worked around.
 * Same seed = same result; a new seed (Shuffle) picks other clips. density: light | normal | heavy.
 *
 *   StudioAutoDress.dress(edit, clips, opts)  -> {edit, report}   edit = the saved edit JSON; clips = {id: {kind, seconds, meta}}
 *   StudioAutoDress.timeline(edit, clips)     -> [{from, to, text, cut}]  Jack's phrases placed on the video's timeline
 * Pure code, no DOM. Works in the page (window.StudioAutoDress) and in node (require). Never prices: prices stay a hand choice.
 */
(function (root) {
  "use strict";
  var SS = (typeof module === "object" && module.exports) ? require("./studio-stickers.js") : root.StudioStickers;
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  // ------------------------------------------------------------ words -> topics (for B-roll)
  var ROOMS = [
    ["kitchen", /kitchen|counter|stove|oven|fridge|cabinet|dish|sink|appliance/],
    ["bathroom", /bathroom|shower|\btub\b|toilet|mirror/],
    ["living", /living room|couch|floor|vacuum|dust|baseboard|belonging|clutter|toys|clothing|surface/],
    ["bedroom", /bedroom|\bbeds?\b|sheets/],
    ["entry", /\bdoor|arrive|come out|show up|appointment/],
    ["outside", /neighbo|house\b|houses\b/],
  ];
  var BEFORE = /dirty|mess|clutter|catch-up|haven't been cleaned|stress|belongings|six weeks|hoard/;
  var AFTER = /\bdone\b|sparkl|photo report|before and after|accomplished|finished|well maintained|wonderful/;
  var TEAM = /\bteams?\b|staff|employee|\bw-?2\b|train|crew|equipment|vacuum|brush|sponge|\bkits?\b|sanitize|product/;

  function topics(text) {
    var t = String(text || "").toLowerCase(), rooms = [];
    ROOMS.forEach(function (r) { if (r[1].test(t)) rooms.push(r[0]); });
    return { rooms: rooms, before: BEFORE.test(t), after: AFTER.test(t), team: TEAM.test(t), any: rooms.length > 0 || BEFORE.test(t) || AFTER.test(t) || TEAM.test(t) };
  }

  // ------------------------------------------------------------ words -> stickers (each rule fires once per video)
  // zone: where it sits, so two never cover each other. top = titles, right = points, low = badges, end = call to action.
  var RULES = [
    // section titles
    [/three cleaning options/, "title", "Our three cleaning options"],
    [/two-hour clean|two hour clean|two aren't clean/, "title", "Two Hour Clean"],
    [/checklist clean/, "title", "Checklist Clean"],
    [/four-hour home detailing|four hour home detailing/, "title", "Four Hour Home Detailing"],
    [/built different/, "title", "Built different"],
    [/preparing your home/, "title", "Preparing your home"],
    [/what's included/, "title", "What's included"],
    [/catch-up clean/, "title", "Catch-up cleans"],
    [/do not provide/, "title", "What we don't do"],
    [/cleaning report|photo report that will show/, "title", "Your photo report"],
    // key points
    [/flat rate/, "point", "Flat rate: two hours, two pros", "clock"],
    [/2,500 square|2500 square/, "point", "Homes under 2,500 sq ft", "home"],
    [/priced (based )?on scope|scope-based/, "point", "Priced by scope, not time", "list"],
    [/view (the|our) checklist|look at our checklist/, "badge", "See the checklist on our website", "list"],
    [/inside the fridge|cleaning the cabinets/, "point", "Cabinets, inside the fridge: you pick", "sparkle"],
    [/hazardous|biomedical/, "point", "No hazardous or hoarding cleanups", "x"],
    [/close the door/, "point", "Closed door = we skip that room", "home"],
    [/more than six weeks/, "point", "First visit or 6+ weeks: catch-up clean", "calendar"],
    [/declutter/, "bullets", "Before we come|Declutter floors and counters\nClose doors to skip a room\nCatch-up cleans take longer"],
    [/baseboards/, "point", "Not in a routine clean: walls, appliances, baseboards", "x"],
    [/we do guarantee/, "point", "Recurring: the full checklist every visit", "check"],
    [/make it right/, "point", "Something off? Text us, we make it right", "message"],
    // value drivers (same words as the sticker kit's list)
    [/on-demand|book whenever/, "driver", "Book online any time"],
    [/\blocked into a contract|\bno contracts?\b|\bcontract\b(?!or)/, "driver", "No contracts"],
    [/frequency discount/, "driver", "Frequency discounts"],
    [/buy six|every six/, "driver", "Buy 6, get 1 to gift"],
    [/sanitize|fresh vacuum/, "driver", "Fresh equipment every day"],
    [/subcontractor|\bw-?2\b/, "driver", "W-2 employees, trained by us"],
    [/background check/, "driver", "Insured and background checked"],
    [/non-toxic|fragrance/, "driver", "Non-toxic, no fragrance"],
    [/photo report/, "driver", "Photo report after every clean"],
    [/100% of the tip|tips are optional/, "driver", "100% of tips go to the team"],
    [/leave us a review|send us a review/, "google", "5.0|Google reviews"],
  ];
  var ENDS = {
    "before-you-book": ["BOOK NOW  >", "twohourmaids.com"],
    "now-that-youve-booked": ["See you soon", "Text us: 763-230-6795"],
    "after-the-clean": ["Leave us a review", "twohourmaids.com"],
  };
  var DENSITY = { light: { cover: 0.2, len: 3.6, gap: 6 }, normal: { cover: 0.35, len: 3.2, gap: 3 }, heavy: { cover: 0.5, len: 3, gap: 2.5 } };
  var INTRO = 5, OUTRO = 4.5;

  function tpl(pred) {
    for (var g = 0; g < SS.groups.length; g++) for (var i = 0; i < SS.groups[g].items.length; i++) if (pred(SS.groups[g].items[i])) return clone(SS.groups[g].items[i]);
    return null;
  }
  function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }

  // Jack's phrases on the video's timeline (opening first, then the talk track), and where the cuts are.
  function timeline(edit, clips) {
    var out = [], cuts = [], t = 0;
    var add = function (arr) {
      (arr || []).forEach(function (x) {
        var c = clips[x.clip]; if (!c) return;
        var a = +x.in || 0, b = +x.out || 0, len = Math.max(0.1, b - a), meta = c.meta || {};
        if (t > 0) cuts.push(r2(t));
        (meta.phrases || []).forEach(function (p) {
          if (p[1] <= a || p[0] >= b) return;
          out.push({ from: r2(t + Math.max(p[0], a) - a), to: r2(t + Math.min(p[1], b) - a), text: String(p[2] || "") });
        });
        t += len;
      });
    };
    var op = edit.opening >= 0 && edit.openings && edit.openings[edit.opening];
    if (op) add(op.talk);
    add(edit.talk);
    return { phrases: out, cuts: cuts, total: r2(t) };
  }

  // list items are [from, to] or [from, to, minPad]: a hand-placed shot keeps its own wider space even when the fill squeezes.
  function free(list, a, b, pad) { pad = pad || 0; for (var i = 0; i < list.length; i++) { var p = Math.max(pad, list[i][2] || 0); if (a < list[i][1] + p && b > list[i][0] - p) return false; } return true; }

  function dress(editIn, clips, opts) {
    opts = opts || {};
    var edit = clone(editIn || {}), d = DENSITY[opts.density] || DENSITY.normal, seed = String(opts.seed == null ? 1 : opts.seed);
    edit.broll = (edit.broll || []).filter(function (b) { return b.auto !== "dress"; });
    edit.stickers = (edit.stickers || []).filter(function (s) { return s.auto !== "dress"; });
    var tl = timeline(edit, clips), total = tl.total, report = { broll: 0, stickers: 0, placed: [], skipped: [] };
    if (total < 3) { report.skipped.push("Add talking clips first."); return { edit: edit, report: report }; }
    var n = 0, uid = function (p) { n += 1; return p + "ad" + n + Math.floor(hash(seed + p + n) * 1e6).toString(36); };

    // ---------------- stickers
    var zones = { top: [], top_left: [], right: [], low: [], name: [], end: [], end2: [] };
    edit.stickers.forEach(function (s) { var z = zoneOf(s); if (z) zones[z].push([s.at, s.at + (+s.len || 1)]); });
    var put = function (s, zone, at, why) {
      for (var k = 0; k < 6; k++) {
        var a = r2(at + k * 1), b = a + s.len;
        if (b > total - OUTRO + 0.5 && zone.indexOf("end") !== 0) break;
        if (free(zones[zone], a, b, 0.3)) {
          s.id = uid("s"); s.at = a; s.auto = "dress"; zones[zone].push([a, b]); edit.stickers.push(s);
          report.stickers += 1; report.placed.push(fmt(a) + " " + why); return true;
        }
      }
      report.skipped.push(why + " (no room at " + fmt(at) + ")"); return false;
    };

    var name = tpl(function (x) { return x.type === "name" && x.look === "blue"; });
    if (name) { name.len = 4.5; put(name, "name", Math.min(0.6, total / 4), "Name tag"); }
    var logo = tpl(function (x) { return x.type === "logo" && x.look === "wordb"; });
    if (logo) { logo.x = 13; logo.y = 8; logo.size = 2; logo.len = r2(Math.max(1, total - OUTRO - 1)); put(logo, "top_left", 1, "Logo"); }

    var fired = {};
    tl.phrases.forEach(function (p) {
      var low = p.text.toLowerCase();
      RULES.forEach(function (r, i) {
        if (fired[i] || !r[0].test(low)) return;
        var s = null, zone = "right", at = p.from + 0.2;
        if (r[1] === "title") { s = tpl(function (x) { return x.type === "title" && x.look === "band"; }); s.text = r[2]; s.y = 13; s.len = 3.2; zone = "top"; }
        else if (r[1] === "point") { s = tpl(function (x) { return x.type === "point"; }); s.icon = r[3]; s.text = r[2]; s.look = i % 2 ? "white" : "blue"; s.x = 73; s.y = 26; s.len = 4; }
        else if (r[1] === "bullets") { s = tpl(function (x) { return x.type === "bullets"; }); var parts = r[2].split("|"); s.title = parts[0]; s.text = parts[1]; s.x = 76; s.y = 42; s.len = 8; }
        else if (r[1] === "badge") { s = tpl(function (x) { return x.type === "badge" && x.look === "chip"; }); s.icon = r[3]; s.text = r[2]; s.y = 72; s.len = 4; zone = "low"; }
        else if (r[1] === "driver") { s = tpl(function (x) { return x.type === "badge" && x.text === r[2]; }); if (s) { s.y = 72; s.len = 3.2; zone = "low"; } }
        else if (r[1] === "google") { s = tpl(function (x) { return x.type === "google" && x.look === "g"; }); s.x = 80; s.y = 26; s.len = 4; }
        if (!s) return;
        if (zone === "low" && at < INTRO) at = INTRO;               // name tag owns the bottom-left at the start
        if (put(s, zone, at, ({ driver: "Value driver: ", title: "Title: ", bullets: "Bullets: ", google: "Google badge: ", badge: "Badge: " }[r[1]] || "Point: ") + r[2].split("|")[0])) fired[i] = true;
      });
    });

    var end = ENDS[opts.video || edit.video_key || ""] || ENDS["before-you-book"];
    var pill = tpl(function (x) { return x.type === "badge" && x.look === "pill" && !x.icon; });
    if (pill) { pill.text = end[0]; pill.x = 76; pill.y = 50; pill.len = Math.min(OUTRO, total); put(pill, "end", r2(total - pill.len), "End: " + end[0]); }
    var url = /^twohourmaids/.test(end[1]) ? tpl(function (x) { return x.type === "url"; }) : tpl(function (x) { return x.type === "badge" && x.look === "chip" && /Text us/.test(x.text); });
    if (url) { url.text = end[1]; url.x = 76; url.y = 38; url.len = Math.min(OUTRO, total); put(url, "end2", r2(total - url.len), "End: " + end[1]); }

    // ---------------- B-roll
    var taken = edit.broll.map(function (b) { return [b.at, b.at + (+b.len || 1), d.gap]; });
    var used = {}; edit.broll.forEach(function (b) { used[b.clip] = 1; });
    // Old graphics, collages and screenshots are not B-roll: they carry text that fights the stickers.
    var NOT_BROLL = /collage|graphic|screenshot|poster|flyer|postcard|text '|text "|words '|banner|infographic/i;
    var pool = Object.keys(clips).filter(function (id) {
      var c = clips[id]; return c && c.kind === "broll" && (+c.seconds || 0) >= 1.5 && !NOT_BROLL.test(String(c.title || (c.meta || {}).title || ""));
    });
    var roomUse = {};
    var target = total * d.cover, covered = 0;
    var lo = Math.min(INTRO, total * 0.2), hi = total - Math.min(OUTRO, total * 0.2);
    var textAt = function (a, b) { return tl.phrases.filter(function (p) { return p.to > a && p.from < b; }).map(function (p) { return p.text; }).join(" "); };
    var cands = [];
    tl.cuts.forEach(function (c) { cands.push({ at: c - 1.2, why: "hides a cut" }); });
    tl.phrases.forEach(function (p) { var tp = topics(p.text); if (tp.any) cands.push({ at: p.from + 0.3, why: "matches the words" }); });
    cands.forEach(function (c) {
      var tp = topics(textAt(c.at, c.at + d.len));
      c.score = (c.why === "hides a cut" ? 2 : 0) + tp.rooms.length * 1.5 + (tp.before || tp.after ? 1 : 0) + (tp.team ? 0.5 : 0) + hash(seed + c.at) * 0.4;
      // a B-roll window that also hides a cut is the best kind
      tl.cuts.forEach(function (k) { if (k > c.at + 0.4 && k < c.at + d.len - 0.4 && c.why !== "hides a cut") c.score += 1.5; });
    });
    cands.sort(function (a, b) { return b.score - a.score; });
    var tryPlace = function (c) {
      if (covered >= target) return;
      var a = r2(Math.max(lo, c.at)), len = d.len, b = a + len;
      if (b > hi || !free(taken, a, b, c.pad == null ? d.gap : c.pad)) return;
      var text = textAt(a, b), tp = topics(text), best = null, bestScore = -Infinity;   // the room-spread penalty ranks clips; it must never leave none
      pool.forEach(function (id) {
        if (used[id]) return;
        var m = clips[id].meta || {}, s = (+m.quality || 3) * 0.5 + hash(seed + id) * 0.8;
        if (tp.rooms.indexOf(m.room) >= 0) s += 3;
        if (tp.before && m.stage === "before") s += 2;
        if (tp.after && m.stage === "after") s += 2;
        if (tp.before && m.stage === "after") s -= 1.5;
        if (tp.after && m.stage === "before") s -= 1.5;
        if (tp.team && m.working) s += 1.5;
        if (!tp.any && m.working) s += 0.6;
        if (!tp.team && (+m.people || 0) > 3) s -= 2;
        if ((+clips[id].seconds || 0) < len) s -= 1;
        if (tp.rooms.indexOf(m.room) < 0) s -= (roomUse[m.room] || 0) * 0.9;   // without a match, spread the rooms around
        if (s > bestScore) { bestScore = s; best = id; }
      });
      if (!best) return;
      var secs = +clips[best].seconds || len, inPt = secs > len + 1 ? 0.5 : 0, l = r2(Math.min(len, secs - inPt));
      if (l < 1.5) return;
      used[best] = 1; var rm = (clips[best].meta || {}).room; roomUse[rm] = (roomUse[rm] || 0) + 1; taken.push([a, a + l]); covered += l;
      edit.broll.push({ id: uid("b"), clip: best, at: a, len: l, in: inPt, auto: "dress" });
      report.broll += 1; report.placed.push(fmt(a) + " B-roll: " + ((clips[best].meta || {}).room || "clip") + " (" + c.why + ")");
    };
    cands.forEach(tryPlace);
    // Fill (2026-12-15): when the cuts and matching words run out before the density's target (long takes, few cuts),
    // put a shot in the middle of the longest stretch with no B-roll, again and again, so Heavy really is heavier than Normal.
    for (var guard = 0; covered < target && guard < 200; guard++) {
      // In the fill the space between shots may shrink to 60% of the density's usual gap.
      var pad = r2(d.gap * 0.6), spans = taken.slice().sort(function (x, y) { return x[0] - y[0]; }), from = lo, fromPad = 0, bestGap = null;
      spans.concat([[hi, hi]]).forEach(function (sp) {
        var s0 = from === lo ? lo : from + Math.max(pad, fromPad), e0 = sp[0] >= hi ? hi : sp[0] - Math.max(pad, sp[2] || 0);
        if (e0 - s0 >= d.len + 0.01 && (!bestGap || e0 - s0 > bestGap[1] - bestGap[0])) bestGap = [s0, e0];
        if (sp[1] >= from) { from = sp[1]; fromPad = sp[2] || 0; }
      });
      if (!bestGap) break;
      var before = report.broll;
      tryPlace({ at: r2((bestGap[0] + bestGap[1] - d.len) / 2), why: "fills a long stretch", pad: pad });
      if (report.broll === before) break;
    }
    edit.broll.sort(function (x, y) { return x.at - y.at; });
    edit.stickers.sort(function (x, y) { return x.at - y.at; });
    edit.captions = Object.assign({ on: false, look: "box", size: 3, y: 88, words: 7 }, edit.captions || {});
    edit.captions.on = true;
    report.coverPct = Math.round(100 * covered / total);
    report.placed.sort();
    return { edit: edit, report: report };
  }

  function zoneOf(s) {
    if (s.type === "caption") return null;
    if (s.type === "name") return "name";
    if (s.type === "title" || s.type === "card") return "top";
    if (s.type === "badge" || s.type === "url") return "low";
    return "right";
  }
  function fmt(t) { var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ":" + (s < 10 ? "0" : "") + s; }

  var api = { dress: dress, timeline: timeline, topics: topics, rules: RULES, ends: ENDS, density: DENSITY };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudioAutoDress = api;
})(typeof window !== "undefined" ? window : globalThis);
