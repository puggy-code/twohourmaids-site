/* Studio render QA + tweak notes (module video-studio-qa; owner: Claude for Jack, 2026-12-16).
 * Plan item 3 (specs/video-studio-next-builds.md): after each render, check it on its own and show the result on Renders, so Jack
 * only watches the versions that are right; and let him stop the video at 0:42, type "cut this", and have that note land in the edit.
 *
 * Checks (the Mac measures the file with ffprobe/ffmpeg in scripts/home-lab/video-studio-qa.mjs; this file judges the numbers):
 *   length     the file is as long as the edit (within half a second)
 *   picture    1920x1080 H.264 with AAC sound, plain BT.709 color (the HDR fix held)
 *   black      no black stretch of half a second or more
 *   silence    no silent gap of 1.5 s or more (quieter than -45 dB) before the last second
 *   loudness   about -16 LUFS (web/social level), peaks at -1 dB or lower
 *   overlap    no sticker sits on the captions (bottom band) or on another sticker at the same time
 *   size       fits FOS Storage (500 MB)
 * Each check is ok or look ("Check this", with the times). Nothing here blocks a render or changes an edit by itself.
 *
 *   StudioQA.judge(facts, plan)          -> {status: 'good'|'look', checks:[{id, label, ok, detail, at:[seconds]}]}
 *   StudioQA.overlaps(stickers)          -> [{at, a, b, why}]   stickers = [{type, text, at, len, x, y, size, auto}]
 *   StudioQA.addNote(edit, {t, text, render}) -> the note added to edit.notes
 *   StudioQA.setDone(edit, id, done)     -> true when found
 *   StudioQA.openNotes(edit)             -> notes not done, in time order
 *   StudioQA.whereAt(seq, t)             -> {piece, where, into} for a time on the video (seq = [{start, end, where}])
 * Pure code, no DOM. Works in the page (window.StudioQA) and in node (require).
 */
(function (root) {
  "use strict";
  var r1 = function (n) { return Math.round(n * 10) / 10; };
  var mmss = function (s) { s = Math.max(0, +s || 0); var m = Math.floor(s / 60), r = Math.round(s - m * 60); if (r === 60) { m++; r = 0; } return m + ":" + (r < 10 ? "0" : "") + r; };
  var LIMITS = { lengthSlack: 0.5, black: 0.5, silence: 1.5, lufs: -16, lufsSlack: 1.5, peak: -1, maxBytes: 500 * 1024 * 1024 };

  // Rough box of a sticker in % of the frame (x, y = centre; size = font size in % of the width). Cards fill the screen on purpose.
  function box(s, ar) {
    ar = +ar || 16 / 9;   // width / height of the frame: heights in % of the frame scale by it (9:16 and 1:1 cutdowns)
    var size = +s.size || 3, chars = Math.max(4, String(s.text || "").split("\n").reduce(function (m, l) { return Math.max(m, l.length); }, 0));
    var lines = Math.max(1, String(s.text || "").split("\n").length);
    var w, h;
    if (s.type === "caption") { w = Math.min(90, capWidth(s)); h = size * 1.6 * ar; }
    else if (/^(logo|icon|arrow)$/.test(s.type)) { w = size * 3.4; h = w * ar; }
    else if (s.type === "badge" && /burst|seal/.test(s.look || "")) { w = size * 4.2; h = w * ar; }
    else if (s.type === "bullets") { w = Math.min(80, chars * size * 0.55 + size * 2); h = lines * size * 1.45 * ar; }
    else if (s.type === "name") { w = Math.min(60, chars * size * 0.5 + size * 2); h = size * 2.4 * ar; }
    else { w = Math.min(90, chars * size * 0.58 + size * 1.6); h = lines * size * 1.6 * ar; }
    var x = s.x == null ? 50 : +s.x, y = s.y == null ? 50 : +s.y;
    return { l: x - w / 2, r: x + w / 2, t: y - h / 2, b: y + h / 2 };
  }
  // Caption width in % of the frame before any cap (same estimate as box()).
  function capWidth(s) { var size = +s.size || 3, chars = String(s.text || "").length; return chars * size * 0.55 + size; }
  function hit(a, b) { return a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b; }
  var label = function (s) { var t = String(s.text || s.type || "").split("\n")[0]; return (s.type === "caption" ? "caption" : s.type) + (t ? ' "' + t.slice(0, 28) + '"' : ""); };

  // Stickers (captions included) that cover each other while both are on screen. Full-screen cards are meant to cover, so they are skipped.
  function overlaps(stickers, ar) {
    var list = (stickers || []).filter(function (s) { return s && s.type !== "card" && +s.len > 0; }), out = [];
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var a = list[i], b = list[j];
      if (a.type === "caption" && b.type === "caption") continue;
      var from = Math.max(+a.at, +b.at), to = Math.min(+a.at + +a.len, +b.at + +b.len);
      if (to - from < 0.3 || !hit(box(a, ar), box(b, ar))) continue;
      out.push({ at: r1(from), a: label(a), b: label(b), why: (a.type === "caption" || b.type === "caption") ? "on the captions" : "on each other" });
    }
    // One line per moment: a sticker that sits on 6 captions in a row is one problem, not six.
    var seen = {};
    return out.sort(function (p, q) { return p.at - q.at; }).filter(function (o) {
      var k = (o.a.indexOf("caption") === 0 ? o.b : o.a) + "|" + o.why;
      if (seen[k] != null && o.at - seen[k] < 15) return false;
      seen[k] = o.at; return true;
    });
  }

  function spans(list, min, total, skipEnd) {
    return (list || []).filter(function (g) { return (+g[1] - +g[0]) >= min && !(skipEnd && +g[0] >= total - skipEnd); });
  }

  // facts: {seconds, expected, width, height, vcodec, acodec, color, sample_rate, channels, black:[[a,b]], silence:[[a,b]], lufs, peak, bytes}
  // plan: {stickers:[...]} (the overlays the render drew, captions included), optional
  function judge(facts, plan) {
    var f = facts || {}, checks = [];
    var add = function (id, name, ok, detail, at) { checks.push({ id: id, label: name, ok: !!ok, detail: detail, at: at || [] }); };
    if (f.error) add("measure", "Measured", false, "The Mac could not measure this file: " + f.error);
    var exp = +f.expected || 0, sec = +f.seconds || 0;
    if (sec) add("length", "Length", !exp || Math.abs(sec - exp) <= LIMITS.lengthSlack,
      mmss(sec) + (exp && Math.abs(sec - exp) > LIMITS.lengthSlack ? " but the edit is " + mmss(exp) : exp ? ", same as the edit" : ""));
    if (f.width) {
      var ew = +f.expect_w || 1920, eh = +f.expect_h || 1080;   // cutdowns: 1080x1920 or 1080x1080 (studio-ship.js)
      var pic = f.width === ew && f.height === eh && f.vcodec === "h264" && f.acodec === "aac" && (!f.color || f.color === "bt709");
      add("picture", "Picture and sound", pic, f.width + "x" + f.height + " " + f.vcodec + (f.acodec ? " + " + f.acodec : ", no sound") + (f.color ? ", " + (f.color === "bt709" ? "normal color" : f.color + " color (expected bt709)") : ""));
    }
    if (f.black) {
      var bl = spans(f.black, LIMITS.black, sec, 0);
      add("black", "Black frames", !bl.length, bl.length ? bl.length + " black stretch" + (bl.length > 1 ? "es" : "") + " at " + bl.map(function (g) { return mmss(g[0]) + " (" + r1(g[1] - g[0]) + " s)"; }).join(", ") : "none", bl.map(function (g) { return r1(+g[0]); }));
    }
    if (f.silence) {
      var si = spans(f.silence, LIMITS.silence, sec, 1);
      add("silence", "Silent gaps", !si.length, si.length ? si.length + " quiet gap" + (si.length > 1 ? "s" : "") + " at " + si.map(function (g) { return mmss(g[0]) + " (" + r1(g[1] - g[0]) + " s)"; }).join(", ") : "none", si.map(function (g) { return r1(+g[0]); }));
    }
    if (f.lufs != null) {
      var lo = Math.abs(+f.lufs - LIMITS.lufs) <= LIMITS.lufsSlack, pk = f.peak == null || +f.peak <= LIMITS.peak + 0.05;
      add("loudness", "Loudness", lo && pk, r1(+f.lufs) + " LUFS" + (f.peak != null ? ", peak " + r1(+f.peak) + " dB" : "") + (lo ? "" : " (aim for " + LIMITS.lufs + ")") + (pk ? "" : " (peaks too hot)"));
    }
    if (plan && plan.stickers) {
      // A caption wider than the frame is cut off at both edges (found on the first 9:16 render, 2026-12-17).
      var wide = plan.stickers.filter(function (s) { return s && s.type === "caption" && capWidth(s) > 98; });
      if (wide.length) add("edges", "Captions inside the frame", false, wide.length + " caption" + (wide.length > 1 ? "s run" : " runs") + " off the sides, e.g. " + mmss(+wide[0].at) + ' "' + String(wide[0].text || "").slice(0, 40) + '"', wide.slice(0, 20).map(function (s) { return r1(+s.at); }));
      var ov = overlaps(plan.stickers, plan.ar);
      add("overlap", "Graphics in each other's way", !ov.length, ov.length ? ov.slice(0, 6).map(function (o) { return mmss(o.at) + " " + o.a + " " + o.why + (o.why === "on each other" ? " with " + o.b : ""); }).join("; ") + (ov.length > 6 ? "; and " + (ov.length - 6) + " more" : "") : "none", ov.map(function (o) { return o.at; }));
    }
    if (f.bytes) add("size", "File size", +f.bytes <= LIMITS.maxBytes, Math.round(+f.bytes / 1048576) + " MB");
    return { status: checks.every(function (c) { return c.ok; }) ? "good" : "look", checks: checks };
  }

  // ---------------------------------------------------------------- tweak notes (kept on the edit, so Tweak opens them)
  var nid = function () { return "n" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  function addNote(edit, n) {
    var text = String(n && n.text || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!edit || !text) return null;
    var note = { id: nid(), t: r1(Math.max(0, +n.t || 0)), text: text, render: n.render || null, at: new Date().toISOString(), done: false };
    (edit.notes = edit.notes || []).push(note);
    return note;
  }
  function setDone(edit, id, done) {
    var n = (edit && edit.notes || []).find(function (x) { return x.id === id; });
    if (!n) return false;
    n.done = !!done; n.done_at = done ? new Date().toISOString() : null;
    return true;
  }
  function openNotes(edit) {
    return (edit && edit.notes || []).filter(function (n) { return !n.done; }).sort(function (a, b) { return a.t - b.t; });
  }
  // Which talking piece a moment of the video falls in (1-based, as the timeline shows them).
  function whereAt(seq, t) {
    var list = seq || [];
    for (var i = 0; i < list.length; i++) if (t >= list[i].start && t < list[i].end) return { piece: i + 1, where: list[i].where, into: r1(t - list[i].start) };
    return list.length ? { piece: list.length, where: list[list.length - 1].where, into: r1(t - list[list.length - 1].start) } : null;
  }

  // ---------------------------------------------------------------- reading the Mac's measurements (used by video-studio-qa.mjs)
  var SHEET = { cols: 4, rows: 3, w: 480 };
  var num = function (v) { return v == null || v === "" || isNaN(+v) ? null : +v; };
  // Black stretches, silent gaps, loudness and true peak from ffmpeg's log (blackdetect, silencedetect, ebur128 with peak=true).
  function parseDetect(log, seconds) {
    log = String(log || "");
    var black = [], silence = [], open = null, m;
    var rb = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)/g;
    while ((m = rb.exec(log))) black.push([+m[1], +m[2]]);
    var rs = /silence_(start|end):\s*(-?[\d.]+)/g;
    while ((m = rs.exec(log))) {
      if (m[1] === "start") open = Math.max(0, +m[2]);
      else if (open != null) { silence.push([open, +m[2]]); open = null; }
    }
    if (open != null && seconds) silence.push([open, +seconds]);
    // ebur128 prints a running line every 100 ms and a Summary at the end; only the Summary counts.
    var at = log.lastIndexOf("Summary:"), sum = at >= 0 ? log.slice(at) : "";
    var lufs = sum ? num((sum.match(/I:\s*(-?[\d.]+)\s*LUFS/) || [])[1]) : null;
    var peak = sum ? num((sum.match(/Peak:\s*(-?[\d.]+)\s*dBFS/) || [])[1]) : null;
    return { black: black, silence: silence, lufs: lufs, peak: peak };
  }
  // ffprobe -of json (format + streams) in the shape judge() reads.
  function parseProbe(json) {
    var j = typeof json === "string" ? JSON.parse(json) : (json || {}), st = j.streams || [];
    var v = st.filter(function (s) { return s.codec_type === "video"; })[0] || {}, a = st.filter(function (s) { return s.codec_type === "audio"; })[0] || {};
    return { seconds: num(j.format && j.format.duration), bytes: num(j.format && j.format.size), width: v.width || null, height: v.height || null,
      vcodec: v.codec_name || null, acodec: a.codec_name || null, color: v.color_transfer || v.color_space || null,
      sample_rate: num(a.sample_rate), channels: a.channels || null };
  }
  // Times of the contact sheet's frames (left to right, top to bottom): the middle of each twelfth of the video.
  function sheetTimes(seconds, n) {
    n = n || SHEET.cols * SHEET.rows; var out = [];
    for (var k = 0; k < n; k++) out.push(Math.round(((k + 0.5) * seconds / n) * 10) / 10);
    return out;
  }
  // ffmpeg xstack layout for a cols x rows grid of equal tiles: "0_0|w0_0|w0+w0_0|...".
  function layout(cols, rows) {
    var cell = function (n, u) { if (!n) return "0"; var a = []; for (var i = 0; i < n; i++) a.push(u); return a.join("+"); }, out = [];
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) out.push(cell(c, "w0") + "_" + cell(r, "h0"));
    return out.join("|");
  }

  var api = { capWidth: capWidth, judge: judge, overlaps: overlaps, addNote: addNote, setDone: setDone, openNotes: openNotes, whereAt: whereAt, mmss: mmss, LIMITS: LIMITS,
    parseDetect: parseDetect, parseProbe: parseProbe, sheetTimes: sheetTimes, layout: layout, SHEET: SHEET };
  if (typeof module === "object" && module.exports) module.exports = api; else root.StudioQA = api;
})(typeof window !== "undefined" ? window : this);
