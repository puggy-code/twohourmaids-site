/* Postcard Studio catalog (2026-12-13, owner: marketing, claude/postcard-studio). Purpose: the data behind the Canva-style panels in
   web/postcard-studio.html (driven by web/postcard-studio-tools.js): elements drawn as inline SVG in code (no downloaded pictures),
   text presets (placeholder words only, never new customer lines), extra Google Fonts, colour palettes + brand kit, background
   gradients and patterns, photo filters + adjustments, photo masks, text effects and layout presets.
   Everything here is plain data and pure functions so jest can check it (src/lib/__tests__/postcardStudio.test.ts).
   Icons draw in a 100 x 100 box with currentColor, so the shape's fill colour paints them. Element kinds are "i-<id>". */
(function (root) {
  "use strict";
  var CC = "currentColor", WH = "#fff";
  // ---------------------------------------------------------------------------------------------- tiny SVG helpers (100 x 100 box)
  function P(d, o) { return '<path d="' + d + '" fill="' + CC + '"' + (o || "") + "/>"; }
  function PW(d) { return '<path d="' + d + '" fill="' + WH + '"/>'; }
  function L(d, w) { return '<path d="' + d + '" fill="none" stroke="' + CC + '" stroke-width="' + (w || 7) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  function LW(d, w) { return '<path d="' + d + '" fill="none" stroke="' + WH + '" stroke-width="' + (w || 6) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
  // non-scaling stroke: lines, frames and doodles keep their weight when stretched
  function LN(d, w, extra) { return '<path d="' + d + '" fill="none" stroke="' + CC + '" stroke-width="' + (w || 4) + '" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"' + (extra || "") + "/>"; }
  function O(x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + CC + '"/>'; }
  function OW(x, y, r) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + WH + '"/>'; }
  function OR(x, y, r, w) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="none" stroke="' + CC + '" stroke-width="' + (w || 6) + '"/>'; }
  function E(x, y, rx, ry) { return '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + CC + '"/>'; }
  function R(x, y, w, h, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '" fill="' + CC + '"/>'; }
  function RW(x, y, w, h, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (r || 0) + '" fill="' + WH + '"/>'; }
  function G(deg, inner) { return '<g transform="rotate(' + deg + ' 50 50)">' + inner + "</g>"; }
  function f1(n) { return Math.round(n * 10) / 10; }
  function starD(n, ro, ri, cx, cy) { cx = cx == null ? 50 : cx; cy = cy == null ? 50 : cy; var p = [];
    for (var i = 0; i < n * 2; i++) { var r = i % 2 ? ri : ro, a = (-90 + i * 180 / n) * Math.PI / 180; p.push(f1(cx + Math.cos(a) * r) + " " + f1(cy + Math.sin(a) * r)); }
    return "M" + p.join("L") + "Z"; }
  function polyD(n, r, rot) { var p = []; rot = rot == null ? -90 : rot;
    for (var i = 0; i < n; i++) { var a = (rot + i * 360 / n) * Math.PI / 180; p.push(f1(50 + Math.cos(a) * r) + " " + f1(50 + Math.sin(a) * r)); }
    return "M" + p.join("L") + "Z"; }
  function quad(x, y, r) { return "M" + x + " " + (y - r) + "Q" + x + " " + y + " " + (x + r) + " " + y + "Q" + x + " " + y + " " + x + " " + (y + r) + "Q" + x + " " + y + " " + (x - r) + " " + y + "Q" + x + " " + y + " " + x + " " + (y - r) + "Z"; }
  function TX(t, size, fill) { return '<text x="50" y="52" text-anchor="middle" dominant-baseline="central" font-family="Poppins,Inter,system-ui,sans-serif" font-weight="700" font-size="' + size + '" fill="' + fill + '">' + t + "</text>"; }
  function fringe(y0, y1) { var d = ""; for (var x = 18; x <= 82; x += 8) d += "M" + x + " " + y0 + "V" + y1; return L(d, 3); }
  // seeded blobs: smooth closed curves through 8 wobbly points (Catmull-Rom to cubic)
  function blobD(seed) {
    var s = seed * 9301 + 49297, rnd = function () { s = (s * 9301 + 49297) % 233280; return s / 233280; }, n = 8, pts = [];
    for (var i = 0; i < n; i++) { var a = i * 2 * Math.PI / n, r = 32 + rnd() * 16; pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r]); }
    var d = "M" + f1(pts[0][0]) + " " + f1(pts[0][1]);
    for (var j = 0; j < n; j++) { var p0 = pts[(j - 1 + n) % n], p1 = pts[j], p2 = pts[(j + 1) % n], p3 = pts[(j + 2) % n];
      d += "C" + f1(p1[0] + (p2[0] - p0[0]) / 6) + " " + f1(p1[1] + (p2[1] - p0[1]) / 6) + " " + f1(p2[0] - (p3[0] - p1[0]) / 6) + " " + f1(p2[1] - (p3[1] - p1[1]) / 6) + " " + f1(p2[0]) + " " + f1(p2[1]); }
    return d + "Z"; }
  function stampEdge() { var s = R(6, 6, 88, 88); for (var i = 0; i <= 10; i++) { var t = 6 + i * 8.8; s += OW(t, 6, 3) + OW(t, 94, 3) + OW(6, t, 3) + OW(94, t, 3); } return s + '<rect x="16" y="16" width="68" height="68" fill="none" stroke="#fff" stroke-width="2"/>'; }
  function windowGrid(x0, y0, cols, rows, dx, dy, w, h) { var s = ""; for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) s += RW(x0 + c * dx, y0 + r * dy, w, h, 1); return s; }
  function scallopFrame() { var d = "", i; for (i = 0; i < 8; i++) d += (i ? "" : "M4 4") + "a6 6 0 0 1 11.5 0"; d += "M96 4"; for (i = 0; i < 8; i++) d += "a6 6 0 0 1 0 11.5"; d += "M96 96"; for (i = 0; i < 8; i++) d += "a6 6 0 0 1 -11.5 0"; d += "M4 96"; for (i = 0; i < 8; i++) d += "a6 6 0 0 1 0 -11.5"; return LN(d, 3); }
  function ratingRow() { var s = ""; for (var i = 0; i < 5; i++) s += P(starD(5, 9.5, 4, 10 + i * 20, 50)); return s; }

  var BLOCK = "M4 36H58V14L96 50 58 86V64H4z", CHEV = "M20 8h28l36 42-36 42H20l36-42z", SHIELD = "M50 4L90 18v30c0 24-16 40-40 48C26 88 10 72 10 48V18z";

  // [id, name, category, keywords, svg body, stretch?]
  var RAW = [
    // ---- Cleaning
    ["spray", "Spray bottle", "Cleaning", "clean spray bottle", R(34, 42, 34, 52, 6) + P("M38 24h24v16H38z") + P("M60 26h18l4 7H60z") + R(44, 12, 12, 12, 2) + RW(40, 58, 22, 18, 3)],
    ["bucket", "Bucket", "Cleaning", "clean bucket water", P("M18 38h64l-9 54H27z") + L("M24 38Q50 2 76 38", 5) + RW(22, 46, 56, 6, 3)],
    ["mop", "Mop", "Cleaning", "clean mop floor", L("M50 6V66", 7) + P("M28 66h44l8 26H20z") + LW("M34 72v16M44 72v16M56 72v16M66 72v16", 3)],
    ["broom", "Broom", "Cleaning", "sweep broom floor", L("M64 6L50 58", 7) + P("M36 56h28l14 38H22z") + LW("M38 66l-6 24M50 66v24M62 66l6 24", 3)],
    ["sponge", "Sponge", "Cleaning", "sponge scrub", R(12, 30, 76, 44, 10) + OW(30, 52, 5) + OW(52, 60, 4) + OW(68, 46, 5) + OW(42, 42, 3) + OW(74, 62, 3)],
    ["bubbles", "Bubbles", "Cleaning", "soap bubbles foam", OR(38, 58, 26, 5) + OR(72, 28, 15, 5) + OR(78, 74, 10, 5) + L("M26 52a14 14 0 0 1 9-10", 4)],
    ["sparkle-4", "Sparkle", "Cleaning", "shine sparkle twinkle clean", P("M50 4Q55 45 96 50Q55 55 50 96Q45 55 4 50Q45 45 50 4z")],
    ["sparkle-3", "Sparkles", "Cleaning", "shine sparkles clean", P(quad(38, 58, 34) + quad(78, 22, 16) + quad(80, 80, 12))],
    ["shine", "Shine lines", "Cleaning", "shine rays clean glow", L("M50 8v18M50 74v18M8 50h18M74 50h18M20 20l12 12M68 68l12 12M80 20L68 32M20 80l12-12", 7)],
    ["vacuum", "Vacuum", "Cleaning", "vacuum hoover carpet", L("M64 8V54", 7) + R(54, 4, 20, 8, 4) + R(46, 50, 34, 32, 8) + R(26, 80, 60, 12, 6) + OW(63, 66, 6)],
    ["glove", "Rubber glove", "Cleaning", "glove gloves", R(28, 44, 48, 40, 12) + R(30, 18, 10, 38, 5) + R(42, 10, 10, 44, 5) + R(54, 12, 10, 42, 5) + R(66, 20, 10, 36, 5) + '<rect x="14" y="44" width="10" height="30" rx="5" fill="currentColor" transform="rotate(-35 19 59)"/>' + R(30, 80, 44, 14, 3)],
    ["squeegee", "Squeegee", "Cleaning", "window squeegee glass", R(14, 18, 72, 12, 4) + R(14, 28, 72, 5, 2) + R(45, 30, 10, 62, 5)],
    ["duster", "Feather duster", "Cleaning", "duster dust", L("M70 92L46 46", 7) + O(40, 34, 14) + O(28, 24, 10) + O(48, 18, 10) + O(30, 44, 9) + O(54, 36, 9)],
    ["towels", "Folded towels", "Cleaning", "towel linen fold", R(16, 62, 68, 18, 4) + R(20, 42, 60, 18, 4) + R(24, 22, 52, 18, 4) + RW(16, 70, 68, 3) + RW(20, 50, 60, 3) + RW(24, 30, 52, 3)],
    ["trash", "Trash can", "Cleaning", "trash bin garbage", R(16, 20, 68, 10, 3) + R(40, 10, 20, 8, 3) + P("M22 34h56l-6 58H28z") + LW("M40 44v38M50 44v38M60 44v38", 4)],
    ["soap", "Soap pump", "Cleaning", "soap pump hand wash", R(28, 40, 44, 54, 10) + R(44, 24, 12, 18) + P("M42 14h32v8H42z") + RW(36, 56, 28, 20, 4)],
    ["drop", "Water drop", "Cleaning", "water drop", P("M50 6C50 6 18 46 18 64a32 32 0 0 0 64 0C82 46 50 6 50 6z") + LW("M34 64a16 16 0 0 0 10 14", 5)],
    ["checklist", "Checklist", "Cleaning", "checklist list clipboard plan", R(18, 14, 64, 80, 8) + RW(26, 26, 48, 60, 4) + R(36, 8, 28, 14, 4) + L("M32 42l5 5 9-9M54 42h14M32 60l5 5 9-9M54 60h14M32 78h8M54 78h14", 4)],
    ["stopwatch", "Stopwatch", "Cleaning", "timer two hours stopwatch time", OR(50, 56, 36, 8) + R(42, 6, 16, 10, 3) + L("M50 56V34M50 56l14 10", 7) + L("M80 20l8 8", 7)],
    ["washer", "Washing machine", "Cleaning", "laundry washer", R(16, 8, 68, 84, 8) + RW(22, 16, 56, 10, 2) + OW(50, 58, 24) + O(50, 58, 16) + O(30, 21, 3) + O(42, 21, 3)],
    ["iron", "Iron", "Cleaning", "iron laundry", P("M10 78C14 52 34 42 62 42H86V78z") + L("M40 42V30H80", 7) + OW(26, 66, 3) + OW(40, 66, 3)],
    ["basket", "Laundry basket", "Cleaning", "laundry basket", R(10, 30, 80, 10, 4) + P("M16 40h68l-8 52H24z") + LW("M30 50v32M44 50v32M58 50v32M70 50v32", 4)],
    ["dustpan", "Dustpan", "Cleaning", "dustpan sweep", P("M10 40h56l18 40H10z") + L("M66 50L92 30", 8)],
    ["scrub-brush", "Scrub brush", "Cleaning", "brush scrub", R(10, 34, 80, 22, 10) + LW("M22 45h56", 4) + L("M18 60v14M30 60v14M42 60v14M54 60v14M66 60v14M78 60v14", 5)],
    ["toilet-brush", "Toilet brush", "Cleaning", "toilet brush bathroom", L("M50 6V56", 6) + E(50, 66, 16, 12) + P("M30 78h40l-4 16H34z")],
    ["paper-towel", "Paper towel roll", "Cleaning", "paper towel roll", R(24, 10, 40, 80, 6) + E(64, 50, 10, 40) + O(64, 50, 4) + P("M24 86h40v8H24z")],
    // ---- Home
    ["house", "House", "Home", "home house", P("M50 8L94 46H82V92H58V66H42V92H18V46H6z")],
    ["house-chimney", "House with chimney", "Home", "home house chimney", P("M50 10L92 46H82V92H18V46H8z") + R(66, 16, 10, 22) + RW(28, 54, 16, 14) + RW(56, 62, 14, 30)],
    ["house-outline", "House outline", "Home", "home house outline", L("M10 46L50 10L90 46M20 38V90H80V38M42 90V64h16v26", 7)],
    ["door", "Door", "Home", "door entry front", R(24, 6, 52, 88, 4) + RW(32, 14, 36, 32, 3) + RW(32, 54, 36, 32, 3) + O(62, 66, 4)],
    ["window", "Window", "Home", "window glass", R(12, 12, 76, 76, 6) + RW(20, 20, 26, 26, 2) + RW(54, 20, 26, 26, 2) + RW(20, 54, 26, 26, 2) + RW(54, 54, 26, 26, 2)],
    ["sofa", "Sofa", "Home", "sofa couch living room", R(8, 40, 18, 40, 6) + R(74, 40, 18, 40, 6) + R(18, 26, 64, 34, 8) + R(18, 56, 64, 20, 4) + R(14, 80, 8, 10) + R(78, 80, 8, 10)],
    ["bed", "Bed", "Home", "bed bedroom", R(8, 22, 10, 70, 3) + R(8, 52, 84, 24, 4) + R(82, 42, 10, 50, 3) + R(22, 38, 22, 14, 6)],
    ["bathtub", "Bathtub", "Home", "bathtub bath bathroom", R(6, 46, 88, 10, 4) + P("M12 56h76v8a20 20 0 0 1-20 20H32a20 20 0 0 1-20-20z") + L("M20 46V20a8 8 0 0 1 16 0", 6) + R(22, 84, 8, 10) + R(70, 84, 8, 10)],
    ["shower", "Shower", "Home", "shower bathroom", L("M20 92V20a12 12 0 0 1 12-12h20a12 12 0 0 1 12 12v8", 7) + P("M48 28h32l-4 10H52z") + O(54, 50, 3) + O(64, 50, 3) + O(74, 50, 3) + O(58, 62, 3) + O(70, 62, 3) + O(64, 74, 3)],
    ["sink", "Sink", "Home", "sink kitchen faucet tap", P("M8 52h84v6a26 26 0 0 1-26 26H34A26 26 0 0 1 8 58z") + L("M50 52V24a10 10 0 0 1 20 0", 7) + R(40, 46, 20, 8, 3)],
    ["faucet", "Faucet", "Home", "faucet tap water", R(14, 30, 46, 14, 4) + P("M50 30h20a14 14 0 0 1 14 14v10H70V44H50z") + R(30, 18, 14, 14, 3) + R(22, 14, 30, 6, 3) + P("M77 64c0 0-5 7-5 10a5 5 0 0 0 10 0c0-3-5-10-5-10z")],
    ["lamp", "Lamp", "Home", "lamp light", P("M28 10h44l14 40H14z") + R(46, 50, 8, 32) + R(28, 82, 44, 10, 4)],
    ["plant", "House plant", "Home", "plant pot green", P("M28 62h44l-6 32H34z") + P("M50 62C30 60 18 44 20 24C38 28 50 40 50 62z") + P("M50 62C70 60 82 44 80 24C62 28 50 40 50 62z") + P("M50 60C44 40 46 20 50 6C54 20 56 40 50 60z")],
    ["chair", "Chair", "Home", "chair seat", R(26, 8, 48, 44, 6) + R(22, 50, 56, 12, 4) + R(26, 60, 8, 32) + R(66, 60, 8, 32)],
    ["table", "Table", "Home", "table dining", R(6, 30, 88, 12, 4) + R(14, 40, 8, 52) + R(78, 40, 8, 52)],
    ["stairs", "Stairs", "Home", "stairs steps", P("M8 92V74H28V56H48V38H68V20H92V92z")],
    ["fridge", "Fridge", "Home", "fridge refrigerator kitchen", R(22, 4, 56, 92, 8) + RW(22, 38, 56, 3) + RW(30, 14, 4, 16, 2) + RW(30, 48, 4, 22, 2)],
    ["oven", "Oven", "Home", "oven stove range kitchen", R(12, 10, 76, 82, 6) + RW(20, 34, 60, 48, 4) + R(28, 42, 44, 30, 3) + OW(26, 22, 4) + OW(40, 22, 4) + OW(54, 22, 4) + OW(68, 22, 4)],
    ["toilet", "Toilet", "Home", "toilet bathroom", R(16, 8, 30, 40, 6) + P("M16 50h68c0 18-12 28-30 28H44v14H30V78C20 74 16 62 16 50z")],
    ["mirror", "Mirror", "Home", "mirror", '<ellipse cx="50" cy="42" rx="28" ry="36" fill="none" stroke="currentColor" stroke-width="8"/>' + L("M38 30l14-14M40 46l26-26", 4) + R(46, 78, 8, 12) + R(32, 88, 36, 6, 3)],
    ["rug", "Rug", "Home", "rug carpet floor", R(14, 24, 72, 52, 4) + '<rect x="22" y="32" width="56" height="36" fill="none" stroke="#fff" stroke-width="3"/>' + fringe(24, 14) + fringe(76, 86)],
    ["key", "Key", "Home", "key keys move in", OR(30, 50, 16, 9) + L("M46 50H90M78 50v14M66 50v10", 9)],
    ["doormat", "Welcome mat", "Home", "mat door welcome", R(8, 30, 84, 40, 6) + '<rect x="16" y="38" width="68" height="24" rx="3" fill="none" stroke="#fff" stroke-width="3"/>'],
    ["closet", "Closet", "Home", "closet wardrobe", R(16, 6, 68, 88, 4) + RW(49, 6, 2, 88) + RW(40, 42, 4, 16, 2) + RW(56, 42, 4, 16, 2)],
    // ---- City
    ["apartment", "Apartment building", "City", "apartment building tower facilities", R(22, 6, 56, 88, 3) + windowGrid(30, 14, 3, 6, 15, 12, 10, 7) + RW(43, 84, 14, 10)],
    ["office", "Office building", "City", "office building facilities commercial", R(10, 30, 36, 64) + R(46, 10, 44, 84) + windowGrid(16, 38, 2, 5, 14, 10, 8, 6) + windowGrid(52, 18, 3, 7, 12, 10, 8, 6)],
    ["skyline", "Skyline", "City", "city skyline minneapolis downtown", P("M4 94V60h12V40h10v20h8V24h14v36h6V48h12V14h6V8h4v6h6v46h8V36h12v58z")],
    ["church", "Church", "City", "church worship", L("M50 4v18M42 11h16", 5) + P("M50 22L74 42V94H26V42z") + RW(44, 70, 12, 24) + R(10, 54, 16, 40) + R(74, 54, 16, 40)],
    ["school", "School", "City", "school building", P("M50 12L90 36H10z") + R(16, 36, 68, 58) + RW(42, 64, 16, 30) + RW(22, 46, 12, 12) + RW(66, 46, 12, 12) + R(48, 2, 4, 12) + P("M52 2h12l-3 4 3 4H52z")],
    ["store", "Store front", "City", "store shop storefront", R(10, 40, 80, 54) + P("M6 22h88l-4 20H10z") + RW(18, 52, 30, 26) + RW(56, 52, 24, 42)],
    ["factory", "Factory", "City", "factory warehouse industrial", P("M6 94V48l22 14V48l22 14V48l22 14V20h16v74z")],
    ["bridge", "Bridge", "City", "bridge river", R(4, 56, 92, 8) + L("M10 56Q50 6 90 56", 6) + L("M26 56V34M38 56V22M50 56V18M62 56V22M74 56V34", 4) + R(14, 64, 8, 28) + R(78, 64, 8, 28)],
    ["car", "Car", "City", "car drive", P("M8 66V52l12-20h56l12 20h4v14z") + RW(26, 38, 20, 12, 2) + RW(52, 38, 20, 12, 2) + O(28, 68, 10) + O(72, 68, 10) + OW(28, 68, 4) + OW(72, 68, 4)],
    ["van", "Van", "City", "van crew vehicle", R(6, 30, 64, 40, 6) + P("M70 40h14l10 14v16H70z") + RW(74, 44, 10, 10, 2) + O(24, 72, 10) + O(76, 72, 10) + OW(24, 72, 4) + OW(76, 72, 4)],
    ["pin", "Map pin", "City", "location map pin place address", P("M50 4C30 4 16 18 16 38c0 26 34 58 34 58s34-32 34-58C84 18 70 4 50 4z") + OW(50, 38, 13)],
    ["hospital", "Clinic", "City", "hospital clinic medical", R(14, 20, 72, 74) + RW(44, 30, 12, 32) + RW(34, 40, 32, 12) + RW(42, 74, 16, 20)],
    ["bus", "Bus", "City", "bus transit", R(14, 10, 72, 72, 10) + RW(22, 20, 56, 28, 4) + OW(30, 64, 5) + OW(70, 64, 5) + R(20, 80, 12, 12, 3) + R(68, 80, 12, 12, 3)],
    ["block", "Neighborhood", "City", "neighborhood houses street block", P("M4 94V60l14-14 14 14v34z") + P("M36 94V48l16-16 16 16v46z") + P("M72 94V60l12-12 12 12v34z")],
    ["townhomes", "Townhomes", "City", "townhome row houses", P("M4 94V40l16-14 16 14 16-14 16 14 16-14 16 14v54z") + windowGrid(12, 50, 5, 2, 17, 18, 8, 8)],
    ["mailbox", "Mailbox", "City", "mailbox mail post", P("M20 30a16 16 0 0 1 32 0v26H20z") + R(36, 14, 44, 42, 10) + R(46, 56, 8, 38) + R(66, 20, 4, 18) + R(66, 20, 14, 8)],
    // ---- Nature
    ["sun", "Sun", "Nature", "sun sunny summer", O(50, 50, 20) + L("M50 6v14M50 80v14M6 50h14M80 50h14M19 19l10 10M71 71l10 10M81 19L71 29M19 81l10-10", 7)],
    ["cloud", "Cloud", "Nature", "cloud weather", P("M26 78a18 18 0 0 1-2-36 24 24 0 0 1 46-8 20 20 0 0 1 6 44z")],
    ["moon", "Moon", "Nature", "moon night", P("M60 8a42 42 0 1 0 32 66A34 34 0 0 1 60 8z")],
    ["snowflake", "Snowflake", "Nature", "snow winter snowflake holiday", L("M50 6v88M12 28l76 44M12 72l76-44", 6) + L("M40 12l10 10 10-10M40 88l10-10 10 10", 5)],
    ["rain", "Rain cloud", "Nature", "rain cloud weather", P("M26 60a16 16 0 0 1-2-32 22 22 0 0 1 42-7 18 18 0 0 1 6 39z") + L("M30 72l-4 12M50 72l-4 12M70 72l-4 12", 6)],
    ["tree", "Tree", "Nature", "tree park", O(50, 36, 28) + O(30, 50, 18) + O(70, 50, 18) + R(44, 60, 12, 34)],
    ["pine", "Pine tree", "Nature", "pine evergreen winter holiday", P("M50 4L78 44H64L86 74H14L36 44H22z") + R(44, 74, 12, 20)],
    ["flower", "Flower", "Nature", "flower spring", O(50, 26, 16) + O(74, 44, 16) + O(64, 72, 16) + O(36, 72, 16) + O(26, 44, 16) + OW(50, 50, 10)],
    ["mountain", "Mountains", "Nature", "mountain outdoor", P("M4 88L36 30l20 30 12-16 28 44z")],
    ["waves", "Water waves", "Nature", "water wave lake", L("M6 36q11-12 22 0t22 0 22 0 22 0M6 58q11-12 22 0t22 0 22 0 22 0M6 80q11-12 22 0t22 0 22 0 22 0", 6)],
    ["rainbow", "Rainbow", "Nature", "rainbow", L("M10 80a40 40 0 0 1 80 0", 8) + L("M24 80a26 26 0 0 1 52 0", 8) + L("M38 80a12 12 0 0 1 24 0", 8)],
    ["leaf", "Leaf", "Nature", "eco green leaf natural", P("M14 86C12 40 44 14 90 10C90 56 62 88 14 86z") + LW("M20 80Q48 52 76 24", 4)],
    ["sprout", "Sprout", "Nature", "sprout grow new spring", L("M50 94V50", 6) + P("M50 54C34 54 22 44 20 26 38 26 50 36 50 54z") + P("M50 46C50 26 62 14 82 12 82 32 70 46 50 46z")],
    ["maple", "Fall leaf", "Nature", "fall autumn leaf maple", P("M50 4l8 18 14-6-4 18 18 2-12 14 8 12-20-2-6 14-6-14-20 2 8-12-12-14 18-2-4-18 14 6z") + L("M50 60v34", 5)],
    // ---- Business
    ["phone", "Phone", "Business", "phone call handset", P("M30 8l14 6-6 22-10 6c4 12 12 20 24 26l6-10 22-6 6 14c-4 12-14 22-28 18C34 78 22 62 16 40 12 24 18 12 30 8z")],
    ["mobile", "Mobile phone", "Business", "mobile text cell", R(28, 4, 44, 92, 8) + RW(33, 14, 34, 64, 2) + OW(50, 87, 4)],
    ["chat", "Chat bubble", "Business", "chat text message", P("M14 14h72a6 6 0 0 1 6 6v44a6 6 0 0 1-6 6H40L22 88V70h-8a6 6 0 0 1-6-6V20a6 6 0 0 1 6-6z") + OW(32, 42, 5) + OW(50, 42, 5) + OW(68, 42, 5)],
    ["envelope", "Envelope", "Business", "mail envelope letter postcard", R(8, 20, 84, 60, 6) + LW("M12 26l38 30 38-30", 6)],
    ["dollar", "Dollar sign", "Business", "dollar money price", L("M66 28c-4-8-12-12-18-12-10 0-18 6-18 15 0 20 38 12 38 33 0 10-9 16-20 16-8 0-16-4-20-12M48 6v88", 9)],
    ["percent", "Percent", "Business", "percent sale off discount", OR(28, 28, 12, 8) + OR(72, 72, 12, 8) + L("M80 16L20 84", 9)],
    ["pricetag", "Price tag", "Business", "price tag sale", P("M50 6h40v40L48 88 12 52z") + OW(74, 22, 7)],
    ["gift", "Gift", "Business", "gift present card", R(12, 34, 76, 18, 3) + R(18, 52, 64, 42, 3) + RW(46, 34, 8, 60) + L("M50 34C40 14 22 16 26 28 30 36 50 34 50 34zM50 34C60 14 78 16 74 28 70 36 50 34 50 34z", 5)],
    ["heart", "Heart", "Business", "heart love", P("M50 88C20 66 6 50 6 32A20 20 0 0 1 50 22a20 20 0 0 1 44 10c0 18-14 34-44 56z")],
    ["thumbs-up", "Thumbs up", "Business", "like thumbs up good", P("M8 44h16v48H8z") + P("M30 44l16-34c8 0 12 6 10 14l-4 14h28a8 8 0 0 1 8 9l-6 38a8 8 0 0 1-8 7H30z")],
    ["smile", "Smile", "Business", "smile happy face", O(50, 50, 44) + OW(35, 40, 6) + OW(65, 40, 6) + LW("M30 60q20 18 40 0", 6)],
    ["rating", "Five-star rating", "Business", "rating review stars five", ratingRow()],
    ["shield-check", "Shield with check", "Business", "insured shield check safe", P(SHIELD) + LW("M32 50l12 12 24-24", 8)],
    ["lock", "Lock", "Business", "lock secure", R(20, 44, 60, 48, 8) + L("M32 44V30a18 18 0 0 1 36 0v14", 9) + OW(50, 64, 6) + RW(47, 66, 6, 14, 3)],
    ["bulb", "Light bulb", "Business", "idea light bulb", P("M50 6a30 30 0 0 0-18 54c4 4 6 8 6 14h24c0-6 2-10 6-14A30 30 0 0 0 50 6z") + R(38, 78, 24, 6, 3) + R(40, 88, 20, 6, 3)],
    ["megaphone", "Megaphone", "Business", "megaphone announce", P("M10 40h16l44-24v68L26 60H10z") + R(18, 60, 12, 26, 4) + L("M80 36q8 14 0 28", 6)],
    ["camera", "Camera", "Business", "camera photo report", R(6, 28, 88, 60, 8) + R(34, 16, 32, 16, 4) + OW(50, 58, 20) + O(50, 58, 12)],
    ["picture", "Picture", "Business", "photo picture image", R(8, 14, 84, 72, 6) + RW(14, 20, 72, 60, 3) + P("M14 80L38 50l16 18 10-10 22 22z") + O(66, 36, 7)],
    ["check", "Check mark", "Business", "check tick yes done", L("M14 52l24 24L88 22", 14)],
    ["x-mark", "X mark", "Business", "x cross no", L("M18 18l64 64M82 18L18 82", 14)],
    ["plus", "Plus", "Business", "plus add", L("M50 12v76M12 50h76", 16)],
    ["minus", "Minus", "Business", "minus", L("M12 50h76", 16)],
    ["info", "Info", "Business", "info information", O(50, 50, 44) + OW(50, 28, 6) + RW(44, 40, 12, 36, 4)],
    ["question", "Question", "Business", "question help faq", O(50, 50, 44) + LW("M36 38a14 14 0 1 1 20 12c-6 4-6 8-6 12", 9) + OW(50, 76, 6)],
    ["trophy", "Trophy", "Business", "trophy award best", P("M28 8h44v20a22 22 0 0 1-44 0z") + L("M28 16H14v6a12 12 0 0 0 14 12M72 16h14v6a12 12 0 0 1-14 12", 6) + R(44, 48, 12, 22) + R(30, 70, 40, 10, 3) + R(24, 82, 52, 10, 3)],
    ["crown", "Crown", "Business", "crown best premium", P("M8 30l20 20 22-34 22 34 20-20-8 52H16z") + R(16, 86, 68, 8, 3)],
    ["rocket", "Rocket", "Business", "rocket fast launch", P("M50 4c16 12 22 30 18 54H32C28 34 34 16 50 4z") + P("M32 46L18 66v12l16-8zM68 46l14 20v12l-16-8z") + OW(50, 34, 7) + P("M42 62h16l-8 26z")],
    ["search", "Magnifier", "Business", "search find magnifier", OR(42, 42, 28, 10) + L("M62 62l26 26", 12)],
    ["bell", "Bell", "Business", "bell notify alert", P("M50 8a26 26 0 0 0-26 26v22l-10 16h72L76 56V34A26 26 0 0 0 50 8z") + O(50, 82, 9)],
    ["person", "Person", "Business", "person user customer", O(50, 28, 18) + P("M14 94c0-22 16-38 36-38s36 16 36 38z")],
    ["team", "Team", "Business", "team people crew staff", O(32, 34, 14) + O(68, 34, 14) + P("M6 86c0-18 12-30 26-30s26 12 26 30z") + P("M42 86c0-18 12-30 26-30s26 12 26 30z")],
    ["briefcase", "Briefcase", "Business", "briefcase business commercial", R(8, 28, 84, 60, 8) + L("M36 28V18h28v10", 7) + RW(8, 50, 84, 4)],
    ["bar-chart", "Bar chart", "Business", "chart growth results", R(10, 60, 16, 32) + R(32, 44, 16, 48) + R(54, 28, 16, 64) + R(76, 12, 16, 80)],
    ["clock", "Clock", "Business", "clock time hours", OR(50, 50, 40, 9) + L("M50 26v24l16 12", 8)],
    ["calendar", "Calendar", "Business", "calendar date schedule", R(12, 18, 76, 72, 8) + RW(18, 36, 64, 48, 3) + R(26, 10, 8, 16, 4) + R(66, 10, 8, 16, 4) + O(32, 50, 5) + O(50, 50, 5) + O(68, 50, 5) + O(32, 64, 5) + O(50, 64, 5) + O(68, 64, 5) + O(32, 78, 4) + O(50, 78, 4)],
    ["credit-card", "Card", "Business", "card pay payment", R(6, 20, 88, 60, 8) + RW(6, 34, 88, 12) + RW(16, 58, 24, 8, 2)],
    ["scan-frame", "Scan frame", "Business", "qr scan code frame", L("M8 30V8h22M70 8h22v22M92 70v22H70M30 92H8V70", 8) + R(30, 30, 14, 14) + R(56, 30, 14, 14) + R(30, 56, 14, 14) + R(54, 54, 8, 8) + R(64, 64, 8, 8)],
    ["handshake-dot", "Thank you heart", "Business", "thanks heart hand", P("M50 80C28 64 16 52 16 38a14 14 0 0 1 34-8 14 14 0 0 1 34 8c0 14-12 26-34 42z") + LW("M34 40h32", 5)],
    // ---- Arrows (drawn as shapes)
    ["arrow-right", "Arrow right", "Arrows", "arrow right next", P(BLOCK)],
    ["arrow-down", "Arrow down", "Arrows", "arrow down", G(90, P(BLOCK))],
    ["arrow-left", "Arrow left", "Arrows", "arrow left back", G(180, P(BLOCK))],
    ["arrow-up", "Arrow up", "Arrows", "arrow up", G(270, P(BLOCK))],
    ["arrow-double", "Double arrow", "Arrows", "double arrow both ways", P("M4 50L30 18v18h40V18l26 32-26 32V64H30v18z")],
    ["arrow-updown", "Up and down arrow", "Arrows", "up down arrow", P("M50 4l26 26H60v40h16L50 96 24 70h16V30H24z")],
    ["chevron-right", "Chevron right", "Arrows", "chevron right", P(CHEV)],
    ["chevron-down", "Chevron down", "Arrows", "chevron down", G(90, P(CHEV))],
    ["chevron-left", "Chevron left", "Arrows", "chevron left", G(180, P(CHEV))],
    ["chevron-up", "Chevron up", "Arrows", "chevron up", G(270, P(CHEV))],
    ["arrow-curve", "Curved arrow", "Arrows", "curved arrow", L("M14 82C14 42 40 26 66 24", 10) + P("M62 6l30 18-30 18z")],
    ["arrow-uturn", "U-turn arrow", "Arrows", "u turn arrow back", L("M72 88V42a22 22 0 0 0-44 0v8", 10) + P("M12 44h32L28 70z")],
    ["arrow-circle", "Circular arrow", "Arrows", "circular arrow repeat again", L("M80 52a30 30 0 1 1-10-24", 9) + P("M58 14l26 0-4 24z")],
    ["arrow-thin", "Thin arrow", "Arrows", "thin line arrow", L("M6 50h80M66 28l22 22-22 22", 7)],
    ["pointer", "Pointer", "Arrows", "triangle pointer play", P("M20 8l66 42-66 42z")],
    ["arrow-tag", "Tag arrow", "Arrows", "pentagon arrow tag", P("M4 22h66l26 28-26 28H4z"), true],
    ["arrow-notched", "Notched arrow", "Arrows", "notched arrow step", P("M4 22h66l26 28-26 28H4l18-28z"), true],
    ["arrow-corner", "Corner arrow", "Arrows", "corner turn arrow", L("M14 14v44a14 14 0 0 0 14 14h48", 10) + P("M70 52l24 20-24 20z")],
    // ---- Badges
    ["badge-circle", "Circle badge", "Badges", "badge circle", O(50, 50, 46) + '<circle cx="50" cy="50" r="38" fill="none" stroke="#fff" stroke-width="3"/>'],
    ["badge-ring", "Double ring", "Badges", "badge ring", OR(50, 50, 44, 5) + OR(50, 50, 34, 2)],
    ["rosette", "Rosette", "Badges", "rosette award prize ribbon", P("M34 60L22 96l14-8 8 12 10-34zM66 60l12 36-14-8-8 12-10-34z") + P(starD(16, 36, 31, 50, 40)) + '<circle cx="50" cy="40" r="24" fill="none" stroke="#fff" stroke-width="3"/>'],
    ["scallop", "Scalloped seal", "Badges", "seal scallop sticker", P(starD(32, 48, 43)) + '<circle cx="50" cy="50" r="36" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 3"/>'],
    ["burst-badge", "Starburst badge", "Badges", "burst starburst sale", P(starD(20, 48, 38))],
    ["hex-badge", "Hexagon badge", "Badges", "hexagon badge", P(polyD(6, 48)) + '<path d="' + polyD(6, 38) + '" fill="none" stroke="#fff" stroke-width="3"/>'],
    ["label", "Label", "Badges", "label tag", P("M10 26h80l-8 24 8 24H10l8-24z"), true],
    ["fold-banner", "Folded banner", "Badges", "banner ribbon fold", P("M2 36h18v40H2l8-20z") + P("M98 36H80v40h18l-8-20z") + P("M12 64l8 12V64zM88 64l-8 12V64z", ' opacity=".6"') + R(12, 24, 76, 40), true],
    ["corner-ribbon", "Corner ribbon", "Badges", "corner ribbon", P("M30 0h28l42 42v28z"), true],
    ["bookmark", "Bookmark", "Badges", "bookmark", P("M24 4h52v92L50 74 24 96z")],
    ["medal", "Medal", "Badges", "medal award", P("M28 4h16l10 30H38zM72 4H56L46 34h16z") + O(50, 62, 30) + PW(starD(5, 16, 7, 50, 62))],
    ["sticker", "Sticker", "Badges", "sticker peel", P("M50 4a46 46 0 1 0 46 46H64a14 14 0 0 1-14-14z") + P("M64 50h32L50 4v32a14 14 0 0 0 14 14z", ' opacity=".5"')],
    ["oval-badge", "Oval badge", "Badges", "oval badge", E(50, 50, 48, 32) + '<ellipse cx="50" cy="50" rx="40" ry="25" fill="none" stroke="#fff" stroke-width="3"/>'],
    ["shield", "Shield", "Badges", "shield badge", P(SHIELD)],
    ["postage", "Postage stamp", "Badges", "postage stamp mail", stampEdge()],
    ["ticket-badge", "Ticket", "Badges", "ticket coupon", P("M6 24h88v16a10 10 0 0 0 0 20v16H6V60a10 10 0 0 0 0-20z") + LW("M70 28v44", 3)],
    // ---- Frames (stretch)
    ["frame-square", "Square frame", "Frames", "frame border square", '<rect x="3" y="3" width="94" height="94" fill="none" stroke="currentColor" stroke-width="6" vector-effect="non-scaling-stroke"/>', true],
    ["frame-rounded", "Rounded frame", "Frames", "frame border rounded", '<rect x="3" y="3" width="94" height="94" rx="10" fill="none" stroke="currentColor" stroke-width="6" vector-effect="non-scaling-stroke"/>', true],
    ["frame-double", "Double frame", "Frames", "frame border double", '<rect x="2" y="2" width="96" height="96" fill="none" stroke="currentColor" stroke-width="4" vector-effect="non-scaling-stroke"/><rect x="7" y="7" width="86" height="86" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>', true],
    ["frame-dashed", "Dashed frame", "Frames", "frame border dashed coupon cut", '<rect x="3" y="3" width="94" height="94" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="10 7" vector-effect="non-scaling-stroke"/>', true],
    ["frame-dotted", "Dotted frame", "Frames", "frame border dotted", '<rect x="3" y="3" width="94" height="94" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-dasharray="0.1 11" vector-effect="non-scaling-stroke"/>', true],
    ["frame-corners", "Corner brackets", "Frames", "corners brackets frame", LN("M3 25V3h22M75 3h22v22M97 75v22H75M25 97H3V75", 5), true],
    ["frame-thick-thin", "Thick and thin frame", "Frames", "frame border classic", '<rect x="3" y="3" width="94" height="94" fill="none" stroke="currentColor" stroke-width="8" vector-effect="non-scaling-stroke"/><rect x="10" y="10" width="80" height="80" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/>', true],
    ["frame-ticket", "Ticket frame", "Frames", "ticket coupon frame", '<path d="M0 0h100v38a12 12 0 0 0 0 24v38H0V62a12 12 0 0 0 0-24z" fill="currentColor"/>', true],
    ["frame-stamp", "Stamp frame", "Frames", "stamp perforated frame", stampEdge(), true],
    ["frame-scallop", "Scalloped frame", "Frames", "scallop frame lace", scallopFrame(), true],
    ["frame-ring", "Ring frame", "Frames", "ring circle frame", '<ellipse cx="50" cy="50" rx="47" ry="47" fill="none" stroke="currentColor" stroke-width="6" vector-effect="non-scaling-stroke"/>', true],
    ["frame-arch", "Arch frame", "Frames", "arch window frame", LN("M4 97V48a46 46 0 0 1 92 0v49z", 6), true],
    ["frame-snapshot", "Snapshot frame", "Frames", "polaroid snapshot frame", '<path d="M0 0h100v100H0zM7 7v68h86V7z" fill="currentColor" fill-rule="evenodd"/>', true],
    ["frame-film", "Film strip", "Frames", "film strip frame", '<path d="M0 0h100v100H0zM14 14v72h72V14z" fill="currentColor" fill-rule="evenodd"/>' + RW(3, 8, 6, 6) + RW(3, 30, 6, 6) + RW(3, 52, 6, 6) + RW(3, 74, 6, 6) + RW(91, 8, 6, 6) + RW(91, 30, 6, 6) + RW(91, 52, 6, 6) + RW(91, 74, 6, 6), true],
    ["frame-window", "Window panes", "Frames", "window panes frame", '<path d="M0 0h100v100H0zM6 6v41h41V6zM53 6v41h41V6zM6 53v41h41V53zM53 53v41h41V53z" fill="currentColor" fill-rule="evenodd"/>', true],
    // ---- Lines and dividers (stretch)
    ["line-solid", "Line", "Lines", "line rule divider", LN("M2 50h96", 3), true],
    ["line-thick", "Thick line", "Lines", "thick line rule", LN("M2 50h96", 10), true],
    ["line-dashed", "Dashed line", "Lines", "dashed line cut", LN("M2 50h96", 3, ' stroke-dasharray="12 8"'), true],
    ["line-dotted", "Dotted line", "Lines", "dotted line", LN("M2 50h96", 5, ' stroke-dasharray="0.1 10"'), true],
    ["line-double", "Double line", "Lines", "double line rule", LN("M2 42h96M2 58h96", 2.5), true],
    ["line-wavy", "Wavy line", "Lines", "wavy wave line", LN("M2 50q6-16 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0", 3), true],
    ["line-zigzag", "Zigzag line", "Lines", "zigzag line", LN("M2 50l6-12 6 24 6-24 6 24 6-24 6 24 6-24 6 24 6-24 6 24 6-24 6 24 6-24 6 24 6-24 6 12", 3), true],
    ["line-dotdash", "Dot-dash line", "Lines", "dot dash line", LN("M2 50h96", 3, ' stroke-dasharray="16 6 1 6"'), true],
    ["line-taper", "Tapered line", "Lines", "tapered taper line", P("M0 50L50 42 100 50 50 58z"), true],
    ["line-diamond", "Diamond divider", "Lines", "diamond divider ornament", LN("M2 50h38M60 50h38", 2.5) + P("M50 38l10 12-10 12-10-12z"), true],
    ["line-dots-end", "Line with dots", "Lines", "line dots ends", LN("M10 50h80", 3) + O(6, 50, 5) + O(94, 50, 5), true],
    ["line-arrow", "Line with arrowhead", "Lines", "line arrow pointer", LN("M2 50h86", 3) + P("M84 36l14 14-14 14z"), true],
    ["line-three-dots", "Three dots", "Lines", "dots ornament divider", O(30, 50, 7) + O(50, 50, 7) + O(70, 50, 7)],
    ["line-ornament", "Ornament divider", "Lines", "ornament divider fancy", LN("M2 50h30M68 50h30", 2) + P(quad(50, 50, 14)) + O(36, 50, 3) + O(64, 50, 3), true],
    // ---- Hand-drawn
    ["hd-underline", "Swoosh underline", "Hand-drawn", "underline swoosh brush", LN("M4 64Q50 30 96 52", 7), true],
    ["hd-double-underline", "Double underline", "Hand-drawn", "underline double", LN("M4 42Q50 34 96 40M10 62Q50 54 92 60", 5), true],
    ["hd-circle", "Scribble circle", "Hand-drawn", "circle around scribble", L("M60 12C30 6 6 26 8 50s28 42 52 40 34-24 32-46S56 4 30 14", 4)],
    ["hd-marker", "Marker highlight", "Hand-drawn", "highlight marker", P("M4 30Q50 22 96 28L94 72Q50 78 6 70z", ' opacity=".55"'), true],
    ["hd-squiggle", "Squiggle", "Hand-drawn", "squiggle wiggle", LN("M4 50c8-20 16 20 24 0s16 20 24 0 16 20 24 0 16 20 20 0", 5), true],
    ["hd-arrow", "Doodle arrow", "Hand-drawn", "hand drawn arrow doodle", L("M8 80C20 40 50 22 86 26M70 12l18 14-16 16", 6)],
    ["hd-star", "Doodle star", "Hand-drawn", "hand drawn star doodle", L("M50 8l11 30 31 2-24 20 9 31-27-18-27 18 9-31L8 40l31-2z", 5)],
    ["hd-heart", "Doodle heart", "Hand-drawn", "hand drawn heart doodle", L("M50 86C22 64 8 48 12 30 16 14 40 12 50 30 60 12 84 14 88 30 92 48 78 64 50 86z", 5)],
    ["hd-check", "Doodle check", "Hand-drawn", "hand drawn check tick", L("M12 56l22 24c12-28 30-48 56-64", 9)],
    ["hd-x", "Doodle X", "Hand-drawn", "hand drawn x cross", L("M16 18c20 22 44 44 68 66M84 16C62 40 40 62 16 84", 9)],
    ["hd-box", "Doodle box", "Hand-drawn", "hand drawn box square", LN("M8 12c30-3 56 2 84-2 2 26-2 52 2 78-28 2-56-2-84 2C10 62 6 38 8 12z", 3), true],
    ["hd-oval", "Loose oval", "Hand-drawn", "hand drawn oval circle", LN("M50 14c26-2 46 12 44 34s-22 38-48 38S4 70 6 48 28 12 58 16", 3), true],
    ["hd-strike", "Cross-out", "Hand-drawn", "strike cross out", LN("M4 56c30-8 60-14 92-10M6 44c30 4 60 10 90 6", 4), true],
    ["hd-rays", "Doodle rays", "Hand-drawn", "rays attention burst lines", L("M50 6v18M22 16l10 14M78 16L68 30M8 42l16 6M92 42l-16 6", 6)],
    ["hd-brackets", "Doodle brackets", "Hand-drawn", "brackets parentheses", L("M28 10C14 30 14 70 28 90M72 10c14 20 14 60 0 80", 6)],
    ["hd-loops", "Loop doodle", "Hand-drawn", "loop doodle line", LN("M6 70c20 0 24-40 10-40s-6 40 24 40 34-40 20-40-6 40 34 40", 4), true],
    ["hd-sparkle", "Doodle sparkle", "Hand-drawn", "hand drawn sparkle", L(quad(50, 50, 40), 5)],
    // ---- Shapes (stretch freely, like Canva)
    ["sq", "Square", "Shapes", "square rectangle", R(4, 4, 92, 92), true],
    ["sq-round", "Rounded square", "Shapes", "rounded square", R(4, 4, 92, 92, 18), true],
    ["circle", "Circle", "Shapes", "circle", E(50, 50, 48, 48), true],
    ["oval", "Oval", "Shapes", "oval ellipse", E(50, 50, 48, 34), true],
    ["pill", "Pill", "Shapes", "pill capsule button", R(2, 26, 96, 48, 24), true],
    ["triangle", "Triangle", "Shapes", "triangle", P("M50 4L96 92H4z"), true],
    ["triangle-right", "Right triangle", "Shapes", "right triangle corner", P("M4 4V96H96z"), true],
    ["diamond", "Diamond", "Shapes", "diamond rhombus", P("M50 2L98 50 50 98 2 50z"), true],
    ["pentagon", "Pentagon", "Shapes", "pentagon", P(polyD(5, 48)), true],
    ["hexagon", "Hexagon", "Shapes", "hexagon", P(polyD(6, 48, 0)), true],
    ["octagon", "Octagon", "Shapes", "octagon", P(polyD(8, 48, 22.5)), true],
    ["parallelogram", "Parallelogram", "Shapes", "parallelogram slant", P("M24 14H98L76 86H2z"), true],
    ["trapezoid", "Trapezoid", "Shapes", "trapezoid", P("M24 14h52l22 72H2z"), true],
    ["cross", "Cross", "Shapes", "cross plus", P("M36 4h28v32h32v28H64v32H36V64H4V36h32z"), true],
    ["ring", "Ring", "Shapes", "ring donut", OR(50, 50, 40, 14)],
    ["half-circle", "Half circle", "Shapes", "half circle semicircle", P("M2 74a48 48 0 0 1 96 0z"), true],
    ["quarter", "Quarter circle", "Shapes", "quarter circle corner", P("M4 96V4a92 92 0 0 1 92 92z"), true],
    ["arch", "Arch", "Shapes", "arch", P("M10 96V50a40 40 0 0 1 80 0v46z"), true],
    ["teardrop", "Teardrop", "Shapes", "teardrop leaf corner", P("M8 8h46a38 38 0 1 1-46 46z"), true],
    ["cloud-puffy", "Puffy cloud", "Shapes", "puffy cloud", O(30, 58, 22) + O(52, 42, 26) + O(74, 58, 20) + R(30, 58, 44, 20), true],
    ["speech-round", "Speech bubble", "Shapes", "speech bubble talk", E(50, 44, 46, 36) + P("M24 70L14 96 44 78z"), true],
    ["speech-square", "Square speech bubble", "Shapes", "speech bubble square", P("M6 8h88v62H40L20 92V70H6z"), true],
    ["thought", "Thought bubble", "Shapes", "thought bubble", E(54, 40, 42, 32) + O(22, 80, 8) + O(10, 94, 4), true],
    ["semicircle-side", "Side half circle", "Shapes", "half circle side", P("M26 2a48 48 0 0 1 0 96z"), true],
    ["cylinder", "Cylinder", "Shapes", "cylinder", P("M10 18a40 12 0 0 1 80 0v64a40 12 0 0 1-80 0z") + '<ellipse cx="50" cy="18" rx="40" ry="12" fill="#fff" opacity=".35"/>', true],
    // ---- Stars and bursts
    ["star-4", "4-point star", "Stars", "star four point", P(starD(4, 48, 14))],
    ["star-5", "Star", "Stars", "star five point", P(starD(5, 48, 20))],
    ["star-6", "6-point star", "Stars", "star six point", P(starD(6, 48, 26))],
    ["star-7", "7-point star", "Stars", "star seven point", P(starD(7, 48, 26))],
    ["star-8", "8-point star", "Stars", "star eight point", P(starD(8, 48, 28))],
    ["star-outline", "Star outline", "Stars", "star outline", '<path d="' + starD(5, 44, 18) + '" fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round"/>'],
    ["star-round", "Rounded star", "Stars", "star rounded soft", '<path d="' + starD(5, 42, 20) + '" fill="currentColor" stroke="currentColor" stroke-width="8" stroke-linejoin="round"/>'],
    ["burst-12", "Burst 12", "Stars", "burst starburst sale", P(starD(12, 48, 36))],
    ["burst-16", "Burst 16", "Stars", "burst starburst sale", P(starD(16, 48, 38))],
    ["burst-24", "Burst 24", "Stars", "burst starburst seal", P(starD(24, 48, 41))],
    ["burst-32", "Burst 32", "Stars", "burst seal sticker", P(starD(32, 48, 43))],
    ["burst-spiky", "Spiky burst", "Stars", "spiky burst shout", P(starD(14, 48, 24))],
    ["starfield", "Star cluster", "Stars", "stars cluster many", P(starD(5, 22, 9, 30, 34) + starD(5, 16, 7, 72, 26) + starD(5, 18, 8, 62, 72) + starD(5, 10, 4, 24, 78))]
  ];
  // ---- Blobs (stretch)
  for (var b = 1; b <= 12; b++) RAW.push(["blob-" + b, "Blob " + b, "Blobs", "blob organic shape", P(blobD(b * 7 + 3)), true]);
  // ---- Numbers and letters
  for (var n = 0; n <= 20; n++) RAW.push(["num-circle-" + n, "Number " + n + " (circle)", "Numbers", "number circle step " + n, O(50, 50, 48) + TX(String(n), n > 9 ? 46 : 58, WH)]);
  for (n = 1; n <= 10; n++) RAW.push(["num-square-" + n, "Number " + n + " (square)", "Numbers", "number square step " + n, R(2, 2, 96, 96, 14) + TX(String(n), n > 9 ? 46 : 58, WH)]);
  for (n = 1; n <= 10; n++) RAW.push(["num-ring-" + n, "Number " + n + " (ring)", "Numbers", "number ring outline step " + n, OR(50, 50, 44, 6) + TX(String(n), n > 9 ? 40 : 50, CC)]);
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").forEach(function (ch) { RAW.push(["letter-" + ch.toLowerCase(), "Letter " + ch, "Letters", "letter monogram initial " + ch, O(50, 50, 48) + TX(ch, 56, WH)]); });

  var DEFAULT_SIZE = { Lines: [2.0, 0.24], Frames: [2.2, 1.6], Blobs: [1.3, 1.2], Shapes: [1.0, 1.0], "Hand-drawn": [1.4, 0.6] };
  var ICONS = RAW.map(function (r) {
    var sz = (r[5] && DEFAULT_SIZE[r[2]]) || (r[2] === "Hand-drawn" ? [0.9, 0.9] : [0.8, 0.8]);
    if (r[0] === "label" || r[0] === "fold-banner" || r[0] === "arrow-tag" || r[0] === "arrow-notched") sz = [1.6, 0.55];
    return { id: r[0], name: r[1], cat: r[2], kw: (r[1] + " " + r[3]).toLowerCase(), body: r[4], stretch: !!r[5], size: sz };
  });
  var ICON_BY_ID = {}; ICONS.forEach(function (i) { ICON_BY_ID[i.id] = i; });
  var ICON_CATS = []; ICONS.forEach(function (i) { if (ICON_CATS.indexOf(i.cat) < 0) ICON_CATS.push(i.cat); });
  function iconSVG(id, w, h, color) {
    var ic = ICON_BY_ID[id]; if (!ic) return "";
    return '<svg x="0" y="0" width="' + w + '" height="' + h + '" viewBox="0 0 100 100" preserveAspectRatio="' + (ic.stretch ? "none" : "xMidYMid meet") +
      '" color="' + (color || "#004AAD") + '" style="overflow:visible">' + ic.body + "</svg>";
  }
  function searchIcons(q, cat) {
    var words = String(q || "").toLowerCase().split(/\s+/).filter(Boolean);
    return ICONS.filter(function (i) { return (!cat || i.cat === cat) && words.every(function (w) { return i.kw.indexOf(w) >= 0 || i.cat.toLowerCase().indexOf(w) >= 0; }); });
  }

  // ---------------------------------------------------------------------------------------------- fonts (+26 Google Fonts, 42 in all)
  // [key, family, group]: the page's five groups. Keys are stored in layouts; never rename one.
  var FONTS = [
    ["raleway", "Raleway", "Clean"], ["lato", "Lato", "Clean"], ["worksans", "Work Sans", "Clean"], ["dmsans", "DM Sans", "Clean"], ["spacegrotesk", "Space Grotesk", "Clean"], ["josefin", "Josefin Sans", "Clean"],
    ["quicksand", "Quicksand", "Friendly"], ["comfortaa", "Comfortaa", "Friendly"], ["rubik", "Rubik", "Friendly"], ["baloo", "Baloo 2", "Friendly"], ["righteous", "Righteous", "Friendly"],
    ["anton", "Anton", "Bold"], ["alfaslab", "Alfa Slab One", "Bold"], ["bungee", "Bungee", "Bold"], ["barlowcond", "Barlow Condensed", "Bold"],
    ["abril", "Abril Fatface", "Classic"], ["merriweather", "Merriweather", "Classic"], ["lora", "Lora", "Classic"], ["libre", "Libre Baskerville", "Classic"], ["cormorant", "Cormorant Garamond", "Classic"],
    ["dancing", "Dancing Script", "Handwritten"], ["satisfy", "Satisfy", "Handwritten"], ["greatvibes", "Great Vibes", "Handwritten"], ["kalam", "Kalam", "Handwritten"], ["patrick", "Patrick Hand", "Handwritten"], ["amatic", "Amatic SC", "Handwritten"]
  ];

  // ---------------------------------------------------------------------------------------------- brand kit + palettes
  var BRAND = {
    colors: [["Cobalt", "#0047ab"], ["Two Hour blue", "#004AAD"], ["Navy", "#0a2350"], ["Yellow", "#FFED00"], ["Bright yellow", "#FFE600"], ["White", "#ffffff"], ["Ink", "#1e201e"], ["Muted", "#5f645f"],
      ["Pale yellow", "#fffad6"], ["Pale blue", "#e8f0fc"], ["Mint", "#e3f5ec"]],
    fonts: { heading: "display", body: "body", accent: "hand" }
  };
  // [name, [background, headline, accent, shapes, body text]]
  var PALETTES = [
    ["Two Hour Maids", ["#ffffff", "#0a2350", "#004AAD", "#FFED00", "#1e201e"]], ["Cobalt + sun", ["#ffffff", "#0047ab", "#0047ab", "#FFE600", "#0a2350"]],
    ["Navy night", ["#0a2350", "#ffffff", "#FFED00", "#004AAD", "#e8f0fc"]], ["Pale yellow", ["#fffad6", "#0a2350", "#004AAD", "#FFED00", "#1e201e"]],
    ["Pale blue", ["#e8f0fc", "#0a2350", "#004AAD", "#FFED00", "#1e201e"]], ["Mint fresh", ["#e3f5ec", "#0b3d2e", "#0d9488", "#fde68a", "#1e201e"]],
    ["Ocean", ["#eef6ff", "#0c4a6e", "#0891b2", "#7dd3fc", "#0f172a"]], ["Lagoon", ["#ecfeff", "#155e75", "#06b6d4", "#fef08a", "#164e63"]],
    ["Forest", ["#f0fdf4", "#14532d", "#16a34a", "#bbf7d0", "#1c1917"]], ["Sage", ["#f3f6f1", "#3f4f3a", "#7c9473", "#dfe8d8", "#2d2d2a"]],
    ["Citrus", ["#fffbeb", "#7c2d12", "#ea580c", "#fde047", "#292524"]], ["Sunset", ["#fff7ed", "#9a3412", "#f97316", "#fbbf24", "#431407"]],
    ["Coral reef", ["#fff1ee", "#7f1d1d", "#ff8a65", "#ffd6e0", "#1e201e"]], ["Berry", ["#fdf2f8", "#831843", "#db2777", "#fbcfe8", "#3b0764"]],
    ["Lavender", ["#f5f3ff", "#4c1d95", "#7c3aed", "#e9d5ff", "#1e1b4b"]], ["Grape soda", ["#2e1065", "#ffffff", "#facc15", "#7c3aed", "#ede9fe"]],
    ["Cherry", ["#ffffff", "#9f1239", "#e11d48", "#fecdd3", "#1e201e"]], ["Fire engine", ["#ffffff", "#b91c1c", "#dc2626", "#fde047", "#111827"]],
    ["Charcoal pop", ["#1f2937", "#ffffff", "#FFED00", "#374151", "#e5e7eb"]], ["Mono", ["#ffffff", "#111111", "#444444", "#e5e5e5", "#222222"]],
    ["Newsprint", ["#f5f1e8", "#1c1917", "#57534e", "#d6d3d1", "#292524"]], ["Kraft paper", ["#e9dcc4", "#3d2b1f", "#8b5e34", "#f5ecd9", "#3d2b1f"]],
    ["Terracotta", ["#fbf2ec", "#6b2d17", "#c2410c", "#fed7aa", "#3b1d0f"]], ["Desert", ["#faf3e3", "#713f12", "#ca8a04", "#fde68a", "#422006"]],
    ["Teal + gold", ["#f0fdfa", "#134e4a", "#0d9488", "#fcd34d", "#042f2e"]], ["Royal", ["#ffffff", "#1e3a8a", "#2563eb", "#fbbf24", "#172554"]],
    ["Sky", ["#eef6ff", "#0a2350", "#2563eb", "#9cc8ff", "#1e201e"]], ["Ice", ["#f8fafc", "#0f172a", "#38bdf8", "#e0f2fe", "#334155"]],
    ["Bubblegum", ["#fff0f6", "#9d174d", "#ec4899", "#bae6fd", "#500724"]], ["Peach", ["#fff5ee", "#7c2d12", "#fb923c", "#ffe4cc", "#431407"]],
    ["Lemonade", ["#fefce8", "#365314", "#65a30d", "#fef08a", "#1a2e05"]], ["Olive", ["#f7f7ef", "#3f3f12", "#6b7a1e", "#e2e6c3", "#262612"]],
    ["Midnight gold", ["#0b1120", "#fcd34d", "#fbbf24", "#1e293b", "#e2e8f0"]], ["Deep teal", ["#042f2e", "#ffffff", "#5eead4", "#115e59", "#ccfbf1"]],
    ["Plum", ["#faf5ff", "#581c87", "#a21caf", "#f5d0fe", "#2e1065"]], ["Slate", ["#f1f5f9", "#0f172a", "#475569", "#cbd5e1", "#1e293b"]],
    ["Blush", ["#fdf2f0", "#5b2333", "#c06c84", "#f8d7da", "#3a1a24"]], ["Retro diner", ["#fff8e7", "#0f4c81", "#e63946", "#ffd166", "#1d3557"]],
    ["Spring", ["#f7fee7", "#14532d", "#22c55e", "#fbcfe8", "#1c1917"]], ["Autumn", ["#fdf6ec", "#7c2d12", "#b45309", "#fcd34d", "#3f1d0b"]],
    ["Winter", ["#f0f7ff", "#0c2340", "#3b82f6", "#dbeafe", "#0f172a"]], ["Holiday", ["#ffffff", "#14532d", "#b91c1c", "#fde68a", "#1c1917"]],
    ["Electric", ["#0a0a0a", "#ffffff", "#22d3ee", "#a3e635", "#e5e5e5"]], ["Pastel", ["#fdfcff", "#4338ca", "#f472b6", "#bae6fd", "#334155"]]
  ];

  // ---------------------------------------------------------------------------------------------- backgrounds
  var GRADIENTS = [
    ["Sunny", "linear-gradient(135deg,#fffad6,#ffe600)"], ["Brand blue", "linear-gradient(135deg,#004AAD,#0a2350)"], ["Cobalt fade", "linear-gradient(180deg,#ffffff,#dbe8ff)"],
    ["Yellow corner", "radial-gradient(circle at 100% 0%,#FFED00 0 28%,#ffffff 60%)"], ["Blue corner", "radial-gradient(circle at 0% 100%,#cfe0fb 0 30%,#ffffff 65%)"],
    ["Sky", "linear-gradient(180deg,#e0f2fe,#ffffff)"], ["Mint", "linear-gradient(160deg,#e3f5ec,#ffffff)"], ["Peach", "linear-gradient(135deg,#fff1e6,#ffd6c2)"],
    ["Lavender", "linear-gradient(135deg,#f5f3ff,#e9d5ff)"], ["Sunset", "linear-gradient(135deg,#fde68a,#f97316)"], ["Ocean", "linear-gradient(135deg,#0891b2,#0a2350)"],
    ["Lemon lime", "linear-gradient(135deg,#fef9c3,#bef264)"], ["Berry", "linear-gradient(135deg,#fbcfe8,#db2777)"], ["Night", "linear-gradient(180deg,#0f172a,#1e3a8a)"],
    ["Paper", "linear-gradient(180deg,#faf7f0,#efe8d8)"], ["Spotlight", "radial-gradient(circle at 50% 40%,#ffffff 0 30%,#e8f0fc 75%)"],
    ["Half and half blue", "linear-gradient(90deg,#ffffff 0 55%,#004AAD 55%)"], ["Half and half yellow", "linear-gradient(90deg,#ffffff 0 55%,#FFED00 55%)"],
    ["Top band navy", "linear-gradient(180deg,#0a2350 0 30%,#ffffff 30%)"], ["Bottom band yellow", "linear-gradient(0deg,#FFED00 0 22%,#ffffff 22%)"],
    ["Diagonal split", "linear-gradient(120deg,#ffffff 0 58%,#e8f0fc 58%)"], ["Glow", "radial-gradient(ellipse at 30% 30%,#fffad6,#ffffff 70%)"],
    ["Teal wash", "linear-gradient(135deg,#ccfbf1,#ffffff 70%)"], ["Rose wash", "linear-gradient(135deg,#ffe4e6,#ffffff 70%)"]
  ];
  function hexA(c, a) { var m = /^#?([0-9a-f]{6})$/i.exec(c || ""); if (!m) return "rgba(0,71,171," + a + ")"; var v = parseInt(m[1], 16); return "rgba(" + (v >> 16 & 255) + "," + (v >> 8 & 255) + "," + (v & 255) + "," + a + ")"; }
  // [id, name, fn(colour, scale px) -> {image, size, pos?}]
  var PATTERNS = [
    ["stripes", "Stripes", function (c, s) { return { image: "repeating-linear-gradient(0deg," + c + " 0 " + s / 4 + "px,transparent " + s / 4 + "px " + s + "px)" }; }],
    ["stripes-v", "Vertical stripes", function (c, s) { return { image: "repeating-linear-gradient(90deg," + c + " 0 " + s / 4 + "px,transparent " + s / 4 + "px " + s + "px)" }; }],
    ["diagonal", "Diagonal stripes", function (c, s) { return { image: "repeating-linear-gradient(45deg," + c + " 0 " + s / 4 + "px,transparent " + s / 4 + "px " + s / 2 + "px)" }; }],
    ["diagonal-r", "Back diagonal", function (c, s) { return { image: "repeating-linear-gradient(-45deg," + c + " 0 " + s / 4 + "px,transparent " + s / 4 + "px " + s / 2 + "px)" }; }],
    ["pinstripe", "Pinstripe", function (c, s) { return { image: "repeating-linear-gradient(90deg," + c + " 0 1px,transparent 1px " + s / 2 + "px)" }; }],
    ["dots", "Dots", function (c, s) { return { image: "radial-gradient(" + c + " 18%,transparent 20%)", size: s + "px " + s + "px" }; }],
    ["polka", "Polka dots", function (c, s) { return { image: "radial-gradient(" + c + " 20%,transparent 22%),radial-gradient(" + c + " 20%,transparent 22%)", size: s + "px " + s + "px", pos: "0 0," + s / 2 + "px " + s / 2 + "px" }; }],
    ["big-dots", "Big dots", function (c, s) { return { image: "radial-gradient(" + c + " 32%,transparent 34%)", size: s * 1.5 + "px " + s * 1.5 + "px" }; }],
    ["grid", "Grid", function (c, s) { return { image: "linear-gradient(" + c + " 1px,transparent 1px),linear-gradient(90deg," + c + " 1px,transparent 1px)", size: s + "px " + s + "px" }; }],
    ["grid-bold", "Bold grid", function (c, s) { return { image: "linear-gradient(" + c + " 3px,transparent 3px),linear-gradient(90deg," + c + " 3px,transparent 3px)", size: s * 1.5 + "px " + s * 1.5 + "px" }; }],
    ["graph", "Graph paper", function (c, s) { return { image: "linear-gradient(" + c + " 2px,transparent 2px),linear-gradient(90deg," + c + " 2px,transparent 2px),linear-gradient(" + hexA(c, 0.4) + " 1px,transparent 1px),linear-gradient(90deg," + hexA(c, 0.4) + " 1px,transparent 1px)", size: s * 2 + "px " + s * 2 + "px," + s * 2 + "px " + s * 2 + "px," + s / 2 + "px " + s / 2 + "px," + s / 2 + "px " + s / 2 + "px" }; }],
    ["checker", "Checkerboard", function (c, s) { return { image: "conic-gradient(" + c + " 25%,transparent 0 50%," + c + " 0 75%,transparent 0)", size: s + "px " + s + "px" }; }],
    ["diamonds", "Diamonds", function (c, s) { return { image: "linear-gradient(45deg," + c + " 25%,transparent 25% 75%," + c + " 75%),linear-gradient(-45deg," + c + " 25%,transparent 25% 75%," + c + " 75%)", size: s + "px " + s + "px" }; }],
    ["zigzag", "Zigzag", function (c, s) { return { image: "linear-gradient(135deg," + c + " 25%,transparent 25%),linear-gradient(225deg," + c + " 25%,transparent 25%)", size: s + "px " + s / 2 + "px", pos: "0 0," + (-s / 2) + "px 0" }; }],
    ["chevrons", "Chevrons", function (c, s) { return { image: "linear-gradient(135deg," + c + " 25%,transparent 25%),linear-gradient(225deg," + c + " 25%,transparent 25%),linear-gradient(315deg," + c + " 25%,transparent 25%),linear-gradient(45deg," + c + " 25%,transparent 25%)", size: s + "px " + s + "px", pos: (-s / 2) + "px 0," + (-s / 2) + "px 0,0 0,0 0" }; }],
    ["crosshatch", "Crosshatch", function (c, s) { return { image: "repeating-linear-gradient(45deg," + c + " 0 1px,transparent 1px " + s / 3 + "px),repeating-linear-gradient(-45deg," + c + " 0 1px,transparent 1px " + s / 3 + "px)" }; }],
    ["plaid", "Plaid", function (c, s) { return { image: "repeating-linear-gradient(0deg," + hexA(c, 0.35) + " 0 " + s / 3 + "px,transparent " + s / 3 + "px " + s + "px),repeating-linear-gradient(90deg," + hexA(c, 0.35) + " 0 " + s / 3 + "px,transparent " + s / 3 + "px " + s + "px)" }; }],
    ["rings", "Rings", function (c, s) { return { image: "repeating-radial-gradient(circle at 50% 50%," + c + " 0 2px,transparent 2px " + s / 2 + "px)" }; }],
    ["sunburst", "Sunburst", function (c) { return { image: "repeating-conic-gradient(from 0deg at 50% 50%," + c + " 0 6deg,transparent 6deg 12deg)" }; }],
    ["scales", "Scales", function (c, s) { return { image: "radial-gradient(circle at 50% 0,transparent 58%," + c + " 60% 66%,transparent 68%)", size: s + "px " + s / 2 + "px" }; }],
    ["bricks", "Bricks", function (c, s) { return { image: "linear-gradient(" + c + " 2px,transparent 2px),linear-gradient(90deg," + c + " 2px,transparent 2px),linear-gradient(90deg," + c + " 2px,transparent 2px)", size: s + "px " + s / 2 + "px," + s + "px " + s + "px," + s + "px " + s + "px", pos: "0 0,0 0," + s / 2 + "px " + s / 2 + "px" }; }],
    ["triangles", "Triangles", function (c, s) { return { image: "conic-gradient(from 150deg at 50% 34%," + c + " 0 60deg,transparent 0)", size: s + "px " + s + "px" }; }],
    ["confetti", "Confetti", function (c, s) { return { image: "radial-gradient(circle at 20% 30%," + c + " 0 3px,transparent 4px),radial-gradient(circle at 70% 20%," + c + " 0 2px,transparent 3px),radial-gradient(circle at 40% 75%," + c + " 0 2.5px,transparent 3.5px),radial-gradient(circle at 85% 70%," + c + " 0 3px,transparent 4px)", size: s * 2 + "px " + s * 2 + "px" }; }],
    ["dashes", "Dashes", function (c, s) { return { image: "linear-gradient(90deg," + c + " 0 50%,transparent 50%),linear-gradient(90deg," + c + " 0 50%,transparent 50%)", size: s + "px 3px," + s + "px 3px", pos: "0 0," + s / 2 + "px " + s / 2 + "px" }; }],
    ["waves", "Waves", function (c, s) { return { image: "radial-gradient(circle at 50% 100%,transparent 45%," + c + " 47% 55%,transparent 57%)", size: s + "px " + s / 2 + "px" }; }],
    ["halftone", "Halftone", function (c, s) { return { image: "radial-gradient(" + c + " 30%,transparent 32%)", size: s / 2 + "px " + s / 2 + "px" }; }]
  ];
  function patternCSS(id, color, scale) { for (var i = 0; i < PATTERNS.length; i++) if (PATTERNS[i][0] === id) { var r = PATTERNS[i][2](color || "#004AAD", scale || 24); return { backgroundImage: r.image, backgroundSize: r.size || "", backgroundPosition: r.pos || "" }; } return null; }

  // ---------------------------------------------------------------------------------------------- photos: filters, adjustments, masks
  var FILTERS = [
    ["none", "Original", ""], ["bright", "Bright", "brightness(1.15) contrast(1.05)"], ["crisp", "Crisp", "contrast(1.2) saturate(1.1)"], ["vivid", "Vivid", "saturate(1.6) contrast(1.1)"],
    ["warm", "Warm", "sepia(.25) saturate(1.3) hue-rotate(-10deg)"], ["cool", "Cool", "saturate(1.1) hue-rotate(15deg) brightness(1.05)"], ["soft", "Soft", "contrast(.9) brightness(1.08) saturate(.9)"],
    ["fade", "Fade", "contrast(.8) brightness(1.15) saturate(.8)"], ["mono", "Mono", "grayscale(1)"], ["noir", "Noir", "grayscale(1) contrast(1.4) brightness(.9)"], ["sepia", "Sepia", "sepia(.8)"],
    ["vintage", "Vintage", "sepia(.4) contrast(.9) brightness(1.1) saturate(.8)"], ["retro", "Retro", "sepia(.3) hue-rotate(-20deg) saturate(1.4) contrast(1.1)"], ["dusk", "Dusk", "brightness(.9) saturate(1.2) hue-rotate(-25deg)"],
    ["dawn", "Dawn", "brightness(1.1) sepia(.15) saturate(1.2) hue-rotate(-5deg)"], ["summer", "Summer", "saturate(1.4) brightness(1.08) sepia(.1)"], ["winter", "Winter", "saturate(.7) hue-rotate(20deg) brightness(1.1)"],
    ["pop", "Pop", "saturate(2) contrast(1.25)"], ["muted", "Muted", "saturate(.55)"], ["chill", "Chill", "hue-rotate(30deg) saturate(.9)"], ["golden", "Golden", "sepia(.45) saturate(1.6) brightness(1.05)"],
    ["rose", "Rose", "sepia(.2) hue-rotate(-30deg) saturate(1.3)"], ["fresh", "Fresh", "brightness(1.06) saturate(1.25) contrast(1.05)"], ["cinematic", "Cinematic", "contrast(1.3) saturate(.85) brightness(.95)"],
    ["matte", "Matte", "contrast(.85) saturate(.9) brightness(1.05)"], ["drama", "Drama", "contrast(1.5) saturate(1.2) brightness(.92)"], ["negative", "Negative", "invert(1)"]
  ];
  // Adjust sliders (Canva "Adjust"): [key, label, min, max, step, neutral]
  var ADJUST = [["b", "Brightness", -50, 50, 1, 0], ["c", "Contrast", -50, 50, 1, 0], ["s", "Saturation", -100, 100, 1, 0], ["w", "Warmth", -50, 50, 1, 0],
    ["t", "Tint", -180, 180, 1, 0], ["bl", "Blur", 0, 10, 0.5, 0], ["v", "Vignette", 0, 100, 1, 0], ["x", "Fade", 0, 60, 1, 0]];
  function filterCSS(presetId, adj) {
    var out = "", i; for (i = 0; i < FILTERS.length; i++) if (FILTERS[i][0] === presetId) out = FILTERS[i][2];
    var a = adj || {}, num = function (k) { var v = +a[k]; return isFinite(v) ? v : 0; };
    if (num("b")) out += " brightness(" + (1 + num("b") / 100) + ")";
    if (num("c")) out += " contrast(" + (1 + num("c") / 100) + ")";
    if (num("s")) out += " saturate(" + Math.max(0, 1 + num("s") / 100) + ")";
    if (num("w") > 0) out += " sepia(" + num("w") / 100 + ") saturate(" + (1 + num("w") / 150) + ")";
    if (num("w") < 0) out += " hue-rotate(" + (-num("w") / 2) + "deg) saturate(" + (1 + num("w") / 200) + ")";
    if (num("t")) out += " hue-rotate(" + num("t") + "deg)";
    if (num("x")) out += " contrast(" + (1 - num("x") / 150) + ") brightness(" + (1 + num("x") / 250) + ")";
    if (num("bl")) out += " blur(" + Math.min(10, num("bl")) + "px)";
    return out.trim();
  }
  // Masks: [id, name, fn(w px, h px) -> CSS clip-path]
  function pathOf(d100, w, h) { return "path('" + d100.replace(/(-?\d+(?:\.\d+)?)[ ,](-?\d+(?:\.\d+)?)/g, function (_, x, y) { return f1(x * w / 100) + " " + f1(y * h / 100); }) + "')"; }
  var MASKS = [
    ["none", "No mask", function () { return ""; }],
    ["circle", "Circle", function (w, h) { return "circle(" + Math.min(w, h) / 2 + "px at 50% 50%)"; }],
    ["ellipse", "Oval", function () { return "ellipse(50% 50% at 50% 50%)"; }],
    ["rounded", "Rounded", function (w, h) { return "inset(0 round " + f1(Math.min(w, h) * 0.12) + "px)"; }],
    ["squircle", "Soft square", function (w, h) { return "inset(0 round " + f1(Math.min(w, h) * 0.3) + "px)"; }],
    ["pill", "Pill", function (w, h) { return "inset(0 round " + f1(Math.min(w, h) / 2) + "px)"; }],
    ["arch", "Arch", function (w, h) { var r = w / 2; return "path('M0 " + f1(h) + " V" + f1(Math.min(r, h)) + " A" + f1(r) + " " + f1(Math.min(r, h)) + " 0 0 1 " + f1(w) + " " + f1(Math.min(r, h)) + " V" + f1(h) + " Z')"; }],
    ["hexagon", "Hexagon", function () { return "polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)"; }],
    ["triangle", "Triangle", function () { return "polygon(50% 0,100% 100%,0 100%)"; }],
    ["diamond", "Diamond", function () { return "polygon(50% 0,100% 50%,50% 100%,0 50%)"; }],
    ["pentagon", "Pentagon", function () { return "polygon(50% 0,100% 38%,82% 100%,18% 100%,0 38%)"; }],
    ["octagon", "Octagon", function () { return "polygon(30% 0,70% 0,100% 30%,100% 70%,70% 100%,30% 100%,0 70%,0 30%)"; }],
    ["parallelogram", "Slant", function () { return "polygon(18% 0,100% 0,82% 100%,0 100%)"; }],
    ["star", "Star", function (w, h) { return pathOf(starD(5, 50, 22), w, h); }],
    ["heart", "Heart", function (w, h) { return pathOf("M50 92C20 70 2 52 2 32C2 14 16 4 30 4C40 4 47 10 50 18C53 10 60 4 70 4C84 4 98 14 98 32C98 52 80 70 50 92Z", w, h); }],
    ["blob", "Blob", function (w, h) { return pathOf(blobD(24), w, h); }],
    ["burst", "Burst", function (w, h) { return pathOf(starD(16, 50, 42), w, h); }]
  ];
  function maskCSS(id, w, h) { for (var i = 0; i < MASKS.length; i++) if (MASKS[i][0] === id) return MASKS[i][2](w, h); return ""; }

  // ---------------------------------------------------------------------------------------------- text effects (Canva "Effects")
  // fn(px font size, text colour, effect colour) -> style object
  var TEXT_FX = [
    ["none", "None", function () { return {}; }],
    ["shadow", "Shadow", function (px, c, k) { return { textShadow: f1(px * 0.06) + "px " + f1(px * 0.06) + "px " + f1(px * 0.1) + "px " + hexA(k || "#000000", 0.45) }; }],
    ["lift", "Lift", function (px) { return { textShadow: "0 " + f1(px * 0.08) + "px " + f1(px * 0.25) + "px rgba(0,0,0,.35)" }; }],
    ["hollow", "Hollow", function (px, c) { return { color: "transparent", webkitTextStroke: Math.max(1, f1(px * 0.04)) + "px " + c }; }],
    ["splice", "Splice", function (px, c, k) { return { color: "transparent", webkitTextStroke: Math.max(1, f1(px * 0.035)) + "px " + c, textShadow: f1(px * 0.07) + "px " + f1(px * 0.07) + "px 0 " + (k || "#FFED00") }; }],
    ["echo", "Echo", function (px, c) { return { textShadow: f1(px * 0.05) + "px " + f1(px * 0.05) + "px 0 " + hexA(c, 0.5) + "," + f1(px * 0.1) + "px " + f1(px * 0.1) + "px 0 " + hexA(c, 0.25) }; }],
    ["neon", "Neon", function (px, c, k) { var g = k || c; return { textShadow: "0 0 " + f1(px * 0.06) + "px #fff,0 0 " + f1(px * 0.14) + "px " + g + ",0 0 " + f1(px * 0.3) + "px " + g + ",0 0 " + f1(px * 0.5) + "px " + g }; }],
    ["glitch", "Glitch", function (px) { return { textShadow: f1(-px * 0.04) + "px 0 0 #00d4ff," + f1(px * 0.04) + "px 0 0 #ff2bd6" }; }],
    ["outline", "Thick outline", function (px, c, k) { return { webkitTextStroke: f1(px * 0.12) + "px " + (k || "#ffffff"), paintOrder: "stroke fill" }; }],
    ["offset", "Offset", function (px, c, k) { return { textShadow: f1(px * 0.08) + "px " + f1(px * 0.08) + "px 0 " + (k || "#FFED00") }; }],
    ["background", "Background", function (px, c, k) { return { background: k || "#FFED00", padding: ".15em .45em", borderRadius: ".3em" }; }],
    ["marker", "Marker", function (px, c, k) { return { background: "linear-gradient(transparent 55%," + hexA(k || "#FFED00", 0.85) + " 55%)" }; }]
  ];
  function textFxStyle(id, px, color, fxColor) { for (var i = 0; i < TEXT_FX.length; i++) if (TEXT_FX[i][0] === id) return TEXT_FX[i][2](px, color || "#0a2350", fxColor); return {}; }

  // ---------------------------------------------------------------------------------------------- text presets (placeholder words only)
  // Words here are placeholders for the person to type over ("Add a heading"); customer lines come only from Jack's templates (Versions).
  var PLACEHOLDERS = ["Add a heading", "Add a subheading", "Add a little bit of body text", "ADD A KICKER", "Your words here", "$00", "{price}", "{price} /visit", "Starting at", "00", "Big number",
    "Add a note", "Short line", "Label", "Add a title", "Add a quote", "Step one", "Step two", "Step three", "Name", "{street}", "{city}", "{date}", "{company}"];
  // [id, name, group, text, w in, props]
  var TP = [
    // Headings
    ["h-bold", "Bold heading", "Headings", "Add a heading", 3.0, { font: "display", size: 24, weight: 800 }],
    ["h-poster", "Poster heading", "Headings", "Add a heading", 3.2, { font: "bebas", size: 34, weight: 400, ls: 2 }],
    ["h-black", "Black heading", "Headings", "Add a heading", 3.2, { font: "archivo", size: 22, weight: 400 }],
    ["h-serif", "Serif heading", "Headings", "Add a heading", 3.0, { font: "playfair", size: 24, weight: 700 }],
    ["h-dmserif", "Elegant heading", "Headings", "Add a heading", 3.0, { font: "dmserif", size: 26, weight: 400 }],
    ["h-slab", "Slab heading", "Headings", "Add a heading", 3.0, { font: "slab", size: 22, weight: 700 }],
    ["h-rounded", "Rounded heading", "Headings", "Add a heading", 3.0, { font: "fredoka", size: 24, weight: 700 }],
    ["h-lilita", "Playful heading", "Headings", "Add a heading", 3.0, { font: "lilita", size: 26, weight: 400 }],
    ["h-condensed", "Condensed heading", "Headings", "Add a heading", 3.0, { font: "oswald", size: 26, weight: 700, upper: true }],
    ["h-montserrat", "Heavy heading", "Headings", "Add a heading", 3.2, { font: "montserrat", size: 22, weight: 900 }],
    ["h-anton", "Tall heading", "Headings", "Add a heading", 3.0, { font: "anton", size: 30, weight: 400, upper: true }],
    ["h-abril", "Fashion heading", "Headings", "Add a heading", 3.0, { font: "abril", size: 26, weight: 400 }],
    ["h-alfa", "Stamp heading", "Headings", "Add a heading", 3.2, { font: "alfaslab", size: 22, weight: 400 }],
    ["h-bungee", "Sign heading", "Headings", "Add a heading", 3.4, { font: "bungee", size: 18, weight: 400 }],
    ["h-righteous", "Retro heading", "Headings", "Add a heading", 3.0, { font: "righteous", size: 24, weight: 400 }],
    ["h-raleway", "Light heading", "Headings", "Add a heading", 3.2, { font: "raleway", size: 24, weight: 800 }],
    // Subheadings
    ["s-blue", "Blue subheading", "Subheadings", "Add a subheading", 2.6, { font: "display", size: 12, weight: 600, color: "#004AAD" }],
    ["s-serif-italic", "Italic subheading", "Subheadings", "Add a subheading", 2.6, { font: "lora", size: 12, weight: 500, italic: true }],
    ["s-tracked", "Tracked subheading", "Subheadings", "Add a subheading", 2.8, { font: "montserrat", size: 9, weight: 700, ls: 12, upper: true, color: "#004AAD" }],
    ["s-rounded", "Friendly subheading", "Subheadings", "Add a subheading", 2.6, { font: "quicksand", size: 12, weight: 700 }],
    ["s-condensed", "Condensed subheading", "Subheadings", "Add a subheading", 2.6, { font: "barlowcond", size: 14, weight: 600, upper: true, ls: 4 }],
    ["s-dm", "Modern subheading", "Subheadings", "Add a subheading", 2.6, { font: "dmsans", size: 12, weight: 700 }],
    // Body
    ["b-inter", "Body", "Body", "Add a little bit of body text", 2.4, { font: "body", size: 8.5, weight: 500, lh: 1.4 }],
    ["b-lato", "Body (Lato)", "Body", "Add a little bit of body text", 2.4, { font: "lato", size: 8.5, weight: 400, lh: 1.45 }],
    ["b-serif", "Body (serif)", "Body", "Add a little bit of body text", 2.4, { font: "merriweather", size: 8, weight: 400, lh: 1.5 }],
    ["b-work", "Body (Work Sans)", "Body", "Add a little bit of body text", 2.4, { font: "worksans", size: 8.5, weight: 400, lh: 1.45 }],
    ["b-list", "Bulleted list", "Body", "Step one\nStep two\nStep three", 2.4, { font: "body", size: 8.5, weight: 600, lh: 1.5, list: "bullet" }],
    ["b-numbered", "Numbered list", "Body", "Step one\nStep two\nStep three", 2.4, { font: "body", size: 8.5, weight: 600, lh: 1.5, list: "number" }],
    ["b-fine", "Fine print", "Body", "Add a note", 2.4, { font: "body", size: 6, weight: 400, color: "#5f645f" }],
    // Kickers
    ["k-blue", "Kicker", "Kickers", "ADD A KICKER", 2.0, { font: "body", size: 6.5, weight: 700, ls: 8, upper: true, color: "#004AAD" }],
    ["k-yellow-box", "Kicker on yellow", "Kickers", "ADD A KICKER", 1.6, { font: "montserrat", size: 6.5, weight: 800, ls: 6, upper: true, bg: "#FFED00" }],
    ["k-navy-box", "Kicker on navy", "Kickers", "ADD A KICKER", 1.6, { font: "montserrat", size: 6.5, weight: 800, ls: 6, upper: true, bg: "#0a2350", color: "#ffffff" }],
    ["k-space", "Space kicker", "Kickers", "ADD A KICKER", 2.0, { font: "spacegrotesk", size: 7, weight: 700, ls: 10, upper: true }],
    ["k-josefin", "Thin kicker", "Kickers", "ADD A KICKER", 2.0, { font: "josefin", size: 7.5, weight: 700, ls: 14, upper: true }],
    ["k-underline", "Underlined kicker", "Kickers", "ADD A KICKER", 2.0, { font: "body", size: 7, weight: 700, ls: 6, upper: true, tdeco: "underline" }],
    // Price + numbers
    ["p-price", "Price", "Price and numbers", "{price}", 1.6, { font: "display", size: 24, weight: 700, color: "#004AAD" }],
    ["p-price-visit", "Price per visit", "Price and numbers", "{price} /visit", 2.2, { font: "display", size: 18, weight: 700, color: "#004AAD" }],
    ["p-starting", "Starting at", "Price and numbers", "Starting at", 1.4, { font: "body", size: 6.4, weight: 700, ls: 3, upper: true, color: "#004AAD" }],
    ["p-bignum", "Big number", "Price and numbers", "00", 1.4, { font: "anton", size: 48, weight: 400, color: "#0a2350" }],
    ["p-dollar", "Dollar amount", "Price and numbers", "$00", 1.4, { font: "archivo", size: 30, weight: 400, fx: "offset", fxc: "#FFED00" }],
    ["p-price-box", "Price on a box", "Price and numbers", "{price}", 1.6, { font: "display", size: 18, weight: 800, bg: "#FFED00", align: "center" }],
    // Badges + callouts
    ["c-yellow", "Yellow callout", "Badges and callouts", "Your words here", 2.0, { font: "display", size: 11, weight: 700, bg: "#FFED00", align: "center" }],
    ["c-blue", "Blue callout", "Badges and callouts", "Your words here", 2.0, { font: "display", size: 11, weight: 700, bg: "#004AAD", color: "#ffffff", align: "center" }],
    ["c-pale", "Pale callout", "Badges and callouts", "Your words here", 2.2, { font: "body", size: 9, weight: 600, bg: "#e8f0fc", lh: 1.35 }],
    ["c-tag", "Tag", "Badges and callouts", "Label", 1.0, { font: "montserrat", size: 8, weight: 800, upper: true, ls: 4, fx: "background", fxc: "#0a2350", color: "#ffffff", align: "center" }],
    ["c-sticker", "Tilted sticker", "Badges and callouts", "Your words here", 2.0, { font: "display", size: 11, weight: 800, bg: "#FFED00", align: "center", rot: -4 }],
    ["c-quote", "Quote", "Badges and callouts", "Add a quote", 2.6, { font: "playfair", size: 13, weight: 700, italic: true, lh: 1.25 }],
    ["c-marker", "Highlighted words", "Badges and callouts", "Your words here", 2.4, { font: "display", size: 14, weight: 700, hl: "#FFED00" }],
    // Handwritten accents
    ["a-caveat", "Handwritten note", "Handwritten", "Add a note", 1.8, { font: "hand", size: 14, weight: 700, color: "#004AAD", rot: -5 }],
    ["a-pacifico", "Script", "Handwritten", "Add a note", 2.0, { font: "pacifico", size: 14, weight: 400, color: "#004AAD" }],
    ["a-marker", "Marker", "Handwritten", "Add a note", 2.0, { font: "marker", size: 13, weight: 400, rot: -3 }],
    ["a-dancing", "Dancing script", "Handwritten", "Add a note", 2.0, { font: "dancing", size: 16, weight: 700, color: "#004AAD" }],
    ["a-vibes", "Signature", "Handwritten", "Add a note", 2.4, { font: "greatvibes", size: 20, weight: 400 }],
    ["a-satisfy", "Casual script", "Handwritten", "Add a note", 2.0, { font: "satisfy", size: 15, weight: 400, color: "#0047ab" }],
    ["a-kalam", "Pen note", "Handwritten", "Add a note", 2.0, { font: "kalam", size: 12, weight: 700, rot: -2 }],
    ["a-amatic", "Chalk", "Handwritten", "Add a note", 2.0, { font: "amatic", size: 20, weight: 700 }],
    ["a-patrick", "Marker pen", "Handwritten", "Add a note", 2.0, { font: "patrick", size: 13, weight: 400, color: "#004AAD" }],
    // Effects showcase
    ["e-outline", "Outlined", "Effects", "Add a heading", 3.0, { font: "archivo", size: 24, weight: 400, fx: "outline", fxc: "#FFED00" }],
    ["e-hollow", "Hollow", "Effects", "Add a heading", 3.0, { font: "anton", size: 30, weight: 400, fx: "hollow", upper: true }],
    ["e-splice", "Splice", "Effects", "Add a heading", 3.0, { font: "archivo", size: 24, weight: 400, fx: "splice", fxc: "#FFED00" }],
    ["e-echo", "Echo", "Effects", "Add a heading", 3.0, { font: "display", size: 24, weight: 800, fx: "echo", color: "#004AAD" }],
    ["e-neon", "Neon", "Effects", "Add a heading", 3.0, { font: "righteous", size: 24, weight: 400, fx: "neon", color: "#ffffff", fxc: "#2f7bff" }],
    ["e-glitch", "Glitch", "Effects", "Add a heading", 3.0, { font: "bungee", size: 18, weight: 400, fx: "glitch" }],
    ["e-lift", "Lift", "Effects", "Add a heading", 3.0, { font: "display", size: 24, weight: 800, fx: "lift" }],
    ["e-shadow", "Drop shadow", "Effects", "Add a heading", 3.0, { font: "lilita", size: 26, weight: 400, fx: "shadow", color: "#FFED00" }],
    ["e-offset", "Offset shadow", "Effects", "Add a heading", 3.0, { font: "alfaslab", size: 22, weight: 400, fx: "offset", fxc: "#FFED00", color: "#0a2350" }],
    ["e-curve", "Curved", "Effects", "Your words here", 2.6, { font: "display", size: 14, weight: 800, curve: 45, upper: true, ls: 4 }],
    ["e-curve-down", "Curved down", "Effects", "Your words here", 2.6, { font: "display", size: 14, weight: 800, curve: -45, upper: true, ls: 4 }]
  ];
  var TEXT_PRESETS = TP.map(function (r) { return { id: r[0], name: r[1], group: r[2], text: r[3], w: r[4], props: r[5] }; });
  // Font combinations (Canva "font combinations"): several boxes placed together. dy in inches from the first box.
  var TEXT_COMBOS = [
    ["Kicker + heading + body", [["ADD A KICKER", 0, { font: "body", size: 6.5, weight: 700, ls: 8, upper: true, color: "#004AAD" }], ["Add a heading", 0.18, { font: "display", size: 22, weight: 800 }], ["Add a little bit of body text", 0.62, { font: "body", size: 8.5, weight: 500 }]]],
    ["Poster + script", [["Add a heading", 0, { font: "bebas", size: 36, weight: 400, ls: 2 }], ["Add a note", 0.5, { font: "pacifico", size: 14, weight: 400, color: "#004AAD", rot: -4 }]]],
    ["Serif pair", [["Add a heading", 0, { font: "playfair", size: 24, weight: 700 }], ["Add a subheading", 0.45, { font: "lato", size: 10, weight: 700, ls: 4, upper: true, color: "#004AAD" }]]],
    ["Slab + sans", [["Add a heading", 0, { font: "alfaslab", size: 22, weight: 400 }], ["Add a little bit of body text", 0.45, { font: "worksans", size: 9, weight: 400 }]]],
    ["Price stack", [["Starting at", 0, { font: "body", size: 6.4, weight: 700, ls: 3, upper: true, color: "#004AAD" }], ["{price}", 0.15, { font: "display", size: 24, weight: 700, color: "#004AAD" }], ["Short line", 0.55, { font: "body", size: 7.2, weight: 600 }]]],
    ["Friendly pair", [["Add a heading", 0, { font: "fredoka", size: 24, weight: 700 }], ["Add a subheading", 0.45, { font: "quicksand", size: 11, weight: 700, color: "#004AAD" }]]],
    ["Elegant pair", [["Add a title", 0, { font: "abril", size: 26, weight: 400 }], ["Add a subheading", 0.5, { font: "cormorant", size: 13, weight: 700, italic: true }]]],
    ["Condensed pair", [["Add a heading", 0, { font: "oswald", size: 26, weight: 700, upper: true }], ["Add a subheading", 0.48, { font: "barlowcond", size: 12, weight: 600, ls: 6, upper: true, color: "#004AAD" }]]],
    ["Sign + handwriting", [["Add a heading", 0, { font: "bungee", size: 18, weight: 400 }], ["Add a note", 0.4, { font: "kalam", size: 13, weight: 700, color: "#004AAD", rot: -3 }]]],
    ["Three steps", [["1", 0, { font: "display", size: 14, weight: 800, color: "#004AAD" }], ["Step one", 0.02, { font: "body", size: 9, weight: 600, dx: 0.3 }], ["2", 0.3, { font: "display", size: 14, weight: 800, color: "#004AAD" }], ["Step two", 0.32, { font: "body", size: 9, weight: 600, dx: 0.3 }], ["3", 0.6, { font: "display", size: 14, weight: 800, color: "#004AAD" }], ["Step three", 0.62, { font: "body", size: 9, weight: 600, dx: 0.3 }]]],
    ["Modern pair", [["Add a heading", 0, { font: "spacegrotesk", size: 22, weight: 700 }], ["Add a little bit of body text", 0.42, { font: "dmsans", size: 9, weight: 400 }]]],
    ["Retro pair", [["Add a heading", 0, { font: "righteous", size: 24, weight: 400, fx: "offset", fxc: "#FFED00" }], ["Add a subheading", 0.48, { font: "rubik", size: 11, weight: 700 }]]]
  ];

  // ---------------------------------------------------------------------------------------------- layouts (Canva "Design"): front only
  // photo: [x, y, w, h, frame, rot] in inches or null; text: left | center | big. They move the card's own pieces; no new words.
  var PHOTO_SLOTS = [
    ["right", "Photo right", [2.85, 0.32, 2.33, 3.61, "plain", 0]],
    ["left", "Photo left", [0.32, 0.32, 2.3, 3.61, "plain", 0]],
    ["top", "Photo band on top", [0, 0, 5.5, 1.55, "plain", 0]],
    ["bottom", "Photo band at the bottom", [0, 2.75, 5.5, 1.5, "plain", 0]],
    ["circle", "Round photo", [3.0, 0.75, 2.15, 2.15, "circle", 0]],
    ["arch", "Arch photo", [2.95, 0.42, 2.2, 3.5, "arch", 0]],
    ["snapshot", "Tilted snapshot", [2.8, 0.55, 2.3, 2.0, "polaroid", 4]],
    ["corner", "Small photo, top right", [3.6, 0.32, 1.58, 1.58, "rounded", 0]],
    ["offset", "Photo with offset block", [2.9, 0.4, 2.1, 3.3, "offset", 0]],
    ["none", "No photo", null]
  ];
  var TEXT_MODES = [["left", "left aligned"], ["center", "centered"], ["big", "big headline"]];
  var LAYOUTS = [];
  PHOTO_SLOTS.forEach(function (p) { TEXT_MODES.forEach(function (m) { LAYOUTS.push({ id: p[0] + "-" + m[0], name: p[1] + ", " + m[1], photo: p[2], text: m[0], blank: false }); }); });
  [["blank-right", "Blank: photo right", PHOTO_SLOTS[0][2], "left"], ["blank-top", "Blank: photo band on top", PHOTO_SLOTS[2][2], "left"], ["blank-center", "Blank: centered words", null, "center"],
    ["blank-circle", "Blank: round photo", PHOTO_SLOTS[4][2], "left"], ["blank-full", "Blank: full photo + panel", [0, 0, 5.5, 4.25, "plain", 0], "panel"]]
    .forEach(function (b) { LAYOUTS.push({ id: b[0], name: b[1], photo: b[2], text: b[3], blank: true }); });
  LAYOUTS.push({ id: "full-panel", name: "Full photo + white panel", photo: [0, 0, 5.5, 4.25, "plain", 0], text: "panel", blank: false });

  var SHORTCUTS = [
    ["Cmd Z / Shift Cmd Z", "Undo / redo"], ["Cmd D", "Duplicate"], ["Cmd C / Cmd V", "Copy / paste"], ["Cmd A", "Select all"], ["Delete", "Delete"], ["Arrows", "Nudge 0.01 in"],
    ["Shift arrows", "Nudge 0.1 in (10 px)"], ["[ / ]", "Backward / forward"], ["Shift Cmd [ / ]", "To back / to front"], ["Cmd G / Shift Cmd G", "Group / ungroup"],
    ["Alt Cmd C / Alt Cmd V", "Copy style / paste style"], ["Cmd B / Cmd I / Cmd U", "Bold / italic / underline"], ["Shift Cmd K", "Upper case on/off"],
    ["Alt Shift L / C / R", "Align text left / center / right"], ["Alt Shift H / V", "Flip across / flip up-down"], ["Alt Shift K", "Lock / unlock"],
    ["T", "Add text"], ["R", "Add a rectangle"], ["C", "Add a circle"], ["L", "Add a line"], ["Tab / Shift Tab", "Select next / previous"],
    ["= / -", "Zoom in / out"], ["0", "Zoom to fit"], ["Esc", "Clear selection"], ["?", "Show these shortcuts"], ["Alt drag", "Move without snapping"], ["Shift drag corner", "Keep photo shape"]
  ];

  var CAT = { ICONS: ICONS, ICON_CATS: ICON_CATS, iconSVG: iconSVG, searchIcons: searchIcons, FONTS: FONTS, BRAND: BRAND, PALETTES: PALETTES, GRADIENTS: GRADIENTS,
    PATTERNS: PATTERNS, patternCSS: patternCSS, FILTERS: FILTERS, ADJUST: ADJUST, filterCSS: filterCSS, MASKS: MASKS, maskCSS: maskCSS, TEXT_FX: TEXT_FX, textFxStyle: textFxStyle,
    TEXT_PRESETS: TEXT_PRESETS, TEXT_COMBOS: TEXT_COMBOS, PLACEHOLDERS: PLACEHOLDERS, LAYOUTS: LAYOUTS, PHOTO_SLOTS: PHOTO_SLOTS, SHORTCUTS: SHORTCUTS, hexA: hexA };
  if (typeof module === "object" && module.exports) module.exports = CAT; else root.PSX_CAT = CAT;
})(typeof window !== "undefined" ? window : this);
