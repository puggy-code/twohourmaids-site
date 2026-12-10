/* Communications tab for Channel Control (2531, 2026-11-30). OWNER ONLY (every RPC checks hq_admin).
   One place for the words and lines marketing uses:
     Emails & texts  every marketing sequence and template (CRM lead texts, Emily's sequence, B2B outreach emails, review asks).
                     Editing makes a DRAFT (save_comms_draft); nothing live changes until Jack approves it in Drafts. Pause only
                     (pause_comms_item); turning anything back on stays in its own screen.
     Ad copy         each paid channel's campaigns, creatives and copy (ad_campaigns / ad_creatives / ad_copy); edits are drafts.
     Drafts          approve or reject. Approving puts the words in through the owning module's save function; it never sends.
     Twilio          the numbers, what each is for, health (messaging_health: test mode, dead test phone, errors), STOP log. No keys.
     Machines        the two phones, the image runner and the pen plotter (mac-machines session). Reads mac_machines_board() (2520) once it
                     is applied; until then each shows "not connected". Read only here: "Run now" stays with the mac-machines screens.
     Mac jobs        (under Machines) the 23 Mac jobs that obey their channel since 2620 (bridge-os channel_gate): on/off, level, this week's
                     units against the level's target, spend against the weekly budget, last status. Reads mac_channel_jobs_board(); empty until
                     the Mac reports (setting channel_jobs_bridge_on there). Read only: the channel's switch, level and budget are the controls.
     Inbox           read-only list of inbound texts, emails, cold-email replies and platform leads; handling stays in the app's Inbox.
   Customer-facing words are Jack's. Every text and email still goes through the outbox, test mode and the existing guards. */
(function () {
  var S = { sub: "seq", board: null, twilio: null, inbox: null, ifilter: "", err: "", busy: false };
  var SUBS = [["seq", "Emails & texts"], ["ads", "Ad copy"], ["drafts", "Drafts"], ["twilio", "Twilio"], ["machines", "Machines"], ["inbox", "Unibox"]];
  // Until the mac-machines session ships its status RPC, these show as not connected (2026-11-30).
  var MACHINES = [{ key: "iphone_a", name: "Phone A", what: "Phone on the Mac." }, { key: "iphone_b", name: "Phone B", what: "Phone on the Mac." },
                  { key: "image_runner", name: "Image runner", what: "Makes ad and postcard images on the Mac." },
                  { key: "pen_plotter", name: "Pen plotter", what: "Writes the handwritten letters (letters channel)." }];
  var MSTATUS = { done: "done", dry_run: "dry run", awaiting_approval: "waiting for you", skipped_off: "skipped: off", skipped_cap: "skipped: daily cap",
                  skipped_budget: "skipped: budget", stopped_check: "stopped by a platform check", held: "held", failed: "failed" };
  var KIND = { emily_step: "Emily step", crm_sequence_step: "CRM text", crm_template: "CRM template", outreach_template: "B2B email", review_ask_template: "Review ask",
               ad_copy: "Ad copy", ad_creative: "Creative", channel_ad_copy: "Channel ad copy" };
  var TRANSPORT = { sms: "Text", email: "Email", imessage: "iMessage", cold_reply: "Cold-email reply", lead: "Platform lead" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function money(c) { return "$" + Math.round((c || 0) / 100).toLocaleString("en-US"); }
  function when(s) { if (!s) return ""; var d = new Date(s); return isNaN(d) ? s : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function pill(on, yes, no) { return '<span class="pill' + (on ? " ok" : "") + '">' + esc(on ? yes : no) + "</span>"; }

  // ------------------------------------------------------------------ data
  function api(opts) {
    if (opts.demo) return demoApi();
    var sb = opts.sb;
    function ok(r) { if (r.error) throw r.error; return r.data; }
    return {
      board: function () { return sb.rpc("comms_board").then(ok); },
      twilio: function () { return sb.rpc("comms_twilio_board").then(ok); },
      machines: function () { return sb.rpc("mac_machines_board").then(function (r) { return r.error ? null : r.data; }); },
      macJobs: function () { return sb.rpc("mac_channel_jobs_board").then(function (r) { return r.error ? null : r.data; }); },
      macWatch: function () { return sb.rpc("mac_jobs_report_watch").then(function (r) { return r.error ? null : (r.data || [])[0] || null; }); },
      inbox: function (ch) { return sb.rpc("comms_inbox", { p_channel: ch || null, p_days: 14, p_limit: 200 }).then(ok); },
      draft: function (a) { return sb.rpc("save_comms_draft", a).then(ok); },
      decide: function (id, yes) { return sb.rpc("decide_comms_draft", { p_id: id, p_approve: yes }).then(ok); },
      pause: function (kind, ref) { return sb.rpc("pause_comms_item", { p_kind: kind, p_ref: ref }).then(ok); }
    };
  }

  // ------------------------------------------------------------------ render
  function render(pane, opts) {
    var A = S.api;
    var h = ['<div class="card pad"><div class="hd"><h3>Communications</h3><span class="sub">Owner only. Edits are drafts you approve; pausing is the only switch here. Nothing on this tab sends.</span></div>',
      '<div class="tabs" role="tablist" style="margin:0;box-shadow:none">' + SUBS.map(function (s) {
        return '<button class="tab' + (S.sub === s[0] ? " is-on" : "") + '" data-sub="' + s[0] + '" role="tab">' + esc(s[1]) +
          (s[0] === "drafts" && S.board ? '<span class="n">' + S.board.drafts.filter(function (d) { return d.status === "draft"; }).length + "</span>" : "") + "</button>";
      }).join("") + "</div></div>"];
    if (S.err) h.push('<div class="card pad note">Could not load: ' + esc(S.err) + "</div>");
    else if (S.sub === "seq") h.push(S.board ? seqHtml() : loading());
    else if (S.sub === "ads") h.push(S.board ? adsHtml() : loading());
    else if (S.sub === "drafts") h.push(S.board ? draftsHtml() : loading());
    else if (S.sub === "twilio") h.push(S.twilio ? twilioHtml() : loading());
    else if (S.sub === "machines") h.push(S.machines !== undefined ? machinesHtml() : loading());
    else if (S.sub === "inbox") h.push(S.inbox ? inboxHtml() : loading());
    pane.innerHTML = '<div class="cm">' + h.join("") + "</div>";
    pane.querySelectorAll("[data-sub]").forEach(function (b) { b.onclick = function () { S.sub = b.getAttribute("data-sub"); S.err = ""; load(pane, opts); }; });
    wire(pane, opts, A);
  }
  function loading() { return '<div class="card empty pad">Loading…</div>'; }

  function editBox(kind, ref, step, field, text, label) {
    return '<details class="cm-edit"><summary>Edit ' + esc(label || "words") + '</summary><form data-kind="' + esc(kind) + '" data-ref="' + esc(ref) + '" data-step="' + (step == null ? "" : step) +
      '" data-field="' + esc(field || "body") + '"><textarea rows="4" maxlength="5000">' + esc(text || "") + '</textarea>' +
      '<input class="cm-why" placeholder="Why (optional)" maxlength="500"><button type="submit">Save as a draft for approval</button><span class="cm-msg" aria-live="polite"></span></form></details>';
  }
  function pendingFor(kind, ref, step) {
    return S.board.drafts.filter(function (d) { return d.status === "draft" && d.kind === kind && d.ref === String(ref) && (step == null || d.step === step); }).length;
  }

  function seqHtml() {
    var b = S.board, h = [];
    b.sequences.forEach(function (q) {
      h.push('<div class="card pad cm-seq"><div class="hd"><h3>' + esc(q.name) + "</h3>" + '<span class="pill">' + esc(q.transport === "email" ? "Email" : "Text") + "</span>" +
        pill(q.live, "Sending when allowed", "Paused / off") + '<span class="sub">channel ' + esc(q.channel_key) + " · turn on in " + esc(q.where_to) + "</span>" +
        (q.can_pause && (q.kind === "crm_sequence" || q.kind === "review_asks") ? '<button class="r cm-pause" data-kind="' + esc(q.kind) + '" data-ref="' + esc(q.ref) + '">Pause</button>' : "") + "</div>");
      (q.steps || []).forEach(function (st) {
        var n = pendingFor(st.kind, st.ref, st.step);
        h.push('<div class="cm-step"><div class="cm-lbl">' + esc(st.label) + " " + pill(st.live, "on", "off") + (n ? ' <span class="pill">' + n + " draft waiting</span>" : "") +
          (st.kind === "emily_step" && st.can_pause ? ' <button class="cm-pause cm-small" data-kind="emily_step" data-ref="' + esc(st.ref) + '">Pause this step</button>' : "") + "</div>" +
          (st.subject ? '<div class="cm-subj">Subject: ' + esc(st.subject) + "</div>" : "") + '<div class="cm-body">' + esc(st.body) + "</div>" +
          (st.subject != null && st.kind === "outreach_template" ? editBox(st.kind, st.ref, null, "subject", st.subject, "subject") : "") +
          editBox(st.kind, st.ref, st.step, "body", st.body) + "</div>");
      });
      if (!(q.steps || []).length) h.push('<p class="note">No steps.</p>');
      h.push("</div>");
    });
    if (b.templates.length) {
      h.push('<div class="card pad"><div class="hd"><h3>CRM reply templates</h3><span class="sub">Manager quick replies (CRM > Templates)</span></div>');
      b.templates.forEach(function (t) { h.push('<div class="cm-step"><div class="cm-lbl">' + esc(t.name) + "</div><div class=\"cm-body\">" + esc(t.body) + "</div>" + editBox("crm_template", t.ref, null, "body", t.body) + "</div>"); });
      h.push("</div>");
    }
    var me = b.mac_email || {};
    h.push('<div class="card pad"><div class="hd"><h3>On the Mac</h3></div><p class="note">' + esc(me.note || "") + "</p>" +
      ((me.levers || []).length ? '<div class="cm-levers">' + me.levers.map(function (l) { return '<span class="pill' + (l.state === "on" ? " ok" : "") + '">' + esc(l.label) + ": " + esc(l.state || "unknown") + "</span>"; }).join(" ") + "</div>" : "") +
      '<p class="note">These switches move on the Control board tab.</p></div>');
    return h.join("");
  }

  function adsHtml() {
    var h = [];
    S.board.ads.forEach(function (a) {
      var last = (a.drafts || []).filter(function (d) { return d.status === "approved"; });
      h.push('<div class="card pad"><div class="hd"><h3>' + esc(a.name) + "</h3>" + pill(a.enabled, "On · level " + a.level, "Off") +
        '<span class="sub">' + (a.weekly_budget_cents ? money(a.weekly_budget_cents) + "/wk" : "no budget") + (a.platform ? " · " + esc(a.platform) : "") + "</span></div>" +
        (a.campaigns.length ? '<div class="cm-sub">Campaigns: ' + a.campaigns.map(function (c) { return esc(c.name) + " (" + esc(c.status || "not pushed") + (c.daily_budget_cents ? ", " + money(c.daily_budget_cents) + "/day" : "") + ")"; }).join(", ") + "</div>"
          : '<div class="cm-sub note">No campaign in Franchise OS yet' + (a.where_lives ? ": " + esc(a.where_lives) : "") + ".</div>"));
      a.creatives.forEach(function (cr) {
        h.push('<div class="cm-step"><div class="cm-lbl">' + esc(cr.name) + ' <span class="pill">' + esc(cr.format || "") + "</span> " + esc(cr.status || "") + "</div>");
        (cr.copy || []).forEach(function (cp) { h.push('<div class="cm-body"><b>' + esc(cp.slot) + ":</b> " + esc(cp.body) + " " + pill(cp.approved, "approved", "not approved") + "</div>" + editBox("ad_copy", cp.ref, null, "body", cp.body, cp.slot)); });
        h.push("</div>");
      });
      h.push('<div class="cm-step"><div class="cm-lbl">Ad copy for this channel</div>' +
        (last.length ? '<div class="cm-body">Last approved: ' + esc(last[0].text) + "</div>" : '<p class="note">None approved yet.</p>') +
        editBox("channel_ad_copy", a.channel_key, null, "subject", "", "headline") + editBox("channel_ad_copy", a.channel_key, null, "body", last.length ? last[0].text : "", "ad text") + "</div></div>");
    });
    if ((S.board.unlinked_copy || []).length) {
      h.push('<div class="card pad"><div class="hd"><h3>Ad copy not on a creative yet</h3></div>');
      S.board.unlinked_copy.forEach(function (cp) { h.push('<div class="cm-step"><div class="cm-body"><b>' + esc(cp.slot) + ":</b> " + esc(cp.body) + " " + pill(cp.approved, "approved", "not approved") + "</div>" + editBox("ad_copy", cp.ref, null, "body", cp.body, cp.slot) + "</div>"); });
      h.push("</div>");
    }
    return h.join("") || '<div class="card empty pad">No paid channels.</div>';
  }

  function draftsHtml() {
    var ds = S.board.drafts;
    if (!ds.length) return '<div class="card empty pad">No drafts yet. Edit any words under Emails & texts or Ad copy; they wait here for you.</div>';
    return '<div class="card pad">' + ds.map(function (d) {
      return '<div class="cm-step cm-draft"><div class="cm-lbl">' + esc(KIND[d.kind] || d.kind) + (d.field === "subject" ? " · subject" : "") + (d.channel_key ? " · " + esc(d.channel_key) : "") +
        ' <span class="pill' + (d.status === "approved" ? " ok" : "") + '">' + esc(d.status) + '</span> <span class="note">' + esc(when(d.at)) + "</span></div>" +
        (d.was ? '<div class="cm-was"><span>Now</span>' + esc(d.was) + "</div>" : "") + '<div class="cm-new"><span>Draft</span>' + esc(d.text) + "</div>" +
        (d.note ? '<div class="note">Why: ' + esc(d.note) + "</div>" : "") + (d.applied ? '<div class="note">' + esc(d.applied) + "</div>" : "") +
        (d.status === "draft" ? '<div class="cm-act"><button class="cm-yes" data-id="' + esc(d.id) + '">Approve</button><button class="cm-no" data-id="' + esc(d.id) + '">Reject</button><span class="cm-msg" aria-live="polite"></span></div>' : "") + "</div>";
    }).join("") + '<p class="note">Approving changes the words only. Whether a sequence sends is its own switch, and every text and email still goes through the outbox and test mode.</p></div>';
  }

  function twilioHtml() {
    var t = S.twilio, hl = t.health || {}, sms = hl.sms_7d || {};
    var h = ['<div class="card pad"><div class="hd"><h3>Numbers</h3><span class="sub">Keys never show here.</span><a class="r" href="' + esc(t.console_url) + '" target="_blank" rel="noopener">Open the Twilio console →</a></div>',
      '<div class="cm-table">' + (t.numbers || []).map(function (n) { return '<div><b>' + esc(n.label) + '</b><span class="num">' + esc(n.number) + "</span><small>" + esc(n.for) + "</small></div>"; }).join("") + "</div>",
      '<p class="note">' + (t.direct_twilio ? "Texts go straight to Twilio." : "Texts go through the send-sms function.") + "</p></div>",
      '<div class="card pad"><div class="hd"><h3>Health</h3><a class="r" href="' + esc(t.texts_page) + '" target="_blank" rel="noopener">Texts page →</a></div>',
      "<p>" + pill(!hl.test_mode, "Live sending", "Test mode on") + " " + (hl.test_mode ? "Every text goes to the test phone ending " + esc(hl.test_phone_last4 || "?") + "." : "") +
        " " + pill(!!hl.approved_texts_on, "Approved texts on", "Approved texts off") + "</p>",
      (hl.problems || []).length ? '<div class="cm-warn">' + hl.problems.map(function (p) { return "<div><b>" + esc(p.label) + "</b>" + (p.detail ? " " + esc(p.detail) : "") + "</div>"; }).join("") + "</div>" : '<p class="note">No messaging problems the failure watch can see (it also watches for a test phone that texted STOP).</p>',
      '<p class="note">Texts, last 7 days: ' + (Object.keys(sms).map(function (k) { return esc(k) + " " + sms[k]; }).join(" · ") || "none") + (hl.last_sent_at ? " · last sent " + esc(when(hl.last_sent_at)) : "") + "</p>",
      (hl.errors_7d || []).length ? '<p class="note">Top errors: ' + hl.errors_7d.map(function (e) { return esc(e.error) + " (" + e.count + ")"; }).join("; ") + "</p>" : "",
      "</div>",
      '<div class="card pad"><div class="hd"><h3>STOP log</h3></div><p class="note">Opt-outs, last 30 days: ' +
        (Object.keys(t.stops_30d || {}).map(function (k) { return esc(k) + " " + t.stops_30d[k]; }).join(" · ") || "none") + "</p>" +
        '<p class="note">Sends blocked because the person said STOP, last 14 days: ' + ((t.stop_blocked_14d || []).map(function (b) { return esc(b.day) + ": " + b.blocked; }).join(" · ") || "none") + "</p></div>"];
    return h.join("");
  }

  function machinesHtml() {
    var rows = Array.isArray(S.machines) ? S.machines : [], live = {};
    rows.forEach(function (m) { live[m.machine_key] = m; });
    var list = MACHINES.concat(rows.filter(function (m) { return !MACHINES.some(function (x) { return x.key === m.machine_key; }); })
      .map(function (m) { return { key: m.machine_key, name: m.label, what: "" }; }));
    return '<div class="card pad"><div class="hd"><h3>Machines</h3><span class="sub">' + (rows.length ? "From the Mac (online = reported in the last 30 minutes)." : "No status from the Mac yet: shown as not connected.") + "</span></div>" +
      list.map(function (m) { var s = live[m.key];
        if (!s) return '<div class="cm-step"><div class="cm-lbl">' + esc(m.name) + " " + pill(false, "", "not connected") + '</div><div class="cm-body">' + esc(m.what) + "</div></div>";
        var meta = [s.driver ? (s.driver === "live" ? "live" : "dry run") : "", s.paused ? "paused by a platform check" : "", s.queue_len ? s.queue_len + " approved, waiting" : "",
                    s.awaiting_approval ? s.awaiting_approval + " waiting for your approval" : "", s.units_week ? s.units_week + " this week" : "",
                    s.spend_week_cents ? money(s.spend_week_cents) + " this week" : "", s.last_status ? "last: " + (MSTATUS[s.last_status] || s.last_status) + (s.last_run_at ? " " + when(s.last_run_at) : "") : ""].filter(Boolean);
        return '<div class="cm-step"><div class="cm-lbl">' + esc(s.label || m.name) + " " + pill(!!s.online, "online", "offline") +
          (s.reported_at ? ' <span class="note">reported ' + esc(when(s.reported_at)) + "</span>" : "") + "</div>" +
          '<div class="cm-body">' + esc(meta.join(" · ") || s.detail || "") + "</div>" +
          ((s.workflows || []).length ? '<div class="cm-sub">' + s.workflows.map(function (w) {
            return esc(w.label || w.workflow) + (w.channel_name ? " (" + esc(w.channel_name) + ")" : "") + ": " + (w.enabled ? "on · level " + w.level : "off") +
              (w.units_target_week ? " · " + (w.units_week || 0) + " of " + w.units_target_week + " " + esc(w.unit || "") : "") +
              (w.mac_switch ? " · Mac switch " + (w.mac_switch_on == null ? "not reported" : w.mac_switch_on ? "on" : "off") : "") +
              (w.last_status ? " · " + esc(MSTATUS[w.last_status] || w.last_status) : "");
          }).join("<br>") + "</div>" : "") + "</div>"; }).join("") +
      '<p class="note">Read only. The Mac switches for these workflows are on the Control board (Levers).</p></div>' + macJobsHtml();
  }

  // 2620: every Mac job that asks its channel before it runs. The channel's switch, level and budget (Marketing tab) are its controls.
  function macJobsHtml() {
    var rows = Array.isArray(S.macJobs) ? S.macJobs : null;
    if (!rows) return '<div class="card pad"><div class="hd"><h3>Mac jobs</h3></div><p class="note">Not connected yet (migration 2620).</p></div>';
    var reported = rows.reduce(function (a, r) { return r.reported_at && (!a || r.reported_at > a) ? r.reported_at : a; }, null);
    var w = S.macWatch, warn = w && w.status && w.status !== "ok";
    return '<div class="card pad"><div class="hd"><h3>Mac jobs</h3><span class="sub">' + rows.length + (rows.length === 1 ? " job follows its" : " jobs follow their") + " channel's switch, level and budget. " +
      (reported ? "Last report " + esc(when(reported)) + "." : "No report from the Mac yet.") + "</span></div>" +
      (warn ? '<div class="cm-step"><div class="cm-lbl">' + pill(false, "", "Mac not reporting") + '</div><div class="cm-body">' + esc(w.detail || w.status) + "</div></div>" : "") +
      rows.map(function (r) {
        var bits = [r.enabled ? "on · level " + r.level : "off",
                    r.units_target_week ? (r.units_week || 0) + " of " + r.units_target_week + " " + esc(r.unit || "") + " this week" : (r.units_week ? r.units_week + " " + esc(r.unit || "") + " this week" : ""),
                    r.spend_week_cents || r.weekly_budget_cents ? money(r.spend_week_cents) + (r.weekly_budget_cents ? " of " + money(r.weekly_budget_cents) : "") + " spent" : "",
                    (r.mac_switches || []).length ? "also needs Mac setting " + esc(r.mac_switches.join(" + ")) : "",
                    r.last_status ? "last: " + esc(MSTATUS[r.last_status] || r.last_status) + (r.last_at ? " " + esc(when(r.last_at)) : "") : ""].filter(Boolean);
        return '<div class="cm-step"><div class="cm-lbl">' + esc(r.label) + ' <span class="note">' + esc(r.channel_name || r.channel_key) + "</span> " +
          pill(!!r.enabled, "on", "off") + '</div><div class="cm-body">' + bits.join(" · ") + (r.last_note ? '<br><small>' + esc(r.last_note) + "</small>" : "") + "</div></div>";
      }).join("") + '<p class="note">Read only. Change a job by changing its channel (switch, level, budget) on the Marketing tab.</p></div>';
  }

  function inboxHtml() {
    var rows = S.inbox, keys = {};
    rows.forEach(function (r) { if (r.channel_key) keys[r.channel_key] = 1; });
    var opts = [["", "Everything"]].concat(Object.keys(TRANSPORT).map(function (k) { return [k, TRANSPORT[k]]; }), Object.keys(keys).sort().map(function (k) { return [k, "Channel: " + k]; }));
    return '<div class="card pad"><div class="hd"><h3>Coming in · last 14 days</h3><span class="sub">Read only. Answer and route in the app\'s Inbox; approve replies in Approve.</span>' +
      '<select class="r" id="cm-if">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (S.ifilter === o[0] ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select></div>" +
      (rows.length ? '<div class="items">' + rows.map(function (r) {
        return '<div class="it"><span class="kind">' + esc(TRANSPORT[r.transport] || r.transport) + "</span><div><b>" + esc(r.who || "") + "</b>" + (r.subject ? " · " + esc(r.subject) : "") +
          '<div class="cm-body">' + esc(r.body || "") + "</div><small>" + esc([when(r.at), r.channel_key, r.state].filter(Boolean).join(" · ")) + "</small></div></div>";
      }).join("") + "</div>" : '<p class="note">Nothing in the last 14 days' + (S.ifilter ? " for this filter" : "") + ".</p>") + "</div>";
  }

  // ------------------------------------------------------------------ actions
  function wire(pane, opts, A) {
    pane.querySelectorAll(".cm-edit form").forEach(function (f) {
      f.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var msg = f.querySelector(".cm-msg"), st = f.getAttribute("data-step");
        msg.textContent = "Saving…";
        A.draft({ p_kind: f.getAttribute("data-kind"), p_ref: f.getAttribute("data-ref"), p_step: st === "" ? null : Number(st), p_field: f.getAttribute("data-field"),
                  p_text: f.querySelector("textarea").value, p_note: f.querySelector(".cm-why").value })
          .then(function () { msg.textContent = "Draft saved. Approve it under Drafts."; S.board = null; return A.board(); })
          .then(function (b) { S.board = b; })
          .catch(function (e) { msg.textContent = "Not saved: " + (e.message || e); });
      });
    });
    pane.querySelectorAll(".cm-pause").forEach(function (b) {
      b.onclick = function () {
        if (!window.confirm("Pause this? It stops sending from now. Turning it back on is done in its own screen.")) return;
        b.disabled = true;
        A.pause(b.getAttribute("data-kind"), b.getAttribute("data-ref")).then(function (how) { window.alert(how); return A.board(); })
          .then(function (bd) { S.board = bd; render(pane, opts); }).catch(function (e) { b.disabled = false; window.alert("Not paused: " + (e.message || e)); });
      };
    });
    pane.querySelectorAll(".cm-yes, .cm-no").forEach(function (b) {
      b.onclick = function () {
        var yes = b.classList.contains("cm-yes"), msg = b.parentNode.querySelector(".cm-msg");
        if (yes && !window.confirm("Approve these words? They replace the live words. Nothing is sent by approving.")) return;
        b.parentNode.querySelectorAll("button").forEach(function (x) { x.disabled = true; });
        A.decide(b.getAttribute("data-id"), yes).then(function () { return A.board(); }).then(function (bd) { S.board = bd; render(pane, opts); })
          .catch(function (e) { msg.textContent = "Not saved: " + (e.message || e); b.parentNode.querySelectorAll("button").forEach(function (x) { x.disabled = false; }); });
      };
    });
    var sel = pane.querySelector("#cm-if");
    if (sel) sel.onchange = function () { S.ifilter = sel.value; S.inbox = null; load(pane, opts); };
  }

  function load(pane, opts) {
    var A = S.api; render(pane, opts);
    var p = S.sub === "machines" ? (S.machines !== undefined ? null : Promise.all([
          A.machines().then(function (m) { S.machines = m; }, function () { S.machines = null; }),
          A.macJobs().then(function (j) { S.macJobs = j; }, function () { S.macJobs = null; }),
          A.macWatch().then(function (w) { S.macWatch = w; }, function () { S.macWatch = null; })]))
      : S.sub === "twilio" ? (S.twilio ? null : A.twilio().then(function (t) { S.twilio = t; }))
      : S.sub === "inbox" ? (S.inbox ? null : A.inbox(S.ifilter).then(function (r) { S.inbox = r || []; }))
      : (S.board ? null : A.board().then(function (b) { S.board = b; }));
    if (p) p.then(function () { render(pane, opts); }).catch(function (e) { S.err = e.message || String(e); render(pane, opts); });
  }

  function css() {
    if (document.getElementById("cm-css")) return;
    var s = document.createElement("style"); s.id = "cm-css";
    s.textContent = ".cm .card{margin-bottom:12px}.cm .hd .r{margin-left:auto}.cm-step{border-top:1px solid var(--line-2);padding:10px 0}.cm-lbl{font-weight:600;font-size:13.5px}" +
      ".cm-body{white-space:pre-wrap;font-size:13.5px;color:var(--ink-2);margin-top:3px}.cm-subj,.cm-sub{font-size:13px;color:var(--ink-2);margin-top:3px}" +
      ".cm-edit{margin-top:6px;font-size:13px}.cm-edit summary{cursor:pointer;color:var(--blue-2)}.cm-edit form{display:grid;gap:6px;margin-top:6px}" +
      ".cm-edit textarea,.cm-edit input,.cm select{border:1px solid var(--line);border-radius:10px;background:var(--panel-2);padding:8px 10px;width:100%}" +
      ".cm button{border:1px solid var(--blue);color:var(--blue);background:var(--panel);border-radius:10px;padding:6px 12px;font-weight:600}.cm .tab{border:0}.cm .tab.is-on{color:#fff;background:var(--blue)}" +
      ".cm .cm-small{padding:2px 8px;font-size:12px}.cm-edit button{justify-self:start}.cm-msg{font-size:12.5px;color:var(--muted)}.cm-act{display:flex;gap:8px;align-items:center;margin-top:6px}" +
      ".cm-was,.cm-new{white-space:pre-wrap;font-size:13.5px;border-radius:10px;padding:8px 10px;margin-top:6px;background:var(--panel-2)}.cm-new{background:var(--blue-soft)}" +
      ".cm-was span,.cm-new span{display:block;font-size:11.5px;color:var(--muted);font-weight:600}.cm-warn{background:var(--amber-soft);border-radius:10px;padding:8px 12px;margin:8px 0}" +
      ".cm-table{display:grid;gap:8px}.cm-table div{display:grid;grid-template-columns:minmax(140px,200px) 140px 1fr;gap:10px;align-items:baseline;border-top:1px solid var(--line-2);padding-top:8px}" +
      ".cm-table small{color:var(--muted)}.cm select{width:auto}@media(max-width:640px){.cm-table div{grid-template-columns:1fr}}";
    document.head.appendChild(s);
  }

  // ------------------------------------------------------------------ demo (?demo=1)
  function demoApi() {
    var drafts = [];
    var board = {
      sequences: [
        { kind: "crm_sequence", ref: "s1", name: "New lead follow-up", channel_key: "lead_texts", transport: "text", live: true, can_pause: true, where_to: "app: CRM > Sequences",
          steps: [{ kind: "crm_sequence_step", ref: "s1", step: 0, label: "Text 1 · after 1 days", body: "Hi {first_name}, thanks for reaching out to us!", live: true }] },
        { kind: "emily_sequence", ref: "e1", name: "Emily: New customer", channel_key: "emily_lead_replies", transport: "text", live: false, can_pause: false, where_to: "web: Emily texts tab",
          steps: [{ kind: "emily_step", ref: "e1:s1", label: "Day after · text", body: "Thanks for having us!", live: false, can_pause: false }] },
        { kind: "outreach_sequence", ref: "outreach", name: "B2B outreach emails", channel_key: "outreach_machine", transport: "email", live: false, can_pause: false, where_to: "app: PM outreach",
          steps: [{ kind: "outreach_template", ref: "1", label: "Email 1", subject: "Turnover cleans for {{property_name}}", body: "Hi {{first_name}}, ...", live: true }] }
      ],
      templates: [{ kind: "crm_template", ref: "t1", name: "Quote follow-up", body: "Hi {first_name}, following up on the cleaning quote." }],
      ads: [{ channel_key: "meta_ads", name: "Meta ads", enabled: true, level: 40, weekly_budget_cents: 15000, platform: "meta", where_lives: "Mac bos_meta_campaign.py", campaigns: [], creatives: [], drafts: [] }],
      unlinked_copy: [], drafts: drafts,
      mac_email: { note: "Cold email sequences live on the Mac.", levers: [{ label: "Cold email sequencer", state: "off" }, { label: "Weekly mailing plan", state: "off" }] }
    };
    var d = function (v) { return new Promise(function (res) { setTimeout(function () { res(JSON.parse(JSON.stringify(v))); }, 100); }); };
    return {
      board: function () { return d(board); },
      twilio: function () { return d({ numbers: [{ label: "Texts to customers", number: "763-230-6795", for: "Customer texts from the outbox." }], direct_twilio: false,
        health: { test_mode: true, test_phone_last4: "9124", approved_texts_on: false, problems: [], sms_7d: { sent: 12 }, errors_7d: [] }, stops_30d: { sms: 1 }, stop_blocked_14d: [],
        console_url: "https://console.twilio.com/", texts_page: "texts.html" }); },
      inbox: function () { return d([{ at: new Date().toISOString(), transport: "lead", channel_key: "angi", who: "Lead · Angi", subject: "Recurring clean", body: "Every two weeks, 3 bed.", state: "new" }]); },
      draft: function (a) { drafts.unshift({ id: "d" + drafts.length, kind: a.p_kind, ref: a.p_ref, step: a.p_step, field: a.p_field, was: "", text: a.p_text, note: a.p_note, status: "draft", at: new Date().toISOString() }); return d("ok"); },
      decide: function (id, yes) { drafts.forEach(function (x) { if (x.id === id) { x.status = yes ? "approved" : "rejected"; x.applied = yes ? "Approved (demo)." : ""; } }); return d({}); },
      pause: function () { return d("Paused (demo)."); },
      machines: function () { return d(null); },
      macWatch: function () { return d({ status: "ok", detail: "The Mac reported 12:30 PM.", fails_in_row: 0 }); },
      macJobs: function () { return d([{ job: "neighbor_cards", channel_key: "neighbor_cards", channel_name: "Neighbor cards", label: "Neighbor postcards after each job (4 PM card)", unit: "cards",
        enabled: true, level: 100, weekly_budget_cents: 14000, units_target_week: 200, units_week: 36, spend_week_cents: 2520, mac_switches: ["neighbor_on"], last_status: "awaiting_approval",
        last_note: "card for 12 neighbor postcards", last_at: new Date().toISOString(), reported_at: new Date().toISOString() }]); }
    };
  }

  window.CommsTab = {
    render: function (pane, opts) {
      css();
      if (!opts.canEdit) { pane.innerHTML = '<div class="card pad note">Communications is for the owner.</div>'; return; }
      if (!S.api) S.api = api(opts);
      load(pane, opts);
    }
  };
})();
