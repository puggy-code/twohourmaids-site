/* VA Desk sources: turns what each channel tool keeps into the desk's tasks. Module va-desk, 2026-12-22. Tested in vaDesk.test.ts.
   One adapter per tool, each fed that tool's own rows (and, where the rule lives there, that tool's own core file), so the desk never copies a rule:
     radar(rows, pool)             radar_state().log or "radar.log.v1", plus RADAR_POOL for the address and main line
     walk(state)                   walk_day_state() or the "walk-day" store: visits and the VA marks
     listings(L, D, db, today)     listing-sync-core.js, listing-sync-data.js, "listing-sync-v1"
     ads(C, D, events, today)      media-desk-core.js, media-desk-data.js, media_desk_events() or "media-desk-practice-v1"
     partners(P, rows, offers)     partner-pages-core.js, partner_pages_list()
     mail(blocks, radarRows, ...)  "block-builder-v1" blocks, Radar mail batches, and mail_drop tasks from va_work()
     replies(work, conversations)  va_work() and va_conversations(), already masked by the server
   Nothing here writes to another tool. */
(function (root, make) { if (typeof module === "object" && module.exports) module.exports = make(require("./va-desk-core.js")); else root.VaDeskSources = make(root.VaDesk); })(typeof self !== "undefined" ? self : this, function (V) {
  "use strict";

  /* City permit reference, copied from the Emily (sales) launch kit (specs/emily-sales-kit/permits.json, checked 2026-12-22). status is the kit's own reading of
     the city page and read = the page itself was read. None of these is an answer from a city, and no city here is cleared. */
  const CITIES_CHECKED = "2026-12-22", CITY_STATUS = { license: "License listed", register: "Registration listed", ask: "Page does not say", outside: "May not apply, not confirmed", unverified: "Not verified" };
  const CITIES = [
    {"city": "Golden Valley", "status": "license", "read": true, "need": "License for each person. The page names the front door of a place of business.", "cost": "$30 per 30 days", "hours": "9 am to 8 pm", "how": "In person with ID and photo, background check, Mon to Fri 8 to 4:30", "contact": "763-593-8079, police@goldenvalleymn.gov", "url": "https://goldenvalleymn.gov/629/Peddlers-Solicitors-License"},
    {"city": "Brooklyn Park", "status": "license", "read": true, "need": "License. The city's definition includes business-to-business.", "cost": "Unverified: page and form disagree ($40 a year or $100 per 30 days and up)", "hours": "Not found", "how": "Application form", "contact": "763-493-8182", "url": "https://www.brooklynpark.org/business-licenses/"},
    {"city": "Bloomington", "status": "license", "read": true, "need": "City Clerk license. Covers going place to place advertising or selling a service.", "cost": "$36 per 6 months", "hours": "9 am to 9 pm", "how": "City Clerk; carry the license and ID", "contact": "952-563-8728, businesslicensing@bloomingtonmn.gov", "url": "https://www.bloomingtonmn.gov/node/19384"},
    {"city": "Wayzata", "status": "license", "read": true, "need": "License for anyone going place to place seeking orders. No exemption for offices.", "cost": "$256 a person, to Dec 31", "hours": "On the form", "how": "Council review, up to 3 weeks; badge worn", "contact": "952-404-5300, city@wayzata.org", "url": "https://wayzata.org/DocumentCenter/View/5784/2026-Peddler-Solicitor-and-Transient-Merchants-License-Application-PDF"},
    {"city": "Minneapolis", "status": "register", "read": true, "need": "Solicitors register and carry a city ID card.", "cost": "No fee", "hours": "Confirm with the city", "how": "Register with Business Licenses", "contact": "612-673-2080, businesslicenses@minneapolismn.gov", "url": "https://www.minneapolismn.gov/business-services/licenses-permits-inspections/business-licenses/door-secondhand/peddler-solicitor/solicitor/"},
    {"city": "St. Louis Park", "status": "register", "read": true, "need": "All solicitors register with the police.", "cost": "Not stated for solicitors ($150 for peddlers)", "hours": "Not found", "how": "Issued Tue to Thu, 9 to 11:30", "contact": "952-924-2600, pdrecords@stlouisparkmn.gov", "url": "https://stlouisparkmn.gov/government/departments-divisions/police-department/permits-and-licenses"},
    {"city": "Burnsville", "status": "register", "read": true, "need": "Every solicitor registers.", "cost": "In the city fee schedule, not read", "hours": "Not found", "how": "Police department", "contact": "952-895-4600", "url": "https://burnsvillemn.gov/1047"},
    {"city": "Hopkins", "status": "ask", "read": true, "need": "License form for peddlers, solicitors and transient merchants. It does not say if offices count.", "cost": "Not on the form", "hours": "8 am to 9 pm", "how": "City Clerk, police background check", "contact": "952-548-6304", "url": "https://www.hopkinsmn.com/DocumentCenter/View/1202"},
    {"city": "St. Paul", "status": "outside", "read": true, "need": "As written, the rule applies to solicitors who take money in advance. A visit that takes none looks outside it.", "cost": "None if outside", "hours": "Not needed if outside", "how": "Get it in writing first", "contact": "651-266-9103 (search summary)", "url": "https://www.stpaul.gov/sites/default/files/2024-08/Peddlers%20Handout_Ordinance%20and%20Maps_8-12-2024.pdf"},
    {"city": "Minnetonka", "status": "unverified", "read": false, "need": "A search summary says the code covers residential property only.", "cost": "$150 listed", "hours": "Not found", "how": "Unknown", "contact": "952-939-8274", "url": "https://codelibrary.amlegal.com/codes/minnetonka/latest/minnetonka_mn/0-0-0-26639"},
    {"city": "Plymouth", "status": "unverified", "read": false, "need": "License under chapter 1140.", "cost": "$5 a day to $100 a year", "hours": "9 am to 8 pm", "how": "7 to 10 day review", "contact": "Police department", "url": "https://plymouthmn.gov/departments/public-safety/police-/regulations-enforcement/peddlers-and-solicitors"},
    {"city": "Eden Prairie", "status": "unverified", "read": false, "need": "Yearly police permit. The page speaks about homes.", "cost": "$50, unclear", "hours": "9 am to 7 pm", "how": "In person with ID; card worn", "contact": "952-949-6200", "url": "https://www.edenprairiemn.gov/city-government/departments/police-department/regulations-and-enforcement/peddlers-and-solicitors"},
    {"city": "Edina", "status": "unverified", "read": false, "need": "Police register everyone; some need a permit.", "cost": "$30 per 14 days", "hours": "9 am to 8 pm", "how": "City form", "contact": "Edina Police", "url": "https://edinamn.gov/FAQ.aspx?QID=324"},
    {"city": "New Hope", "status": "unverified", "read": false, "need": "Register at City Hall.", "cost": "Not found", "hours": "9 am to 8 pm", "how": "In person with photo ID", "contact": "763-531-5100", "url": "https://newhopemn.gov/news___features/door-to-_door_solicitation_reminders"},
    {"city": "Crystal", "status": "unverified", "read": false, "need": "License (2021 packet).", "cost": "$15 a day to $300 a year", "hours": "Not found", "how": "City packet", "contact": "763-531-1000", "url": "https://pool.crystalmn.gov/UserFiles/Servers/Server_10879634/File/Resident/Licensing/2020/Peddler%20Solicitor%20License%20Application%20Packet.pdf"},
    {"city": "Robbinsdale", "status": "unverified", "read": false, "need": "License, undated page.", "cost": "$50 check plus $100 a year", "hours": "Not found", "how": "City Hall", "contact": "City Hall", "url": "https://robbinsdalemn.com/home/showpublisheddocument/176/637008648869930000"},
    {"city": "Richfield", "status": "unverified", "read": false, "need": "Class IV solicitor license, section 1181.03 (October note).", "cost": "Not found", "hours": "Not found", "how": "Unknown", "contact": "City Hall", "url": "https://library.municode.com/mn/richfield/codes/code_of_ordinances"},
    {"city": "Brooklyn Center", "status": "unverified", "read": false, "need": "An October note says no permit, with a letterhead notice to police.", "cost": "None", "hours": "Not found", "how": "Letter to police", "contact": "City Hall", "url": "https://www.brooklyncentermn.gov/our-city/faqs?locale=en"},
    {"city": "Woodbury", "status": "unverified", "read": false, "need": "Yearly registration.", "cost": "Free", "hours": "8 am to 8 pm", "how": "In person with photo ID", "contact": "City Hall", "url": "https://www.woodburymn.gov/515/Solicitors-Peddlers-Door-to-Door-Sales"},
    {"city": "Maple Grove", "status": "unverified", "read": false, "need": "No front desk rule found. A flyer rule bans handbills on private property.", "cost": "Not found", "hours": "Not found", "how": "Unknown", "contact": "City Hall", "url": "https://library.municode.com/mn/maple_grove/codes/code_of_ordinances?nodeId=COOR_CH20OFNU_ARTIIOFAGPUPRPR_S20-28DIPOPRMA"}
  ];

  const list = x => Array.isArray(x) ? x : [];

  // ---- Radar: its log has a name and an id, its pool has the street and the main line
  const POOL = {};
  function poolIndex(pool) {
    if (POOL.of === pool) return POOL.by; const by = {};
    list(pool).forEach(b => b[7].forEach(d => { by["lf:" + d[0]] = { street: b[1], city: b[2], dense: b[7].length, name: d[1] || "", suite: d[2] || "", kind: d[3], phone: d[4] || "" }; }));
    POOL.of = pool; POOL.by = by; return by;
  }
  const RADAR_CALL = { no_answer: "no_answer", left_message: "voicemail", talked: "talked", interested: "talked", referred: "talked", not_interested: "said_no", do_not_contact: "do_not_contact", bad_info: "no_answer" };
  function radar(rows, pool) {
    const by = poolIndex(pool), gone = new Set(list(rows).filter(r => r.kind === "undo").map(r => r.undoes)), out = {};
    list(rows).filter(r => r && r.kind !== "undo" && !gone.has(r.rid) && list(r.ids).length).sort((a, b) => a.on < b.on ? -1 : 1).forEach(r => {
      if (/^plan_/.test(r.kind)) return;                                   // a plan names many doors and nobody has been there yet
      const key = "radar:" + r.ids[0], p = by[r.ids[0]] || {};
      const o = out[key] = out[key] || { src: "radar", key, ids: r.ids, name: r.name || p.name, street: p.street || "", suite: p.suite || "", city: p.city || "", phone: p.phone || "", kind: r.seg || p.kind || "office", dense: p.dense || 0, visited: "", outcome: "", contact: "", note: "", by: "", calls: [], ch: r.ch, seg: r.seg || "", srcs: r.srcs || [], sample: /^sample/i.test(r.name || "") };
      if (r.kind === "visit") { o.visited = r.on; o.outcome = r.outcome === "talked" ? "met_manager" : o.outcome || "left_card"; if (r.note) o.note = r.note; }
      if (r.kind === "call") o.calls.push({ day: r.on, result: RADAR_CALL[r.outcome] || "talked" });
      if (r.kind === "linkedin") o.linkedin = r.on;
      if (r.outcome === "interested" || r.outcome === "referred") o.warm = true;
      if (r.outcome === "do_not_contact") o.stop = "do_not_contact"; else if ((r.outcome === "not_interested" || r.outcome === "won" || r.outcome === "bad_info" || r.kind === "skip") && o.stop !== "do_not_contact") o.stop = r.outcome === "won" ? "booked" : "said_no";
    });
    return Object.values(out);
  }

  // ---- Walk Day: newest row per door and day wins; "undone" takes a visit away
  const WALK_KIND = { medical: "clinic", building: "building", office: "office", church: "church" }, NOT_OFFICES = { community_boards: 1, church_bulletins: 1, group_homes: 1 };
  function walk(state) {
    const by = {}, out = {}, people = {}; list(state && state.walkers).forEach(w => { people[w.id] = w.name; });
    list(state && state.visits).slice().sort((a, b) => a.at < b.at ? -1 : 1).forEach(v => { by[v.key + "|" + v.day] = v; });
    Object.values(by).filter(v => v.outcome !== "undone" && v.name && (v.outcome === "walkthrough" || !NOT_OFFICES[v.channel])).sort((a, b) => a.day < b.day ? -1 : 1).forEach(v => {
      const p = v.place || {}, parts = String(v.key).split("|"), a = p.address || p.street || parts[1] || "", key = "walk:" + v.key, was = out[key];
      const o = { src: "walk", key: v.key, ids: p.radar_id ? [p.radar_id] : [], name: v.name || p.name, street: p.street || a, suite: p.suite || (/^#/.test(parts[2] || "") ? parts[2].slice(1) : ""), city: p.city || parts[0] || "", phone: p.phone || "", kind: WALK_KIND[p.kind || v.kind] || p.kind || v.kind || "office", visited: p.postcard && !/^(walkthrough|said_no|do_not_contact)$/.test(v.outcome) ? "" : v.day, outcome: v.outcome,   // an office on the January postcard list has its own series: a visit there is a note and starts no calls
        contact: v.contact || (was && was.contact) || "", role: v.role || (was && was.role) || "", note: [v.note, v.cleaner && `Cleaner now: ${v.cleaner}`, v.contract && `Agreement ends: ${v.contract}`].filter(Boolean).join(". ") || (was && was.note) || "", by: v.walkerName || people[v.walker] || (was && was.by) || "", calls: [], sample: !!v.sample };
      if (v.outcome === "said_no" || v.outcome === "do_not_contact") o.stop = v.outcome; else if (was && was.stop) o.stop = was.stop;
      out[key] = o;
    });
    const marks = {};
    list(state && state.va).forEach(m => { const k = "walk:" + m.key + "|" + m.visited + "|" + m.step; if (m.result === "reopened") delete marks[k]; else marks[k] = m; });
    Object.values(marks).forEach(m => { const o = out["walk:" + m.key]; if (!o) return; const ends = { booked: "booked", said_no: "said_no", do_not_contact: "do_not_contact", replied: "replied" }[m.result];
      if (ends) o.stop = o.stop === "do_not_contact" ? o.stop : ends; if (o.visited !== m.visited) return;
      if (m.step === "linkedin") o.linkedin = (m.at || m.visited).slice(0, 10); else o.calls.push({ step: m.step, day: m.at ? m.at.slice(0, 10) : "", result: m.result === "done" ? "talked" : m.result }); });
    return Object.values(out);
  }

  /* Walk Day has no phone numbers. Radar's pool has the main line for the same door, found by street and suite or name. */
  function addPhones(offices, pool) {
    const at = {}; list(pool).forEach(b => { at[V.streetKey(b[1]) + "|" + V.cityKey(b[2])] = b; });
    offices.forEach(o => { const b = at[V.streetKey(o.street) + "|" + V.cityKey(o.city)]; if (!b) return; o.dense = o.dense || b[7].length; if (o.phone) return;
      const d = b[7].find(x => x[4] && V.sameOffice({ key: "a", street: o.street, suite: o.suite, city: o.city, name: o.name }, { key: "b", street: b[1], suite: x[2], city: b[2], name: x[1] })); if (d) o.phone = d[4]; });
    return offices;
  }

  // ---- Listing Sync decides what differs; the desk only lines the sites up, most wrong facts first
  function listings(L, D, db, today) {
    const items = (db && db.items) || {}, profile = Object.assign({}, D.PROFILE, (db && db.profile) || {}), out = []; let held = 0;
    D.DIRS.forEach(d => {
      const it = items[d.slug] || D.START[d.slug] || { base: "none", checked: "" }, rows = L.compare(profile, d, it), st = L.statusOf(it, rows), due = L.nextCheck(it, st, today), fix = rows.filter(r => r.state === "differs");
      if (due > today && !fix.length) return; if (d.hold || /^jack only/i.test(d.who || "")) { held++; return; }
      const names = fix.map(r => r.label);
      const jack = /^jack changes/i.test(d.who || "");
      out.push({ id: `listing:${d.slug}:${it.checked || it.changed || "new"}`, title: d.name, sub: fix.length ? `${fix.length} ${fix.length === 1 ? "fact differs" : "facts differ"}: ${names.join(", ")}` : st === "none" ? "Not listed yet, or never checked" : "Time to look again", fixes: fix.length, facts: fix.map(r => [r.label, r.seen, r.correct || r.why]), due, page: it.url || d.find, st,
        steps: fix.length ? ["Open the page in Listing Sync. Yellow marks what is wrong.", jack ? "Jack changes these facts. Copy the right values for him, then tap Needs Jack." : "Copy the right value for each one into the site's own form.", "Mark it fixed in Listing Sync too, so the check date moves."] : ["Search for us on the site.", "Paste what you find into Listing Sync, Check a page.", "Nothing there? Fill the ready form in Listing Sync."], open: { label: "Open Listing Sync", page: "listing-sync.html" } });
    });
    out.sort((a, b) => b.fixes - a.fixes || (a.due < b.due ? -1 : 1)); out.held = held; return out;
  }

  // ---- Media Desk decides the next step; only the VA's steps become tasks, Jack's are counted
  function ads(C, D, events, today) {
    const st = C.build(D, list(events)), out = []; let jack = 0;
    st.buys.forEach(b => {
      const n = C.next(b, D, today); if (n.who === "Jack") { jack++; return; } if (n.who !== "VA" || (n.due && V.diff(today, n.due) > 10)) return;
      const t = n.id === "place" ? C.orderTime(b.slot) : ""; out.push({ id: `ad:${b.id}:${n.id}`, title: n.text, sub: `${b.o.name}, runs ${V.short(b.run)}`, due: n.due || "", clock: t || "", steps: ["Open the ad in Media Desk.", n.id === "place" ? "Copy the order Jack approved and send it from our email yourself." : "Do the step shown there.", "Log it there, then tap Done here."], open: { label: "Open Media Desk", page: "media-desk.html" } });
    });
    out.jack = jack; return out;
  }

  // ---- Partner Pages decides who is due; rank is its own
  function partners(P, rows, offers, now) {
    return list(rows).map(p => ({ p, n: P.nextStep(p, offers, now) })).filter(x => x.n.due).sort((a, b) => a.n.rank - b.n.rank || (a.p.name < b.p.name ? -1 : 1)).map(x => ({
      id: `partner:${x.p.id}:${(x.p.last_touch_at || x.p.live_at || x.p.created_at || "new").slice(0, 10)}:${x.n.rank}`, title: x.p.name, sub: [P.channel(x.p).name, x.p.city].filter(Boolean).join(", "), todo: x.n.text, contact: x.p.contact || "", phone: x.p.phone || "", sample: /^sample/i.test(x.p.name),
      steps: [x.n.text, "Write down what they said.", "Mark the check-in in Partner Pages too, so the next one is timed right."], open: { label: "Open Partner Pages", page: "partner-pages.html" } }));
  }

  // ---- Mail: anything leaving within two working days
  const PIECE = { card1: "First postcard", card2: "Second postcard", letter: "Letter", permit: "Permit" };
  function mail(blocks, rows, work, today) {
    const soon = V.workAfter(today, 2), out = [], near = d => d && d <= soon && V.diff(d, today) <= 5;
    list(blocks).forEach(b => list(b.cards).forEach(c => { const n = list(c.ids).length; if (n && near(c.date)) out.push({ id: `mail:${b.name}:${c.key}`, title: `${n} ${(PIECE[c.key] || "card").toLowerCase()}s`, sub: b.name, due: c.date, n, sample: !b.live, page: "block-builder.html", from: "Block Builder" }); }));
    const by = {}, gone = new Set(list(rows).filter(r => r.kind === "undo").map(r => r.undoes));
    list(rows).filter(r => r.kind === "plan_mail" && !gone.has(r.rid) && near(r.until)).forEach(r => { const x = by[r.until] = by[r.until] || { n: 0, sample: false }; x.n += list(r.ids).length; x.sample = x.sample || /^sample/i.test(r.name || ""); });
    Object.keys(by).forEach(d => out.push({ id: "mail:radar:" + d, title: `${by[d].n} first postcards`, sub: "Offices picked in Radar, dense buildings first", due: d, n: by[d].n, sample: by[d].sample, page: "radar.html", from: "Radar" }));
    list(work).filter(w => w.kind === "mail_drop").forEach(w => out.push({ id: "work:" + w.id, title: w.title, sub: w.detail || "", due: (w.due_at || "").slice(0, 10), app: true }));
    return out.map(t => Object.assign({ steps: t.app ? ["Open the task in the Assistant desk.", "Check the mailing went out, then mark it Sent there."] : [`Count the stack: ${t.n} pieces.`, "Check one card by eye: address side up, code prints clean, nothing smudged.", t.due <= today ? "Take it to the post office before the last pickup." : `It leaves ${V.long(t.due)}. Get it banded and ready today.`], open: t.app ? { label: "Open Tasks", tab: "work" } : { label: "Open " + t.from, page: t.page } }, t));
  }

  const REPLY_KIND = { cold_reply: ["A business answered", "Call or email back and offer a walkthrough."], inbox: ["Message", "Your reply waits for the owner's OK."], text_reply: ["Text", "Your reply waits for the owner's OK."], quote_followup: ["Quote follow-up", "Questions, a start date, or a no."], lead_new: ["New lead", "Work it in Leads."] };
  function replies(work, convs) {
    const w = list(work).filter(x => REPLY_KIND[x.kind]).map(x => ({ id: "work:" + x.id, title: x.title, sub: REPLY_KIND[x.kind][0], due: (x.due_at || "").slice(0, 10), quote: x.detail || "", steps: [REPLY_KIND[x.kind][1], "Finish it in the Assistant desk, then tap Answered."], open: { label: "Open Tasks", tab: "work" }, rank: x.kind === "cold_reply" ? 0 : 1, sample: x.sample }));
    const c = list(convs).filter(x => x.waiting > 0).map(x => ({ id: `conv:${x.key}:${x.last_at}`, title: x.label, sub: "Text waiting", quote: x.last_body, steps: ["Open the thread and answer what they asked.", "Your reply waits for the owner's OK."], open: { label: "Open Texts", tab: "inbox" }, rank: 0.5, at: x.last_at, sample: x.sample }));
    return w.concat(c).sort((a, b) => a.rank - b.rank || ((a.at || a.due || "") < (b.at || b.due || "") ? -1 : 1));
  }

  return { CITIES, radar, walk, addPhones, listings, ads, partners, mail, CITIES_CHECKED, CITY_STATUS, replies };
});
