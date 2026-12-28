/* This week tab for Channel Control (2490, 2026-11-29: unified marketing from Jan 1, 2027).
   What the field team, the VA and the Mac should do this week, worked out from each channel's switch, level (dial) and weekly budget
   in channel_control, read through field_marketing_week() (owner + managers). Nothing here sends, spends or assigns: field agents are
   1099 and work is OFFERED, never assigned (the wording below says "offer"). Change a dial in the Marketing tab; this list follows it.
   Print = a one-page sheet for the Monday huddle.
   2531 (2026-11-30): reads channel_week_commands() (the same rows plus a command for every channel that had none) and falls back to
   field_marketing_week() until 2531 is applied. "Log the week" records spend, units, leads and bookings for a channel nothing else
   records (log_channel_week, append-only: logging again corrects it). Logging records numbers only; it moves no money. */
(function () {
  var RUNNER = { field_agent: "Field agents (offered)", va: "VA", mac: "Mac automation", jack: "Jack", manager: "Manager", crew: "Crews at their cleans", emily: "Emily" };
  var ORDER = ["field_agent", "crew", "va", "manager", "mac", "emily", "jack"];
  var S = { rows: null, err: "", week: null, offers: null };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(c) { return "$" + Math.round((c || 0) / 100).toLocaleString("en-US"); }

  function render(pane, opts) {
    if (S.err) { pane.innerHTML = '<p class="fw-sub">Could not load this week\'s plan: ' + esc(S.err) + "</p>"; return; }
    if (!S.rows) { pane.innerHTML = '<p class="fw-sub">Working out this week\'s plan…</p>'; return; }
    var on = S.rows.filter(function (r) { return r.enabled && r.level > 0; });
    var budget = on.reduce(function (a, r) { return a + (r.weekly_budget_cents || 0); }, 0);
    // Spend since Monday from the page's one spend list (channels.html spentIn, 2026-12-28); null = the weekly numbers did not load.
    var spentOf = opts.spentThisWeek || null;
    var spent = spentOf ? on.reduce(function (a, r) { return a + spentOf(r.key); }, 0) : 0;
    var h = ['<div class="fw"><div class="fw-head"><div><h2>This week' + (S.week ? " · week of " + esc(S.week) : "") + "</h2>",
      '<p class="fw-sub">' + on.length + " channels on. Budget " + money(budget) + " a week, " + (spentOf ? money(spent) + " spent since Monday. " : "spend not loaded. ") +
      "Turn a dial up or down in the Marketing tab and this list follows. Field work is offered to agents, never assigned.</p></div>",
      '<button class="fw-print" id="fw-print">Print the week</button></div>'];
    if (!on.length) h.push('<p class="fw-sub">No channel is on with a level above 0, so there is nothing to do this week.</p>');
    ORDER.concat(Object.keys(RUNNER).filter(function (k) { return ORDER.indexOf(k) < 0; })).forEach(function (who) {
      var rows = on.filter(function (r) { return (r.runner || "jack") === who; });
      if (!rows.length) return;
      h.push('<section class="fw-sec"><h3>' + esc(RUNNER[who] || who) + ' <span class="fw-n">' + rows.length + "</span></h3><ol>");
      rows.forEach(function (r) {
        var sp = spentOf ? spentOf(r.key) : 0, over = r.weekly_budget_cents > 0 && sp > r.weekly_budget_cents;
        h.push("<li><b>" + esc(r.command) + "</b>" +
          '<div class="fw-meta">' + esc(r.name) + " · level " + r.level +
          (r.weekly_budget_cents ? " · budget " + money(r.weekly_budget_cents) + "/wk" : "") +
          (sp ? ' · <span class="' + (over ? "fw-over" : "") + '">spent ' + money(sp) + " since Monday</span>" : "") +
          (r.target_zips && r.target_zips.length ? " · ZIPs " + esc(r.target_zips.join(", ")) : "") +
          (r.status !== "live" ? ' · <span class="fw-tag">' + esc(({ built_off: "built, was off", partly_built: "partly built", idea: "idea only" })[r.status] || r.status) + "</span>" : "") +
          "</div>" + (r.kpi_line ? '<div class="fw-kpi">Count: ' + esc(r.kpi_line) + "</div>" : "") +
          (S.canLog ? '<details class="fw-log" data-key="' + esc(r.key) + '"><summary>Log the week</summary><form>' +
            '<label>Spent $<input name="spend" inputmode="decimal" size="6"></label><label>' + esc(r.unit || "Units") + ' <input name="units" inputmode="numeric" size="5"></label>' +
            '<label>Leads <input name="leads" inputmode="numeric" size="4"></label><label>Booked <input name="bookings" inputmode="numeric" size="4"></label>' +
            '<label class="fw-note">Note <input name="note" maxlength="500"></label><button type="submit">Save</button><span class="fw-saved" aria-live="polite"></span></form></details>' : "") +
          "</li>");
      });
      h.push("</ol></section>");
    });
    var idle = S.rows.filter(function (r) { return !(r.enabled && r.level > 0) && r.status === "live"; });
    if (idle.length) h.push('<p class="fw-sub">Built and ready but off this week: ' + idle.map(function (r) { return esc(r.name); }).join(", ") + ".</p>");
    if (S.offers && S.offers.length) h.push(offersTable(S.offers));
    h.push("</div>");
    pane.innerHTML = h.join("");
    pane.querySelector("#fw-print").onclick = function () { window.print(); };
    pane.querySelectorAll(".fw-log form").forEach(function (f) {
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var key = f.parentNode.getAttribute("data-key"), msg = f.querySelector(".fw-saved"), n = function (x) { return Math.max(0, Math.round(Number(String(f[x].value || "0").replace(/[$,]/g, "")) || 0)); };
        var args = { p_key: key, p_week: S.week && S.week !== "demo" ? S.week : null, p_spend_cents: Math.round(Number(String(f.spend.value || "0").replace(/[$,]/g, "")) * 100) || 0,
                     p_units: n("units"), p_leads: n("leads"), p_bookings: n("bookings"), p_note: f.note.value || "" };
        msg.textContent = "Saving…";
        if (!S.sb) { msg.textContent = "Saved (demo)"; return; }
        S.sb.rpc("log_channel_week", args).then(function (res) {
          msg.textContent = res.error ? "Not saved: " + res.error.message : "Saved. Log again to correct it.";
        });
      });
    });
  }

  // 2540 field channel offers: what the week's commands became on the 1099 Offers board (offered, taken, done with photo + GPS, passed),
  // the pay + spend lines so far and why offers stopped. Read through field_channel_offers_week() (2540, live); hidden if the read fails.
  function offersTable(rows) {
    var on = rows[0] && rows[0].switch_on;
    var h = ['<section class="fw-sec"><h3>Field offers <span class="fw-n">' + (on ? "switch ON" : "switch OFF: nothing is offered") + "</span></h3>",
      '<div style="overflow-x:auto"><table class="fw-t"><tr><th>Channel</th><th>Target</th><th>Offered</th><th>Taken</th><th>Done</th><th>Held</th><th>Passes</th><th>Spent</th><th>Budget left</th><th>Why stopped</th></tr>'];
    rows.forEach(function (r) {
      var gen = r.mode === "generate";
      h.push("<tr><td>" + esc(r.name) + (r.price_is_draft && r.unit_price_cents ? ' <span class="fw-tag">draft $' + (r.unit_price_cents / 100).toFixed(2) + " a unit</span>" : "") + "</td>" +
        '<td class="fw-r">' + (r.target_units || 0) + '</td><td class="fw-r">' + (gen ? r.offered_units : "–") + '</td><td class="fw-r">' + (gen ? r.taken_units : "–") +
        '</td><td class="fw-r">' + (r.done_units || 0) + '</td><td class="fw-r">' + (r.held_units || 0) + '</td><td class="fw-r">' + (gen ? r.passes : "–") +
        '</td><td class="fw-r">' + money(r.spent_cents) + '</td><td class="fw-r">' + (gen ? money(Math.max(0, r.budget_left_cents || 0)) : "–") + "</td><td>" + esc(r.stopped || "Offering") + "</td></tr>");
    });
    h.push("</table></div><p class=\"fw-sub\">Offered, never assigned: agents take or pass. Each unit done with a photo and GPS is a pay line and spend on this channel. Held = a manager looks before it is paid.</p></section>");
    return h.join("");
  }

  function css() {
    if (document.getElementById("fw-css")) return;
    var s = document.createElement("style"); s.id = "fw-css";
    s.textContent = ".fw h2{margin:0 0 4px;font-size:20px}.fw-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:8px}" +
      ".fw-sub{color:#5E6776;font-size:14px;margin:0 0 8px}.fw-print{padding:8px 12px;border:1px solid #004AAD;color:#004AAD;background:#fff;border-radius:8px;cursor:pointer;font-size:14px;white-space:nowrap}" +
      ".fw-sec{background:#fff;border:1px solid #e3e7ee;border-radius:12px;margin:10px 0;padding:6px 14px}.fw-sec h3{font-size:16px;margin:8px 0}.fw-n{color:#5E6776;font-weight:500;font-size:13px}" +
      ".fw-sec ol{margin:0 0 8px;padding-left:22px}.fw-sec li{padding:6px 0;border-bottom:1px solid #f1f3f6;font-size:15px}.fw-sec li:last-child{border-bottom:0}" +
      ".fw-log{margin-top:4px;font-size:13px}.fw-log summary{cursor:pointer;color:#004AAD}.fw-log form{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin-top:6px}" +
      ".fw-log input{border:1px solid #e3e7ee;border-radius:8px;padding:4px 6px;font:inherit}.fw-log .fw-note input{width:180px}.fw-log button{padding:5px 12px;border:1px solid #004AAD;color:#004AAD;background:#fff;border-radius:8px;cursor:pointer}" +
      ".fw-saved{color:#5E6776}@media print{.fw-log{display:none}}" +
      ".fw-meta,.fw-kpi{color:#5E6776;font-size:12.5px;margin-top:2px}.fw-over{color:#a2470d;font-weight:700}.fw-tag{background:#fde9dc;color:#a2470d;border-radius:999px;padding:1px 7px;font-weight:700}" +
      ".fw-t{border-collapse:collapse;width:100%;font-size:13.5px}.fw-t th,.fw-t td{text-align:left;padding:5px 6px;border-bottom:1px solid #f1f3f6;white-space:nowrap}.fw-t th{color:#5E6776;font-size:12px}.fw-r{text-align:right!important;font-variant-numeric:tabular-nums}" +
      "@media print{.tabs,.top,header,#fw-print{display:none!important}.fw-sec{break-inside:avoid;border:0}}@media(max-width:700px){.fw-head{flex-direction:column}}";
    document.head.appendChild(s);
  }

  var DEMO_ROWS = [
    { key: "flyer_tubes", name: "Newspaper-tube flyers", runner: "field_agent", enabled: true, level: 50, weekly_budget_cents: 15000, spent7_cents: 9000, status: "live", command: "Offer agents 2,200 newspaper-tube flyers on cleared routes", target_zips: [], kpi_line: "flyers, scans, leads, bookings" },
    { key: "yard_signs", name: "Yard signs", runner: "field_agent", enabled: true, level: 50, weekly_budget_cents: 5000, spent7_cents: 0, status: "built_off", command: "Offer agents 88 yard-sign placements in 55416, 55410, 55408", target_zips: ["55416", "55410", "55408"], kpi_line: "signs out, scans, leads" },
    { key: "events", name: "Live events + booths", runner: "field_agent", enabled: true, level: 40, weekly_budget_cents: 20000, spent7_cents: 0, status: "partly_built", command: "Offer agents 2 live events (booth + sign-up sheet)", target_zips: [], kpi_line: "events, sign-ups, leads" },
    { key: "walk_ins", name: "Office walk-ins", runner: "field_agent", enabled: true, level: 30, weekly_budget_cents: 0, spent7_cents: 0, status: "built_off", command: "Offer agents 23 office walk-ins near this week's cleans in 55416, 55410, 55408", target_zips: [], kpi_line: "visits, contacts, leads" },
    { key: "google_lsa", name: "Google Local Services Ads", runner: "jack", enabled: true, level: 60, weekly_budget_cents: 10000, spent7_cents: 12500, status: "built_off", command: "Keep LSA at $100 a week, office cleaning only; dispute junk leads", target_zips: [], kpi_line: "leads, cost per lead, bookings" }
  ];

  window.FieldWeekTab = {
    render: function (pane, opts) {
      css();
      S.canLog = true; S.sb = opts.demo ? null : opts.sb; // owner + managers may log (log_channel_week checks the role)
      if (opts.demo) { S.rows = DEMO_ROWS; S.week = "demo"; render(pane, opts); return; }
      render(pane, opts);
      function done(res) {
        if (res.error) { S.err = res.error.message; S.rows = null; render(pane, opts); return; }
        S.err = ""; S.rows = res.data || []; S.week = S.rows.length ? S.rows[0].week_of : null; render(pane, opts);
      }
      // channel_week_commands (2531) adds the fallback commands; until it is applied, the 2490 function answers alone.
      opts.sb.rpc("channel_week_commands").then(function (res) { return res.error ? opts.sb.rpc("field_marketing_week") : res; }).then(done);
      // 2540: the Field offers table (hidden if the read fails).
      opts.sb.rpc("field_channel_offers_week").then(function (res) {
        S.offers = res.error ? null : (res.data || []); if (S.rows) render(pane, opts);
      });
    }
  };
})();
