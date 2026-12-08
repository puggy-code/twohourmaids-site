/* Search & AI section at the top of Channel Control > Marketing (step 3 of bridge-os specs/seo-geo-autopilot.md; Jack 2026-11-30:
   "Yes, build step 3"). Owner: website-seo module. One place to see how the website is doing on Google and with AI assistants:
     - the website score (1,000-point scorecard) and today's SEO plan, both from the Mac's heartbeat, read through the core interface
       mac_report('seo') (migration 2590; written by bridge-os team/bos_seo_planner.heartbeat_info, no extra job);
     - the last SEO daily pull requests (same source);
     - Search Console clicks and impressions (seo_gsc_rows) and AI-assistant checks (seo_geo_checks), each with an honest empty state;
     - SEO tasks waiting for Jack (seo_tasks 'proposed'), with Approve / Not now that work exactly like Admin > Search (src/lib/seoData.ts):
       approving sets decided_by/decided_at, Not now needs a reason, and the reason is saved as an SEO standard.
   Reads go through row security (owner and managers); only the owner sees the buttons. Nothing here sends, spends or publishes.
   Encouraging colours only: gains in blue and green, nothing red (feedback: encouraging, never punishing). */
(function () {
  var S = { at: 0, loading: false, err: "", seo: null, seen: null, gsc: null, geo: null, tasks: null, open: true, busy: {} };
  var REFRESH_MS = 5 * 60 * 1000;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(n) { return Number(n || 0).toLocaleString("en-US"); }
  function ago(iso) {
    if (!iso) return "";
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (!(m >= 0)) return "";
    return m < 60 ? m + " min ago" : m < 2880 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " days ago";
  }
  function day(iso) { return iso ? new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; }

  // ------------------------------------------------------------------------------------------------------------ data
  function demoData() {
    return {
      seen: new Date().toISOString(),
      seo: {
        score: { at: "2026-11-29T21:31:30", score: 828, measured: 679, of: 1000, categories: [["Technical and speed", 107, 107, 140], ["On-page basics", 111, 120, 120],
          ["Local SEO and city pages", 62, 66, 120], ["Content quality and trust", 57, 92, 100], ["AI assistants and agents (GEO)", 52, 80, 140], ["Structured data", 66, 70, 70],
          ["Conversion: 2-click booking", 52, 76, 120], ["Ease of use and accessibility", 55, 58, 70], ["Reputation and reviews", 1, 10, 50]] },
        plan: { day: "2026-12-01", picks: [{ page: "/faq", check: "Primary keyword in the title, near the front", kind: "title", points: 4.1 }],
          ideas: [{ id: "B01", check: "Book button visible without scrolling on every page", points: 15.8, why: "scorecard says Lane B" },
            { id: "C01", check: "Answer-first opening: what, where, price and how to book", points: 10.4, why: "copy rewrite, not a Lane A element" }], skipped: 31, fresh: 7 },
        prs: [{ n: 341, title: "SEO daily 2026-11-30: /partners, /189-cleaning", state: "merged", url: "#", date: "2026-11-30" },
          { n: 333, title: "SEO daily 2026-11-29: /holiday-cleaning", state: "merged", url: "#", date: "2026-11-29" }],
      },
      gsc: [], geo: [],
      tasks: [{ id: "demo-1", kind: "draft_page", title: "New page: house cleaning in Eagan, MN", detail: "City page from the landing queue", created_at: "2026-11-30" }],
    };
  }

  function load(opts, done) {
    if (S.loading) return;
    S.loading = true;
    if (opts.demo) { var d = demoData(); S.seo = d.seo; S.seen = d.seen; S.gsc = d.gsc; S.geo = d.geo; S.tasks = d.tasks; S.loading = false; S.at = Date.now(); done(); return; }
    var sb = opts.sb, since = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    var ok = function (r) { if (r.error) throw new Error(r.error.message); return r.data || []; };
    var soft = function (p) { return p.then(ok).catch(function () { return null; }); }; // one table failing never blanks the section
    Promise.all([
      sb.rpc("mac_report", { p_key: "seo" }).then(function (r) { return r.error ? { missing: true } : r.data || []; }, function () { return { missing: true }; }),
      soft(sb.from("seo_gsc_rows").select("period_start, period_end, page, query, clicks, impressions, position, imported_at").order("period_end", { ascending: false }).limit(1000)),
      soft(sb.from("seo_geo_checks").select("query, checked_on, cited, source_domain, notes").gte("checked_on", since).order("checked_on", { ascending: false }).limit(500)),
      soft(sb.from("seo_tasks").select("id, kind, title, detail, payload, status, created_at").eq("status", "proposed").order("created_at", { ascending: false }).limit(20)),
    ]).then(function (r) {
      var hb = Array.isArray(r[0]) ? r[0][0] : null;
      S.macMissing = !!(r[0] && r[0].missing);
      S.seo = hb && hb.report ? hb.report : null; S.seen = hb ? hb.seen_at : null;
      S.gsc = r[1]; S.geo = r[2]; S.tasks = r[3]; S.err = ""; S.at = Date.now();
    }).catch(function (e) { S.err = e.message || String(e); }).then(function () { S.loading = false; done(); });
  }

  // ------------------------------------------------------------------------------------------------------------ pieces
  function card(title, body, sub) { return '<div class="sa-card"><h3>' + esc(title) + "</h3>" + (sub ? '<p class="sa-sub">' + sub + "</p>" : "") + body + "</div>"; }

  function scoreCard() {
    var s = S.seo && S.seo.score;
    if (!s) return card("Website score", S.macMissing ? '<p class="sa-empty">Shows here once database update 2590 is turned on (one step for Jack). The Mac already sends it.</p>'
      : '<p class="sa-empty">Waiting for the Mac\'s first report. It scores the site every Sunday night.</p>');
    var bars = (s.categories || []).filter(function (c) { return c[2] > 0; }).map(function (c) {
      var pct = Math.round((c[1] / c[2]) * 100);
      return '<div class="sa-bar"><span>' + esc(c[0]) + "</span><i><b style=\"width:" + pct + '%"></b></i><em>' + c[1] + "/" + c[2] + "</em></div>";
    }).join("");
    return card("Website score", '<div class="sa-big"><b>' + num(s.score) + "</b><span>/ " + num(s.of) + "</span></div>" +
      '<p class="sa-sub">Scored ' + esc(day(s.at)) + " on the " + num(s.measured) + " points we can measure today. Search Console, reviews and backlinks add the rest as they are wired in.</p>" + bars);
  }

  function planCard() {
    var p = S.seo && S.seo.plan;
    if (!p) return card("Today's SEO plan", '<p class="sa-empty">The Mac plans each morning at 8:30 for the 9:00 AM SEO run. No plan has arrived yet.</p>');
    var picks = p.picks && p.picks.length
      ? "<ol class=\"sa-list\">" + p.picks.map(function (x) { return "<li><b>" + esc(x.page) + "</b> " + esc(x.check) + ' <span class="sa-pts">' + esc(x.points) + " pts</span></li>"; }).join("") + "</ol>"
      : '<p class="sa-empty">Every page in this week\'s list was improved in the last 60 days, so the run works on ' + num(p.fresh) + " pages nobody has touched yet.</p>";
    return card("Today's SEO plan", picks, "For " + esc(day(p.day)) + ". The run makes up to 5 small changes and opens one pull request. " + num(p.skipped) + " ideas are resting (recently improved).");
  }

  function runsCard() {
    var prs = (S.seo && S.seo.prs) || [];
    if (!prs.length) return card("Daily runs", '<p class="sa-empty">No SEO daily pull requests found yet.</p>');
    return card("Daily runs", "<ul class=\"sa-list sa-prs\">" + prs.map(function (x) {
      return '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener">#' + esc(x.n) + "</a> " + esc(String(x.title).replace(/^SEO daily \d{4}-\d{2}-\d{2}:\s*/, "")) +
        ' <span class="sa-tag sa-' + esc(x.state) + '">' + esc(x.state === "merged" ? "live on the preview" : x.state === "open" ? "waiting for you" : x.state) + "</span> <small>" + esc(day(x.date)) + "</small></li>";
    }).join("") + "</ul>");
  }

  function gscCard() {
    var rows = S.gsc;
    if (rows === null) return card("Google Search", '<p class="sa-empty">Could not read Search Console rows.</p>');
    if (!rows.length) return card("Google Search", '<p class="sa-empty">No Search Console data yet. It needs your one-time Google OK (step 6 of the SEO autopilot plan); then clicks, impressions and top searches show here every day.</p>');
    var end = rows[0].period_end, cur = rows.filter(function (r) { return r.period_end === end; });
    var clicks = cur.reduce(function (a, r) { return a + (r.clicks || 0); }, 0), imps = cur.reduce(function (a, r) { return a + (r.impressions || 0); }, 0);
    var byQ = {};
    cur.forEach(function (r) { if (r.query) byQ[r.query] = (byQ[r.query] || 0) + (r.clicks || 0); });
    var top = Object.keys(byQ).sort(function (a, b) { return byQ[b] - byQ[a]; }).slice(0, 5);
    return card("Google Search", '<div class="sa-pair"><div><b>' + num(clicks) + "</b><span>clicks</span></div><div><b>" + num(imps) + "</b><span>times shown</span></div></div>" +
      (top.length ? "<ol class=\"sa-list\">" + top.map(function (q) { return "<li>" + esc(q) + ' <span class="sa-pts">' + num(byQ[q]) + "</span></li>"; }).join("") + "</ol>" : ""),
      esc(day(cur[0].period_start)) + " to " + esc(day(end)) + ". Imported " + esc(ago(cur[0].imported_at)) + ".");
  }

  function geoCard() {
    var rows = S.geo;
    if (rows === null) return card("AI assistants", '<p class="sa-empty">Could not read the AI checks.</p>');
    if (!rows.length) return card("AI assistants", '<p class="sa-empty">No AI checks yet. Step 4 of the plan asks ChatGPT, Gemini, Perplexity and Claude 25 money questions every day; the spare iPhone checks Google, Siri and the apps weekly.</p>');
    var latest = {};
    rows.forEach(function (r) { if (!latest[r.query]) latest[r.query] = r; });
    var qs = Object.keys(latest), cited = qs.filter(function (q) { return latest[q].cited; }).length;
    return card("AI assistants", '<div class="sa-pair"><div><b>' + cited + " of " + qs.length + "</b><span>questions where we are named</span></div></div>" +
      "<ul class=\"sa-list\">" + qs.slice(0, 8).map(function (q) {
        var r = latest[q];
        return "<li>" + (r.cited ? '<span class="sa-yes">named</span> ' : '<span class="sa-not">not yet</span> ') + esc(q) + (r.source_domain ? " <small>" + esc(r.source_domain) + "</small>" : "") + "</li>";
      }).join("") + "</ul>", "Last 30 days.");
  }

  function needsCard(opts) {
    var ideas = (S.seo && S.seo.plan && S.seo.plan.ideas) || [];
    var tasks = S.tasks || [];
    var h = "";
    if (tasks.length) {
      h += "<ul class=\"sa-list sa-tasks\">" + tasks.map(function (t) {
        var b = S.busy[t.id];
        return "<li><div><b>" + esc(t.title) + "</b>" + (t.detail ? "<small>" + esc(t.detail) + "</small>" : "") + "</div>" +
          (opts.canEdit ? '<div class="sa-btns"><button class="sa-ok" data-sa-ok="' + esc(t.id) + '"' + (b ? " disabled" : "") + ">Approve</button>" +
            '<button class="sa-later" data-sa-no="' + esc(t.id) + '"' + (b ? " disabled" : "") + ">Not now</button></div>" : "") + "</li>";
      }).join("") + "</ul>";
    }
    if (ideas.length) {
      h += '<p class="sa-sub">Bigger ideas from the scorecard. They change page layout or wording, so they wait for you:</p><ul class="sa-list">' +
        ideas.map(function (x) { return "<li>" + esc(x.check) + ' <span class="sa-pts">' + esc(x.points) + " pts</span></li>"; }).join("") + "</ul>";
    }
    if (!h) h = '<p class="sa-empty">Nothing is waiting for you. Nice.</p>';
    return card("Needs you", h, tasks.length ? "Approving a task lets the SEO agent draft it; every draft still passes the site's checks before it goes live." : "");
  }

  // ------------------------------------------------------------------------------------------------------------ render
  function css() {
    if (document.getElementById("sa-css")) return;
    var s = document.createElement("style");
    s.id = "sa-css";
    s.textContent = ".sa{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);box-shadow:var(--shadow);margin:0 0 16px;padding:4px 16px 14px}" +
      ".sa>summary{cursor:pointer;list-style:none;display:flex;align-items:center;gap:10px;padding:12px 0}.sa>summary::-webkit-details-marker{display:none}" +
      ".sa>summary h2{margin:0;font-size:18px}.sa-chip{background:var(--blue-soft);color:var(--blue);border-radius:99px;padding:2px 10px;font-size:12px;font-weight:600;white-space:nowrap}" +
      ".sa-when{margin-left:auto;color:var(--muted);font-size:12px}.sa-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}" +
      ".sa-card{background:var(--panel-2);border:1px solid var(--line-2);border-radius:12px;padding:12px 14px;min-width:0}.sa-card h3{margin:0 0 6px;font-size:14px}" +
      ".sa-sub,.sa-empty{color:var(--muted);font-size:12.5px;margin:4px 0 8px;line-height:1.45}.sa-empty{color:var(--ink-2)}" +
      ".sa-big b{font-size:34px;font-weight:600}.sa-big span{color:var(--muted);margin-left:4px}" +
      ".sa-bar{display:grid;grid-template-columns:minmax(0,1fr) 70px 54px;gap:8px;align-items:center;font-size:12px;margin:3px 0}" +
      ".sa-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink-2)}.sa-bar i{height:6px;background:var(--line);border-radius:6px;overflow:hidden}" +
      ".sa-bar b{display:block;height:100%;background:var(--blue)}.sa-bar em{font-style:normal;color:var(--muted);text-align:right}" +
      ".sa-list{margin:4px 0 0;padding-left:18px;font-size:13px;line-height:1.5}.sa-list li{margin:3px 0}.sa-list small{color:var(--muted);margin-left:4px}" +
      ".sa-pts{color:var(--muted);font-size:11.5px}.sa-tag{font-size:11px;border-radius:99px;padding:1px 8px;background:var(--line-2);color:var(--ink-2)}" +
      ".sa-merged{background:var(--green-soft);color:var(--green)}.sa-open{background:var(--amber-soft);color:var(--ink)}" +
      ".sa-pair{display:flex;gap:18px;margin:2px 0 6px}.sa-pair b{font-size:24px;font-weight:600;display:block}.sa-pair span{color:var(--muted);font-size:12px}" +
      ".sa-yes{color:var(--green);font-weight:600;font-size:12px}.sa-not{color:var(--muted);font-size:12px}" +
      ".sa-tasks{list-style:none;padding:0}.sa-tasks li{display:flex;justify-content:space-between;gap:10px;align-items:center;border-top:1px solid var(--line-2);padding:6px 0}" +
      ".sa-tasks small{display:block;margin:0}.sa-btns{display:flex;gap:6px;flex-shrink:0}.sa-btns button{border:1px solid var(--line);border-radius:8px;padding:5px 10px;font:inherit;font-size:12.5px;cursor:pointer;background:var(--panel)}" +
      ".sa-ok{background:var(--blue)!important;color:#fff;border-color:var(--blue)!important}.sa-btns button:disabled{opacity:.5;cursor:default}" +
      ".sa-err{color:var(--ink-2);font-size:13px}@media(max-width:520px){.sa{padding:2px 12px 12px}.sa-grid{grid-template-columns:1fr}}";
    document.head.appendChild(s);
  }

  function html(opts) {
    var s = S.seo && S.seo.score;
    var h = ['<details class="sa"' + (S.open ? " open" : "") + '><summary><h2>Search &amp; AI</h2>' +
      (s ? '<span class="sa-chip">' + num(s.score) + " / 1,000</span>" : "") +
      '<span class="sa-when">' + (S.loading && !S.at ? "Loading…" : S.seen ? "Mac report " + esc(ago(S.seen)) : "") + "</span></summary>"];
    if (S.err) h.push('<p class="sa-err">Could not load: ' + esc(S.err) + "</p>");
    h.push('<div class="sa-grid">' + scoreCard() + planCard() + needsCard(opts) + gscCard() + geoCard() + runsCard() + "</div></details>");
    return h.join("");
  }

  function draw(box, opts) {
    box.innerHTML = html(opts);
    var d = box.querySelector("details");
    d.addEventListener("toggle", function () { S.open = d.open; try { localStorage.setItem("sa-open", d.open ? "1" : "0"); } catch (e) { /* private window */ } });
    box.querySelectorAll("[data-sa-ok]").forEach(function (b) { b.addEventListener("click", function () { decide(box, opts, b.getAttribute("data-sa-ok"), true); }); });
    box.querySelectorAll("[data-sa-no]").forEach(function (b) { b.addEventListener("click", function () { decide(box, opts, b.getAttribute("data-sa-no"), false); }); });
  }

  // The same writes as Admin > Search (src/lib/seoData.ts approveTask / rejectTask).
  function decide(box, opts, id, approve) {
    if (!opts.canEdit) return;
    var reason = "";
    if (!approve) {
      reason = window.prompt("Why not now? Your reason becomes one of your SEO standards (5 characters or more).", "") || "";
      if (reason.trim().length < 5) return;
    }
    if (opts.demo) { S.tasks = S.tasks.filter(function (t) { return t.id !== id; }); draw(box, opts); return; }
    S.busy[id] = true; draw(box, opts);
    var sb = opts.sb;
    sb.auth.getUser().then(function (u) {
      var me = u && u.data && u.data.user && u.data.user.id;
      var now = new Date().toISOString();
      var upd = approve ? { status: "approved", decided_by: me, decided_at: now } : { status: "rejected", reject_reason: reason.trim(), decided_by: me, decided_at: now };
      var q = sb.from("seo_tasks").update(upd).eq("id", id).eq("status", "proposed");
      return q.select("org_id").then(function (r) {
        if (r.error) throw new Error(r.error.message);
        if (!approve && r.data && r.data[0]) return sb.from("seo_standards").insert({ org_id: r.data[0].org_id, rule: reason.trim(), source_task: id }).then(function () {});
      });
    }).then(function () { S.tasks = (S.tasks || []).filter(function (t) { return t.id !== id; }); })
      .catch(function (e) { window.alert("That did not save: " + (e.message || e)); })
      .then(function () { delete S.busy[id]; draw(box, opts); });
  }

  // Called by channels.html after it draws the Marketing tab: puts the section first in the pane.
  function render(pane, opts) {
    css();
    try { S.open = localStorage.getItem("sa-open") !== "0"; } catch (e) { /* private window */ }
    var box = document.createElement("div");
    box.className = "sa-wrap";
    pane.insertBefore(box, pane.firstChild);
    draw(box, opts);
    if (!S.at || Date.now() - S.at > REFRESH_MS) load(opts, function () { if (box.isConnected) draw(box, opts); });
  }

  window.SeoAiPanel = { render: render, _state: S, _html: html, _demo: demoData };
})();
