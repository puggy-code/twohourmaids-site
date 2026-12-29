// The picture of the client's space, drawn from what was counted on the walk (Same-day proposal, 2026-12-28, Jack: "a picture of their facility that's
// automatically generated"). It grows while the walker counts, and it is the main picture on the proposal. Drawn, never a photo of somewhere else.
const K = 40, C = Math.cos(Math.PI / 6), WALL = 1.5, LOW = 0.42;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const INK = ['#FFFFFF', '#DCE7F5', '#C6D7EC'], BLUE = ['#2E6BC0', '#004AAD', '#003C8C'], NAVY = ['#24507A', '#123D63', '#0A2F51'], YEL = ['#FFED00', '#EAD900', '#D6C600'], PALE = ['#E9F1FB', '#C9DAF0', '#B5CAE6'];
const NAMES = { offices: ['office', 'offices'], conference: ['conference room', 'conference rooms'], restrooms: ['restroom', 'restrooms'], kitchens: ['kitchen', 'kitchens'], laundry_rooms: ['laundry room', 'laundry rooms'], trash_rooms: ['trash room', 'trash rooms'] };
const SIZE = { offices: 2, conference: 3, restrooms: 2, kitchens: 2.4, laundry_rooms: 2, trash_rooms: 1.6 }, MOST = { offices: 8, conference: 3, restrooms: 4, kitchens: 2, laundry_rooms: 2, trash_rooms: 2 };

/** Which rooms go on which wall. Big buildings are drawn with fewer rooms than they have; the labels always carry the real count. */
export function planOf(walk) {
  const w = walk || {}, n = (k) => Math.max(0, Math.round(+w[k] || 0)), g = (k) => ({ kind: k, count: n(k), drawn: Math.min(MOST[k], n(k)), label: `${n(k)} ${NAMES[k][n(k) === 1 ? 0 : 1]}` });
  const right = [g('offices')], left = [g('kitchens'), g('restrooms')], len = (l) => l.reduce((t, x) => t + x.drawn * SIZE[x.kind], 0);
  if (w.type === 'common_area') left.push(g('laundry_rooms'), g('trash_rooms'));
  (len(right) > len(left) + 3 ? left : right).push(g('conference'));
  const keep = (l) => l.filter((x) => x.count > 0);
  return { type: w.type || 'office', right: keep(right), left: keep(left), W: Math.max(8, len(right)), D: 2.2 + Math.max(5, len(left)), levels: Math.max(1, Math.min(4, n('floors') || 1)) };
}

export function spaceSvg(v, { labels = true, px = 700, high = 372 } = {}) {
  const P = planOf(v.walk), { W, D } = P, out = [], xs = [], ys = [];
  const pt = (x, y, z) => { const a = (x - y) * C * K, b = (x + y) * 0.5 * K - z * K; xs.push(a); ys.push(b); return `${a.toFixed(1)},${b.toFixed(1)}`; };
  const poly = (f, ...p) => out.push(`<path d="M${p.map((q) => pt(...q)).join('L')}Z" fill="${f}"/>`);
  const box = (x, y, z, a, b, h, c) => { poly(c[1], [x, y + b, z], [x + a, y + b, z], [x + a, y + b, z + h], [x, y + b, z + h]); poly(c[2], [x + a, y, z], [x + a, y + b, z], [x + a, y + b, z + h], [x + a, y, z + h]); poly(c[0], [x, y, z + h], [x + a, y, z + h], [x + a, y + b, z + h], [x, y + b, z + h]); };
  const base = 0.75, story = 1.25;

  // the levels below, then the band with their name, then the open top floor
  for (let i = P.levels - 1; i >= 1; i--) {
    const z = -base - i * story; box(0, 0, z, W, D, story, INK);
    for (let x = 0.5; x + 1 <= W; x += 1.5) poly('#8FB4E3', [x, D, z + 0.3], [x + 1, D, z + 0.3], [x + 1, D, z + 0.95], [x, D, z + 0.95]);
    for (let y = 0.5; y + 1 <= D; y += 1.5) poly('#7BA3D8', [W, y, z + 0.3], [W, y + 1, z + 0.3], [W, y + 1, z + 0.95], [W, y, z + 0.95]);
  }
  box(0, 0, -base, W, D, base, ['#F4F8FD', BLUE[1], BLUE[2]]);
  const name = String(v.business || '').slice(0, 44), size = Math.min(0.5 * K, (W * K * 0.86) / Math.max(1, name.length * 0.56)), [nx, ny] = [(0.4 - D) * C * K, (0.4 + D) * 0.5 * K + base * K * 0.5];
  if (name) out.push(`<text transform="matrix(${C.toFixed(4)} .5 0 1 ${nx.toFixed(1)} ${ny.toFixed(1)})" dy=".32em" font-family="League Spartan, Arial, sans-serif" font-weight="700" font-size="${size.toFixed(1)}" fill="#fff">${esc(name)}</text>`);

  // the two back walls with windows
  box(-0.12, -0.12, 0, W + 0.12, 0.12, WALL, INK); box(-0.12, 0, 0, 0.12, D, WALL, INK);
  for (let x = 0.5; x + 1 <= W; x += 1.6) poly('#A9C8EE', [x, 0, 0.62], [x + 1, 0, 0.62], [x + 1, 0, 1.24], [x, 0, 1.24]);
  for (let y = 0.5; y + 1 <= D; y += 1.6) poly('#94B8E4', [0, y, 0.62], [0, y + 1, 0.62], [0, y + 1, 1.24], [0, y, 1.24]);

  const inside = {
    offices: (x, y) => { box(x + 0.35, y + 0.35, 0, 1.2, 0.55, 0.36, BLUE); box(x + 0.8, y + 0.42, 0.36, 0.45, 0.08, 0.3, NAVY); box(x + 0.75, y + 1.1, 0, 0.4, 0.4, 0.26, NAVY); },
    conference: (x, y, a, b) => { const l = a > b; for (let i = 0; i < 3; i++) l ? box(x + 0.55 + i * 0.7, y + 0.3, 0, 0.35, 0.3, 0.26, NAVY) : box(x + 0.3, y + 0.55 + i * 0.7, 0, 0.3, 0.35, 0.26, NAVY); box(x + (l ? 0.45 : 0.7), y + (l ? 0.7 : 0.45), 0, l ? 2.1 : 0.7, l ? 0.7 : 2.1, 0.34, BLUE); },
    restrooms: (x, y) => { box(x + 0.25, y + 0.2, 0, 0.5, 0.22, 0.55, INK); box(x + 0.28, y + 0.42, 0, 0.44, 0.45, 0.28, INK); box(x + 1.15, y + 0.2, 0, 0.65, 0.45, 0.42, INK); poly('#6FA0DC', [x + 1.25, y + 0.28, 0.43], [x + 1.7, y + 0.28, 0.43], [x + 1.7, y + 0.56, 0.43], [x + 1.25, y + 0.56, 0.43]); },
    kitchens: (x, y) => { box(x + 0.15, y + 0.15, 0, 0.55, 0.55, 1.05, INK); box(x + 0.15, y + 0.75, 0, 0.5, 1.4, 0.42, BLUE); box(x + 1.2, y + 0.95, 0, 0.7, 0.7, 0.34, INK); },
    laundry_rooms: (x, y) => { for (let i = 0; i < 2; i++) box(x + 0.15, y + 0.2 + i * 0.75, 0, 0.6, 0.65, 0.55, INK); },
    trash_rooms: (x, y) => { box(x + 0.3, y + 0.35, 0, 0.55, 0.55, 0.55, NAVY); },
  }, floor = { restrooms: '#CFE0F5', kitchens: '#DDE8F6', offices: '#E8EFF9', conference: '#E1EAF7', laundry_rooms: '#DDE8F6', trash_rooms: '#D5E0EE' }, tags = [];

  let x = 0;
  for (const r of P.right) {
    const from = x;
    for (let i = 0; i < r.drawn; i++, x += SIZE[r.kind]) { const a = SIZE[r.kind]; poly(floor[r.kind], [x, 0, 0], [x + a, 0, 0], [x + a, 2.2, 0], [x, 2.2, 0]); inside[r.kind](x, 0, a, 2.2); box(x + a - 0.08, 0, 0, 0.08, 2.2, LOW, INK); box(x, 2.12, 0, a - 0.75, 0.08, LOW, INK); }
    tags.push({ t: r.label, at: [(from + x) / 2, 0], side: 1 });
  }
  let y = 2.2;
  for (const r of P.left) {
    const from = y;
    for (let i = 0; i < r.drawn; i++, y += SIZE[r.kind]) { const b = SIZE[r.kind]; poly(floor[r.kind], [0, y, 0], [2.2, y, 0], [2.2, y + b, 0], [0, y + b, 0]); inside[r.kind](0, y, 2.2, b); box(0, y + b - 0.08, 0, 2.2, 0.08, LOW, INK); box(2.12, y, 0, 0.08, b - 0.75, LOW, INK); }
    tags.push({ t: r.label, at: [0, (from + y) / 2], side: -1 });
  }

  // the open part, furnished for the kind of place it is
  const one = {
    office: (a, b) => { box(a, b, 0, 1.3, 0.6, 0.36, INK); box(a + 0.42, b + 0.08, 0.36, 0.45, 0.08, 0.3, NAVY); box(a + 0.45, b + 0.72, 0, 0.36, 0.34, 0.26, BLUE); },
    medical: (a, b) => { for (let i = 0; i < 3; i++) { box(a + i * 0.5, b, 0, 0.42, 0.12, 0.55, BLUE); box(a + i * 0.5, b + 0.12, 0, 0.42, 0.34, 0.26, BLUE); } },
    retail: (a, b) => { box(a, b, 0, 1.4, 0.4, 0.75, INK); box(a + 0.1, b + 0.05, 0.75, 0.4, 0.3, 0.2, BLUE); box(a + 0.75, b + 0.05, 0.75, 0.4, 0.3, 0.14, NAVY); },
    fitness: (a, b) => { box(a, b, 0, 1.35, 0.55, 0.14, NAVY); box(a, b + 0.03, 0.14, 0.1, 0.48, 0.6, BLUE); },
    school: (a, b) => { box(a, b, 0, 0.6, 0.45, 0.34, INK); box(a + 0.12, b + 0.52, 0, 0.32, 0.3, 0.24, BLUE); box(a + 0.85, b, 0, 0.6, 0.45, 0.34, INK); box(a + 0.97, b + 0.52, 0, 0.32, 0.3, 0.24, BLUE); },
    worship: (a, b) => { box(a, b, 0, 0.14, 1.25, 0.55, NAVY); box(a + 0.14, b, 0, 0.36, 1.25, 0.26, BLUE); box(a + 0.95, b, 0, 0.14, 1.25, 0.55, NAVY); box(a + 1.09, b, 0, 0.36, 1.25, 0.26, BLUE); },
    industrial: (a, b) => { box(a, b, 0, 1.4, 0.6, 0.1, NAVY); box(a + 0.08, b + 0.06, 0.1, 0.55, 0.48, 0.5, PALE); box(a + 0.74, b + 0.06, 0.1, 0.55, 0.48, 0.72, INK); },
    common_area: (a, b) => { box(a, b, 0, 1.3, 0.16, 0.5, BLUE); box(a, b + 0.16, 0, 1.3, 0.45, 0.28, BLUE); },
  }, put = one[P.type] || one.office, door = Math.min(W - 2, Math.max(3.2, W * 0.5)), spots = [];
  const wide = W - 3.4, deep = D - 3.9, nx_ = Math.max(1, Math.min(4, Math.floor(wide / 2.4))), ny_ = Math.max(1, Math.min(3, Math.floor(deep / 2.2)));
  for (let j = 0; j < ny_; j++) for (let i = 0; i < nx_; i++) spots.push([3 + (i + 0.5) * (wide / nx_) - 0.7, 2.9 + (j + 0.5) * (deep / ny_) - 0.6]);
  spots.sort((a, b) => a[0] + a[1] - b[0] - b[1]).forEach((s) => put(...s));
  poly(YEL[0], [door, D - 0.75, 0.01], [door + 1.4, D - 0.75, 0.01], [door + 1.4, D - 0.05, 0.01], [door, D - 0.05, 0.01]);

  let x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, y0 = Math.min(...ys) - 6; const y1 = Math.max(...ys) + 6;
  if (labels && tags.length) {
    const f = 15 * Math.max((x1 - x0) / (px - 210), (y1 - y0) / (high - 24)), wide = (t) => t.length * f * 0.56;
    for (const g of tags) { const a = (g.at[0] - g.at[1]) * C * K + g.side * f * 0.3, b = (g.at[0] + g.at[1]) * 0.5 * K - WALL * K - f * 0.8; out.push(`<text x="${a.toFixed(1)}" y="${b.toFixed(1)}" text-anchor="${g.side > 0 ? 'start' : 'end'}" font-family="Inter, Arial, sans-serif" font-weight="600" font-size="${f.toFixed(1)}" fill="#0A2F51">${esc(g.t)}</text>`); x0 = Math.min(x0, g.side < 0 ? a - wide(g.t) : a); x1 = Math.max(x1, g.side > 0 ? a + wide(g.t) : a); y0 = Math.min(y0, b - f); }
  }
  const said = [...P.right, ...P.left].map((r) => r.label).join(', ');
  return `<svg class="space" xmlns="http://www.w3.org/2000/svg" viewBox="${x0.toFixed(0)} ${y0.toFixed(0)} ${(x1 - x0).toFixed(0)} ${(y1 - y0).toFixed(0)}" role="img" aria-label="${esc(`Drawing of ${v.business || 'the space'}${said ? ': ' + said : ''}`)}">${out.join('')}</svg>`;
}
