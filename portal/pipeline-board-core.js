/* Pipeline Board math (module pipeline-board, channel-apps-1222, Claude for Jack, 2026-12-22). Tested in src/lib/__tests__/pipelineBoard.test.ts.
     join()     events from every tool -> one record per office, however many tools name it
     board()    the six steps: offices, monthly dollars, share that moves on, usual days, for one channel and one stretch of days
     stuck()    offices past the usual wait, with the tool that owns the next move
     weeks(), channels(), visitPace(), cardPace()
   An office counts once per step. A step is counted only when a tool recorded it: a proposal never invents a visit.
   A step whose tool gave nothing comes back `missing`, never 0. Pure: no clock, network or storage. */
(function (root) {
  'use strict';
  const E = typeof module !== 'undefined' && module.exports ? require('./pipeline-events.js') : root.PipelineEvents;
  const STEPS = [
    { key: 'lead', label: 'Lead found', verb: 'found', main: 'radar', also: [] },
    { key: 'card', label: 'Card mailed', verb: 'mailed', main: 'block-builder', also: ['radar'] },
    { key: 'visit', label: 'Visited', verb: 'visited', main: 'walk-day', also: ['radar'] },
    { key: 'walkthrough', label: 'Walkthrough booked', verb: 'booked', main: 'same-day-proposal', also: ['walk-day'] },
    { key: 'proposal', label: 'Proposal out', verb: 'sent', main: 'same-day-proposal', also: [] },
    { key: 'won', label: 'Account won', verb: 'won', main: 'same-day-proposal', also: ['radar'] },
  ];
  // Tools whose page is on the site. A tool that is not there yet gets its name in plain text, never a link to a page that is not found. Add it here when its page goes on the site list.
  const ON_SITE = ['walk-day'];
  const canOpen = (tool) => ON_SITE.includes(tool);
  const TOOLS = { radar: { name: 'Radar', page: 'radar.html' }, 'block-builder': { name: 'Block Builder', page: 'block-builder.html' }, 'walk-day': { name: 'Walk Day', page: 'walk-day.html' }, 'same-day-proposal': { name: 'Same-Day Proposal', page: 'same-day-proposal.html' } };
  // Days an office may sit before it is called stuck. From the 7-touch (visit on day 21, last call 22 days after it) and the proposal follow-up (last email day 10), with a few days of slack.
  const LIMITS = { handed: 3, card: 28, visit: 25, wanted: 2, walkthrough: 1, proposal: 14 };
  const TARGETS = { visitsADay: 50, visitsFrom: '2027-01-15', cardsAMonth: 4000, cardsFrom: '2027-01-07' };
  // January's postcard offices are mailed from a list kept on the office Mac. No count of what went out reaches this board, so it says so instead of showing a shortfall.
  const APART = { from: '2027-01-01', to: '2027-01-31', cards: 4000, say: 'The 4,000 January postcards (USPS Marketing Mail) are not counted on this board. They are tracked apart, on the office Mac.' };
  const apart = (a, b) => (a <= APART.to && b >= APART.from ? APART.say : '');
  const HOLIDAYS = new Set(['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-11-26', '2027-12-24', '2028-01-01']);

  const dt = (s) => new Date(s + 'T12:00:00Z'), iso = (d) => d.toISOString().slice(0, 10);
  const addDays = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
  const diff = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
  const isWork = (s) => { const w = dt(s).getUTCDay(); return w > 0 && w < 6 && !HOLIDAYS.has(s); };
  const workdays = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) if (isWork(d)) out.push(d); return out; };
  const monday = (s) => addDays(s, -((dt(s).getUTCDay() + 6) % 7));
  const monthEnd = (s) => iso(new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0)));
  /** The working days a month's cards are spread over. In the month the mail starts, that is from the first mailing day. */
  const mailDays = (d, from) => { const a = d.slice(0, 8) + '01', b = monthEnd(d); return workdays(from > a && from <= b ? from : a, b); };
  const median = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // ------------------------------------------------------------------ one record per office
  /** Same office when: same key; or same street line and same name (suite written in one tool only); or same street and suite where one tool left the city out; or the same id in one tool. */
  function join(events, today) {
    const seen = new Set(), rows = []; let bad = 0, repeats = 0, ahead = 0;
    events.forEach((e) => { if (E.check(e)) { bad++; return; } if (e.id) { if (seen.has(e.id)) { repeats++; return; } seen.add(e.id); } if (e.date > today) { ahead++; return; } rows.push(e); });
    const up = rows.map((_, i) => i), find = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, tie = (a, b) => { a = find(a); b = find(b); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); };
    const bucket = (key) => { const m = new Map(); rows.forEach((e, i) => { const k = key(e); if (k) (m.get(k) || m.set(k, []).get(k)).push(i); }); return m; };
    bucket((e) => e.office).forEach((is) => is.forEach((i) => tie(is[0], i)));
    bucket((e) => e.ref && `${e.tool}|${e.ref}`).forEach((is) => is.forEach((i) => tie(is[0], i)));
    bucket((e) => e.street && e.name && E.nameKey(e.name).length > 3 && `${e.street}|${E.nameKey(e.name)}`).forEach((is) => {
      const suites = new Set(is.map((i) => rows[i].suite).filter(Boolean));
      if (suites.size < 2) is.forEach((i) => tie(is[0], i));
      else suites.forEach((s) => { const same = is.filter((i) => rows[i].suite === s); same.forEach((i) => tie(same[0], i)); });
    });
    bucket((e) => e.street && e.suite && `${e.street}|${e.suite}`).forEach((is) => {
      const cities = new Set(is.map((i) => rows[i].city).filter(Boolean)); if (cities.size !== 1) return;
      is.filter((i) => !rows[i].city).forEach((i) => tie(is.find((j) => rows[j].city), i));
    });
    const by = new Map();
    rows.forEach((e, i) => { const r = find(i); let o = by.get(r); if (!o) by.set(r, o = { key: e.office, name: '', street: '', suite: '', city: '', zip: '', kind: '', first: {}, ch: '', chans: null, cents: null, events: [], refs: {} }); o.events.push(e); });
    const offices = [...by.values()];
    offices.forEach((o) => {
      o.events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : rank(a.step) - rank(b.step)));
      o.events.forEach((e) => {
        for (const k of ['name', 'street', 'suite', 'city', 'zip', 'kind']) if (!o[k] && e[k]) o[k] = e[k];
        if (e.ref) o.refs[e.tool] = e.ref;
        if (e.sample) o.sample = true;
        if (e.cents) o.cents = e.cents;
        if (E.STEPS.includes(e.step)) { if (!o.first[e.step]) o.first[e.step] = e.date; }
      });
      // a walkthrough that came from a visit belongs to the visit's channel (Same-Day Proposal only knows "Walk Day")
      const v = o.events.find((e) => e.step === 'visit'), chan = (e) => (e.carry && v ? v.channel : e.channel);
      o.chans = new Set(o.events.filter((e) => E.STEPS.includes(e.step) || e.step === 'wanted').map(chan));
      const c = o.events.find((e) => (E.STEPS.includes(e.step) && e.step !== 'lead') || e.step === 'wanted'); o.ch = c ? chan(c) : '';
      // someone Radar logged work on is on its list even when the list has since moved on: the lead is as old as the first thing that happened
      if (o.first.lead) { const t = o.events[0].date; if (t < o.first.lead) o.first.lead = t; }
      o.at = E.STEPS.filter((s) => o.first[s]).pop() || '';
      const last = o.events.filter((e) => e.step === 'closed').pop(), lastStep = o.events.filter((e) => E.STEPS.includes(e.step) && e.step !== 'lead').pop();
      if (last && !o.first.won && !(lastStep && lastStep.date > last.date)) { o.closed = last.date; o.why = last.why || ''; }
    });
    return { offices, bad, repeats, ahead };
  }
  // What to ask the rate card for. A visit says what the place is; otherwise the channel does. Homes, builders and boards have no office price.
  const KIND_OF = { medical_offices: 'medical', churches: 'church', group_homes: '', model_homes: '', str_hosts: '' };
  function startPrice(o, prices, book) {
    if (!prices || !book || o.cents || o.closed) return null;
    const chs = [o.ch, ...(o.chans || [])].filter(Boolean), c = chs.find((x) => x in KIND_OF), kind = o.kind || (c ? KIND_OF[c] : 'office'), p = kind ? prices.forDoor(book, kind, o.zip) : null;
    return p ? p.from : null;
  }
  const rank = (s) => { const i = E.STEPS.indexOf(s); return i < 0 ? 9 : i; };

  // ------------------------------------------------------------------ the six steps
  // credit 'touch' (the default): every channel that touched the office. 'first': only the first contact, so channels add up to the total.
  const inCh = (o, f) => !f || !f.channel || (f.credit === 'first' ? o.ch === (f.channel === NONE ? '' : f.channel) : o.chans.has(f.channel)), NONE = '(none)';
  const inWindow = (d, f) => !!d && (!f.from || d >= f.from) && (!f.to || d <= f.to);
  /** tools: { radar: {state: 'ok'|'missing'|'off', ...} }. A step with no row and its main tool missing has no number. */
  function stepState(s, tools, any) {
    const ok = (t) => tools[t] && tools[t].state === 'ok';
    if (ok(s.main)) { const off = s.also.filter((t) => !ok(t)); return { missing: false, low: off.length ? off : null }; }
    return any ? { missing: false, low: [s.main].concat(s.also.filter((t) => !ok(t))) } : { missing: true, low: [s.main] };
  }
  /** f: { from, to, channel, credit }. Offices whose FIRST day at the step is in the window. */
  function board(J, f, tools) {
    const list = J.offices.filter((o) => inCh(o, f));
    return STEPS.map((s, i) => {
      const here = list.filter((o) => inWindow(o.first[s.key], f)), later = STEPS.slice(i + 1).map((x) => x.key);
      const st = stepState(s, tools, J.offices.some((o) => o.first[s.key]));
      const priced = here.filter((o) => o.cents && !o.closed), moved = later.length ? here.filter((o) => later.some((k) => o.first[k])) : [];
      const next = STEPS[i + 1], gaps = next ? here.filter((o) => o.first[next.key] && o.first[next.key] >= o.first[s.key]).map((o) => diff(o.first[s.key], o.first[next.key])) : [];
      const planned = here.filter((o) => { const es = o.events.filter((e) => e.step === s.key); return es.length && es.every((e) => e.plan); }).length;
      // nobody can be said to have moved on (or not) while the next step's tool is silent
      const blind = !!next && stepState(next, tools, J.offices.some((o) => o.first[next.key])).missing;
      return { ...s, ...st, blind: blind ? next.main : '', count: here.length, offices: here, moved: moved.length, share: here.length >= 20 && !blind ? Math.round(moved.length / here.length * 1000) / 10 : null, days: gaps.length >= 3 ? median(gaps) : null, gaps: gaps.length,
        cents: priced.reduce((a, o) => a + o.cents, 0), priced: priced.length, planned, direct: i ? here.filter((o) => !STEPS.slice(0, i).some((x) => o.first[x.key])).length : 0, last: !next };
    });
  }

  // ------------------------------------------------------------------ stuck
  const WHY = {
    handed_visit: ['No visit logged since it was handed to the walker', 'walk-day', 'Put it on a walking day'], handed_card: ['The card date has passed and no card is on record', 'block-builder', 'Check the mailing'],
    card: ['Mailed, no visit since', 'walk-day', 'Put it on a walking day'], visit: ['Visited, all follow-up days have passed', 'walk-day', 'Finish the calls'], back: ['The come-back day has passed', 'walk-day', 'Go back or let it go'],
    wanted: ['Asked for a walkthrough, no time set', 'same-day-proposal', 'Set a time'], walk_past: ['Walkthrough day has passed, no proposal out', 'same-day-proposal', 'Price it and send it'], proposal: ['Proposal out, no answer yet', 'same-day-proposal', 'Follow up once more'],
  };
  /** What an office waits for today: null when it is won, closed, simply on the list, or still inside the usual wait. */
  function waiting(o, today, limits) {
    const L = { ...LIMITS, ...limits }; if (o.closed || o.first.won || !o.events.length) return null;
    const mark = (step) => o.events.filter((e) => e.step === step).pop(), hold = mark('wait'), last = o.events[o.events.length - 1];
    if (hold && hold.until && hold.until >= today) return null;
    const say = (code, group, since, limit) => { const d = diff(since, today); return d > limit ? { code, group, since, days: d, limit, why: WHY[code][0], tool: WHY[code][1], next: WHY[code][2] } : null; };
    if (o.first.proposal) return say('proposal', 'proposal', o.first.proposal, L.proposal);
    if (o.first.walkthrough) { const w = mark('walkthrough'), on = w.until || w.date; return say('walk_past', 'walkthrough', on, L.walkthrough); }
    const want = mark('wanted'); if (want) return say('wanted', 'visit', want.date, L.wanted);
    const seen = mark('visit'); if (seen && seen.for) return null;   // a note on the January postcard list, or all three calls are made
    if (o.first.visit) { if (hold && hold.until && hold.for === 'visit' && last.date <= hold.until) return say('back', 'visit', hold.until, L.handed); return say('visit', 'visit', o.events.filter((e) => e.step === 'visit').pop().date, L.visit); }
    const h = mark('handed'), missed = h && h.for === 'visit' && h.until && h.until < today && say('handed_visit', o.first.card ? 'card' : 'lead', h.until, L.handed);
    if (missed) return missed;
    if (o.first.card) return say('card', 'card', o.first.card, L.card);
    if (h && h.for === 'card' && h.until && h.until < today) return say('handed_card', 'lead', h.until, L.handed);
    return null;
  }
  /** tools: leave out waits that a silent tool may already have ended. Without Walk Day's visits every mailed office would look stuck. */
  const NEEDS = { card: ['walk-day'], handed_visit: ['walk-day'], handed_card: ['block-builder'], back: ['walk-day'], visit: ['walk-day', 'same-day-proposal'], wanted: ['same-day-proposal'], walk_past: ['same-day-proposal'], proposal: ['same-day-proposal'] };
  function stuck(J, today, f, limits, tools) {
    const known = (w) => w && (!tools || NEEDS[w.code].every((t) => tools[t] && tools[t].state === 'ok'));
    const rows = J.offices.filter((o) => inCh(o, f)).map((o) => ({ o, w: waiting(o, today, limits) })).filter((x) => known(x.w)), groups = {};
    rows.forEach((x) => { (groups[x.w.code] = groups[x.w.code] || { ...x.w, rows: [], cents: 0 }).rows.push(x); groups[x.w.code].cents += x.o.cents || 0; });
    // closest to a sale first, then the longest wait
    const order = ['walk_past', 'wanted', 'proposal', 'back', 'visit', 'card', 'handed_visit', 'handed_card'];
    const list = order.filter((k) => groups[k]).map((k) => { const g = groups[k]; g.rows.sort((a, b) => b.w.days - a.w.days); g.oldest = g.rows[0].w.days; return g; });
    return { list, total: rows.length, byStep: STEPS.reduce((m, s) => { m[s.key] = rows.filter((x) => x.w.group === s.key).length; return m; }, {}) };
  }

  // ------------------------------------------------------------------ by week, by channel
  function weeks(J, today, n, f, tools) {
    const out = []; let m = monday(today);
    for (let i = 0; i < n; i++, m = addDays(m, -7)) { const w = { ...f, from: m, to: addDays(m, 6) }; out.push({ from: m, to: w.to, now: i === 0, steps: board(J, w, tools), cards: pieces(J, m, w.to, f), doors: doors(J, m, w.to, f) }); }
    return out;
  }
  /** One row per channel. With credit 'touch' an office is in the row of every channel that touched it, so rows overlap; with 'first' it is in one row, or in "Not contacted yet". */
  function channels(J, f, tools) {
    const keys = new Set(); J.offices.forEach((o) => { if (f.credit === 'first') keys.add(o.ch || NONE); else o.chans.forEach((c) => keys.add(c)); });
    return [...keys].map((k) => ({ key: k, name: k === NONE ? 'Not contacted yet' : E.CHANNELS[k] || k.replace(/_/g, ' '), steps: board(J, { ...f, channel: k }, tools) }))
      .filter((r) => r.steps.some((s) => s.count)).sort((a, b) => (a.key === NONE) - (b.key === NONE) || [5, 4, 3, 2, 1, 0].reduce((d, i) => d || b.steps[i].count - a.steps[i].count, 0));
  }

  // ------------------------------------------------------------------ against the targets
  function each(J, f, step, fn) { J.offices.forEach((o) => { if (!inCh(o, f)) return; o.events.forEach((e) => { if (e.step === step) fn(o, e); }); }); }
  /** Cards, not offices: an office may get three. The same office on the same day is one card, whichever tools list it. Letters are left out. */
  function pieces(J, from, to, f) { const s = new Set(); let plan = 0; each(J, f, 'card', (o, e) => { const k = o.key + '|' + e.date; if (e.piece === 'letter' || e.date < from || e.date > to || s.has(k)) return; s.add(k); if (e.plan) plan++; }); return { n: s.size, plan }; }
  /** Doors on a day: a second visit to the same office on another day is another door. */
  function doors(J, from, to, f) { const s = new Set(), by = {}; each(J, f, 'visit', (o, e) => { const k = o.key + '|' + e.date; if (e.date < from || e.date > to || s.has(k)) return; s.add(k); by[e.date] = (by[e.date] || 0) + 1; }); return { n: s.size, by }; }
  function visitPace(J, today, T, n) {
    const t = { ...TARGETS, ...T }, d = doors(J, '0000-00-00', '9999-99-99'), started = today >= t.visitsFrom;
    let days = workdays(started ? t.visitsFrom : today, started ? today : addDays(today, 14)); days = [...new Set(days.concat(Object.keys(d.by)))].sort().slice(-(n || 10));
    const done = started ? workdays(t.visitsFrom, today).filter((x) => x < today || d.by[x]) : [], sum = done.reduce((a, x) => a + (d.by[x] || 0), 0);
    return { started, target: t.visitsADay, from: t.visitsFrom, days: days.map((x) => ({ day: x, n: d.by[x] || 0, today: x === today })), average: done.length ? Math.round(sum / done.length * 10) / 10 : null, workdays: done.length, hit: done.filter((x) => (d.by[x] || 0) >= t.visitsADay).length };
  }
  function cardPace(J, today, T) {
    const t = { ...TARGETS, ...T }, a = today.slice(0, 8) + '01', b = monthEnd(today), all = mailDays(today, t.cardsFrom), gone = all.filter((x) => x <= today).length, p = pieces(J, a, b); let run = 0;
    const by = {}; const seen = new Set(); each(J, null, 'card', (o, e) => { const k = o.key + '|' + e.date; if (e.piece === 'letter' || e.date < a || e.date > b || seen.has(k)) return; seen.add(k); by[e.date] = (by[e.date] || 0) + 1; });
    const line = []; for (let d = a; d <= today; d = addDays(d, 1)) { run += by[d] || 0; line.push({ day: d, n: run }); }
    return { started: today >= t.cardsFrom, from: t.cardsFrom, target: t.cardsAMonth, n: p.n, plan: p.plan, should: Math.round(t.cardsAMonth * gone / all.length), left: all.length - gone, perDay: all.length - gone ? Math.ceil(Math.max(0, t.cardsAMonth - p.n) / (all.length - gone)) : 0, month: a, end: b, line, apart: apart(a, b) };
  }

  /** Where the next move for one office is made: { tool, url, label }. */
  function nextMove(o, w, demo) {
    const q = (page, params, hash) => { const p = new URLSearchParams(demo ? { demo: '1', ...params } : params).toString(); return page + (p ? '?' + p : '') + (hash || ''); };
    const sdp = o.refs['same-day-proposal'], sdpUrl = q('same-day-proposal.html', {}, sdp ? '#/v/' + encodeURIComponent(sdp) : '');
    const T = (tool, url, label) => ({ tool, url, label });
    if (o.closed) return T(o.events[o.events.length - 1].tool, '', 'Closed' + (o.why ? ': ' + o.why.toLowerCase() : ''));
    if (o.first.won) return T('same-day-proposal', sdpUrl, 'Won. Open the proposal');
    if (w) return w.tool === 'same-day-proposal' ? T(w.tool, sdpUrl, w.next) : w.tool === 'walk-day' ? T(w.tool, q('walk-day.html', { view: 'desk', tab: w.code === 'visit' ? 'va' : 'day' }), w.next) : T(w.tool, q('block-builder.html', {}), w.next);
    if (o.first.proposal) return T('same-day-proposal', sdpUrl, 'Follow up on the proposal');
    if (o.first.walkthrough) return T('same-day-proposal', sdpUrl, 'Walk it, then price it');
    if (o.events.some((e) => e.step === 'wanted')) return T('same-day-proposal', sdpUrl, 'Set a time');
    const seen = o.events.filter((e) => e.step === 'visit').pop();
    if (o.first.visit) return T('walk-day', q('walk-day.html', { view: 'desk', tab: 'va' }), seen.for === 'note' ? 'A note only. Its postcards go on' : seen.for === 'calls made' ? 'All three calls are made' : 'VA follow-up calls');
    if (o.first.card || o.events.some((e) => e.step === 'handed' && e.for === 'visit')) return T('walk-day', q('walk-day.html', { view: 'desk', tab: 'day' }), 'Visit it');
    if (o.events.some((e) => e.step === 'handed')) return T('block-builder', q('block-builder.html', {}), 'Card goes out on its day');
    return T('radar', q('radar.html', { tab: 'buildings' }), 'Hand it to the walker or the mail');
  }

  const api = { startPrice, STEPS, TOOLS, canOpen, LIMITS, TARGETS, apart, join, board, waiting, stuck, weeks, channels, pieces, doors, visitPace, cardPace, nextMove, inCh, NONE, addDays, diff, isWork, workdays, mailDays, monday, monthEnd, median };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PipelineBoard = api;
})(typeof window !== 'undefined' ? window : globalThis);
