/* Scorecard tab for Channel Control (channel-tools-1214, 2026-12-14; module channelScorecard, migrations 3780 + 3781 applied 2026-12-14).
   Owner: Claude for Jack. Every channel ranked by spend, leads, bookings, cost per booking and first-visit revenue over the last 1-12 full
   weeks (channel_scorecard), with "Suggest pause" when cost per booking ran over its target 3 weeks in a row. READ-ONLY: nothing here
   switches, pauses or spends. Pausing stays Jack's tap (the 2095 proposals in Agent drafts, or the channel's own switch).
   Below it, the call-tracking plan (call_tracking_board): which channels get a number first and what it costs. The switch
   (organizations.call_tracking_on) stays OFF and no number is bought here.
   3830 (spend-scorecard, 2026-12-14): cost per lead (cpl_cents); spend includes the imported ledger (Meta / Google Ads / card / print lines).
   Print: the Print button prints this tab on one Letter page; the Mac's Print center has the same scorecard (bridge-os bos_channel_scorecard).
   Credit side by side (attribution-fix, 2026-12-14; module attributionShadow, migration 3796): every first booking in the last 8 weeks with the
   channel the old rule gives and the channel the new rule gives. READ-ONLY here. The switch (organizations.attribution_last_touch_on) went ON
   2026-12-15 with Jack's OK, so the new rule now fills customers whose source is still empty; nothing here changes a customer's credit. */
(function () {
  var S = { rows: null, ct: null, weeks: 4, err: "", ctErr: "", show: "spend", attr: null, attrErr: "" };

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

    attrSection(h);
    // Other costs (3811 channel_spend_entries): spend that is not on a tagged bank/card line or an ad platform, added to the weekly numbers.
    h.push('<section class="sc-sec" id="sc-costs"><h3>Other costs</h3>' +
      '<p class="sc-sub">Spend comes in three ways: tagged bank and card lines (automatic), ad platforms once they are connected, and costs typed here. ' +
      "Type only what the bank does not show by itself: cash or Zelle to field marketers, flyer-tube runs, a regular fee. A regular cost counts every week " +
      "or month until you end it. A QR batch with a cost counts too, unless the bank shows that channel's bill within two weeks.</p>");
    if (S.spErr) h.push('<p class="sc-sub">Could not load: ' + esc(S.spErr) + "</p>");
    var chans = (S.rows || []).slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    h.push('<form id="sc-add" class="sc-form">' +
      '<select id="sc-a-ch" aria-label="Channel" required><option value="">Channel</option>' + chans.map(function (r) { return '<option value="' + esc(r.key) + '">' + esc(r.name) + "</option>"; }).join("") + "</select>" +
      '<input id="sc-a-amt" type="number" min="1" step="0.01" placeholder="$ amount" aria-label="Amount in dollars" required>' +
      '<select id="sc-a-cad" aria-label="How often"><option value="once">Once</option><option value="weekly">Every week</option><option value="monthly">Every month</option></select>' +
      '<input id="sc-a-day" type="date" aria-label="Date or first date" value="' + new Date().toISOString().slice(0, 10) + '">' +
      '<select id="sc-a-paid" aria-label="Paid by"><option value="cash">Cash</option><option value="zelle">Zelle</option><option value="check">Check</option><option value="card">Card</option><option value="other" selected>Other</option></select>' +
      '<input id="sc-a-note" maxlength="300" placeholder="Note (what it was)" aria-label="Note">' +
      '<button class="sc-btn" type="submit">Add cost</button><span class="sc-meta" id="sc-a-msg">' + esc(S.spMsg || "") + "</span></form>");
    if (S.sp && S.sp.length) {
      h.push('<div class="sc-scroll"><table class="sc-t"><thead><tr><th>Channel</th><th class="r">Amount</th><th>How often</th><th>From</th><th>Until</th><th>Paid by</th><th>Note</th><th></th></tr></thead><tbody>');
      S.sp.forEach(function (e) {
        var how = { once: "Once", weekly: "Every week", monthly: "Every month" }[e.cadence] || e.cadence;
        h.push("<tr" + (e.voided ? ' class="sc-void"' : "") + "><td><b>" + esc(e.channel_name) + '</b></td><td class="r">$' + (e.cents / 100).toFixed(2) + "</td><td>" + how +
          "</td><td>" + esc(e.starts_on) + "</td><td>" + (e.cadence === "once" ? "" : esc(e.ends_on || "still going")) + "</td><td>" + esc({ cash: "Cash", zelle: "Zelle", check: "Check", card: "Card", other: "Other" }[e.paid_by] || e.paid_by) +
          '</td><td class="sc-meta">' + esc(e.note) + (e.voided ? " (removed)" : "") + "</td><td>" +
          (e.active ? '<button class="sc-link" data-end="' + esc(e.id) + '">End</button> ' : "") +
          (e.voided ? "" : '<button class="sc-link" data-void="' + esc(e.id) + '">Remove</button>') + "</td></tr>");
      });
      h.push("</tbody></table></div>");
    } else if (S.sp) h.push('<p class="sc-meta">No other costs typed yet.</p>');
    h.push("</section>");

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
    var f = document.getElementById("sc-add");
    if (f) f.onsubmit = function (ev) { ev.preventDefault(); addCost(pane, opts); };
    Array.prototype.forEach.call(pane.querySelectorAll("[data-end]"), function (b) { b.onclick = function () { costAct(pane, opts, "end_channel_spend", { p_id: b.getAttribute("data-end") }, "Ended."); }; });
    Array.prototype.forEach.call(pane.querySelectorAll("[data-void]"), function (b) {
      b.onclick = function () {
        var why = window.prompt("Remove this cost from the numbers? It is kept, marked removed. Why (optional):", "");
        if (why === null) return;
        costAct(pane, opts, "void_channel_spend", { p_id: b.getAttribute("data-void"), p_why: why }, "Removed.");
      };
    });
    var p = document.getElementById("sc-print");
    if (p) p.onclick = function () { document.body.classList.add("sc-printing"); window.print(); setTimeout(function () { document.body.classList.remove("sc-printing"); }, 500); };
  }

  // Who gets the credit: today's rule next to the new rule (3796 attribution_compare). Shadow only: nothing switches here.
  function attrSection(h) {
    h.push('<section class="sc-sec" id="sc-attr"><h3>Who gets the credit: today\'s rule and the new rule <span class="sc-pill sc-mute">New rule: on since Dec 15</span></h3>' +
      '<p class="sc-sub">Every first booking in the last 8 weeks. <b>Today</b>: the first website visit (kept 90 days), then the QR code, the ' +
      '"How did you hear about us?" answer, then the earliest lead. <b>New rule</b>: a friend code or a how-heard answer first (a Google Book-button ' +
      "or Meta-ad visit beats a plain \"Google\" or \"Facebook\" answer), otherwise the last tagged touch in the 30 days before booking (120 days for office postcards and packet drop-offs). " +
      "Customers already credited keep their credit. Since Dec 15 the new rule fills customers who have no credit yet.</p>");
    if (S.attrErr) { h.push('<p class="sc-meta">Not live yet: ' + esc(S.attrErr) + "</p></section>"); return; }
    if (!S.attr) { h.push('<p class="sc-meta">Comparing the two rules…</p></section>'); return; }
    var a = attrSum(S.attr);
    h.push('<div class="sc-tiles"><div><span>First bookings</span><b>' + num(a.n) + "</b></div><div><span>Credited now</span><b>" + num(a.stored) +
      "</b></div><div><span>Today's rule names one</span><b>" + num(a.cur) + "</b></div><div><span>New rule names one</span><b>" + num(a.shadow) +
      "</b></div><div><span>Unknown now, known under new rule</span><b>" + num(a.resolved) + "</b></div><div><span>No touch on record</span><b>" + num(a.none) + "</b></div></div>");
    h.push('<div class="sc-scroll"><table class="sc-t"><thead><tr><th>Channel</th><th class="r">Credited now</th><th class="r">Today\'s rule</th><th class="r">New rule</th><th class="r">Difference</th></tr></thead><tbody>');
    a.keys.forEach(function (k) {
      var c = a.by[k], d = c.shadow - c.cur;
      h.push("<tr><td><b>" + esc(k === "~" ? "Unknown" : k) + '</b></td><td class="r">' + num(c.stored) + '</td><td class="r">' + num(c.cur) + '</td><td class="r">' + num(c.shadow) +
        '</td><td class="r">' + (d > 0 ? "+" + d : d < 0 ? String(d) : "-") + "</td></tr>");
    });
    h.push("</tbody></table></div>");
    h.push('<details class="sc-meta"><summary>Each booking (' + num(a.n) + ')</summary><div class="sc-scroll"><table class="sc-t"><thead><tr><th>Customer</th><th>Booked</th>' +
      "<th>Credited now</th><th>Today's rule</th><th>New rule</th><th>Why</th><th>Touches on record</th></tr></thead><tbody>");
    S.attr.forEach(function (r) {
      h.push("<tr><td>" + esc(r.customer) + "</td><td>" + esc(String(r.booked_at || "").slice(0, 10)) + "</td><td>" + esc(r.stored_channel || "-") + "</td><td>" + esc(r.current_channel || "-") +
        "</td><td><b>" + esc(r.shadow_channel || "-") + "</b></td><td>" + esc(r.shadow_step ? r.shadow_step + ": " + (r.shadow_how || "") : "") + "</td><td>" + esc(r.touch_kinds || "none") + "</td></tr>");
    });
    h.push("</tbody></table></div></details></section>");
  }
  function attrSum(rows) {
    var a = { n: rows.length, stored: 0, cur: 0, shadow: 0, resolved: 0, none: 0, by: {}, keys: [] };
    function b(k) { k = k || "~"; return a.by[k] || (a.by[k] = { stored: 0, cur: 0, shadow: 0 }); }
    rows.forEach(function (r) {
      if (r.stored_channel) a.stored++;
      if (r.current_channel) a.cur++;
      if (r.shadow_channel) a.shadow++;
      if (!r.stored_channel && !r.current_channel && r.shadow_channel) a.resolved++;
      if (!r.touches) a.none++;
      b(r.stored_channel).stored++; b(r.current_channel).cur++; b(r.shadow_channel).shadow++;
    });
    a.keys = Object.keys(a.by).sort(function (x, y) { return x === "~" ? 1 : y === "~" ? -1 : (a.by[y].shadow + a.by[y].stored) - (a.by[x].shadow + a.by[x].stored) || (x < y ? -1 : 1); });
    return a;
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

  function addCost(pane, opts) {
    var v = function (id) { var el = document.getElementById(id); return el ? el.value : ""; };
    var cents = Math.round(parseFloat(v("sc-a-amt")) * 100);
    if (!v("sc-a-ch") || !(cents > 0)) { S.spMsg = "Pick a channel and an amount."; return render(pane, opts); }
    var args = { p_channel_key: v("sc-a-ch"), p_cents: cents, p_cadence: v("sc-a-cad"), p_starts_on: v("sc-a-day") || null, p_paid_by: v("sc-a-paid"), p_note: v("sc-a-note") };
    if (opts.demo) { S.sp = [{ id: "demo" + Date.now(), channel_key: args.p_channel_key, channel_name: ((S.rows || []).filter(function (r) { return r.key === args.p_channel_key; })[0] || {}).name || args.p_channel_key, cadence: args.p_cadence, cents: cents, starts_on: args.p_starts_on, ends_on: null, paid_by: args.p_paid_by, note: args.p_note, voided: false, active: args.p_cadence !== "once" }].concat(S.sp || []); S.spMsg = "Added (demo)."; return render(pane, opts); }
    opts.sb.rpc("add_channel_spend", args).then(function (res) {
      S.spMsg = res.error ? "Not added: " + res.error.message : "Added. The weekly numbers include it now.";
      if (!res.error) { S.rows = null; S.err = ""; S.sp = null; }
      render(pane, opts);
    });
  }
  function costAct(pane, opts, fn, args, ok) {
    if (opts.demo) { S.spMsg = ok + " (demo)"; return render(pane, opts); }
    opts.sb.rpc(fn, args).then(function (res) {
      S.spMsg = res.error ? res.error.message : ok;
      if (!res.error) { S.rows = null; S.err = ""; S.sp = null; }
      render(pane, opts);
    });
  }

  function load(pane, opts) {
    if (opts.demo) { S.rows = DEMO.rows.slice(); S.ct = DEMO.ct; S.qr = qrSum(DEMO.qr); S.attr = DEMO.attr; S.sp = S.sp || DEMO.sp; return setTimeout(function () { render(pane, opts); }, 0); }
    S.rows = undefined; // loading
    opts.sb.rpc("channel_scorecard", { p_weeks: S.weeks }).then(function (res) {
      if (res.error) { S.err = res.error.message; S.rows = null; } else { S.err = ""; S.rows = res.data || []; }
      render(pane, opts);
    });
    opts.sb.rpc("qr_channel_weeks", { p_weeks: S.weeks }).then(function (res) {
      S.qr = res.error ? null : qrSum(res.data);
      render(pane, opts);
    });
    if (!S.attr) opts.sb.rpc("attribution_compare", { p_days: 56 }).then(function (res) {
      if (res.error) S.attrErr = res.error.message; else { S.attrErr = ""; S.attr = res.data || []; }
      render(pane, opts);
    });
    if (!S.sp) opts.sb.rpc("channel_spend_list", { p_include_ended: false }).then(function (res) {
      if (res.error) S.spErr = res.error.message; else { S.spErr = ""; S.sp = res.data || []; }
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
      ".sc-form{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 10px}.sc-form input,.sc-form select{padding:6px 8px;border:1px solid #cfd5df;border-radius:8px;font-size:14px}" +
      "#sc-a-amt{width:110px}#sc-a-note{flex:1;min-width:160px}.sc-link{background:none;border:0;color:#004AAD;cursor:pointer;font-size:13px;padding:0 4px}.sc-void td{color:#9aa1ad;text-decoration:line-through}" +
      ".sc-pill{border-radius:999px;padding:2px 8px;font-weight:700;font-size:12px;white-space:nowrap}.sc-warn{background:#fde9dc;color:#a2470d}.sc-mute{background:#eef0f3;color:#5E6776}" +
      "@media(max-width:700px){.sc-head{flex-direction:column}.sc-tiles{grid-template-columns:repeat(2,1fr)}}" +
      "@media print{body.sc-printing *{visibility:hidden}body.sc-printing .sc,body.sc-printing .sc *{visibility:visible}" +
      "body.sc-printing .sc{position:absolute;left:0;top:0;width:100%;font-family:'Times New Roman',serif;color:#000}" +
      "body.sc-printing .sc-acts,body.sc-printing #sc-weeks,body.sc-printing .sc-form,body.sc-printing .sc-link{display:none}body.sc-printing .sc-t{font-size:10pt}" +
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
    attr: [
      { customer: "Chloe C.", booked_at: "2026-12-09", stored_channel: null, current_channel: null, shadow_channel: "google_business", shadow_step: "last touch in 30 days", shadow_how: "visit google organic gbp-main", touches: 1, touch_kinds: "visit" },
      { customer: "Dana R.", booked_at: "2026-12-08", stored_channel: null, current_channel: "google_business", shadow_channel: "reserve_with_google", shadow_step: "last touch in 30 days", shadow_how: "visit google gbp_booking reserve_with_google", touches: 2, touch_kinds: "visit" },
      { customer: "Karen J.", booked_at: "2026-12-07", stored_channel: "customer_referral", current_channel: "customer_referral", shadow_channel: "customer_referral", shadow_step: "how heard", shadow_how: "how heard: friend", touches: 1, touch_kinds: "how_heard" },
      { customer: "Becky L.", booked_at: "2026-11-13", stored_channel: null, current_channel: null, shadow_channel: null, shadow_step: null, shadow_how: null, touches: 0, touch_kinds: null }
    ],
    sp: [
      { id: "d1", channel_key: "flyer_tubes", channel_name: "Flyer tubes (newspaper boxes)", cadence: "weekly", cents: 31732, starts_on: "2026-11-24", ends_on: null, paid_by: "zelle", note: "Field marketer route pay + flyers", voided: false, active: true },
      { id: "d2", channel_key: "gas_pump", channel_name: "Gas pump stickers", cadence: "once", cents: 5000, starts_on: "2026-12-09", ends_on: null, paid_by: "cash", note: "Station owner, 10 pumps", voided: false, active: false }
    ],
    ct: [
      { channel_name: "Google Business Profile", e164: null, status: "planned", why: "ON. Most calls today come from the Google profile.", calls28: 0, texts28: 0, monthly_cost_cents: 115, switch_on: false },
      { channel_name: "Flyer tubes (newspaper boxes)", e164: null, status: "planned", why: "ON, the biggest print budget. Print people call or text.", calls28: 0, texts28: 0, monthly_cost_cents: 115, switch_on: false },
      { channel_name: "Meta ads (Facebook + Instagram)", e164: null, status: "planned", why: "ON. Call-button ads; clicks are tracked already, calls are not.", calls28: 0, texts28: 0, monthly_cost_cents: 115, switch_on: false }
    ]
  };

  window.ScorecardTab = { render: render, _state: S };
})();
