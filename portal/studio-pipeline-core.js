/* Studio Pipeline core (module studio-pipeline; owner: field-job-pipeline session for Jack, 2026-12-14).
 * Jack 2026-12-14: "put designs into the studio pipeline". Loads the designs (studio-pipeline/items.json: picture, exact words, place
 * group) and Jack's answers (migration 3768: studio_pipeline_list / studio_pipeline_decide; this browser's storage until signed in),
 * and saves an answer: approved, changes (with his words) or back to needs_jack. Sends, prints, charges and mails nothing.
 *
 *   PipelineCore.open(StudioCore, fetch) -> {items, canDecide, why, decide(key, stage, words)}
 *   PipelineCore.shownWords(words) / counts(items) / byGroup(items) / merge(items, answers)
 */
(function (root) {
  "use strict";
  var STAGES = ["needs_jack", "changes", "approved", "printed"];
  var WORDMARK = { TWO: 1, HOUR: 1, MAIDS: 1 };
  var LOCAL = "studio-pipeline-answers";

  // The words worth reading: drop the stacked wordmark and single letters; keep everything else in drawing order.
  function shownWords(words) {
    var out = [];
    (words || []).forEach(function (w) {
      w = String(w).trim();
      if (w.length < 2 || WORDMARK[w]) return;
      var last = out[out.length - 1];
      // A line the drawing wrapped ("...kitchen, baths and" + "floors.") reads as one sentence again.
      if (last && /^[a-z(]/.test(w) && !/[.:?!]$/.test(last)) out[out.length - 1] = last + " " + w;
      else out.push(w);
    });
    return out;
  }
  function counts(items) {
    var n = { needs_jack: 0, changes: 0, approved: 0, printed: 0 };
    (items || []).forEach(function (it) { if (n[it.stage] != null) n[it.stage]++; });
    return n.needs_jack + " need you, " + n.changes + " changes asked, " + n.approved + " approved" + (n.printed ? ", " + n.printed + " printed" : "");
  }
  function byGroup(items) {
    var out = [], at = {};
    (items || []).slice().sort(function (a, b) { return (a.sort || 0) - (b.sort || 0); }).forEach(function (it) {
      var g = it.group || "Other";
      if (!at[g]) { at[g] = { group: g, audience: it.audience || "", items: [] }; out.push(at[g]); }
      at[g].items.push(it);
    });
    return out;
  }
  // Pictures and words from the export; stage and Jack's words from the database (or this browser).
  function merge(items, answers) {
    var a = answers || {};
    return (items || []).map(function (it) {
      var x = a[it.key] || {};
      var o = {}; for (var k in it) o[k] = it[k];
      o.stage = STAGES.indexOf(x.stage) >= 0 ? x.stage : "needs_jack";
      o.jack_words = x.jack_words || null;
      return o;
    });
  }

  async function open(StudioCore, fetchFn) {
    var res = await fetchFn("studio-pipeline/items.json", { cache: "no-store" });
    var exp = res.ok ? await res.json() : { items: [] };
    var S = StudioCore ? await StudioCore.connect() : { mode: "demo" };
    var P = { items: [], canDecide: true, why: "", db: false };
    var answers = {};
    if (S.mode === "db" && S.sb) {
      var r = await S.sb.rpc("studio_pipeline_list", { p_collection: null });
      if (!r.error && r.data) {
        P.db = true; P.canDecide = !!r.data.manager;
        (r.data.items || []).forEach(function (it) { answers[it.key] = it; });
        if (!P.canDecide) P.why = "Owner and managers answer these; you can look.";
      } else {
        P.why = "Answers save in this browser until migration 3768 is applied.";
      }
    } else {
      P.why = S.needSignIn ? "Sign in on the Studio page to save answers for the team; until then they stay in this browser." : (S.why || "");
    }
    if (!P.db) { try { answers = JSON.parse(root.localStorage.getItem(LOCAL) || "{}"); } catch (e) { answers = {}; } }
    P.items = merge(exp.items || [], answers);
    P.decide = async function (key, stage, words) {
      if (STAGES.indexOf(stage) < 0) throw new Error("Unknown stage");
      if (stage === "changes" && !String(words || "").trim()) throw new Error("Type what it should say.");
      if (P.db) {
        var d = await S.sb.rpc("studio_pipeline_decide", { p_key: key, p_stage: stage, p_words: words || null });
        if (d.error) throw new Error(d.error.message);
      } else {
        var all = {}; try { all = JSON.parse(root.localStorage.getItem(LOCAL) || "{}"); } catch (e) { all = {}; }
        all[key] = { stage: stage, jack_words: stage === "changes" ? String(words).trim() : (all[key] || {}).jack_words || null };
        root.localStorage.setItem(LOCAL, JSON.stringify(all));
      }
      P.items.forEach(function (it) {
        if (it.key !== key) return;
        it.stage = stage;
        if (stage === "changes") it.jack_words = String(words).trim();
      });
    };
    return P;
  }

  var api = { open: open, shownWords: shownWords, counts: counts, byGroup: byGroup, merge: merge, STAGES: STAGES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PipelineCore = api;
})(typeof window !== "undefined" ? window : globalThis);
