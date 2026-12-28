/* Field tab for Channel Control (2026-11-30, Jack: "all of the previous data ... gas stations, specific yard sign intersections, flyer routes
   ... into this one centralized web app, and then ... a similar screen on the phone app"). The phone twin is app/(app)/field-hub.tsx; both
   read the same live tables and functions, so a change made in one shows in the other on refresh. No new migration.
     field_wording + field_approve_wording(id)      (0911/0915) owner approves the offer wording; gig agreement and commission plan are
                                                    marked pending attorney, and the button says so before it approves
     field_channel_offers_week()                    (2540) this week's offers per channel, with the price rules
     set_field_channel_offer_rule(...)              (2540) owner only: the flat price per unit, and whether it is final
     marketing_tasks / marketing_routes             (0027, 0030/0031, 0351) gas stations, yard-sign spots, churches, boards, events
     flyer_route_plans                              (0523/0524/0631) the newspaper-tube flyer routes
     community_board_locations                      (0289) boards
     profiles, field_signups, field_channel_lines   1099 agents and W-2 specialists, sign-ups, pay lines
     field_agent_checklist() / field_agent_start_paperwork() / field_agent_approve()   (2611) the 1099 agent paperwork checklist, the same rows
                                                    as the phone Field hub's Onboarding (src/lib/fieldOnboarding.ts; ONB mirrors STEPS and nextAction, a test checks)
     contractors_overview() + create-staff          (one step, 2026-11-30) "Approve and make account": the owner types a starting PIN, the Field
                                                    marketer login is made from the paperwork's name and phone by the same create-staff function as
                                                    Staff > Add, then field_agent_approve. View W-9 = a 5-minute signed link (people-uploads), as on Contractors.
   Calibration: a price shown per hour at a pace. PACE and the two reference rates are the same as src/lib/fieldHub.ts (a test checks).
   Work is OFFERED, never assigned: nothing here names a person on a task. Owner writes; managers read. */
(function () {
  var PACE = { yard_signs: [3, "jack"], hiring_signs: [3, "jack"], community_boards: [4, "assumed"], packet_drops: [6, "assumed"], walk_ins: [6, "assumed"], events: [0.25, "assumed"] };
  var MIN_WAGE_CENTS = 1637, SPECIALIST_CENTS = 2137;
  var PLACE = { gas_station_sticker: "Gas stations", yard_sign: "Yard-sign spots", business_drop: "Churches and businesses", community_board: "Community boards", event: "Events", newspaper_box: "Flyer stops" };
  var S = { d: null, err: "", open: null, msg: "", link: null };
  // Onboarding checklist (2611): same columns and next step as src/lib/fieldOnboarding.ts.
  var ONB = {
    STEPS: [["link", "Paperwork link"], ["business", "Details"], ["w9", "W-9 + last 4"], ["delivery", "1099 delivery"], ["agreement", "Agreement"], ["insurance", "Insurance"], ["account", "Account"], ["approved", "Approved"]],
    stepText: function (v) {
      return v === "done" ? ["done", "fh-ok"] : v === "email" ? ["email", "fh-ok"] : v === "paper" ? ["paper", "fh-ok"] : v === "sent" ? ["sent", "fh-ok"] :
        v === "pending_attorney" ? ["pending attorney", "fh-warn"] : v === "expired" ? ["expired", "fh-warn"] : v === "optional" ? ["optional", ""] : ["to do", ""];
    },
    nextAction: function (r) {
      if (r.ready) return "ready";
      if (!r.contractor_id) return r.link === "sent" ? "resend" : "start";
      if (r.approved !== "done") return r.account === "done" || r.profile_id ? "approve" : "make_account";
      if (r.agreement !== "done") return "sign";
      return "wait";
    },
    blocker: function (r) {
      if (!r.contractor_id) return "Their paperwork is not in yet.";
      if (r.w9 !== "done") return "A W-9 and the last four digits of the tax ID must be on file first.";
      if (r.delivery !== "email" && r.delivery !== "paper") return "How their 1099 is delivered is not chosen yet.";
      return null;
    },
    LABEL: { start: "Start paperwork", resend: "New link", approve: "Approve", make_account: "Approve and make account", sign: "Agent signs in the app", ready: "Ready", wait: "Waiting" }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function usd(c, d) { return c == null ? "—" : "$" + (c / 100).toFixed(d == null ? 2 : d); }
  function hourly(key, cents) { var p = PACE[key]; return p && cents > 0 ? Math.round(cents * p[0]) : null; }
  function priceFor(key, target) { var p = PACE[key]; return p ? Math.ceil(target / p[0] / 25) * 25 : null; }
  function calib(key, cents) {
    if (!(cents > 0)) return ["No price yet", "fh-warn"];
    var h = hourly(key, cents);
    if (h == null) return ["Paid at the route rate", ""];
    if (h < MIN_WAGE_CENTS) return ["Below the $16.37 city minimum an hour", "fh-warn"];
    if (h < SPECIALIST_CENTS) return ["Between minimum and $21.37", ""];
    return ["At or above $21.37 an hour", "fh-ok"];
  }
  function mapLink(lat, lng) { return lat == null || lng == null ? "" : ' <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + lat.toFixed(6) + "," + lng.toFixed(6) + '">map</a>'; }

  function load(sb) {
    var since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    function q(p) { return p.then(function (r) { return r.error ? { error: r.error.message, data: null } : { data: r.data }; }, function (e) { return { error: String(e), data: null }; }); }
    return Promise.all([
      q(sb.from("field_wording").select("id,key,status,version,title,body_en").order("key")),
      q(sb.rpc("field_channel_offers_week")),
      q(sb.from("marketing_tasks").select("id,type,label,target_lat,target_lng,lat,lng,completed_at,route:marketing_routes(name,status)").neq("type", "sign_inspection").limit(5000)),
      q(sb.from("flyer_route_plans").select("route_code,city,neighborhood,estimated_stops,status,center_lat,center_lng,summary_line").order("priority_rank")),
      q(sb.from("community_board_locations").select("name,address,zip,kind,lat,lng,permission_status,cards_up")),
      q(sb.from("profiles").select("id,full_name,role,worker_type,is_active").in("role", ["field_marketer", "field_specialist"])),
      q(sb.from("field_signups").select("full_name,zip,availability,has_car,status,created_at").order("created_at", { ascending: false }).limit(50)),
      q(sb.from("field_channel_lines").select("channel_key,amount_cents,units,state,earned_on").gte("earned_on", since)),
      q(sb.rpc("field_agent_checklist")),
      q(sb.rpc("field_trial_scorecard"))
    ]).then(function (r) {
      return { wording: r[0], week: r[1], tasks: r[2], flyers: r[3], boards: r[4], people: r[5], signups: r[6], lines: r[7], onb: r[8], score: r[9] };
    });
  }

  function decisions(d, canEdit) {
    var h = ['<section class="fh-sec"><h3>Decisions for Jack</h3>'];
    var w = (d.wording.data || []);
    if (d.wording.error) h.push('<p class="fh-sub">Wording not readable: ' + esc(d.wording.error) + "</p>");
    h.push('<table class="fh-t"><tr><th>Wording</th><th>Status</th><th></th></tr>');
    w.forEach(function (r) {
      var attorney = /pending attorney|attorney to complete|counsel/i.test(r.body_en || "");
      h.push("<tr><td><b>" + esc(r.title || r.key) + '</b><div class="fh-sub">' + esc((r.body_en || "").slice(0, 220)) + "</div></td><td>" +
        (r.status === "approved" ? '<span class="fh-pill fh-ok">approved</span>' : '<span class="fh-pill fh-warn">' + (attorney ? "pending attorney" : "pending") + "</span>") +
        "</td><td>" + (canEdit && r.status !== "approved" ? '<button class="fh-btn" data-approve="' + esc(r.id) + '" data-attorney="' + (attorney ? 1 : 0) + '" data-name="' + esc(r.title || r.key) + '">Approve</button>' : "") + "</td></tr>");
    });
    h.push("</table>");
    var rules = (d.week.data || []);
    if (d.week.error) h.push('<p class="fh-sub">Offer prices not readable: ' + esc(d.week.error) + "</p>");
    h.push('<h4>Prices: one flat price per unit, set by you</h4><table class="fh-t"><tr><th>Channel</th><th>Price a unit</th><th>Pace</th><th>Per hour</th><th>Calibration</th><th>Reaches $16.37 / $21.37 at</th><th>Final</th></tr>');
    rules.forEach(function (r) {
      if (r.mode !== "generate") { h.push("<tr><td>" + esc(r.name) + '</td><td colspan="6" class="fh-sub">Paid at each route\'s own rate (set on the route).</td></tr>'); return; }
      var p = PACE[r.key], c = calib(r.key, r.unit_price_cents);
      h.push("<tr><td>" + esc(r.name) + "</td><td>" + (canEdit ? '$<input class="fh-in" data-price="' + esc(r.key) + '" value="' + (r.unit_price_cents != null ? (r.unit_price_cents / 100).toFixed(2) : "") + '">' : usd(r.unit_price_cents)) + "</td><td>" +
        (p ? (p[0] >= 1 ? p[0] + "/hr" : "1 per " + Math.round(1 / p[0]) + " hr") + " (" + (p[1] === "jack" ? "your target" : "assumed") + ")" : "—") + '</td><td class="fh-r">' + usd(hourly(r.key, r.unit_price_cents)) +
        '</td><td><span class="fh-pill ' + c[1] + '">' + esc(c[0]) + "</span></td><td>" + usd(priceFor(r.key, MIN_WAGE_CENTS)) + " / " + usd(priceFor(r.key, SPECIALIST_CENTS)) + "</td><td>" +
        (canEdit ? '<input type="checkbox" data-final="' + esc(r.key) + '"' + (r.price_is_draft ? "" : " checked") + ">" : (r.price_is_draft ? "draft" : "final")) + "</td></tr>");
    });
    h.push("</table>");
    if (canEdit) h.push('<p><button class="fh-btn" id="fh-save">Save prices</button> <span class="fh-sub" id="fh-msg">' + esc(S.msg) + "</span></p>");
    h.push('<p class="fh-sub">Per hour = price × pace. Yard and hiring signs use your 3-an-hour target (FIELD-PAY-TIERS.md); the other paces are assumptions. 1099 agents use their own car and time, so this is a reference, not wage law. Offers stop at the weekly budget.</p></section>');
    return h.join("");
  }

  function places(d) {
    var tasks = d.tasks.data || [], flyers = d.flyers.data || [], boards = d.boards.data || [];
    var by = {};
    tasks.forEach(function (t) { (by[t.type] = by[t.type] || []).push(t); });
    var tiles = [];
    Object.keys(PLACE).forEach(function (k) { if (by[k] && by[k].length) tiles.push({ k: k, label: PLACE[k], n: by[k].length, done: by[k].filter(function (t) { return t.completed_at; }).length }); });
    tiles.push({ k: "_flyer", label: "Newspaper-tube flyer routes", n: flyers.length, done: flyers.filter(function (f) { return f.status === "done" || f.status === "completed"; }).length });
    tiles.push({ k: "_boards", label: "Community board locations", n: boards.length, done: boards.filter(function (b) { return (b.cards_up || 0) > 0; }).length });
    var h = ['<section class="fh-sec"><h3>Where the team works</h3><div class="fh-tiles">'];
    tiles.forEach(function (t) { h.push('<button class="fh-tile' + (S.open === t.k ? " is-on" : "") + '" data-open="' + t.k + '"><b>' + t.n.toLocaleString("en-US") + "</b>" + esc(t.label) + '<span class="fh-sub">' + t.done + " done</span></button>"); });
    h.push("</div>");
    [d.tasks, d.flyers, d.boards].forEach(function (x) { if (x.error) h.push('<p class="fh-sub">Not readable: ' + esc(x.error) + "</p>"); });
    if (S.open) {
      h.push('<div class="fh-list"><table class="fh-t">');
      if (S.open === "_flyer") {
        h.push("<tr><th>Route</th><th>City</th><th>Stops</th><th>Status</th></tr>");
        flyers.forEach(function (f) { h.push("<tr><td>" + esc(f.route_code) + '<div class="fh-sub">' + esc(f.summary_line || f.neighborhood || "") + "</div></td><td>" + esc(f.city) + '</td><td class="fh-r">' + (f.estimated_stops || 0) + "</td><td>" + esc(f.status) + mapLink(f.center_lat, f.center_lng) + "</td></tr>"); });
      } else if (S.open === "_boards") {
        h.push("<tr><th>Board</th><th>ZIP</th><th>Permission</th><th>Cards up</th></tr>");
        if (!boards.length) h.push('<tr><td colspan="4" class="fh-sub">No boards entered yet (Marketing › Community boards in the app).</td></tr>');
        boards.forEach(function (b) { h.push("<tr><td>" + esc(b.name) + '<div class="fh-sub">' + esc(b.address || "") + "</div></td><td>" + esc(b.zip) + "</td><td>" + esc(b.permission_status) + mapLink(b.lat, b.lng) + '</td><td class="fh-r">' + (b.cards_up || 0) + "</td></tr>"); });
      } else {
        h.push("<tr><th>Place</th><th>Route</th><th>Done</th></tr>");
        (by[S.open] || []).forEach(function (t) {
          var lat = t.target_lat != null ? t.target_lat : t.lat, lng = t.target_lng != null ? t.target_lng : t.lng;
          h.push("<tr><td>" + esc(t.label) + mapLink(lat, lng) + "</td><td>" + esc(t.route ? t.route.name : "") + '<div class="fh-sub">' + esc(t.route ? t.route.status : "") + "</div></td><td>" + (t.completed_at ? esc(String(t.completed_at).slice(0, 10)) : "") + "</td></tr>");
        });
      }
      h.push("</table></div>");
    }
    h.push("</section>");
    return h.join("");
  }

  function people(d, opts) {
    var ppl = d.people.data || [], su = d.signups.data || [], lines = d.lines.data || [];
    var gig = ppl.filter(function (p) { return p.worker_type === "1099" || p.role === "field_marketer"; }), w2 = ppl.filter(function (p) { return p.role === "field_specialist"; });
    var paid = lines.filter(function (l) { return l.state !== "void"; }).reduce(function (n, l) { return n + (l.amount_cents || 0); }, 0);
    var held = lines.filter(function (l) { return l.state === "held"; }).length;
    var h = ['<section class="fh-sec"><h3>People and pay</h3><div class="fh-tiles">',
      '<div class="fh-tile"><b>' + gig.filter(function (p) { return p.is_active; }).length + "</b>1099 field agents (offers)</div>",
      '<div class="fh-tile"><b>' + w2.filter(function (p) { return p.is_active; }).length + "</b>W-2 field specialists</div>",
      '<div class="fh-tile"><b>' + su.filter(function (s) { return s.status !== "hired" && s.status !== "declined"; }).length + "</b>Sign-ups waiting</div>",
      '<div class="fh-tile"><b>' + usd(paid, 0) + "</b>Pay lines, 30 days" + (held ? '<span class="fh-sub">' + held + " held for a look</span>" : "") + "</div></div>"];
    if (ppl.length) {
      h.push('<table class="fh-t"><tr><th>Name</th><th>Role</th><th>Active</th></tr>');
      ppl.forEach(function (p) { h.push("<tr><td>" + esc(p.full_name) + "</td><td>" + (p.role === "field_specialist" ? "W-2 specialist" : "1099 agent (offers)") + "</td><td>" + (p.is_active ? "yes" : "no") + "</td></tr>"); });
      h.push("</table>");
    }
    if (su.length) {
      h.push('<h4>Sign-ups (web/join.html)</h4><table class="fh-t"><tr><th>Name</th><th>ZIP</th><th>Car</th><th>Status</th></tr>');
      su.forEach(function (s) { h.push("<tr><td>" + esc(s.full_name) + "</td><td>" + esc(s.zip) + "</td><td>" + (s.has_car ? "yes" : "no") + "</td><td>" + esc(s.status) + "</td></tr>"); });
      h.push("</table>");
    }
    h.push(onboarding(d, opts));
    h.push('<p class="fh-sub">A 1099 agent comes from a sign-up: start the paperwork here or in the app (Field hub › Onboarding), hand the link over yourself, then tap Approve and make account (the owner; it makes their Field marketer login from the paperwork and approves). Making the login in Staff › Add and then tapping Approve still works. They see offers on their Offers screen and take or pass; there is no schedule, quota or tracking. A W-2 specialist goes through the employee journey.</p></section>');
    return h.join("");
  }

  function onboarding(d, opts) {
    var c = d.onb.data, h = ['<h4>Onboarding (1099 agents)</h4>'];
    if (d.onb.error || !c) { h.push('<p class="fh-sub">Checklist not readable yet' + (d.onb.error ? ": " + esc(d.onb.error) : "") + "</p>"); return h.join(""); }
    var rows = c.agents || [];
    h.push('<p class="fh-sub">' + rows.length + " on the way in · " + rows.filter(function (r) { return r.ready; }).length + " ready · paperwork gate <b>" + (c.gate_live ? "ON" : "OFF") + "</b>. " +
      (c.agreement_approved_version ? "Agreement v" + c.agreement_approved_version + " is approved." : "The agreement is pending the attorney, so nobody can sign it yet.") + " While the gate is OFF, offers can be taken as today.</p>");
    if (S.link) h.push('<div class="fh-sec" style="background:#eef4fc"><b>Paperwork link for ' + esc(S.link.name) + '</b> (shown once; hand it over yourself):<div><input class="fh-in" style="width:100%" readonly value="' + esc(S.link.link) + '"></div><div class="fh-sub">' + esc(S.link.note) + "</div></div>");
    if (!rows.length) { h.push('<p class="fh-sub">Nobody on the way in.</p>'); return h.join(""); }
    h.push('<div class="fh-list"><table class="fh-t"><tr><th>Agent</th>');
    ONB.STEPS.forEach(function (s) { h.push("<th>" + esc(s[1]) + "</th>"); });
    h.push("<th>Ready</th><th></th></tr>");
    rows.forEach(function (r) {
      var next = ONB.nextAction(r);
      h.push("<tr><td><b>" + esc(r.name) + '</b><div class="fh-sub">' + esc(r.zip || "") + "</div></td>");
      ONB.STEPS.forEach(function (s) {
        var t = ONB.stepText(r[s[0]]);
        h.push('<td><span class="fh-pill ' + t[1] + '">' + esc(t[0]) + "</span>" + (s[0] === "w9" && r.tin_last4 ? '<div class="fh-sub">··' + esc(r.tin_last4) + "</div>" : "") + "</td>");
      });
      h.push("<td>" + (r.ready ? '<span class="fh-pill fh-ok">ready</span>' : '<span class="fh-pill fh-warn">not yet</span>') + "</td><td>");
      if (c.manager && (next === "start" || next === "resend")) h.push('<button class="fh-btn" data-onb-start="' + esc(r.key) + '">' + esc(ONB.LABEL[next]) + "</button>");
      else if (c.manager && next === "approve") h.push('<button class="fh-btn" data-onb-approve="' + esc(r.key) + '">' + esc(ONB.LABEL[next]) + "</button>");
      else if (c.manager && next === "make_account") {
        var why = ONB.blocker(r);
        if (why) h.push('<span class="fh-sub">' + esc(why) + "</span>");
        else if (!opts.canEdit) h.push('<span class="fh-sub">The owner taps Approve and make account (only the owner adds a Field marketer login).</span>');
        else h.push('<input class="fh-in" inputmode="numeric" maxlength="4" placeholder="PIN" aria-label="Starting PIN for ' + esc(r.name) + '" data-onb-pin="' + esc(r.key) + '"> <button class="fh-btn" data-onb-make="' + esc(r.key) + '">' + esc(ONB.LABEL[next]) +
          '</button><div class="fh-sub">Starting PIN you hand over, as in Staff › Add. Or make the login there and come back to Approve.</div>');
      }
      else h.push('<span class="fh-sub">' + esc(ONB.LABEL[next]) + "</span>");
      if (c.manager && r.contractor_id && r.w9 === "done") h.push('<div><a href="#" class="fh-sub" data-onb-w9="' + esc(r.key) + '">View W-9</a></div>');
      h.push("</td></tr>");
    });
    h.push("</table></div>");
    return h.join("");
  }

  // 4479: what each kind of task really takes and brings in, per person, last 30 days. Read only.
  function scorecard(score) {
    var rows = (score && score.data) || [], h = ['<section class="fh-sec"><h3>Scorecard, last 30 days</h3>'];
    if (score && score.error) return h.join("") + '<p class="fh-sub">Not readable: ' + esc(score.error) + "</p></section>";
    if (!rows.length) return h.join("") + '<p class="fh-sub">Nobody has taken a task yet. Time, pay and scans show here after the first one.</p></section>';
    h.push('<div style="overflow-x:auto"><table class="fh-t"><tr><th>Name</th><th>Task</th><th class="fh-r">Routes finished</th><th class="fh-r">Stops done</th><th class="fh-r">Minutes a stop</th><th class="fh-r">Pay</th><th class="fh-r">Comes to</th><th class="fh-r">Stops to look at</th><th class="fh-r">Not paid</th><th class="fh-r">Scans*</th><th class="fh-r">Bookings*</th></tr>');
    rows.forEach(function (r) {
      var k = String(r.channel_key || "").replace(/_/g, " ");
      h.push("<tr><td>" + esc(r.person) + "</td><td>" + esc(k.charAt(0).toUpperCase() + k.slice(1)) + '</td><td class="fh-r">' + r.routes_done + " of " + r.routes_taken + '</td><td class="fh-r">' + r.stops_done + " of " + r.stops_total +
        '</td><td class="fh-r">' + (r.minutes_per_stop == null ? "—" : r.minutes_per_stop) + '</td><td class="fh-r">' + usd(r.pay_cents) + '</td><td class="fh-r">' + (r.pay_per_hour_cents == null ? "—" : usd(r.pay_per_hour_cents) + " an hour") +
        '</td><td class="fh-r">' + r.held + '</td><td class="fh-r">' + r.refused + '</td><td class="fh-r">' + r.scans + '</td><td class="fh-r">' + r.bookings + "</td></tr>");
    });
    h.push('</table></div><p class="fh-sub">Minutes a stop is the usual time from one stop to the next, driving included; breaks over an hour are left out. *Scans and bookings count everyone doing that kind of task, plus any test scans.</p></section>');
    return h.join("");
  }

  function render(pane, opts) {
    if (S.err) { pane.innerHTML = '<p class="fh-sub">Could not load the Field hub: ' + esc(S.err) + "</p>"; return; }
    if (!S.d) { pane.innerHTML = '<p class="fh-sub">Loading the field team…</p>'; return; }
    pane.innerHTML = '<div class="fh"><p class="fh-sub">The same live data as the Field hub in the app. Work is offered, never assigned.</p>' +
      decisions(S.d, opts.canEdit) + places(S.d) + scorecard(S.d.score) + people(S.d, opts) + "</div>";
    pane.querySelectorAll("[data-open]").forEach(function (b) { b.onclick = function () { var k = b.getAttribute("data-open"); S.open = S.open === k ? null : k; render(pane, opts); }; });
    pane.querySelectorAll("[data-approve]").forEach(function (b) {
      b.onclick = function () {
        var att = b.getAttribute("data-attorney") === "1", nm = b.getAttribute("data-name");
        if (!window.confirm(att ? nm + " is marked PENDING ATTORNEY. Approve it anyway, as the owner?" : "Approve " + nm + "? Offers will show their prices.")) return;
        opts.sb.rpc("field_approve_wording", { p_id: b.getAttribute("data-approve") }).then(function (r) { S.msg = r.error ? "Not approved: " + r.error.message : "Approved."; refresh(pane, opts); });
      };
    });
    function onbRow(key) { return ((S.d.onb.data || {}).agents || []).filter(function (r) { return r.key === key; })[0]; }
    pane.querySelectorAll("[data-onb-start]").forEach(function (b) {
      b.onclick = function () {
        var r = onbRow(b.getAttribute("data-onb-start")); if (!r) return;
        if (!window.confirm((r.link === "sent" ? "Make a new paperwork link for " : "Start paperwork for ") + r.name + "? The link is shown once; a new link cancels the old one. You hand it over yourself.")) return;
        opts.sb.rpc("field_agent_start_paperwork", r.signup_id ? { p_signup: r.signup_id } : { p_profile: r.profile_id }).then(function (x) {
          if (x.error) { S.msg = "Not started: " + x.error.message; S.link = null; } else { S.link = { name: r.name, link: x.data.link, note: x.data.note }; S.msg = ""; }
          refresh(pane, opts);
        });
      };
    });
    pane.querySelectorAll("[data-onb-approve]").forEach(function (b) {
      b.onclick = function () {
        var r = onbRow(b.getAttribute("data-onb-approve")); if (!r || !r.contractor_id) return;
        if (!window.confirm("Approve " + r.name + "? This links their Field marketer account (same phone) and approves the paperwork. They are Ready once the agreement is signed.")) return;
        opts.sb.rpc("field_agent_approve", { p_contractor: r.contractor_id }).then(function (x) { if (x.error) window.alert("Not approved: " + x.error.message); refresh(pane, opts); });
      };
    });
    function paperwork(id) {
      return opts.sb.rpc("contractors_overview", { p_year: null }).then(function (x) {
        if (x.error) throw x.error;
        var c = ((x.data || {}).contractors || []).filter(function (k) { return k.id === id; })[0];
        if (!c) throw new Error("Field agent paperwork not found.");
        return c;
      });
    }
    pane.querySelectorAll("[data-onb-w9]").forEach(function (a) {
      a.onclick = function (ev) {
        ev.preventDefault();
        var r = onbRow(a.getAttribute("data-onb-w9")); if (!r || !r.contractor_id) return;
        var win = window.open("", "_blank"); // opened on the click so a popup blocker allows it; filled once the 5-minute link is made
        paperwork(r.contractor_id).then(function (c) {
          if (!c.w9_path) throw new Error("No W-9 file on their paperwork.");
          return opts.sb.storage.from("people-uploads").createSignedUrl(c.w9_path, 300);
        }).then(function (x) {
          if (x.error || !x.data) throw x.error || new Error("Could not open that file.");
          if (win) win.location = x.data.signedUrl; else window.location.assign(x.data.signedUrl);
        }).catch(function (e) { if (win) win.close(); window.alert("Could not open the W-9: " + (e && e.message ? e.message : e)); });
      };
    });
    pane.querySelectorAll("[data-onb-make]").forEach(function (b) {
      b.onclick = function () {
        var key = b.getAttribute("data-onb-make"), r = onbRow(key); if (!r || !r.contractor_id) return;
        var why = ONB.blocker(r); if (why) { window.alert(why); return; }
        var inp = pane.querySelector('[data-onb-pin="' + key.replace(/"/g, "") + '"]'), pin = String(inp ? inp.value : "").replace(/\D/g, "");
        if (!/^\d{4}$/.test(pin)) { window.alert("Type a 4-digit starting PIN to hand over."); return; }
        if (!window.confirm("Approve " + r.name + " and make their account? This makes a Field marketer (1099) login with the name and phone from their paperwork and starting PIN " + pin + ", then approves. Hand the PIN over yourself; nothing is texted.")) return;
        b.disabled = true;
        paperwork(r.contractor_id).then(function (c) {
          // The same function and body as Staff > Add (src/lib/staff.ts createStaff); it refuses anyone but the owner for this role.
          return opts.sb.functions.invoke("create-staff", { body: { full_name: String(c.contact_name || c.business_name || "").trim(), phone: String(c.phone || "").replace(/\D/g, ""), pin: pin, role: "field_marketer" } });
        }).then(function (x) {
          if (x.error) return Promise.resolve(x.error.context && x.error.context.json ? x.error.context.json() : null).catch(function () { return null; }).then(function (j) { throw new Error(j && j.error ? j.error : x.error.message); });
          if (x.data && x.data.error) throw new Error(x.data.error);
          return opts.sb.rpc("field_agent_approve", { p_contractor: r.contractor_id, p_profile: x.data.profile_id }).then(function (y) {
            if (y.error) throw new Error("Their login was made, but approval did not go through: " + y.error.message + ". Tap Approve once that is fixed.");
            window.alert(r.name + " approved. They sign in with their phone and PIN " + pin + " (hand it over yourself); they are Ready once the agreement is signed.");
          });
        }).catch(function (e) { window.alert("Not done: " + (e && e.message ? e.message : e)); }).then(function () { refresh(pane, opts); });
      };
    });
    var save = pane.querySelector("#fh-save");
    if (save) save.onclick = function () {
      var jobs = [];
      pane.querySelectorAll("[data-price]").forEach(function (inp) {
        var key = inp.getAttribute("data-price"), v = String(inp.value || "").replace(/[$,\s]/g, ""), fin = pane.querySelector('[data-final="' + key + '"]');
        var row = (S.d.week.data || []).filter(function (r) { return r.key === key; })[0] || {};
        var cents = v === "" ? null : Math.round(Number(v) * 100);
        if (cents != null && !(cents >= 0 && cents <= 100000)) return;
        var isFinal = !!(fin && fin.checked);
        if (cents === row.unit_price_cents && isFinal === !row.price_is_draft) return;
        jobs.push(opts.sb.rpc("set_field_channel_offer_rule", { p_key: key, p_unit_price_cents: cents, p_price_final: isFinal }));
      });
      if (!jobs.length) { S.msg = "Nothing changed."; render(pane, opts); return; }
      S.msg = "Saving…"; render(pane, opts);
      Promise.all(jobs).then(function (rs) { var bad = rs.filter(function (r) { return r.error; }); S.msg = bad.length ? "Not saved: " + bad[0].error.message : "Saved " + rs.length + " price" + (rs.length === 1 ? "" : "s") + "."; refresh(pane, opts); });
    };
  }

  function refresh(pane, opts) { load(opts.sb).then(function (d) { S.d = d; S.err = ""; render(pane, opts); }, function (e) { S.err = String(e); render(pane, opts); }); }

  function css() {
    if (document.getElementById("fh-css")) return;
    var s = document.createElement("style"); s.id = "fh-css";
    s.textContent = ".fh-sec{background:#fff;border:1px solid #e3e7ee;border-radius:12px;margin:10px 0;padding:8px 14px 12px}.fh-sec h3{font-size:16px;margin:8px 0}.fh-sec h4{font-size:14px;margin:14px 0 6px}" +
      ".fh-sub{color:#5E6776;font-size:12.5px}.fh-t{border-collapse:collapse;width:100%;font-size:13.5px}.fh-t th,.fh-t td{text-align:left;padding:6px;border-bottom:1px solid #f1f3f6;vertical-align:top}.fh-t th{color:#5E6776;font-size:12px}" +
      ".fh-r{text-align:right!important;font-variant-numeric:tabular-nums}.fh-pill{border-radius:999px;padding:1px 8px;font-weight:700;font-size:12px;background:#eef2f8;color:#2b3a55;white-space:nowrap}.fh-warn{background:#fde9dc;color:#a2470d}.fh-ok{background:#e3f4ea;color:#1e7a46}" +
      ".fh-btn{padding:6px 12px;border:1px solid #004AAD;color:#fff;background:#004AAD;border-radius:8px;cursor:pointer;font:inherit;font-size:13px}.fh-in{width:72px;border:1px solid #d5ddea;border-radius:8px;padding:4px 6px;font:inherit}" +
      ".fh-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin:6px 0}.fh-tile{display:block;text-align:left;border:1px solid #e3e7ee;background:#fff;border-radius:10px;padding:10px;font:inherit;font-size:13px;cursor:pointer}" +
      ".fh-tile b{display:block;font-size:22px}.fh-tile.is-on{border-color:#004AAD;background:#eef4fc}.fh-tile .fh-sub{display:block}.fh-list{max-height:460px;overflow:auto;border:1px solid #f1f3f6;border-radius:8px}" +
      "@media(max-width:700px){.fh-t{font-size:12.5px}}";
    document.head.appendChild(s);
  }

  window.FieldTab = {
    // exposed for the test: the calibration must match src/lib/fieldHub.ts
    _calc: { PACE: PACE, MIN_WAGE_CENTS: MIN_WAGE_CENTS, SPECIALIST_CENTS: SPECIALIST_CENTS, hourly: hourly, priceFor: priceFor },
    // exposed for the test: the onboarding checklist must match src/lib/fieldOnboarding.ts
    _onb: ONB,
    _scorecard: scorecard,
    render: function (pane, opts) {
      css();
      if (opts.demo) { pane.innerHTML = '<p class="fh-sub">The Field hub reads live data; it has no demo.</p>'; return; }
      render(pane, opts);
      refresh(pane, opts);
    }
  };
})();
