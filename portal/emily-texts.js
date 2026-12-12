/*
  EMILY TEXTS (Jack 2026-11-25): Emily's text sequences, editable by the owner, on Channel Control (channels.html > Emily texts).
    "place a section in the app that hard codes emily's response tree for me so i can move it around as I please ...
     i want to be able to write in her responses and decide the specific exact sequence she texts."
  - a tree of each sequence: main texts in order, add-on lines and auto-replies indented under their parent
  - drag (or the arrows) to reorder; click a step to edit its words, timing and reply rules; add a step; remove = archive
  - live character count (300 max), a preview with sample data, the copy rules, every past version (restore any)
  - the master switch is SHOWN, never a control here: "All Emily sequence sends: OFF" until Jack turns it on (no function changes it)
  Storage: emily_sequences / emily_sequence_steps / emily_sequence_settings (migration 2070, append-only versions), owner only.
  Writes go through emily_step_save / emily_step_archive / emily_sequence_reorder. ?demo=1 runs on the seed in this browser only.
  The copy rules here mirror supabase/functions/_shared/emilySequence.ts (a test keeps them equal).
*/
(function (root) {
  "use strict";
  var MAX = 300, STOP_LINE = "Reply STOP to opt out", PLAIN_STOP_LINE = "If you'd rather not get these, just text me stop.", STOP_RE = /\b(text|reply)\s+(me\s+)?stop\b/i;
  var SAMPLE = { first_name: "Sarah", day: "Friday", date: "Dec 5", window: "9-10 AM", address: "4521 Abbott Ave S", total: "$222.39",
    booking_link: "thm.co/b/7Kq2", video_b_link: "thm.co/v/b", requests_link: "thm.co/r/7Kq2", video_c_link: "thm.co/v/c",
    team_names: "Maria and Hadhabia", eta: "20", report_link: "thm.co/p/7Kq2", review_link: "thm.co/review", code: "SARAH33",
    share_link: "thm.co/s/SARAH33", name1: "Ann", name2: "Ben", name3: "Cal", book_link: "twohourmaids.com/book", addon_line: "an extra half hour ($40)" };
  var TRIGGERS = { booking: "After booking", visit: "Before/at the visit", on_the_way: "Crew taps On the way", finish: "After the clean", reply: "When they reply", previous_step: "With its parent text" };
  var KINDS = { text: "Text", review_ask: "Review ask (everyone)", append: "Added line", auto_reply: "Auto-reply" };
  var WHEN = { stop: "They reply STOP", problem: "They report a problem", reply: "They reply anything", contains: "Reply contains…", no_reply: "No reply after…" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // ---------------------------------------------------------------- pure (mirrors _shared/emilySequence.ts)
  function lint(body, first) {
    var out = [];
    if (/two\s+maids/i.test(body)) out.push('Never "two maids". Say "two pros" or "the team".');
    if (/guarantee/i.test(body)) out.push('Never "guarantee". Use "we\'ll make it right".');
    if (/\b(i\s*am|i'm)\s+(a\s+)?(real\s+)?(human|person)\b|\bnot\s+a\s+(bot|robot)\b/i.test(body)) out.push("Emily is an AI assistant and never says she is a person.");
    if (body.length > MAX) out.push("Over " + MAX + " characters (" + body.length + ").");
    if (first && !STOP_RE.test(body)) out.push('The first text must say how to stop texts, like "' + PLAIN_STOP_LINE + '"');
    return out;
  }
  function render(body, data) {
    return String(body).replace(/\{([a-z0-9_]+)\}/g, function (m, k) { return data[k] != null ? data[k] : m; }).replace(/\s+/g, " ").trim();
  }
  function current(rows, withArchived) {
    return rows.filter(function (r) { return r.is_current && (withArchived || !r.archived); })
      .sort(function (a, b) { return a.position - b.position || String(a.step_key).localeCompare(String(b.step_key), "en", { numeric: true }); });
  }
  function mainLine(rows) { return current(rows).filter(function (r) { return !r.parent_key && (r.kind === "text" || r.kind === "review_ask"); }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? "" : d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); }
  function offsetWords(m) {
    if (!m) return "0 min";
    var s = m < 0 ? "-" : "+", a = Math.abs(m), d = Math.floor(a / 1440), h = Math.floor((a % 1440) / 60), mi = a % 60;
    return s + [d ? d + " d" : "", h ? h + " h" : "", mi ? mi + " min" : ""].filter(Boolean).join(" ");
  }

  // ---------------------------------------------------------------- data (live through RLS + owner-only functions, or demo in memory)
  function liveData(sb) {
    function ok(r) { if (r.error) throw r.error; return r.data; }
    return {
      load: function () {
        return Promise.all([
          sb.from("emily_sequences").select("id, key, name, description, position, archived_at").is("archived_at", null).order("position").then(ok),
          sb.from("emily_sequence_steps").select("*").order("version", { ascending: false }).limit(5000).then(ok),
          sb.from("emily_sequence_settings").select("sends_on, review_credit_on, quiet_start, quiet_end, timezone").maybeSingle().then(ok),
        ]);
      },
      save: function (seqId, key, patch) { return sb.rpc("emily_step_save", { p_sequence_id: seqId, p_step_key: key, p_step: patch }).then(ok); },
      archive: function (seqId, key) { return sb.rpc("emily_step_archive", { p_sequence_id: seqId, p_step_key: key }).then(ok); },
      reorder: function (seqId, keys) { return sb.rpc("emily_sequence_reorder", { p_sequence_id: seqId, p_keys: keys }).then(ok); },
    };
  }
  function demoData(seed) {
    var seq = { id: "demo-seq", key: "new_customer", name: "New customer: first visit", position: 1 };
    var t0 = new Date(Date.now() - 864e5).toISOString();
    var rows = seed.map(function (s, i) { return Object.assign({ id: "d" + i, sequence_id: seq.id, version: 1, is_current: true, enabled: false, archived: false, created_at: t0 }, s); });
    var n = rows.length;
    function save(seqId, key, patch) {
      var old = key && rows.filter(function (r) { return r.step_key === key && r.is_current; })[0];
      if (key && !old) return Promise.reject(new Error("no such step"));
      var max = key ? Math.max.apply(null, rows.filter(function (r) { return r.step_key === key; }).map(function (r) { return r.version; })) : 0;
      var nk = key || patch.step_key || "s" + (++n);
      var pos = old ? old.position : current(rows, true).reduce(function (m, r) { return Math.max(m, r.position); }, 0) + 1;
      var base = old ? Object.assign({}, old) : { kind: "text", trigger_event: "previous_step", offset_minutes: 0, at_local_time: null, branches: [], switch_key: null, parent_key: null, enabled: false, archived: false, note: null };
      if (old) old.is_current = false;
      var row = Object.assign(base, patch, { id: "d" + (++n), sequence_id: seqId, step_key: nk, version: max + 1, is_current: true, position: patch.position != null ? patch.position : pos, created_at: new Date().toISOString() });
      if (lint(row.body || "").some(function (x) { return !/first text/.test(x); })) { if (old) old.is_current = true; return Promise.reject(new Error("Copy rule: " + lint(row.body)[0])); }
      rows.push(row);
      return Promise.resolve(row.id);
    }
    return {
      load: function () { return Promise.resolve([[seq], rows.slice(), { sends_on: false, review_credit_on: false, quiet_start: "20:00", quiet_end: "08:00", timezone: "America/Chicago" }]); },
      save: save,
      archive: function (seqId, key) { return save(seqId, key, { archived: true, enabled: false }); },
      reorder: function (seqId, keys) {
        keys.forEach(function (k, i) { var c = rows.filter(function (r) { return r.step_key === k && r.is_current; })[0]; if (c && c.position !== i + 1) save(seqId, k, { position: i + 1 }); });
        return Promise.resolve(keys.length);
      },
    };
  }

  // ---------------------------------------------------------------- view
  var CSS = "" +
    ".et-off{display:flex;align-items:center;gap:14px;padding:16px 20px;border-radius:16px;background:var(--navy);color:#fff;margin-bottom:12px}" +
    ".et-off b{font-family:'Inter Tight',Inter,sans-serif;font-size:22px;letter-spacing:-.02em}.et-off .pill{background:#fff;color:var(--navy);border-radius:999px;padding:4px 14px;font-weight:800;font-size:15px}" +
    ".et-off.is-on .pill{background:var(--yellow)}.et-off small{display:block;opacity:.8;font-size:13px}" +
    ".et-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:12px;align-items:start}@media(max-width:900px){.et-grid{grid-template-columns:1fr}}" +
    ".et-list{list-style:none;margin:0;padding:8px}.et-item{display:flex;gap:10px;align-items:flex-start;padding:10px 10px;border-radius:12px;border:1px solid transparent;cursor:pointer;background:var(--panel)}" +
    ".et-item:hover{background:var(--panel-2)}.et-item.is-sel{border-color:var(--blue);background:var(--blue-soft)}.et-item.is-child{margin-left:34px}.et-item.is-arch{opacity:.55}" +
    ".et-item.drag-over{box-shadow:0 -3px 0 var(--blue) inset}.et-grip{cursor:grab;color:var(--muted);font-size:18px;line-height:1;padding:2px 2px 0;user-select:none}" +
    ".et-num{flex:none;min-width:30px;height:24px;border-radius:8px;background:var(--blue-soft);color:var(--blue);font-weight:700;font-size:12.5px;display:grid;place-items:center}" +
    ".et-main{min-width:0;flex:1}.et-main .t{font-size:12.5px;color:var(--muted)}.et-main .b{font-size:13.5px;margin-top:2px;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}" +
    ".et-mv{display:flex;flex-direction:column;gap:2px}.et-mv button{border:1px solid var(--line);background:var(--panel);border-radius:6px;width:26px;height:20px;font-size:11px;padding:0;color:var(--ink-2)}" +
    ".et-ed label{display:block;font-size:12.5px;color:var(--muted);margin:12px 0 4px;font-weight:600}.et-ed textarea,.et-ed input,.et-ed select{width:100%;border:1px solid var(--line);border-radius:10px;padding:9px 11px;background:var(--panel);color:var(--ink)}" +
    ".et-ed textarea{min-height:120px;resize:vertical;line-height:1.45}.et-count{font-size:12.5px;color:var(--muted);text-align:right;margin-top:4px}.et-count.over{color:#9A6B00;font-weight:700}" +
    ".et-prev{background:var(--panel-2);border-radius:14px 14px 14px 4px;padding:10px 12px;font-size:14px;white-space:pre-wrap;max-width:420px}" +
    ".et-iss{background:var(--amber-soft);border-radius:10px;padding:8px 12px;font-size:13px;margin-top:8px}.et-iss div+div{margin-top:3px}" +
    ".et-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}.et-row3{display:grid;grid-template-columns:1.3fr 1fr 1fr;gap:8px}" +
    ".et-br{display:grid;grid-template-columns:1.4fr 1fr 1fr auto;gap:6px;margin-bottom:6px;align-items:center}.et-br button{border:1px solid var(--line);background:var(--panel);border-radius:8px;padding:6px 10px}" +
    ".et-btns{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}.et-btn{border:0;border-radius:10px;padding:10px 16px;font-weight:650;background:var(--blue);color:#fff}" +
    ".et-btn.sec{background:var(--panel-2);color:var(--ink);border:1px solid var(--line)}.et-btn:disabled{opacity:.55;cursor:default}" +
    ".et-hist{list-style:none;padding:0;margin:8px 0 0;font-size:13px}.et-hist li{border-top:1px solid var(--line-2);padding:8px 0}.et-hist li b{font-weight:650}" +
    ".et-hist .v{color:var(--muted);font-size:12px}.et-hist button{border:1px solid var(--line);background:var(--panel);border-radius:8px;padding:3px 9px;font-size:12px;margin-left:6px}" +
    ".et-msg{font-size:13px;margin-top:10px}.et-flag{display:flex;align-items:center;gap:10px;margin-top:12px}";

  var V = { api: null, seqs: [], rows: [], settings: null, seqId: null, sel: null, showArch: false, msg: "", busy: false, draft: null, pane: null, dragKey: null };

  function mount(pane, opts) {
    V.pane = pane;
    if (!document.getElementById("et-css")) { var st = document.createElement("style"); st.id = "et-css"; st.textContent = CSS; document.head.appendChild(st); }
    if (!opts.canEdit) { pane.innerHTML = '<div class="card empty">Emily texts are for the owner.</div>'; return; }
    if (!V.api) {
      if (opts.demo) {
        pane.innerHTML = '<div class="card empty">Loading the demo sequence…</div>';
        return fetch("emily-texts-seed.json").then(function (r) { return r.json(); }).then(function (seed) { V.api = demoData(seed); return reload(); })
          .catch(function (e) { pane.innerHTML = '<div class="card empty">' + esc(e.message || e) + "</div>"; });
      }
      V.api = liveData(opts.sb);
    }
    if (!V.settings) { pane.innerHTML = '<div class="card empty">Loading Emily\'s sequences…</div>'; return reload(); }
    draw();
  }
  function reload() {
    return V.api.load().then(function (r) {
      V.seqs = r[0] || []; V.rows = r[1] || []; V.settings = r[2] || { sends_on: false, review_credit_on: false };
      if (!V.seqId && V.seqs[0]) V.seqId = V.seqs[0].id;
      draw();
    }).catch(function (e) { V.pane.innerHTML = '<div class="card empty">' + esc(e.message || String(e)) + "</div>"; });
  }
  function seqRows() { return V.rows.filter(function (r) { return r.sequence_id === V.seqId; }); }
  function stepByKey(k) { return seqRows().filter(function (r) { return r.step_key === k && r.is_current; })[0]; }

  function draw() {
    var p = V.pane, s = V.settings || {}, rows = seqRows();
    var list = current(rows, V.showArch), main = mainLine(rows), firstKey = main[0] && main[0].step_key;
    // tree order: each main step, then its children
    var ordered = [];
    list.filter(function (r) { return !r.parent_key; }).forEach(function (m) {
      ordered.push(m); list.filter(function (c) { return c.parent_key === m.step_key; }).forEach(function (c) { ordered.push(c); });
    });
    list.filter(function (r) { return r.parent_key && !list.some(function (m) { return m.step_key === r.parent_key; }); }).forEach(function (o) { ordered.push(o); });
    var onCount = current(rows).filter(function (r) { return r.enabled; }).length;
    var html = '<div class="et-off' + (s.sends_on ? " is-on" : "") + '" role="status"><span class="pill">' + (s.sends_on ? "ON" : "OFF") + "</span><div><b>All Emily sequence sends: " +
      (s.sends_on ? "ON" : "OFF") + "</b><small>Master switch emily_sequence_sends_on = " + (s.sends_on ? 1 : 0) + ". Nothing below texts anyone until you turn it on. " +
      "Review credit ($20, any review): " + (s.review_credit_on ? "ON" : "OFF") + ". Texts go out only 8 AM–8 PM Central; STOP always ends a sequence.</small></div></div>";
    html += '<div class="bar">' + V.seqs.map(function (q) { return '<button class="chip' + (q.id === V.seqId ? " is-on" : "") + '" data-seq="' + esc(q.id) + '">' + esc(q.name) + "</button>"; }).join("") +
      '<button class="chip" id="et-add">+ Add a step</button><label class="chip" style="cursor:pointer"><input type="checkbox" id="et-arch"' + (V.showArch ? " checked" : "") +
      ' style="margin:0 6px 0 0;vertical-align:-1px">Show removed</label><span class="note" style="margin:0">' + main.length + " texts · " + onCount + " step flags on</span></div>";
    html += '<div class="et-grid"><div class="card"><ul class="et-list" id="et-list">' + ordered.map(function (r) {
      var isMain = !r.parent_key, num = esc(r.step_key);
      return '<li class="et-item' + (isMain ? "" : " is-child") + (r.archived ? " is-arch" : "") + (V.sel === r.step_key ? " is-sel" : "") + '" data-key="' + num + '"' +
        (isMain && !r.archived ? ' draggable="true"' : "") + ">" +
        (isMain && !r.archived ? '<span class="et-grip" aria-hidden="true">⋮⋮</span>' : '<span class="et-grip" aria-hidden="true" style="visibility:hidden">⋮⋮</span>') +
        '<span class="et-num">' + num + '</span><div class="et-main"><div class="t">' + esc(r.timing_label) + " · " + esc(KINDS[r.kind] || r.kind) +
        " · " + '<span class="state' + (r.enabled ? " on" : "") + '">' + (r.archived ? "Removed" : r.enabled ? "Step on" : "Off") + "</span>" + (r.step_key === firstKey ? " · first text" : "") +
        '</div><div class="b">' + esc(r.body) + "</div></div>" +
        (isMain && !r.archived ? '<div class="et-mv"><button data-mv="-1" aria-label="Move step ' + num + ' up">▲</button><button data-mv="1" aria-label="Move step ' + num + ' down">▼</button></div>' : "") +
        "</li>";
    }).join("") + (ordered.length ? "" : '<li class="empty">No steps yet. Add one.</li>') + "</ul></div>";
    html += '<div class="card pad et-ed" id="et-ed">' + editorHtml(firstKey) + "</div></div>";
    p.innerHTML = html;
    wire(firstKey);
  }

  function editorHtml(firstKey) {
    var d = V.draft;
    if (!d) return '<h3>Pick a step</h3><p class="note" style="margin:8px 0 0">Click any step to edit its words, timing and reply rules. Drag the ⋮⋮ handle (or use the arrows) to change the order. Every save is a new version; nothing is ever deleted.</p>';
    var keys = current(seqRows()).map(function (r) { return r.step_key; }).filter(function (k) { return k !== d.step_key; });
    var gotoOpts = function (v) {
      return [["next", "Carry on"], ["end", "End the sequence"], ["handoff", "Hand to the manager on call"]].concat(keys.map(function (k) { return [k, "Step " + k]; }))
        .map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === v ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("");
    };
    var isFirst = d.step_key === firstKey;
    var t = d.at_local_time ? String(d.at_local_time).slice(0, 5) : "";
    return "<h3>" + (d.isNew ? "New step" : "Step " + esc(d.step_key) + ' <span class="note" style="font-weight:500">version ' + d.version + "</span>") + "</h3>" +
      "<label for=\"et-body\">What Emily texts</label><textarea id=\"et-body\" maxlength=\"600\">" + esc(d.body) + "</textarea>" +
      '<div class="et-count" id="et-count"></div>' +
      '<p class="note" style="margin:4px 0 0">Fill-ins: {first_name} {day} {date} {window} {address} {total} {booking_link} {report_link} {review_link} {code} {share_link} {book_link} …</p>' +
      '<div id="et-iss"></div><label>Preview (sample customer)</label><div class="et-prev" id="et-prev"></div>' +
      '<div class="et-row"><div><label for="et-kind">Kind</label><select id="et-kind">' + Object.keys(KINDS).map(function (k) { return '<option value="' + k + '"' + (k === d.kind ? " selected" : "") + ">" + KINDS[k] + "</option>"; }).join("") + "</select></div>" +
      '<div><label for="et-parent">Hangs under step</label><select id="et-parent"><option value="">(main line)</option>' + keys.map(function (k) { return '<option value="' + esc(k) + '"' + (k === d.parent_key ? " selected" : "") + ">Step " + esc(k) + "</option>"; }).join("") + "</select></div></div>" +
      '<label for="et-label">When (shown in the list)</label><input id="et-label" value="' + esc(d.timing_label) + '" maxlength="80">' +
      '<div class="et-row3"><div><label for="et-trig">Counted from</label><select id="et-trig">' + Object.keys(TRIGGERS).map(function (k) { return '<option value="' + k + '"' + (k === d.trigger_event ? " selected" : "") + ">" + TRIGGERS[k] + "</option>"; }).join("") + "</select></div>" +
      '<div><label for="et-off">Offset (minutes, - = before)</label><input id="et-off" type="number" step="5" value="' + Number(d.offset_minutes || 0) + '"></div>' +
      '<div><label for="et-at">At local time (optional)</label><input id="et-at" type="time" value="' + esc(t) + '"></div></div>' +
      '<p class="note" style="margin:4px 0 0" id="et-offw">' + offsetWords(Number(d.offset_minutes || 0)) + (t ? ", then at " + esc(t) : "") + ". Anything due before 8 AM or after 8 PM waits until 8 AM.</p>" +
      "<label>Reply rules (STOP always ends it, even if not listed)</label><div id=\"et-brs\">" + (d.branches || []).map(function (b, i) {
        return '<div class="et-br" data-i="' + i + '"><select data-f="when">' + Object.keys(WHEN).map(function (w) { return '<option value="' + w + '"' + (w === b.when ? " selected" : "") + ">" + WHEN[w] + "</option>"; }).join("") + "</select>" +
          (b.when === "contains" ? '<input data-f="words" placeholder="words, comma separated" value="' + esc((b.words || []).join(", ")) + '">' :
            b.when === "no_reply" ? '<input data-f="hours" type="number" min="1" value="' + Number(b.hours || 24) + '" aria-label="hours">' : "<span></span>") +
          '<select data-f="goto">' + gotoOpts(b.goto) + '</select><button data-del="' + i + '" aria-label="Remove rule">✕</button></div>';
      }).join("") + '</div><button class="chip" id="et-addbr">+ Add a reply rule</button>' +
      '<div class="et-row"><div><label for="et-sw">Journey switch (shown to Jack)</label><input id="et-sw" value="' + esc(d.switch_key || "") + '" maxlength="60"></div>' +
      '<div><label for="et-note">Note</label><input id="et-note" value="' + esc(d.note || "") + '" maxlength="500"></div></div>' +
      '<div class="et-flag"><button class="sw" role="switch" id="et-en" aria-checked="' + !!d.enabled + '" aria-label="This step on or off"></button><span>This step ' + (d.enabled ? "on" : "off") +
      ' <span class="note">(still sends nothing while the master switch is OFF)</span></span></div>' +
      '<div class="et-btns"><button class="et-btn" id="et-save">' + (d.isNew ? "Add step" : "Save as version " + (d.version + 1)) + "</button>" +
      '<button class="et-btn sec" id="et-cancel">Close</button>' +
      (d.isNew ? "" : d.archived ? '<button class="et-btn sec" id="et-unarch">Bring back</button>' : '<button class="et-btn sec" id="et-arch-btn">Remove (archive)</button>') + "</div>" +
      '<div class="et-msg" id="et-msg">' + esc(V.msg) + "</div>" +
      (d.isNew ? "" : "<label>Version history</label><ul class=\"et-hist\">" + seqRows().filter(function (r) { return r.step_key === d.step_key; }).sort(function (a, b) { return b.version - a.version; }).map(function (r) {
        return "<li><b>v" + r.version + "</b> " + (r.is_current ? '<span class="state on">current</span>' : '<button data-restore="' + r.version + '">Restore</button>') +
          (r.archived ? ' <span class="state">removed</span>' : "") + ' <span class="v">' + esc(when(r.created_at)) + " · " + esc(r.timing_label) + " · pos " + r.position + "</span><div>" + esc(r.body) + "</div></li>";
      }).join("") + "</ul>") + (isFirst ? "" : "");
  }

  function readDraft() {
    var d = V.draft; if (!d) return;
    var g = function (id) { return document.getElementById(id); };
    d.body = g("et-body").value; d.kind = g("et-kind").value; d.parent_key = g("et-parent").value || null; d.timing_label = g("et-label").value;
    d.trigger_event = g("et-trig").value; d.offset_minutes = Math.round(Number(g("et-off").value || 0)); d.at_local_time = g("et-at").value || null;
    d.switch_key = g("et-sw").value.trim() || null; d.note = g("et-note").value || null;
    d.branches = Array.prototype.map.call(document.querySelectorAll("#et-brs .et-br"), function (row) {
      var b = { when: row.querySelector('[data-f="when"]').value, goto: row.querySelector('[data-f="goto"]').value };
      var w = row.querySelector('[data-f="words"]'), h = row.querySelector('[data-f="hours"]');
      if (w) b.words = w.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
      if (h) b.hours = Math.max(1, Number(h.value || 24));
      return b;
    });
  }
  function live(firstKey) {
    var d = V.draft; if (!d) return;
    var body = document.getElementById("et-body").value, out = render(body, SAMPLE);
    var c = document.getElementById("et-count");
    c.textContent = body.length + " / " + MAX + " characters · " + out.length + " filled in";
    c.className = "et-count" + (body.length > MAX || out.length > MAX ? " over" : "");
    document.getElementById("et-prev").textContent = out || " ";
    var iss = lint(body, (d.parent_key ? false : (d.step_key === firstKey || (!firstKey && d.isNew))));
    if (out.length > MAX && body.length <= MAX) iss.push("Filled in, this runs " + out.length + " characters; Emily skips a text over " + MAX + ".");
    document.getElementById("et-iss").innerHTML = iss.length ? '<div class="et-iss">' + iss.map(function (x) { return "<div>" + esc(x) + "</div>"; }).join("") + "</div>" : "";
    document.getElementById("et-save").disabled = V.busy || lint(body, false).length > 0;
  }
  function select(key) {
    var r = stepByKey(key); if (!r) return;
    V.sel = key; V.msg = "";
    V.draft = JSON.parse(JSON.stringify(r)); V.draft.branches = V.draft.branches || [];
    draw();
  }
  function patchOf(d) {
    return { body: d.body, kind: d.kind, parent_key: d.parent_key || "", timing_label: d.timing_label || "Step", trigger_event: d.trigger_event, offset_minutes: d.offset_minutes,
      at_local_time: d.at_local_time || "", branches: d.branches, switch_key: d.switch_key || "", enabled: !!d.enabled, note: d.note || "" };
  }
  function act(p, okMsg, keepKey) {
    V.busy = true; V.msg = "Saving…"; var m = document.getElementById("et-msg"); if (m) m.textContent = V.msg;
    return p.then(function () { V.msg = okMsg; return V.api.load(); }).then(function (r) {
      V.seqs = r[0] || []; V.rows = r[1] || []; V.settings = r[2] || V.settings;
      V.busy = false;
      if (keepKey && stepByKey(keepKey)) { var msg = V.msg; select(keepKey); V.msg = msg; draw(); } else { V.draft = null; V.sel = null; draw(); }
    }).catch(function (e) { V.busy = false; V.msg = "Not saved: " + (e.message || String(e)); draw(); });
  }
  function moveKeys(main, fromKey, toIndex) {
    var keys = main.map(function (r) { return r.step_key; }), i = keys.indexOf(fromKey);
    if (i < 0 || toIndex < 0 || toIndex >= keys.length || toIndex === i) return null;
    keys.splice(i, 1); keys.splice(toIndex, 0, fromKey);
    // children keep following their parent
    var all = current(seqRows(), true), out = [];
    keys.forEach(function (k) { out.push(k); all.filter(function (c) { return c.parent_key === k; }).forEach(function (c) { out.push(c.step_key); }); });
    all.forEach(function (r) { if (out.indexOf(r.step_key) < 0) out.push(r.step_key); });
    return out;
  }

  function wire(firstKey) {
    var p = V.pane;
    p.querySelectorAll("[data-seq]").forEach(function (b) { b.addEventListener("click", function () { V.seqId = b.getAttribute("data-seq"); V.sel = null; V.draft = null; draw(); }); });
    document.getElementById("et-arch").addEventListener("change", function (e) { V.showArch = e.target.checked; draw(); });
    document.getElementById("et-add").addEventListener("click", function () {
      V.sel = null; V.msg = "";
      V.draft = { isNew: true, step_key: "", version: 0, kind: "text", parent_key: null, trigger_event: "previous_step", offset_minutes: 1440, at_local_time: "10:00",
        timing_label: "+1 day 10 AM", body: "{first_name}, … Emily, Two Hour Maids", branches: [{ when: "stop", goto: "end" }, { when: "problem", goto: "handoff" }], switch_key: null, enabled: false, note: null };
      draw();
    });
    var main = mainLine(seqRows());
    p.querySelectorAll(".et-item").forEach(function (li) {
      var key = li.getAttribute("data-key");
      li.addEventListener("click", function (e) {
        var mv = e.target.closest("[data-mv]");
        if (mv) { e.stopPropagation(); var i = main.map(function (r) { return r.step_key; }).indexOf(key), keys = moveKeys(main, key, i + Number(mv.getAttribute("data-mv")));
          if (keys) act(V.api.reorder(V.seqId, keys), "Moved step " + key + ".", V.sel); return; }
        select(key);
      });
      if (li.getAttribute("draggable") === "true") {
        li.addEventListener("dragstart", function (e) { V.dragKey = key; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", key); } catch (x) { /* old browsers */ } });
        li.addEventListener("dragover", function (e) { if (V.dragKey && !li.classList.contains("is-child")) { e.preventDefault(); li.classList.add("drag-over"); } });
        li.addEventListener("dragleave", function () { li.classList.remove("drag-over"); });
        li.addEventListener("drop", function (e) {
          e.preventDefault(); li.classList.remove("drag-over");
          var to = main.map(function (r) { return r.step_key; }).indexOf(key), keys = moveKeys(main, V.dragKey, to);
          var k = V.dragKey; V.dragKey = null;
          if (keys) act(V.api.reorder(V.seqId, keys), "Moved step " + k + ".", V.sel);
        });
      }
    });
    if (!V.draft) return;
    var d = V.draft;
    ["et-body", "et-kind", "et-parent"].forEach(function (id) { document.getElementById(id).addEventListener("input", function () { live(firstKey); }); });
    document.getElementById("et-off").addEventListener("input", function (e) {
      var t = document.getElementById("et-at").value;
      document.getElementById("et-offw").textContent = offsetWords(Math.round(Number(e.target.value || 0))) + (t ? ", then at " + t : "") + ". Anything due before 8 AM or after 8 PM waits until 8 AM.";
    });
    document.getElementById("et-brs").addEventListener("change", function (e) { if (e.target.getAttribute("data-f") === "when") { readDraft(); draw(); } });
    document.getElementById("et-brs").addEventListener("click", function (e) { var b = e.target.closest("[data-del]"); if (b) { readDraft(); d.branches.splice(Number(b.getAttribute("data-del")), 1); draw(); } });
    document.getElementById("et-addbr").addEventListener("click", function () { readDraft(); d.branches.push({ when: "reply", goto: "next" }); draw(); });
    document.getElementById("et-en").addEventListener("click", function () { readDraft(); d.enabled = !d.enabled; draw(); });
    document.getElementById("et-cancel").addEventListener("click", function () { V.draft = null; V.sel = null; V.msg = ""; draw(); });
    document.getElementById("et-save").addEventListener("click", function () {
      readDraft();
      var isFirstMain = !d.parent_key && (d.kind === "text" || d.kind === "review_ask") && (d.step_key === firstKey);
      var iss = lint(d.body, isFirstMain);
      if (iss.length) { V.msg = "Not saved: " + iss[0]; draw(); return; }
      if (d.isNew) act(V.api.save(V.seqId, null, patchOf(d)), "Step added (off).", null);
      else act(V.api.save(V.seqId, d.step_key, patchOf(d)), "Saved as version " + (d.version + 1) + ".", d.step_key);
    });
    var ab = document.getElementById("et-arch-btn");
    if (ab) ab.addEventListener("click", function () {
      if (!window.confirm("Remove step " + d.step_key + "? It is archived, not deleted: its history stays and you can bring it back.")) return;
      act(V.api.archive(V.seqId, d.step_key), "Step " + d.step_key + " removed (archived).", null);
    });
    var ub = document.getElementById("et-unarch");
    if (ub) ub.addEventListener("click", function () { act(V.api.save(V.seqId, d.step_key, { archived: false }), "Step " + d.step_key + " is back (off).", d.step_key); });
    V.pane.querySelectorAll("[data-restore]").forEach(function (b) {
      b.addEventListener("click", function () {
        var v = Number(b.getAttribute("data-restore"));
        var old = seqRows().filter(function (r) { return r.step_key === d.step_key && r.version === v; })[0]; if (!old) return;
        var p = patchOf(old); p.enabled = false; p.archived = false; delete p.position;
        act(V.api.save(V.seqId, d.step_key, p), "Version " + v + " restored as a new version (off).", d.step_key);
      });
    });
    live(firstKey);
  }

  var api = { render: mount, lint: lint, fill: render, MAX: MAX, STOP_LINE: STOP_LINE, SAMPLE: SAMPLE, mainLine: mainLine, current: current, _demo: demoData };
  root.EmilyTexts = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
