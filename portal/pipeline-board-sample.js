/* Pipeline Board practice data (2026-12-22). Every office, street, date and price is made up, and set in February 2027.
   It is built as the four tools' OWN saved rows and read through the real adapters, so practice and live follow the same path. The rates are invented: they are not a forecast. */
(function (root) {
  'use strict';
  const TODAY = '2027-02-10', B = typeof module !== 'undefined' && module.exports ? require('./pipeline-board-core.js') : root.PipelineBoard;
  function rows() {
    let s = 41; const r = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296, pick = (a) => a[Math.floor(r() * a.length)];
    const CITY = ['Golden Valley', 'St Louis Park', 'Edina', 'Minnetonka', 'Plymouth'], KIND = ['Office', 'Dental', 'Law Office', 'Clinic', 'Studio', 'Insurance', 'Accounting', 'Therapy'], pool = [], all = [];
    for (let b = 1; all.length < 5200; b++) {
      const addr = `${b * 10} Sample Pkwy`, city = CITY[b % 5], zip = '0000' + (b % 5), doors = [];
      for (let i = 0, n = 6 + Math.floor(r() * 16); i < n; i++) { const d = [b * 100 + i, `Sample ${KIND[(b + i) % 8]} ${b}-${i + 1}`, `Ste ${100 + i * 10}`, (b + i) % 8 === 1 || (b + i) % 8 === 3 ? 'clinic' : 'office', '', 1, 1]; doors.push(d); all.push({ d, addr, city, zip }); }
      pool.push([addr.toLowerCase() + '|' + zip, addr, city, zip, 0, 0, doors.length, doors]);
    }
    // cards: a first card, then a second a week later, on mailing days from Dec 31
    const blocks = [], mailDays = ['2026-12-31', ...B.workdays('2027-01-04', '2027-02-26').filter((_, i) => i % 2 === 0)]; let at = 0;
    mailDays.forEach((date, i) => {
      const n = 158 + Math.floor(r() * 44), mailed = all.slice(at, at + n).map((x) => ({ id: String(x.d[0]), kind: 'office', company: x.d[1], address1: x.addr, address2: x.d[2], city: x.city, zip: x.zip })); at += n;
      if (!mailed.length) return; const ids = mailed.map((m) => m.id), second = B.addDays(date, 7);
      blocks.push({ name: `Sample block ${i + 1}`, kind: 'office', live: false, starts: date, mailed, cards: [{ key: 'card1', date, ids }, { key: 'card2', date: B.isWork(second) ? second : B.addDays(second, 1), ids }] });
    });
    // visits: Emily (sales) from Jan 15, mostly doors that already had a card
    const visits = [], va = [], sdp = [], days = B.workdays('2027-01-15', TODAY); let door = 0;
    days.forEach((day, di) => {
      const n = [38, 44, 47, 51, 50, 49, 52, 50, 43, 53, 50, 51, 48, 52, 50, 46, 51, 31][di] || 50;
      for (let i = 0; i < n; i++, door++) {
        if (r() < .03) door++;   // a door the walker passed by
        const x = all[door], q = r(), outcome = q < .66 ? 'left_card' : q < .8 ? 'met_manager' : q < .822 ? 'walkthrough' : q < .9 ? 'come_back' : q < .94 ? 'no_soliciting' : 'said_no';
        const key = `${x.city.toLowerCase()}|${x.addr.toLowerCase()}|#${x.d[2].slice(4)}`, follow = B.addDays(day, 5);
        visits.push({ id: `s${door}`, key, day, at: `${day}T${String(15 + Math.floor(i / 9)).padStart(2, '0')}:${String(10 + i % 9 * 5).padStart(2, '0')}:00Z`, channel: x.d[3] === 'clinic' ? 'medical_offices' : 'walk_ins', outcome, follow: outcome === 'come_back' ? follow : '', name: x.d[1], sample: true });
        if (outcome === 'come_back' && follow < TODAY && r() < .8) visits.push({ ...visits[visits.length - 1], id: `s${door}b`, day: B.isWork(follow) ? follow : B.addDays(follow, 2), at: `${follow}T20:00:00Z`, outcome: 'left_card', follow: '' });
        if (outcome === 'walkthrough') sdp.push({ id: 'wd-' + key, sample: true, source: 'Walk Day', business: x.d[1], address: `${x.addr}, Suite ${x.d[2].slice(4)}, ${x.city}`, zip: x.zip, wanted_at: day + 'T10:00', walk: {} });
      }
    });
    [['Postcard page', 61, 3], ['Phone call', 122, 6], ['Website', 0, 9], ['Postcard page', 240, 15], ['Phone call', 0, 21]].forEach(([source, i, ago], n) => {
      const x = i ? all[1250 + i] : null; sdp.push({ id: 's-in-' + n, sample: true, source, business: x ? x.d[1] : `Sample Showroom ${n}`, address: x ? `${x.addr}, Suite ${x.d[2].slice(4)}, ${x.city}` : `${n + 5} Sample Sq, Edina`, zip: '00002', wanted_at: B.addDays(TODAY, -ago) + 'T11:00', walk: {} });
    });
    // about three walkthroughs a week, then a proposal the same day or the next
    sdp.sort((a, b) => (a.wanted_at < b.wanted_at ? -1 : 1));
    sdp.forEach((v, i) => {
      const from = B.addDays(v.wanted_at.slice(0, 10), 1 + i % 3), slot = B.isWork(from) ? from : B.workdays(from, B.addDays(from, 6))[0]; if (i % 5 === 4) return;
      v.slot = { start: slot + 'T09:00', end: slot + 'T09:45', who: 'Jack' }; v.booked_at = B.addDays(v.wanted_at.slice(0, 10), i % 3 ? 1 : 0); if (slot >= TODAY) return; if (i % 9 === 7) return;
      v.walked_at = slot + 'T09:50'; v.walk = { frequency: pick(['weekly', '2x_week', '3x_week', 'weekly']) };
      v.approval = { per_visit_cents: pick([21354, 24600, 28900, 31800]), at: slot + 'T14:00' }; if (i % 7 === 6) return;
      v.sent_at = slot + 'T15:30'; if (i % 4 === 1 && B.diff(slot, TODAY) > 6) { v.outcome = 'won'; v.outcome_at = B.addDays(slot, 5) + 'T12:00'; } else if (i % 6 === 2) { v.outcome = 'not_now'; v.outcome_at = B.addDays(slot, 2) + 'T12:00'; }
    });
    const log = [{ rid: 'sp1', ids: all.slice(door + 6, door + 20).map((x) => 'lf:' + x.d[0]), ch: 'truman_buildings', kind: 'plan_walk', outcome: 'none', on: '2027-01-28', until: '2027-02-03' }];
    return { radar: { data: { built: '2026-12-22', signals: [] }, pool, log, seen: null, sample: true }, blocks, walk: { visits, va }, sdp };
  }
  const api = { TODAY, rows };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PipelineSample = api;
})(typeof window !== 'undefined' ? window : globalThis);
