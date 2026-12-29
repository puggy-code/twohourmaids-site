// Sample walkthroughs for ?demo=1. Made-up businesses, no real people. The prices are what the real rate card gives for these counts on 2026-12-22
// (sameDayProposal.test.ts works each one out again with the full card and fails if one is off).
import { addDays, addBusinessDays, liveKey, fingerprint, keepPrice, priceVisit } from './same-day-proposal-core/sameDayProposal.js';

const price = (cleaning, travel, floor) => ({ kind: 'price', per_visit_cents: cleaning + travel, cleaning_cents: cleaning, drive_fee_cents: travel, minimum_applied: floor });
const slot = (day, start, end, who) => ({ start: day + 'T' + start, end: day + 'T' + end, who });

export function samples(now, card) {
  const today = now.slice(0, 10), ago = (n) => addDays(today, -n), next = addBusinessDays(today, 1);
  const list = [
    { id: 's-dental', source: 'Walk Day', business: 'Sample Dental Office', address: '100 Sample Ave, Suite 210, Minneapolis', zip: '55402', contact: 'Front desk manager', phone: '', wanted_at: today + 'T09:20', walk: { notes: 'Asked for a walkthrough at the front desk. Their cleaner stops at the end of January.' } },
    { id: 's-books', source: 'Walk Day', business: 'Sample Accounting Office', address: '100 Sample Ave, Suite 340, Minneapolis', zip: '55402', contact: 'Office manager', wanted_at: ago(1) + 'T13:05', slot: slot(next, '09:00', '09:45', 'Jack'), walk: { type: 'office', notes: 'Wants evenings.' } },
    { id: 's-clinic', source: 'Walk Day', business: 'Sample Medical Clinic', address: '250 Sample Pkwy, Edina', zip: '55435', contact: 'Practice manager', title: 'Practice manager', wanted_at: ago(1) + 'T10:15', slot: slot(today, '09:00', '09:45', 'Jack'), walked_at: today + 'T09:52',
      walk: { type: 'medical', sqft: 9400, restrooms: 5, fixtures: 17, kitchens: 1, offices: 11, conference: 1, entrances: 2, floors: 1, hard_pct: 70, frequency: '3x_week', package: 'standard', time_window: 'After 6 PM', days: 'Monday, Wednesday, Friday', access: 'Sign in with the building desk',
        needs: [{ key: 'floor_care', note: 'Wax the front hall once a year', separate: true }], priorities: ['Restrooms ready before the first patient', 'Someone who answers the same day', 'Proof the work was done'] },
      photos: [{ id: 'sample-lobby', caption: 'Front lobby', show: true }, { id: 'sample-restroom', caption: 'Patient restroom', show: true }, { id: 'sample-break', caption: 'Staff breakroom', show: true }], _live: price(34500, 0, false) },
    { id: 's-gym', source: 'Postcard page', business: 'Sample Fitness Studio', address: '75 Sample Rd, Bloomington', zip: '55420', contact: 'Owner', wanted_at: ago(2) + 'T15:30', slot: slot(today, '10:15', '11:00', 'Jack'), walked_at: today + 'T10:58',
      walk: { type: 'fitness', sqft: 5200, restrooms: 4, fixtures: 12, kitchens: 0, offices: 1, conference: 0, entrances: 1, floors: 1, hard_pct: 60, frequency: '3x_week', package: 'complete', time_window: 'After 9 PM', needs: [{ key: 'day_porter', note: 'Noon restroom check', unit: 'visit' }], priorities: ['Locker rooms'] }, _live: price(21354, 0, true) },
    { id: 's-law', source: 'Phone call', business: 'Sample Law Office', address: '12 Sample Sq, St. Paul', zip: '55101', contact: 'Office administrator', wanted_at: ago(1) + 'T09:40', slot: slot(today, '13:00', '13:45', 'Manager'), walked_at: today + 'T13:40',
      walk: { type: 'office', sqft: 3400, restrooms: 2, kitchens: 1, offices: 7, conference: 2, entrances: 1, floors: 1, hard_pct: 20, frequency: 'weekly', package: 'standard', time_window: 'After 5 PM', days: 'Friday', priorities: ['Conference room ready for Monday'] }, _yes: 'Manager' },
    { id: 's-pm', source: 'Walk Day', business: 'Sample Apartment Building', address: '900 Sample Ln, Bloomington', zip: '55420', contact: 'Property manager', wanted_at: ago(6) + 'T11:00', walked_at: ago(3) + 'T10:20',
      walk: { type: 'common_area', sqft: 11800, restrooms: 2, fixtures: 6, kitchens: 1, offices: 1, conference: 0, entrances: 3, floors: 4, stair_flights: 8, laundry_rooms: 4, trash_rooms: 4, hard_pct: 35, frequency: '3x_week', package: 'standard', time_window: 'Mornings' }, _live: price(34500, 0, false), _yes: 'Jack', _sent: 2 },
    { id: 's-church', source: 'Walk Day', business: 'Sample Church', address: '40 Sample St, Plymouth', zip: '55447', contact: 'Church office', wanted_at: ago(9) + 'T14:00', walked_at: ago(6) + 'T09:50',
      walk: { type: 'worship', sqft: 9000, restrooms: 4, kitchens: 1, offices: 4, conference: 2, entrances: 2, floors: 2, hard_pct: 40, frequency: 'weekly', package: 'standard', time_window: 'Mondays' }, _live: price(21354, 0, true), _yes: 'Manager', _sent: 5, log: [{ at: ago(3) + 'T10:00', what: 'call', note: 'Board meets on the first Tuesday.' }] },
    { id: 's-shop', source: 'Website', business: 'Sample Showroom', address: '600 Sample Blvd, Chanhassen', zip: '55317', contact: 'Store manager', wanted_at: ago(16) + 'T12:10', walked_at: ago(13) + 'T14:20',
      walk: { type: 'retail', sqft: 14500, restrooms: 3, fixtures: 8, kitchens: 1, offices: 3, conference: 0, entrances: 2, floors: 1, hard_pct: 90, frequency: '2x_week', package: 'complete', time_window: 'Before 9 AM' }, _live: price(30600, 2000, false), _yes: 'Jack', _sent: 12, log: [{ at: ago(10) + 'T11:00', what: 'call', note: 'Left a message.' }, { at: ago(9) + 'T09:00', what: 'note3' }] },
  ];
  return list.map(({ _live, _yes, _sent, ...v }) => {
    v.sample = true; v.log = v.log || []; if (v.slot) v.booked_at = v.wanted_at;
    if (_live) v.live = { key: liveKey(v), at: v.walked_at, quote: _live };
    if (_yes) {
      const day = _sent ? ago(_sent) : today, p = priceVisit(v, card, today);
      v.approval = { by: _yes, role: _yes === 'Jack' ? 'hq_admin' : 'manager', at: day + 'T15:10', print: fingerprint(v, p), per_visit_cents: p.per_visit_cents, price: keepPrice(p) };
      if (_sent) { v.sent_at = day + 'T15:30'; v.sent_how = 'email'; v.log.unshift({ at: v.sent_at, what: 'sent', note: 'email' }); }
    }
    return v;
  });
}
