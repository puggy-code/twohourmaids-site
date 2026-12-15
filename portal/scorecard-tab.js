/* Scorecard tab for Channel Control (channel-tools-1214, 2026-12-14; module channelScorecard, migrations 3780 + 3781 applied 2026-12-14).
   Owner: Claude for Jack. Every channel ranked by spend, leads, bookings, cost per booking and first-visit revenue over the last 1-12 full
   weeks (channel_scorecard), with "Suggest pause" when cost per booking ran over its target 3 weeks in a row. READ-ONLY: nothing here
   switches, pauses or spends. Pausing stays Jack's tap (the 2095 proposals in Agent drafts, or the channel's own switch).
   Below it, the call-tracking plan (call_tracking_board): which channels get a number first and what it costs. The switch
   (organizations.call_tracking_on) stays OFF and no number is bought here.
   3830 (spend-scorecard, 2026-12-14): cost per lead (cpl_cents); spend includes the imported ledger (Meta / Google Ads / card / print lines).
   Print: the Print button prints this tab on one Letter page; the Mac's Print center has the same scorecard (bridge-os bos_channel_scorecard). */
(function () {
  var S = { rows: null, ct: null, weeks: 4, err: "", ctErr: "", show: "spend" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(c) { return c == null ? "-" : "$" + Math.round(c / 100).toLocaleString("en-US"); }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }

  function render(pane, opts) {
    css();
    if (S.rows === null && !S.err) { load(pane, opts); }
    var h = ['<div class="sc">'];
    h.push('<div class="sc-head"><div><h2>Weekly scorecard</h2><p class="sc-sub">Every channel ranked by spend over the last ' +
      '<select id="sc-weeks" aria-label="Weeks">' + [1, 2, 4, 8, 12].map(function (w) { return '<option value="' + w + '"' + (w === S.weeks ? " selected" : "") + ">" + w + " week" + (w > 1 ? "s" : "") + "</option>"; }).join("") +
      "</select>. Bookings are first visits. <b>Suggest pause</b> = over its cost-per-booking target 3 full weeks in a row. It only suggests: " +
      "you decide in Agent drafts or on the channel's switch.</p></div>" +
      '<div class="sc-acts"><label class="sc-meta"><input type="checkbox" id="sc-all"' + (S.show === "all" ? " checked" : "") + "> Show channels with no spend</label>" +
      '<button class="sc-btn" id="sc-print">Print</button></div></div>');
    if (S.err) h.push('<p class="sc-sub">Could not load the scorecard: ' + esc(S.err) + "</p>");
    else if (!S.rows) h.push('<p class="sc-sub">Adding up every channel…</p>');
    else {
      var rows = S.rows.filter(function (r) { return S.show === "all" || r.spend_cents > 0 || r.bookings > 0 || r.leads > 0; });
      var flagged = rows.filter(function (r) { return r.suggest_pause; }).length;
      var tot = rows.reduce(function (a, r) { a.s += +r.spend_cents; a.l += +r.leads; a.b += +r.bookings; a.r += +r.first_visit_revenue_cents; return a; }, { s: 0, l: 0, b: 0, r: 0 });
      h.push('<div class="sc-tiles"><div><span>Spend</span><b>' + money(tot.s) + "</b></div><div><span>Leads</span><b>" + num(tot.l) + "</b></div>" +
        "<div><span>Cost per lead</span><b>" + (tot.l && tot.s ? money(tot.s / tot.l) : "-") + "</b></div>" +
        "<div><span>Bookings</span><b>" + num(tot.b) + "</b></div><div><span>Cost per booking</span><b>" + (tot.b ? money(tot.s / tot.b) : "-") + "</b></div>" +
        "<div><span>First-visit revenue</span><b>" + money(tot.r) + "</b></div><div><span>Suggest pause</span><b>" + flagged + "</b></div></div>");
      h.push('<div class="sc-scroll"><table class="sc-t"><thead><tr><th class="r">#</th><th>Channel</th><th class="r">Spend</th><th class="r">Leads</th><th class="r">Cost / lead</th>' +
        '<th class="r">Bookings</th><th class="r" title="Scans of this channel&#39;s QR codes, and bookings that came in through one">QR scans</th><th class="r">Cost / booking</th><th class="r">Target</th><th class="r">First-visit revenue</th><th>Flag</th></tr></thead><tbody>');
      if (!rows.length) h.push('<tr><td colspan="11" class="sc-meta">No channel had spend, leads or bookings in these weeks.</td></tr>');
      rows.forEach(function (r) {
        var over = r.cpb_cents != null && r.cpb_cents > r.target_cents;
        h.push("<tr" + (r.suggest_pause ? ' class="sc-flag"' : "") + '><td class="r">' + r.rank + "</td><td><b>" + esc(r.name) + '</b><div class="sc-meta">' +
          esc(r.category || "") + (r.enabled ? "" : " · off") + "</div></td>" +
          '<td class="r">' + money(r.spend_cents) + '</td><td class="r">' + num(r.leads) + '</td><td class="r">' + (r.cpl_cents != null ? money(r.cpl_cents) : "-") +
          '</td><td class="r">' + num(r.bookings) + "</td>" + '<td class="r">' + qrCell(r.key) + "</td>" +
          '<td class="r' + (over ? " sc-over" : "") + '">' + (r.bookings > 0 && r.spend_cents > 0 ? money(r.cpb_cents) : r.spend_cents > 0 ? "none booked" : "-") + "</td>" +
          '<td class="r">' + money(r.target_cents) + '</td><td class="r">' + money(r.first_visit_revenue_cents) + "</td>" +
          "<td>" + (r.suggest_pause ? '<span class="sc-pill sc-warn">Suggest pause</span>' : "") + '<div class="sc-meta">' + esc(r.suggest_pause ? "" : r.why || "") + "</div></td></tr>");
      });
      h.push("</tbody></table></div>");
    }

    h.push('<section class="sc-sec"><h3>Call-tracking numbers <span class="sc-pill sc-mute">' + (S.ct && S.ct[0] && S.ct[0].switch_on ? "On" : "Off") + "</span></h3>" +
      '<p class="sc-sub">One local number per channel so a call or text names where it came from. About $1.15 a month each. ' +
      "The main line (763) 230-6795 stays primary and keeps going to Emily. Nothing is bought until you say so.</p>");
    if (S.ctErr) h.push('<p class="sc-sub">Could not load: ' + esc(S.ctErr) + "</p>");
    else if (S.ct) {
      var cost = S.ct.reduce(function (a, r) { return a + (+r.monthly_cost_cents || 0); }, 0);
      h.push('<div class="sc-scroll"><table class="sc-t"><thead><tr><th class="r">Order</th><th>Channel</th><th>Number</th><th>Why first</th><th class="r">Calls 28d</th><th class="r">Texts 28d</th></tr></thead><tbody>');
      S.ct.forEach(function (r, i) {
        h.push('<tr><td class="r">' + (i + 1) + "</td><td><b>" + esc(r.channel_name) + "</b></td><td>" + (r.e164 ? esc(r.e164) : '<span class="sc-meta">' + esc(r.status) + ", not bought</span>") +
          '</td><td class="sc-meta">' + esc(r.why) + '</td><td class="r">' + num(r.calls28) + '</td><td class="r">' + num(r.texts28) + "</td></tr>");
      });
      h.push("</tbody></table></div><p class=\"sc-meta\">All " + S.ct.length + " numbers: about $" + (cost / 100).toFixed(2) + " a month, plus about $0.0085 a minute for calls.</p>");
    }
    h.push("</section></div>");
    pane.innerHTML = h.join("");

    var w = document.getElementById("sc-weeks");
    if (w) w.onchange = function () { S.weeks = +w.value; S.rows = null; S.err = ""; render(pane, opts); };
    var all = document.getElementById("sc-all");
    if (all) all.onchange = function () { S.show = all.checked ? "all" : "spend"; render(pane, opts); };
    var p = document.getElementById("sc-print");
    if (p) p.onclick = function () { document.body.classList.add("sc-printing"); window.print(); setTimeout(function () { document.body.classList.remove("sc-printing"); }, 500); };
  }

  // QR scans per channel over the chosen weeks (3784 qr_channel_weeks: every printed code has its own short link, logged on scan).
  function qrCell(key) {
    var q = S.qr && S.qr[key];
    if (!q) return "-";
    return num(q.scans) + (q.bookings ? '<div class="sc-meta">' + num(q.bookings) + " booked</div>" : "");
  }
  function qrSum(list) {
    var m = {};
    (list || []).forEach(function (x) { var a = m[x.channel_key] || (m[x.channel_key] = { scans: 0, bookings: 0 }); a.scans += +x.scans; a.bookings += +x.bookings; });
    return m;
  }

  function load(pane, opts) {
    if (opts.demo) { S.rows = DEMO.rows.slice(); S.ct = DEMO.ct; S.qr = qrSum(DEMO.qr); return setTimeout(function () { render(pane, opts); }, 0); }
    S.rows = undefined; // loading
    opts.sb.rpc("channel_scorecard", { p_weeks: S.weeks }).then(function (res) {
      if (res.error) { S.err = res.error.message; S.rows = null; } else { S.err = ""; S.rows = res.data || []; }
      render(pane, opts);
    });
    opts.sb.rpc("qr_channel_weeks", { p_weeks: S.weeks }).then(function (res) {
      S.qr = res.error ? null : qrSum(res.data);
      render(pane, opts);
    });
    if (!S.ct) opts.sb.rpc("call_tracking_board").then(function (res) {
      if (res.error) S.ctErr = res.error.message; else S.ct = res.data || [];
      render(pane, opts);
    });
  }

  function css() {
    if (document.getElementById("sc-css")) return;
    var s = document.createElement("style"); s.id = "sc-css";
    s.textContent = ".sc h2{margin:0 0 4px;font-size:20px}.sc-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:8px}" +
      ".sc-sub{color:#5E6776;font-size:14px;margin:0 0 8px}.sc-meta{color:#5E6776;font-size:12.5px;margin-top:2px}.sc-acts{display:flex;gap:12px;align-items:center;white-space:nowrap}" +
      ".sc-btn{padding:7px 12px;border:1px solid #004AAD;color:#004AAD;background:#fff;border-radius:8px;cursor:pointer;font-size:14px}.sc-btn:hover{background:#004AAD;color:#fff}" +
      "#sc-weeks{padding:2px 4px;border:1px solid #cfd5df;border-radius:6px;font-size:13.5px}" +
      ".sc-tiles{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:8px 0 12px}.sc-tiles div{background:#fff;border:1px solid #e3e7ee;border-radius:12px;padding:8px 12px}" +
      ".sc-tiles span{display:block;color:#5E6776;font-size:12px}.sc-tiles b{font-size:18px;font-variant-numeric:tabular-nums}" +
      ".sc-sec{background:#fff;border:1px solid #e3e7ee;border-radius:12px;margin:12px 0;padding:8px 14px 12px}.sc-sec h3{font-size:16px;margin:8px 0}" +
      ".sc-scroll{overflow-x:auto;background:#fff;border:1px solid #e3e7ee;border-radius:12px}.sc-sec .sc-scroll{border:0}" +
      ".sc-t{width:100%;border-collapse:collapse;font-size:14px}.sc-t th{text-align:left;color:#5E6776;font-weight:600;font-size:12.5px;padding:6px 8px;border-bottom:1px solid #e3e7ee}" +
      ".sc-t td{padding:7px 8px;border-bottom:1px solid #f1f3f6;vertical-align:top}.sc-t .r{text-align:right;font-variant-numeric:tabular-nums}" +
      ".sc-flag td{background:#fff7f0}.sc-over{color:#a2470d;font-weight:700}" +
      ".sc-pill{border-radius:999px;padding:2px 8px;font-weight:700;font-size:12px;white-space:nowrap}.sc-warn{background:#fde9dc;color:#a2470d}.sc-mute{background:#eef0f3;color:#5E6776}" +
      "@media(max-width:700px){.sc-head{flex-direction:column}.sc-tiles{grid-template-columns:repeat(2,1fr)}}" +
      "@media print{body.sc-printing *{visibility:hidden}body.sc-printing .sc,body.sc-printing .sc *{visibility:visible}" +
      "body.sc-printing .sc{position:absolute;left:0;top:0;width:100%;font-family:'Times New Roman',serif;color:#000}" +
      "body.sc-printing .sc-acts,body.sc-printing #sc-weeks{display:none}body.sc-printing .sc-t{font-size:10pt}" +
      "body.sc-printing .sc-t td,body.sc-printing .sc-t th{border:1px solid #000;color:#000;padding:2px 4px;background:none}" +
      "body.sc-printing .sc-tiles div,body.sc-printing .sc-sec,body.sc-printing .sc-scroll{border:1px solid #000;border-radius:0}" +
      "body.sc-printing .sc-meta,body.sc-printing .sc-sub,body.sc-printing .sc-over{color:#000}@page{size:letter;margin:0.3in}}";
    document.head.appendChild(s);
  }

  var DEMO = {
    rows: [
      { rank: 1, key: "flyer_tubes", name: "Flyer tubes (newspaper boxes)", category: "Direct mail & print", enabled: true, spend_cents: 126900, leads: 14, cpl_cents: 9064, bookings: 5, cpb_cents: 25380, target_cents: 6000, first_visit_revenue_cents: 104500, weeks_over_streak: 3, suggest_pause: true, why: "" },
      { rank: 2, key: "meta_ads", name: "Meta ads (Facebook + Instagram)", category: "Paid social", enabled: true, spend_cents: 60000, leads: 31, cpl_cents: 1935, bookings: 12, cpb_cents: 5000, target_cents: 6000, first_visit_revenue_cents: 253800, weeks_over_streak: 0, suggest_pause: false, why: "" },
      { rank: 3, key: "angi", name: "Angi", category: "Lead platforms", enabled: true, spend_cents: 13262, leads: 6, bookings: 1, cpb_cents: 13262, target_cents: 6000, first_visit_revenue_cents: 21900, weeks_over_streak: 1, suggest_pause: false, why: "Over target 1 week in a row" },
      { rank: 4, key: "community_boards", name: "Community boards", category: "Guerrilla & street", enabled: true, spend_cents: 12000, leads: 4, bookings: 3, cpb_cents: 4000, target_cents: 6000, first_visit_revenue_cents: 58700, weeks_over_streak: 0, suggest_pause: false, why: "" },
      { rank: 5, key: "gas_pump", name: "Gas pump stickers", category: "Guerrilla & street", enabled: true, spend_cents: 11000, leads: 3, bookings: 2, cpb_cents: 5500, target_cents: 6000, first_visit_revenue_cents: 37800, weeks_over_streak: 0, suggest_pause: false, why: "" },
      { rank: 6, key: "google_business", name: "Google Business Profile", category: "Local & maps", enabled: true, spend_cents: 0, leads: 9, bookings: 4, cpb_cents: 0, target_cents: 6000, first_visit_revenue_cents: 84200, weeks_over_streak: 0, suggest_pause: false, why: "No spend" }
    ],
    qr: [
      { channel_key: "flyer_tubes", scans: 41, bookings: 3 }, { channel_key: "gas_pump", scans: 9, bookings: 1 }, { channel_key: "community_boards", scans: 12, bookings: 2 }
    ],
    ct: [
      { channel_name: "Google Business Profile", e164: null, status: "planned", why: "ON. Most calls today come from the Google profile.", calls28: 0, texts28: 0, monthly_cost_cents: 115, switch_on: false },
      { channel_name: "Flyer tubes (newspaper boxes)", e164: null, status: "planned", why: "ON, the biggest print budget. Print people call or text.", calls28: 0, texts28: 0, monthly_cost_cents: 115, switch_on: false },
      { channel_name: "Meta ads (Facebook + Instagram)", e164: null, status: "planned", why: "ON. Call-button ads; clicks are tracked already, calls are not.", calls28: 0, texts28: 0, monthly_cost_cents: 115, switch_on: false }
    ]
  };

  window.ScorecardTab = { render: render, _state: S };
})();
