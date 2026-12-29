/* Pipeline Board page (module pipeline-board, 2026-12-22): reads what the four tools saved, then draws. The math is in pipeline-board-core.js.
   Read order for each tool: the shared list (when its migration is on and this person is signed in), then this computer, then files brought in.
   It never writes to another tool's storage, and never creates another tool's database: an empty one would break that tool. */
(function () {
  'use strict';
  const E = window.PipelineEvents, B = window.PipelineBoard, P = window.OfficePrice, Q = new URLSearchParams(location.search), DEMO = Q.get('demo') === '1', KEY = 'pipeline-board.v1', SEEN = 'pipeline-board.seen.v1';
  const URL_ = 'https://isbhlmihbibdnajvicrj.supabase.co', KEY_ = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImlzYmhsbWloYmliZG5hanZpY3JqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODk0MzU4NDMsImV4cCI6MjEwNTAxMTg0M30.VOKtXSF8z8A9_NiaI6zq1w_qXcrgHdW4DjiT-C4haK0'; // the public key every web/ page uses
  const $ = (s) => document.querySelector(s), esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const n0 = (n) => Number(n || 0).toLocaleString('en-US'), usd = (c) => '$' + Math.round(c / 100).toLocaleString('en-US'), pl = (n, w) => `${n0(n)} ${w}${n === 1 ? '' : 's'}`;
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const nice = (d) => (d ? `${MO[+d.slice(5, 7) - 1]} ${+d.slice(8)}` : ''), wday = (d) => WD[new Date(d + 'T12:00:00Z').getUTCDay()];
  const central = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const TODAY = /^\d{4}-\d\d-\d\d$/.test(Q.get('today') || '') ? Q.get('today') : DEMO ? window.PipelineSample.TODAY : central();
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, keep = (k, v) => { if (DEMO) return true; try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const saved = DEMO ? {} : load(KEY, {}), S = { ch: Q.get('ch') || '', when: Q.get('when') || 'all', credit: Q.get('credit') || 'touch', tab: Q.get('tab') || 'channel', files: saved.files || [], limits: saved.limits || {}, targets: saved.targets || {}, tools: {}, J: null, over: null, msg: '', cut: 0 };
  const store = () => keep(KEY, { files: S.files, limits: S.limits, targets: S.targets });

  // ------------------------------------------------------------------------------------------------ reading
  const script = (src) => new Promise((ok) => { const s = document.createElement('script'); s.src = src; s.onload = () => ok(true); s.onerror = () => ok(false); document.head.append(s); });
  /** Reads another tool's IndexedDB without ever creating it. null = that tool has not been used in this browser. */
  async function readDb(name, stores) {
    if (!window.indexedDB || !indexedDB.databases || !(await indexedDB.databases()).some((d) => d.name === name)) return null;
    return new Promise((ok) => {
      const r = indexedDB.open(name);
      r.onupgradeneeded = () => r.transaction.abort(); r.onerror = () => ok(null);
      r.onsuccess = () => { const db = r.result, out = {}; if (!stores.every((s) => db.objectStoreNames.contains(s[0]))) { db.close(); return ok(null); }
        const t = db.transaction(stores.map((s) => s[0]), 'readonly'); stores.forEach(([st, key]) => { const q = key ? t.objectStore(st).get(key) : t.objectStore(st).getAll(); q.onsuccess = () => { out[key || st] = q.result; }; }); t.oncomplete = () => { db.close(); ok(out); }; t.onerror = () => { db.close(); ok(null); }; };
    });
  }
  async function signedIn() {
    for (let i = 0; i < 25 && !window.supabase; i++) await new Promise((r) => setTimeout(r, 120));
    if (!window.supabase || !navigator.onLine) return null;
    for (const storageKey of ['tdm-channel-control', 'tdm-manager-portal']) { const sb = window.supabase.createClient(URL_, KEY_, { auth: { persistSession: true, autoRefreshToken: true, storageKey } }); const { data } = await sb.auth.getSession(); if (data && data.session) return sb; }
    return null;
  }
  const HERE = 'Read from this computer only. Work done on another phone or computer is not in it.';
  async function read() {
    let events = []; const T = S.tools = {};
    const put = (tool, rows, state, say, part) => { events = events.concat(rows); T[tool] = { state, say, part, n: rows.length }; };
    if (DEMO) {
      const x = window.PipelineSample.rows(), say = 'Sample rows, read the same way as real ones.';
      put('radar', E.fromRadar({ ...x.radar, today: TODAY }), 'ok', say); put('block-builder', E.fromBlocks(x.blocks, TODAY), 'ok', say); put('walk-day', E.fromWalkDay(x.walk), 'ok', say); put('same-day-proposal', E.fromProposals(x.sdp, TODAY), 'ok', say);
      const off = (Q.get('off') || '').split(',').filter((t) => T[t]); off.forEach((t) => { events = events.filter((e) => e.tool !== t); T[t] = { state: 'missing', say: 'Not connected in this practice view.', n: 0 }; });
      S.prices = P ? P.read() : null; S.events = events; S.J = B.join(events, TODAY); return;
    }
    const [sb, , , , walkDb, sdpDb] = await Promise.all([signedIn(), script('radar-core.js'), script('radar-data.js'), script('radar-pool.js'), readDb('walk-day', [['kv', 'visits'], ['kv', 'state']]), readDb('same-day-proposal', [['visits']])]);
    const rpc = async (fn, a) => { if (!sb) return null; try { const r = await sb.rpc(fn, a); return r.error ? null : r.data; } catch { return null; } };
    const [rs, ws, ps, bs] = await Promise.all([rpc('radar_state'), rpc('walk_day_state', { p_from: TODAY, p_to: TODAY }), rpc('sdp_board'), sb ? sb.from('block_campaigns').select('name, kind, starts_on, pieces, status, block_doors(line, zip, arm)').limit(500).then((r) => (r.error ? null : r.data), () => null) : null]);
    S.prices = P && sb ? await P.load(async (date) => { const r = await sb.functions.invoke('office-price-sheet', { body: { date } }); if (r.error) throw r.error; return r.data; }, TODAY) : null;   // starting prices, from the live rate card
    const real = (rows) => { const ok = rows.filter((e) => !e.sample); S.cut += rows.length - ok.length; return ok; }; S.cut = 0;

    // Radar: the list ships with the page, the log is shared or on this computer
    const log = load('radar.log.v1', []), shared = rs && rs.enabled ? rs.log : null, have = new Set((shared || []).map((r) => r.rid)), data = window.RADAR_DATA, pool = window.RADAR_POOL;
    S.radar = { data, pool, core: window.Radar, today: TODAY };
    const seen = load(SEEN, {}), rad = real(E.fromRadar({ ...S.radar, seen, log: (shared || []).concat(log.filter((r) => !have.has(r.rid))) }));
    let fresh = 0; rad.forEach((e) => { if (e.step === 'lead' && !seen[e.ref]) { seen[e.ref] = e.date; fresh++; } }); if (fresh) keep(SEEN, seen);
    if (data || pool) put('radar', rad, 'ok', shared ? `List from ${nice(data && data.built)}, and the shared log.` : `List from ${nice(data && data.built)}. ${log.length ? 'The log is from this computer only.' : 'Nothing is logged on this computer.'}`, !shared);
    else put('radar', rad, 'missing', 'Radar is not published next to this page yet.');

    // Block Builder
    const local = load('block-builder-v1', {}).blocks || [], names = new Set(local.map((b) => b.name)), doorsHidden = (bs || []).filter((b) => !names.has(b.name) && !(b.block_doors || []).length).length;
    const blocks = real(E.fromBlocks(local.concat((bs || []).filter((b) => !names.has(b.name)).map((b) => ({ ...b, doors: b.block_doors }))), TODAY));
    if (bs || blocks.length) put('block-builder', blocks, 'ok', bs ? 'The shared list of blocks.' + (doorsHidden ? ` ${pl(doorsHidden, 'block')} came without doors.` : '') : HERE, !bs); else put('block-builder', [], 'missing', 'No real block is saved on this computer, and the shared list is not on.');

    // Walk Day: its server list answers for everybody, but only while the switch is on
    const vis = (walkDb && walkDb.visits) || [], on = ws && ws.enabled && ws.office, all = vis.concat(on ? ws.visits : []), walk = real(E.fromWalkDay({ visits: all, va: on ? ws.va : (walkDb && walkDb.state && walkDb.state.va) || [] }));
    if (on || walk.length) put('walk-day', walk, 'ok', on ? 'The shared list, all walkers.' : HERE, !on); else put('walk-day', [], 'missing', 'No visits are saved on this computer, and the shared list is not on.');

    // Same-Day Proposal
    const pOn = ps && ps.on, mine = ((sdpDb && sdpDb.visits) || []).map((r) => r.v).filter(Boolean), ids = new Set(pOn ? ps.visits.map((v) => v.id) : []), props = real(E.fromProposals((pOn ? ps.visits.map((v) => (v.server && v.server.accepted_at && !v.outcome ? { ...v, outcome: 'won', outcome_at: v.server.accepted_at } : v)).concat(ps.requests || []) : []).concat(mine.filter((v) => !ids.has(v.id))), TODAY));
    if (pOn || props.length) put('same-day-proposal', props, 'ok', pOn ? 'The shared list.' : HERE, !pOn); else put('same-day-proposal', [], 'missing', 'No walkthroughs are saved on this computer, and the shared list is not on.');

    // any other tool on this site may leave rows here, in the same shape
    const inbox = load('fos.pipeline-events.v1', []); if (Array.isArray(inbox)) events = events.concat(real(inbox.filter((e) => !E.check(e))));
    S.files.forEach((f) => { const rows = real(f.rows); events = events.concat(rows); [...new Set(rows.map((e) => e.tool))].forEach((t) => { if (T[t] && T[t].state !== 'ok') T[t] = { state: 'ok', part: true, n: rows.filter((e) => e.tool === t).length, say: `From the file ${f.name}, brought in ${nice(f.on)}. Newer work is not in it.` }; }); });
    S.events = events; S.J = B.join(events, TODAY);
  }

  // ------------------------------------------------------------------------------------------------ what is being looked at
  const WHEN = () => { const m = B.monday(TODAY); return { all: ['All so far', {}], week: ['This week', { from: m, to: B.addDays(m, 6) }], last: ['Last week', { from: B.addDays(m, -7), to: B.addDays(m, -1) }], month: ['This month', { from: TODAY.slice(0, 8) + '01', to: B.monthEnd(TODAY) }], four: ['Last 4 weeks', { from: B.addDays(m, -21), to: B.addDays(m, 6) }] }; };
  const filter = () => ({ ...(WHEN()[S.when] || WHEN().all)[1], channel: S.ch, credit: S.credit });
  const share = (s) => (s.share != null ? `${s.share}%` : `${s.moved} of ${s.count}`);
  const daysText = (d) => (d === 0 ? 'usually the same day' : `usually ${d} ${d === 1 ? 'day' : 'days'} to the next step`);
  const toolNames = (a) => a.map((t) => B.TOOLS[t].name).join(', ').replace(/, ([^,]*)$/, ' and $1');

  function stepView(s, st) {
    const pct = s.count && !s.blind ? s.moved / s.count * 100 : 0, next = B.STEPS[B.STEPS.findIndex((x) => x.key === s.key) + 1];
    const cash = s.missing ? `${esc(toolNames([s.main]))} has not given any rows yet` : s.priced ? `<strong>${usd(s.cents)} a month</strong>from ${pl(s.priced, 'office')} with a price` : s.count ? 'No approved prices yet' : 'None in this view';
    const flow = s.missing ? '' : s.blind && s.count ? `<span>${esc(B.TOOLS[s.blind].name)} has to be connected before we know who moved on.</span>` : s.last ? (s.count ? 'Clean them well and keep them.' : '') : s.count ? `<b>${share(s)}</b> ${s.share != null ? 'moved on' : 'moved on so far'}<span> ${s.days != null ? daysText(s.days) : `Not enough yet to say how many days`}</span>` : '';
    const low = !s.missing && s.low ? `May be low: ${toolNames(s.low)} ${s.low.length > 1 ? 'are' : 'is'} not connected.` : S.tools[s.main] && S.tools[s.main].part && !s.missing && s.key !== 'lead' ? 'This computer or file only, so it may be low.' : '';
    const plan = s.planned ? `${s.planned === s.count ? 'All' : n0(s.planned)} dated by plan, not confirmed.` : '';
    return `<div class="step"><button class="hd" data-list="${s.key}"${s.missing || !s.count ? ' disabled style="cursor:default"' : ''} aria-label="${esc(s.label)}: ${s.missing ? 'no data yet' : s.count + ', open the list'}"><b>${s.label}</b><span class="big${s.missing ? ' none' : ''}">${s.missing ? 'No data yet' : n0(s.count)}</span><span class="cash">${cash}</span></button>
      <div class="seg" title="${s.last || s.missing || s.blind ? '' : `${pct.toFixed(1)}% moved on to ${esc(next.label.toLowerCase())} or beyond`}"><i class="${s.last || s.missing || s.blind || !s.moved ? 'end' : ''}" style="height:${s.last ? 0 : pct}%;--h:${s.last ? 0 : pct}%"></i></div>
      <div class="flow">${flow}</div><div class="ex">${st ? `<button class="chip" data-stuck="${s.key}">${n0(st)} stuck</button>` : ''}${low || plan ? `<span class="low">${esc([plan, low].filter(Boolean).join(' '))}</span>` : ''}</div></div>`;
  }

  // ------------------------------------------------------------------------------------------------ the two targets
  function visitChart() {
    const p = B.visitPace(S.J, TODAY, S.targets), st = S.tools['walk-day'].state;
    const say = st !== 'ok' && !p.days.some((d) => d.n) ? `No visit data yet, so there is nothing to compare. The target of ${p.target} a day starts ${nice(p.from)}.` : !p.started ? `Starts ${nice(p.from)}. Visits before that show here but do not count toward the average.`
      : p.average == null ? `The target of ${p.target} a day starts today.` : `<b>${p.average} a day</b> on average over ${pl(p.workdays, 'working day')}. ${p.hit} of ${p.workdays} days reached ${p.target}.`;
    if (st !== 'ok' && !p.days.some((d) => d.n)) return head(`${p.target} visits a day`, say);
    const W = 580, H = 210, top = Math.max(p.target * 1.2, ...p.days.map((d) => d.n)), y = (v) => 168 - v / top * 150, bw = (W - 44) / p.days.length;
    return head(`${p.target} visits a day`, say) + `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Visits by working day against the target of ${p.target}">` + p.days.map((d, i) => { const x = i * bw + 3; return `<rect x="${x}" y="${y(d.n)}" width="${bw - 6}" height="${168 - y(d.n)}" fill="${d.today ? '#7FAAE0' : '#004AAD'}"/><text class="v" x="${x + bw / 2 - 3}" y="${d.n / top > .15 ? 160 : y(d.n) - 6}" text-anchor="middle" ${d.n / top > .15 && !d.today ? 'style="fill:#fff"' : ''}>${d.n}</text><text x="${x + bw / 2 - 3}" y="188" text-anchor="middle">${d.today ? 'Today' : wday(d.day)}</text><text x="${x + bw / 2 - 3}" y="205" text-anchor="middle">${+d.day.slice(5, 7)}/${+d.day.slice(8)}</text>`; }).join('')
      + `<path d="M0 ${y(p.target)}H${W - 40}" stroke="#0B2347" stroke-width="2" stroke-dasharray="5 4"/><text class="t" x="${W - 34}" y="${y(p.target) + 5}">${p.target}</text></svg>`;
  }
  const head = (h, say) => `<h2>${h}</h2><p class="say">${say}</p>`;
  function cardChart() {
    const c = B.cardPace(S.J, TODAY, S.targets), miss = S.tools['block-builder'].state !== 'ok' && !c.n, title = `${n0(c.target)} cards a month`, m = MO[+c.month.slice(5, 7) - 1], note = !DEMO && B.apart(c.month, B.addDays(c.end, 31)); // told in December too
    if (miss) return head(title, 'No card data yet, so there is nothing to compare. Cards show here once a block is saved in Block Builder.' + (note ? ` <b>${note}</b>` : ''));
    const say = `<b>${n0(c.n)} cards</b> in ${m}${c.n && c.plan === c.n ? ', by their planned mail days' : ''}. ` + (!DEMO && c.apart ? `These are Block Builder cards only. <b>${note}</b>` : !c.started ? `The monthly target starts ${nice(c.from)}.` : c.n >= c.target ? 'The month is covered.' : c.left ? `An even pace would be ${n0(c.should)} by today. ${n0(c.perDay)} a mailing day covers the rest.` : `${n0(c.target - c.n)} short of the target on the last mailing day.`) + (note && !c.apart ? ` <b>${note}</b>` : '');
    const W = 580, top = Math.max(c.target, c.n) * 1.06, days = B.diff(c.month, c.end) || 1, x = (d) => B.diff(c.month, d) / days * (W - 62), y = (v) => 178 - v / top * 160; let path = `M0 178`; c.line.forEach((p) => { path += `H${x(p.day).toFixed(1)}V${y(p.n).toFixed(1)}`; });
    const X = x(TODAY), wd = B.workdays(c.month, c.end), pace = !c.started ? '' : wd.map((d, i) => `${x(d).toFixed(1)},${y(c.target * (i + 1) / wd.length).toFixed(1)}`).join(' ');
    return head(title, say) + `<svg viewBox="0 0 ${W} 210" role="img" aria-label="Cards mailed this month against an even pace to ${c.target}"><path d="${path}V178Z" fill="#004AAD"/>` + (pace ? `<polyline points="0,178 ${pace}" fill="none" stroke="#0B2347" stroke-width="2" stroke-dasharray="5 4"/>` : '') + `<path d="M0 178H${W - 62}" stroke="#0B2347"/><text class="v" x="${X + 8}" y="${Math.min(y(c.n) + 12, 172)}">${n0(c.n)}</text><text class="t" x="${x(wd[wd.length - 1]) + 8}" y="${y(c.target) + 5}">${n0(c.target)}</text><text x="0" y="198">${nice(c.month)}</text><text x="${Math.min(Math.max(X, 60), W - 130)}" y="198" text-anchor="middle">Today</text><text x="${W - 62}" y="198" text-anchor="end">${nice(c.end)}</text></svg>`;
  }

  // ------------------------------------------------------------------------------------------------ tables
  const cell = (s, attr) => (s.missing ? '<span class="z">no data</span>' : s.count ? `<button data-list="${s.key}" ${attr}>${n0(s.count)}</button>` : '<span class="z">0</span>');
  function channelTable(f) {
    const rows = B.channels(S.J, { ...f, channel: '' }, S.tools);
    return `<p class="lead">${S.credit === 'first' ? 'Each office is in one row: the first card, visit or call that reached it. The rows add up to the total.' : 'Each row is every office that channel touched. An office with a card and a visit is in both rows, so rows overlap.'}</p>
      <div class="scroll"><table><thead><tr><th>Channel</th>${B.STEPS.map((s) => `<th>${s.label}</th>`).join('')}<th>Visits to walkthrough</th><th>Won a month</th></tr></thead><tbody>` + rows.map((r) => { const v = r.steps[2], w = r.steps[3], both = v.offices.filter((o) => o.first.walkthrough).length, won = r.steps[5];
        return `<tr><td>${esc(r.name)}</td>${r.steps.map((s) => `<td>${cell(s, `data-ch="${esc(r.key)}"`)}</td>`).join('')}<td>${v.missing || w.missing ? '<span class="z">no data</span>' : both ? `1 in ${Math.round(v.count / both)}` : v.count ? '<span class="z">none yet</span>' : ''}</td><td>${won.priced ? usd(won.cents) : ''}</td></tr>`; }).join('') + '</tbody></table></div>';
  }
  function weekTable(f) {
    const T = { ...B.TARGETS, ...S.targets }, rows = B.weeks(S.J, TODAY, 8, { channel: S.ch, credit: S.credit }, S.tools);
    return `<p class="lead">Each office is counted in the week it first reached the step. Cards and doors count every piece and every visit, next to the target for that week's working days.${!DEMO && rows.some((w) => B.apart(w.from, w.to)) ? ` <b>${B.apart('2027-01-01', '2027-01-31')}</b>` : ''}</p><div class="scroll"><table><thead><tr><th>Week of</th>${B.STEPS.map((s) => `<th>${s.label}</th>`).join('')}<th>Cards, of target</th><th>Doors, of target</th></tr></thead><tbody>` + rows.map((w) => {
      const wd = B.workdays(w.from, w.to), vt = wd.filter((d) => d >= T.visitsFrom).length * T.visitsADay, ct = Math.round(wd.filter((d) => d >= T.cardsFrom).reduce((a, d) => a + T.cardsAMonth / B.mailDays(d, T.cardsFrom).length, 0));
      const of = (n, t, miss, note) => (miss ? '<span class="z">no data</span>' : `${n0(n)}<small>${S.ch ? '' : note || (t ? `of ${n0(t)}` : 'no target yet')}</small>`);
      return `<tr><td>${nice(w.from)}${w.now ? '<small>so far</small>' : ''}</td>${w.steps.map((s) => `<td>${cell(s, `data-week="${w.from}"`)}</td>`).join('')}<td>${of(w.cards.n, ct, w.steps[1].missing, !DEMO && B.apart(w.from, w.to) ? 'January list not counted' : '')}</td><td>${of(w.doors.n, vt, w.steps[2].missing)}</td></tr>`; }).join('') + '</tbody></table></div>';
  }

  // ------------------------------------------------------------------------------------------------ page
  function draw() {
    const f = filter(), steps = B.board(S.J, f, S.tools), K = S.K = B.stuck(S.J, TODAY, f, S.limits, S.tools), chans = [...new Set(S.J.offices.flatMap((o) => [...o.chans]))].map((k) => [k, E.CHANNELS[k] || k]).sort((a, b) => (a[1] < b[1] ? -1 : 1));
    const missing = Object.keys(S.tools).filter((t) => S.tools[t].state !== 'ok');
    const top = DEMO ? `Practice copy, set on ${nice(TODAY)}, ${TODAY.slice(0, 4)}. Every office, count, date and price is a sample, not a forecast. <a href="pipeline-board.html">Open the real board</a>` : missing.length ? `${missing.length === 4 ? 'No tool has given any rows yet' : `Waiting on ${toolNames(missing)}`}. A step with nothing to read says "No data yet", never zero. <a href="?demo=1">See the practice copy</a>` : '';
    $('#app').innerHTML = (top ? `<div class="note">${top}</div>` : '') + `<div class="top"><div class="wrap"><div class="bar"><div><h1>Pipeline Board</h1><p>Every office from first lead to signed account. Press a number to see who is in it. Dollars follow the same offices from step to step, so they do not add up across. Closed offices are left out of them.</p></div>
      <div class="filters"><label>Channel<select id="ch"><option value="">All channels</option>${chans.map(([k, n]) => `<option value="${esc(k)}"${k === S.ch ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label><label>Reached the step<select id="when">${Object.entries(WHEN()).map(([k, v]) => `<option value="${k}"${k === S.when ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label></div></div>
      <div class="pipe">${steps.map((s) => stepView(s, K.byStep[s.key])).join('')}</div></div></div>
      <main><div class="wrap">
      <section class="pace"><div>${visitChart()}</div><div>${cardChart()}</div></section>
      <section><h2>${K.total ? `${pl(K.total, 'office')} waiting on a next move` : 'Nothing to chase'}</h2>${K.total ? `<p class="lead">As of today, closest to a sale first. The board fixes nothing itself: each button opens the tool that does.</p><div class="rows">${K.list.map((g) => { const m = B.nextMove(g.rows[0].o, g.rows[0].w, DEMO), one = g.rows.length === 1; return `<div class="row"><button class="n" data-group="${g.code}" aria-label="${g.rows.length}, open the list">${n0(g.rows.length)}</button><div><b>${g.why}</b><span class="soft sm">Longest wait ${pl(g.oldest, 'day')}. Listed after ${pl(g.limit, 'day')}.</span></div><div class="who soft sm">${g.cents ? `${usd(g.cents)} a month in approved prices` : 'No price yet'}</div>${one && !B.canOpen(g.tool) ? `<span class="sm">${esc(g.next)}</span>` : B.canOpen(g.tool) ? `<a class="btn" href="${esc(m.url)}">${g.tool === 'same-day-proposal' ? esc(g.next) : 'Open ' + B.TOOLS[g.tool].name}</a>` : `<button class="btn" data-group="${g.code}">${esc(g.next)}</button>`}</div>`; }).join('')}</div>` : `<p class="good">${missing.length ? 'Nothing is past its usual wait in the connected tools. Steps waiting on a tool that is not connected are not judged.' : 'Every office is inside its usual wait. Nice work.'}</p>`}</section>
      <section><div class="tabs" role="tablist"><button role="tab" data-tab="channel" aria-selected="${S.tab === 'channel'}">By channel</button><button role="tab" data-tab="week" aria-selected="${S.tab === 'week'}">By week</button>${S.tab === 'channel' ? `<button class="btn s" data-credit="${S.credit === 'first' ? 'touch' : 'first'}">${S.credit === 'first' ? 'Show every touch' : 'First contact only'}</button>` : ''}</div>${S.tab === 'week' ? weekTable(f) : channelTable(f)}</section>
      <section><h2>Where the numbers come from</h2><p class="lead">Nobody types a count here. Each tool below is read when the page opens.</p><div class="src">${Object.entries(B.TOOLS).map(([k, t]) => { const x = S.tools[k]; return `<div class="${x.state !== 'ok' ? 'off' : x.part && !DEMO ? 'part' : ''}"><h3>${t.name}</h3><p><b>${x.state !== 'ok' ? 'No data yet' : `${n0(x.n)} rows`}</b></p><p>${esc(x.say)}</p></div>`; }).join('')}</div>
      ${S.cut || S.J.bad ? `<p class="soft sm">${S.cut ? `${pl(S.cut, 'practice row')} left out. ` : ''}${S.J.bad ? `${pl(S.J.bad, 'row')} could not be read (no office, date or step) and ${S.J.bad === 1 ? 'is' : 'are'} not counted.` : ''}</p>` : ''}${S.msg ? `<p class="good" role="status">${esc(S.msg)}</p>` : ''}
      <div class="tools">${DEMO ? '' : '<label class="btn">Bring in a file<input type="file" id="file" accept=".csv" hidden></label>'}<button class="btn" id="out">Save this board as a file</button><button class="btn" id="set">Targets and waits</button>${S.files.length ? `<button class="btn" id="drop">Set aside ${pl(S.files.length, 'file')}</button>` : ''}</div></section></div></main>`;
    over();
  }

  // ------------------------------------------------------------------------------------------------ the list behind a number
  function openList(o) { S.over = { more: 60, view: 'all', ...o }; over(); const x = $('.sheet .x'); if (x) x.focus(); }
  function rowsOf(o) {
    const wait = (x) => B.waiting(x, TODAY, S.limits);
    if (o.group || o.stuckAt) { const gs = S.K.list.filter((g) => (o.group ? g.code === o.group : g.group === o.stuckAt)); return gs.flatMap((g) => g.rows).sort((a, b) => b.w.days - a.w.days); }
    const f = filter(); if (o.ch) f.channel = o.ch; if (o.week) { f.from = o.week; f.to = B.addDays(o.week, 6); } const s = B.board(S.J, f, S.tools).find((x) => x.key === o.step), i = E.STEPS.indexOf(o.step);
    return s.offices.map((x) => ({ o: x, w: wait(x), moved: E.STEPS.slice(i + 1).some((k) => x.first[k]) })).filter((x) => (o.view === 'moved' ? x.moved : o.view === 'here' ? !x.moved && !x.o.closed : o.view === 'closed' ? x.o.closed && !x.moved : true)).sort((a, b) => (a.o.first[o.step] < b.o.first[o.step] ? 1 : -1));
  }
  const nameOf = (o) => o.name || (o.suite ? `Office, suite ${o.suite.toUpperCase()}` : 'Office, name not on the list');
  const cap = (s) => String(s || '').replace(/\b(ne|nw|se|sw)\b/g, (m) => m.toUpperCase()).replace(/(^|\s)([a-z])/g, (m, a, b) => a + b.toUpperCase());
  /** The calculator's starting price, once a week. It is never added to the approved dollars. */
  const startOf = (o) => (P ? B.startPrice(o, P, S.prices) : null);
  function over() {
    const el = $('#over'), o = S.over; if (!o) { el.innerHTML = ''; document.body.style.overflow = ''; return; } document.body.style.overflow = 'hidden';
    if (o.settings) { const L = { ...B.LIMITS, ...S.limits }, T = { ...B.TARGETS, ...S.targets }, n = (k, label, v, type) => `<label>${label}<input name="${k}" type="${type || 'number'}" min="0" value="${v}"></label>`;
      el.innerHTML = `<div class="veil" data-close></div><form class="sheet" role="dialog" aria-modal="true" aria-label="Targets and waits"><header><h2>Targets and waits</h2><p>Saved on this computer.</p><button type="button" class="btn s x" data-close>Close</button></header><div class="form"><h3>Targets</h3>${n('visitsADay', 'Visits a day', T.visitsADay)}${n('visitsFrom', 'Visits count from', T.visitsFrom, 'date')}${n('cardsAMonth', 'Cards a month', T.cardsAMonth)}${n('cardsFrom', 'Cards count from', T.cardsFrom, 'date')}<h3>Days before an office is called stuck</h3>${n('wanted', 'Asked for a walkthrough', L.wanted)}${n('walkthrough', 'After the walkthrough day', L.walkthrough)}${n('proposal', 'Proposal out', L.proposal)}${n('visit', 'Visited', L.visit)}${n('card', 'First card mailed', L.card)}${n('handed', 'After a planned visit or card day', L.handed)}<p><button class="btn go">Save</button></p></div></form>`; return; }
    const rows = rowsOf(o), step = B.STEPS.find((s) => s.key === (o.step || o.stuckAt)), g = o.group && S.K.list.find((x) => x.code === o.group), ch = o.ch || S.ch;
    const title = g ? g.why : o.stuckAt ? `Stuck after: ${step.label.toLowerCase()}` : step.label, where = [ch && (ch === B.NONE ? 'Not contacted yet' : E.CHANNELS[ch] || ch), o.week ? `week of ${nice(o.week)}` : !g && !o.stuckAt && S.when !== 'all' && WHEN()[S.when][0].toLowerCase()].filter(Boolean).join(', ');
    el.innerHTML = `<div class="veil" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><p>${pl(rows.length, 'office')}${where ? ', ' + esc(where) : ''}. Each office is listed once.${DEMO ? ' Sample rows.' : ''}</p><button class="btn s x" data-close>Close</button><div class="pick">${o.step && step.key !== 'won' ? [['all', 'All'], ['moved', 'Moved on'], ['here', 'Still here'], ['closed', 'Closed']].map(([k, n]) => `<button data-view="${k}" aria-pressed="${o.view === k}">${n}</button>`).join('') : ''}<button data-csv>Save list as a file</button></div></header>
      <div class="list">${rows.slice(0, o.more).map(({ o: x, w }) => { const m = B.nextMove(x, w, DEMO), k = o.step || x.at, at = B.STEPS.find((s) => s.key === x.at); return `<div class="item"><div><b>${esc(nameOf(x))}</b><span class="sm">${esc([cap(x.street), x.suite && 'Suite ' + x.suite.toUpperCase(), cap(x.city)].filter(Boolean).join(', '))}</span></div><div class="sm">${w ? `<span class="late">${pl(w.days, 'day')} waiting</span>` : `${at && at.key !== k ? at.label : cap(step ? step.verb : at.verb)} ${nice(x.first[at && at.key !== k ? at.key : k] || '')}`}${x.cents ? `<br><b>${usd(x.cents)} a month</b>` : startOf(x) ? `<br><b>From ${P.usd(startOf(x))} a visit</b>` : ''}</div>${m.url && B.canOpen(m.tool) ? `<a class="btn s" href="${esc(m.url)}">${esc(m.label)}</a>` : `<span class="sm">${esc(m.label)}</span>`}</div>`; }).join('') || '<p class="soft">No offices in this view.</p>'}${rows.length > o.more ? `<p><button class="btn" data-more>Show ${n0(Math.min(200, rows.length - o.more))} more of ${n0(rows.length - o.more)}</button></p>` : ''}</div></div>`;
  }
  function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = (DEMO ? 'SAMPLE-' : '') + name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, [data-close]'); if (!t) return; const d = t.dataset;
    if ('close' in d) { S.over = null; over(); }
    else if (d.list) openList({ step: d.list, ch: d.ch, week: d.week });
    else if (d.stuck) openList({ stuckAt: d.stuck });
    else if (d.group) openList({ group: d.group });
    else if (d.view) { S.over.view = d.view; S.over.more = 60; over(); }
    else if ('more' in d) { S.over.more += 200; over(); }
    else if ('csv' in d) download(`offices-${S.over.step || S.over.group || S.over.stuckAt}-${TODAY}.csv`, E.toCsv(rowsOf(S.over).map(({ o, w }) => ({ name: nameOf(o), street: cap(o.street), suite: o.suite, city: cap(o.city), ...o.first, days_waiting: w ? w.days : '', monthly_dollars: o.cents ? Math.round(o.cents / 100) : '', starts_at_a_visit: startOf(o) ? (startOf(o) / 100).toFixed(2) : '', next_move: B.nextMove(o, w).label, tool: (B.TOOLS[B.nextMove(o, w).tool] || {}).name || '' })), ['name', 'street', 'suite', 'city', ...E.STEPS, 'days_waiting', 'monthly_dollars', 'starts_at_a_visit', 'next_move', 'tool']));
    else if (d.tab) { S.tab = d.tab; draw(); }
    else if (d.credit) { S.credit = d.credit; draw(); }
    else if (t.id === 'out') download(`pipeline-${TODAY}.csv`, E.toCsv(S.events.filter((x) => x.step !== 'lead')));   // leads come with Radar's list, so the file stays small
    else if (t.id === 'set') { S.over = { settings: true }; over(); }
    else if (t.id === 'drop') { S.files = []; store(); S.msg = 'The files are set aside. Bring one in again any time.'; read().then(draw); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.over) { S.over = null; over(); } });
  document.addEventListener('submit', (e) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); const num = (k) => Math.max(0, Math.round(+v[k] || 0)); S.targets = { visitsADay: num('visitsADay') || B.TARGETS.visitsADay, cardsAMonth: num('cardsAMonth') || B.TARGETS.cardsAMonth, visitsFrom: v.visitsFrom || B.TARGETS.visitsFrom, cardsFrom: v.cardsFrom || B.TARGETS.cardsFrom }; S.limits = Object.fromEntries(Object.keys(B.LIMITS).map((k) => [k, num(k)])); store(); S.over = null; draw(); });
  document.addEventListener('change', async (e) => {
    const t = e.target; if (t.id === 'ch') { S.ch = t.value; draw(); } else if (t.id === 'when') { S.when = t.value; draw(); }
    else if (t.id === 'file' && t.files[0]) {
      const f = t.files[0], r = E.fromFile(await f.text(), S.radar || { today: TODAY });
      if (!r.rows.length) { S.msg = `${f.name} is not a file this board knows. It reads its own file, and Radar's log, walking list and mail list.`; draw(); return; }
      S.files = S.files.filter((x) => x.name !== f.name).concat([{ name: f.name, on: TODAY, rows: r.rows }]); const ok = store();
      S.msg = `${r.kind}: ${pl(r.rows.length, 'row')} read${r.bad ? `, ${r.bad} could not be read` : ''}.${ok ? '' : ' This browser is full, so it is only here until the page closes.'}`; await read(); draw();
    }
  });
  read().then(() => { draw(); const o = Q.get('open'); if (o && E.STEPS.includes(o)) openList({ step: o }); else if (o) openList({ group: o }); }).catch((err) => { $('#app').innerHTML = `<p class="wrap" style="padding-top:40px">The board could not read the tools: ${esc(err.message)}. Reload the page to try again.</p>`; });
})();
