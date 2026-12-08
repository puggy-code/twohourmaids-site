// How the arrival model is learning (web/arrival-model.html). Pure: no network, no DOM, so jest tests it (src/lib/__tests__/arrivalLearning.test.ts).
// The rules mirror supabase/functions/_shared/arrivalModel.ts: the model's own windows are used only once it has TRUST_MIN_N real visits and
// the actual arrival landed inside the shown window at least TRUST_MIN_HIT of the time; until then booking-availability uses the simple
// estimator. Wording stays encouraging (Jack: no "missed / failed / behind").
(function (root) {
  var TRUST_MIN_N = 30;
  var TRUST_MIN_HIT = 0.8;
  var SOURCES = { event: 'Arrived in the app', geofence: 'Phone location (200 m)', started: 'HERE text / Start' };

  function pct(x) { return Math.round((x || 0) * 100); }

  /** model: newest arrival_models row ({observations, metrics:{n,hitRate,plainHitRate,mae}, fitted_at}) or null.
   *  obs: visit_observations rows ({arrived_source, day}). marks: visit_text_marks rows for today ({at}). */
  function summarize(model, obs, marks) {
    var m = (model && model.metrics) || { n: 0, hitRate: 0, plainHitRate: 0, mae: 0 };
    var n = m.n || 0;
    var trusted = n >= TRUST_MIN_N && (m.hitRate || 0) >= TRUST_MIN_HIT;
    var bySource = {};
    (obs || []).forEach(function (o) { var k = o.arrived_source || 'none'; bySource[k] = (bySource[k] || 0) + 1; });
    var sources = Object.keys(SOURCES).map(function (k) { return { key: k, label: SOURCES[k], count: bySource[k] || 0 }; });
    var noArrival = bySource.none || 0;
    var line;
    if (trusted) line = 'The model is in use: its windows held ' + pct(m.hitRate) + '% of the time on the newest visits.';
    else if (n < TRUST_MIN_N) line = (TRUST_MIN_N - n) + ' more timed visits and the model can start setting arrival windows. Until then, booking uses the simple estimate.';
    else line = 'Enough visits. The model takes over once its windows hold ' + pct(TRUST_MIN_HIT) + '% of the time (now ' + pct(m.hitRate) + '%).';
    return {
      trusted: trusted,
      visits: n,
      need: TRUST_MIN_N,
      visitsPct: Math.min(100, Math.round((n / TRUST_MIN_N) * 100)),
      hitPct: pct(m.hitRate),
      plainHitPct: pct(m.plainHitRate),
      needHitPct: pct(TRUST_MIN_HIT),
      maeMin: Math.round(m.mae || 0),
      fittedAt: model ? model.fitted_at : null,
      recorded: (obs || []).length,
      sources: sources,
      noArrival: noArrival,
      doneToday: (marks || []).length,
      line: line,
    };
  }

  var api = { summarize: summarize, TRUST_MIN_N: TRUST_MIN_N, TRUST_MIN_HIT: TRUST_MIN_HIT, SOURCES: SOURCES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ArrivalLearning = api;
})(this);
