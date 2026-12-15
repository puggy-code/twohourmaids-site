/* Studio variant factory (module video-studio-variants; owner: Claude for Jack, 2026-12-15).
 * Plan item 2 (specs/video-studio-next-builds.md, Jack 2026-12-14 "like the factory session that is making the meta ads"):
 * from one edit, make 4 versions that differ in one clear way each, render them all (the Mac works through them overnight),
 * then show them side by side on Renders with Pick and Tweak. Pick saves the chosen render on the main edit (edit.picked).
 *
 *   A  Normal B-roll     auto-dress, normal density
 *   B  Light B-roll      auto-dress, light density, other clips
 *   C  Heavy B-roll      auto-dress, heavy density, other clips
 *   D  Other opening     (when the edit has 2+ openings) the next opening, normal B-roll
 *      or Clean look     (otherwise) normal B-roll, only name tag, logo, ending and captions: no titles, points or badges
 *
 * Each version is its own saved edit (key <main>-r<round><letter>, e.g. emxmtg6eibwre-r1b) so nothing earlier is overwritten,
 * and carries edit.variant = {of, round, letter, label, why}. Hand-placed items on the main edit stay in every version.
 *
 *   StudioVariants.plan(main, clips, opts)    -> [{key, name, letter, label, why, edit}]   main = {key, video, name, edit}
 *   StudioVariants.nextRound(main, edits)     -> the round number to use (1 + highest round already made from this edit)
 *   StudioVariants.groups(edits, renders)     -> [{main, round, picked, items:[{letter, label, why, key, render}]}]
 *   StudioVariants.pick(mainEdit, render)     -> mainEdit with edit.picked = {render, edit, name, at}
 * Pure code, no DOM. Works in the page (window.StudioVariants) and in node (require).
 */
(function (root) {
  "use strict";
  var AD = (typeof module === "object" && module.exports) ? require("./studio-autodress.js") : root.StudioAutoDress;
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var LETTERS = ["a", "b", "c", "d"];
  // Sticker types the Clean look keeps: who is talking, the brand, the ending and the captions.
  var CLEAN_KEEP = { name: 1, logo: 1, caption: 1 };

  function mainKey(e) { return (e.edit && e.edit.variant && e.edit.variant.of) || e.key; }

  function nextRound(main, edits) {
    var key = mainKey(main), hi = 0;
    (edits || []).forEach(function (e) { var v = e.edit && e.edit.variant; if (v && v.of === key && +v.round > hi) hi = +v.round; });
    return hi + 1;
  }

  function talkSeconds(edit) {
    var t = 0, add = function (arr) { (arr || []).forEach(function (x) { t += Math.max(0.1, (+x.out || 0) - (+x.in || 0)); }); };
    var o = edit.openings && edit.opening >= 0 ? edit.openings[edit.opening] : null;
    if (o) add(o.talk);
    add(edit.talk);
    return t;
  }

  function plan(main, clips, opts) {
    opts = opts || {};
    var base = clone(main.edit || {});
    delete base.variant; delete base.picked; delete base.variantRounds;
    var round = opts.round || 1, key = mainKey(main), seed0 = String(opts.seed == null ? round : opts.seed);
    var video = main.video || opts.video;
    var openings = base.openings || [];
    var specs = [
      { label: "Normal B-roll", why: "Auto-dress as it comes: about a third of the video covered.", density: "normal" },
      { label: "Light B-roll", why: "More of you on camera, fewer cutaways (about a fifth covered).", density: "light" },
      { label: "Heavy B-roll", why: "Half the video is the team at work; you are mostly heard.", density: "heavy" },
      openings.length > 1
        ? { label: "Other opening", why: "Starts with a different opening, normal B-roll.", density: "normal", opening: ((+base.opening >= 0 ? +base.opening : -1) + 1) % openings.length }
        : { label: "Clean look", why: "Normal B-roll, but only the name tag, logo, ending and captions: no titles, key points or badges.", density: "normal", clean: true },
    ];
    return specs.map(function (s, i) {
      var e = clone(base);
      if (s.opening != null) e.opening = s.opening;
      var out = AD.dress(e, clips, { video: video, seed: seed0 + ":" + LETTERS[i], density: s.density }).edit;
      if (s.clean) {
        var end = talkSeconds(out) - 7;
        // Hand-placed stickers stay; of the auto ones keep only the name tag, logo, captions and the ending card.
        out.stickers = out.stickers.filter(function (x) { return x.auto !== "dress" || CLEAN_KEEP[x.type] || +x.at >= end; });
      }
      out.variant = { of: key, round: round, letter: LETTERS[i].toUpperCase(), label: s.label, why: s.why };
      return {
        key: (key + "-r" + round + LETTERS[i]).slice(0, 60),
        video: video,
        name: (main.name || "Edit").replace(/ \(version [A-D][^)]*\)$/, "") + " (version " + LETTERS[i].toUpperCase() + ": " + s.label + ")",
        letter: LETTERS[i].toUpperCase(), label: s.label, why: s.why, edit: out,
      };
    });
  }

  // Renders tab: one row per main edit and round, newest round first, each version with its newest render.
  function groups(edits, renders) {
    var byKey = {}, mains = {};
    (edits || []).forEach(function (e) { byKey[e.key] = e; });
    var newest = {};
    (renders || []).forEach(function (r) { var k = r.edit; if (!newest[k] || String(r.at) > String(newest[k].at)) newest[k] = r; });
    (edits || []).forEach(function (e) {
      var v = e.edit && e.edit.variant; if (!v) return;
      var g = mains[v.of + "|" + v.round] || (mains[v.of + "|" + v.round] = { mainKey: v.of, main: byKey[v.of] || null, round: +v.round, items: [] });
      g.items.push({ letter: v.letter, label: v.label, why: v.why, key: e.key, name: e.name, render: newest[e.key] || null });
    });
    return Object.keys(mains).map(function (k) {
      var g = mains[k];
      g.items.sort(function (a, b) { return a.letter < b.letter ? -1 : 1; });
      g.picked = g.main && g.main.edit && g.main.edit.picked || null;
      g.video = g.main ? g.main.video : (byKey[g.items[0].key] || {}).video;
      return g;
    }).sort(function (a, b) { return a.mainKey === b.mainKey ? b.round - a.round : (a.mainKey < b.mainKey ? -1 : 1); });
  }

  function pick(mainEdit, render, label) {
    var e = clone(mainEdit);
    e.edit = e.edit || {};
    e.edit.picked = { render: render.id, edit: render.edit, name: render.name || "", label: label || "", path: render.path || "", seconds: render.seconds || null, at: new Date().toISOString() };
    return e;
  }

  var api = { plan: plan, nextRound: nextRound, groups: groups, pick: pick, mainKey: mainKey, letters: LETTERS };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudioVariants = api;
})(typeof window !== "undefined" ? window : globalThis);
