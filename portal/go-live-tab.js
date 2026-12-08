/* Go-live tab for Channel Control (Jack 2026-12-01: "just show all of these on a switch board on the web app ... as a go live sequence.
   and then keep that in there for future integrations and acquisitions"). Data + rules live in migration 2780:
   go_live_sequences_list / go_live_board (owner + managers read), go_live_flip / go_live_mark / go_live_copy (owner only, logged).
   Steps run IN ORDER. A flip sends one switch to its planned value (Mac switches go through the bridge, like the Control board levers)
   and always shows its undo. Flips waiting on a gate stay locked until the gate is marked met. Holds are shown, never flippable.
   Every flip asks "Flip X to Y?" first. ?demo=1 runs on sample data in this browser only. */
(function () {
  var KIND = { flip: "Flip", gate: "Gate", verify: "Check", ask: "Question", hold: "Stays as is" };
  var STATE = { todo: ["To do", "gl-todo"], done: ["Done", "gl-done"], skipped: ["Skipped", "gl-skip"], held: ["Held", "gl-held"] };
  var S = { list: null, key: null, board: null, busy: false, err: "" };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function val(v) { return v == null || v === "" ? "unset" : String(v); }
  function when(t) { try { return new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch (e) { return t; } }

  function stepHtml(t, b, canEdit) {
    var st = STATE[t.state] || STATE.todo;
    var h = ['<li class="gl-step ' + st[1] + (t.locked && t.state === "todo" ? " gl-locked" : "") + '">',
      '<div class="gl-num">' + (t.kind === "hold" ? "–" : esc(t.ord)) + "</div><div class=\"gl-body\">",
      '<div class="gl-top"><b>' + esc(t.title) + '</b> <span class="gl-kind">' + esc(KIND[t.kind] || t.kind) + "</span>" +
        (t.kind !== "hold" ? ' <span class="gl-pill">' + esc(t.queued ? "Waiting for the Mac" : st[0]) + "</span>" : "") + "</div>"];
    if (t.target_key) {
      h.push('<div class="gl-val"><code>' + esc(t.target_key) + "</code> now <b>" + esc(val(t.now)) + "</b>" +
        (t.kind === "flip" ? " → planned <b>" + esc(t.planned) + "</b> · undo " + esc(t.undo_value) : "") + "</div>");
    }
    if (t.how) h.push('<div class="gl-how">' + esc(t.how) + "</div>");
    if (t.check_after) h.push('<div class="gl-how">Check after: ' + esc(t.check_after) + "</div>");
    if (t.verify_key && b.checks && b.checks[t.verify_key]) {
      var c = b.checks[t.verify_key];
      h.push('<div class="gl-val">' + Object.keys(c).map(function (k) { return esc(k) + " <b>" + esc(val(c[k])) + "</b>"; }).join(" · ") + "</div>");
    }
    if (t.state_note) h.push('<div class="gl-note">' + esc(t.state_note) + (t.state_at ? " · " + esc(when(t.state_at)) : "") + "</div>");
    if (canEdit && t.kind !== "hold" && b.kind !== "template") {
      var btn = function (act, label, cls) { return '<button class="gl-b' + (cls ? " " + cls : "") + '" data-act="' + act + '" data-id="' + esc(t.id) + '">' + esc(label) + "</button>"; };
      var bt = [];
      if (t.kind === "flip") {
        if (t.state === "todo" && t.locked) bt.push('<span class="gl-wait">Waits on step ' + esc(t.waits_on) + "</span>");
        else if (t.state === "todo") bt.push(btn("flip", "Flip to " + t.planned, "gl-main"));
        if (t.state === "done") bt.push(btn("undo", "Undo (back to " + t.undo_value + ")"));
      } else if (t.state === "todo") {
        bt.push(btn("done", t.kind === "gate" ? "Mark met" : t.kind === "verify" ? "Checked, all good" : "Answered", "gl-main"));
      }
      if (t.state === "todo") { bt.push(btn("skipped", "Skip")); bt.push(btn("held", "Hold")); }
      if (t.kind !== "flip" && t.state !== "todo") bt.push(btn("todo", "Reopen"));
      if ((t.state === "skipped" || t.state === "held") && t.kind === "flip") bt.push(btn("todo", "Reopen"));
      if (bt.length) h.push('<div class="gl-btns">' + bt.join("") + "</div>");
    }
    h.push("</div></li>");
    return h.join("");
  }

  function render(pane, opts) {
    if (S.err) { pane.innerHTML = '<p class="gl-sub">' + esc(S.err) + "</p>"; return; }
    if (!S.list) { pane.innerHTML = '<p class="gl-sub">Loading go-live sequences…</p>'; return; }
    var b = S.board;
    var h = ['<div class="gl"><div class="gl-head"><div><h2>Go-live</h2><p class="gl-sub">Steps run in order. Each flip asks first and keeps its undo. ' +
      (opts.canEdit ? "" : "Read-only: only the owner can flip.") + "</p></div>",
      '<div class="gl-tools"><select id="gl-seq" aria-label="Go-live sequence">' + S.list.map(function (s) {
        return '<option value="' + esc(s.key) + '"' + (s.key === S.key ? " selected" : "") + ">" + esc(s.name) + " (" + s.done + "/" + s.steps + ")</option>";
      }).join("") + "</select>" + (opts.canEdit ? '<button class="gl-b" id="gl-copy">Copy for a new go-live</button>' : "") +
      '<button class="gl-b" id="gl-mac">Refresh from the Mac</button></div></div>'];
    if (b) {
      var steps = b.steps || [], main = steps.filter(function (t) { return t.kind !== "hold"; }), holds = steps.filter(function (t) { return t.kind === "hold"; });
      h.push('<p class="gl-sub">' + esc(b.note || "") + (b.target_date ? " · Target " + esc(b.target_date) : "") +
        " · Mac values as of " + esc(b.mac_at ? when(b.mac_at) : "never (tap Refresh from the Mac)") + "</p>");
      if (b.kind === "template") h.push('<p class="gl-warn">This is a template. Copy it to start a real go-live; a template never flips anything.</p>');
      h.push('<ol class="gl-list">' + main.map(function (t) { return stepHtml(t, b, opts.canEdit); }).join("") + "</ol>");
      if (holds.length) h.push('<h3>Stays as is</h3><ul class="gl-list">' + holds.map(function (t) { return stepHtml(t, b, false); }).join("") + "</ul>");
      if ((b.log || []).length) h.push('<details class="gl-log"><summary>Log (' + b.log.length + ")</summary><ul>" + b.log.map(function (l) {
        return "<li>" + esc(when(l.at)) + " · step " + esc(l.ord) + " · " + esc(l.action) + " " + esc(JSON.stringify(l.detail)) + "</li>";
      }).join("") + "</ul></details>");
    }
    h.push("</div>");
    pane.innerHTML = h.join("");
    var sel = document.getElementById("gl-seq");
    if (sel) sel.addEventListener("change", function () { S.key = sel.value; try { localStorage.setItem("gl-seq", S.key); } catch (e) { /* private */ } loadBoard(pane, opts); });
    var mac = document.getElementById("gl-mac");
    if (mac) mac.addEventListener("click", function () {
      if (opts.demo) return;
      mac.disabled = true; mac.textContent = "Asking the Mac…";
      opts.sb.rpc("request_marketing_status").then(function () { setTimeout(function () { loadBoard(pane, opts); }, 9000); });
    });
    var cp = document.getElementById("gl-copy");
    if (cp) cp.addEventListener("click", function () { copySeq(pane, opts); });
    pane.querySelectorAll(".gl-b[data-act]").forEach(function (el) { el.addEventListener("click", function () { act(pane, opts, el.getAttribute("data-act"), el.getAttribute("data-id")); }); });
  }

  function act(pane, opts, what, id) {
    if (S.busy) return;
    var t = (S.board.steps || []).filter(function (x) { return x.id === id; })[0]; if (!t) return;
    var call;
    if (what === "flip" || what === "undo") {
      var v = what === "flip" ? t.planned : t.undo_value;
      if (!window.confirm("Step " + t.ord + ": flip " + t.target_key + " to " + v + "?\n\nNow: " + val(t.now) + (what === "flip" ? "\nUndo later: back to " + t.undo_value : ""))) return;
      if (opts.demo) { t.state = what === "flip" ? "done" : "todo"; t.state_note = "Demo: " + t.target_key + " = " + v; t.now = v; demoLocks(); render(pane, opts); return; }
      call = opts.sb.rpc("go_live_flip", { p_step: id, p_undo: what === "undo" });
    } else {
      var note = window.prompt((what === "todo" ? "Reopen" : what === "done" ? "Mark done" : what === "skipped" ? "Skip" : "Hold") + " step " + t.ord + ". Note (optional):", "");
      if (note === null) return;
      if (opts.demo) { t.state = what; t.state_note = note; demoLocks(); render(pane, opts); return; }
      call = opts.sb.rpc("go_live_mark", { p_step: id, p_state: what, p_note: note });
    }
    S.busy = true;
    call.then(function (res) {
      S.busy = false;
      if (res.error) { window.alert("Not done: " + res.error.message); return; }
      loadBoard(pane, opts);
    });
  }

  function copySeq(pane, opts) {
    var name = window.prompt("Name for the new go-live (e.g. \"Acme Cleaning acquisition\"):", ""); if (!name) return;
    var date = window.prompt("Target date (YYYY-MM-DD, or leave blank):", "") || "";
    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) { window.alert("Date must look like 2027-03-01."); return; }
    var key = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) + (date ? "-" + date.slice(0, 7) : "");
    var from = S.list.some(function (s) { return s.key === "template-acquisition"; }) && !window.confirm("Copy the CURRENT sequence (" + S.key + ")?\n\nCancel = copy the acquisition template instead.") ? "template-acquisition" : S.key;
    if (opts.demo) { window.alert("Demo: would copy " + from + " as " + key + "."); return; }
    opts.sb.rpc("go_live_copy", { p_from: from, p_key: key, p_name: name, p_kind: "acquisition", p_target: date || null }).then(function (res) {
      if (res.error) { window.alert("Not copied: " + res.error.message); return; }
      S.key = res.data; S.list = null; load(pane, opts);
    });
  }

  function demoLocks() {
    var st = {}; S.board.steps.forEach(function (x) { st[x.ord] = x.state; });
    S.board.steps.forEach(function (x) { x.locked = x.waits_on != null && st[x.waits_on] !== "done"; });
  }

  function loadBoard(pane, opts) {
    if (opts.demo) { S.board = DEMO; demoLocks(); render(pane, opts); return; }
    opts.sb.rpc("go_live_board", { p_key: S.key }).then(function (res) {
      if (res.error) { S.err = "Could not load the go-live board: " + res.error.message; } else { S.board = res.data; }
      render(pane, opts);
    });
  }

  function load(pane, opts) {
    if (opts.demo) { S.list = [{ key: DEMO.key, name: DEMO.name, kind: "launch", steps: 9, done: 0 }]; S.key = DEMO.key; return loadBoard(pane, opts); }
    opts.sb.rpc("go_live_sequences_list").then(function (res) {
      if (res.error) { S.err = "Could not load go-live sequences: " + res.error.message; render(pane, opts); return; }
      S.list = res.data || [];
      var saved = null; try { saved = localStorage.getItem("gl-seq"); } catch (e) { /* private */ }
      if (!S.key || !S.list.some(function (s) { return s.key === S.key; })) S.key = (S.list.some(function (s) { return s.key === saved; }) ? saved : (S.list[0] || {}).key) || null;
      if (!S.key) { S.err = "No go-live sequences yet."; render(pane, opts); return; }
      loadBoard(pane, opts);
    });
  }

  function css() {
    if (document.getElementById("gl-css")) return;
    var s = document.createElement("style"); s.id = "gl-css";
    s.textContent = ".gl h2{margin:0 0 4px;font-size:20px}.gl h3{font-size:15px;margin:18px 0 6px}.gl-head{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;flex-wrap:wrap;margin-bottom:6px}" +
      ".gl-sub{color:var(--muted,#5E6776);font-size:14px;margin:0 0 8px}.gl-warn{background:var(--amber-soft,#FFF7D1);border-radius:10px;padding:10px 12px;font-size:14px}" +
      ".gl-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.gl-tools select{padding:7px 10px;border:1px solid var(--line,#d5dae2);border-radius:8px;font-size:14px;background:var(--panel,#fff);color:var(--ink,#10151E);max-width:100%}" +
      ".gl-list{list-style:none;margin:0;padding:0}.gl-step{display:flex;gap:12px;background:var(--panel,#fff);border:1px solid var(--line,#e3e7ee);border-radius:12px;padding:12px 14px;margin:8px 0}" +
      ".gl-num{flex:none;width:28px;height:28px;border-radius:50%;background:var(--blue-soft,#EAF1FF);color:var(--blue,#004AAD);display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px}" +
      ".gl-done .gl-num{background:var(--green-soft,#E5F5EE);color:var(--green,#0E8A5F)}.gl-locked{opacity:.7}.gl-body{flex:1;min-width:0}" +
      ".gl-kind{font-size:12px;color:var(--muted,#5E6776);margin-left:4px}.gl-pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:12px;font-weight:700;background:var(--line-2,#eef0f4);color:var(--ink-2,#3c4350);margin-left:4px}" +
      ".gl-done .gl-pill{background:var(--green-soft,#E5F5EE);color:var(--green,#0E8A5F)}.gl-val{font-size:13.5px;margin-top:4px;overflow-wrap:anywhere}.gl-val code{font-size:12.5px}" +
      ".gl-how{color:var(--muted,#5E6776);font-size:13px;margin-top:3px}.gl-note{font-size:12.5px;color:var(--ink-2,#3A475C);margin-top:4px;font-style:italic}" +
      ".gl-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.gl-b{padding:6px 11px;border:1px solid var(--blue,#004AAD);color:var(--blue,#004AAD);background:var(--panel,#fff);border-radius:8px;cursor:pointer;font-size:13px}" +
      ".gl-b.gl-main{background:var(--blue,#004AAD);color:#fff}.gl-b:disabled{opacity:.5}.gl-wait{font-size:13px;color:var(--muted,#5E6776);align-self:center}" +
      ".gl-log{margin-top:14px;font-size:12.5px;color:var(--muted,#5E6776)}.gl-log ul{padding-left:18px}";
    document.head.appendChild(s);
  }

  var DEMO = { key: "demo-dec1", name: "Two Hour Maids Dec 1 go-live (demo)", kind: "launch", target_date: "2026-12-01", note: "Sample data; nothing is saved.", mac_at: null, checks: {}, log: [],
    steps: [
      { id: "d1", ord: 1, title: "Call lists stay off (first)", kind: "flip", target_kind: "mac_switch", target_key: "cadence_calls_on", planned: "0", undo_value: "0", now: "0", state: "todo", waits_on: null, how: "Pins call steps off before the outreach engine starts." },
      { id: "d2", ord: 2, title: "Outreach engine on", kind: "flip", target_kind: "mac_switch", target_key: "cadence_on", planned: "1", undo_value: "0", now: "0", state: "todo", waits_on: null, how: "The weekly mailing plan." },
      { id: "d3", ord: 3, title: "Facilities postcard gates met", kind: "gate", state: "todo", how: "Card approved, calibration passed, stamps and cover sheets in hand." },
      { id: "d4", ord: 4, title: "Print pause off", kind: "flip", target_kind: "mac_switch", target_key: "print_pause", planned: "0", undo_value: "1", now: "1", state: "todo", waits_on: 3 },
      { id: "d6", ord: 6, title: "Daily postcard volume 275", kind: "flip", target_kind: "mac_value", target_key: "postcard_daily", planned: "275", undo_value: "70", now: "70", state: "todo", waits_on: 3 },
      { id: "d9", ord: 9, title: "BookingKoala cancel went through", kind: "ask", state: "todo", how: "You cancel in BookingKoala yourself." },
      { id: "d90", ord: 90, title: "App test mode stays ON", kind: "hold", target_kind: "org_switch", target_key: "test_mode", now: "true", state: "todo" }
    ] };

  window.GoLiveTab = {
    render: function (pane, opts) { css(); render(pane, opts); load(pane, opts); }
  };
})();
