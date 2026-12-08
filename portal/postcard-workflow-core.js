/* Postcard workflow core (module postcard-workflow; Jack 2026-12-03, "one place for all postcard work").
   Purpose: turn what already exists into seven stages, each with a status and a next action:
   Picks -> Rules -> Draft designs -> Jack approves -> Print proof -> Mail batch -> Results.
   It owns no tables. It reads only through other modules' RPCs: control_board() (module control-board, the postcard:* rows from 2760)
   and hub_design_counts() (module review-hub). Every stage links to the tool that does the work; nothing here prints, mails, sends or
   turns a switch on. Pure functions, no DOM: web/postcard-workflow.html draws it and src/lib/__tests__/postcardWorkflow.test.ts tests it.
   Owner: postcard-workflow session (2026-12-03). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PostcardWorkflow = factory();
})(typeof self !== "undefined" ? self : this, function () {
  var PICKER = "https://claude.ai/artifact/8MSwDbrSoj5n2ReYURsA1K";
  var REVIEW_HUB_APP = "/review-hub";
  var REVIEW_HUB_PAGE = "https://claude.ai/artifact/4YCSEh41jE75KfMCVrApvo";
  var RULES = "https://github.com/puggy-code/bridge-os/blob/main/specs/postcard-taste-rules.md";
  var PLAYBOOK = "https://github.com/puggy-code/bridge-os/blob/postcard-round2/specs/postcard-best-practices.md";
  var CONTROL_BOARD = "channels.html#controls";
  var STUDIO = "postcard-studio.html"; // 2770: type on the card, try looks, circle areas for variations, save both sides for the Mac

  // Status words are encouraging on purpose (house rule: no red, no scolding words).
  var STATUS = { done: "Done", ready: "Ready for you", going: "In progress", later: "Coming later" };

  // The seven stages. `items` = the postcard:* control rows that belong to the stage (readiness drives the status).
  var STAGES = [
    { key: "picks", title: "Picks", blurb: "You tap the photos and words you like in the Postcard Picker.",
      items: ["postcard:value_driver_review"],
      links: [{ label: "Open the Postcard Picker", href: PICKER }] },
    { key: "rules", title: "Rules", blurb: "Every night the Mac turns your picks into the standing design rules every postcard follows.",
      items: [],
      links: [{ label: "Read the design rules", href: RULES }, { label: "Postcard playbook", href: PLAYBOOK }] },
    { key: "drafts", title: "Draft designs", blurb: "Design rounds built from the rules: one layout per row, each card changes one thing.",
      items: ["postcard:design_rounds"],
      links: [{ label: "Edit a card in the Postcard Studio", href: STUDIO }, { label: "Open the Postcard Picker", href: PICKER }] },
    { key: "approve", title: "You approve", blurb: "Rate the drafts in the Review Hub: Love, Keep or Skip. Only loved cards go to print.",
      items: [],
      links: [{ label: "Rate designs in the Review Hub", href: REVIEW_HUB_APP }, { label: "Review Hub (claude.ai page)", href: REVIEW_HUB_PAGE }] },
    { key: "proof", title: "Print proof", blurb: "Pick the recipients and build the 11x17 dry-run sheet (8 cards, cut lines). Files only, nothing prints.",
      items: ["postcard:lead_picking", "postcard:tabloid_dry_run"],
      links: [{ label: "Print center on the Mac (Puggy OS > Print center)", href: "" }] },
    { key: "mail", title: "Mail batch", blurb: "On your go: print one sheet, cut to 5.5 x 4.2 in, stamp, mail, then mark it mailed.",
      items: ["postcard:record_print", "postcard:cut_stamp_mail", "postcard:daily_run", "postcard:autoprint"],
      links: [{ label: "Print center on the Mac (Puggy OS > Print center)", href: "" }, { label: "Switches on the Control board", href: CONTROL_BOARD }] },
    { key: "results", title: "Results", blurb: "Scans, texts and calls by each card's call to action, and the building scan page the QR opens.",
      items: ["postcard:scan_page", "postcard:cta_tracking", "postcard:owner_packet_email", "postcard:drawing_7day", "postcard:rewards_program", "postcard:coffee_gift", "postcard:text_keywords"],
      links: [{ label: "Go-to-market plan scan (Atlas Vault > Scanned Items > Business > Notes and plans)", href: "" }] }
  ];

  var TRIM = { width_in: 5.5, height_in: 4.2 };

  function readinessToStatus(r) {
    if (r === "shipped" || r === "built") return "done";
    if (r === "ready") return "ready";
    if (r === "needs_work") return "going";
    return "later";
  }

  // Worst-first roll-up: a stage is only Done when every row in it is done.
  var ORDER = ["later", "going", "ready", "done"];
  function rollUp(list) {
    if (!list.length) return null;
    var lo = 3;
    list.forEach(function (s) { lo = Math.min(lo, ORDER.indexOf(s)); });
    return ORDER[lo];
  }

  function sumCounts(counts) {
    var t = { total: 0, love: 0, keep: 0, skip: 0, unrated: 0 };
    // Every hub_designs row is a postcard/ad design (the Review Hub's postcard review), so all groups count.
    (counts || []).forEach(function (c) {
      ["total", "love", "keep", "skip", "unrated"].forEach(function (k) { t[k] += Number(c[k]) || 0; });
    });
    return t;
  }

  function firstNote(rows) {
    for (var i = 0; i < rows.length; i++) if (rows[i].readiness !== "built" && rows[i].readiness !== "shipped" && rows[i].readiness_note) return rows[i].readiness_note;
    return rows.length ? rows[0].readiness_note || "" : "";
  }

  /* board: rows from control_board() (only kind 'item' with key postcard:* are used).
     counts: rows from hub_design_counts(), or null when the Review Hub is not reachable.
     Returns [{ key, title, blurb, status, statusLabel, next, notes: [..], links: [..], rows: [..] }] in order, plus `current`. */
  function build(board, counts) {
    var byKey = {};
    (board || []).forEach(function (r) { if (r && r.kind === "item" && /^postcard:/.test(r.key)) byKey[r.key] = r; });
    var hub = counts ? sumCounts(counts) : null;

    var out = STAGES.map(function (st) {
      var rows = st.items.map(function (k) { return byKey[k]; }).filter(Boolean);
      var status = rollUp(rows.map(function (r) { return readinessToStatus(r.readiness); }));
      var next = "", notes = rows.map(function (r) { return { name: r.name, status: STATUS[readinessToStatus(r.readiness)], note: r.readiness_note || "", held: !!r.held }; });

      if (st.key === "picks") {
        next = status === "done" ? "Add picks any time in the Picker; the next round keeps only what you liked." : "Mark the value-driver lines you want to keep.";
      } else if (st.key === "rules") {
        status = "done";
        next = "Nothing to do: the rules rebuild each night from your picks.";
      } else if (st.key === "drafts") {
        next = status === "done" ? "Rate the newest round in the Review Hub." : (firstNote(rows) || "The next round is being drawn.");
      } else if (st.key === "approve") {
        if (!hub) { status = "ready"; next = "Open the Review Hub to rate the drafts."; }
        else if (hub.total === 0) { status = "later"; next = "No drafts on the Review Hub yet."; }
        else if (hub.unrated > 0) { status = "ready"; next = hub.unrated + " design" + (hub.unrated === 1 ? "" : "s") + " ready for your rating."; }
        else { status = "done"; next = "All rated. " + hub.love + " loved, ready for a proof."; }
        if (hub) notes = [{ name: "Review Hub designs", status: hub.love + " loved, " + hub.keep + " kept, " + hub.skip + " skipped, " + hub.unrated + " to rate", note: "", held: false }];
      } else if (st.key === "proof") {
        next = status === "done" ? "Look over the dry-run sheet in the Print center." : (firstNote(rows) || "Getting the dry-run sheet ready.");
      } else if (st.key === "mail") {
        next = "Waits for your go. One sheet at a time; every switch stays off until you turn it on.";
      } else if (st.key === "results") {
        next = status === "done" ? "Check scans by call to action." : "Counts start once the first cards are mailed and the scan page is live.";
      }
      return { key: st.key, title: st.title, blurb: st.blurb, status: status || "later", statusLabel: STATUS[status || "later"], next: next, notes: notes, links: st.links };
    });
    var cur = out.filter(function (s) { return s.status !== "done"; })[0];
    out.current = cur ? cur.key : "results";
    return out;
  }

  return { STAGES: STAGES, STATUS: STATUS, TRIM: TRIM, PICKER: PICKER, readinessToStatus: readinessToStatus, rollUp: rollUp, sumCounts: sumCounts, build: build };
});
