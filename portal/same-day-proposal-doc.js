// The one-page proposal: a picture of their space, the price, one sentence on what we do, a line to sign (Jack, 2026-12-28: "less text, more easy flowing reading").
// Everything here is read by the client: never hours, pay, margin or how the price was built (sameDayProposal.test.ts checks the words).
import { VALID_DAYS, addDays, approved, frequencyText, money, needLabel, scopeTiles } from './same-day-proposal-core/sameDayProposal.js';
import { spaceSvg } from './same-day-proposal-picture.js';

export const PHONE = '(763) 230-6795';
/** The approved start terms (commercial_rate_terms, version 1) in plain words. The full terms come with the start-up papers. */
export const TERMS = ["Month to month. Either of us can stop with 30 days' written notice. No exit fee.", 'You get one bill a month, for visits we did.'];
const ICON = {
  drop: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>', cup: '<path d="M5 8h11v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2"/>', bin: '<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>',
  washer: '<path d="M5 3h14v18H5zM8 6h2"/><circle cx="12" cy="14" r="4"/>',
  floor: '<path d="M14 3l-3 11M7 14h8l2 6H5zM9 20v-2M13 20v-2"/>', stairs: '<path d="M4 20h4v-4h4v-4h4V8h4"/>', desk: '<path d="M3 9h18M5 9v10M19 9v10M13 9v5h6"/>', hand: '<path d="M7 3h7v18H7zM11 12h7"/>', glass: '<path d="M5 4h14v16H5zM12 4v16M8 9l2-2"/>', star: '<path d="M12 4l2.300 5.200 5.700.5-4.300 3.700 1.300 5.600-5-3-5 3 1.300-5.600L4 9.700l5.700-.5z"/>',
};
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const longDate = (iso) => new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const list = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

export function proposalHtml(v, p, photoUrls, today) {
  if (p.kind !== 'price') return '';
  const w = v.walk, dated = v.approval ? v.approval.at : today;
  const cares = (w.priorities || []).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean);
  const when = [w.days, w.time_window && (w.days ? low(w.time_window) : w.time_window)].filter(Boolean).join(', ');
  const photo = (v.photos || []).find((x) => x.show !== false && photoUrls[x.id]);
  const line = (l) => `${money(l.cents)} for ${low(l.label)}`, each = [p.travel_cents ? `a ${money(p.travel_cents)} travel fee` : '', ...p.lines.filter((l) => l.unit === 'visit').map(line)].filter(Boolean);
  const once = p.lines.filter((l) => l.unit === 'once').map(line), apart = p.separate.map((n) => low(needLabel(n)));
  const extra = [each.length ? `Price has ${list(each)} in it.` : '', once.length ? `One time, on top: ${list(once)}.` : '', apart.length ? `Not in this price: ${list(apart)}.` : ''].filter(Boolean).join(' ');
  const holder = (v.coi && v.coi.holder) || v.business, tiles = scopeTiles(v);
  const gets = ['Photos after each clean', 'We miss it, we fix it free', v.deep_clean !== false ? 'Deep detail in 90 days, same price' : 'One person to call'];
  return `<section class="pp">
  <header><div><h1>A clean ${esc(v.business)}</h1>${v.address ? `<p>${esc(v.address)}${v.zip && !v.address.includes(v.zip) ? ' ' + esc(v.zip) : ''}</p>` : ''}</div><p class="from">Facilities by<br>Two Hour Maids${v.sample ? '<br><span class="smp">Sample</span>' : ''}</p></header>
  <div class="hero${photo ? ' two' : ''}">${spaceSvg(v, { px: photo ? 440 : 700 })}${photo ? `<img src="${photoUrls[photo.id]}" alt="">` : ''}</div>
  <div class="price"><div class="n">${money(p.per_visit_cents)}<small>a visit</small></div><div><b>${esc(frequencyText(w.frequency))}</b><span>${esc(when || 'You pick the day')}</span></div><div><b>About ${money(Math.round(p.monthly_cents / 100) * 100)} a month</b><span>plus sales tax</span></div></div>
  ${cares.length ? `<div class="care"><span>You care most about</span><b>${esc(list(cares.map((c, i) => (i ? low(c) : c))))}</b></div>` : ''}
  <div class="tiles" style="--n:${[7, 8, 10, 11, 12].includes(tiles.length) ? 4 : 3}">${tiles.map((t) => `<div><svg viewBox="0 0 24 24">${ICON[t.icon]}</svg><p><b>${esc(t.title)}</b><span>${esc(t.text)}</span></p></div>`).join('')}</div>
  <ul class="gets">${gets.map((g) => `<li>${g}</li>`).join('')}</ul>${extra ? `<p class="extra">${esc(extra)}</p>` : ''}
  <div class="yes"><h2>Want us? Sign here</h2><div class="sign"><span>Your name</span><span>Sign</span><span>Date</span></div></div>
  <footer><p>${TERMS.map(esc).join(' ')} Our own trained team, insured, with workers’ comp. ${v.coi && v.coi.on_file ? `Insurance paper is attached, made out to ${esc(holder)}.` : `Need our insurance paper? Just ask.`} We bring the supplies. You buy the paper, soap and trash bags.</p>
  <p class="call"><b>${v.prepared_by ? `${esc(v.prepared_by)}, ` : ''}${PHONE}</b><span>Good until ${longDate(addDays(dated, VALID_DAYS))}</span></p></footer>
  ${approved(v, p) ? '' : '<div class="stamp">DRAFT</div>'}</section>`;
}

/** Makes the picture smaller, then the type, only when there is a lot to say. Returns false if it still does not fit the page. */
export function fitPages(root) {
  let ok = true;
  for (const pp of root.querySelectorAll('.pp')) {
    const over = () => pp.scrollHeight > 1057;
    for (const c of ['', 't1', 't2']) { pp.classList.remove('t1', 't2'); if (c) pp.classList.add(c); if (!over()) break; }
    if (over()) ok = false;
  }
  return ok;
}
export const fileName = (v, today) => `Proposal - ${v.business} - ${(v.approval ? v.approval.at : today).slice(0, 10)}`.replace(/[\\/:*?"<>|]/g, '');
