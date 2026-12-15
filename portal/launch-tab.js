/* Launch tab + readiness line for Channel Control (channel-launch module, migrations 3840 + 3841; Claude for Jack, 2026-12-14).
   Jack (2026-12-13): get the marketing channels "fully online fully automated ... so I can just click a button and get it going ...
   routed to our field marketing agent, route it to our sales lead, route it to me as a job that I could do, maybe even verifying".

   1. Every Channel Control card gets a readiness line: score, route, and what is blocking (channel_readiness, computed from data).
   2. The Launch tab: Jack's jobs (tick off, verify), every marketing channel with its checks, and the owner-only Launch button
      (launch_channel: on + level + weekly budget + route in one logged step). The button shows only while the switch
      organizations.channel_launch_live is ON (it ships OFF) and only to the owner; managers read.
   3. Proof this week per launched channel (channel_proof_week): what "done" means for its route and whether it is done.
   Field agents: work is OFFERED on the field offers board, never assigned (1099). Nothing here sends, spends or names anyone. */
(function () {
  var S = { rows: null, byKey: {}, jobs: null, proof: null, on: false, err: "", busy: {}, open: {}, msg: {} };
  var ROUTES = [["field_agent", "Field agents (offered)"], ["sales_lead", "Sales lead"], ["jack", "Jack's jobs"], ["mac", "The Mac"],
                ["emily", "Emily"], ["crew", "Crews"], ["va", "The VA"], ["manager", "A manager"]];
  var RLABEL = {}; ROUTES.forEach(function (r) { RLABEL[r[0]] = r[1]; });

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(c) { return "$" + Math.round((c || 0) / 100).toLocaleString("en-US"); }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }
  function ok(r) { if (r.error) throw new Error(r.error.message); return r.data; }

  // ------------------------------------------------------------------ data
  function load(opts) {
    if (opts.demo) { setRows(DEMO.rows); S.jobs = DEMO.jobs; S.proof = DEMO.proof; S.on = DEMO.on; return Promise.resolve(); }
    var sb = opts.sb;
    return Promise.all([
      sb.rpc("channel_readiness").then(ok),
      sb.rpc("my_channel_jobs").then(ok).catch(function () { return []; }),
      sb.rpc("channel_proof_week").then(ok).catch(function () { return []; }),
      sb.rpc("channel_launch_on").then(ok).catch(function () { return false; })
    ]).then(function (r) { S.err = ""; setRows(r[0] || []); S.jobs = r[1] || []; S.proof = r[2] || []; S.on = !!r[3]; })
      .catch(function (e) { S.err = /channel_readiness|function|schema cache/i.test(e.message) ? "not_applied" : e.message; S.rows = S.rows || []; });
  }
  function setRows(rows) { S.rows = rows; S.byKey = {}; rows.forEach(function (r) { S.byKey[r.key] = r; }); }

  // ------------------------------------------------------------------ card line (Marketing / Hiring tabs)
  function strip(key) {
    var r = S.byKey[key]; if (!r) return "";
    var cls = r.ready ? "ln-ok" : r.score >= 50 ? "ln-mid" : "ln-low";
    return '<div class="ln-strip"><span class="ln-score ' + cls + '" title="Readiness: checks passed out of the checks that apply">' +
      (r.ready ? "Ready " : "Readiness ") + r.score + "</span> Route: <b>" + esc(RLABEL[r.route] || r.route) + "</b>" +
      (r.launched_at ? ' · <span class="ln-meta">launched ' + esc(String(r.launched_at).slice(0, 10)) + "</span>" : "") +
      (r.blockers && r.blockers.length ? '<div class="ln-block">Blocking: ' + esc(r.blockers.join(" · ")) + "</div>" : "") + "</div>";
  }

  // ------------------------------------------------------------------ the tab
  function render(pane, opts) {
    css();
    if (S.rows === null) { pane.innerHTML = '<p class="ln-meta" style="padding:16px">Checking every channel…</p>'; load(opts).then(function () { render(pane, opts); }); return; }
    var owner = !!opts.canEdit, h = ['<div class="ln">'];
    h.push('<div class="ln-hero"><div class="ln-kick">One click to go live</div><h2>Launch channels</h2><i class="ln-bar"></i>' +
      '<p>Each channel is checked from the data: built, packet or copy, tracking, budget, who it goes to, compliance note, backend live. ' +
      "When nothing blocks, Launch turns it on with its level, budget and route in one logged step.</p>" +
      '<div class="ln-sw">Launch switch: <b>' + (S.on ? "On" : "Off") + "</b>" + (S.on ? "" : " · the Launch button appears when you turn on <b>Channel launch</b>") + "</div></div>");
    if (S.err === "not_applied") h.push('<p class="ln-meta">Readiness is not live yet: migrations 3840 and 3841 wait on your yes.</p>');
    else if (S.err) h.push('<p class="ln-meta">Could not load: ' + esc(S.err) + "</p>");

    h.push(jobsHtml(owner));
    h.push(listHtml(owner));
    h.push(proofHtml());
    h.push("</div>");
    pane.innerHTML = h.join("");
    wire(pane, opts);
  }

  function jobsHtml(owner) {
    var jobs = S.jobs || [], open = jobs.filter(function (j) { return j.status === "open"; });
    var h = ['<section class="ln-sec"><h3>Jack\'s jobs and the sales lead\'s <span class="ln-pill">' + open.length + " open</span></h3>" +
      '<p class="ln-meta"><a href="channel-jobs.html">Open the Channel jobs page ›</a> (the sales lead signs in there with their app phone and PIN)</p>'];
    if (!jobs.length) h.push('<p class="ln-meta">No jobs yet. A channel launched to you or the sales lead makes one each Monday.</p>');
    jobs.forEach(function (j) {
      var o = S.open[j.id];
      h.push('<div class="ln-job' + (j.status !== "open" ? " is-done" : "") + '"><span class="ln-check">' + (j.status === "open" ? "" : "✓") + "</span><div>" +
        "<b>" + esc(j.title) + '</b><div class="ln-meta">' + esc(j.channel_name) + " · " + esc(j.route === "jack" ? "Jack" : "Sales lead" + (j.assigned_name ? " (" + j.assigned_name + ")" : " (nobody named yet)")) +
        " · week of " + esc(j.week_of) + "</div>" +
        (j.status !== "open" ? '<div class="ln-meta">Done: ' + esc(j.outcome) + (j.leads ? " · " + num(j.leads) + " leads" : "") +
          (j.proof_url ? ' · <a href="' + esc(j.proof_url) + '" target="_blank" rel="noopener">proof</a>' : "") + (j.status === "verified" ? " · <b>verified</b>" : "") + "</div>" : "") +
        (o ? '<div class="ln-form"><input data-out="' + esc(j.id) + '" placeholder="What happened?" aria-label="What happened"><input data-leads="' + esc(j.id) + '" type="number" min="0" placeholder="Leads" aria-label="Leads">' +
             '<input data-proof="' + esc(j.id) + '" placeholder="Proof link (https://, optional)" aria-label="Proof link"><button class="ln-btn" data-done="' + esc(j.id) + '">Done</button></div>' : "") +
        (S.msg[j.id] ? '<div class="ln-err">' + esc(S.msg[j.id]) + "</div>" : "") + "</div><div>" +
        (j.status === "open" && !o && (owner || j.route === "sales_lead") ? '<button class="ln-btn2" data-tick="' + esc(j.id) + '">Tick off</button>' : "") +
        (j.status === "done" && owner ? '<button class="ln-btn2" data-verify="' + esc(j.id) + '">Verify</button>' : "") + "</div></div>");
    });
    h.push("</section>");
    return h.join("");
  }

  function listHtml(owner) {
    var rows = (S.rows || []).filter(function (r) { return r.area === "marketing"; }).slice()
      .sort(function (a, b) { return (b.ready - a.ready) || (b.score - a.score) || a.name.localeCompare(b.name); });
    var ready = rows.filter(function (r) { return r.ready; }).length;
    var h = ['<section class="ln-sec"><h3>Every marketing channel <span class="ln-pill">' + ready + " of " + rows.length + " ready</span></h3>" +
      '<p class="ln-meta">Field agents always get work as offers on the field offers board. Nobody is assigned field work.</p>'];
    rows.forEach(function (r) {
      var o = S.open["c:" + r.key];
      h.push('<div class="ln-row"><div class="ln-rhead"><div><b>' + esc(r.name) + '</b> <span class="ln-meta">' + esc(r.category) +
        (r.enabled ? " · on, level " + r.level : " · off") + (r.launched_at ? " · launched " + esc(String(r.launched_at).slice(0, 10)) : "") + "</span></div>" +
        '<span class="ln-score ' + (r.ready ? "ln-ok" : r.score >= 50 ? "ln-mid" : "ln-low") + '">' + r.score + "</span></div>" +
        '<div class="ln-checks">' + (r.checks || []).map(function (c) {
          var st = c.ok === true ? "y" : c.ok === false ? (c.blocking ? "n" : "w") : "na";
          return '<span class="ln-c ln-' + st + '" title="' + esc(c.why) + '">' + esc(c.label) + "</span>";
        }).join("") + "</div>" +
        (r.blockers && r.blockers.length ? '<div class="ln-block">Blocking: ' + esc(r.blockers.join(" · ")) + "</div>" : "") +
        '<div class="ln-meta">Route: ' + esc(RLABEL[r.route] || r.route) + (r.route_is_default ? " (from the channel profile)" : "") + "</div>" +
        (owner && S.on && r.ready && !o ? '<button class="ln-btn" data-openl="' + esc(r.key) + '">' + (r.launched_at ? "Launch again" : "Launch") + "…</button>" : "") +
        (o ? launchForm(r) : "") + (S.msg["c:" + r.key] ? '<div class="ln-err">' + esc(S.msg["c:" + r.key]) + "</div>" : "") + "</div>");
    });
    h.push("</section>");
    return h.join("");
  }

  function launchForm(r) {
    var k = esc(r.key);
    return '<div class="ln-form ln-launch"><label>Route <select data-lr="' + k + '">' + ROUTES.map(function (x) {
        return '<option value="' + x[0] + '"' + (x[0] === r.route ? " selected" : "") + ">" + esc(x[1]) + "</option>"; }).join("") + "</select></label>" +
      '<label>Level <input data-ll="' + k + '" type="number" min="1" max="100" step="5" value="' + (r.level || 30) + '"></label>' +
      '<label>Weekly budget $ <input data-lb="' + k + '" type="number" min="0" max="20000" step="10" value="' + Math.round((r.weekly_budget_cents || 0) / 100) + '"></label>' +
      '<label class="ln-wide">Compliance note <input data-ln="' + k + '" maxlength="500" value="' + esc(r.compliance_note || "") + '" placeholder="Consent, quiet hours, return address, approved words…"></label>' +
      '<button class="ln-btn" data-go="' + k + '">Launch now</button> <button class="ln-btn2" data-cancel="' + k + '">Cancel</button>' +
      '<div class="ln-meta">Turns it on at this level and budget, saves the route, and writes one line in the Log. Anything that spends money or texts or calls someone still asks you in the Approve inbox.</div></div>';
  }

  function proofHtml() {
    var rows = S.proof || [];
    var h = ['<section class="ln-sec"><h3>Proof of work this week</h3>'];
    if (!rows.length) { h.push('<p class="ln-meta">Nothing launched yet.</p></section>'); return h.join(""); }
    h.push('<div class="ln-scroll"><table class="ln-t"><thead><tr><th>Channel</th><th>Route</th><th>Done means</th><th>This week</th><th class="r">QR scans</th><th class="r">Leads 4 wk</th><th class="r">Booked 4 wk</th></tr></thead><tbody>');
    rows.forEach(function (p) {
      var pr = p.proof || {}, f = pr.field, extra = f ? num(f.done) + " of " + num(f.target) + " units done" + (f.held ? ", " + num(f.held) + " held (no photo/GPS)" : "")
        : pr.mac ? num(pr.mac.units) + " of " + num(pr.mac.target) + " units" : pr.job ? (pr.job.status === "open" ? "job open" : pr.job.status) : pr.task || "";
      h.push("<tr><td><b>" + esc(p.name) + "</b></td><td>" + esc(RLABEL[p.route] || p.route) + '</td><td class="ln-meta">' + esc(p.done_rule) + "</td><td>" +
        (p.done === true ? '<span class="ln-score ln-ok">Done</span>' : p.done === false ? '<span class="ln-score ln-mid">Not yet</span>' : '<span class="ln-meta">No report</span>') +
        (extra ? '<div class="ln-meta">' + esc(extra) + "</div>" : "") + '</td><td class="r">' + num(pr.qr_scans_week) + '</td><td class="r">' + num(pr.leads_4w) +
        '</td><td class="r">' + num(pr.bookings_4w) + "</td></tr>");
    });
    h.push("</tbody></table></div></section>");
    return h.join("");
  }

  // ------------------------------------------------------------------ actions
  function wire(pane, opts) {
    function again() { render(pane, opts); }
    function act(key, p) {
      S.busy[key] = true; S.msg[key] = "";
      return p.then(function () { delete S.open[key]; return load(opts); }).catch(function (e) { S.msg[key] = e.message || String(e); })
        .then(function () { S.busy[key] = false; again(); if (opts.onChange) opts.onChange(); });
    }
    function rpc(name, args) { return opts.demo ? Promise.resolve() : opts.sb.rpc(name, args).then(ok); }
    function val(sel) { var el = pane.querySelector(sel); return el ? el.value : ""; }
    pane.querySelectorAll("[data-tick]").forEach(function (b) { b.onclick = function () { S.open[b.getAttribute("data-tick")] = true; again(); }; });
    pane.querySelectorAll("[data-done]").forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute("data-done"), out = val('[data-out="' + id + '"]').trim();
        if (out.length < 3) { S.msg[id] = "Say what happened: that is the proof it was done."; return again(); }
        b.disabled = true;
        act(id, rpc("done_channel_job", { p_id: id, p_outcome: out, p_leads: Number(val('[data-leads="' + id + '"]')) || 0,
                                          p_proof_url: val('[data-proof="' + id + '"]').trim() || null }));
      };
    });
    pane.querySelectorAll("[data-verify]").forEach(function (b) { b.onclick = function () { b.disabled = true; act(b.getAttribute("data-verify"), rpc("verify_channel_job", { p_id: b.getAttribute("data-verify") })); }; });
    pane.querySelectorAll("[data-openl]").forEach(function (b) { b.onclick = function () { S.open["c:" + b.getAttribute("data-openl")] = true; again(); }; });
    pane.querySelectorAll("[data-cancel]").forEach(function (b) { b.onclick = function () { delete S.open["c:" + b.getAttribute("data-cancel")]; again(); }; });
    pane.querySelectorAll("[data-go]").forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute("data-go"), r = S.byKey[k];
        var route = val('[data-lr="' + k + '"]'), level = Number(val('[data-ll="' + k + '"]')), budget = Math.round(Number(val('[data-lb="' + k + '"]')) * 100);
        if (!(level >= 1 && level <= 100)) { S.msg["c:" + k] = "Level is 1 to 100."; return again(); }
        if (!(budget >= 0 && budget <= 2000000)) { S.msg["c:" + k] = "Weekly budget is $0 to $20,000."; return again(); }
        if (!window.confirm("Launch " + r.name + " now? On at level " + level + ", " + money(budget) + " a week, routed to " + (RLABEL[route] || route) + ".")) return;
        b.disabled = true;
        act("c:" + k, rpc("launch_channel", { p_key: k, p_route: route, p_level: level, p_weekly_budget_cents: budget,
                                              p_compliance_note: val('[data-ln="' + k + '"]').trim() || null }));
      };
    });
  }

  function css() {
    if (document.getElementById("ln-css")) return;
    var s = document.createElement("style"); s.id = "ln-css";
    s.textContent = [
      ".ln{display:grid;gap:18px;padding:4px 0 24px}",
      ".ln-hero{background:#0047AB;color:#fff;border-radius:20px;padding:22px 24px}",
      ".ln-hero h2{font:800 30px/1.1 Poppins,'Inter Tight',sans-serif;margin:4px 0 8px;color:#fff}",
      ".ln-kick{font:700 12px Poppins,sans-serif;letter-spacing:3px;text-transform:uppercase;color:#FFE600}",
      ".ln-bar{display:block;width:56px;height:5px;background:#FFE600;border-radius:3px;margin-bottom:10px}",
      ".ln-hero p{margin:0 0 10px;max-width:760px;line-height:1.45}",
      ".ln-sw{display:inline-block;background:#FFE600;color:#0A2F51;border-radius:999px;padding:6px 14px;font-weight:600}",
      ".ln-sec{background:#fff;border-radius:18px;box-shadow:0 10px 30px rgba(0,71,171,.14);padding:18px 20px;color:#1F3347}",
      ".ln-sec h3{font:700 20px Poppins,'Inter Tight',sans-serif;color:#0047AB;margin:0 0 10px;display:flex;gap:10px;align-items:center}",
      ".ln-pill{font:600 12px Inter,sans-serif;background:#EEF4FD;color:#0047AB;border-radius:999px;padding:3px 10px}",
      ".ln-meta{color:#4A5B6C;font-size:13px}",
      ".ln-row{border-top:1px solid #E3EAF4;padding:12px 0;display:grid;gap:6px}",
      ".ln-rhead{display:flex;justify-content:space-between;gap:10px;align-items:center}",
      ".ln-score{display:inline-block;border-radius:999px;padding:2px 10px;font:700 13px Poppins,sans-serif}",
      ".ln-ok{background:#FFE600;color:#0047AB}.ln-mid{background:#EEF4FD;color:#0047AB}.ln-low{background:#F4F6FA;color:#4A5B6C}",
      ".ln-checks{display:flex;flex-wrap:wrap;gap:6px}",
      ".ln-c{border-radius:999px;padding:2px 10px;font-size:12px;font-weight:600}",
      ".ln-y{background:#E5F5EE;color:#178A43}.ln-n{background:#FDECEA;color:#B42318}.ln-w{background:#FFF4E5;color:#C2410C}.ln-na{background:#F4F6FA;color:#4A5B6C}",
      ".ln-block{color:#C2410C;font-size:13px}",
      ".ln-btn{background:#FFE600;color:#0047AB;border:0;border-radius:999px;min-height:40px;padding:0 18px;font:700 14px Poppins,sans-serif;cursor:pointer;justify-self:start}",
      ".ln-btn2{background:#fff;color:#0047AB;border:2px solid #0047AB;border-radius:999px;min-height:40px;padding:0 16px;font:700 14px Poppins,sans-serif;cursor:pointer}",
      ".ln-btn:disabled,.ln-btn2:disabled{opacity:.5}",
      ".ln-form{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-top:6px}",
      ".ln-form input,.ln-form select{border:1.5px solid #B9C6D4;border-radius:12px;padding:8px 10px;font-size:15px;min-width:90px}",
      ".ln-form label{display:grid;gap:3px;font-size:12px;color:#4A5B6C}.ln-wide{flex:1 1 320px}.ln-wide input{width:100%}",
      ".ln-launch{background:#EEF4FD;border-radius:14px;padding:12px}",
      ".ln-err{color:#B42318;font-size:13px}",
      ".ln-job{display:grid;grid-template-columns:28px 1fr auto;gap:10px;border-top:1px solid #E3EAF4;padding:10px 0;align-items:start}",
      ".ln-check{width:24px;height:24px;border-radius:50%;border:2px solid #0047AB;display:grid;place-items:center;color:#0047AB;font-weight:800}",
      ".ln-job.is-done .ln-check{background:#FFE600;border-color:#FFE600}",
      ".ln-strip{margin-top:8px;font-size:13px;color:#1F3347;border-top:1px dashed #E3EAF4;padding-top:6px}",
      ".ln-scroll{overflow-x:auto}.ln-t{width:100%;border-collapse:collapse;font-size:14px}.ln-t th,.ln-t td{padding:8px;border-top:1px solid #E3EAF4;text-align:left;vertical-align:top}.ln-t .r{text-align:right}"
    ].join("\n");
    document.head.appendChild(s);
  }

  var DEMO = {
    on: true,
    rows: [
      { key: "postcards", name: "Postcards", area: "marketing", category: "Mail", enabled: false, level: 0, weekly_budget_cents: 0, status: "built_off", route: "jack", route_is_default: true,
        compliance_note: "", launched_at: null, score: 83, ready: true, blockers: [],
        checks: [{ id: "built", label: "Built", ok: true, blocking: true, why: "Built, waiting to be switched on" }, { id: "copy", label: "Packet / copy", ok: true, blocking: false, why: "Weekly command on file" },
                 { id: "tracking", label: "Tracking", ok: true, blocking: false, why: "3 QR batches" }, { id: "budget", label: "Budget", ok: null, blocking: false, why: "No budget (fine if it costs nothing)" },
                 { id: "route", label: "Route", ok: true, blocking: true, why: "Jack's jobs" }, { id: "compliance", label: "Compliance note", ok: false, blocking: false, why: "No compliance note yet" },
                 { id: "backend", label: "Backend live", ok: true, blocking: true, why: "Wired" }] },
      { key: "review_keycards", name: "Review key cards", area: "marketing", category: "Reviews", enabled: true, level: 40, weekly_budget_cents: 0, status: "partly_built", route: "crew", route_is_default: false,
        compliance_note: "Ask in person only; no texts.", launched_at: "2026-12-14T15:00:00Z", score: 100, ready: true, blockers: [],
        checks: [{ id: "built", label: "Built", ok: true, blocking: true, why: "Live check passes (the gaps note is out of date)" }, { id: "backend", label: "Backend live", ok: true, blocking: true, why: "Live (checked just now)" }] },
      { key: "yard_signs", name: "Yard signs", area: "marketing", category: "Field", enabled: false, level: 0, weekly_budget_cents: 0, status: "built_off", route: "field_agent", route_is_default: true,
        compliance_note: "", launched_at: null, score: 43, ready: false, blockers: ["Field offers stop at $0: set a weekly budget", "Field agents: the field offers switch is off"],
        checks: [{ id: "budget", label: "Budget", ok: false, blocking: true, why: "Field offers stop at $0: set a weekly budget" }, { id: "route", label: "Route", ok: false, blocking: true, why: "Field agents: the field offers switch is off" }] },
      { key: "property_managers", name: "Property managers", area: "marketing", category: "Commercial", enabled: false, level: 0, weekly_budget_cents: 0, status: "partly_built", route: "sales_lead", route_is_default: false,
        compliance_note: "", launched_at: null, score: 57, ready: false, blockers: ["No sales lead named yet"],
        checks: [{ id: "route", label: "Route", ok: false, blocking: true, why: "No sales lead named yet" }] },
      { key: "google_lsa", name: "Google Local Services", area: "marketing", category: "Paid search", enabled: false, level: 0, weekly_budget_cents: 0, status: "built_off", route: "jack", route_is_default: true,
        compliance_note: "", launched_at: null, score: 50, ready: false, blockers: ["Needs you, an account or key"],
        checks: [{ id: "backend", label: "Backend live", ok: false, blocking: true, why: "Needs you, an account or key" }] }
    ],
    jobs: [
      { id: "j1", channel_key: "postcards", channel_name: "Postcards", week_of: "2026-12-14", route: "jack", title: "Mail 150 postcards in 55408, 55419 for $50", detail: "", assigned_name: "Jack",
        status: "open", outcome: "", leads: 0, proof_url: null },
      { id: "j2", channel_key: "referral_partners", channel_name: "Referral partners", week_of: "2026-12-14", route: "sales_lead", title: "Visit 5 realtor offices with packets", detail: "", assigned_name: null,
        status: "done", outcome: "Dropped 5 packets, 2 asked for pricing", leads: 2, proof_url: null }
    ],
    proof: [
      { key: "review_keycards", name: "Review key cards", route: "crew", done_rule: "QR scans or results logged this week (review taps, sign scans).", done: true,
        proof: { qr_scans_week: 6, leads_4w: 0, bookings_4w: 0 } },
      { key: "yard_signs", name: "Yard signs", route: "field_agent", done_rule: "Every offered unit done with a photo and GPS. A unit with no photo or GPS is held for a manager to look at.", done: false,
        proof: { qr_scans_week: 3, leads_4w: 4, bookings_4w: 1, field: { target: 30, offered: 30, taken: 12, done: 9, held: 1 } } }
    ]
  };

  window.LaunchTab = { render: render, load: load, strip: strip, _state: S };
})();
