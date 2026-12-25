/* Walk Day settings: channels, words, cities. Owner: Jack (built by Claude 2026-12-22). Pure data; the rules live in walk-day-core.js.
   WORDS: every line is copied from its source and says where from ("src"). {me} is the walker's first name. A part inside [[ ]] claims a crew
   nearby or existing accounts, so it is only shown when the manager ticks "Our crew is cleaning near here that day".
   CITIES: no city has yet said in writing that talking at a front desk is fine, so nothing here is "clear". A clear or held permit is added in the
   Permits tab, never here. Jack 2026-12-22: show every stop and warn, don't block. A manager can still block a city there. */
(function (root) {
  "use strict";
  var FIELD_KIT = "field kit (bos_field_kit.py)", WALKINS = "walk-ins script (bos_walkins.py)";

  // who to ask for + the line, by kind of place
  var KINDS = {
    office: { label: "Office", ask: "the office manager", window: "9-11 or 2-4 is best", src: WALKINS,
      say: "Hi, I'm {me} with Two Hour Maids. [[Our team already cleans a couple blocks over every week. ]]Who handles the cleaning here? I'll leave this with you, no pitch today." },
    building: { label: "Office building", ask: "the building or property manager", window: "10-4", src: WALKINS,
      say: "Hi, I'm {me} with Two Hour Maids. [[We already clean a few buildings around here. ]]Is the property manager in? We do common areas and turnovers. Can I leave this for them?" },
    medical: { label: "Medical or dental", ask: "the practice manager", window: "11-1 or 2-3:30, never the first hour", src: WALKINS,
      say: "Hi, I'm {me} with Two Hour Maids. [[Our team already cleans a couple blocks over every week. ]]Who handles the cleaning contract here, the practice manager? I'll just leave this with you, I know you're busy." },
    realty: { label: "Real estate office", ask: "the office manager", window: "10-3", src: FIELD_KIT,
      say: "Hi, I'm with Two Hour Maids. We clean homes before listing photos and after moves. Could I leave this folder for your agents?" },
    pm: { label: "Property manager", ask: "whoever handles vendors or turnovers", window: "10-3", src: FIELD_KIT,
      say: "Hi, I'm with Two Hour Maids. We clean unit turnovers and common areas. Could I leave this folder for the manager?" },
    retail: { label: "Shop", ask: "the store manager", window: "10-11:30", src: WALKINS,
      say: "Hi, I'm {me} with Two Hour Maids[[, our team cleans nearby every week]]. Is the manager around? No pitch today, I'll just leave this so you have it." },
    church: { label: "Church office", ask: "the church administrator", window: "Tuesday to Thursday mornings", src: "churches runbook, step 12",
      say: "Dropping off a one-page summary for whoever handles cleaning. Could you give it to them?" },
    church_board: { label: "Church board", ask: "the church office", window: "office hours", src: FIELD_KIT,
      say: "Hi, I'm with Two Hour Maids, a local house cleaning company. Could I put one card on your community board?" },
    board: { label: "Community board", ask: "staff at the counter", window: "any open hour", src: FIELD_KIT,
      say: "Hi, I'm with Two Hour Maids, a local house cleaning company. Could I put one card on your community board?" },
    library: { label: "Library board", ask: "the branch desk", window: "any open hour", src: FIELD_KIT,
      say: "Hi, I'm with Two Hour Maids, a local house cleaning company. Could I put one card on your community board?" },
    childcare: { label: "Childcare", ask: "the director", window: "9:30-11 or 1-3, never drop-off or pick-up", src: WALKINS,
      say: "Hi, I'm {me} with Two Hour Maids. I'll be quick, I know it's busy. [[Our team cleans in the area every week. ]]Could I leave this for the director? We clean after hours, so the kids never see us." },
    group_home: { label: "Booked walk-through", ask: "the program director", window: "the booked time", src: "group homes runbook, step 12",
      say: "No opening line needed: they booked this visit. Ask who is on site during visits, and wash your hands the way the house asks." }
  };

  /* permit: "talk"    a sales conversation at a front desk: the city's permit status is shown before and at the stop
             "invited" they booked us: no permit note
     gate:   "office_yes" only after the office said yes; "booked" only a booked walk-through; "library_ok" library branches need their own OK first
     facility: ranks first and follows the 7-touch (visit = touch 4). minutes: quick drop, starting guess. */
  var CHANNELS = {
    walk_ins: { name: "Walk-ins", noun: "office", facility: true, permit: "talk", days: [1, 2, 3, 4, 5], drop: "Left packet", max: 2, again: 12,
      bring: [["Letter one-pager", 1], ["4 x 6 card", 1], ["Business card, clipped on", 1]],
      rules: ["Front door only, never past reception.", "Write the front-desk person's name on the sheet.", "Leave at once if asked."], runbook: "steps 10 to 12" },
    medical_offices: { name: "Medical offices", noun: "office", facility: true, permit: "talk", days: [1, 2, 3, 4, 5], drop: "Left packet", max: 2, again: 12,
      bring: [["Letter one-pager", 1], ["4 x 6 card", 1], ["Business card, clipped on", 1]],
      rules: ["Off-peak hours only.", "Ask who cleans now and how often.", "No treats or gifts at the desk."], runbook: "step 9" },
    packet_drops: { name: "Packet drops", noun: "packet", facility: true, permit: "talk", days: [1, 2, 3, 4, 5], drop: "Handed over packet", max: 2, again: 12,
      bring: [["Packet: folder, insert, card", 1]],
      rules: ["Hand it over only if the person agrees.", "Never leave anything at a door.", "Note the person's role."], runbook: "steps 6 to 8" },
    churches: { name: "Churches", noun: "church", facility: true, permit: "talk", days: [2, 3, 4], drop: "Left one-pager", max: 2, again: 12,
      bring: [["Church one-pager", 1]],
      rules: ["Leave the paper and go, no pitch.", "Write down who took it.", "Never during a service or funeral."], runbook: "step 12" },
    group_homes: { name: "Group homes", noun: "walk-through", facility: true, permit: "invited", gate: "booked", days: [1, 2, 3, 4, 5], drop: "Walk-through done", max: 9, again: 0,
      bring: [["Certificate of insurance, once Jack has the new one", 1], ["Hand sanitizer", 1]],
      rules: ["Booked walk-throughs only, never a cold visit to a home.", "Stay out of resident rooms unless asked.", "Note locks, keys and house rules."], runbook: "step 12" },
    church_bulletins: { name: "Church boards", noun: "board", facility: false, permit: "talk", gate: "office_yes", days: [1, 2, 3, 4, 5], drop: "Card is up", photo: true, max: 99, again: 28,
      bring: [["Church board card, its own QR", 1], ["Push pins", 2]],
      rules: ["Only where the office already said yes.", "Pin neatly, then take a photo.", "Take the card down if the office asks."], runbook: "step 10" },
    community_boards: { name: "Community boards", noun: "board", facility: false, permit: "talk", gate: "library_ok", days: [1, 2, 3, 4, 5], drop: "Card is up", photo: true, max: 99, again: 28,
      bring: [["Board card, labeled with the board id", 1], ["Push pins", 2]],
      rules: ["Ask first where the board is private.", "One card, no tape on glass or walls.", "Take a photo of the card on the board."], runbook: "step 8" }
  };
  var KIND_CHANNEL = { office: "walk_ins", building: "walk_ins", medical: "medical_offices", realty: "packet_drops" };

  // City rows come from the shared list in bridge-os specs/emily-sales-kit/permits.json (scripts/build-walk-day-permits.py). None of them opens a city.
  var CITIES = root.WalkDayPermits || (typeof require !== "undefined" ? require("./walk-day-permits.js") : {});

  // Emily's sales kit (specs/emily-sales-kit). Every door: one desk packet. Folder: only for a manager she meets.
  var KIT = { channels: ["walk_ins", "medical_offices", "packet_drops"], insert: { building: "building", pm: "building" },
    packet: "Insert, desk card and business card, clipped together", folder: "Only for managers you meet. Expert sheet and references. The insurance certificate goes in once Jack has the new one" };   // medical and dental get the regular office packet (Jack 2026-12-22)

  // Days most offices are shut. Edit here; the plan skips them.
  var HOLIDAYS = { "2027-01-18": "Martin Luther King Jr. Day", "2027-02-15": "Presidents Day", "2027-05-31": "Memorial Day", "2027-06-18": "Juneteenth (observed)", "2027-07-05": "Independence Day (observed)", "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving", "2027-11-26": "Day after Thanksgiving", "2027-12-24": "Christmas Eve" };

  // Leaving when asked is part of every visit.
  Object.keys(CHANNELS).forEach(function (k) { if (CHANNELS[k].permit === "talk" && CHANNELS[k].rules.indexOf("Leave at once if asked.") < 0) CHANNELS[k].rules.push("Leave at once if asked."); });

  // Downtown ZIPs, the same list Radar uses (bridge-os team module + 55101). Shared buildings there mostly need a badge, and the landlord usually buys the cleaning.
  var DOWNTOWN = ["55401", "55402", "55415", "55101"];

  var api = { KINDS: KINDS, CHANNELS: CHANNELS, KIND_CHANNEL: KIND_CHANNEL, CITIES: CITIES, HOLIDAYS: HOLIDAYS, KIT: KIT, DOWNTOWN: DOWNTOWN };
  root.WalkDayData = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
