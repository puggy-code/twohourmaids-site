/* Execute tab for Channel Control (2026-11-30, Jack: "all of the marketing channels that are live that we can actually update ... start
   clicking on our web app and execute. And then ... a section where it's like to be built ... here's what we can't control yet ...
   field marketing agents, managers, people that will be able to execute tasks").
   No new migration: built in the page from functions that are already live.
     marketing_channel_board()    (2490) switch, level, budget, who runs it
     channel_spend_board()        (2531) what obeys it (channel_backends) and what it needs: Jack, a key, hardware, a Mac change
     channel_levers_board()       (2490) every other switch, and whether the board can flip it
     mac_machines_board()         (2520) the Mac machines' workflows per channel; "Run now" = request_mac_machine_run (owner only,
                                  the Mac still applies its own gate). Missing = "not connected".
     field_channel_offers_week()  (2540) channels whose weekly units are OFFERED to 1099 field agents on the gig board. Offers are made
                                  from the dial by 2540 itself once its switch (field_channel_offers_live) is on. Nothing here assigns
                                  work to a person. Missing = "not connected".
   Three groups: "You control it here", "Runs by itself" (the switch is a report on purpose), "To be built: can't control yet".
     send_channel_task() / channel_tasks_week()  (2532; 2534 adds your own channels: an EOS to-do for the owner, read from
                                  channel_task_runners()) a manager or VA channel's weekly command becomes a task in the VA queue
                                  (va_tasks) or the managers' EOS to-dos (eos_todos), once a week, only while the channel is on.
                                  Missing = the task path is listed as to be built.
   Owner + managers read and may send a task; only the owner can press Run now. */
(function () {
  var RUNNER = { field_agent: "Field agents (1099, offered)", crew: "Crews at their cleans", va: "VA", manager: "Managers", mac: "The Mac", emily: "Emily", jack: "Jack" };
  var WHO = { field_agent: "field agents (offered)", crew: "the crews", va: "the VA", manager: "the managers", mac: "the Mac", emily: "Emily", jack: "you" };
  var NEED = { jack: "your decision or sign-up", key: "an account or key", hardware: "hardware", mac: "a change on the Mac" };
  var S = { data: null, err: "", group: "here", runner: "all", busy: {} };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(c) { return "$" + Math.round((c || 0) / 100).toLocaleString("en-US"); }

  // ------------------------------------------------------------------ the rules (pure: tested in channelExecute.test.ts)
  // One row per channel: its group, who executes it, and every action path with whether it works today.
  function classify(input) {
    var spend = {}, levers = {}, mac = {}, field = {};
    (input.spend || []).forEach(function (r) { spend[r.key] = r; });
    (input.levers || []).forEach(function (l) { (levers[l.channel_key] = levers[l.channel_key] || []).push(l); });
    (input.machines || []).forEach(function (m) {
      (m.workflows || []).forEach(function (w) { if (w.channel_key) (mac[w.channel_key] = mac[w.channel_key] || []).push({ m: m, w: w }); });
    });
    (input.offers || []).forEach(function (o) { field[o.key] = o; });
    var tasks = {}; (input.tasks || []).forEach(function (t) { tasks[t.channel_key] = t; });
    var tasksKnown = input.tasks !== null && input.tasks !== undefined;
    var machinesKnown = input.machines !== null, offersKnown = input.offers !== null;
    return (input.board || []).map(function (b) {
      var sp = spend[b.key] || {}, backend = sp.backend || "", paths = [], runner = b.runner || "jack";
      if (backend === "mac_gated") paths.push({ kind: "switch", ready: true, label: "The switch here stops and starts the Mac job", detail: sp.obeys_switch || "" });
      if (backend === "app_switch") paths.push({ kind: "switch", ready: true, label: "Its app switch", detail: sp.obeys_switch || "" });
      if (backend === "web_flag") paths.push({ kind: "switch", ready: true, label: "The switch here shows or hides it on the sites", detail: sp.obeys_switch || "" });
      (mac[b.key] || []).forEach(function (x) {
        paths.push({ kind: "mac", ready: !!x.m.online, workflow: x.w.workflow, label: "Run now on " + (x.m.label || x.m.machine_key) + ": " + (x.w.label || x.w.workflow),
          detail: (x.m.online ? "Mac online" : "Mac offline") + (x.w.mac_switch ? " · Mac switch " + (x.w.mac_switch_on == null ? "not reported" : x.w.mac_switch_on ? "on" : "off") : "") +
                  (x.w.units_target_week ? " · " + (x.w.units_week || 0) + " of " + x.w.units_target_week + " " + (x.w.unit || "") + " this week" : "") });
      });
      var settable = (levers[b.key] || []).filter(function (l) { return l.settable && (l.kind === "org_switch" || l.kind === "mac_switch"); });
      settable.forEach(function (l) { paths.push({ kind: "lever", ready: true, label: l.label, detail: (l.state ? "now " + l.state + " · " : "") + "flip it on the Control board (Levers)" }); });
      var fo = field[b.key];
      if (fo) {
        paths.push({ kind: "field", ready: !!fo.switch_on && !fo.stopped, label: "Offer this week's " + (fo.unit_label || "units").toLowerCase() + "s to field agents (1099, offered, never assigned)",
          detail: fo.stopped ? fo.stopped : (Number(fo.open_units || 0) + " open · " + Number(fo.taken_units || 0) + " taken · " + Number(fo.done_units || 0) + " done" +
                  (fo.budget_left_cents != null ? " · " + money(fo.budget_left_cents) + " budget left" : "")) });
      } else if (runner === "field_agent" && b.status !== "retired") {
        paths.push({ kind: "field", ready: false, todo: true, label: "Offer to field agents", detail: offersKnown ? "No offer rule for this channel yet (field channel offers covers 8 channels)." : "Field channel offers not connected." });
      }
      if ((runner === "manager" || runner === "va" || runner === "jack") && b.status !== "retired") {
        var whom = runner === "va" ? "the VA queue" : runner === "jack" ? "your EOS to-dos" : "the managers' EOS to-dos", t = tasks[b.key], on = b.enabled && b.level > 0;
        if (!tasksKnown) paths.push({ kind: "task", ready: false, todo: true, label: "Send this week's command as a task to " + whom,
          detail: "Not connected yet: needs migration 2532 (channel tasks)." });
        else if (runner === "jack" && !input.ownerTasks) paths.push({ kind: "task", ready: false, todo: true, label: "Send this week's command as a task to " + whom,
          detail: "Not connected yet: needs migration 2534 (tasks for your own channels)." });
        else if (!b.weekly_command && backend !== "fallback_command") paths.push({ kind: "task", ready: false, todo: true, label: "Send this week's command as a task to " + whom,
          detail: "This channel has no weekly command to send yet." });
        else paths.push({ kind: "task", ready: on, sendable: on && !t, label: "Send this week's command as a task to " + whom,
          detail: t ? "Sent " + new Date(t.sent_at).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + (t.assigned_name ? " to " + t.assigned_name : " (unassigned)") + " · " + t.state + (t.title ? ' · "' + t.title + '"' : "")
                    : on ? "Not sent this week" : "Turn the channel on (level above 0) to send it" });
      }
      if (b.weekly_command || (backend === "fallback_command")) {
        paths.push({ kind: "command", ready: b.enabled && b.level > 0, label: "Weekly command for " + (WHO[runner] || runner), detail: b.enabled && b.level > 0 ? "On This week (print it for the Monday huddle)" : "Shows on This week when the channel is on" });
      }
      var controls = paths.some(function (p) { return (p.kind === "switch" || p.kind === "mac" || p.kind === "lever" || ((p.kind === "field" || p.kind === "task") && !p.todo)); });
      var group = b.status === "retired" || backend === "retired" ? "retired" : backend === "always_on" ? "auto" : controls ? "here" : "build";
      var missing = [];
      if (group === "build") {
        if (backend === "mac_own_switch") missing.push("The Mac job ignores this switch and its own setting can't be flipped from here yet.");
        else if (backend === "weekly_command" || backend === "fallback_command") missing.push("Only a printed weekly command: a person does it by hand and logs it on This week. Nothing on the web app sends it to them or carries it out yet.");
        else if (!backend) missing.push("No backend recorded.");
        if (!machinesKnown && runner === "mac") missing.push("Mac machines not connected.");
      }
      (sp.needs || []).forEach(function (n) { missing.push("Needs " + (NEED[n] || n) + "."); });
      if (sp.note) missing.push(sp.note);
      return { key: b.key, name: b.name, area: b.area, category: b.category, enabled: !!b.enabled, level: b.level || 0, weekly_budget_cents: b.weekly_budget_cents || 0,
               runner: runner, status: b.status, backend: backend, obeys: sp.obeys_switch || "", needs: sp.needs || [], group: group, paths: paths, missing: missing,
               spend7_cents: sp.spend7_cents || 0 };
    });
  }

  // ------------------------------------------------------------------ data
  function load(opts) {
    if (opts.demo) return Promise.resolve(demo());
    var sb = opts.sb;
    function req(r) { if (r.error) throw r.error; return r.data; }
    function opt(r) { return r.error ? null : r.data; }
    return Promise.all([
      sb.rpc("marketing_channel_board").then(req),
      sb.rpc("channel_spend_board").then(opt),
      sb.rpc("channel_levers_board").then(opt),
      sb.rpc("mac_machines_board").then(opt),
      sb.rpc("field_channel_offers_week").then(opt),
      sb.rpc("channel_tasks_week").then(opt),
      sb.rpc("channel_task_runners").then(opt)
    ]).then(function (r) { return { board: r[0], spend: r[1] || [], levers: r[2] || [], machines: r[3], offers: r[4], tasks: r[5],
                                     ownerTasks: Array.isArray(r[6]) && r[6].indexOf("jack") >= 0 }; });
  }

  // ------------------------------------------------------------------ render
  var GROUPS = [["here", "You control it here"], ["auto", "Runs by itself"], ["build", "To be built: can't control yet"]];
  function render(pane, opts) {
    if (S.err) { pane.innerHTML = '<div class="card pad note">Could not load: ' + esc(S.err) + "</div>"; return; }
    if (!S.data) { pane.innerHTML = '<div class="card empty pad">Loading…</div>'; return; }
    var rows = classify(S.data), count = {};
    rows.forEach(function (r) { count[r.group] = (count[r.group] || 0) + 1; });
    var runners = Object.keys(RUNNER).filter(function (k) { return rows.some(function (r) { return r.runner === k && r.group !== "retired"; }); });
    var list = rows.filter(function (r) { return r.group === S.group && (S.runner === "all" || r.runner === S.runner); });
    list.sort(function (a, b) { return (b.enabled - a.enabled) || a.name.localeCompare(b.name); });
    var h = ['<div class="card pad"><div class="hd"><h3>Execute</h3><span class="sub">Every channel, who carries it out, and what you can do about it from here. ' +
      (count.retired ? count.retired + (count.retired === 1 ? " retired channel is" : " retired channels are") + " left out. " : "") + "Field work is offered to 1099 agents, never assigned.</span></div>",
      '<div class="tabs" role="tablist" style="margin:0 0 10px;box-shadow:none">' + GROUPS.map(function (g) {
        return '<button class="tab' + (S.group === g[0] ? " is-on" : "") + '" data-grp="' + g[0] + '">' + esc(g[1]) + '<span class="n">' + (count[g[0]] || 0) + "</span></button>";
      }).join("") + "</div>",
      '<div class="ex-run"><button class="pill' + (S.runner === "all" ? " ok" : "") + '" data-run="all">Everyone</button>' + runners.map(function (k) {
        return '<button class="pill' + (S.runner === k ? " ok" : "") + '" data-run="' + k + '">' + esc(RUNNER[k]) + "</button>";
      }).join("") + "</div>",
      '<p class="note" style="margin:8px 0 0">' + ({ here: "These obey a control on this page: the channel switch, a lever, a Mac machine's Run now, field-agent offers made from the dial, or a weekly task sent to the VA or the managers.",
        auto: "Inbound handling (booking page, phone line, careers page). The switch is a report here on purpose.",
        build: "Nothing on the web app carries these out yet. Each row says what is missing and who it needs." })[S.group] + "</p></div>"];
    if (!list.length) h.push('<div class="card empty pad">Nothing here for this filter.</div>');
    list.forEach(function (r) {
      h.push('<div class="card pad ex-row"><div class="hd"><h3>' + esc(r.name) + '</h3><span class="pill' + (r.enabled ? " ok" : "") + '">' + (r.enabled ? "On · level " + r.level : "Off") + "</span>" +
        '<span class="sub">' + esc(RUNNER[r.runner] || r.runner) + " · " + esc(r.category || "") + (r.weekly_budget_cents ? " · " + money(r.weekly_budget_cents) + "/wk" : "") + "</span>" +
        '<button class="r ex-open" data-key="' + esc(r.key) + '" data-area="' + esc(r.area) + '">Switch, level, budget</button></div>' +
        (r.paths.length ? '<div class="ex-paths">' + r.paths.map(function (p) {
          return '<div class="ex-path"><span class="ex-dot ' + (p.ready ? "on" : p.todo ? "todo" : "off") + '"></span><div><b>' + esc(p.label) + "</b>" + (p.detail ? "<small>" + esc(p.detail) + "</small>" : "") + "</div>" +
            (p.kind === "mac" && opts.canEdit ? '<button class="ex-go" data-wf="' + esc(p.workflow) + '"' + (S.busy[p.workflow] ? " disabled" : "") + ">" + (S.busy[p.workflow] ? "Asked the Mac" : "Run now") + "</button>" : "") +
            (p.kind === "task" && p.sendable ? '<button class="ex-go ex-task" data-key="' + esc(r.key) + '"' + (S.busy["t:" + r.key] ? " disabled" : "") + ">" + (S.busy["t:" + r.key] ? "Sending…" : "Send as task") + "</button>" : "") + "</div>";
        }).join("") + "</div>" : "") +
        (r.missing.length ? '<div class="ex-miss">' + r.missing.map(esc).join(" ") + "</div>" : "") + "</div>");
    });
    pane.innerHTML = '<div class="ex">' + h.join("") + "</div>";
    pane.querySelectorAll("[data-grp]").forEach(function (b) { b.onclick = function () { S.group = b.getAttribute("data-grp"); render(pane, opts); }; });
    pane.querySelectorAll("[data-run]").forEach(function (b) { b.onclick = function () { S.runner = b.getAttribute("data-run"); render(pane, opts); }; });
    pane.querySelectorAll(".ex-open").forEach(function (b) {
      b.onclick = function () { if (opts.openChannel) opts.openChannel(b.getAttribute("data-area"), b.getAttribute("data-key")); };
    });
    pane.querySelectorAll(".ex-task").forEach(function (b) {
      b.onclick = function () {
        var key = b.getAttribute("data-key");
        if (!window.confirm("Put this week's command on their task list? One task per channel per week. Nothing is texted or emailed.")) return;
        S.busy["t:" + key] = true; render(pane, opts);
        (opts.demo ? Promise.resolve({ data: { sent: true } }) : opts.sb.rpc("send_channel_task", { p_key: key, p_note: null })).then(function (r) {
          S.busy["t:" + key] = false;
          if (r && r.error) { window.alert("Not sent: " + r.error.message); render(pane, opts); return; }
          if (opts.demo) { S.data.tasks = (S.data.tasks || []).concat([{ channel_key: key, sent_at: new Date().toISOString(), assigned_name: "", state: "open" }]); render(pane, opts); return; }
          return opts.sb.rpc("channel_tasks_week").then(function (t) { if (!t.error) S.data.tasks = t.data || []; render(pane, opts); });
        });
      };
    });
    pane.querySelectorAll(".ex-go:not(.ex-task)").forEach(function (b) {
      b.onclick = function () {
        var wf = b.getAttribute("data-wf");
        if (!window.confirm("Ask the Mac to run this now? It still checks its own switch, daily cap and budget, and anything that posts or mails still waits for your approval.")) return;
        S.busy[wf] = true; render(pane, opts);
        (opts.demo ? Promise.resolve({}) : opts.sb.rpc("request_mac_machine_run", { p_workflow: wf })).then(function (r) {
          if (r && r.error) { S.busy[wf] = false; window.alert("Not sent: " + r.error.message); }
          render(pane, opts);
        });
      };
    });
  }

  function css() {
    if (document.getElementById("ex-css")) return;
    var s = document.createElement("style"); s.id = "ex-css";
    s.textContent = ".ex .card{margin-bottom:12px}.ex .hd .r{margin-left:auto}.ex-run{display:flex;flex-wrap:wrap;gap:6px}.ex-run .pill{cursor:pointer}" +
      ".ex button.ex-open,.ex button.ex-go{border:1px solid var(--blue);color:var(--blue);background:var(--panel);border-radius:10px;padding:5px 12px;font-weight:600}" +
      ".ex .tab{border:0}.ex .tab.is-on{color:#fff;background:var(--blue)}.ex-paths{display:grid;gap:8px}" +
      ".ex-path{display:grid;grid-template-columns:12px 1fr auto;gap:10px;align-items:start;border-top:1px solid var(--line-2);padding-top:8px}" +
      ".ex-path small{display:block;color:var(--muted);font-size:12.5px}.ex-dot{width:10px;height:10px;border-radius:50%;margin-top:5px;background:var(--off)}" +
      ".ex-dot.on{background:var(--green)}.ex-dot.todo{background:var(--yellow);box-shadow:0 0 0 1px #c9b800}" +
      ".ex-miss{margin-top:10px;background:var(--amber-soft);border-radius:10px;padding:8px 12px;font-size:13px;color:var(--ink-2)}" +
      "@media(max-width:640px){.ex-path{grid-template-columns:12px 1fr}.ex-path .ex-go{grid-column:2}}";
    document.head.appendChild(s);
  }

  function demo() {
    return {
      board: [
        { key: "facility_postcards", name: "Facility postcards (B2B)", area: "marketing", category: "Direct mail & print", enabled: true, level: 40, weekly_budget_cents: 20000, runner: "mac", status: "built_off", weekly_command: "Mac prints 140 facility postcards" },
        { key: "yard_signs", name: "Yard signs", area: "marketing", category: "Guerrilla & street", enabled: true, level: 30, weekly_budget_cents: 2500, runner: "field_agent", status: "built_off", weekly_command: "Offer agents 53 yard-sign placements" },
        { key: "promo_banner", name: "Promo banner", area: "marketing", category: "SEO & website", enabled: false, level: 0, weekly_budget_cents: 0, runner: "jack", status: "built_off", weekly_command: "" },
        { key: "website_booking", name: "Website booking", area: "marketing", category: "SEO & website", enabled: true, level: 100, weekly_budget_cents: 0, runner: "mac", status: "live", weekly_command: "" },
        { key: "postcards", name: "EDDM postcards", area: "marketing", category: "Direct mail & print", enabled: false, level: 0, weekly_budget_cents: 0, runner: "manager", status: "built_off", weekly_command: "Plan {n} EDDM postcards" },
        { key: "citations", name: "Directory listings", area: "marketing", category: "Local & maps", enabled: true, level: 40, weekly_budget_cents: 0, runner: "va", status: "idea", weekly_command: "VA fixes {n} listings" },
        { key: "thumbtack", name: "Thumbtack", area: "marketing", category: "Lead platforms", enabled: false, level: 0, weekly_budget_cents: 0, runner: "jack", status: "retired", weekly_command: "" }
      ],
      spend: [
        { key: "facility_postcards", backend: "mac_gated", obeys_switch: "Mac bos_fac_card skips itself when off.", needs: [] },
        { key: "yard_signs", backend: "weekly_command", obeys_switch: "Off = not on the This week list.", needs: [] },
        { key: "promo_banner", backend: "web_flag", obeys_switch: "site.js reads channel_flags().", needs: [] },
        { key: "website_booking", backend: "always_on", obeys_switch: "Report only.", needs: ["jack"] },
        { key: "postcards", backend: "mac_own_switch", obeys_switch: "Mac setting eddm_on.", needs: ["mac"] },
        { key: "citations", backend: "weekly_command", obeys_switch: "Off = not on the This week list.", needs: [] },
        { key: "thumbtack", backend: "retired", needs: [] }
      ],
      levers: [{ channel_key: "facility_postcards", lever_key: "postcard_run_on", kind: "mac_switch", label: "Daily postcard run", settable: true, state: "off" }],
      machines: [{ machine_key: "image_runner", label: "Image runner", online: false, workflows: [{ workflow: "postcards", label: "Facility postcards", channel_key: "facility_postcards", mac_switch: "postcard_run_on", mac_switch_on: false, units_week: 0, units_target_week: 140, unit: "cards" }] }],
      offers: [{ key: "yard_signs", unit_label: "Yard sign", switch_on: false, stopped: "Switch off (Field channel offers)", open_units: 0, taken_units: 0, done_units: 0 }],
      tasks: [], ownerTasks: true
    };
  }

  window.ExecuteTab = {
    classify: classify,
    render: function (pane, opts) {
      css();
      render(pane, opts);
      load(opts).then(function (d) { S.data = d; S.err = ""; render(pane, opts); }, function (e) { S.err = e.message || String(e); render(pane, opts); });
    }
  };
})();
