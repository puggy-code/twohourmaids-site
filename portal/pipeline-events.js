/* Pipeline events (module pipeline-board, channel-apps-1222, Claude for Jack, 2026-12-22). Tested in src/lib/__tests__/pipelineBoard.test.ts.
   One small shape every marketing tool can speak, and the adapters that read what each tool already saves. Nothing is typed twice.

   THE SHAPE  { office, step, channel, date, tool }  plus, only when known:
     office   one key per office: "city|street|#suite", or "city|street|name" when there is no suite. office() makes it.
     step     lead, card, visit, walkthrough, proposal, won.  Or a mark that moves nobody along: wanted, handed, wait, closed.
     channel  a Channel Control key (walk_ins, facility_postcards ...)
     date     YYYY-MM-DD, the day it happened
     tool     radar, block-builder, walk-day, same-day-proposal, or the name of the next tool that joins
     id       the tool's own row id (the same row read twice counts once)      ref   an id that names the office in that tool
     name, street, suite, city, zip   where the office is. Business names only: never a person, a phone number or an email.
     until    the day something is due (walkthrough day, come-back day, planned visit)     for   what a "handed" row is waiting for: visit or card. On a visit: 'note' (its own mail series goes on, no calls) or 'calls made'
     cents    monthly dollars in cents, only from a price a manager approved     piece  card or letter     plan  true = dated by a plan, nobody confirmed it
     carry    true = the channel is only 'it came from a visit', so the visit's own channel wins
     sample   made-up row     why   the reason, for closed rows     kind   what the place is, in Walk Day's words (office, medical, building ...): picks its starting price
   Pure: no clock, no network, no storage. */
(function (root) {
  'use strict';
  const STEPS = ['lead', 'card', 'visit', 'walkthrough', 'proposal', 'won'];
  const MARKS = ['wanted', 'handed', 'wait', 'closed'];
  const CHANNELS = {
    walk_ins: 'Walk-ins', medical_offices: 'Medical offices', packet_drops: 'Packet drops', churches: 'Churches', group_homes: 'Group homes', facility_postcards: 'Facility postcards', postcards: 'Postcards',
    area_campaigns: 'Area campaigns', letters: 'Letters', data_triggers: 'Permits and licenses', new_tenants: 'New tenants', truman_buildings: 'Office buildings', model_homes: 'Builders', str_hosts: 'Rental hosts',
    phone: 'Phone call', website: 'Website', other: 'Other',
  };
  // Boards are not offices, and home programs have their own path.
  const NOT_OFFICES = new Set(['church_bulletins', 'community_boards', 'new_homeowners', 'new_mover_programs']);
  const day = (s) => { const m = /^\d{4}-\d\d-\d\d/.exec(String(s ?? '')); return m ? m[0] : ''; };
  // a time stamp with a zone is read on the Central clock, so an evening visit stays on its own day
  const localDay = (s) => (/T.*(Z|[+-]\d\d:?\d\d)$/.test(String(s ?? '')) ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(s)) : day(s));

  // ------------------------------------------------------------------ one key per office
  const SHORT = { avenue: 'ave', street: 'st', road: 'rd', drive: 'dr', lane: 'ln', boulevard: 'blvd', parkway: 'pkwy', highway: 'hwy', court: 'ct', place: 'pl', circle: 'cir', trail: 'trl', terrace: 'ter', north: 'n', south: 's', east: 'e', west: 'w',
    northeast: 'ne', northwest: 'nw', southeast: 'se', southwest: 'sw', county: 'co', saint: 'st' };
  const SUITE = /(?:\b(?:suite|ste|unit|rm|room)\b\.?\s*#?\s*|#\s*)([a-z0-9-]+)/i;
  const words = (s) => String(s ?? '').toLowerCase().replace(/\./g, '').replace(/[^a-z0-9#]+/g, ' ').trim().split(' ').filter(Boolean).map((w) => SHORT[w] || w).join(' ');
  const nameKey = (s) => String(s ?? '').toLowerCase().replace(/\b(the|inc|llc|co|company|corp|pa|pllc|ltd)\b\.?|&/g, '').replace(/[^a-z0-9]/g, '');
  const cityKey = (s) => words(s).replace(/ mn$/, '');
  const suiteKey = (s) => String(s ?? '').toLowerCase().replace(/^\s*(?:suite|ste|unit|rm|room)\b\.?/, '').replace(/[^a-z0-9-]/g, '');
  /** { address | street, suite, city, zip, name } -> the parts the key is made of. "100 Main Ave, Suite 210, Edina, MN 55435" reads whole. */
  function place(p) {
    let line = String(p.address ?? p.street ?? '').trim(), suite = suiteKey(p.suite), city = cityKey(p.city), zip = (/\d{5}/.exec(p.zip ?? '') || [''])[0];
    if (p.address != null && !city) {
      const bits = line.replace(/\b(MN|Minnesota)\b\.?/gi, '').replace(/\b(\d{5})(-\d{4})?\s*$/, (m, z) => { zip = zip || z; return ''; }).split(',').map((x) => x.trim()).filter(Boolean);
      if (bits.length > 1 && !SUITE.test(bits[bits.length - 1]) && !/^\d+[a-z]?$/i.test(bits[bits.length - 1])) city = cityKey(bits.pop());
      line = bits.join(', ');
    }
    const m = SUITE.exec(line) || /,\s*(\d+[a-z]?)\s*$/i.exec(line);
    if (m) { suite = suite || suiteKey(m[1]); line = line.slice(0, m.index); }
    return { street: words(line.split(',')[0]), suite, city, zip, name: String(p.name ?? '').trim() };
  }
  function office(p) { return make('lead', '', '', '', place(p), {}).office || ''; }
  /** Walk Day's key, "golden valley|7800 golden valley rd|#210" or "...|officename". */
  function fromWalkKey(key) { const [city, street, tail] = String(key).split('|'); return { street: words(street), city: cityKey(city), suite: (tail || '')[0] === '#' ? suiteKey(tail.slice(1)) : '', tail: (tail || '')[0] === '#' ? '' : tail || '' }; }

  function make(step, channel, date, tool, where, more) {
    const e = { office: '', step, channel: channel || 'other', date: day(date), tool, name: where.name || '', street: where.street || '', suite: where.suite || '', city: where.city || '', zip: where.zip || '', ...more };
    e.office = e.street ? `${e.city || e.zip}|${e.street}|${e.suite ? '#' + e.suite : where.tail || nameKey(e.name)}` : e.ref ? `${tool}|${e.ref}` : '';
    for (const k of Object.keys(e)) if (e[k] === undefined || (e[k] === '' && k !== 'name')) delete e[k];
    return e;
  }
  /** What is wrong with a row somebody else wrote ('' = fine). */
  function check(e) {
    if (!e || typeof e !== 'object') return 'not a row';
    if (!e.office) return 'no office';
    if (!STEPS.includes(e.step) && !MARKS.includes(e.step)) return `unknown step ${e.step}`;
    if (!/^\d{4}-\d\d-\d\d$/.test(e.date || '')) return 'no date';
    if (!e.channel || !e.tool) return 'no channel or tool';
    return '';
  }

  // ------------------------------------------------------------------ Radar: the lead list, and what was logged against it
  /** data = RADAR_DATA, pool = RADAR_POOL, log = radar.log.v1 rows, core = web/radar-core.js (groups records about one business), seen = { ref: first day this board saw it } */
  function fromRadar({ data, pool, log, core, seen, today, sample }) {
    const out = [], where = {}, built = day(data && data.built) || today, s = sample || undefined;
    (pool || []).forEach((b) => b[7].forEach((d) => { where['lf:' + d[0]] = place({ address: b[1], suite: d[2], city: b[2], zip: b[3], name: d[1] }); where['lf:' + d[0]].ch = 'truman_buildings'; }));
    const signals = (data && data.signals) || [];
    signals.forEach((x) => { where[x.id] = { ...place({ address: x.addr || '', suite: x.suite, city: x.city, zip: x.zip, name: x.name }), ch: x.ch }; });
    const lead = (ref, w, ch) => { if (!NOT_OFFICES.has(ch)) out.push(make('lead', ch, (seen && seen[ref]) || built, 'radar', w, { id: 'radar:lead:' + ref, ref, sample: s })); };
    (pool || []).forEach((b) => b[7].forEach((d) => lead('lf:' + d[0], where['lf:' + d[0]], 'truman_buildings')));
    const pooled = new Set((pool || []).map((b) => b[0]));
    // a building whose doors are on the list is already counted door by door
    if (core) core.toLeads(signals, pool || []).forEach((l) => { if (l.sig.every((x) => String(x.src) === 'leads') || (l.seg === 'building' && l.bk && pooled.has(l.bk))) return; l.ids.forEach((id) => { if (where[id]) where[id].lead = l.key; }); lead(l.key, place({ address: l.addr, suite: l.suite, city: l.city, zip: l.zip, name: l.name }), l.ch); });
    else signals.forEach((x) => { if (!(x.seg === 'building' && x.bk && pooled.has(x.bk))) lead(x.id, where[x.id], x.ch); });

    const gone = new Set((log || []).filter((r) => r.kind === 'undo').map((r) => r.undoes));
    (log || []).filter((r) => r.kind !== 'undo' && !gone.has(r.rid) && !NOT_OFFICES.has(r.ch)).forEach((r) => {
      const doors = r.ids.length && /^lf:/.test(r.ids[0]) ? r.ids : [r.ids[0]];   // a handed-over building logs all its doors in one row; other rows are one lead with several record ids
      doors.forEach((ref) => {
        const w = where[ref] || { name: doors.length === 1 ? r.name : '' }, on = localDay(r.on), key = (w.lead && w.lead !== ref ? w.lead : ref), base = { id: `radar:${r.rid}:${ref}`, ref: key, sample: s };
        const add = (step, more, ch, date) => out.push(make(step, ch || r.ch, date || on, 'radar', w, { ...base, id: `${base.id}:${step}`, ...more }));
        if (r.kind === 'visit') add('visit', {}, r.ch === 'truman_buildings' ? 'walk_ins' : r.ch);
        if (r.kind === 'letter') add('card', { piece: 'letter' }, 'letters');
        if (r.kind === 'plan_walk') add('handed', { for: 'visit', until: day(r.until) });
        if (r.kind === 'plan_mail') { if (day(r.until) && day(r.until) <= today) add('card', { piece: 'card', plan: true }, 'facility_postcards', r.until); else add('handed', { for: 'card', until: day(r.until) }); }
        if (r.kind === 'later') add('wait', { until: day(r.until) });
        if (r.outcome === 'interested' || r.outcome === 'referred') add('wanted', {});
        if (r.outcome === 'won') add('won', {});
        if (r.kind === 'skip' || /^(not_interested|bad_info|do_not_contact)$/.test(r.outcome)) add('closed', { why: { not_interested: 'Said no', bad_info: 'Closed or wrong address', do_not_contact: 'Do not contact' }[r.outcome] || r.note || 'Not a fit' });
      });
    });
    return out;
  }

  // ------------------------------------------------------------------ Block Builder: which offices got which card
  /** blocks = saved blocks in the browser ({ kind, live, cards: [{key, date, ids}], mailed: [door] }) or block_campaigns rows with their block_doors as `doors`. Held-back doors are never counted. */
  function fromBlocks(blocks, today) {
    const out = [];
    (blocks || []).filter((b) => b.kind === 'office' && b.status !== 'stopped').forEach((b) => {
      const doors = b.mailed || (b.doors || []).filter((d) => d.arm === 'treat').map((d) => ({ id: `${d.line}|${d.zip}`, address: d.line, zip: d.zip }));
      const by = {}; doors.forEach((d) => { by[d.id] = place({ address: d.address ?? `${d.address1}${d.address2 ? ' ' + d.address2 : ''}`, city: d.city || ' ', zip: d.zip, name: d.company }); });
      (b.cards || b.pieces || []).forEach((p) => {
        const letter = p.key === 'letter'; if (!/^(near|card\d|letter)$/.test(p.key)) return;
        (p.ids || Object.keys(by)).forEach((id) => {
          const w = by[id]; if (!w) return; const base = { id: `block:${b.name}:${p.key}:${id}`, sample: b.live === false || undefined }, ch = letter ? 'letters' : p.key === 'card2' ? 'area_campaigns' : 'postcards';
          if (day(p.date) <= today) out.push(make('card', ch, p.date, 'block-builder', w, { ...base, piece: letter ? 'letter' : 'card', plan: true }));
          else out.push(make('handed', ch, b.starts || b.starts_on || p.date, 'block-builder', w, { ...base, for: 'card', until: day(p.date) }));
        });
      });
    });
    return out;
  }

  // ------------------------------------------------------------------ Walk Day: every door knocked, and what the VA booked
  function fromWalkDay({ visits, va }) {
    const newest = {}, out = [], info = {};
    (visits || []).slice().sort((a, b) => (a.at < b.at ? -1 : 1)).forEach((v) => { newest[v.key + '|' + v.day] = v; });   // same rule as latest() in walk-day-core.js: one row per door per day
    const state = {}, now = (l) => state[l.key + '|' + l.visited + '|' + l.step] === l;
    (va || []).forEach((l) => { state[l.key + '|' + l.visited + '|' + l.step] = l; });   // the newest answer on each step; "reopened" takes one back
    const rested = (v) => (v.place && v.place.postcard ? 'note' : ['call2', 'call3', 'call4'].every((s) => { const l = state[v.key + '|' + v.day + '|' + s]; return l && l.result !== 'reopened'; }) ? 'calls made' : undefined);
    Object.values(newest).filter((v) => v.outcome !== 'undone' && (v.outcome === 'walkthrough' || !NOT_OFFICES.has(v.channel))).forEach((v) => {
      const w = { ...fromWalkKey(v.key), name: v.name || (v.place && v.place.name) || '', zip: (/^\d{5}/.exec((v.place && v.place.zip) || '') || [''])[0] }, base = { ref: v.key, sample: v.sample || undefined, kind: (v.place && v.place.kind) || undefined };
      info[v.key + '|' + v.day] = { w, ch: v.channel, sample: base.sample };
      const add = (step, more) => out.push(make(step, v.channel, v.day, 'walk-day', w, { ...base, id: `walk:${v.id}:${step}`, ...more }));
      add('visit', { for: rested(v) });
      if (v.outcome === 'walkthrough') add('wanted', {});
      if (v.outcome === 'come_back') add('wait', { until: day(v.follow) || undefined, for: 'visit' });
      if (v.outcome === 'said_no' || v.outcome === 'do_not_contact') add('closed', { why: v.outcome === 'said_no' ? 'Said no' : 'Do not contact' });
    });
    (va || []).forEach((l, i) => {
      if (!now(l)) return;
      const f = info[l.key + '|' + l.visited] || { w: { ...fromWalkKey(l.key), name: '' }, ch: 'walk_ins' }, base = { ref: l.key, sample: f.sample, id: `walkva:${l.key}:${l.visited}:${l.step}:${i}` };
      if (l.result === 'booked') out.push(make('walkthrough', f.ch, localDay(l.at) || l.visited, 'walk-day', f.w, base));
      if (l.result === 'said_no' || l.result === 'do_not_contact') out.push(make('closed', f.ch, localDay(l.at) || l.visited, 'walk-day', f.w, { ...base, why: l.result === 'said_no' ? 'Said no' : 'Do not contact' }));
    });
    return out;
  }

  // ------------------------------------------------------------------ Same-day proposal: walkthroughs, proposals and wins
  const PER_MONTH = { daily: 21.7, '3x_week': 13, '2x_week': 8.7, weekly: 4.3, biweekly: 2.2, monthly: 1 };   // RC_FREQUENCIES in commercialRateCard.ts; a test keeps them equal
  const SOURCE_CH = { 'walk day': 'walk_ins', 'postcard page': 'facility_postcards', 'phone call': 'phone', phone: 'phone', website: 'website' };
  function monthlyCents(v) { const a = v.approval, m = PER_MONTH[v.walk && v.walk.frequency]; return a && a.per_visit_cents > 0 && m ? Math.round(a.per_visit_cents * m) : undefined; }
  function fromProposals(visits, today) {
    const out = [];
    (visits || []).forEach((v) => {
      const wd = /^wd-(.*\|.*\|.*)$/.exec(v.id), p = place({ address: v.address || '', zip: v.zip, name: v.business }), k = wd && fromWalkKey(wd[1]);
      const w = k ? { ...k, zip: p.zip, name: v.business } : p, ch = SOURCE_CH[String(v.source || '').toLowerCase()] || 'other', base = { ref: v.id, sample: v.sample || undefined, cents: monthlyCents(v), carry: ch === 'walk_ins' || undefined };
      const add = (step, date, more) => out.push(make(step, ch, localDay(date), 'same-day-proposal', w, { ...base, id: `sdp:${v.id}:${step}`, ...more }));
      if (v.wanted_at) add('wanted', v.wanted_at);
      const slot = day(v.slot && v.slot.start), walked = day(v.walked_at);
      if (slot || walked) { const booked = day(v.booked_at), on = booked || walked || slot; add('walkthrough', on > today ? today : on, { until: walked || slot, plan: booked || walked ? undefined : true }); }
      if (v.sent_at) add('proposal', v.sent_at);
      if (v.outcome === 'won') add('won', v.outcome_at || v.sent_at);
      if (v.outcome === 'not_now') add('closed', v.outcome_at || v.sent_at, { why: 'Not now' });
    });
    return out;
  }

  // ------------------------------------------------------------------ files, so two computers can be read together
  const COLS = ['office', 'step', 'channel', 'date', 'tool', 'id', 'ref', 'name', 'street', 'suite', 'city', 'zip', 'until', 'for', 'cents', 'piece', 'plan', 'carry', 'sample', 'why', 'kind'];
  function toCsv(rows, cols) {
    const q = (v) => { v = String(v ?? ''); if (/^[=+@\t\r]|^-(?!\d)/.test(v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, C = cols || COLS;
    return [C.join(',')].concat(rows.map((r) => C.map((c) => q(r[c])).join(','))).join('\r\n') + '\r\n';
  }
  function parseCsv(text) {
    const rows = []; let row = [], cur = '', q = false; text = String(text).replace(/^﻿/, '') + '\n';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { row.push(cur); cur = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; } else cur += c;
    }
    const head = (rows.shift() || []).map((h) => h.trim());
    return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').replace(/^'(?=[=+@-])/, '')])));
  }
  /** A file dropped on the board: its own export, or Radar's log, walking list or mail list. -> { rows, bad, kind } */
  function fromFile(text, ctx) {
    const raw = parseCsv(text), has = (...k) => raw.length && k.every((x) => x in raw[0]);
    if (has('office', 'step', 'tool', 'date')) {
      const rows = raw.map((r) => { const e = {}; COLS.forEach((c) => { if (r[c]) e[c] = c === 'cents' ? Number(r[c]) || undefined : c === 'plan' || c === 'sample' || c === 'carry' ? r[c] === 'true' : r[c]; }); return e; });
      return { kind: 'Pipeline Board file', rows: rows.filter((e) => !check(e)), bad: rows.filter(check).length };
    }
    if (has('on', 'kind', 'ids', 'outcome')) { const log = raw.map((r, i) => ({ ...r, rid: `file-${r.on}-${r.kind}-${r.ids.split(' ')[0]}-${i}`, ids: r.ids.split(' ').filter(Boolean) })); return { kind: 'Radar log', rows: fromRadar({ ...ctx, log }).filter((e) => e.step !== 'lead' && !check(e)), bad: 0 }; }
    if (has('radar_id', 'address', 'day')) return { kind: 'Radar walking list', rows: raw.map((r) => make('handed', r.channel, ctx.today < r.day ? ctx.today : r.day, 'radar', place(r), { id: `walklist:${r.day}:${r.radar_id}`, ref: r.radar_id, for: 'visit', until: r.day })).filter((e) => !check(e)), bad: 0 };
    if (has('radar_id', 'business', 'first_card_on')) return { kind: 'Radar mail list', rows: raw.map((r) => { const past = r.first_card_on <= ctx.today; return make(past ? 'card' : 'handed', 'facility_postcards', past ? r.first_card_on : ctx.today, 'radar', place({ ...r, name: r.business === 'Office Manager' ? '' : r.business }), { id: `maillist:${r.first_card_on}:${r.radar_id}`, ref: r.radar_id, ...(past ? { piece: 'card', plan: true } : { for: 'card', until: r.first_card_on }) }); }).filter((e) => !check(e)), bad: 0 };
    return { kind: '', rows: [], bad: raw.length };
  }

  const api = { STEPS, MARKS, CHANNELS, COLS, PER_MONTH, place, office, nameKey, fromWalkKey, make, check, fromRadar, fromBlocks, fromWalkDay, fromProposals, monthlyCents, toCsv, parseCsv, fromFile };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PipelineEvents = api;
})(typeof window !== 'undefined' ? window : globalThis);
