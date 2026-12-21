/* Control board tab for Channel Control (Jack 2026-11-28, main session: "control board for every single function. marketing, hiring, app
   features, texting, all pieces of the puzzle. search ... download ... attach unbuilt or needs work to the items we aren't ready to ship").
   One list from control_board() (2480): every organizations switch, every marketing/hiring channel, the J1126-2 owner cards, every FOS
   function and web page, every Mac agent and every unbuilt queue item, by area, each tagged Shipped / Ready / Built / Needs work / Unbuilt.
   Switches: owner only (set_control, logged). A plain switch or channel flips for real. A card or build item records your OK ("Approved");
   a builder then finishes the go-live and marks it Live. test_mode and charges_frozen ask you to type CUTOVER first.
   Download: the filtered list as a CSV file. Managers see everything read-only. */
(function () {
  var AREAS = ["marketing", "hiring", "texting", "customers", "operations", "training", "money", "app", "security", "systems"];
  var AREA_NAME = { marketing: "Marketing", hiring: "Hiring", texting: "Texting", customers: "Customers + booking", operations: "Operations",
                    training: "Training", money: "Money", app: "App + pages", security: "Security", systems: "Systems + Mac agents" };
  var READY = { shipped: ["Shipped", "#e6f4ea", "#157347"], ready: ["Ready, waits on you", "#e8f0fe", "#0A47A8"], built: ["Built", "#eef0f4", "#3c4350"],
                needs_work: ["Needs work", "#fde9dc", "#a2470d"], unbuilt: ["Unbuilt", "#FFED00", "#10151E"] };
  var SOURCE = { card: "Owner card", switch: "Switch", channel: "Channel", fos_function: "App function", web_page: "Web page", mac_agent: "Mac agent", queue: "Queue item" };
  var CUTOVER_KEYS = { test_mode: 1, charges_frozen: 1, lockout_customer_texts: 1 };
  var S = { rows: [], q: "", ready: "notready", area: "all", source: "all", busy: {}, open: {}, levers: null, leversErr: "", cc: {} };
  // Levers (2490, 2026-11-29): a channel row opens to its level, weekly budget and every other way it moves (app switches, Mac switches,
  // app screens, outside sites) from channel_levers_board(). Owner flips through set_channel / set_channel_lever (logged); managers read.
  var LKIND = { org_switch: "App switch", mac_switch: "Mac switch", app: "App screen", outside: "Outside site" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function isOn(r) { return r.state === "on" || r.state === "approved" || r.state === "live"; }
  function match(r) {
    if (S.area !== "all" && r.area !== S.area) return false;
    if (S.source !== "all" && r.source !== S.source) return false;
    if (S.ready === "notready" && !(r.readiness === "needs_work" || r.readiness === "unbuilt")) return false;
    if (S.ready !== "all" && S.ready !== "notready" && r.readiness !== S.ready) return false;
    if (!S.q) return true;
    var hay = (r.name + " " + r.key + " " + (r.what || "") + " " + (r.readiness_note || "") + " " + (r.ref || "")).toLowerCase();
    return S.q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
  }
  // A ref or a what that holds a link opens it (2760: the postcard rows link the playbook and the Postcard Picker). Escaped text only.
  function linkify(h) { return h.replace(/https:\/\/[^\s<>"'&]+[^\s<>"'&.,;)]/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener">' + u + "</a>"; }); }
  function refHtml(ref) {
    if (!/^https:\/\//.test(ref)) return esc(ref);
    var label = ref.split("#")[0].split("/").pop() || "link";
    return '<a href="' + esc(ref) + '" target="_blank" rel="noopener">' + esc(label) + "</a>";
  }
  function chip(label, val, cur, attr) { return '<button class="cb-chip' + (val === cur ? " on" : "") + '" data-' + attr + '="' + esc(val) + '">' + esc(label) + "</button>"; }

  function stateCell(r, canEdit) {
    var txt = r.kind === "item" ? ({ off: "Off", approved: "Approved", live: "Live" }[r.state] || r.state) : (r.state === "on" ? "On" : "Off");
    var held = r.held ? '<div class="cb-held">Waits for the cutover</div>' : "";
    if (!canEdit) return '<span class="cb-state ' + (isOn(r) ? "on" : "") + '">' + esc(txt) + "</span>" + held;
    return '<label class="cb-sw" title="' + esc(r.kind === "item" ? "Tap = your OK; a builder finishes the go-live" : "Flips this switch for real") + '">' +
      '<input type="checkbox" data-kind="' + esc(r.kind) + '" data-key="' + esc(r.key) + '"' + (isOn(r) ? " checked" : "") + (S.busy[r.kind + r.key] ? " disabled" : "") + '>' +
      '<span class="cb-track"></span><span class="cb-txt">' + esc(txt) + "</span></label>" + held;
  }

  function render(pane, opts) {
    var list = S.rows.filter(match);
    var counts = {}; S.rows.forEach(function (r) { counts[r.readiness] = (counts[r.readiness] || 0) + 1; });
    var h = ['<div class="cb">',
      '<div class="cb-head"><div><h2>Control board</h2><p class="cb-sub">Every piece of the business in one place: ' + S.rows.length + " items. " +
        (counts.unbuilt || 0) + " unbuilt, " + (counts.needs_work || 0) + " need work, " + (counts.ready || 0) + " ready and waiting on you, " +
        (counts.shipped || 0) + " shipped." + (opts.canEdit ? "" : " Read-only: only the owner can flip a switch.") + "</p></div>",
      '<button class="cb-dl" id="cb-dl">Download CSV (' + list.length + ")</button></div>",
      '<input class="cb-q" id="cb-q" placeholder="Search everything: texting, Emily, payroll, postcards, U1234…" value="' + esc(S.q) + '">',
      '<div class="cb-row">' + chip("Not ready to ship", "notready", S.ready, "ready") + chip("Everything", "all", S.ready, "ready") +
        Object.keys(READY).map(function (k) { return chip(READY[k][0], k, S.ready, "ready"); }).join("") + "</div>",
      '<div class="cb-row">' + chip("All areas", "all", S.area, "area") + AREAS.map(function (a) { return chip(AREA_NAME[a], a, S.area, "area"); }).join("") + "</div>",
      '<div class="cb-row">' + chip("All kinds", "all", S.source, "source") + Object.keys(SOURCE).map(function (k) { return chip(SOURCE[k], k, S.source, "source"); }).join("") + "</div>"];
    var shown = 0;
    if ((S.area === "all" || S.area === "marketing") && S.levers) {
      var all = S.levers.filter(function (l) { return l.channel_key === "_all"; });
      if (all.length) h.push('<details class="cb-area"><summary>Moves every marketing channel at once <span class="cb-n">' + all.length + "</span></summary>" + leverList(all, opts) + "</details>");
    }
    AREAS.forEach(function (a) {
      var rows = list.filter(function (r) { return r.area === a; });
      if (!rows.length) return;
      var open = S.q || S.area !== "all" || rows.length <= 40;
      h.push("<details class=\"cb-area\"" + (open ? " open" : "") + "><summary>" + esc(AREA_NAME[a]) + ' <span class="cb-n">' + rows.length + "</span></summary>");
      // 2770: the Postcard Studio (design the facilities postcard, circle areas for variations), next to the postcard pipeline rows (2760).
      if (a === "marketing") h.push('<p class="cb-sub"><a href="postcard-studio.html">Open the Postcard Studio</a>: type on the facilities postcard, try looks, circle an area for variations, save both sides for printing. <a href="postcard-workflow.html">All postcard steps</a>: picks to mail, one page.</p>');
      h.push('<table class="cb-t"><thead><tr><th>What</th><th>Ready?</th><th>Switch</th></tr></thead><tbody>');
      rows.slice(0, S.q ? 400 : 250).forEach(function (r) {
        shown++;
        var rd = READY[r.readiness] || ["", "#eee", "#333"];
        var isCh = r.kind === "channel", opn = isCh && S.open[r.key];
        h.push("<tr><td>" + (isCh ? '<button class="cb-lv" data-open="' + esc(r.key) + '" aria-expanded="' + !!opn + '">' + (opn ? "Hide levers" : "Levers") + "</button> " : "") + "<b>" + esc(r.name) + '</b> <span class="cb-src">' + esc(SOURCE[r.source] || r.source) + (r.ref ? " · " + refHtml(r.ref) : "") + "</span>" +
          (r.what ? '<div class="cb-what">' + linkify(esc(String(r.what).slice(0, 260))) + "</div>" : "") + "</td>" +
          '<td><span class="cb-pill" style="background:' + rd[1] + ";color:" + rd[2] + '">' + esc(rd[0]) + "</span>" +
          (r.readiness_note && r.readiness !== "shipped" ? '<div class="cb-what">' + esc(r.readiness_note) + "</div>" : "") + "</td>" +
          "<td>" + stateCell(r, opts.canEdit) + "</td></tr>");
        if (opn) h.push('<tr class="cb-lvrow"><td colspan="3">' + leverPanel(r.key, opts) + "</td></tr>");
      });
      if (rows.length > (S.q ? 400 : 250)) h.push('<tr><td colspan="3" class="cb-what">' + (rows.length - (S.q ? 400 : 250)) + " more: search to narrow, or download the CSV.</td></tr>");
      h.push("</tbody></table></details>");
    });
    if (!shown) h.push('<p class="cb-sub">Nothing matches.</p>');
    h.push("</div>");
    pane.innerHTML = h.join("");
    var q = pane.querySelector("#cb-q");
    q.oninput = function () { S.q = q.value.trim().toLowerCase(); var pos = q.selectionStart; render(pane, opts); var n = pane.querySelector("#cb-q"); n.focus(); n.setSelectionRange(pos, pos); };
    pane.querySelectorAll("[data-ready]").forEach(function (b) { b.onclick = function () { S.ready = b.getAttribute("data-ready"); render(pane, opts); }; });
    pane.querySelectorAll("[data-area]").forEach(function (b) { b.onclick = function () { S.area = b.getAttribute("data-area"); render(pane, opts); }; });
    pane.querySelectorAll("[data-source]").forEach(function (b) { b.onclick = function () { S.source = b.getAttribute("data-source"); render(pane, opts); }; });
    pane.querySelector("#cb-dl").onclick = function () { download(list); };
    pane.querySelectorAll(".cb-sw input").forEach(function (inp) { inp.onchange = function () { flip(pane, opts, inp); }; });
    pane.querySelectorAll("[data-open]").forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-open"); S.open[k] = !S.open[k]; loadLevers(pane, opts); render(pane, opts); }; });
    pane.querySelectorAll("[data-lever]").forEach(function (b) { b.onclick = function () { moveLever(pane, opts, b); }; });
    pane.querySelectorAll("[data-dial]").forEach(function (b) { b.onclick = function () { saveDial(pane, opts, b.getAttribute("data-dial")); }; });
  }

  function money(c) { return "$" + Math.round((c || 0) / 100).toLocaleString("en-US"); }
  function leverList(list, opts) {
    if (!list.length) return '<p class="cb-what">No other levers: the switch, level and budget are all there is.</p>';
    return '<ul class="cb-lvl">' + list.map(function (l) {
      var st = l.state ? '<span class="cb-lst ' + (l.state === "on" ? "on" : "") + '">' + esc(l.state === "queued" ? "Waiting for the Mac" : l.state === "on" ? "On" : "Off") + "</span>" : "";
      var btn = l.settable && opts.canEdit && l.state !== "queued"
        ? '<button class="cb-lb" data-lever="' + esc(l.channel_key + "|" + l.lever_key) + '" data-on="' + (l.state === "on" ? "0" : "1") + '">' + (l.state === "on" ? "Turn off" : "Turn on") + "</button>"
        : (!l.settable ? '<span class="cb-what">' + esc(l.where_to ? "Change it in " + l.where_to.replace(/^app: /, "the app: ") : "Change it where it lives") + "</span>" : "");
      return '<li><div><b>' + esc(l.label) + '</b> <span class="cb-src">' + esc(LKIND[l.kind] || l.kind) + "</span> " + st +
        (l.moves ? '<div class="cb-what">' + esc(l.moves) + "</div>" : "") + "</div><div>" + btn + "</div></li>";
    }).join("") + "</ul>";
  }
  function leverPanel(key, opts) {
    var c = S.cc[key], h = [];
    if (c) {
      var dis = opts.canEdit ? "" : " disabled";
      h.push('<div class="cb-dialrow"><label>Level <input type="range" min="0" max="100" step="5" value="' + (c.level || 0) + '" id="lv-' + esc(key) + '"' + dis +
        ' oninput="this.nextElementSibling.textContent=this.value"><b>' + (c.level || 0) + "</b></label>" +
        '<label>Weekly budget $<input type="number" min="0" max="20000" step="25" value="' + Math.round((c.weekly_budget_cents || 0) / 100) + '" id="bd-' + esc(key) + '"' + dis + "></label>" +
        (opts.canEdit ? '<button class="cb-lb" data-dial="' + esc(key) + '">Save level + budget</button>' : "") +
        '<span class="cb-what">The switch stays as it is: a level or a budget never turns a channel on. Spending, texting or calling still waits for your tap in the Approve inbox.</span></div>');
    }
    if (S.leversErr) h.push('<p class="cb-what">Levers show once migration 2490 is applied (' + esc(S.leversErr) + ").</p>");
    else if (!S.levers) h.push('<p class="cb-what">Loading levers…</p>');
    else h.push(leverList(S.levers.filter(function (l) { return l.channel_key === key; }), opts));
    return h.join("");
  }
  function loadLevers(pane, opts) {
    if (S.levers || S.leversErr || S.lvLoading) return;
    S.lvLoading = true;
    if (opts.demo) { S.levers = DEMO_LEVERS; S.cc = DEMO_CC; S.lvLoading = false; return; }
    Promise.all([opts.sb.rpc("channel_levers_board"), opts.sb.from("channel_control").select("key, enabled, level, weekly_budget_cents")]).then(function (res) {
      S.lvLoading = false;
      if (res[1].data) res[1].data.forEach(function (c) { S.cc[c.key] = c; });
      if (res[0].error) S.leversErr = res[0].error.message; else S.levers = res[0].data || [];
      render(pane, opts);
    });
  }
  function moveLever(pane, opts, b) {
    var parts = b.getAttribute("data-lever").split("|"), on = b.getAttribute("data-on") === "1";
    var l = S.levers.filter(function (x) { return x.channel_key === parts[0] && x.lever_key === parts[1]; })[0];
    if (!l || !window.confirm("Turn " + (on ? "ON" : "OFF") + " \"" + l.label + "\"?\n\n" + (l.moves || "") + (l.kind === "mac_switch" ? "\n\nThe Mac makes the change the next time it checks in." : ""))) return;
    if (opts.demo) { S.levers.forEach(function (x) { if (x.lever_key === l.lever_key) x.state = l.kind === "mac_switch" ? "queued" : on ? "on" : "off"; }); render(pane, opts); return; }
    b.disabled = true;
    opts.sb.rpc("set_channel_lever", { p_channel: l.channel_key, p_lever: l.lever_key, p_on: on }).then(function (res) {
      if (res.error) { window.alert("Could not change it: " + res.error.message); b.disabled = false; return; }
      S.levers.forEach(function (x) { if (x.lever_key === l.lever_key && x.kind === l.kind) x.state = res.data; });
      render(pane, opts);
    });
  }
  function saveDial(pane, opts, key) {
    var lv = Number(document.getElementById("lv-" + key).value), bd = Math.max(0, Math.min(20000, Math.round(Number(document.getElementById("bd-" + key).value) || 0)));
    if (!window.confirm("Set this channel to level " + lv + " and " + money(bd * 100) + " a week?\n\nIts on/off switch does not change.")) return;
    if (opts.demo) { S.cc[key].level = lv; S.cc[key].weekly_budget_cents = bd * 100; render(pane, opts); return; }
    opts.sb.rpc("set_channel", { p_key: key, p_enabled: null, p_level: lv, p_weekly_budget_cents: bd * 100 }).then(function (res) {
      if (res.error) { window.alert("Could not save it: " + res.error.message); return; }
      S.cc[key] = res.data; render(pane, opts);
    });
  }

  function flip(pane, opts, inp) {
    var kind = inp.getAttribute("data-kind"), key = inp.getAttribute("data-key"), on = inp.checked;
    var r = S.rows.filter(function (x) { return x.kind === kind && x.key === key; })[0];
    if (!r) return;
    var msg = kind === "item"
      ? (on ? "Approve \"" + r.name + "\"?\n\nThis records your OK. A builder then finishes the go-live and marks it Live." + (r.held ? "\n\nIt still waits for the BookingKoala cutover." : "") : "Take back your OK for \"" + r.name + "\"?")
      : "Turn " + (on ? "ON" : "OFF") + " \"" + r.name + "\" for real?\n\n" + (r.what || "");
    if (opts.demo) {
      if (!window.confirm(msg)) { inp.checked = !on; return; }
      r.state = on ? (kind === "item" ? "approved" : "on") : "off"; render(pane, opts); return;
    }
    // 4173 (Jack 2026-12-16): a switch asks for the same typed word as Control Center (YES, or GO LIVE to lift a hold). The word comes from
    // switch_confirm_word() and set_control checks it again in the database.
    var wordCall = kind === "switch" ? opts.sb.rpc("switch_confirm_word", { p_key: key, p_on: on }) : Promise.resolve({ data: null });
    wordCall.then(function (w) {
      var word = w && !w.error && typeof w.data === "string" ? w.data : "", typed = "";
      if (word) {
        typed = window.prompt((CUTOVER_KEYS[key] ? "This is a cutover hold. " : "") + "Changing it can let customer texts, emails or charges go out.\n\nType " + word + " to turn " + (on ? "ON" : "OFF") + " " + key + ".") || "";
        if (typed.trim().toUpperCase() !== word) { inp.checked = !on; return; }
      } else if (!window.confirm(msg)) { inp.checked = !on; return; }
      send(pane, opts, inp, r, kind, key, on, typed);
    });
  }

  function send(pane, opts, inp, r, kind, key, on, typed) {
    S.busy[kind + key] = 1;
    opts.sb.rpc("set_control", { p_kind: kind, p_key: key, p_on: on, p_confirm: typed || null }).then(function (res) {
      delete S.busy[kind + key];
      if (res.error) { window.alert("Could not change it: " + res.error.message); inp.checked = !on; return; }
      r.state = kind === "item" ? res.data : (on ? "on" : "off");
      render(pane, opts);
    });
  }

  function download(list) {
    var cols = ["area", "name", "readiness", "readiness_note", "state", "held", "kind", "source", "key", "ref", "risk", "what"];
    var csv = [cols.join(",")].concat(list.map(function (r) {
      return cols.map(function (c) { var v = r[c] == null ? "" : String(r[c]); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(",");
    })).join("\n");
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "control-board-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
  }

  function css() {
    if (document.getElementById("cb-css")) return;
    var s = document.createElement("style"); s.id = "cb-css";
    s.textContent = ".cb h2{margin:0 0 4px;font-size:20px}.cb-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:10px}" +
      ".cb-sub{color:#5E6776;font-size:14px;margin:0}.cb-q{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d5dae2;border-radius:10px;font-size:15px;margin:6px 0 8px}" +
      ".cb-row{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.cb-chip{padding:5px 10px;border:1px solid #d5dae2;background:#fff;border-radius:999px;font-size:13px;cursor:pointer}" +
      ".cb-chip.on{background:#004AAD;color:#fff;border-color:#004AAD}.cb-dl{padding:8px 12px;border:1px solid #004AAD;color:#004AAD;background:#fff;border-radius:8px;cursor:pointer;font-size:14px;white-space:nowrap}" +
      ".cb-area{background:#fff;border:1px solid #e3e7ee;border-radius:12px;margin:10px 0;padding:4px 10px}.cb-area summary{font-weight:700;padding:8px 0;cursor:pointer;font-size:16px}" +
      ".cb-n{color:#5E6776;font-weight:500;font-size:13px}.cb-t{width:100%;border-collapse:collapse}.cb-t th{text-align:left;font-size:12px;color:#5E6776;padding:4px 6px;border-bottom:1px solid #eef0f4}" +
      ".cb-t td{padding:7px 6px;border-bottom:1px solid #f1f3f6;vertical-align:top;font-size:14px}.cb-t td:nth-child(2){width:170px}.cb-t td:nth-child(3){width:150px}" +
      ".cb-src{color:#8a8f99;font-size:12px}.cb-what{color:#5E6776;font-size:12.5px;margin-top:2px}.cb-pill{display:inline-block;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:700}" +
      ".cb-held{font-size:11.5px;color:#a2470d;margin-top:3px}.cb-state{font-size:13px;color:#5E6776}.cb-state.on{color:#157347;font-weight:700}" +
      ".cb-sw{display:inline-flex;align-items:center;gap:8px;cursor:pointer}.cb-sw input{position:absolute;opacity:0;width:1px;height:1px}" +
      ".cb-track{width:38px;height:22px;border-radius:999px;background:#c9ced8;position:relative;transition:background .15s;flex:none}" +
      ".cb-track:after{content:'';position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#fff;transition:left .15s}" +
      ".cb-sw input:checked+.cb-track{background:#004AAD}.cb-sw input:checked+.cb-track:after{left:19px}.cb-sw input:focus-visible+.cb-track{outline:2px solid #004AAD;outline-offset:2px}" +
      ".cb-lv{padding:2px 8px;border:1px solid #d5dae2;background:#fff;border-radius:999px;font-size:12px;cursor:pointer;color:#004AAD;margin-right:4px}" +
      ".cb-lvrow td{background:#f7f9fc}.cb-lvl{list-style:none;margin:6px 0;padding:0}.cb-lvl li{display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px solid #eef0f4}" +
      ".cb-lvl li:last-child{border-bottom:0}.cb-lb{padding:5px 10px;border:1px solid #004AAD;color:#004AAD;background:#fff;border-radius:8px;cursor:pointer;font-size:13px;white-space:nowrap}" +
      ".cb-lst{font-size:12px;color:#5E6776;margin-left:4px}.cb-lst.on{color:#157347;font-weight:700}.cb-dialrow{display:flex;flex-wrap:wrap;gap:10px 16px;align-items:center;padding:6px 0 10px;border-bottom:1px solid #eef0f4}" +
      ".cb-dialrow label{display:flex;gap:6px;align-items:center;font-size:13px}.cb-dialrow input[type=number]{width:90px;padding:4px 6px;border:1px solid #d5dae2;border-radius:6px}" +
      ".cb-txt{font-size:13px}@media(max-width:700px){.cb-t td:nth-child(2),.cb-t td:nth-child(3){width:auto}.cb-head{flex-direction:column}}";
    document.head.appendChild(s);
  }

  var DEMO_ROWS = [
    { kind: "item", key: "points_store", area: "training", name: "Points store", what: "Staff trade earned points for rewards.", risk: "medium", state: "off", held: false, ref: "#218", source: "card", readiness: "ready", readiness_note: "Built; waits for your OK." },
    { kind: "channel", key: "meta_ads", area: "marketing", name: "Meta ads, residential", what: "Hyper-local video ads.", risk: "medium", state: "on", held: false, ref: "", source: "channel", readiness: "needs_work", readiness_note: "On · level 40 · $150/wk · live · runs: Jack" },
    { kind: "switch", key: "test_mode", area: "texting", name: "Test mode", what: "Holds customer texts and emails.", risk: "high", state: "on", held: false, ref: "", source: "switch", readiness: "shipped", readiness_note: "" },
    { kind: "item", key: "queue:u0675", area: "marketing", name: "Postcard reply tracking", what: "", risk: "medium", state: "off", held: false, ref: "queue U0675", source: "queue", readiness: "unbuilt", readiness_note: "Open, no blocker noted" },
    { kind: "item", key: "postcard:design_rounds", area: "marketing", name: "Postcard design rounds (Postcard Picker)", what: "One row per layout, 5 cards a row. Picker: https://claude.ai/artifact/8MSwDbrSoj5n2ReYURsA1K . Switch: none.", risk: "low", state: "off", held: false, ref: "https://github.com/puggy-code/bridge-os/blob/postcard-round2/specs/postcard-best-practices.md", source: "card", readiness: "built", readiness_note: "Rounds 1-5 done 2026-11-30." },
    { kind: "item", key: "postcard:daily_run", area: "marketing", name: "Daily facility postcard run", what: "Weekdays: due cards per design. Switch: postcard_run_on (Mac, OFF).", risk: "medium", state: "off", held: false, ref: "https://github.com/puggy-code/bridge-os/blob/postcard-round2/specs/postcard-best-practices.md", source: "card", readiness: "needs_work", readiness_note: "Built, OFF. Does not use the Picker cards + 11x17 sheet yet." },
    { kind: "item", key: "postcard:text_keywords", area: "marketing", name: "Text keywords BACKUP / PRICE", what: "Messaging is OFF: never turn on from here.", risk: "high", state: "off", held: true, ref: "https://github.com/puggy-code/bridge-os/blob/postcard-round2/specs/postcard-best-practices.md", source: "card", readiness: "unbuilt", readiness_note: "Nothing built yet." }
  ];

  var DEMO_CC = { meta_ads: { key: "meta_ads", enabled: true, level: 40, weekly_budget_cents: 15000 } };
  var DEMO_LEVERS = [
    { channel_key: "_all", lever_key: "marketing_level", kind: "app", label: "Marketing level: full, half or paused", moves: "Half skips every other optional touch; paused stops them.", where_to: "app: Admin > Marketing", settable: false, state: "" },
    { channel_key: "meta_ads", lever_key: "meta_campaign_live", kind: "mac_switch", label: "Mac Meta campaign builder", moves: "Lets the Mac launch the ad sets it plans.", where_to: "Mac POS settings", settable: false, state: "" },
    { channel_key: "meta_ads", lever_key: "paid_ads", kind: "app", label: "Each ad set on or off; budget change proposals", moves: "", where_to: "app: Admin > Paid ads", settable: false, state: "" },
    { channel_key: "meta_ads", lever_key: "review_ask_enabled", kind: "org_switch", label: "Sample app switch", moves: "Flips an organizations switch.", where_to: "", settable: true, state: "off" }
  ];

  window.ControlBoardTab = {
    render: function (pane, opts) {
      css();
      if (S.rows.length) { render(pane, opts); }
      else pane.innerHTML = '<p class="cb-sub">Loading the control board…</p>';
      if (opts.demo) { S.rows = DEMO_ROWS; render(pane, opts); return; }
      opts.sb.rpc("control_board").then(function (res) {
        if (res.error) { pane.innerHTML = '<p class="cb-sub">Could not load the control board: ' + esc(res.error.message) + "</p>"; return; }
        S.rows = res.data || []; render(pane, opts);
      });
    }
  };
})();
