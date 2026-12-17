/* Studio ship path (module video-studio-ship; owner: Claude for Jack, 2026-12-17).
 * Plan item 4 (bridge-os specs/video-studio-next-builds.md): get a finished Studio video out of the Studio and onto the places it plays.
 *
 *   1. Website pack, made by the Mac after every render (scripts/home-lab/video-studio-ship.mjs):
 *        <render>-web.mp4     a light copy for the website (1280x720, about 2.5 Mbit/s, starts playing at once)
 *        captions (.vtt)      WebVTT captions from the same words the video's captions use (screen readers, sound-off viewers, search);
 *                             kept as text in the render's qa.ship.vtt_text because the studio bucket takes only video and pictures
 *        <render>-poster.jpg  the still the website shows before play (the name-tag moment, or edit.poster_at when set)
 *      The website session (website-videos-followup) takes the picked render's pack for /how-it-works; this module never edits the site.
 *   2. Cutdowns for Meta (the Ad Factory): from one edit, 9:16 (Reels and Stories) and 1:1 (Feed), 15 and 30 seconds. Each is its own
 *      saved edit (key <main>-cut916-15 ...) with edit.format = {aspect, max} and edit.cutdown = {of, aspect, max}; whole talking pieces
 *      in order from the start (opening first) until the time is used, the last piece cut at a word end, then auto-dressed for that shape
 *      (bigger graphics, centred, captions lifted above the Reels buttons). The Mac renders them at 1080x1920 / 1080x1080.
 *
 *   StudioShip.frame(edit)                      -> {aspect, w, h}            (16:9 1920x1080 when the edit has no format)
 *   StudioShip.vtt(cues)                        -> WebVTT text               cues = [{at, len, text}] (caption stickers)
 *   StudioShip.posterAt(edit, stickers, total)  -> seconds
 *   StudioShip.files(outPath)                   -> {web, vtt, poster}        Storage paths next to the render
 *   StudioShip.trimTalk(edit, clips, max)       -> {opening, talk, seconds}  the talking pieces that fit
 *   StudioShip.adapt(sticker, aspect)           -> sticker placed for that shape
 *   StudioShip.cutdowns(main, clips, opts)      -> [{key, name, aspect, max, edit}]   opts.sizes = [["9:16",15], ...]
 * Pure code, no DOM. Works in the page (window.StudioShip) and in node (require).
 */
(function (root) {
  "use strict";
  var AD = (typeof module === "object" && module.exports) ? require("./studio-autodress.js") : root.StudioAutoDress;
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var r2 = function (n) { return Math.round(n * 100) / 100; };

  var FRAMES = { "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080] };
  var SIZES = [["9:16", 15], ["9:16", 30], ["1:1", 15], ["1:1", 30]];
  var WEB = { w: 1280, h: 720, kbps: 2500, crf: 23, audio: 128 };

  function frame(edit) {
    var a = edit && edit.format && FRAMES[edit.format.aspect] ? edit.format.aspect : "16:9";
    return { aspect: a, w: FRAMES[a][0], h: FRAMES[a][1] };
  }

  // ---------------------------------------------------------------- website pack
  function ts(s) {
    s = Math.max(0, +s || 0);
    var ms = Math.round(s * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, sec = Math.floor(ms / 1000) % 60, f = ms % 1000;
    var p = function (n, k) { n = String(n); while (n.length < k) n = "0" + n; return n; };
    return p(h, 2) + ":" + p(m, 2) + ":" + p(sec, 2) + "." + p(f, 3);
  }
  // WebVTT: one cue per caption, in time order, never overlapping, text on at most 2 lines, no markup from the words.
  function vtt(cues) {
    var list = (cues || []).filter(function (c) { return c && String(c.text || "").trim() && +c.len > 0; })
      .map(function (c) { return { a: +c.at || 0, b: (+c.at || 0) + (+c.len || 0), t: String(c.text).replace(/\|/g, " ").replace(/[<>&]/g, function (x) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;" }[x]; }).replace(/\s+/g, " ").trim() }; })
      .sort(function (x, y) { return x.a - y.a; });
    for (var i = 0; i + 1 < list.length; i++) if (list[i].b > list[i + 1].a) list[i].b = list[i + 1].a;
    var out = ["WEBVTT", ""];
    list.forEach(function (c, i) {
      if (c.b - c.a < 0.05) return;
      var words = c.t.split(" "), text = c.t;
      if (text.length > 42 && words.length > 3) { var half = Math.ceil(words.length / 2); text = words.slice(0, half).join(" ") + "\n" + words.slice(half).join(" "); }
      out.push(String(i + 1), ts(c.a) + " --> " + ts(c.b), text, "");
    });
    return out.join("\n");
  }

  // The poster: Jack with his name tag up (the middle of the first name tag), else a moment just after the start.
  function posterAt(edit, stickers, total) {
    total = +total || 0;
    if (edit && edit.poster_at != null && +edit.poster_at >= 0 && (!total || +edit.poster_at < total)) return r2(+edit.poster_at);
    var nm = (stickers || []).filter(function (s) { return s.type === "name"; }).sort(function (a, b) { return a.at - b.at; })[0];
    if (nm) return r2(Math.min(total ? total - 0.1 : Infinity, +nm.at + Math.min(2, (+nm.len || 2) / 2)));
    return r2(Math.min(2, total ? total / 3 : 2));
  }

  function files(outPath) {
    var base = String(outPath || "").replace(/\.mp4$/, "");
    return { web: base + "-web.mp4", vtt: base + ".vtt", poster: base + "-poster.jpg" };
  }

  // ---------------------------------------------------------------- cutdowns
  function wordsOf(c) {
    var m = (c && c.meta) || {};
    var w = (m.word_times && m.word_times.length ? m.word_times : c && c.words && c.words.length && typeof c.words !== "string" ? c.words : null);
    if (w) return w;
    var out = [];
    (m.phrases || (c && c.phrases) || []).forEach(function (p) { out.push([+p[1] - 0.01, +p[1], ""]); });   // phrase ends are safe cut points
    return out;
  }

  // Whole pieces in order (the chosen opening first) while they fit in `max` seconds; the piece that does not fit is cut at the
  // last word that ends inside the time, if that keeps at least 2 s of it. Leaves 0.25 s after the last word so it does not clip.
  function trimTalk(edit, clips, max) {
    var t = 0, out = { opening: null, talk: [], seconds: 0 }, done = false;
    var take = function (x, into) {
      if (done) return;
      var c = clips[x.clip]; if (!c) return;
      var a = +x.in || 0, b = +x.out || 0, len = Math.max(0.1, b - a);
      if (t + len <= max + 0.01) { into.push(clone(x)); t += len; return; }
      var room = max - t, cut = null;
      wordsOf(c).forEach(function (w) { var e = +w[1]; if (e > a + 2 && e + 0.25 <= a + room && (cut == null || e > cut)) cut = e; });
      if (cut != null) { var y = clone(x); y.out = r2(cut + 0.25); into.push(y); t += y.out - a; }
      done = true;
    };
    var op = edit.opening >= 0 && edit.openings && edit.openings[edit.opening];
    if (op) { var ot = []; (op.talk || []).forEach(function (x) { take(x, ot); }); out.opening = ot.length ? { talk: ot } : null; }
    (edit.talk || []).forEach(function (x) { take(x, out.talk); });
    out.seconds = r2(t);
    return out;
  }

  // Graphics placed for the shape. 9:16 is seen on a phone held upright: bigger, centred, clear of the Reels buttons (right edge, bottom 20%).
  function adapt(s, aspect) {
    var o = clone(s);
    if (aspect === "9:16") {
      if (o.type === "caption") { o.size = r2((+o.size || 3) * 1.75); o.y = 68; o.x = 50; return o; }
      if (o.type === "card") return o;
      if (o.type === "logo") { o.x = 50; o.y = 7; o.size = r2((+o.size || 2) * 1.8); return o; }
      if (o.type === "name") { o.x = 50; o.y = 58; o.size = r2((+o.size || 3) * 1.7); return o; }
      o.x = 50;
      o.size = r2((+o.size || 3) * 1.7);
      var y = o.y == null ? 50 : +o.y;
      o.y = r2(Math.max(14, Math.min(60, 14 + (y - 8) * 0.72)));   // 8..72 in 16:9 -> 14..60 here
      return o;
    }
    if (aspect === "1:1") {
      if (o.type === "caption") { o.size = r2((+o.size || 3) * 1.35); o.y = 84; return o; }
      if (o.type === "card") return o;
      if (o.type === "logo") { o.size = r2((+o.size || 2) * 1.3); return o; }   // stays in its corner, clear of the titles
      o.x = r2(50 + ((o.x == null ? 50 : +o.x) - 50) * 0.55);
      o.size = r2((+o.size || 3) * 1.3);
      if (o.y != null && +o.y < 19) o.y = 19;   // the top band belongs to the logo in a square frame
      return o;
    }
    return o;
  }

  // Cutdowns of a cutdown are made from the edit it came from; a version (A-D) gets its own cutdowns.
  function mainKey(e) { return (e.edit && e.edit.cutdown && e.edit.cutdown.of) || e.key; }

  function cutdowns(main, clips, opts) {
    opts = opts || {};
    var base = clone(main.edit || {});
    delete base.variant; delete base.picked; delete base.variantRounds; delete base.notes; delete base.cutdown; delete base.format; delete base.poster_at;
    var key = mainKey(main), video = main.video || opts.video;
    var name = String(main.name || "Edit").replace(/ \((version|9:16|1:1)[^)]*\)$/, "");
    return (opts.sizes || SIZES).map(function (sz) {
      var aspect = sz[0], max = +sz[1];
      var tr = trimTalk(base, clips, max), e = clone(base);
      e.talk = tr.talk;
      if (tr.opening) { e.openings = [tr.opening]; e.opening = 0; } else { e.openings = []; e.opening = -1; }
      // Hand-placed graphics and B-roll that still fall inside the shorter video stay; auto-dress lays the rest for the new length.
      e.broll = (e.broll || []).filter(function (b) { return b.auto !== "dress" && +b.at < tr.seconds - 0.5; });
      e.stickers = (e.stickers || []).filter(function (s) { return s.auto !== "dress" && +s.at < tr.seconds - 0.5; });
      var dressed = AD.dress(e, clips, { video: video, seed: "cut:" + aspect + ":" + max, density: opts.density || "normal" }).edit;
      dressed.captions = Object.assign({}, dressed.captions || {}, { on: true });
      dressed.stickers = dressed.stickers.map(function (s) { return adapt(s, aspect); });
      var cap = adapt({ type: "caption", size: (dressed.captions.size || 3), y: dressed.captions.y || 88, x: 50 }, aspect);
      dressed.captions.size = cap.size; dressed.captions.y = cap.y;
      // An upright phone is narrow: 7 words at that size ran off both edges on the first real 9:16 render (2026-12-17).
      // Square: 7 words still ran to the edges on the first 1:1 render (QA "Captions inside the frame", 2026-12-17).
      if (aspect === "9:16") dressed.captions.words = Math.min(+dressed.captions.words || 7, 4);
      if (aspect === "1:1") dressed.captions.words = Math.min(+dressed.captions.words || 7, 5);
      dressed.format = { aspect: aspect, max: max };
      dressed.cutdown = { of: key, aspect: aspect, max: max, seconds: tr.seconds };
      return { key: (key + "-cut" + aspect.replace(":", "") + "-" + max).slice(0, 60), video: video, aspect: aspect, max: max, seconds: tr.seconds,
        name: name + " (" + aspect + ", " + max + " s)", edit: dressed };
    });
  }

  var api = { frame: frame, frames: FRAMES, sizes: SIZES, web: WEB, vtt: vtt, ts: ts, posterAt: posterAt, files: files,
              trimTalk: trimTalk, adapt: adapt, cutdowns: cutdowns, mainKey: mainKey };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudioShip = api;
})(typeof window !== "undefined" ? window : globalThis);
