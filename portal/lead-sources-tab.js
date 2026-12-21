/* Lead sources tab for Channel Control (Jack 2026-11-30: "bring all of its functionality into the web app"; migrations 2600 + 2601, both applied 2026-11-30).
   Whether every lead source still produces leads, and whether every new customer is tagged with the channel that won them. The board's
   cost per customer and the pause proposals only count tagged customers, so this is where they get fixed.
     1. Daily card switch (lead_source_watch_on): read through switch_board(), flipped with set_switch (owner only, logged). The card goes to
        Agent drafts and sends nothing.
     2. Every watched source: lead_source_health_mine(). The owner changes quiet days or stops watching one with set_lead_source_watch.
     3. Customers with no channel: untagged_customers_mine(days), with the database's guess. One tap saves a channel through
        set_customer_source (1812), the same as the customer card. Owners and managers.
     4. The latest daily card (ops_drafts, agent lead_source_watch).
   Nothing here sends, spends or messages anyone. */
(function () {
  var STATUS = {
    ok: ["OK", "ls-ok"], quiet: ["Quiet", "ls-warn"], untagged: ["Untagged", "ls-warn"], no_channel: ["No channel", "ls-warn"],
    off: ["Channel off", "ls-mute"], not_watched: ["Not watched", "ls-mute"]
  };
  var ORDER = { untagged: 0, no_channel: 1, quiet: 2, ok: 3, off: 4, not_watched: 5 };
  var S = { rows: null, sw: null, untagged: null, channels: [], card: null, days: 90, err: "", uErr: "", msg: "", busy: false };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function day(d) { if (!d) return "never"; var x = new Date(d + "T12:00:00"); return x.toLocaleDateString("en-US", { month: "short", day: "numeric" }); }
  function chName(k) { if (!k) return "none"; var c = S.channels.filter(function (x) { return x.key === k; })[0]; return c ? c.name : k; }

  function render(pane, opts) {
    var own = !!opts.canEdit, h = ['<div class="ls">'];
    h.push('<div class="ls-head"><div><h2>Lead sources</h2><p class="ls-sub">Is every source still sending leads, and does every new customer ' +
      "carry the channel that won them? Cost per customer and the pause proposals only count tagged customers.</p></div>");
    if (S.sw) {
      h.push('<div class="ls-sw"><div><b>Daily card</b> <span class="ls-pill ' + (S.sw.is_on ? "ls-ok" : "ls-mute") + '">' + (S.sw.is_on ? "On" : "Off") + "</span>" +
        '<div class="ls-meta">One card a day in Agent drafts from 7 AM when something needs a look. Sends nothing.</div></div>' +
        (own ? '<button class="ls-btn" id="ls-sw">' + (S.sw.is_on ? "Turn off" : "Turn on") + "</button>" : "") + "</div>");
    }
    h.push("</div>");
    if (S.msg) h.push('<p class="ls-msg">' + esc(S.msg) + "</p>");

    // sources
    if (S.err) h.push('<p class="ls-sub">Could not load the sources: ' + esc(S.err) + "</p>");
    else if (!S.rows) h.push('<p class="ls-sub">Checking every source…</p>');
    else {
      var rows = S.rows.slice().sort(function (a, b) { return (ORDER[a.status] - ORDER[b.status]) || a.label.localeCompare(b.label); });
      var bad = rows.filter(function (r) { return ["quiet", "untagged", "no_channel"].indexOf(r.status) >= 0; }).length;
      h.push('<section class="ls-sec"><h3>Every source <span class="ls-n">' + (bad ? bad + " to check" : "all fine") + "</span></h3>");
      h.push('<div class="ls-scroll"><table class="ls-t"><thead><tr><th>Source</th><th>Status</th><th>Last lead</th><th class="r">7 days</th><th class="r">28 days</th><th>Counts toward</th>' +
        (own ? "<th>Quiet after</th><th>Watch</th>" : "") + "</tr></thead><tbody>");
      rows.forEach(function (r) {
        var st = STATUS[r.status] || [r.status, "ls-mute"];
        var w = r.status !== "not_watched";
        h.push("<tr><td><b>" + esc(r.label) + '</b><div class="ls-meta">' + esc(r.note || "") + "</div></td>" +
          '<td><span class="ls-pill ' + st[1] + '">' + esc(st[0]) + "</span>" +
          (r.key === "new_bookings" && r.untagged28 != null ? '<div class="ls-meta">' + r.untagged28 + " of " + r.n28 + " untagged</div>" : "") + "</td>" +
          "<td>" + esc(day(r.last_seen)) + '</td><td class="r">' + (r.n7 || 0) + '</td><td class="r">' + (r.n28 || 0) + "</td>" +
          "<td>" + esc(chName(r.channel_key)) + "</td>" +
          (own ? '<td class="ls-nw"><input class="ls-q" type="number" min="1" max="90" value="' + (r.quiet_days || "") + '" data-k="' + esc(r.key) + '" aria-label="Quiet days for ' + esc(r.label) + '"> days</td>' +
            '<td><input type="checkbox" class="ls-w" data-k="' + esc(r.key) + '"' + (w ? " checked" : "") + ' aria-label="Watch ' + esc(r.label) + '"></td>' : "") +
          "</tr>");
      });
      h.push("</tbody></table></div>");
      if (!own) h.push('<p class="ls-meta">Only the owner changes quiet days and what is watched.</p>');
      h.push("</section>");
    }

    // untagged customers
    h.push('<section class="ls-sec"><h3>Customers with no channel <span class="ls-n">' + (S.untagged ? S.untagged.length : "…") + "</span></h3>");
    h.push('<p class="ls-sub">First visit in the last <select id="ls-days"><option value="30">30 days</option><option value="90">90 days</option><option value="365">year</option><option value="3650">all time</option></select>. ' +
      "Pick where each one came from; a suggestion is pre-filled when the database has one. Saved the same way as on the customer card.</p>");
    if (S.uErr) h.push('<p class="ls-sub">Could not load them: ' + esc(S.uErr) + "</p>");
    else if (S.untagged && !S.untagged.length) h.push('<p class="ls-sub">Every customer in this window has a channel.</p>');
    else if (S.untagged) {
      var opts2 = S.channels.map(function (c) { return '<option value="' + esc(c.key) + '">' + esc(c.name) + "</option>"; }).join("");
      h.push('<div class="ls-scroll"><table class="ls-t"><thead><tr><th>Customer</th><th>First visit</th><th class="r">Visits</th><th>Came from</th><th></th></tr></thead><tbody>');
      S.untagged.forEach(function (u) {
        h.push("<tr><td><b>" + esc(u.full_name || "No name") + "</b>" + (u.guess_how ? '<div class="ls-meta">Suggested: ' + esc(u.guess_how) + "</div>" : "") + "</td>" +
          "<td>" + esc(day(u.first_visit)) + '</td><td class="r">' + u.visits + "</td>" +
          '<td><select class="ls-ch" data-c="' + esc(u.customer_id) + '"><option value="">Choose…</option>' + opts2 + "</select></td>" +
          '<td><button class="ls-btn ls-save" data-c="' + esc(u.customer_id) + '">Save</button></td></tr>');
      });
      h.push("</tbody></table></div>");
    } else h.push('<p class="ls-sub">Loading…</p>');
    h.push("</section>");

    // latest card
    if (S.card) {
      h.push('<section class="ls-sec"><h3>Latest daily card <span class="ls-n">' + esc(new Date(S.card.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })) + "</span></h3>" +
        '<pre class="ls-card">' + esc(S.card.body) + "</pre></section>");
    }
    h.push("</div>");
    pane.innerHTML = h.join("");

    var sel = pane.querySelector("#ls-days"); if (sel) { sel.value = String(S.days); sel.onchange = function () { S.days = +sel.value; loadUntagged(pane, opts); }; }
    pane.querySelectorAll(".ls-ch").forEach(function (s) {
      var u = S.untagged.filter(function (x) { return x.customer_id === s.dataset.c; })[0];
      if (u && u.guess_channel) s.value = u.guess_channel;
    });
    var swb = pane.querySelector("#ls-sw"); if (swb) swb.onclick = function () { flip(pane, opts); };
    pane.querySelectorAll(".ls-q").forEach(function (i) { i.onchange = function () { setWatch(pane, opts, i.dataset.k, +i.value, null); }; });
    pane.querySelectorAll(".ls-w").forEach(function (i) { i.onchange = function () { setWatch(pane, opts, i.dataset.k, null, i.checked); }; });
    pane.querySelectorAll(".ls-save").forEach(function (b) {
      b.onclick = function () { var s = pane.querySelector('.ls-ch[data-c="' + b.dataset.c + '"]'); if (s && s.value) tag(pane, opts, b.dataset.c, s.value); };
    });
  }

  function say(pane, opts, msg) { S.msg = msg; render(pane, opts); }

  function flip(pane, opts) {
    if (S.busy) return; var to = !S.sw.is_on; S.busy = true;
    if (opts.demo) { S.sw.is_on = to; S.busy = false; say(pane, opts, "Demo: daily card " + (to ? "on" : "off") + " (nothing saved)."); return; }
    opts.sb.rpc("set_switch", { p_key: "lead_source_watch_on", p_on: to, p_confirm: null }).then(function (res) {
      S.busy = false;
      if (res.error) return say(pane, opts, "Not changed: " + res.error.message);
      S.sw.is_on = !!res.data; say(pane, opts, "Daily card turned " + (S.sw.is_on ? "on" : "off") + ".");
    });
  }

  function setWatch(pane, opts, key, quiet, watching) {
    if (opts.demo) {
      S.rows.forEach(function (r) { if (r.key === key) { if (quiet) r.quiet_days = quiet; if (watching != null) r.status = watching ? "ok" : "not_watched"; } });
      return say(pane, opts, "Demo: changed (nothing saved).");
    }
    opts.sb.rpc("set_lead_source_watch", { p_key: key, p_quiet_days: quiet, p_watching: watching }).then(function (res) {
      if (res.error) return say(pane, opts, "Not changed: " + res.error.message);
      S.msg = "Saved."; loadSources(pane, opts);
    });
  }

  function tag(pane, opts, customer, channel) {
    if (opts.demo) { S.untagged = S.untagged.filter(function (u) { return u.customer_id !== customer; }); return say(pane, opts, "Demo: tagged " + chName(channel) + " (nothing saved)."); }
    opts.sb.rpc("set_customer_source", { p_customer: customer, p_channel: channel }).then(function (res) {
      if (res.error) return say(pane, opts, "Not saved: " + res.error.message);
      S.untagged = S.untagged.filter(function (u) { return u.customer_id !== customer; });
      S.msg = "Tagged " + chName(channel) + "."; loadSources(pane, opts);
    });
  }

  function loadSources(pane, opts) {
    return opts.sb.rpc("lead_source_health_mine").then(function (res) {
      if (res.error) { S.err = res.error.message; S.rows = null; } else { S.err = ""; S.rows = res.data || []; }
      return opts.sb.from("lead_source_watch").select("key,quiet_days");
    }).then(function (res) {
      if (res && !res.error && S.rows) {
        var q = {}; (res.data || []).forEach(function (w) { q[w.key] = w.quiet_days; });
        S.rows.forEach(function (r) { r.quiet_days = q[r.key]; });
      }
      render(pane, opts);
    });
  }

  function loadUntagged(pane, opts) {
    S.untagged = null; render(pane, opts);
    opts.sb.rpc("untagged_customers_mine", { p_days: S.days }).then(function (res) {
      if (res.error) { S.uErr = res.error.message; S.untagged = []; } else { S.uErr = ""; S.untagged = res.data || []; }
      render(pane, opts);
    });
  }

  function css() {
    if (document.getElementById("ls-css")) return;
    var s = document.createElement("style"); s.id = "ls-css";
    s.textContent = ".ls h2{margin:0 0 4px;font-size:20px}.ls-head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;margin-bottom:8px}" +
      ".ls-sub{color:#5E6776;font-size:14px;margin:0 0 8px}.ls-meta{color:#5E6776;font-size:12.5px;margin-top:2px}.ls-msg{background:#e8f0fb;color:#004AAD;border-radius:8px;padding:8px 12px;font-size:14px}" +
      ".ls-sw{display:flex;gap:12px;align-items:center;background:#fff;border:1px solid #e3e7ee;border-radius:12px;padding:10px 14px;max-width:420px}" +
      ".ls-btn{padding:7px 12px;border:1px solid #004AAD;color:#004AAD;background:#fff;border-radius:8px;cursor:pointer;font-size:14px;white-space:nowrap}.ls-btn:hover{background:#004AAD;color:#fff}" +
      ".ls-sec{background:#fff;border:1px solid #e3e7ee;border-radius:12px;margin:12px 0;padding:8px 14px 12px}.ls-sec h3{font-size:16px;margin:8px 0}.ls-n{color:#5E6776;font-weight:500;font-size:13px}" +
      ".ls-scroll{overflow-x:auto}.ls-t{width:100%;border-collapse:collapse;font-size:14px}.ls-t th{text-align:left;color:#5E6776;font-weight:600;font-size:12.5px;padding:6px 8px;border-bottom:1px solid #e3e7ee}" +
      ".ls-t td{padding:8px;border-bottom:1px solid #f1f3f6;vertical-align:top}.ls-t .r{text-align:right;font-variant-numeric:tabular-nums}.ls-nw{white-space:nowrap}.ls-q{width:56px;padding:3px 6px;border:1px solid #cfd5df;border-radius:6px}" +
      ".ls-t select,#ls-days{padding:4px 6px;border:1px solid #cfd5df;border-radius:6px;font-size:13.5px;max-width:220px}" +
      ".ls-pill{border-radius:999px;padding:2px 8px;font-weight:700;font-size:12px;white-space:nowrap}.ls-ok{background:#e3f4e8;color:#1d6b38}.ls-warn{background:#fde9dc;color:#a2470d}.ls-mute{background:#eef0f3;color:#5E6776}" +
      ".ls-card{white-space:pre-wrap;font:13.5px/1.5 inherit;font-family:inherit;margin:0;color:#1f2733}" +
      "@media(max-width:700px){.ls-head{flex-direction:column}.ls-sw{max-width:none}}";
    document.head.appendChild(s);
  }

  var DEMO = {
    sw: { key: "lead_source_watch_on", is_on: true },
    channels: [{ key: "meta_ads", name: "Meta ads (Facebook + Instagram)" }, { key: "angi", name: "Angi" }, { key: "google_business", name: "Google Business Profile" },
      { key: "customer_referral", name: "Customer referrals" }, { key: "postcards", name: "Postcards" }, { key: "yard_signs", name: "Yard signs" }],
    rows: [
      { key: "new_bookings", label: "New customers (booked)", channel_key: null, last_seen: "2026-11-27", n7: 3, n28: 25, untagged28: 24, status: "untagged", note: "every new customer needs a channel", quiet_days: 7 },
      { key: "meta_leads", label: "Meta lead forms", channel_key: "meta_ads", last_seen: "2026-11-12", n7: 0, n28: 28, status: "quiet", note: "needs a Meta token with pages_manage_ads", quiet_days: 3 },
      { key: "angi_leads", label: "Angi leads", channel_key: "angi", last_seen: "2026-11-17", n7: 0, n28: 15, status: "quiet", note: "Angi New Opportunity notices", quiet_days: 10 },
      { key: "platform_leads", label: "Yelp, Nextdoor and other notices", channel_key: null, last_seen: "2026-11-23", n7: 0, n28: 36, status: "no_channel", note: "no channel reads this stream", quiet_days: 21 },
      { key: "emily_calls", label: "Calls and texts to Emily", channel_key: "emily_inbound", last_seen: "2026-11-26", n7: 1, n28: 5, status: "ok", note: "", quiet_days: 7 },
      { key: "gas_pump_leads", label: "Gas pump stickers", channel_key: "gas_pump", last_seen: null, n7: 0, n28: 0, status: "not_watched", note: "", quiet_days: 30 }
    ],
    untagged: [
      { customer_id: "d1", full_name: "Sample Customer A", first_visit: "2026-11-27", visits: 2, guess_channel: "angi", guess_how: "lead: angi" },
      { customer_id: "d2", full_name: "Sample Customer B", first_visit: "2026-11-20", visits: 1, guess_channel: null, guess_how: null }
    ],
    card: { created_at: "2026-11-30T13:17:00Z", body: "Angi leads: nothing since Nov 17 (15 in 28 days)\nMeta lead forms: nothing since Nov 12 (28 in 28 days)\nNew customers (booked): 24 of 25 new customers in 28 days have no channel" }
  };

  window.LeadSourcesTab = {
    render: function (pane, opts) {
      css();
      if (opts.demo) {
        S.sw = DEMO.sw; S.channels = DEMO.channels; if (!S.rows) S.rows = DEMO.rows.map(function (r) { return Object.assign({}, r); });
        if (!S.untagged) S.untagged = DEMO.untagged.slice(); S.card = DEMO.card; render(pane, opts); return;
      }
      render(pane, opts);
      opts.sb.rpc("switch_board").then(function (res) {
        if (!res.error) S.sw = (res.data || []).filter(function (r) { return r.key === "lead_source_watch_on"; })[0] || null;
        render(pane, opts);
      });
      opts.sb.from("channel_control").select("key,name").eq("area", "marketing").order("name").then(function (res) {
        if (!res.error) S.channels = res.data || [];
        loadSources(pane, opts);
        loadUntagged(pane, opts);
      });
      opts.sb.from("ops_drafts").select("body,created_at").eq("agent_key", "lead_source_watch").order("created_at", { ascending: false }).limit(1).then(function (res) {
        if (!res.error && res.data && res.data[0]) { S.card = res.data[0]; render(pane, opts); }
      });
    }
  };
})();
