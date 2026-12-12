/* Ad budgets panel for Channel Control (web/channels.html), the web twin of the app's budget drawer section
   (src/components/AdBudgetsSection.tsx; design-previews/ad-budgets-panel.html, Jack's OK 2026-11-30; migrations 2580 + 2581).
   On a Google Ads / Local Services / Meta channel card: what the platform has live, what the dial changes it to, where the approval card is,
   spend read back from the platform, the caps, and (owner only) the campaign links and caps (save_ad_budget_target / set_ad_budget_cap,
   each after a confirm). Reads ad_budget_panel(channel). Nothing here sends to Google or Meta: the Approve stays in Agent drafts (app).
   Published with channels.html (scripts/web-pages-auto.txt, Jack 2026-11-30: "Yes, all three").
   window.AdBudgetsPanel = { channels, render(box, {sb, demo, canEdit, channel}) }. */
(function () {
  var AD_CHANNELS = ["google_ads", "google_lsa", "meta_ads", "meta_facilities_ads", "hiring_meta_ads"];
  var KINDS = [["google_search", "Google Ads search campaign"], ["google_lsa", "Google Local Services"], ["meta_campaign", "Meta campaign budget"], ["meta_adset", "Meta ad set budget"]];
  var REASONS = {
    no_channel_cap: "This channel has no weekly cap yet, so it can't be turned up. Set a cap below.",
    over_channel_cap: "Over this channel's weekly cap.", over_total_cap: "Over the weekly cap for all ad channels together.",
    over_monthly_cap: "Over the monthly marketing cap.", over_hard_max: "Over the built-in limit ($2,000 a week per channel, $300 a day per campaign).",
    below_platform_minimum: "Under $1 a day: too small to send. Raise the dial or turn the channel off.",
    not_connected: "Not connected yet: the Google or Meta keys are not set.", shared_budget: "This campaign uses a shared Google budget; changing it would move other campaigns too.",
    lifetime_budget: "This uses a lifetime budget, which a weekly dial cannot set.", budget_not_on_this_object: "The budget is set on the ad sets, not the campaign. Link each ad set instead.",
    not_in_ad_account: "That id is not in the linked ad account.", campaign_not_found: "Google could not find that campaign.",
    "ad_budget_send_on is off": "Sending is off, so the approval was recorded only.",
    "the dial moved after the preview": "The dial moved after the card was made; a new card follows.",
    "the platform changed after the preview": "Someone changed it on the platform after the card was made; a new card follows."
  };
  var TAGS = {
    previewed: ["Waiting for you", "ab-go"], approved: ["Sending", "ab-go"], sending: ["Sending", "ab-go"], sent: ["Sent", "ab-good"], no_change: ["Matches", "ab-good"],
    blocked: ["Blocked", "ab-bad"], failed: ["Failed", "ab-bad"], recorded_only: ["Recorded only", "ab-hold"], stale: ["Out of date", "ab-hold"],
    rejected: ["Rejected", "ab-plain"], expired: ["Expired", "ab-plain"], superseded: ["Replaced", "ab-plain"]
  };
  var STATE = {};

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function usd(c) { return "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function usd0(c) { return "$" + Math.round(c / 100).toLocaleString("en-US"); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function reason(r) { return r ? (REASONS[r] || String(r).replace(/^dry run refused: /, "Google's check refused it: ")) : ""; }
  function platformName(k) { return k === "google_lsa" ? "Google Local Services" : k === "google_search" ? "Google Ads" : "Meta"; }
  function heading(key, ts) {
    if (ts.length) return "On " + ts.map(function (t) { return platformName(t.kind); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).join(" + ");
    return key.indexOf("meta") >= 0 ? "On Meta" : key === "google_lsa" ? "On Google Local Services" : "On Google Ads";
  }
  function title(t) { return t.label || (t.kind === "google_lsa" ? "Local Services campaign" : (t.kind === "meta_adset" ? "Ad set " : "Campaign ") + (t.campaign_ref || "")); }
  function sub(t) {
    var acct = t.platform === "google_ads" && /^\d{10}$/.test(t.account_ref) ? t.account_ref.slice(0, 3) + "-" + t.account_ref.slice(3, 6) + "-" + t.account_ref.slice(6) : t.platform === "meta" ? "act_" + t.account_ref : t.account_ref;
    var kind = t.kind === "google_search" ? "Search" : t.kind === "google_lsa" ? "one per account" : t.kind === "meta_adset" ? "ad set" : "campaign budget";
    return kind + " · account " + acct + " · " + (t.share_pct < 100 ? t.share_pct + "% of this channel" : "100% of this channel");
  }
  function tag(t) { if (t.blocked) return TAGS.blocked; if (!t.push) return ["No card yet", "ab-plain"]; return TAGS[t.push.status] || ["Replaced", "ab-plain"]; }
  function flow(t) {
    var p = t.push; if (!p || ["previewed", "approved", "sending", "recorded_only", "sent"].indexOf(p.status) < 0) return null;
    var was = p.live_before && p.live_before.daily_cents != null ? p.live_before.daily_cents : null;
    var live = p.live_before && p.live_before.on === false ? "Paused" : was == null ? "Not set" : usd(was);
    if (p.change && p.change.status === "off") return [live, was == null ? "" : "a day · about " + usd0(was * 7) + " a week", "Paused", "stops spending"];
    var next = p.change && p.change.daily_cents != null ? p.change.daily_cents : was;
    return [live, was == null ? "" : "a day · about " + usd0(was * 7) + " a week", next == null ? "—" : usd(next), next == null ? "" : "a day · about " + usd0(next * 7) + " a week"];
  }
  function steps(t) {
    var p = t.push; if (!p || ["blocked", "failed", "stale", "superseded", "expired", "rejected"].indexOf(p.status) >= 0) return [];
    var sent = p.status === "sent", appr = !!p.approved_at, wait = p.status === "previewed";
    return [
      [t.kind.indexOf("google") === 0 ? "Read Google, ran Google's check (nothing changed)" : "Read Meta (nothing changed)", p.created_at, "done"],
      ["Card in Agent drafts (app): approve or reject", p.created_at, wait ? "now" : "done"],
      [p.status === "recorded_only" ? "Approved: recorded only (sending is off)" : "Approved by you", p.approved_at, appr ? "done" : "todo"],
      ["Sent, then read back from " + (t.platform === "meta" ? "Meta" : "Google"), p.sent_at, sent ? "done" : appr && p.status !== "recorded_only" ? "now" : "todo"]
    ];
  }
  function blocked(t, P, weekly) {
    if (!t.blocked) return "";
    var tail = " Nothing was sent and no card was made.";
    if (t.blocked === "over_channel_cap" && P.channel_cap_weekly_cents != null) return "Over this channel's cap: " + usd0(weekly) + " a week is more than " + usd0(P.channel_cap_weekly_cents) + "." + tail + " Lower the dial or raise the cap.";
    if (t.blocked === "over_total_cap") return "Over the cap for all ad channels: " + usd0(P.total_desired_weekly_cents) + " a week is more than " + usd0(P.total_cap_weekly_cents) + "." + tail;
    return reason(t.blocked) + tail;
  }
  function bars(P, c) {
    var weekly = c.enabled ? c.weekly_budget_cents || 0 : 0, out = [];
    function bar(label, val, cap, unit) {
      var over = cap == null ? val > 0 : val > cap, pct = cap ? Math.min(100, Math.round(val / cap * 100)) : over ? 100 : 0;
      return { label: label, text: cap == null ? usd0(val) + " · no cap set" : usd0(val) + " of " + usd0(cap) + unit, pct: over ? 100 : pct, over: over };
    }
    out.push(bar("This channel", weekly, P.channel_cap_weekly_cents, " a week"));
    if (P.targets.length) {
      out.push(bar("All ad channels", P.total_desired_weekly_cents, P.total_cap_weekly_cents, " a week"));
      out.push(bar("Monthly marketing cap", Math.ceil(P.total_desired_weekly_cents * 52 / 12), P.monthly_cap_cents, ""));
    }
    return out;
  }

  function draw(box, o) {
    var st = STATE[o.channel.key], P = st.panel, c = o.channel, own = !!o.canEdit, h = [];
    if (st.err) { box.innerHTML = '<p class="ab-sub">Could not load ad budgets: ' + esc(st.err) + "</p>"; return; }
    if (!P) { box.innerHTML = '<p class="ab-sub">Loading…</p>'; return; }
    h.push('<div class="ab"><div class="ab-gh"><b>' + esc(heading(c.key, P.targets)) + "</b>" +
      '<span class="ab-tag ' + (P.push_on ? "ab-good" : "ab-plain") + '">' + (P.push_on ? "● Previews on" : "○ Previews off") + "</span>" +
      '<span class="ab-tag ' + (P.send_on ? "ab-good" : "ab-plain") + '">' + (P.send_on ? "● Sending on" : "○ Sending off") + "</span>" +
      (P.spend_sync_on != null ? '<span class="ab-tag ' + (P.spend_sync_on ? "ab-good" : "ab-plain") + '">' + (P.spend_sync_on ? "● Spend read on" : "○ Spend read off") + "</span>" : "") + "</div>");
    if (st.msg) h.push('<p class="ab-msg">' + esc(st.msg) + "</p>");
    if (st.schedule && st.schedule.length) {   // 3370: Jack's dated weekly budgets; each date moves the dial, the approval card follows
      var SN = { now: ["Now", "now"], next: ["Next", "todo"], later: ["Later", "todo"], done: ["Done", "done"] };
      h.push('<div class="ab-camp"><div class="ab-ch"><b>Budget schedule</b><span class="ab-tag ab-plain">Moves the dial on each date · you still approve</span></div><ul class="ab-steps">' +
        st.schedule.map(function (x) {
          var sn = SN[x.state] || SN.later;
          return '<li class="ab-' + sn[1] + '"><span>' + esc(sn[0]) + " · " + usd0(x.weekly_cents) + " a week (" + usd(x.daily_cents) + " a day)" + (x.note ? " · " + esc(x.note) : "") + "</span><time>from " +
            esc(new Date(x.starts_on + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })) + "</time></li>";
        }).join("") + "</ul>" + (st.schedule[0].jack_words ? '<div class="ab-sub">Jack: “' + esc(st.schedule[0].jack_words) + "”</div>" : "") + "</div>");
    }
    if (!P.targets.length) h.push('<p class="ab-sub">This budget is a target only. No campaign is linked yet, so ' + (c.key.indexOf("meta") >= 0 ? "Meta" : "Google") + " never sees it.</p>");
    P.targets.forEach(function (t) {
      var tg = tag(t), f = flow(t), why = blocked(t, P, c.weekly_budget_cents || 0) || (t.push && ["blocked", "failed", "stale", "recorded_only"].indexOf(t.push.status) >= 0 ? reason(t.push.reason) : "");
      h.push('<div class="ab-camp"><div class="ab-ch"><div><b>' + esc(title(t)) + '</b><div class="ab-sub">' + esc(sub(t)) + '</div></div><span class="ab-tag ' + tg[1] + '">' + esc(tg[0]) + "</span></div>");
      if (why) h.push('<div class="ab-note ' + (tg[1] === "ab-bad" ? "ab-bad" : "ab-hold") + '">' + esc(why) + "</div>");
      if (f) h.push('<div class="ab-flow"><div><span>Live on ' + (t.platform === "meta" ? "Meta" : "Google") + "</span><b>" + esc(f[0]) + "</b><small>" + esc(f[1]) + '</small></div><i aria-hidden="true">→</i>' +
        "<div><span>" + (t.push && t.push.status === "sent" ? "Sent" : "After you approve") + '</span><b class="ab-new">' + esc(f[2]) + "</b><small>" + esc(f[3]) + "</small></div></div>");
      (t.push && t.push.warnings || []).forEach(function (w) { h.push('<div class="ab-note ab-hold">' + esc(w) + "</div>"); });
      var ss = steps(t);
      if (ss.length) h.push('<ul class="ab-steps">' + ss.map(function (s) { return '<li class="ab-' + s[2] + '"><span>' + esc(s[0]) + "</span>" + (s[1] && s[2] !== "todo" ? "<time>" + esc(when(s[1])) + "</time>" : "") + "</li>"; }).join("") + "</ul>");
      if (t.spend_read_at) h.push('<div class="ab-sub">Spent this week ' + usd0(t.spent_week_cents || 0) + (c.weekly_budget_cents ? " of " + usd0(Math.floor(c.weekly_budget_cents * t.share_pct / 100)) : "") + " (through yesterday) · last 7 days " + usd0(t.spent_7d_cents || 0) + "</div>");
      if (t.push && t.push.status === "sent" && t.push.sent_at) {
        var a = t.push.live_after;
        h.push('<div class="ab-sub">Last sent ' + esc(when(t.push.sent_at)) + (a ? " · " + (t.platform === "meta" ? "Meta" : "Google") + " confirmed " + (a.on ? (a.daily_cents != null ? usd(a.daily_cents) + " a day, on" : "on") : "paused") : "") + "</div>");
      }
      if (t.calls && t.calls.length) {
        h.push('<details class="ab-calls"><summary>Every call (' + t.calls.length + ")</summary>" + t.calls.map(function (k) {
          return "<div>" + esc(when(k.created_at)) + " · " + esc(String(k.purpose).replace("_", " ")) + " · " + (k.ok ? "ok" : "failed" + (k.http_status ? " " + k.http_status : "")) + "</div>";
        }).join("") + "</details>");
      }
      h.push("</div>");
    });
    if (own) {
      if (st.linking || !P.targets.length) {
        h.push('<div class="ab-form"><b>Link a campaign</b><div class="ab-row">' + KINDS.map(function (k) {
          return '<label class="ab-chip"><input type="radio" name="ab-kind-' + esc(c.key) + '" value="' + k[0] + '"' + (st.kind === k[0] ? " checked" : "") + "> " + esc(k[1]) + "</label>";
        }).join("") + "</div>" +
          '<div class="ab-row"><label>' + (st.kind.indexOf("meta") === 0 ? "Ad account" : "Customer id") + '<input data-f="account" placeholder="' + (st.kind.indexOf("meta") === 0 ? "act_1234567890" : "123-456-7890") + '"></label>' +
          (st.kind !== "google_lsa" ? "<label>" + (st.kind === "meta_adset" ? "Ad set id" : "Campaign id") + '<input data-f="campaign" placeholder="digits"></label>' : "") +
          '<label>Share %<input data-f="share" value="100"></label><label>Name (optional)<input data-f="label" placeholder="FAC Search - Twin Cities"></label></div>' +
          '<p class="ab-sub">Use the campaign if its budget is set on the campaign. Use an ad set if each ad set has its own budget. Lifetime budgets can\'t be used.</p>' +
          '<button class="ab-btn ab-pri" data-act="link">Link it</button>' + (P.targets.length ? ' <button class="ab-btn" data-act="cancel">Cancel</button>' : "") + "</div>");
      } else h.push('<button class="ab-btn" data-act="more">Link another campaign</button>');
    }
    h.push('<div class="ab-gh" style="margin-top:10px"><b>Caps</b></div>');
    bars(P, c).forEach(function (b) {
      h.push('<div class="ab-cap"><div><span>' + esc(b.label) + "</span><b>" + esc(b.text) + '</b></div><div class="ab-bar"><i class="' + (b.over ? "ab-over" : "") + '" style="width:' + b.pct + '%"></i></div></div>');
    });
    if (own) {
      h.push('<div class="ab-form"><div class="ab-row"><label>Most this channel may spend a week ($)<input data-f="capch" value="' + (P.channel_cap_weekly_cents == null ? "" : Math.round(P.channel_cap_weekly_cents / 100)) + '" placeholder="not set"></label>' +
        '<label>All ad channels together, a week ($)<input data-f="capall" value="' + Math.round(P.total_cap_weekly_cents / 100) + '"></label></div>' +
        '<p class="ab-sub">No cap means it can\'t be turned up. The system never lets one channel go over $2,000 a week or one campaign over $300 a day.</p>' +
        '<button class="ab-btn" data-act="caps">Save caps</button></div>');
    }
    h.push("</div>");
    box.innerHTML = h.join("");
    wire(box, o);
  }

  function val(box, f) { var el = box.querySelector('[data-f="' + f + '"]'); return el ? el.value.trim() : ""; }
  function checkLink(kind, account, campaign, share) {
    var acct = account.replace(/^act_/, "").replace(/-/g, "");
    if (kind.indexOf("google") === 0 && !/^\d{10}$/.test(acct)) return "A Google Ads account id has 10 digits (123-456-7890).";
    if (kind.indexOf("meta") === 0 && !/^\d{5,20}$/.test(acct)) return "A Meta ad account id is 5 to 20 digits (act_ is optional).";
    if (kind !== "google_lsa" && !/^\d{3,25}$/.test(campaign)) return kind === "meta_adset" ? "Type the ad set id (digits)." : "Type the campaign id (digits).";
    var s = Number(share); if (!(s >= 1 && s <= 100 && Math.floor(s) === s)) return "Share is a whole number from 1 to 100.";
    return "";
  }
  function cap(text, max) { var t = text.replace(/^\$/, "").replace(/,/g, ""); if (!/^\d{1,6}$/.test(t)) return null; var n = Number(t); return n <= max ? n * 100 : null; }

  function wire(box, o) {
    var st = STATE[o.channel.key], c = o.channel;
    box.querySelectorAll('input[name^="ab-kind-"]').forEach(function (r) { r.addEventListener("change", function () { st.kind = r.value; draw(box, o); }); });
    box.querySelectorAll("[data-act]").forEach(function (b) {
      b.addEventListener("click", function () {
        var act = b.getAttribute("data-act");
        if (act === "more") { st.linking = true; return draw(box, o); }
        if (act === "cancel") { st.linking = false; return draw(box, o); }
        if (act === "link") {
          var a = val(box, "account"), cp = val(box, "campaign"), sh = val(box, "share") || "100", lb = val(box, "label"), bad = checkLink(st.kind, a, cp, sh);
          if (bad) { st.msg = bad; return draw(box, o); }
          var kindLabel = KINDS.filter(function (k) { return k[0] === st.kind; })[0][1];
          if (!window.confirm("Link " + c.name + " to this " + kindLabel + "?\n\n" + a + (st.kind === "google_lsa" ? "" : " · " + cp) + " · " + sh + "% of the channel.\nWith previews on, a change to this channel's dial makes an approval card for it. Nothing is sent without your Approve.")) return;
          return call(box, o, "save_ad_budget_target", { p_channel_key: c.key, p_kind: st.kind, p_account_ref: a, p_campaign_ref: st.kind === "google_lsa" ? null : cp, p_share_pct: Number(sh), p_label: lb }, "Linked.", function () { st.linking = false; });
        }
        if (act === "caps") {
          var ch = cap(val(box, "capch"), 2000), all = cap(val(box, "capall"), 10000);
          if (ch == null || all == null) { st.msg = "Whole dollars a week: up to $2,000 for one channel and $10,000 for all ad channels."; return draw(box, o); }
          if (!window.confirm("Caps: " + usd0(ch) + " for " + c.name + ", " + usd0(all) + " for all ad channels, a week?\n\nNothing can be turned up past these. Both must also fit the monthly marketing cap.")) return;
          return call(box, o, "set_ad_budget_cap", { p_channel_key: c.key, p_max_weekly_cents: ch }, null, null, function () {
            return call(box, o, "set_ad_budget_cap", { p_channel_key: "_total", p_max_weekly_cents: all }, "Caps saved.");
          });
        }
      });
    });
  }

  function call(box, o, fn, args, okMsg, after, next) {
    var st = STATE[o.channel.key];
    if (o.demo) { st.msg = "Demo: " + fn.replace(/_/g, " ") + " (nothing saved)."; if (after) after(); return draw(box, o); }
    return o.sb.rpc(fn, args).then(function (r) {
      if (r.error) { st.msg = "Not saved: " + r.error.message; return draw(box, o); }
      if (after) after();
      if (next) return next();
      st.msg = okMsg || ""; return load(box, o);
    });
  }

  function demoPanel(key) {
    if (key !== "google_lsa") return { push_on: true, send_on: false, spend_sync_on: false, total_cap_weekly_cents: 25000, monthly_cap_cents: 100000, channel_cap_weekly_cents: null, total_desired_weekly_cents: 7497, targets: [] };
    return { push_on: true, send_on: false, spend_sync_on: true, total_cap_weekly_cents: 25000, monthly_cap_cents: 100000, channel_cap_weekly_cents: 20000, total_desired_weekly_cents: 7497,
      targets: [{ target_id: "demo", kind: "google_lsa", platform: "google_ads", account_ref: "9876543210", campaign_ref: null, share_pct: 100, label: "Local Services campaign", blocked: null,
        spent_week_cents: 1960, spent_7d_cents: 6930, spend_read_at: "2026-11-30T12:40:00Z",
        push: { status: "previewed", live_before: { on: true, daily_cents: 1000 }, change: { daily_cents: 1071 }, warnings: [], created_at: "2026-11-30T14:10:00Z", approved_at: null, sent_at: null },
        calls: [{ purpose: "dry_run", ok: true, http_status: 200, created_at: "2026-11-30T14:10:02Z" }, { purpose: "read", ok: true, http_status: 200, created_at: "2026-11-30T14:10:00Z" }] }] };
  }

  function demoSchedule() {
    return [["2026-12-12", 15000, "done", "Start: $150 a week"], ["2027-01-15", 25000, "now", "$250 a week"], ["2027-02-15", 30000, "next", "$300 a week"], ["2027-03-15", 50000, "later", "Ongoing: $500 a week"]]
      .map(function (a) { return { starts_on: a[0], weekly_cents: a[1], daily_cents: Math.floor(a[1] / 7), state: a[2], note: a[3], jack_words: "" }; });
  }

  function load(box, o) {
    var st = STATE[o.channel.key];
    if (o.demo) { st.panel = demoPanel(o.channel.key); st.schedule = o.channel.key === "meta_ads" ? demoSchedule() : []; return draw(box, o); }
    o.sb.rpc("ad_budget_schedule_view", { p_channel: o.channel.key }).then(function (r) { st.schedule = (r && !r.error && r.data) || []; if (st.panel) draw(box, o); });
    return o.sb.rpc("ad_budget_panel", { p_channel: o.channel.key }).then(function (r) {
      if (r.error || !r.data) { st.err = r.error ? r.error.message : "not available"; } else { st.panel = r.data; st.err = ""; }
      draw(box, o);
    });
  }

  function css() {
    if (document.getElementById("ab-css")) return;
    var s = document.createElement("style"); s.id = "ab-css";
    s.textContent = ".ab{display:grid;gap:8px;margin-top:8px}.ab-gh{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.ab-gh b{font-size:13px;margin-right:4px}" +
      ".ab-tag{border-radius:999px;padding:1px 8px;font-size:12px;font-weight:600;white-space:nowrap}.ab-good{background:var(--green-soft);color:var(--green)}.ab-plain{background:var(--line-2);color:var(--ink-2)}" +
      ".ab-go{background:var(--blue-soft);color:var(--blue)}.ab-hold{background:var(--amber-soft);color:var(--ink)}.ab-bad{background:var(--amber-soft);color:var(--ink);font-weight:600}" +
      ".ab-sub{font-size:12.5px;color:var(--muted);margin:0}.ab-msg{font-size:13px;margin:0;color:var(--blue)}.ab-camp{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:8px}" +
      ".ab-ch{display:flex;justify-content:space-between;gap:8px;align-items:flex-start}.ab-note{font-size:13px;border-radius:8px;padding:6px 9px}" +
      ".ab-flow{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center}.ab-flow div{display:grid}.ab-flow span{font-size:11.5px;color:var(--muted);font-weight:600}" +
      ".ab-flow b{font-size:18px;font-variant-numeric:tabular-nums}.ab-flow small{font-size:12px;color:var(--muted)}.ab-flow i{font-style:normal;color:var(--blue)}.ab-new{color:var(--blue)}" +
      ".ab-steps{list-style:none;margin:0;padding:0;display:grid;gap:3px}.ab-steps li{display:flex;gap:8px;font-size:13px;align-items:center}.ab-steps li::before{content:'';width:9px;height:9px;border-radius:5px;background:var(--line);flex:none}" +
      ".ab-steps li.ab-done::before{background:var(--green)}.ab-steps li.ab-now::before{background:var(--blue)}.ab-steps li.ab-todo{color:var(--muted)}.ab-steps time{margin-left:auto;font-size:12px;color:var(--muted)}" +
      ".ab-calls summary{font-size:12.5px;color:var(--blue);cursor:pointer}.ab-calls div{font-size:12px;color:var(--muted)}" +
      ".ab-cap div:first-child{display:flex;justify-content:space-between;font-size:13px}.ab-cap span{color:var(--ink-2)}.ab-bar{height:7px;border-radius:4px;background:var(--line-2);overflow:hidden;margin-top:3px}" +
      ".ab-bar i{display:block;height:100%;background:var(--blue)}.ab-bar i.ab-over{background:#C2410C}" +
      ".ab-form{border:1px dashed var(--line);border-radius:12px;padding:10px 12px;display:grid;gap:8px}.ab-row{display:flex;flex-wrap:wrap;gap:8px}" +
      ".ab-row label{display:grid;gap:2px;font-size:12px;color:var(--muted);flex:1 1 150px}.ab-row input:not([type=radio]){border:1px solid var(--line);border-radius:8px;padding:6px 8px;font:inherit;font-size:13.5px;background:var(--panel);color:var(--ink)}" +
      ".ab-chip{display:flex!important;flex:0 0 auto!important;align-items:center;gap:5px;border:1px solid var(--line);border-radius:999px;padding:4px 10px;color:var(--ink-2)!important;font-size:12.5px!important}" +
      ".ab-btn{padding:6px 12px;border:1px solid var(--blue);color:var(--blue);background:var(--panel);border-radius:8px;cursor:pointer;font-size:13.5px;justify-self:start}.ab-pri{background:var(--blue);color:#fff}";
    document.head.appendChild(s);
  }

  window.AdBudgetsPanel = {
    channels: AD_CHANNELS,
    render: function (box, o) {
      css();
      var k = o.channel.key;
      if (!STATE[k]) STATE[k] = { panel: null, err: "", msg: "", linking: false, kind: k.indexOf("meta") >= 0 ? "meta_campaign" : k === "google_lsa" ? "google_lsa" : "google_search" };
      draw(box, o);
      return load(box, o);
    }
  };
})();
