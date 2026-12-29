/* Office prices on the door page and the pipeline board (module office-price; Jack 2026-12-29: the pricing calculator drives every price).
   No price and no price rule lives here. The office-price-sheet function works every price out from the owner's live rate card; this file asks for
   them, keeps a copy on the phone for doors with no signal, and looks one up. No answer = no price, never a guess. Tested in src/lib/__tests__/officePrice.test.ts */
(function (root) {
  "use strict";
  // The same list as DOOR_TYPE in supabase/functions/_shared/officePriceSheet.ts (a test keeps them equal). A kind that is not here has no price.
  var TYPE = { office: "office", realty: "office", medical: "medical", retail: "retail", childcare: "school", church: "worship", building: "common_area", pm: "common_area" };
  var OFTEN = [["weekly", "Once a week"], ["2x_week", "Twice a week"], ["3x_week", "3 times a week"], ["biweekly", "Every 2 weeks"], ["monthly", "Once a month"]];
  var KEY = "office-prices.v1", GOOD_DAYS = 14;
  function usd(c) { return "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function size(n) { return Number(n).toLocaleString("en-US") + " sq ft"; }
  function good(x) { return !!x && typeof x.date === "string" && Array.isArray(x.sheets) && x.sheets.length > 0 && !!x.zips && typeof x.zips === "object"; }
  /* A saved copy counts for a visit day only when it was made for a day close to it and in the same year: pay, and so the price, changes on January 1. */
  function fits(x, day) { return good(x) && x.date.slice(0, 4) === day.slice(0, 4) && Math.abs(Date.parse(x.date) - Date.parse(day)) <= GOOD_DAYS * 864e5; }
  function find(book, kind, zip) { var t = TYPE[kind], n = good(book) ? book.zips[String(zip || "").slice(0, 5)] : undefined; return t && n !== undefined && book.sheets[n] && book.sheets[n][t] || null; }
  /* { from: cents, upTo: sq ft, rows: [{sqft, per_visit_cents}], all: [[words, sheet]] } for one door, or null */
  function forDoor(book, kind, zip, often) {
    var all = find(book, kind, zip), s = all && all[often || "weekly"]; if (!s) return null;
    return { from: s.lowest_cents, upTo: s.up_to_sqft, rows: s.rows, all: OFTEN.filter(function (o) { return all[o[0]]; }).map(function (o) { return [o[1], all[o[0]]]; }) };
  }
  function read(store) { try { var x = JSON.parse((store || root.localStorage).getItem(KEY) || "null"); return good(x) ? x : null; } catch (e) { return null; } }
  function keep(x, store) { try { (store || root.localStorage).setItem(KEY, JSON.stringify(x)); } catch (e) { /* no room: prices need signal then */ } }
  /* ask(day) -> Promise of the function's answer. Always settles: fresh prices, else a saved copy that fits the day, else null. */
  function load(ask, day, store) {
    var saved = function () { var x = read(store); return fits(x, day) ? x : null; };
    return Promise.resolve().then(function () { return ask(day); }).then(function (x) { if (!good(x)) return saved(); keep({ date: x.date, sheets: x.sheets, zips: x.zips }, store); return x; }, saved);
  }
  var api = { TYPE: TYPE, OFTEN: OFTEN, usd: usd, size: size, good: good, fits: fits, forDoor: forDoor, load: load, read: read };
  root.OfficePrice = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
