/* Studio video measure (module video-studio-measure; owner: Claude for Jack, 2026-12-20).
 * Plan item 7 (bridge-os specs/video-studio-next-builds.md): count plays, 25/50/75/100% watched and book clicks per rendered video
 * version and placement, so the version that goes on the website is picked by bookings, not taste.
 *
 * On a page that shows a Studio render (the website, later; nothing uses it yet while the website videos page is parked):
 *   <video src="..." data-studio-render="<render uuid>" data-placement="how-it-works" controls playsinline></video>
 *   <script src="https://www.twohourmaids.com/portal/studio-measure.js" data-auto defer></script>
 * The script finds every video[data-studio-render], sends play / q25 / q50 / q75 / q100 once per viewer, and a book_click when the
 * viewer clicks a booking link (a[href*="book"] or [data-book]) after playing a video on that page. The viewer is a random id this
 * browser keeps in localStorage: no name, phone, email or cookie of ours. UTM tags on the page URL go along.
 *
 *   StudioMeasure.crossed(t, dur, sent)        -> quartile events newly reached at time t (sent = {q25:true...}, updated)
 *   StudioMeasure.utmFrom(search)              -> {utm_source, ...} from a location.search string
 *   StudioMeasure.summary(rows)                -> {render: {plays, q25..q100, book, placements, rates, text}} from studio_video_measure()
 *   StudioMeasure.rank(items, minPlays)        -> {best, text}: the version with the best book rate once each has minPlays plays
 *   StudioMeasure.snippet(render, opts)        -> the embed HTML for one render (for the website session)
 *   StudioMeasure.attach(video, cfg) / auto()  -> browser wiring
 * Pure logic works in node (require) for tests.
 */
(function (root) {
  "use strict";

  var URL_DEFAULT = "https://isbhlmihbibdnajvicrj.supabase.co";
  var QS = [["q25", 0.25], ["q50", 0.5], ["q75", 0.75], ["q100", 0.98]];
  var EVENTS = ["play", "q25", "q50", "q75", "q100", "book_click"];

  function crossed(t, dur, sent) {
    var out = [];
    if (!(dur > 0) || !(t >= 0)) return out;
    for (var i = 0; i < QS.length; i++) {
      var k = QS[i][0];
      if (!sent[k] && t >= dur * QS[i][1]) { sent[k] = true; out.push(k); }
    }
    return out;
  }

  function utmFrom(search) {
    var o = {}, s = String(search || "").replace(/^\?/, "");
    if (!s) return o;
    s.split("&").forEach(function (p) {
      var i = p.indexOf("="), k = decodeURIComponent((i < 0 ? p : p.slice(0, i)).replace(/\+/g, " "));
      if (/^utm_(source|medium|campaign|content|term)$/.test(k)) {
        var v = i < 0 ? "" : decodeURIComponent(p.slice(i + 1).replace(/\+/g, " "));
        if (v) o[k] = v.slice(0, 100);
      }
    });
    return o;
  }

  function pct(n, d) { return d > 0 ? Math.round((100 * n) / d) : 0; }

  function summary(rows) {
    var by = {};
    (rows || []).forEach(function (r) {
      if (!r || !r.render) return;
      var s = by[r.render] || (by[r.render] = { plays: 0, q25: 0, q50: 0, q75: 0, q100: 0, book: 0, placements: [] });
      ["plays", "q25", "q50", "q75", "q100", "book"].forEach(function (k) { s[k] += +r[k] || 0; });
      if (r.placement && s.placements.indexOf(r.placement) < 0) s.placements.push(r.placement);
    });
    Object.keys(by).forEach(function (id) {
      var s = by[id];
      s.half = pct(s.q50, s.plays); s.end = pct(s.q100, s.plays);
      s.bookRate = s.plays ? Math.round((1000 * s.book) / s.plays) / 10 : 0;
      s.text = s.plays
        ? s.plays + " play" + (s.plays === 1 ? "" : "s") + ", " + s.half + "% watched half, " + s.end + "% to the end, " +
          s.book + " book click" + (s.book === 1 ? "" : "s") + " (" + s.bookRate + "%)"
        : "No plays yet";
    });
    return by;
  }

  // items: [{id, label, stats}] where stats is a summary() entry (or undefined)
  function rank(items, minPlays) {
    minPlays = minPlays == null ? 30 : minPlays;
    var live = (items || []).filter(function (i) { return i.stats && i.stats.plays > 0; });
    if (!live.length) return { best: null, text: "" };
    var short = live.filter(function (i) { return i.stats.plays < minPlays; });
    if (short.length || live.length < 2) {
      return { best: null, text: "Too early to call: each version needs " + minPlays + "+ plays (" +
        live.map(function (i) { return i.label + " " + i.stats.plays; }).join(", ") + ")." };
    }
    var s = live.slice().sort(function (a, b) {
      return (b.stats.book / b.stats.plays) - (a.stats.book / a.stats.plays) || b.stats.end - a.stats.end;
    });
    var a = s[0], b = s[1];
    var tie = (a.stats.book / a.stats.plays) === (b.stats.book / b.stats.plays);
    return { best: tie ? null : a.id,
      text: tie ? "Even so far on book clicks; " + a.label + " is watched further (" + a.stats.end + "% to the end)."
                : a.label + " leads: " + a.stats.bookRate + "% book clicks vs " + b.stats.bookRate + "% for " + b.label + "." };
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  function snippet(render, opts) {
    opts = opts || {};
    var place = String(opts.placement || "how-it-works").toLowerCase().replace(/[^a-z0-9-]+/g, "-").slice(0, 40) || "site";
    return '<video src="' + esc(opts.src || "VIDEO-WEB-MP4-URL") + '"' + (opts.poster ? ' poster="' + esc(opts.poster) + '"' : "") +
      ' data-studio-render="' + esc(render) + '" data-placement="' + esc(place) + '" controls playsinline preload="metadata"></video>\n' +
      '<script src="https://www.twohourmaids.com/portal/studio-measure.js" data-auto defer></script>';
  }

  /* ---------------------------------------------------------------- browser wiring */
  var CFG = null, played = [];
  function viewerId() {
    try {
      var k = "thm_video_viewer", v = root.localStorage.getItem(k);
      if (!v || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) {
        v = "v" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        root.localStorage.setItem(k, v);
      }
      return v;
    } catch (e) { return "v" + Math.random().toString(36).slice(2, 14); }
  }
  function send(cfg, render, placement, event) {
    if (EVENTS.indexOf(event) < 0 || !cfg || !cfg.key || typeof root.fetch !== "function") return;
    try {
      root.fetch(cfg.url + "/rest/v1/rpc/studio_video_track", {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json", apikey: cfg.key, Authorization: "Bearer " + cfg.key },
        body: JSON.stringify({ p_render: render, p_event: event, p_viewer: cfg.viewer, p_placement: placement, p_utm: cfg.utm })
      }).catch(function () {});
    } catch (e) { /* never break the page */ }
  }
  function attach(video, cfg) {
    if (!video || video.__studioMeasure) return;
    var render = video.getAttribute("data-studio-render"), placement = video.getAttribute("data-placement") || "site";
    if (!render) return;
    video.__studioMeasure = true;
    var sent = {}, didPlay = false;
    video.addEventListener("play", function () {
      if (didPlay) return; didPlay = true;
      if (played.indexOf(video) < 0) played.push(video);
      send(cfg, render, placement, "play");
    });
    var tick = function () { crossed(video.currentTime, video.duration, sent).forEach(function (e) { send(cfg, render, placement, e); }); };
    video.addEventListener("timeupdate", tick);
    video.addEventListener("ended", function () { tick(); if (!sent.q100) { sent.q100 = true; send(cfg, render, placement, "q100"); } });
  }
  function onBookClick(ev) {
    var a = ev.target && ev.target.closest && ev.target.closest('a[href*="book"], [data-book]');
    if (!a || !played.length) return;
    var v = played[played.length - 1];
    if (v.__bookSent) return; v.__bookSent = true;
    send(CFG, v.getAttribute("data-studio-render"), v.getAttribute("data-placement") || "site", "book_click");
  }
  function auto(script) {
    var doc = root.document; if (!doc) return;
    var s = script || doc.currentScript || doc.querySelector("script[src*='studio-measure.js']");
    CFG = { url: (s && s.getAttribute("data-url")) || URL_DEFAULT, key: (s && s.getAttribute("data-key")) || root.STUDIO_MEASURE_KEY || DEFAULT_KEY,
            viewer: viewerId(), utm: utmFrom(root.location && root.location.search) };
    var go = function () {
      Array.prototype.forEach.call(doc.querySelectorAll("video[data-studio-render]"), function (v) { attach(v, CFG); });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", go); else go();
    doc.addEventListener("click", onBookClick, true);
  }
  // The public (anon) key every portal page already carries (the same one web/video-studio.html uses); not a secret.
  var DEFAULT_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzYmhsbWloYmliZG5hanZpY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0MzU4NDMsImV4cCI6MjEwNTAxMTg0M30.VOKtXSF8z8A9_NiaI6zq1w_qXcrgHdW4DjiT-C4haK0";

  var api = { EVENTS: EVENTS, crossed: crossed, utmFrom: utmFrom, summary: summary, rank: rank, snippet: snippet, attach: attach, auto: auto };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else {
    root.StudioMeasure = api;
    var me = root.document && root.document.currentScript;
    if (me && me.hasAttribute("data-auto")) auto(me);
  }
})(typeof window !== "undefined" ? window : globalThis);
