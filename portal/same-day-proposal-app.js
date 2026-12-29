// Same-day proposal page (docs/SAME-DAY-PROPOSAL.md). Screens and saving only; every rule and price is in same-day-proposal-core/.
import * as R from './same-day-proposal-core/sameDayProposal.js';
import { RATE_CARD_DEFAULTS, rateCardSettings, RC_FREQUENCIES } from './same-day-proposal-core/commercialRateCard.js';
import { PACKAGES } from './same-day-proposal-core/commercialBid.js';
import { esc, fileName, fitPages, longDate, proposalHtml } from './same-day-proposal-doc.js';
import { spaceSvg } from './same-day-proposal-picture.js';

const URL_ = 'https://isbhlmihbibdnajvicrj.supabase.co';
const KEY_ = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzYmhsbWloYmliZG5hanZpY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0MzU4NDMsImV4cCI6MjEwNTAxMTg0M30.VOKtXSF8z8A9_NiaI6zq1w_qXcrgHdW4DjiT-C4haK0'; // the public key every web/ page uses
const DEMO = new URLSearchParams(location.search).get('demo') === '1';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const ROLE_NAME = { hq_admin: 'Jack', manager: 'Manager', sales_lead: 'Sales', va: 'VA', field_marketer: 'Field', none: 'Not signed in' };
const S = { visits: [], card: RATE_CARD_DEFAULTS, role: DEMO ? 'manager' : 'none', me: DEMO ? 'Manager' : '', busy: [], server: false, org: '', urls: {}, dirty: new Set(), sb: null };

// ------------------------------------------------------------------------------------------------ small helpers
/** Now on the Central wall clock, YYYY-MM-DDTHH:MM. */
function now() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
const today = () => now().slice(0, 10);
const clock = (t) => { if (!t) return ''; const h = +t.slice(11, 13); return `${h % 12 || 12}:${t.slice(14, 16)} ${h < 12 ? 'AM' : 'PM'}`; };
const day = (iso) => { if (!iso) return ''; const k = R.daysBetween(today(), iso); return k === 0 ? 'Today' : k === 1 ? 'Tomorrow' : k === -1 ? 'Yesterday' : new Date(iso.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
/** The same inside a sentence: today, but Wed, Dec 23. */
const dayIn = (iso) => day(iso).replace(/^(Today|Tomorrow|Yesterday)$/, (d) => d.toLowerCase());
let toastT; const toast = (t) => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2600); };
const price = (v) => R.priceOf(v, S.card, today());
const stage = (v) => R.stageOf(v, price(v));
const find = (id) => S.visits.find((v) => v.id === id);
const owner = () => R.canHandPrice(S.role);

// ------------------------------------------------------------------------------------------------ saving on this device (IndexedDB; the demo has its own)
let dbP;
const db = () => (dbP ||= new Promise((ok, no) => { const r = indexedDB.open('same-day-proposal', 1); r.onupgradeneeded = () => { r.result.createObjectStore('visits', { keyPath: 'id' }); r.result.createObjectStore('photos', { keyPath: 'id' }); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const tx = (store, mode, fn) => db().then((d) => new Promise((ok, no) => { const t = d.transaction(store, mode), r = fn(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => no(t.error); }));
let warned = false;
const keep = (v, dirty) => (DEMO ? Promise.resolve() : tx('visits', 'readwrite', (s) => s.put({ id: v.id, v, dirty })).catch(() => { if (!warned) { warned = true; alert('This device could not save. Keep the page open and free up some space, or write the counts down.'); } }));

/** An edit: into memory and onto the device right away, then up to the office when there is a signal. */
let edits = 0;   // goes up with every edit and every step, so a list that was asked for before it is thrown away
function save(v) { edits++; S.dirty.add(v.id); keep(v, true); push(); }
let pushing = false, again = false;
async function push() {
  if (!S.server || !navigator.onLine) return;
  if (pushing) { again = true; return; }
  pushing = true;
  for (const id of [...S.dirty]) {
    const v = find(id); if (!v) { S.dirty.delete(id); continue; }
    S.dirty.delete(id);
    const { server, ...data } = v;
    const { data: saved, error } = await S.sb.rpc('sdp_save', { p_id: id, p_data: data });
    if (error) { S.dirty.add(id); const net = /fetch|network/i.test(error.message); toast(net ? 'Saved here. It goes up when the signal is back.' : `${v.business}: ${error.message}`); if (net) break; continue; }   // one that is refused never holds up the rest
    if (!S.dirty.has(id)) { if (!!v.approval !== !!saved.approval) { v.approval = saved.approval || null; draw(); } keep(v, false); }
    await pushPhotos(v);
  }
  pushing = false; if (again) { again = false; push(); }
}
async function pushPhotos(v) {
  for (const ph of v.photos || []) {
    const row = await tx('photos', 'readonly', (s) => s.get(ph.id)); if (!row || row.up) continue;
    const { error } = await S.sb.storage.from('walkthrough-photos').upload(`${S.org}/${v.id.replace(/[^\w.-]/g, '-')}/${ph.id}.jpg`, row.blob, { contentType: 'image/jpeg' });
    if (!error || /exists|duplicate/i.test(error.message)) tx('photos', 'readwrite', (s) => s.put({ ...row, up: true }));
  }
}
/** Booking, the yes, sent and the outcome: on the shared list when it is on (needs a signal), otherwise on this device. */
async function act(v, rpc, args, local) {
  edits++;
  if (S.server) {
    if (!navigator.onLine) { toast('This step needs a signal.'); return false; }
    await push(); if (S.dirty.has(v.id)) return false;
    const { data, error } = await S.sb.rpc(rpc, { p_id: v.id, ...args });
    if (error) { toast(error.message); return false; }
    for (const k of ['slot', 'booked_at', 'approval', 'sent_at', 'sent_how', 'outcome', 'outcome_at']) v[k] = data[k] ?? null;
    v.log = data.log || v.log; edits++; keep(v, false);
    return true;
  }
  local(); keep(v, false); return true;
}
const log = (v, what, note) => { (v.log ||= []).push({ at: now(), what, note: note || '' }); };

// ------------------------------------------------------------------------------------------------ the live price (only counts are sent, never a name)
const FN = URL_ + '/functions/v1/commercial-bid';
let liveT; const asking = new Set();
function wantPrice(v) { clearTimeout(liveT); liveT = setTimeout(() => askPrice(v), 700); }
async function askPrice(v) {
  const p = price(v); if (p.kind !== 'waiting' && !(p.kind === 'jack' && !v.hand && !R.cardIsFull(S.card))) return;
  if (!navigator.onLine) return;
  const key = R.liveKey(v), f = R.facilityOf(v); if (!f || asking.has(key) || (v.live && v.live.key === key)) return;
  if (R.simpleOffice(v, S.card)) return;
  asking.add(key);
  try {
    const r = await fetch(FN, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ org: 'two-hour-maids', action: 'price', frequency: v.walk.frequency, facility: f }) });
    const j = r.ok ? await r.json() : null, q = j && (j.packages || []).find((x) => x.key === v.walk.package);
    if (q && R.liveKey(v) === key) { v.live = { key, at: now(), quote: { kind: q.kind, per_visit_cents: q.per_visit_cents, cleaning_cents: q.cleaning_cents, drive_fee_cents: q.drive_fee_cents, minimum_applied: q.minimum_applied, reason: q.reason } }; save(v); refresh(v); }
  } catch { /* no signal: the counts are saved, the price comes later */ } finally { setTimeout(() => asking.delete(key), 15000); }
}

// ------------------------------------------------------------------------------------------------ the list: the next thing to do, then everything after it
function draw() {
  const [, kind, id, step] = location.hash.split('/');
  const open = app.dataset.at === location.hash ? [...app.querySelectorAll('details[open]')].map((d) => d.id) : [];
  document.body.className = '';
  if (kind === 'v' && find(decodeURIComponent(id))) visitView(find(decodeURIComponent(id)), step); else boardView();
  app.dataset.at = location.hash; for (const k of open) { const d = k && document.getElementById(k); if (d) d.open = true; }
  top();
}
function top() {
  const net = navigator.onLine ? (S.server ? '' : DEMO ? 'Sample' : 'Saved on this device') : 'No signal, still saving';
  $('#who').innerHTML = (net ? `<span class="net">${net}</span>` : '') + (DEMO ? `<select id="role" aria-label="Viewing as">${[['field_marketer', 'Field'], ['va', 'VA'], ['manager', 'Manager'], ['hq_admin', 'Jack']].map(([k, l]) => `<option value="${k}"${S.role === k ? ' selected' : ''}>${l}</option>`).join('')}</select>` : S.role === 'none' ? '<a href="manager.html">Sign in</a>' : '');
}
const NEXT = { call: 'Call them', note3: 'Email them', note10: 'Last email', refresh: 'Check in' };
const DOIT = { to_book: 'Set a time', booked: 'Walk it', price: 'Finish the count', jack: 'Set the price', ok: 'Say yes', ready: 'Send it', open: 'Follow up', won: 'Open' };
function rankOf(v, st) { if (st === 'booked') return v.slot.start.slice(0, 10) <= today() ? 0 : 6; return { ready: 1, open: 2, ok: 3, jack: 4, price: 4, to_book: 5 }[st] ?? 9; }
const jobs = () => S.visits.map((v) => { const p = price(v), st = R.stageOf(v, p), n = R.nextFollowUp(v); return { v, p, st, n }; });
function boardView() {
  const all = jobs(), waits = (x) => x.st === 'open' && !(x.n && x.n.due <= today());
  const doing = all.filter((x) => !['won', 'not_now'].includes(x.st) && !waits(x)).sort((a, b) => rankOf(a.v, a.st) - rankOf(b.v, b.st) || (a.v.slot?.start || a.v.wanted_at).localeCompare(b.v.slot?.start || b.v.wanted_at));
  const later = all.filter(waits).sort((a, b) => (a.n?.due || '9').localeCompare(b.n?.due || '9')), won = all.filter((x) => x.st === 'won'), [first, ...rest] = doing;
  app.innerHTML = `<div class="board">${first ? `<a class="next" href="${hrefOf(first)}"><span class="art">${spaceSvg(first.v, { labels: false })}</span><span class="txt"><h1>${esc(first.v.business)}</h1><span class="meta">${esc(metaOf(first))}</span><span class="btn main">${DOIT[first.st]}</span></span></a>` : `<div class="none"><h1>All clear</h1><p>New offices show up here.</p></div>`}
    ${rest.map(jobRow).join('')}
    ${later.length ? `<details id="later"><summary>Waiting on ${later.length} client${later.length === 1 ? '' : 's'}</summary>${later.map(jobRow).join('')}</details>` : ''}${won.length ? `<details id="won"><summary>${won.length} said yes</summary>${won.map(jobRow).join('')}</details>` : ''}
    <details id="how"><summary>How this works</summary><p>An office says “come look”. You count the rooms. We make the price. A manager says yes. They get it that same day.</p></details>
    <button class="link" data-do="new">Add an office</button></div>`;
}
const hrefOf = ({ v, st }) => `#/v/${encodeURIComponent(v.id)}/${stepFor(st)}`;
function metaOf({ v, p, st, n }) {
  return { to_book: 'Asked ' + dayIn(v.wanted_at), booked: v.slot ? `${day(v.slot.start)} at ${clock(v.slot.start)}, ${v.slot.who}` : '', price: p.kind === 'missing' ? `Still needs ${p.missing.join(', ').toLowerCase()}` : 'Waiting for a signal', jack: p.reasons ? p.reasons.join(', ') : '', ok: 'Needs a manager’s yes', ready: 'Approved, not sent yet', open: n ? `${NEXT[n.key]} ${dayIn(n.due < today() ? today() : n.due)}` : 'Waiting to hear back', won: v.outcome_at ? day(v.outcome_at) : '' }[st];
}
const jobRow = (x) => `<a class="job" href="${hrefOf(x)}"><span><b>${esc(x.v.business)}</b><span class="meta">${esc(metaOf(x))}</span></span><span class="do">${DOIT[x.st]}</span></a>`;

// ------------------------------------------------------------------------------------------------ one office: one screen at a time, one main button on each
const STEPS = [['time', 'Set the time'], ['walk', 'Walk it'], ['proposal', 'The price'], ['follow', 'Follow up']];
const stepFor = (st) => ({ to_book: 'time', booked: 'walk', price: 'walk', jack: 'proposal', ok: 'proposal', ready: 'proposal' }[st] || 'follow');
const at = (v, step) => `#/v/${encodeURIComponent(v.id)}/${step}`;
function visitView(v, want) {
  const p = price(v), st = R.stageOf(v, p), cur = STEPS.some((s) => s[0] === want) ? want : want === 'price' ? 'proposal' : stepFor(st), i = STEPS.findIndex((s) => s[0] === cur);
  document.body.className = cur === 'walk' && !v.sent_at ? 'walking' : '';
  app.innerHTML = `<div class="vhead"><a class="back" href="#/">Back</a><h1>${esc(v.business)}</h1><p>${[v.address, v.zip && !(v.address || '').includes(v.zip) ? v.zip : ''].filter(Boolean).map(esc).join(' ') || 'No address yet'}${v.contact ? `, ask for ${esc(v.contact.charAt(0).toLowerCase() === v.contact.charAt(0) || !/manager|desk|owner|office|admin/i.test(v.contact) ? v.contact : 'the ' + v.contact.toLowerCase())}` : ''} <button class="link" data-do="edit">Edit</button></p></div>
  <nav class="way" aria-label="Steps">${STEPS.map(([k, l], j) => `<button data-do="go" data-to="${at(v, k)}" class="${j <= i ? 'on' : ''}"${k === cur ? ' aria-current="step"' : ''}>${l}</button>`).join('')}</nav>
  ${{ time: timeStep, walk: walkStep, proposal: proposalStep, follow: followStep }[cur](v, p, st)}`;
  app.dataset.id = v.id; app.dataset.step = cur;
  if (cur === 'proposal') paint(v, p);
  if (p.kind === 'waiting' || p.kind === 'jack') askPrice(v);
}
/** After typing or counting: only the picture and the price move, so the keyboard stays up. */
function refresh(v) {
  if (app.dataset.id !== v.id || !location.hash.startsWith('#/v/')) { if (!location.hash.startsWith('#/v/')) draw(); return; }
  if (app.dataset.step !== 'walk') return draw();
  const b = $('.bar'), a = $('#art'); if (b) b.outerHTML = walkBar(v, price(v)); if (a) a.innerHTML = spaceSvg(v, { labels: false });
}

function timeStep(v) {
  const who = S.who || (v.slot && v.slot.who) || 'Jack', people = ['Jack', 'Emily (sales)', 'Manager'];
  const taken = [...S.busy, ...S.visits.filter((x) => x.id !== v.id && x.slot && !x.walked_at).map((x) => x.slot)];
  const days = R.openSlots(now(), taken, who).filter((d) => who !== 'Emily (sales)' || d.day >= '2027-01-15'), first = days[0] && days[0].slots[0];
  const slot = (s, cls, t) => `<button class="${cls}" data-do="book" data-start="${s.start}" data-end="${s.end}" data-who="${esc(who)}">${t}</button>`;
  const others = `<label class="pick"><span>Who walks it</span><select data-who-pick>${people.map((x) => `<option${x === who ? ' selected' : ''}>${x}</option>`).join('')}</select></label>${days.map((d) => `<div class="day"><b>${day(d.day)}</b><div class="chips">${d.slots.map((s) => slot(s, 'chip', clock(s.start))).join('')}</div></div>`).join('')}`;
  const check = DEMO || who !== 'Jack' ? '' : `<p class="hint">Check Jack’s calendar first. Trips don’t show here.</p>`;
  if (v.slot) return `<div class="col"><h2>${day(v.slot.start)} at ${clock(v.slot.start)}, ${esc(v.slot.who)}</h2><button class="btn main wide" data-do="go" data-to="${at(v, 'walk')}">Start the walk</button><button class="link" data-do="ics">Add to calendar</button><details id="times"><summary>Move it</summary>${others}${check}</details></div>`;
  return `<div class="col"><p class="quote">Say: “Can we come ${first ? `${dayIn(first.start)} at ${clock(first.start)}` : 'tomorrow morning'}? It takes 45 minutes. You get a price that day.”</p>${v.walk && v.walk.notes ? `<p class="hint">From the visit: ${esc(v.walk.notes)}</p>` : ''}${first ? slot(first, 'btn main wide', `Book ${dayIn(first.start)} at ${clock(first.start)}`) : '<p class="hint">Emily (sales) starts January 15. Pick someone else for now.</p>'}${check}
    <details id="times"${first ? '' : ' open'}><summary>Another time</summary>${others}</details>${v.walked_at ? '' : `<button class="link" data-do="go" data-to="${at(v, 'walk')}">I’m already there</button>`}</div>`;
}

const pick = (f, label, cur, opts, blank) => `<label class="pick"><span>${label}</span><select data-set="${f}">${cur ? '' : `<option value="" selected>${blank || 'Choose'}</option>`}${opts.map(([k, l]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
function walkStep(v, p) {
  const w = (v.walk ||= {});
  if (v.sent_at) return `<div class="col"><p>The client has this one. Reopen it under Follow up to change the count.</p></div>`;
  let filled = false; if (!w.type) { w.type = R.guessType(v.business); filled = true; } if (!w.package || (R.simpleOffice(v, S.card) && w.package !== 'standard')) { w.package = 'standard'; filled = true; }
  if (filled) { save(v); wantPrice(v); p = price(v); }
  const simple = R.simpleOffice(v, S.card), needs = w.needs || [], text = (k, l, ph) => `<label class="f"><span>${l}</span><input type="text" data-in="${k}" value="${esc(w[k] || '')}" placeholder="${ph}"></label>`;
  const zip = `<label class="f"><span>ZIP code</span><input type="text" inputmode="numeric" maxlength="5" data-in="zip" value="${esc(v.zip || '')}"></label>`, noZip = !/^\d{5}$/.test(v.zip || '');
  return `<div class="split"><div class="art" id="art">${spaceSvg(v, { labels: false })}</div><div class="form">
    ${pick('type', 'Space', w.type, R.TYPES.map((t) => [t.value, t.value === 'other' ? 'Something else' : t.label]))}
    ${pick('frequency', 'How often', w.frequency, RC_FREQUENCIES.map((f) => [f.value, R.frequencyText(f.value)]))}
    <label class="pick"><span>Square feet</span><input type="number" inputmode="numeric" data-in="sqft" value="${w.sqft || ''}" placeholder="${!w.sqft && R.sqftOf(w) ? R.sqftOf(w) : 'Ask them'}"></label>
    ${noZip ? zip : ''}
    <div class="counts">${R.COUNTS.filter((c) => !c.only || c.only === w.type).map((c) => { const n = w[c.key]; return `<div class="count"><span>${SHORT[c.key]}</span><div class="s"><button data-do="dec" data-k="${c.key}" aria-label="Fewer: ${c.label}">−</button><output class="${n == null ? 'no' : ''}">${n == null ? (c.key === 'floors' ? 1 : 0) : n}</output><button data-do="inc" data-k="${c.key}" data-max="${c.max}" aria-label="More: ${c.label}">+</button></div></div>`; }).join('')}</div>
    <label class="f"><span>What do they care about most?</span><input type="text" data-pri="0" value="${esc((w.priorities || [])[0] || '')}" placeholder="Restrooms ready by 8"></label>
    <div class="shots">${(v.photos || []).map((x) => `<label class="shot"><img src="${S.urls[x.id] || ''}" alt="Walkthrough photo"><input type="checkbox" data-show="${esc(x.id)}"${x.show !== false ? ' checked' : ''}><span>Use it</span></label>`).join('')}</div>
    <label class="btn wide">Take a photo<input type="file" accept="image/*" multiple data-photos hidden></label><p class="hint">Rooms only. No people, screens or papers.</p>
    <details id="more"${needs.length ? ' open' : ''}><summary>More</summary><div class="stack">
      <div class="two">${text('days', 'Days', 'Tuesday, Friday')}${text('time_window', 'Time', 'After 5 PM')}</div>
      ${simple ? '' : pick('package', 'Clean', w.package, PACKAGES.map((x) => [x.key, { essential: 'Essential, the basics', standard: 'Standard, most offices', complete: 'Complete, adds glass and detail' }[x.key] || x.label]))}
      <div>${R.NEEDS.map((d) => { const n = needs.find((x) => x.key === d.key); return `<div class="need"><label class="tick"><input type="checkbox" data-need="${d.key}"${n ? ' checked' : ''}><b>${d.label}</b></label>${n ? `<div class="more"><input type="text" data-neednote="${d.key}" aria-label="Details for ${d.label}" placeholder="${d.key === 'other' ? 'What did they ask for?' : 'Details'}" value="${esc(n.note || '')}"><label class="pick"><span>Price</span><select data-sep="${d.key}"><option value="0"${n.separate ? '' : ' selected'}>Jack adds it</option><option value="1"${n.separate ? ' selected' : ''}>Answer it separately</option></select></label></div>` : ''}</div>`; }).join('')}</div>
      <label class="f"><span>Private notes</span><textarea data-in="notes">${esc(w.notes || '')}</textarea></label></div></details>
    <details id="size"${(w.areas || []).length && !w.sqft ? ' open' : ''}><summary>Don’t know the size?</summary><div class="stack"><p class="hint">Walk each room. One big step is about 3 feet.</p>${(w.areas || []).map((a, i) => `<div class="room"><input type="text" aria-label="Room name" placeholder="Room" data-area="${i}" data-k="name" value="${esc(a.name || '')}"><input type="number" inputmode="numeric" aria-label="Length in feet" placeholder="Long" data-area="${i}" data-k="length" value="${a.length || ''}"><input type="number" inputmode="numeric" aria-label="Width in feet" placeholder="Wide" data-area="${i}" data-k="width" value="${a.width || ''}"><button data-do="unarea" data-i="${i}" aria-label="Remove this room">×</button></div>`).join('')}<button class="btn small" data-do="area">Add a room</button>
      <label class="f"><span>Toilets, urinals and sinks in all</span><input type="number" inputmode="numeric" data-in="fixtures" value="${w.fixtures ?? ''}" placeholder="Empty counts 3 a restroom"></label>${noZip ? '' : zip}</div></details>
  </div></div>${walkBar(v, p)}`;
}
const SHORT = { restrooms: 'Restrooms', offices: 'Offices', conference: 'Meeting rooms', kitchens: 'Kitchens', entrances: 'Entrances', floors: 'Levels', stair_flights: 'Stairs', laundry_rooms: 'Laundry', trash_rooms: 'Trash rooms' };
function headline(v, p) {
  if (p.kind === 'price') return [R.money(p.per_visit_cents), 'a visit'];
  if (p.kind === 'jack') return ['Jack prices this', ''];
  if (p.kind === 'waiting') return [navigator.onLine ? 'Getting the price' : 'Price comes with a signal', ''];
  return ['', `Still needs ${p.missing[0].toLowerCase()}`];
}
function walkBar(v, p) {
  const [a, b] = headline(v, p);
  return `<div class="bar"><div class="in"><div>${a ? `<span class="num">${esc(a)}</span> ` : ''}<span>${esc(b)}</span></div>${v.walked_at ? `<button class="btn main" data-do="go" data-to="${at(v, 'proposal')}">See it</button>` : `<button class="btn main" data-do="walked"${p.kind === 'missing' ? ' disabled' : ''}>Done walking</button>`}</div></div>`;
}

/** Only when the price book does not cover it: Jack types a price, or it is left out and answered separately. */
function jackStep(v, p) {
  const needs = (v.walk.needs || []).filter((n) => !n.separate), mine = owner(), book = p.reasons.filter((r) => !needs.some((n) => R.needLabel(n) === r));
  if (!mine) return `<div class="col"><h2>Jack sets this price</h2><p>${esc(p.reasons.join(', '))}</p>${needs.map((n) => `<button class="link" data-do="sep" data-k="${n.key}">Answer “${esc(R.needLabel(n))}” separately instead</button>`).join('')}</div>`;
  return `<div class="col">${needs.map((n) => `<div class="stack"><h2>${esc(R.needLabel(n))}</h2>${n.note && n.key !== 'other' ? `<p>${esc(n.note)}</p>` : ''}<div class="two"><label class="f"><span>Dollars</span><input type="number" inputmode="decimal" step="0.01" data-needcents="${n.key}" value="${n.cents ? n.cents / 100 : ''}"></label><label class="f"><span>Billed</span><select class="sel" data-unit="${n.key}"><option value="visit"${n.unit !== 'once' ? ' selected' : ''}>Each visit</option><option value="once"${n.unit === 'once' ? ' selected' : ''}>One time</option></select></label></div><button class="link" data-do="sep" data-k="${n.key}">Answer it separately</button></div>`).join('')}
    ${book.length ? `<h2>${esc(book.join(', '))}</h2>${handBox(v)}` : ''}</div>`;
}
const handBox = (v) => `<div class="stack"><label class="f"><span>Your price for each visit, in dollars</span><input type="number" inputmode="decimal" step="0.01" id="hand" value="${v.hand ? v.hand.cents / 100 : ''}"></label><label class="f"><span>Why</span><input type="text" id="handwhy" value="${esc(v.hand ? v.hand.why || '' : '')}"></label><p id="handmsg"></p><button class="btn small" data-do="hand">Use this price</button>${v.hand ? '<button class="link" data-do="unhand">Back to the price book</button>' : ''}</div>`;

function proposalStep(v, p) {
  if (!v.walked_at || p.kind === 'missing') return `<div class="col"><p>${p.kind === 'missing' ? `Still needs ${esc(p.missing.join(', ').toLowerCase())}.` : 'Finish the walk first.'}</p><button class="btn main wide" data-do="go" data-to="${at(v, 'walk')}">Back to the walk</button></div>`;
  if (p.kind === 'jack') return jackStep(v, p);
  if (p.kind !== 'price') return '<div class="col"><p>The count is in. The price comes with the signal.</p></div>';
  const ok = R.approved(v, p), can = R.canApprove(v, p, S.role), coi = v.coi || {}, frozen = !!v.sent_at;
  const main = !ok ? `${v.approval ? '<p>It changed. Say yes again.</p>' : ''}<button class="btn main wide" data-do="yes"${can.ok ? '' : ' disabled'}>Yes, approve this price</button>${can.ok ? '' : `<p class="hint">${esc(S.role === 'none' ? 'Sign in on the manager page to say yes.' : can.why)}</p>`}`
    : frozen ? '<button class="btn main wide" data-do="pdf">Save as PDF</button>' : `<button class="btn main wide" data-do="pdf">Save as PDF</button><button class="btn wide" data-do="mail">Copy the email</button><button class="btn wide" data-do="sent">I sent it</button><p class="hint">${esc(v.approval.by)} said yes. Now email it to them.</p>`;
  return `<div class="split doc"><div id="pages"></div><aside class="acts">${main}
    ${frozen ? '' : `<details id="edit"><summary>Change something</summary><div class="stack"><button class="btn small" data-do="go" data-to="${at(v, 'walk')}">Change the count</button>
      <label class="f"><span>Your first name</span><input type="text" data-by value="${esc(v.prepared_by || '')}"></label><label class="f"><span>Name on the insurance paper</span><input type="text" data-holder value="${esc(coi.holder || '')}" placeholder="${esc(v.business)}"></label>
      <label class="tick"><input type="checkbox" data-coi${coi.on_file ? ' checked' : ''}><b>I have the insurance paper</b></label><label class="tick"><input type="checkbox" data-deep${v.deep_clean !== false ? ' checked' : ''}><b>Offer the 90-day deep detail</b></label>${owner() ? handBox(v) : ''}</div></details>`}
    <details id="math"><summary>How we got the price</summary><table class="how">${(p.how || []).map((s) => `<tr class="${s.kind || ''}"><td>${esc(s.label)}</td><td>${esc(s.value)}</td></tr>`).join('')}${p.margin_pct != null && (S.role === 'manager' || owner()) ? `<tr><td>Margin</td><td>${Math.round(p.margin_pct)}%</td></tr>` : ''}</table><p class="hint">Only we see this.</p></details></aside></div>`;
}
function paint(v, p) {
  const box = $('#pages'), paper = $('#paper'); if (!box) return;
  paper.innerHTML = proposalHtml(v, p, S.urls, today());
  const fits = fitPages(paper);
  box.innerHTML = ''; for (const pp of paper.querySelectorAll('.pp')) { const s = document.createElement('div'); s.className = 'sheet'; s.append(pp.cloneNode(true)); box.append(s); }
  const size = () => box.querySelectorAll('.sheet').forEach((s) => { s.firstChild.style.transform = `scale(${s.clientWidth / 816})`; }); size(); window.onresize = size;
  paper.dataset.fits = fits; if (!fits) toast('This one is long. Shorten what they asked for so it fits one page.');
}
document.fonts?.ready.then(() => { const v = find(app.dataset.id); if (v && app.dataset.step === 'proposal' && $('#pages')) paint(v, price(v)); });

const WHAT = { sent: 'Sent', call: 'Called', note3: 'Emailed', note10: 'Last email', refresh: 'Checked in', won: 'They said yes', not_now: 'Not now', reopen: 'Reopened', talk: 'Talked' };
function followStep(v) {
  const n = R.nextFollowUp(v), logs = (v.log || []).slice().reverse();
  const past = logs.length ? `<details id="past"><summary>What happened so far</summary><ul class="log">${logs.map((l) => `<li>${esc(WHAT[l.what] || l.what)}${l.note ? `: ${esc(l.note)}` : ''}<small>${day(l.at)} at ${clock(l.at)}</small></li>`).join('')}</ul></details>` : '';
  if (v.outcome) return `<div class="col"><h2>${v.outcome === 'won' ? 'They said yes' : 'Not now'}</h2><p>${v.outcome === 'won' ? 'Next: the full terms, insurance certificate and W-9, how we get in, then the first clean.' : 'Check in again in six months.'}</p>${past}</div>`;
  if (!v.sent_at) return `<div class="col"><p>This starts once the price is sent.</p></div>`;
  const due = n && n.due <= today();
  return `<div class="col"><h2>${n ? NEXT[n.key] : 'All done'}</h2>${n ? `${due ? '' : `<p>${day(n.due)}</p>`}<label class="f"><span>What did they say?</span><input type="text" id="fnote"></label><button class="btn${due ? ' main' : ''} wide" data-do="did" data-id="${esc(v.id)}" data-k="${n.key}">Done</button>` : ''}
    <button class="btn wide" data-do="won">They said yes</button><label class="pick"><span>Not now</span><select data-notnow><option value="">Why?</option>${['Price', 'Happy with their cleaner', 'Timing', 'No reply'].map((x) => `<option>${x}</option>`).join('')}</select></label>
    ${S.role === 'manager' || owner() || !S.server ? '<button class="link" data-do="reopen">They want a change</button>' : ''}${past}</div>`;
}

// ------------------------------------------------------------------------------------------------ dialogs
function form(v) {
  const isNew = !v; v = v || {};
  const d = document.createElement('dialog');
  d.innerHTML = `<form method="dialog" class="stack"><h2>${isNew ? 'Add an office' : 'Edit'}</h2><label class="f"><span>Business</span><input type="text" name="business" required minlength="2" value="${esc(v.business || '')}"></label><label class="f"><span>Address and suite</span><input type="text" name="address" value="${esc(v.address || '')}"></label><div class="two"><label class="f"><span>ZIP code</span><input type="text" name="zip" inputmode="numeric" maxlength="5" pattern="[0-9]{5}" value="${esc(v.zip || '')}"></label><label class="f"><span>Who to ask for</span><input type="text" name="contact" value="${esc(v.contact || '')}"></label></div><div class="two"><label class="f"><span>Phone</span><input type="tel" name="phone" value="${esc(v.phone || '')}"></label><label class="f"><span>Email</span><input type="email" name="email" value="${esc(v.email || '')}"></label></div><div class="chips"><button class="btn main" value="ok">Save</button><button class="btn" value="no" formnovalidate>Cancel</button></div></form>`;
  document.body.append(d); d.showModal();
  d.onclose = () => { if (d.returnValue === 'ok') { const g = Object.fromEntries(new FormData($('form', d))); for (const k in g) g[k] = g[k].trim();
    if (g.business.length > 1) { if (isNew) { const x = { id: 'w-' + crypto.randomUUID(), source: 'Added by hand', wanted_at: now(), walk: {}, log: [], ...g }; if (DEMO) x.sample = true; S.visits.unshift(x); save(x); location.hash = `#/v/${x.id}/time`; } else { Object.assign(v, g); save(v); draw(); } } } d.remove(); };
}

// ------------------------------------------------------------------------------------------------ photos
async function addPhotos(v, files) {
  for (const file of files) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);   // redrawn, so location data in the photo is dropped
      const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82)), id = 'p-' + crypto.randomUUID();
      if (!DEMO) await tx('photos', 'readwrite', (s) => s.put({ id, blob, up: false }));
      S.urls[id] = URL.createObjectURL(blob);
      (v.photos ||= []).push({ id, caption: '', show: true });
    } catch { toast('One photo could not be saved. Try it again.'); }
  }
  save(v); draw();
}
async function loadPhotos(list) {
  for (const v of list) for (const ph of v.photos || []) {
    if (S.urls[ph.id]) continue;
    if (DEMO) { S.urls[ph.id] = samplePicture(ph.id); continue; }
    let row = await tx('photos', 'readonly', (s) => s.get(ph.id)).catch(() => null);
    if (!row && S.server) { const { data } = await S.sb.storage.from('walkthrough-photos').download(`${S.org}/${v.id.replace(/[^\w.-]/g, '-')}/${ph.id}.jpg`); if (data) { row = { id: ph.id, blob: data, up: true }; tx('photos', 'readwrite', (s) => s.put(row)); } }
    if (row) S.urls[ph.id] = URL.createObjectURL(row.blob);
  }
}
/** Drawn stand-ins for the demo: no real building is shown. */
function samplePicture(id) {
  const art = { 'sample-lobby': '<path d="M0 210h400v90H0z" fill="#D5E0EE"/><path d="M40 40h130v170H40z" fill="#BFD6F3"/><path d="M105 40v170M40 120h130" stroke="#fff" stroke-width="6"/><path d="M225 150h135v66H225z" fill="#004AAD"/><path d="M215 140h155v14H215z" fill="#0A2F51"/><circle cx="330" cy="88" r="26" fill="#FFED00"/>', 'sample-restroom': '<path d="M0 220h400v80H0z" fill="#C9D8EA"/><path d="M40 40h140v80H40z" fill="#fff" stroke="#9FB9D8" stroke-width="6"/><path d="M30 150h165v18H30z" fill="#0A2F51"/><path d="M70 168h85l-12 26H82z" fill="#fff"/><path d="M235 30h125v205H235z" fill="#004AAD"/><circle cx="342" cy="135" r="6" fill="#FFED00"/>', 'sample-break': '<path d="M0 215h400v85H0z" fill="#D9E2EC"/><path d="M30 130h220v88H30z" fill="#fff" stroke="#9FB9D8" stroke-width="5"/><path d="M22 118h236v15H22z" fill="#0A2F51"/><path d="M104 132v86M178 132v86" stroke="#9FB9D8" stroke-width="5"/><path d="M285 50h85v170h-85z" fill="#004AAD"/><path d="M285 115h85" stroke="#fff" stroke-width="5"/><path d="M50 40h170v44H50z" fill="#FFED00"/>' }[id] || '';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="#EDF3FB"/>${art}<text x="14" y="228" font-family="Arial" font-size="16" font-weight="700" fill="#0A2F51">Sample picture</text></svg>`);
}

// ------------------------------------------------------------------------------------------------ what buttons do
const cur = () => find(app.dataset.id);
const edited = (v) => { save(v); wantPrice(v); };
const quoteFacts = (v, p) => ({ ...p, how: undefined, margin_pct: undefined, frozen: R.keepPrice(p), lines: [{ area: `${v.walk.package} routine cleaning`, sqft: R.sqftOf(v.walk), hours_per_visit: p.hours, frequency: v.walk.frequency }, ...p.lines], facility: R.facilityOf(v), sqft: R.sqftOf(v.walk), scope: R.scopeRows(v).map((r) => `${r.area}: ${r.tasks}`) });
const DO = {
  new: () => form(null), edit: () => form(cur()), go: (b) => { location.hash = b.dataset.to; },
  book: async (b) => { const v = cur(), s = { start: b.dataset.start, end: b.dataset.end, who: b.dataset.who }; if (await act(v, 'sdp_book', { p_start: s.start, p_end: s.end, p_who: s.who }, () => { v.slot = s; v.booked_at ||= now(); })) { toast(`${day(s.start)} at ${clock(s.start)}`); draw(); } },
  ics: () => { const v = cur(), z = (t) => t.replace(/[-:]/g, '') + '00', q = (s) => String(s || '').replace(/([\;,])/g, '\\$1').replace(/\n/g, ' '); const f = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Two Hour Maids//Same-day proposal//EN', 'BEGIN:VEVENT', `UID:${v.id}@twohourmaids`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;TZID=America/Chicago:${z(v.slot.start)}`, `DTEND;TZID=America/Chicago:${z(v.slot.end)}`, `SUMMARY:Walkthrough: ${q(v.business)}`, `LOCATION:${q([v.address, v.zip].filter(Boolean).join(' '))}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([f], { type: 'text/calendar' })); a.download = 'walkthrough.ics'; a.click(); },
  inc: (b) => bump(b, 1), dec: (b) => bump(b, -1),
  area: () => { const v = cur(), y = scrollY; (v.walk.areas ||= []).push({ name: '', length: 0, width: 0 }); save(v); draw(); scrollTo(0, y); }, unarea: (b) => { const v = cur(), y = scrollY; v.walk.areas.splice(+b.dataset.i, 1); edited(v); draw(); scrollTo(0, y); },
  sep: (b) => { const v = cur(), y = scrollY, n = v.walk.needs.find((x) => x.key === b.dataset.k); n.separate = true; edited(v); draw(); scrollTo(0, y); },
  walked: () => { const v = cur(); v.walked_at = now(); edited(v); toast('Nice work'); location.hash = at(v, 'proposal'); },
  hand: () => { const v = cur(), c = Math.round(parseFloat($('#hand').value) * 100), bad = R.checkHandPrice(c); if (!owner()) return; if (bad) { $('#handmsg').textContent = bad; return; } v.hand = { cents: c, by: 'Jack', at: now(), why: $('#handwhy').value.trim() }; save(v); draw(); }, unhand: () => { const v = cur(); v.hand = null; edited(v); draw(); },
  yes: async () => { const v = cur(), p = price(v), c = R.canApprove(v, p, S.role); if (!c.ok) return toast(c.why); if ($('#paper').dataset.fits === 'false') return toast('Get it to one page first.'); const print = R.fingerprint(v, p); if (await act(v, 'sdp_approve', { p_print: print, p_price: quoteFacts(v, p) }, () => { v.approval = { by: S.me || ROLE_NAME[S.role], role: S.role, at: now(), print, per_visit_cents: p.per_visit_cents, price: R.keepPrice(p) }; })) { toast('Ready to go out'); draw(); } },
  pdf: () => { const v = cur(), p = price(v); if (!R.approved(v, p)) return; const t = document.title; document.title = fileName(v, today()); print(); setTimeout(() => { document.title = t; }, 1500); },
  mail: async () => { const v = cur(), p = price(v); const t = `Subject: Your cleaning proposal, ${v.business}\n\nHi ${v.contact && !/manager|desk|owner|office|admin/i.test(v.contact) ? v.contact.split(' ')[0] : 'there'},\n\nThank you for walking us through ${v.business} today. Your proposal is attached: ${R.money(p.per_visit_cents)} a visit plus sales tax, ${R.frequencyText(v.walk.frequency).toLowerCase()}.\n\nIt is good through ${longDate(R.addDays(v.approval.at, 30))}. I will call in a couple of days to see if it covers what you need.\n\n${v.prepared_by || ''}\nFacilities by Two Hour Maids\n(763) 230-6795`; try { await navigator.clipboard.writeText(t); toast('Copied. Attach the PDF before you send.'); } catch { prompt('Copy this:', t); } },
  sent: async () => { const v = cur(); if (!R.approved(v, price(v))) return; if (await act(v, 'sdp_mark', { p_what: 'sent', p_note: 'email' }, () => { v.sent_at = now(); v.sent_how = 'email'; log(v, 'sent', 'email'); })) { toast('Follow-up is set for you'); location.hash = `#/v/${encodeURIComponent(v.id)}/follow`; } },
  did: (b) => { const v = find(b.dataset.id); log(v, b.dataset.k, $('#fnote') ? $('#fnote').value.trim() : ''); save(v); const n = R.nextFollowUp(v); toast(n ? `Next: ${day(n.due)}` : 'All done here'); draw(); },
  won: async () => { const v = cur(); if (await act(v, 'sdp_mark', { p_what: 'won', p_note: '' }, () => { v.outcome = 'won'; v.outcome_at = now(); log(v, 'won'); })) { toast('Great work'); draw(); } },
  reopen: async () => { const v = cur(); if (await act(v, 'sdp_mark', { p_what: 'reopen', p_note: '' }, () => { v.sent_at = v.sent_how = v.approval = v.outcome = v.outcome_at = null; log(v, 'reopen'); })) location.hash = `#/v/${encodeURIComponent(v.id)}/walk`; },
};
function bump(b, by) { const v = cur(), k = b.dataset.k, z = k === 'floors' ? 1 : 0, out = b.parentNode.querySelector('output'); const n = Math.max(z, Math.min(+b.dataset.max || 999, (v.walk[k] ?? z) + by)); v.walk[k] = n; out.textContent = n; out.className = ''; edited(v); if (!!$('[data-set=package]') === R.simpleOffice(v, S.card)) { const y = scrollY; draw(); scrollTo(0, y); return; } refresh(v); }

document.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) { e.preventDefault(); DO[b.dataset.do]?.(b); } });
document.addEventListener('input', (e) => {
  const t = e.target, d = t.dataset, v = cur(); if (!v || !app.contains(t)) return;
  const num = () => (t.value === '' ? null : Math.max(0, +t.value || 0));
  if (d.in) { if (d.in === 'zip') v.zip = t.value.replace(/\D/g, ''); else if (['sqft', 'fixtures', 'hard_pct'].includes(d.in)) v.walk[d.in] = d.in === 'hard_pct' && num() != null ? Math.min(100, num()) : num(); else v.walk[d.in] = t.value; }
  else if (d.area) v.walk.areas[+d.area][d.k] = d.k === 'name' ? t.value : +t.value || 0;
  else if (d.neednote) v.walk.needs.find((n) => n.key === d.neednote).note = t.value;
  else if (d.pri) { (v.walk.priorities ||= ['', '', ''])[+d.pri] = t.value; for (let i = 0; i < 3; i++) v.walk.priorities[i] ||= ''; }
  else if (d.cap) v.photos.find((x) => x.id === d.cap).caption = t.value;
  else return;
  edited(v); refresh(v);
});
document.addEventListener('change', (e) => {
  const t = e.target, d = t.dataset;
  if (t.id === 'role') { S.role = t.value; S.me = ROLE_NAME[t.value]; return draw(); }
  const v = cur(); if (!v || !app.contains(t)) return; const y = scrollY;
  if (d.whoPick !== undefined) { S.who = t.value; return draw(); }
  if (d.notnow !== undefined) { if (t.value) act(v, 'sdp_mark', { p_what: 'not_now', p_note: t.value }, () => { v.outcome = 'not_now'; v.outcome_at = now(); log(v, 'not_now', t.value); }).then(draw); return; }
  if (d.photos !== undefined) return addPhotos(v, [...t.files]);
  if (d.set) v.walk[d.set] = t.value || undefined;
  else if (d.sep) v.walk.needs.find((x) => x.key === d.sep).separate = t.value === '1';
  else if (d.unit) { if (!owner()) return; v.walk.needs.find((x) => x.key === d.unit).unit = t.value; }
  else if (d.need) { v.walk.needs = (v.walk.needs || []).filter((n) => n.key !== d.need); if (t.checked) v.walk.needs.push({ key: d.need, note: '', unit: 'visit', separate: false }); }
  else if (d.needcents) { if (!owner()) return; const n = v.walk.needs.find((x) => x.key === d.needcents); n.cents = Math.max(0, Math.round(parseFloat(t.value) * 100)) || null; }
  else if (d.show) for (const x of v.photos) x.show = x.id === d.show ? t.checked : x.show && !t.checked;
  else if (d.deep !== undefined) v.deep_clean = t.checked; else if (d.coi !== undefined) v.coi = { ...(v.coi || {}), on_file: t.checked }; else if (d.holder !== undefined) v.coi = { on_file: false, ...(v.coi || {}), holder: t.value.trim() }; else if (d.by !== undefined) v.prepared_by = t.value.trim();
  else if (d.in === 'sqft' || d.in === 'zip' || d.area) { /* the package list can change for a small office */ } else return;
  edited(v); draw(); scrollTo(0, y);
});
addEventListener('hashchange', () => { S.who = null; draw(); scrollTo(0, 0); });
addEventListener('online', () => { top(); push(); S.visits.forEach((v) => { if (price(v).kind === 'waiting') askPrice(v); }); const v = cur(); if (v) refresh(v); }); addEventListener('offline', () => { top(); const v = cur(); if (v) refresh(v); });
addEventListener('storage', (e) => { if (e.key === R.INBOX_KEY) { inbox(); draw(); } });

// ------------------------------------------------------------------------------------------------ start
/** "Walkthrough wanted" rows left by Walk Day on this device. Read only: a row already here is never added twice. */
function inbox() {
  if (DEMO) return;
  let rows = []; try { rows = JSON.parse(localStorage.getItem(R.INBOX_KEY) || '[]'); } catch { /* not ours to fix */ }
  for (const r of Array.isArray(rows) ? rows : []) { const v = R.fromInbox(r, now()); if (v && !find(v.id)) { S.visits.push(v); save(v); } }
}
async function connect() {
  for (let i = 0; i < 40 && !window.supabase; i++) await new Promise((r) => setTimeout(r, 150));
  if (!window.supabase || !navigator.onLine) return;
  for (const storageKey of ['tdm-manager-portal', 'tdm-channel-control']) {
    const sb = window.supabase.createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, storageKey } }), { data } = await sb.auth.getSession();
    if (!data || !data.session) continue;
    const { data: me } = await sb.from('profiles').select('role, full_name, org_id').eq('id', data.session.user.id).maybeSingle(); if (!me) continue;
    S.sb = sb; S.role = ROLE_NAME[me.role] ? me.role : 'none'; S.me = me.role === 'hq_admin' ? 'Jack' : (me.full_name || '').split(' ')[0]; S.org = me.org_id;
    const b = await sb.rpc('sdp_board');   // 4228 is applied (2026-12-28); while its switch is off, this device keeps everything
    if (!b.error && b.data.on) { await share(b.data); setInterval(pull, 60000); document.addEventListener('visibilitychange', pull); }
    draw(); return;
  }
}
/** What other people did since: the manager sees a walk finish, the walker sees the yes. Anything typed here and not up yet is left alone. */
let pulling = false;
async function pull() {
  if (document.hidden || pulling || pushing || !navigator.onLine) return;
  pulling = true; const at = edits;
  try {
    const b = await S.sb.rpc('sdp_board'); if (b.error || !b.data.on || at !== edits || pushing) return;
    const was = JSON.stringify(S.visits); await share(b.data, true);
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || $('dialog[open]');
    if (JSON.stringify(S.visits) !== was && !typing) { const y = scrollY; draw(); scrollTo(0, y); }
  } finally { pulling = false; }
}
async function share(d, again_) {
  S.server = true; S.busy = d.busy || [];
  for (const s of d.visits) { const here = find(s.id); if (here && (S.dirty.has(s.id) || JSON.stringify(here) === JSON.stringify(s))) continue; if (here) { for (const k of Object.keys(here)) delete here[k]; Object.assign(here, s); } else S.visits.push(s); const v = find(s.id); if (s.server && s.server.accepted_at && !v.outcome) { v.outcome = 'won'; v.outcome_at = s.server.accepted_at.slice(0, 16); } keep(v, false); }
  for (const r of d.requests || []) { const v = R.fromInbox(r, now()); if (v && !find(v.id)) { S.visits.push(v); save(v); } }
  if (!again_ && (S.role === 'manager' || S.role === 'hq_admin')) { const c = await S.sb.rpc('sdp_card'); if (!c.error) S.card = rateCardSettings({ ...RATE_CARD_DEFAULTS, ...c.data }); }
  S.visits.forEach((v) => { if (!d.visits.some((s) => s.id === v.id)) S.dirty.add(v.id); });
  await loadPhotos(S.visits); push();
}
(async function start() {
  if (DEMO) S.visits = (await import('./same-day-proposal-samples.js')).samples(now(), S.card);
  else { const rows = await tx('visits', 'readonly', (s) => s.getAll()).catch(() => []); S.visits = rows.map((r) => r.v); rows.forEach((r) => r.dirty && S.dirty.add(r.id)); inbox(); }
  await loadPhotos(S.visits); draw();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('same-day-proposal-sw.js', { scope: './same-day-proposal' }).catch(() => {});
  if (!DEMO) { navigator.storage?.persist?.(); connect(); }
})();
