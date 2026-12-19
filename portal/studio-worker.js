/* Studio worker reliability (module video-studio-reliability; owner: Claude for Jack, 2026-12-19).
 * Plan item 6 (bridge-os specs/video-studio-next-builds.md): the Mac render worker rides out short Supabase hiccups (500 pages, 520 from
 * Cloudflare, "fetch failed", timeouts) instead of throwing away a finished hour-long render, and Studio > Video > Renders says plainly
 * when the Mac has stopped checking in, so a render does not sit on "Waiting for the Mac" with no explanation.
 *
 *   StudioWorker.transient(errOrStatus)      -> true for errors worth trying again (network, timeouts, 408/425/429/5xx, 520-530)
 *   StudioWorker.backoff(attempt, opts)      -> ms to wait before try number attempt+1 (2 s, 4 s, 8 s ... capped, with jitter)
 *   StudioWorker.withRetry(fn, opts)         -> runs fn(attempt) until it works, a non-transient error, or opts.tries is used up
 *                                               opts: {tries, baseMs, capMs, sleep, onRetry(err, attempt, waitMs), random}
 *   StudioWorker.short(message)              -> an error message without the HTML error page some gateways send back
 *   StudioWorker.status(row, nowMs, renders) -> {state: "on"|"busy"|"late"|"off"|"unknown", text, since, waiting}
 *                                               row = mac_report('studio') row {worker, seen_at, report}; renders = the Renders list
 * Pure code, no DOM. Works in the page (window.StudioWorker) and in node (require) for the Mac worker.
 */
(function (root) {
  "use strict";

  var TRANSIENT_STATUS = { 408: 1, 425: 1, 429: 1, 500: 1, 502: 1, 503: 1, 504: 1, 520: 1, 521: 1, 522: 1, 523: 1, 524: 1, 525: 1, 527: 1, 530: 1 };
  var TRANSIENT_TEXT = /fetch failed|operation was aborted|aborterror|timed? ?out|econnreset|econnrefused|enotfound|eai_again|etimedout|socket hang up|network|schema cache|<!doctype html/i;

  // A number (HTTP status), an Error, or a message like "complete: 520 " (what the worker's bridge call throws).
  function statusOf(x) {
    if (typeof x === "number") return x;
    if (x && typeof x.status === "number") return x.status;
    var m = /:\s(\d{3})(\s|$)/.exec(String((x && x.message) || x || ""));
    return m ? +m[1] : 0;
  }
  function transient(x) {
    if (x == null) return false;
    var st = statusOf(x);
    if (st) return !!TRANSIENT_STATUS[st];
    return TRANSIENT_TEXT.test(String((x && x.message) || x));
  }

  function backoff(attempt, opts) {
    opts = opts || {};
    var base = opts.baseMs == null ? 2000 : opts.baseMs, cap = opts.capMs == null ? 60000 : opts.capMs;
    var rnd = typeof opts.random === "function" ? opts.random() : Math.random();
    var ms = Math.min(cap, base * Math.pow(2, Math.max(0, attempt - 1)));
    return Math.round(ms * (0.8 + 0.4 * rnd));
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function withRetry(fn, opts) {
    opts = opts || {};
    var tries = Math.max(1, opts.tries == null ? 5 : opts.tries), sleep = opts.sleep || wait, isT = opts.transient || transient;
    for (var attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (e) {
        if (attempt >= tries || !isT(e)) throw e;
        var ms = backoff(attempt, opts);
        if (opts.onRetry) { try { opts.onRetry(e, attempt, ms); } catch (_) { /* logging must not stop the retry */ } }
        await sleep(ms);
      }
    }
  }

  // "claim: 500 <!DOCTYPE html><html>...": keep the useful head, drop the page.
  function short(msg) {
    var s = String(msg == null ? "" : msg);
    var i = s.search(/<!doctype|<html/i);
    if (i >= 0) s = s.slice(0, i).trim() + " (gateway error page)";
    return s.replace(/\s+/g, " ").trim().slice(0, 200);
  }

  // ---------------------------------------------------------------- Renders tab: is the Mac there?
  var LATE_MS = 3 * 60000, OFF_MS = 15 * 60000;   // the worker heartbeats every minute
  function ago(ms) {
    var m = Math.round(ms / 60000);
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    var h = Math.round(m / 6) / 10;
    if (h < 48) return h + " h ago";
    return Math.round(h / 24) + " days ago";
  }
  function status(row, nowMs, renders) {
    var list = renders || [];
    var waiting = list.filter(function (r) { return r && r.status === "queued"; }).length;
    var running = list.some(function (r) { return r && r.status === "running"; });
    if (!row || !row.seen_at) {
      return { state: "unknown", since: null, waiting: waiting, text: "Could not read the Mac worker's check-ins." + (waiting ? " Renders still wait in line." : "") };
    }
    var seen = Date.parse(row.seen_at), age = Math.max(0, (nowMs == null ? Date.now() : nowMs) - seen);
    var rep = row.report || {}, busy = !!rep.running_long_job || running;
    var trouble = rep.last_error && rep.last_error.at && (nowMs == null ? Date.now() : nowMs) - Date.parse(rep.last_error.at) < 15 * 60000 ? rep.last_error : null;
    if (age >= OFF_MS) {
      return { state: "off", since: row.seen_at, waiting: waiting,
        text: "The Mac worker has not checked in since " + new Date(seen).toLocaleString() + " (" + ago(age) + ")." +
          (waiting ? " " + waiting + (waiting === 1 ? " render waits" : " renders wait") + " in line and start on their own when it is back." : "") +
          " Fix: Mac 7 AM list, or restart the video worker (com.twohourmaids.mac-worker-video)." };
    }
    if (age >= LATE_MS) {
      return { state: "late", since: row.seen_at, waiting: waiting,
        text: "The Mac worker last checked in " + ago(age) + ". Usually a short network hiccup: it keeps trying on its own." };
    }
    var t = busy ? "The Mac worker is on and rendering" : "The Mac worker is on and ready";
    t += " (checked in " + ago(age) + ")";
    if (waiting) t += ". " + waiting + " waiting in line";
    t += ".";
    if (trouble) t += " It rode out a connection hiccup at " + new Date(Date.parse(trouble.at)).toLocaleTimeString() + " and kept going.";
    return { state: busy ? "busy" : "on", since: row.seen_at, waiting: waiting, text: t };
  }

  var api = { transient: transient, backoff: backoff, withRetry: withRetry, short: short, status: status, ago: ago, LATE_MS: LATE_MS, OFF_MS: OFF_MS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.StudioWorker = api;
})(typeof window !== "undefined" ? window : this);
