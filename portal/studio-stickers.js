/* Studio stickers (module video-studio; owner: Claude for Jack, 2026-12-13).
 * One kit of on-screen graphics for every Studio section: Video now; Postcards and the Ad Factory can load the same file.
 * Jack 2026-12-13: "get title cards, get key points, get name tag, get logo, get arrows and icons ... stickers I can put on these things,
 * captions to my words, bullet points of the core concepts, value drivers ... click a setting and it would put that on there."
 * The looks match the Ad Factory's (same class names and colors: cobalt #0047ab, yellow #ffef00, navy #0d1b3d) so they read as one brand.
 *
 *   StudioStickers.css            style text, injected once by install()
 *   StudioStickers.groups         [{key, name, items:[sticker template]}] for the picker
 *   StudioStickers.html(s)        the sticker's inner HTML (s = {type, look, text, ...})
 *   StudioStickers.place(el, s)   position + size inside a stage that has `container-type: inline-size` (x, y = centre in %, size in cqw)
 *   StudioStickers.frame(s, t)    {opacity, transform} at timeline second t (pop / slide / fade / none in and out); bullets reveal by line
 *   StudioStickers.captions(segs, opts)   caption stickers from talk segments [{start, in, out, phrases:[[from,to,text]], words:[[from,to,w]]}]
 * Pure browser code, no dependencies. Text is always escaped. No emojis (house rule): icons are inline SVG.
 */
(function (root) {
  "use strict";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };

  var G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.8 6C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z"/><path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.8-6C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>';
  var STARS = '<span class="ss-stars">&#9733;&#9733;&#9733;&#9733;&#9733;</span>';

  // Simple line icons (24x24, stroke = currentColor).
  var ICONS = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    home: '<path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
    shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    leaf: '<path d="M5 19c0-8 5-13 14-14-.5 9-6 14-14 14z"/><path d="M5 19l7-7"/>',
    camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
    calendar: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4.5-2 1.5c1 2.5 3 4.5 5.5 5.5l1.5-2 4.5 1.5v3c0 1-1 2-2 2C10.5 19.5 4.5 13.5 4.5 5.5c0-1 1-2 2-2z"/>',
    gift: '<rect x="4" y="9" width="16" height="11" rx="1"/><path d="M3 9h18M12 9v11"/><path d="M12 9c-2-4-6-4-6-1.5S9.5 9 12 9c2.5 0 6 1 6-1.5S14 5 12 9z"/>',
    sparkle: '<path d="M12 3c.8 4.5 2.5 6.2 7 7-4.5.8-6.2 2.5-7 7-.8-4.5-2.5-6.2-7-7 4.5-.8 6.2-2.5 7-7z"/><path d="M19 15.5c.3 1.6.9 2.2 2.5 2.5-1.6.3-2.2.9-2.5 2.5-.3-1.6-.9-2.2-2.5-2.5 1.6-.3 2.2-.9 2.5-2.5z"/>',
    people: '<circle cx="9" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3.5 19c0-3.5 2.5-6 5.5-6s5.5 2.5 5.5 6M14 14c3.5-.5 6.5 1.5 6.5 5"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
    tag: '<path d="M3.5 12.5V4h8.5l8.5 8.5-8.5 8.5z"/><circle cx="8" cy="8.5" r="1.5"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4 6.5l1 1 2-2M4 12l1 1 2-2M4 17.5l1 1 2-2"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    message: '<path d="M4 5h16v11H9l-5 4z"/>',
    broom: '<path d="M14.5 3.5l-4 8"/><path d="M7 12.5h7l3 8H4z"/><path d="M8.5 16l-1 4.5M12 16l.5 4.5"/>',
  };
  function icon(name) { return '<svg class="ss-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.check) + "</svg>"; }
  var ARROWS = { right: "M3 12h15M13 6l6 6-6 6", left: "M21 12H6M11 6l-6 6 6 6", up: "M12 21V6M6 11l6-6 6 6", down: "M12 3v15M6 13l6 6 6-6", curve: "M4 18c2-8 8-12 15-12M14 2.5l5 3.5-4 4.5" };

  var css = [
    ".ss{position:absolute;width:max-content;transform-origin:center;font-family:Poppins,system-ui,-apple-system,sans-serif;line-height:1.05;white-space:pre;text-align:center;will-change:transform,opacity}",
    ".ss *{box-sizing:border-box}",
    ".ss-ico{width:1.15em;height:1.15em;flex:none;vertical-align:-.18em}",
    ".ss-stars{color:#fbbc05;letter-spacing:.05em}",
    // titles
    ".ss-title-tile{display:inline-block;background:#ffef00;color:#0047ab;font-weight:800;padding:.22em .45em .16em;border-radius:.14em;transform:rotate(-2deg);box-shadow:0 .08em .3em rgba(0,0,0,.35)}",
    ".ss-title-band{background:#0047ab;color:#fff;font-weight:800;padding:.3em .7em;text-transform:uppercase;border-top:.12em solid #ffef00}",
    ".ss-title-bold{color:#ffef00;font-weight:800;text-transform:uppercase;text-shadow:0 .05em .2em rgba(0,0,0,.6),0 0 .05em rgba(0,0,0,.6)}",
    ".ss-title-outline{color:#ffef00;font-weight:800;text-transform:uppercase;-webkit-text-stroke:.06em #0047ab;paint-order:stroke fill;text-shadow:0 .06em .15em rgba(0,0,0,.35)}",
    ".ss-title-white{background:#fff;color:#0047ab;font-weight:800;padding:.22em .55em;border-radius:.5em;box-shadow:0 .08em .3em rgba(0,0,0,.3)}",
    ".ss-title-plain{color:#fff;font-weight:800;text-shadow:0 .05em .22em rgba(0,0,0,.65)}",
    // key points + bullets
    ".ss-point{display:flex;align-items:center;gap:.45em;background:#fff;color:#0d1b3d;font-weight:700;padding:.4em .7em;border-radius:.3em;border-left:.28em solid #ffef00;box-shadow:0 .08em .3em rgba(0,0,0,.3);white-space:normal;text-align:left;max-width:22em}",
    ".ss-point .ss-ico{color:#0047ab}",
    ".ss-point-blue{display:flex;align-items:center;gap:.45em;background:#0047ab;color:#fff;font-weight:700;padding:.4em .75em;border-radius:.3em;box-shadow:0 .08em .3em rgba(0,0,0,.3);white-space:normal;text-align:left;max-width:22em}",
    ".ss-point-blue .ss-ico{color:#ffef00}",
    ".ss-bullets{background:rgba(13,27,61,.86);color:#fff;padding:.6em .9em .5em;border-radius:.35em;text-align:left;white-space:normal;max-width:24em;box-shadow:0 .08em .35em rgba(0,0,0,.35)}",
    ".ss-bullets .hd{font-weight:800;color:#ffef00;margin-bottom:.35em;text-transform:uppercase;font-size:.8em;letter-spacing:.04em}",
    ".ss-bullets .li{display:flex;white-space:nowrap;gap:.45em;align-items:flex-start;font-weight:600;margin:0 0 .35em;transition:opacity .25s,transform .25s}",
    ".ss-bullets .li .ss-ico{color:#ffef00;margin-top:.05em}",
    ".ss-bullets.white{background:#fff;color:#0d1b3d}.ss-bullets.white .hd{color:#0047ab}.ss-bullets.white .li .ss-ico{color:#1e8e3e}",
    // value drivers / badges / prices (Ad Factory looks)
    ".ss-chip{display:inline-flex;align-items:center;gap:.35em;background:rgba(255,255,255,.96);color:#0047ab;padding:.3em .7em;border-radius:999px;font-weight:700;box-shadow:0 .06em .2em rgba(0,0,0,.25)}",
    ".ss-pill{display:inline-flex;align-items:center;gap:.35em;background:#ffef00;color:#0047ab;padding:.35em .9em;border-radius:999px;font-weight:800;box-shadow:0 .08em .25em rgba(0,0,0,.3)}",
    ".ss-pillb{display:inline-flex;align-items:center;gap:.35em;background:#0047ab;color:#fff;padding:.35em .9em;border-radius:999px;font-weight:800;box-shadow:0 .08em .25em rgba(0,0,0,.3)}",
    ".ss-burst{width:4.2em;height:4.2em;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#ffef00;color:#0047ab;font-weight:800;line-height:1;clip-path:polygon(50% 0,61% 12%,76% 6%,79% 22%,94% 24%,88% 39%,100% 50%,88% 61%,94% 76%,79% 78%,76% 94%,61% 88%,50% 100%,39% 88%,24% 94%,21% 78%,6% 76%,12% 61%,0 50%,12% 39%,6% 24%,21% 22%,24% 6%,39% 12%)}",
    ".ss-seal{width:3.9em;height:3.9em;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#0047ab;color:#ffef00;border:.12em solid #ffef00;font-weight:800;line-height:1;box-shadow:0 .08em .3em rgba(0,0,0,.3)}",
    ".ss-g{background:#fff;color:#0d1b3d;padding:.4em .65em;border-radius:.35em;box-shadow:0 .08em .3em rgba(0,0,0,.3);display:flex;align-items:center;gap:.4em;font-weight:700;text-align:left}",
    ".ss-g svg{width:1.25em;height:1.25em;flex:none}",
    ".ss-review{background:#fff;color:#0d1b3d;padding:.6em .8em;border-radius:.45em;box-shadow:0 .08em .3em rgba(0,0,0,.3);width:13em;white-space:normal;text-align:left;font-weight:600;line-height:1.3}",
    ".ss-review .hd{display:flex;align-items:center;gap:.35em;font-weight:800;margin-bottom:.3em}.ss-review svg{width:1.1em;height:1.1em}.ss-review .q{font-size:.82em}",
    // name tag + logos
    ".ss-name{display:flex;align-items:stretch;text-align:left;box-shadow:0 .08em .3em rgba(0,0,0,.35)}",
    ".ss-name .bar{width:.3em;background:#ffef00}.ss-name .tx{background:#0047ab;color:#fff;padding:.35em .8em .35em .6em}",
    ".ss-name .n1{font-weight:800}.ss-name .n2{font-weight:600;font-size:.62em;opacity:.92;margin-top:.15em}",
    ".ss-name.white .tx{background:#fff;color:#0d1b3d}.ss-name.white .n2{color:#0047ab}",
    ".ss-logo-square{width:3.2em;height:3.2em;background:#0047ab;border-radius:.5em;color:#ffef00;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1}",
    ".ss-logo-yellow{width:3.2em;height:3.2em;background:#ffef00;border-radius:.5em;color:#0047ab;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1}",
    ".ss-logo-round{width:3.3em;height:3.3em;border-radius:50%;background:#0047ab;border:.12em solid #ffef00;color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;line-height:1}",
    ".ss-logo-square span,.ss-logo-yellow span{font-size:.62em}.ss-logo-round span{font-size:.58em}",
    ".ss-logo-word{color:#fff;font-weight:800;letter-spacing:.02em;text-shadow:0 .05em .2em rgba(0,0,0,.5)}",
    ".ss-logo-wordb{background:#0047ab;color:#ffef00;font-weight:800;padding:.25em .6em;border-radius:.2em}",
    // arrows + icons + links
    ".ss-arrow svg{width:3em;height:3em;display:block;filter:drop-shadow(0 .05em .12em rgba(0,0,0,.45))}",
    ".ss-arrow.yellow{color:#ffef00}.ss-arrow.blue{color:#0047ab}.ss-arrow.white{color:#fff}",
    ".ss-icon-disc{width:2.4em;height:2.4em;border-radius:50%;display:flex;align-items:center;justify-content:center;background:#0047ab;color:#ffef00;box-shadow:0 .08em .3em rgba(0,0,0,.3)}",
    ".ss-icon-disc .ss-ico{width:1.4em;height:1.4em}",
    ".ss-icon-disc.yellow{background:#ffef00;color:#0047ab}.ss-icon-disc.white{background:#fff;color:#0047ab}",
    ".ss-url{background:rgba(13,27,61,.88);color:#fff;padding:.3em .75em;border-radius:.3em;font-weight:700;letter-spacing:.02em}",
    ".ss-timer{display:flex;align-items:center;gap:.35em;background:#fff;color:#0047ab;padding:.3em .7em;border-radius:.4em;font-weight:800;box-shadow:0 .08em .3em rgba(0,0,0,.3);font-variant-numeric:tabular-nums}",
    // captions
    ".ss-cap{white-space:normal;max-width:30em;font-weight:700;line-height:1.25}",
    ".ss-cap.box span{background:rgba(13,27,61,.82);color:#fff;padding:.12em .4em;border-radius:.2em;box-decoration-break:clone;-webkit-box-decoration-break:clone}",
    ".ss-cap.yellow{color:#ffef00;text-transform:uppercase;font-weight:800;text-shadow:0 .06em .2em rgba(0,0,0,.7),0 0 .06em #000}",
    ".ss-cap.white{color:#fff;font-weight:800;text-shadow:0 .06em .2em rgba(0,0,0,.75),0 0 .06em #000}",
    ".ss-cap .hl{color:#ffef00}",
    // full-frame cards
    ".ss-card{width:100cqw;height:56.25cqw;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4em;background:#0047ab;color:#fff;font-weight:800;white-space:pre}",
    ".ss-card .big{display:inline-block;background:#ffef00;color:#0047ab;padding:.2em .45em .14em;border-radius:.12em;transform:rotate(-2deg)}",
    ".ss-card .sm{font-size:.5em;font-weight:600;opacity:.95}",
    ".ss-card.yellow{background:#ffef00;color:#0047ab}.ss-card.yellow .big{background:#0047ab;color:#ffef00}",
  ].join("\n");

  // ---------------------------------------------------------------- catalog
  // Each template becomes a sticker with an id, start time and length when added. x, y = centre in % of the stage; size in cqw.
  var VALUE_DRIVERS = ["Two hours, two pros", "Same team every visit", "W-2 employees, trained by us", "Insured and background checked",
    "Non-toxic, no fragrance", "Fresh equipment every day", "Photo report after every clean", "No contracts", "Book online any time",
    "Buy 6, get 1 to gift", "Frequency discounts", "100% of tips go to the team"];
  var groups = [
    { key: "titles", name: "Title cards", items: [
      { type: "title", look: "tile", text: "Two Hour Maids", size: 6.5, x: 50, y: 45, anim: "pop", len: 3 },
      { type: "title", look: "band", text: "Our three cleaning options", size: 3.6, x: 50, y: 14, anim: "slide", len: 3.5 },
      { type: "title", look: "bold", text: "Two-hour clean", size: 6, x: 50, y: 18, anim: "pop", len: 3 },
      { type: "title", look: "outline", text: "Checklist clean", size: 6, x: 50, y: 18, anim: "pop", len: 3 },
      { type: "title", look: "white", text: "Four-hour home detailing", size: 4, x: 50, y: 16, anim: "pop", len: 3 },
      { type: "title", look: "plain", text: "Built different", size: 5.5, x: 50, y: 18, anim: "fade", len: 3 },
      { type: "card", look: "blue", text: "Before you book|What to know", size: 6, x: 50, y: 50, anim: "fade", len: 3 },
      { type: "card", look: "yellow", text: "Thank you|See you soon", size: 6, x: 50, y: 50, anim: "fade", len: 3 },
    ] },
    { key: "points", name: "Key points", items: [
      { type: "point", look: "white", icon: "clock", text: "Flat rate: two hours, two pros", size: 2.6, x: 72, y: 22, anim: "slide", len: 4 },
      { type: "point", look: "white", icon: "list", text: "Priced by scope, not time", size: 2.6, x: 72, y: 22, anim: "slide", len: 4 },
      { type: "point", look: "blue", icon: "home", text: "Homes under 2,500 sq ft", size: 2.6, x: 72, y: 22, anim: "slide", len: 4 },
      { type: "point", look: "blue", icon: "x", text: "No hazardous or hoarding cleanups", size: 2.6, x: 72, y: 22, anim: "slide", len: 4 },
      { type: "bullets", look: "navy", title: "Before we come", text: "Declutter floors and counters\nClose doors to skip a room\nCatch-up cleans take longer", size: 2.4, x: 75, y: 40, anim: "slide", len: 8 },
      { type: "bullets", look: "white", title: "Every visit", text: "Same two-person team\nNon-toxic products\nPhoto report after", size: 2.4, x: 75, y: 40, anim: "slide", len: 8 },
    ] },
    { key: "drivers", name: "Value drivers", items: VALUE_DRIVERS.map(function (t, i) {
      var ic = ["clock", "people", "people", "shield", "leaf", "sparkle", "camera", "x", "calendar", "gift", "tag", "star"][i];
      return { type: "badge", look: i % 3 === 2 ? "pillb" : i % 3 === 1 ? "pill" : "chip", icon: ic, text: t, size: 2.6, x: 50, y: 72, anim: "pop", len: 3 };
    }).concat([{ type: "bullets", look: "navy", title: "Built different", text: VALUE_DRIVERS.slice(1, 5).join("\n"), size: 2.3, x: 76, y: 42, anim: "slide", len: 10 }]) },
    { key: "name", name: "Name tag + logo", items: [
      { type: "name", look: "blue", text: "Jack K|Owner, Two Hour Maids", size: 3.2, x: 20, y: 70, anim: "slide", len: 5 },
      { type: "name", look: "white", text: "Jack K|Owner, Two Hour Maids", size: 3.2, x: 20, y: 70, anim: "slide", len: 5 },
      { type: "logo", look: "square", size: 2.6, x: 92, y: 12, anim: "fade", len: 6 },
      { type: "logo", look: "yellow", size: 2.6, x: 92, y: 12, anim: "fade", len: 6 },
      { type: "logo", look: "round", size: 2.6, x: 92, y: 12, anim: "fade", len: 6 },
      { type: "logo", look: "word", size: 2.4, x: 86, y: 9, anim: "fade", len: 6 },
      { type: "logo", look: "wordb", size: 2.4, x: 86, y: 9, anim: "fade", len: 6 },
    ] },
    { key: "arrows", name: "Arrows + icons", items: [
      { type: "arrow", look: "yellow", dir: "right", size: 3, x: 30, y: 55, anim: "pop", len: 2.5 },
      { type: "arrow", look: "yellow", dir: "left", size: 3, x: 70, y: 55, anim: "pop", len: 2.5 },
      { type: "arrow", look: "yellow", dir: "down", size: 3, x: 50, y: 30, anim: "pop", len: 2.5 },
      { type: "arrow", look: "white", dir: "up", size: 3, x: 50, y: 70, anim: "pop", len: 2.5 },
      { type: "arrow", look: "yellow", dir: "curve", size: 3, x: 40, y: 50, anim: "pop", len: 2.5 },
    ].concat(["check", "clock", "home", "shield", "leaf", "camera", "calendar", "phone", "gift", "sparkle", "people", "star", "message", "broom", "x"].map(function (n, i) {
      return { type: "icon", look: ["blue", "yellow", "white"][i % 3], icon: n, size: 3, x: 85, y: 50, anim: "pop", len: 2.5 };
    })) },
    { key: "links", name: "Book now + links", items: [
      { type: "badge", look: "pill", text: "BOOK NOW  >", size: 3.2, x: 50, y: 72, anim: "pop", len: 4 },
      { type: "badge", look: "pillb", text: "Book in about a minute", size: 3, x: 50, y: 72, anim: "pop", len: 4 },
      { type: "url", look: "dark", text: "twohourmaids.com", size: 3, x: 50, y: 72, anim: "slide", len: 5 },
      { type: "badge", look: "chip", icon: "message", text: "Text us: 763-230-6795", size: 2.6, x: 50, y: 72, anim: "slide", len: 5 },
      { type: "badge", look: "chip", icon: "list", text: "See the checklist on our website", size: 2.6, x: 50, y: 72, anim: "slide", len: 5 },
      { type: "timer", look: "white", text: "2:00", size: 3, x: 88, y: 12, anim: "pop", len: 4 },
    ] },
    { key: "reviews", name: "Google + prices", items: [
      { type: "google", look: "g", text: "5.0|Google reviews", size: 2.8, x: 80, y: 15, anim: "pop", len: 4 },
      { type: "google", look: "review", text: "Matthew P.|We've used Twohourmaids a few times now and they have always been prompt, professional, and helpful!", size: 2.2, x: 78, y: 40, anim: "slide", len: 6 },
      { type: "google", look: "review", text: "Jayant C.|Very professional and thorough. Jack and team go above and beyond in doing things the right way.", size: 2.2, x: 78, y: 40, anim: "slide", len: 6 },
      { type: "price", look: "burst", text: "$189|+ tax", size: 3, x: 85, y: 25, anim: "pop", len: 3 },
      { type: "price", look: "seal", text: "Every other|week|$189", size: 3, x: 85, y: 25, anim: "pop", len: 3 },
      { type: "price", look: "pill", text: "$222 one time", size: 3, x: 85, y: 25, anim: "pop", len: 3 },
    ] },
  ];
  var LOOKS = {
    title: [["tile", "Yellow tile"], ["band", "Blue band"], ["bold", "Big yellow"], ["outline", "Yellow outline"], ["white", "White pill"], ["plain", "Plain white"]],
    card: [["blue", "Blue card"], ["yellow", "Yellow card"]],
    point: [["white", "White"], ["blue", "Blue"]],
    bullets: [["navy", "Dark"], ["white", "White"]],
    badge: [["chip", "White chip"], ["pill", "Yellow pill"], ["pillb", "Blue pill"]],
    name: [["blue", "Blue"], ["white", "White"]],
    logo: [["square", "Blue square"], ["yellow", "Yellow square"], ["round", "Round"], ["word", "Word"], ["wordb", "Word on blue"]],
    arrow: [["yellow", "Yellow"], ["white", "White"], ["blue", "Blue"]],
    icon: [["blue", "Blue"], ["yellow", "Yellow"], ["white", "White"]],
    url: [["dark", "Dark"]], timer: [["white", "White"]], google: [["g", "Stars"], ["review", "Review"]],
    price: [["burst", "Burst"], ["seal", "Seal"], ["pill", "Pill"]],
    caption: [["box", "Dark box"], ["yellow", "Big yellow"], ["white", "White"]],
  };
  var TYPE_NAMES = { title: "Title", card: "Full card", point: "Key point", bullets: "Bullets", badge: "Badge", name: "Name tag", logo: "Logo",
    arrow: "Arrow", icon: "Icon", url: "Link", timer: "Timer", google: "Google", price: "Price", caption: "Caption" };

  // ---------------------------------------------------------------- drawing
  function html(s, t) {
    var parts = String(s.text || "").split("|"), look = s.look || "";
    switch (s.type) {
      case "title": return '<div class="ss-title-' + esc(look) + '">' + esc(s.text) + "</div>";
      case "card": return '<div class="ss-card ' + esc(look) + '"><div class="big">' + esc(parts[0]) + '</div>' + (parts[1] ? '<div class="sm">' + esc(parts[1]) + "</div>" : "") + "</div>";
      case "point": return '<div class="ss-point' + (look === "blue" ? "-blue" : "") + '">' + (s.icon ? icon(s.icon) : "") + "<span>" + esc(s.text) + "</span></div>";
      case "bullets": {
        var lines = String(s.text || "").split("\n").filter(Boolean);
        return '<div class="ss-bullets ' + esc(look) + '">' + (s.title ? '<div class="hd">' + esc(s.title) + "</div>" : "") +
          lines.map(function (l, i) { return '<div class="li" data-i="' + i + '">' + icon("check") + "<span>" + esc(l) + "</span></div>"; }).join("") + "</div>";
      }
      case "badge": return '<div class="ss-' + esc(look) + '">' + (s.icon ? icon(s.icon) : "") + "<span>" + esc(s.text) + "</span></div>";
      case "name": return '<div class="ss-name ' + esc(look) + '"><div class="bar"></div><div class="tx"><div class="n1">' + esc(parts[0]) + '</div><div class="n2">' + esc(parts[1] || "") + "</div></div></div>";
      case "logo":
        if (look === "word") return '<div class="ss-logo-word">TWO HOUR MAIDS</div>';
        if (look === "wordb") return '<div class="ss-logo-wordb">TWO HOUR MAIDS</div>';
        return '<div class="ss-logo-' + esc(look) + '"><span>TWO<br>HOUR<br>MAIDS</span></div>';
      case "arrow": return '<div class="ss-arrow ' + esc(look) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="' + (ARROWS[s.dir] || ARROWS.right) + '"/></svg></div>';
      case "icon": return '<div class="ss-icon-disc ' + esc(look) + '">' + icon(s.icon) + "</div>";
      case "url": return '<div class="ss-url">' + esc(s.text) + "</div>";
      case "timer": {
        // Counts down from the text (m:ss) across the sticker's length, so "2:00" ticks while it is on screen.
        var m = /^(\d+):(\d\d)$/.exec(String(s.text || "").trim()), shown = s.text;
        if (m && t != null) { var left = Math.max(0, (+m[1]) * 60 + (+m[2]) - Math.max(0, Math.floor(t - (s.at || 0)))); shown = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0"); }
        return '<div class="ss-timer">' + icon("clock") + "<span>" + esc(shown) + "</span></div>";
      }
      case "google":
        if (look === "review") return '<div class="ss-review"><div class="hd">' + G + "<span>" + esc(parts[0]) + "</span>" + STARS + '</div><div class="q">"' + esc(parts[1] || "") + '"</div></div>';
        return '<div class="ss-g">' + G + '<div style="line-height:1.15"><div>' + esc(parts[0]) + " " + STARS + '</div><div style="font-size:.75em;font-weight:600">' + esc(parts[1] || "") + "</div></div></div>";
      case "price":
        if (look === "burst" || look === "seal") return '<div class="ss-' + look + '">' + parts.map(function (p) { return '<div style="font-size:' + (/\$/.test(p) ? 1.25 : 0.55) + 'em">' + esc(p) + "</div>"; }).join("") + "</div>";
        return '<div class="ss-pill"><span>' + esc(parts.join(" ")) + "</span></div>";
      case "caption": {
        var words = String(s.text || ""), hl = s.hl;
        var body = hl != null ? words.split(" ").map(function (w, i) { return i === hl ? '<b class="hl">' + esc(w) + "</b>" : esc(w); }).join(" ") : esc(words);
        return '<div class="ss-cap ' + esc(look || "box") + '"><span>' + body + "</span></div>";
      }
    }
    return '<div class="ss-chip">' + esc(s.text || s.type) + "</div>";
  }

  function place(el, s) {
    el.className = "ss";
    var full = s.type === "card";
    el.style.left = (full ? 50 : s.x == null ? 50 : s.x) + "%";
    el.style.top = (full ? 50 : s.y == null ? 50 : s.y) + "%";
    el.style.fontSize = (s.size || 3) + "cqw";
    el.dataset.base = "translate(-50%,-50%) rotate(" + (s.rot || 0) + "deg)";
    el.style.transform = el.dataset.base;
  }

  // Animation in and out (0.35 s each side). Returns null when the sticker is off screen at t.
  var IN = 0.35;
  function frame(s, t) {
    var a = +s.at || 0, len = Math.max(0.3, +s.len || 3), e = a + len;
    if (t < a || t >= e) return null;
    var k = Math.min(1, (t - a) / IN, (e - t) / IN), ease = 1 - Math.pow(1 - Math.max(0, k), 3), anim = s.anim || "pop";
    var extra = "", op = 1;
    if (anim === "pop") { extra = " scale(" + (0.6 + 0.4 * ease + (k < 1 && t - a < IN ? 0.06 * Math.sin(Math.PI * ease) : 0)) + ")"; op = Math.min(1, ease * 1.6); }
    else if (anim === "slide") { var dx = (s.x || 50) >= 50 ? 1 : -1; extra = " translateX(" + (dx * (1 - ease) * 40) + "%)"; op = ease; }
    else if (anim === "fade") { op = ease; }
    return { opacity: op, transform: extra, reveal: s.type === "bullets" ? Math.floor((t - a) / Math.max(0.6, Math.min(1.6, (len - 1) / Math.max(1, String(s.text || "").split("\n").length)))) : null };
  }

  // Apply frame(s, t) to an element made by place(). Bullets reveal one line at a time.
  function show(el, s, t) {
    var f = frame(s, t);
    if (!f) { el.style.display = "none"; return false; }
    el.style.display = "";
    el.style.opacity = f.opacity;
    el.style.transform = el.dataset.base + f.transform;
    if (f.reveal != null) {
      var li = el.querySelectorAll(".li");
      for (var i = 0; i < li.length; i++) { var on = i <= f.reveal; li[i].style.opacity = on ? 1 : 0; li[i].style.transform = on ? "none" : "translateX(.6em)"; }
    }
    if (s.type === "timer") el.innerHTML = html(s, t);
    return true;
  }

  // Caption stickers for a talk timeline. segs: [{start, in, out, phrases:[[from,to,text]], words:[[from,to,w]]}] (seconds in the clip).
  // Long phrases are split into chunks of about `max` words; with word times each chunk gets its own exact time.
  // Words the transcriber gets wrong in Jack's Dec 6 clips (2026-12-14). Whole phrases only, so normal words elsewhere are safe.
  // opts.fixes adds more: [[wrong, right], ...]. Applied to captions only; the clip transcripts stay as they were.
  var CAPTION_FIXES = [["2L Remains", "Two Hour Maids"], ["two-hour maids", "Two Hour Maids"], ["two hour maids", "Two Hour Maids"],
    ["Twohourmaids", "Two Hour Maids"], ["for poking", "for booking"], ["being praised on", "being priced on"],
    ["The two aren't clean", "The two-hour clean"], ["foul orders", "foul odors"], ["narrow lockways", "narrow walkways"],
    ["personable longings", "personal belongings"], ["post at notes", "Post-it notes"], ["ensure, and background", "insure, and background"],
    ["is the declutter", "is to declutter"], ["get to gift", "get one to gift"], ["get to cleaning to a friend", "gift a cleaning to a friend"],
    ["buying cleanliness", "buying cleanings"], ["W2 employees", "W-2 employees"]];
  function fixText(text, extra) {
    var list = CAPTION_FIXES.concat(extra || []);
    for (var i = 0; i < list.length; i++) {
      var from = String(list[i][0] || ""); if (!from) continue;
      var re = new RegExp("(^|[^A-Za-z0-9])" + from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?=$|[^A-Za-z0-9])", "gi");
      text = text.replace(re, function (m, pre) { return pre + list[i][1]; });
    }
    return text;
  }
  function captions(segs, opts) {
    opts = opts || {};
    var max = opts.words || 7, out = [], fx = opts.fixes || [];
    (segs || []).forEach(function (g) {
      var words = (g.words && g.words.length ? g.words : null);
      if (!words) {
        words = [];
        (g.phrases || []).forEach(function (p) {
          var ws = fixText(String(p[2]), fx).split(/\s+/).filter(Boolean), step = (p[1] - p[0]) / Math.max(1, ws.length);
          ws.forEach(function (w, i) { words.push([p[0] + i * step, p[0] + (i + 1) * step, w]); });
        });
      }
      words = words.filter(function (w) { return w[1] > g.in && w[0] < g.out; });
      for (var i = 0; i < words.length; i += max) {
        var chunk = words.slice(i, i + max), from = Math.max(g.in, chunk[0][0]), to = Math.min(g.out, chunk[chunk.length - 1][1] + 0.15);
        if (to - from < 0.2) continue;
        out.push({ id: "cap" + out.length, type: "caption", look: opts.look || "box", text: fixText(chunk.map(function (w) { return w[2]; }).join(" "), fx),
          at: +(g.start + from - g.in).toFixed(2), len: +(to - from).toFixed(2), x: 50, y: opts.y || 88, size: opts.size || 3, anim: "none", auto: true });
      }
    });
    // No overlap: each caption ends where the next begins.
    for (var j = 0; j + 1 < out.length; j++) if (out[j].at + out[j].len > out[j + 1].at) out[j].len = Math.max(0.2, +(out[j + 1].at - out[j].at).toFixed(2));
    return out;
  }

  var installed = false;
  function install(doc) {
    doc = doc || root.document;
    if (installed || !doc) return;
    var st = doc.createElement("style");
    st.textContent = css;
    doc.head.appendChild(st);
    installed = true;
  }

  var api = { css: css, groups: groups, looks: LOOKS, typeNames: TYPE_NAMES, valueDrivers: VALUE_DRIVERS, icons: Object.keys(ICONS),
              html: html, place: place, frame: frame, show: show, captions: captions, fixText: fixText, captionFixes: CAPTION_FIXES, install: install, esc: esc };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StudioStickers = api;
})(typeof window !== "undefined" ? window : globalThis);
