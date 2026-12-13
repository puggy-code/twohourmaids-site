/* Postcard Studio tools (2026-12-13, owner: marketing, claude/postcard-studio). Purpose: the Canva-style panels of web/postcard-studio.html,
   kept out of the page (the page has a 100 KB cap). Interface with the page, all optional (the page works without this file):
     PostcardStudioTools.init(api)   once, before the first render: api = the page's own helpers (cur, sels, snap, commit, render, T, I, S, ...)
     PostcardStudioTools.icon(e,w,h,c)  SVG for element kinds "i-<id>" (the catalog's elements)
     PostcardStudioTools.el(node, e)    after the page draws an element: filters, masks, flips, text effects, lists, highlight, curve
     PostcardStudioTools.card(card, d)  background pattern + bleed / center-line overlays
     PostcardStudioTools.after()        after each render: refresh the inspector extras and rulers
   New layout fields are additive (old saved layouts load unchanged): text italic, tdeco, tcase, list, hl, fx, fxc, curve; photo filter, adj,
   flipV, mask, ovc, ovo; shape flipX, flipY, sshadow; element group; card pattern {id, c, o, s}. Data lives in web/postcard-studio-catalog.js.
   Words: presets use placeholder words only; "Versions" offers only the lines already in the page's starting designs. Nothing prints or sends. */
(function () {
  "use strict";
  var CAT = window.PSX_CAT;
  var X = window.PostcardStudioTools = {};
  if (!CAT) return;
  var A = null, COLOR = /^#[0-9a-fA-F]{3,8}$/;
  var okC = function (c) { return COLOR.test(String(c || "")); };
  var clamp = function (v, a, b, d) { v = +v; return isFinite(v) ? Math.min(b, Math.max(a, v)) : d; };
  var q = function (s, r) { return (r || document).querySelector(s); };
  var qa = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "style" && typeof attrs[k] === "object") Object.assign(n.style, attrs[k]);
      else if (k === "text") n.textContent = attrs[k];
      else if (k === "html") n.innerHTML = attrs[k];
      else if (k.slice(0, 2) === "on") n[k] = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.append(c); });
    return n;
  }
  function btn(label, fn, attrs) { var b = h("button", Object.assign({ type: "button", text: label }, attrs || {})); b.onclick = fn; return b; }
  function status(s) { if (A) A.setStatus(s); }
  var FX_BY = {}; CAT.TEXT_FX.forEach(function (f) { FX_BY[f[0]] = f; });

  // ============================================================================================ drawing hooks (also in print mode)
  X.icon = function (e, w, hh, c) { return /^i-/.test(e.kind || "") ? CAT.iconSVG(e.kind.slice(2), w, hh, c) : ""; };
  var LIST = { bullet: function () { return "•  "; }, dash: function () { return "–  "; }, circle: function () { return "◦  "; },
    number: function (i) { return (i + 1) + ".  "; }, letter: function (i) { return String.fromCharCode(97 + i % 26) + ".  "; } };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  X.el = function (el, e) {
    if (!A) return;
    if (e.type === "text") decoText(el, e); else if (e.type === "img") decoImg(el, e); else if (e.type === "shape") decoShape(el, e);
  };
  function decoText(el, e) {
    var px = (e.font === "hand" ? e.size * 1.25 : e.size) * A.PT, color = okC(e.color) ? e.color : "#0a2350";
    if (e.italic) el.style.fontStyle = "italic";
    if (e.tdeco === "underline" || e.tdeco === "line-through") el.style.textDecoration = e.tdeco;
    if (e.tcase === "lower") el.style.textTransform = "lowercase"; else if (e.tcase === "title") el.style.textTransform = "capitalize";
    var txt = A.fill(e.text || "");
    if (e.list && LIST[e.list]) { var n = 0; txt = txt.split("\n").map(function (l) { return l.trim() ? LIST[e.list](n++) + l : l; }).join("\n"); el.textContent = txt; }
    if (e.fx && FX_BY[e.fx]) Object.assign(el.style, CAT.textFxStyle(e.fx, px, color, okC(e.fxc) ? e.fxc : undefined));
    var k = clamp(e.curve, -100, 100, 0);
    if (k) {
      var w = e.w * A.IN, sag = k / 100 * w * 0.35, y = sag > 0 ? px + sag : px, hh = px * 1.35 + Math.abs(sag), pid = "psxc-" + String(e.id).replace(/\W/g, "");
      el.innerHTML = '<svg width="' + w + '" height="' + hh + '" style="display:block;overflow:visible"><path id="' + pid + '" d="M0 ' + y + " Q" + w / 2 + " " + (y - 2 * sag) + " " + w + " " + y +
        '" fill="none"/><text fill="' + (e.fx === "hollow" ? "none" : color) + '"' + (e.fx === "hollow" || e.stroke ? ' stroke="' + (e.fx === "hollow" ? color : (okC(e.strokeColor) ? e.strokeColor : "#ffffff")) + '" stroke-width="' + Math.max(1, px * 0.05) + '" paint-order="stroke"' : "") +
        ' text-anchor="middle"><textPath href="#' + pid + '" startOffset="50%">' + esc(txt.replace(/\n/g, " ")) + "</textPath></text></svg>";
      el.style.webkitTextStroke = ""; el.style.background = e.bg || "transparent";
    } else if (okC(e.hl)) {
      el.textContent = "";
      el.append(h("span", { text: txt, style: { background: "linear-gradient(transparent 52%," + CAT.hexA(e.hl, 0.9) + " 52%)", webkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone", padding: "0 .08em" } }));
    }
  }
  function decoImg(el, e) {
    var ph = q("img.ph", el); if (!ph) return;
    var f = CAT.filterCSS(e.filter, e.adj); if (f) ph.style.filter = f;
    if (e.flipV) ph.style.transform += " scaleY(-1)";
    if (e.mask && e.mask !== "none") { var cp = CAT.maskCSS(e.mask, e.w * A.IN, e.h * A.IN); if (cp) { el.style.clipPath = cp; el.style.webkitClipPath = cp; } }
    var v = e.adj ? clamp(e.adj.v, 0, 100, 0) : 0;
    if (v) el.append(h("div", { style: { position: "absolute", inset: "0", pointerEvents: "none", background: "radial-gradient(ellipse at center,transparent " + (62 - v * 0.3) + "%,rgba(0,0,0," + (v / 110).toFixed(2) + ") 100%)" } }));
    var ovo = clamp(e.ovo, 0, 1, 0);
    if (okC(e.ovc) && ovo) el.append(h("div", { style: { position: "absolute", inset: "0", pointerEvents: "none", background: e.ovc, opacity: ovo, mixBlendMode: e.ovm === "multiply" || e.ovm === "screen" ? e.ovm : "color" } }));
  }
  function decoShape(el, e) {
    var svg = el.firstElementChild;
    if (svg && (e.flipX || e.flipY)) { svg.style.transform = "scale(" + (e.flipX ? -1 : 1) + "," + (e.flipY ? -1 : 1) + ")"; svg.style.transformOrigin = "50% 50%"; }
    if (e.sshadow) el.style.filter = "drop-shadow(0 4px 6px rgba(0,0,0,.3))";
  }
  X.card = function (card, d) {
    if (!A) return;
    var p = d.pattern;
    if (p && p.id) { var css = CAT.patternCSS(p.id, okC(p.c) ? p.c : "#004AAD", clamp(p.s, 6, 120, 24));
      if (css) card.prepend(h("div", { "class": "psx-pat", style: Object.assign({ position: "absolute", inset: "0", zIndex: "0", pointerEvents: "none", opacity: String(clamp(p.o, 0.03, 1, 0.25)) }, css) })); }
    if (A.PRINT) return;
    if (isOn("psxBleed")) card.append(h("div", { "class": "psx-bleed", title: "Trim edge: the outer 1/8 in may be cut" }));
    if (isOn("psxCenter")) { card.append(h("div", { "class": "psx-cl", style: { left: "50%", top: "0", bottom: "0", borderLeftWidth: "1px" } }));
      card.append(h("div", { "class": "psx-cl", style: { top: "50%", left: "0", right: "0", borderTopWidth: "1px" } })); }
  };
  function isOn(id) { var n = document.getElementById(id); return !!(n && n.checked); }

  // ============================================================================================ init
  var LINES = [], restyleAt = {};
  X.init = function (api) {
    A = api;
    ["italic", "tdeco", "tcase", "list", "hl", "fx", "fxc", "curve", "stroke", "strokeColor", "tshadow"].forEach(function (k) { if (A.STYLE_KEYS.text.indexOf(k) < 0) A.STYLE_KEYS.text.push(k); });
    ["filter", "adj", "flipV", "mask", "ovc", "ovo", "ovm"].forEach(function (k) { if (A.STYLE_KEYS.img.indexOf(k) < 0) A.STYLE_KEYS.img.push(k); });
    ["flipX", "flipY", "sshadow"].forEach(function (k) { if (A.STYLE_KEYS.shape.indexOf(k) < 0) A.STYLE_KEYS.shape.push(k); });
    if (A.PRINT) return;
    collectLines();
    css(); rail(); drawer(); topbar(); inspectorExtras(); keys(); groupPick();
    var wrap = document.getElementById("cardwrap"); if (wrap && window.ResizeObserver) new ResizeObserver(rulers).observe(wrap);
  };
  // Jack's lines, verbatim, from the page's own starting designs (no new customer sentences are ever made here).
  function collectLines() {
    var seen = {};
    Object.keys(A.TEMPLATES).forEach(function (k) {
      if (/^sampler/.test(k)) return; var d; try { d = A.TEMPLATES[k].make(); } catch (err) { return; }
      d.els.forEach(function (el) { if (el.type === "text" && !el.mail && !el.fine && el.text && !seen[el.text]) { seen[el.text] = 1; LINES.push({ text: el.text, role: el.name || "Line", font: el.font, size: el.size, weight: el.weight }); } });
    });
    Object.keys(A.EMBLEM_WORDS).forEach(function (k) { var w = A.EMBLEM_WORDS[k]; if (w && !seen[w]) { seen[w] = 1; LINES.push({ text: w, role: "Emblem words", font: "display", size: 11, weight: 800 }); } });
  }
  X.lines = function () { return LINES.slice(); };

  function css() {
    document.head.append(h("style", { text: [
      ".psx-rail{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}",
      ".psx-rail button{display:grid;justify-items:center;gap:2px;padding:6px 1px;font-size:10.5px}",
      ".psx-rail button svg{width:18px;height:18px}",
      ".app.psx-open{grid-template-columns:232px 340px minmax(0,1fr) 300px}",
      ".psx-drawer{background:var(--panel);border:1px solid var(--line);border-radius:12px;display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden}",
      "@media (max-width:1080px){.app.psx-open{grid-template-columns:1fr}.psx-drawer{max-height:70vh}}",
      ".psx-drawer header{display:flex;align-items:center;gap:6px;padding:10px;border-bottom:1px solid var(--line)}",
      ".psx-drawer header b{font:700 14px var(--display);flex:1}",
      ".psx-drawer .psx-body{overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px;flex:1;min-height:0}",
      ".psx-drawer .psx-body>*{flex-shrink:0}",
      ".psx-icons{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px}",
      ".psx-icons button{aspect-ratio:1;padding:6px;display:grid;place-items:center;background:var(--chip2)}",
      ".psx-icons button svg{width:100%;height:100%}",
      ".psx-chips{display:flex;flex-wrap:wrap;gap:4px}.psx-chips button{padding:3px 8px;font-size:11px;border-radius:999px}",
      ".psx-tp{display:block;width:100%;text-align:left;padding:8px 10px;background:#fff;color:#0a2350;border-radius:8px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-weight:inherit}",
      ".psx-pal{display:grid;grid-template-columns:110px 1fr;align-items:center;gap:8px;padding:5px 6px;text-align:left;font-weight:500}",
      ".psx-sw5{display:flex;border-radius:6px;overflow:hidden;height:22px;border:1px solid var(--line)}.psx-sw5 i{flex:1}",
      ".psx-bgs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px}.psx-bgs button{aspect-ratio:1.3;padding:0;border-radius:8px;background-color:#fff;font-size:9.5px;font-weight:500;color:#0a2350;display:grid;align-items:end;overflow:hidden}",
      ".psx-bgs button span{background:rgba(255,255,255,.85);padding:1px 2px}",
      ".psx-lay{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.psx-lay button{padding:5px;display:grid;gap:3px;font-size:10.5px;font-weight:500;text-align:left}",
      ".psx-lay svg{width:100%;height:auto;background:#fff;border-radius:4px;border:1px solid var(--line)}",
      ".psx-bleed{position:absolute;inset:0;pointer-events:none;z-index:1895;box-shadow:inset 0 0 0 12.5px rgba(224,36,94,.10);outline:1px dashed rgba(224,36,94,.6);outline-offset:-12.5px}",
      ".psx-cl{position:absolute;pointer-events:none;z-index:1896;border:0 dashed rgba(224,36,94,.6)}",
      ".psx-ruler{position:absolute;pointer-events:none;color:var(--muted);font:9px/1 var(--body)}",
      ".psx-ruler span{position:absolute}",
      ".psx-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}.psx-filters button{padding:3px;font-size:10px;display:grid;gap:2px}",
      ".psx-filters img{width:100%;height:34px;object-fit:cover;border-radius:4px;display:block}",
      ".psx-filters button.on{border-color:var(--sel);box-shadow:0 0 0 2px var(--sel) inset}",
      ".psx-sect{display:grid;gap:6px;border-top:1px dashed var(--line);padding-top:6px}",
      ".psx-keys{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;font-size:12px}",
      ".psx-lines button{display:block;width:100%;text-align:left;font-weight:500;white-space:normal;margin-bottom:3px}"
    ].join("\n") }));
  }

  // ============================================================================================ left rail + drawer
  var PANES = [["design", "Design", "sq-round"], ["elements", "Elements", "star-5"], ["text", "Text", "letter-t"], ["styles", "Styles", "badge-circle"],
    ["background", "Backdrop", "diagonal"], ["fonts", "Fonts", "letter-a"], ["photo", "Photos", "picture"], ["keys", "Keys", "info"]];
  var drawerEl = null, paneBody = null, paneTitle = null, openPane = "";
  function rail() {
    var r = h("div", { "class": "psx-rail", role: "toolbar", "aria-label": "Canva-style panels" });
    PANES.forEach(function (p) {
      var ic = p[2] === "diagonal" ? '<svg viewBox="0 0 18 18"><rect width="18" height="18" rx="4" fill="currentColor" opacity=".25"/><path d="M0 12L12 0M6 18L18 6" stroke="currentColor" stroke-width="2"/></svg>' : CAT.iconSVG(p[2], 18, 18, "currentColor");
      var b = h("button", { type: "button", id: "psxTab-" + p[0], "aria-pressed": "false", title: p[1], html: ic });
      b.append(h("span", { text: p[1] })); b.onclick = function () { showPane(openPane === p[0] ? "" : p[0]); }; r.append(b);
    });
    var col = q(".app > aside.col"), anchor = q("#tryBtn");
    col.insertBefore(h("h2", { text: "Canva tools" }), anchor); col.insertBefore(r, anchor);
  }
  function drawer() {
    paneTitle = h("b"); paneBody = h("div", { "class": "psx-body" });
    drawerEl = h("div", { "class": "psx-drawer", hidden: "", role: "dialog", "aria-label": "Panel" }, [h("header", {}, [paneTitle, btn("Close", function () { showPane(""); })]), paneBody]);
    var left = q(".app > aside.col"); left.parentNode.insertBefore(drawerEl, left.nextSibling);
  }
  function showPane(id) {
    openPane = id; PANES.forEach(function (p) { var b = document.getElementById("psxTab-" + p[0]); if (b) b.setAttribute("aria-pressed", String(p[0] === id)); });
    drawerEl.hidden = !id; q(".app").classList.toggle("psx-open", !!id); if (!id) return;
    paneTitle.textContent = PANES.filter(function (p) { return p[0] === id; })[0][1];
    paneBody.innerHTML = "";
    ({ design: paneDesign, elements: paneElements, text: paneText, styles: paneStyles, background: paneBackground, fonts: paneFonts, photo: panePhotos, keys: paneKeys })[id](paneBody);
  }
  X.showPane = function (id) { showPane(id); };
  function sub(title) { return h("h2", { text: title }); }
  function hint(t) { return h("p", { "class": "hint", text: t }); }

  // ---------------------------------------------------------------------------------------------- Design: layouts + starting designs
  function region(photo, mode) {
    if (mode === "panel") return { x: 0.6, y: 0.55, w: 2.75, h: 3.15 };
    if (!photo) return { x: 0.6, y: 0.4, w: 4.3, h: 3.45 };
    var x = photo[0], y = photo[1], w = photo[2], hh = photo[3];
    if (w >= 5) return y < 0.5 ? { x: 0.32, y: y + hh + 0.14, w: 4.86, h: 3.93 - (y + hh + 0.14), band: "top" } : { x: 0.32, y: 0.32, w: 4.86, h: y - 0.44, band: "bottom" };
    if (x > 2) return { x: 0.32, y: 0.32, w: x - 0.47, h: 3.61 };
    return { x: x + w + 0.18, y: 0.32, w: 5.18 - (x + w + 0.18), h: 3.61 };
  }
  function layoutThumb(L) {
    var s = 20, r = region(L.photo, L.text), o = '<svg viewBox="0 0 110 85">', al = L.text === "center";
    if (L.photo) { var p = L.photo, rx = p[4] === "circle" ? p[2] * s / 2 : p[4] === "rounded" ? 4 : 0;
      o += p[4] === "arch" ? '<path d="M' + p[0] * s + " " + (p[1] + p[3]) * s + "V" + (p[1] * s + p[2] * s / 2) + "a" + p[2] * s / 2 + " " + p[2] * s / 2 + " 0 0 1 " + p[2] * s + " 0V" + (p[1] + p[3]) * s + 'z" fill="#9cb8e6"/>'
        : '<rect x="' + p[0] * s + '" y="' + p[1] * s + '" width="' + p[2] * s + '" height="' + p[3] * s + '" rx="' + rx + '" fill="#9cb8e6"' + (p[5] ? ' transform="rotate(' + p[5] + " " + (p[0] + p[2] / 2) * s + " " + (p[1] + p[3] / 2) * s + ')"' : "") + "/>"; }
    if (L.text === "panel") o += '<rect x="' + (r.x - 0.2) * s + '" y="' + (r.y - 0.2) * s + '" width="' + (r.w + 0.4) * s + '" height="' + (r.h + 0.4) * s + '" rx="3" fill="#fff"/>';
    var bx = function (w) { return al ? (r.x + r.w / 2) * s - w / 2 : r.x * s; }, y = r.y * s, hw = Math.min(r.w * s, L.text === "big" ? 60 : 46);
    o += '<rect x="' + bx(8) + '" y="' + (r.band === "top" ? (L.photo[3] - 0.3) * s : y) + '" width="8" height="8" fill="#0a2350"/>'; if (r.band !== "top") y += 12;
    o += '<rect x="' + bx(hw) + '" y="' + y + '" width="' + hw + '" height="' + (L.text === "big" ? 10 : 7) + '" rx="1.5" fill="#0a2350"/>'; y += L.text === "big" ? 15 : 11;
    for (var i = 0; i < 2; i++) { var lw = Math.min(r.w * s, 38 - i * 8); o += '<rect x="' + bx(lw) + '" y="' + y + '" width="' + lw + '" height="3" rx="1.5" fill="#5f645f"/>'; y += 6; }
    o += '<rect x="' + bx(13) + '" y="' + ((r.y + r.h) * s - 13) + '" width="13" height="13" fill="#0a2350" opacity=".75"/>';
    return o + "</svg>";
  }
  function paneDesign(b) {
    b.append(hint("Layouts move the pieces already on your front side (photo, logo, QR code and your words) into a new arrangement. Undo goes back. Blank layouts start with placeholder words to type over."));
    var g = h("div", { "class": "psx-lay" });
    CAT.LAYOUTS.forEach(function (L) { var x = h("button", { type: "button", title: L.name, html: layoutThumb(L) }); x.append(h("span", { text: L.name })); x.onclick = function () { applyLayout(L); }; g.append(x); });
    b.append(sub("Layouts (" + CAT.LAYOUTS.length + ")"), g, sub("Starting designs"));
    Object.keys(A.TEMPLATES).forEach(function (k) { b.append(btn(A.TEMPLATES[k].label, function () { var s = q("#tplSel"); s.value = k; s.dispatchEvent(new Event("change")); }, { "class": "psx-tp", style: { fontWeight: "600" } })); });
    b.append(sub("Curated looks"), btn("Try the next look", function () { q("#tryBtn").click(); }));
  }
  function applyLayout(L) {
    if (A.side() !== "front") { status("Layouts are for the front. The back keeps its mailing area."); return; }
    A.snap(); var d = A.cur(), r = region(L.photo, L.text), al = L.text === "center" ? "center" : "left";
    if (L.blank) {
      d.els = [A.I(0.32, 0.32, 0.55, 0.55, "studio/logo.png", { name: "Logo" }), A.I(0.32, 3.2, 0.72, 0.72, "studio/qr.png", { name: "QR code" }),
        A.T(0.32, 1, 2.4, 0.5, "Add a heading", { name: "Heading", font: "display", size: 20, weight: 800 }),
        A.T(0.32, 1.6, 2.4, 0.3, "Add a subheading", { name: "Subheading", font: "display", size: 11, weight: 600, color: A.C.blue }),
        A.T(0.32, 2, 2.4, 0.4, "Add a little bit of body text", { name: "Body", size: 8.5, weight: 500, lh: 1.4 })];
      if (L.photo) d.els.unshift(A.I(0, 0, 1, 1, "studio/emily.jpg", { name: "Photo" }));
      d.bg = "#ffffff";
    }
    d.els = d.els.filter(function (e) { return !e.layoutPanel; });
    var els = d.els.filter(function (e) { return !e.hidden && !e.deco && !e.mail; });
    var imgs = els.filter(function (e) { return e.type === "img"; });
    var logo = imgs.filter(function (e) { return /logo/.test(e.src); })[0], qr = imgs.filter(function (e) { return /qr/.test(e.src); })[0];
    var photo = imgs.filter(function (e) { return e !== logo && e !== qr; }).sort(function (a, b) { return b.w * b.h - a.w * a.h; })[0];
    var texts = els.filter(function (e) { return e.type === "text" && !e.locked; });
    // a shape with words on top of it (the $33 burst, a sticker) moves with its words as one block
    var inside = function (t, s) { var b = A.bbox(t), sb = A.bbox(s), cx = b.x + b.w / 2, cy = b.y + b.h / 2; return cx > sb.x && cx < sb.x + sb.w && cy > sb.y && cy < sb.y + sb.h; };
    var blocks = [], attached = [];
    els.filter(function (e) { return e.type === "shape" && !e.locked && !e.layoutPanel && e.w < 4; }).forEach(function (s) {
      var ts = texts.filter(function (t) { return attached.indexOf(t) < 0 && inside(t, s); });
      if (ts.length) { attached = attached.concat(ts); blocks.push({ members: [s].concat(ts), y0: s.y }); } });
    var free = texts.filter(function (t) { return attached.indexOf(t) < 0; });
    var score = function (t) { return t.size * Math.sqrt(Math.max(4, A.fill(t.text).length)); };
    var head = free.slice().sort(function (a, b) { return score(b) - score(a); })[0];
    var rest = free.filter(function (t) { return t !== head; });
    var qrLines = qr ? rest.filter(function (t) { return /scan|\(763\)|book|text us|call/i.test(t.text); }) : [];
    var items = rest.filter(function (t) { return qrLines.indexOf(t) < 0; }).map(function (t) { return { t: t, y0: t.y }; }).concat(blocks).sort(function (a, b) { return a.y0 - b.y0; });
    if (L.photo) {
      if (!photo) { photo = A.I(0, 0, 1, 1, "studio/emily.jpg", { name: "Photo" }); d.els.unshift(photo); }
      var p = L.photo; Object.assign(photo, { x: p[0], y: p[1], w: p[2], h: p[3], frame: p[4], rot: p[5] || 0, hidden: false });
      if (/cutout/.test(photo.src) && L.text !== "panel" && p[4] !== "plain") photo.frame = "plain";
      d.els.splice(d.els.indexOf(photo), 1); d.els.unshift(photo);
      if (L.text === "panel") d.els.splice(1, 0, A.S("box", r.x - 0.2, r.y - 0.2, r.w + 0.4, r.h + 0.4, "#ffffff", { name: "Text panel", radius: 14, opacity: 0.94, layoutPanel: true }));
    } else if (photo) { d.els.splice(d.els.indexOf(photo), 1); status("Photo set aside for this layout. Undo brings it back."); }
    // widths and sizes first, then measure; shrink the words until the stack fits the space (3 tries), then place
    var qrNarrow = r.w - 0.82 < 1.25 || al === "center";
    var fitW = function (t, w) { var sc = Math.min(1, w / Math.max(0.6, t.w)); if (sc < 0.98) t.size = +(t.size * Math.max(0.65, sc)).toFixed(1); t.w = +w.toFixed(3); t.h = Math.min(t.h, 0.3); t.rot = 0; t.align = al; };
    if (head) { fitW(head, r.w); if (L.text === "big") head.size = +Math.min(head.size * 1.25, 30).toFixed(1); }
    items.forEach(function (it) { if (it.t) fitW(it.t, r.w); });
    qrLines.forEach(function (t) { fitW(t, qrNarrow ? r.w : r.w - 0.82); });
    var hOf = function (t) { return t._h || t.h; }, topY = r.y, logoH = logo && r.band !== "top" ? 0.66 : 0;
    if (logo && r.band === "top") topY = Math.max(r.y, Math.max(0.32, L.photo[3] - 0.33) + 0.62);
    var scalable = (head ? [head] : []).concat(items.filter(function (it) { return it.t; }).map(function (it) { return it.t; }), qrLines);
    var cum = 1, scaleGroup = function (ms, f) { var u = A.union(ms); ms.forEach(function (m) { m.x = +(u.x + (m.x - u.x) * f).toFixed(3); m.y = +(u.y + (m.y - u.y) * f).toFixed(3); m.w = +(m.w * f).toFixed(3);
      if (m.type === "text") m.size = +(m.size * f).toFixed(1); else m.h = +(m.h * f).toFixed(3); if (m.lsize) m.lsize = +(m.lsize * f).toFixed(1); }); };
    for (var pass = 0; pass < 5; pass++) {
      A.render();
      var qh0 = qrLines.reduce(function (s, t) { return s + hOf(t) + 0.04; }, 0);
      var need = logoH + (head ? hOf(head) + 0.1 : 0) + items.reduce(function (s, it) { return s + (it.t ? hOf(it.t) + 0.08 : A.union(it.members).h + 0.1); }, 0) +
        (qr ? (qrNarrow ? 0.8 + qh0 : 0.8) : qh0), avail = r.y + r.h - topY;
      if (need <= avail + 0.01 || pass === 4 || cum < 0.62) break;
      var f = Math.max(0.85, (avail / need) * 0.98); cum *= f;
      scalable.forEach(function (t) { t.size = +Math.max(t.fine ? 4 : 6, t.size * f).toFixed(1); });
      items.forEach(function (it) { if (!it.t) scaleGroup(it.members, f); });
    }
    var y = topY;
    if (logo) { logo.w = logo.h = 0.55; logo.rot = 0;
      if (r.band === "top") { logo.x = 0.32; logo.y = Math.max(0.32, L.photo[3] - 0.33); }
      else { logo.x = al === "center" ? r.x + r.w / 2 - 0.275 : r.x; logo.y = y; y += 0.66; } }
    if (head) { head.x = r.x; head.y = +y.toFixed(3); y += hOf(head) + 0.1; }
    items.forEach(function (it) {
      if (it.t) { it.t.x = r.x; it.t.y = +y.toFixed(3); y += hOf(it.t) + 0.08; return; }
      var u = A.union(it.members), dx = (al === "center" ? r.x + r.w / 2 - u.w / 2 : r.x) - u.x, dy = y - u.y;
      it.members.forEach(function (m) { m.x = +(m.x + dx).toFixed(3); m.y = +(m.y + dy).toFixed(3); }); y += u.h + 0.1; });
    var bottom = r.y + r.h;
    if (qr) {
      qr.w = qr.h = 0.72; qr.rot = 0; var qh = qrLines.reduce(function (s, t) { return s + hOf(t) + 0.04; }, 0);
      if (qrNarrow) { qr.x = al === "center" ? r.x + r.w / 2 - 0.36 : r.x; qr.y = +Math.max(y + qh, bottom - 0.72).toFixed(3); var yy = qr.y - qh - 0.04;
        qrLines.forEach(function (t) { t.x = r.x; t.y = +yy.toFixed(3); yy += hOf(t) + 0.04; }); }
      else { qr.x = r.x; qr.y = +Math.max(y, bottom - 0.72).toFixed(3); var y2 = qr.y + 0.02; qrLines.forEach(function (t) { t.x = r.x + 0.82; t.y = +y2.toFixed(3); y2 += hOf(t) + 0.04; }); }
    } else { qrLines.forEach(function (t) { t.x = r.x; t.y = +y.toFixed(3); y += hOf(t) + 0.06; }); }
    A.setSel([]); A.commit(); status("Layout: " + L.name + " (Undo goes back)");
  }

  // ---------------------------------------------------------------------------------------------- Elements: search + categories
  var insColor = "#004AAD", elCat = "", elQuery = "";
  function paneElements(b) {
    var search = h("input", { type: "text", placeholder: "Search " + CAT.ICONS.length + " elements (house, arrow, frame, star...)", "aria-label": "Search elements" });
    var chips = h("div", { "class": "psx-chips" }), grid = h("div", { "class": "psx-icons" }), count = h("span", { "class": "hint" });
    var cats = [""].concat(CAT.ICON_CATS);
    cats.forEach(function (c) { var x = btn(c || "All", function () { elCat = c; chips.querySelectorAll("button").forEach(function (n) { n.setAttribute("aria-pressed", String(n === x)); }); filter(); }, { "aria-pressed": String(c === elCat) }); chips.append(x); });
    var colors = h("div", { "class": "row" }); colors.append(h("span", { "class": "hint", text: "Colour" }));
    CAT.BRAND.colors.slice(0, 8).concat([["Coral", "#ff8a65"], ["Green", "#16a34a"], ["Purple", "#7c3aed"]]).forEach(function (c) {
      var s = h("button", { type: "button", "class": "sw", title: c[0], "aria-label": "Element colour " + c[0], style: { background: c[1] } }); s.onclick = function () { insColor = c[1]; grid.style.color = c[1]; }; colors.append(s); });
    var pick = h("input", { type: "color", value: insColor, "aria-label": "Custom element colour" }); pick.oninput = function () { insColor = pick.value; grid.style.color = pick.value; }; colors.append(pick);
    grid.style.color = insColor;
    var btns = CAT.ICONS.map(function (ic) { var x = h("button", { type: "button", title: ic.name, "aria-label": "Add " + ic.name, html: CAT.iconSVG(ic.id, 40, 40, "currentColor") }); x.onclick = function () { addIcon(ic); }; grid.append(x); return [ic, x]; });
    function filter() { var hits = CAT.searchIcons(elQuery, elCat), set = {}; hits.forEach(function (i) { set[i.id] = 1; }); btns.forEach(function (p) { p[1].hidden = !set[p[0].id]; }); count.textContent = hits.length + " shown. Click to add; the colour is the shape's fill."; }
    search.oninput = function () { elQuery = search.value; filter(); };
    b.append(search, chips, colors, count, grid); filter(); setTimeout(function () { search.focus(); }, 0);
  }
  function addIcon(ic) {
    A.snap(); var w = ic.size[0], hh = ic.size[1];
    var e = A.S("i-" + ic.id, +((A.W - w) / 2).toFixed(2), +((A.H - hh) / 2).toFixed(2), w, hh, insColor, { name: ic.name });
    A.cur().els.push(e); A.setSel([e.id]); A.commit(); status("Added " + ic.name);
  }

  // ---------------------------------------------------------------------------------------------- Text: presets, combos, Jack's lines, find + replace
  function presetStyle(p) {
    var pr = p.props, f = A.FONTS[pr.font] || A.FONTS.body, st = { fontFamily: f, fontWeight: String(pr.weight || 600), color: pr.color || "#0a2350", fontSize: Math.min(22, Math.max(11, (pr.size || 10) * 0.9)) + "px",
      letterSpacing: (pr.ls || 0) / 100 + "em", textTransform: pr.upper ? "uppercase" : "none", fontStyle: pr.italic ? "italic" : "normal", background: pr.bg || "#fff" };
    if (pr.fx) Object.assign(st, CAT.textFxStyle(pr.fx, parseFloat(st.fontSize), st.color, pr.fxc));
    if (pr.hl) st.background = "linear-gradient(transparent 55%," + pr.hl + " 55%)";
    if (pr.color === "#ffffff" && !pr.bg && pr.fx !== "background") st.background = "#0a2350";
    return st;
  }
  function addText(text, props, x, y, w, name) {
    var pr = Object.assign({}, props), dx = pr.dx || 0; delete pr.dx;
    var t = A.T(+(x + dx).toFixed(2), +y.toFixed(2), w - dx, 0.3, text, Object.assign({ name: name || text.split("\n")[0].slice(0, 26) }, pr));
    A.cur().els.push(t); return t;
  }
  function paneText(b) {
    var big = [["Add a heading", { font: "display", size: 24, weight: 800 }, 3.0], ["Add a subheading", { font: "display", size: 12, weight: 600, color: A.C.blue }, 2.6], ["Add a little bit of body text", { font: "body", size: 8.5, weight: 500, lh: 1.4 }, 2.4]];
    big.forEach(function (x, i) { var bt = btn(x[0], function () { A.snap(); var t = addText(x[0], x[1], (A.W - x[2]) / 2, 1.5, x[2]); A.setSel([t.id]); A.commit(); }, { "class": "psx-tp" });
      Object.assign(bt.style, { fontFamily: A.FONTS[x[1].font], fontSize: [20, 14, 11][i] + "px", fontWeight: String(x[1].weight) }); b.append(bt); });
    b.append(sub("Font combinations (" + CAT.TEXT_COMBOS.length + ")"));
    CAT.TEXT_COMBOS.forEach(function (c) {
      var bt = btn(c[0], function () { A.snap(); var ids = []; var w = 2.8, x0 = (A.W - w) / 2, y0 = 1.2; c[1].forEach(function (part) { ids.push(addText(part[0], part[2], x0, y0 + part[1], w).id); });
        A.cur().els.forEach(function (e) { if (ids.indexOf(e.id) >= 0) e.group = "g" + ids[0]; }); A.setSel(ids); A.commit(); status("Added " + c[0] + " as a group (Shift Cmd G ungroups)"); }, { "class": "psx-tp" });
      Object.assign(bt.style, { fontFamily: A.FONTS[c[1][0][2].font] || A.FONTS.body, fontSize: "14px" }); b.append(bt); });
    var groups = {}; CAT.TEXT_PRESETS.forEach(function (p) { (groups[p.group] = groups[p.group] || []).push(p); });
    Object.keys(groups).forEach(function (g) {
      b.append(sub(g + " (" + groups[g].length + ")"));
      groups[g].forEach(function (p) { var bt = btn(p.name + (p.text.indexOf("{") >= 0 ? "  " + p.text : ""), function () { A.snap(); var t = addText(p.text, p.props, (A.W - p.w) / 2, 1.6, p.w, p.name); A.setSel([t.id]); A.commit(); }, { "class": "psx-tp", title: p.name });
        Object.assign(bt.style, presetStyle(p)); b.append(bt); });
    });
    b.append(sub("Jack's lines (" + LINES.length + ")"), hint("Every line here is already in a starting design. Click to add it; pick a text box and use Versions to swap its words."));
    var box = h("div", { "class": "psx-lines" }), byRole = {};
    LINES.forEach(function (l) { (byRole[l.role] = byRole[l.role] || []).push(l); });
    Object.keys(byRole).forEach(function (role) { box.append(h("div", { "class": "hint", text: role }));
      byRole[role].forEach(function (l) { box.append(btn(l.text.replace(/\n/g, " / "), function () { A.snap(); var t = addText(l.text, { font: l.font || "display", size: l.size || 12, weight: l.weight || 700 }, 0.6, 1.4, 3.0, l.role); A.setSel([t.id]); A.commit(); })); }); });
    b.append(box);
    var f1 = h("input", { type: "text", placeholder: "Find", "aria-label": "Find" }), f2 = h("input", { type: "text", placeholder: "Replace with", "aria-label": "Replace with" });
    b.append(sub("Find and replace (this side)"), f1, f2, btn("Replace all", function () {
      if (!f1.value) return; var n = 0; A.snap(); A.cur().els.forEach(function (e) { if (e.type === "text" && !e.locked && e.text.indexOf(f1.value) >= 0) { n += e.text.split(f1.value).length - 1; e.text = e.text.split(f1.value).join(f2.value); } });
      A.commit(); status(n + " replaced"); }));
  }

  // ---------------------------------------------------------------------------------------------- Styles: palettes + brand kit
  var palTurn = {};
  function lum(c) { var m = /^#?([0-9a-f]{6})$/i.exec(c || ""); if (!m) return 1; var v = parseInt(m[1], 16); return (0.299 * (v >> 16 & 255) + 0.587 * (v >> 8 & 255) + 0.114 * (v & 255)) / 255; }
  function applyPalette(p) {
    var k = palTurn[p[0]] = ((palTurn[p[0]] == null ? -1 : palTurn[p[0]]) + 1) % 4, c = p[1].slice();
    if (k & 1) { var t = c[1]; c[1] = c[2]; c[2] = t; } if (k & 2) { var t2 = c[2]; c[2] = c[3]; c[3] = t2; if (lum(c[2]) > 0.8 && lum(c[0]) > 0.8) c[2] = p[1][2]; }
    A.snap(); var d = A.cur(), bg = c[0], dark = lum(bg) < 0.45, si = 0;
    d.bg = A.side() === "back" ? "#ffffff" : bg;
    d.els.forEach(function (e) {
      if (e.mail || e.locked) return;
      if (e.type === "text") {
        if (e.fine) { e.color = dark ? c[4] : "#5f645f"; return; }
        if (e.bg) { e.bg = c[3]; e.color = lum(c[3]) < 0.5 ? "#ffffff" : c[1]; return; }
        e.color = (e.size >= 12 || (e.font === "display" && e.size >= 10)) ? c[1] : (e.upper || /^#0047ab$|^#004aad$/i.test(e.color)) ? c[2] : c[4];
        if (e.fxc) e.fxc = c[3];
      } else if (e.type === "shape" && e.kind !== "stampbox") {
        e.color = si++ % 2 ? c[2] : c[3]; if (e.label) e.lcolor = lum(e.color) < 0.5 ? "#ffffff" : c[1];
      } else if (e.type === "img" && e.bw) e.bc = c[3];
    });
    if (d.pattern) d.pattern.c = c[2];
    A.commit(); status("Style: " + p[0] + (k ? " (shuffle " + (k + 1) + " of 4)" : "") + ". Click again to shuffle, Undo goes back.");
  }
  function paneStyles(b) {
    b.append(sub("Brand kit"));
    var row = h("div", { "class": "row" });
    CAT.BRAND.colors.forEach(function (c) { var s = h("button", { type: "button", "class": "sw", title: c[0] + " " + c[1], "aria-label": "Brand colour " + c[0], style: { background: c[1] } });
      s.onclick = function () { brandColor(c[1]); }; row.append(s); });
    b.append(row, hint("Brand colour: colours what is selected (words, shapes, photo borders), or the background when nothing is."));
    b.append(h("div", { "class": "row" }, [btn("Brand fonts on this side", function () { A.snap(); A.cur().els.forEach(function (e) { if (e.type === "text" && !e.mail && !e.locked) e.font = (e.size >= 10 ? CAT.BRAND.fonts.heading : CAT.BRAND.fonts.body); }); A.commit(); status("Poppins headings, Inter words"); }),
      btn("Add the logo", function () { A.snap(); var e = A.I(0.32, 0.32, 0.62, 0.62, "studio/logo.png", { name: "Logo" }); A.cur().els.push(e); A.setSel([e.id]); A.commit(); }),
      btn("Add the QR code", function () { A.snap(); var e = A.I(0.32, 3.2, 0.72, 0.72, "studio/qr.png", { name: "QR code" }); A.cur().els.push(e); A.setSel([e.id]); A.commit(); })]));
    b.append(sub("Colour palettes (" + CAT.PALETTES.length + ")"), hint("One click recolours the whole side. Click the same palette again to shuffle which colour goes where."));
    CAT.PALETTES.forEach(function (p) { var sw = h("span", { "class": "psx-sw5" }); p[1].forEach(function (c) { sw.append(h("i", { style: { background: c } })); });
      var x = h("button", { type: "button", "class": "psx-pal" }, [h("span", { text: p[0] }), sw]); x.onclick = function () { applyPalette(p); }; b.append(x); });
  }
  function brandColor(c) {
    var ss = A.sels(); if (!ss.length) { A.snap(); A.cur().bg = c; A.commit(); return; }
    A.edit(function (e) { if (e.type === "text") e.color = c; else if (e.type === "shape") e.color = c; else e.bc = c; });
  }

  // ---------------------------------------------------------------------------------------------- Background: colours, gradients, patterns
  function paneBackground(b) {
    var setBg = function (v) { A.snap(); A.cur().bg = v; A.commit(); };
    var row = h("div", { "class": "row" });
    A.SWATCHES.forEach(function (c) { var s = h("button", { type: "button", "class": "sw", title: c, "aria-label": "Background " + c, style: { background: c } }); s.onclick = function () { setBg(c); }; row.append(s); });
    var pick = h("input", { type: "color", value: "#ffffff", "aria-label": "Custom background colour" }); pick.onchange = function () { setBg(pick.value); }; row.append(pick);
    b.append(sub("Colour"), row, sub("Gradients (" + CAT.GRADIENTS.length + ")"));
    var g = h("div", { "class": "psx-bgs" });
    CAT.GRADIENTS.forEach(function (x) { var bt = h("button", { type: "button", title: x[0], style: { background: x[1] } }, [h("span", { text: x[0] })]); bt.onclick = function () { setBg(x[1]); }; g.append(bt); });
    b.append(g, sub("Patterns (" + CAT.PATTERNS.length + ")"), hint("A pattern sits over the background colour or gradient, under everything else."));
    var st = { c: "#004AAD", o: 0.22, s: 24 }, cur0 = A.cur().pattern; if (cur0) st = { c: okC(cur0.c) ? cur0.c : st.c, o: clamp(cur0.o, 0.03, 1, 0.22), s: clamp(cur0.s, 6, 120, 24) };
    var pc = h("input", { type: "color", value: st.c, "aria-label": "Pattern colour" }), po = h("input", { type: "range", min: "0.03", max: "1", step: "0.01", value: String(st.o), "aria-label": "Pattern strength" }),
      ps = h("input", { type: "range", min: "8", max: "80", step: "1", value: String(st.s), "aria-label": "Pattern size" });
    var live = function () { var p = A.cur().pattern; if (!p) return; p.c = pc.value; p.o = +po.value; p.s = +ps.value; A.render(); };
    var commitLive = function () { if (A.cur().pattern) A.commit(); };
    [pc, po, ps].forEach(function (n) { n.oninput = live; n.onchange = commitLive; });
    b.append(h("div", { "class": "grid3" }, [h("label", { "class": "f", text: "Colour" }, [pc]), h("label", { "class": "f", text: "Strength" }, [po]), h("label", { "class": "f", text: "Size" }, [ps])]));
    var pg = h("div", { "class": "psx-bgs" });
    pg.append(btn("No pattern", function () { A.snap(); delete A.cur().pattern; A.commit(); }));
    CAT.PATTERNS.forEach(function (x) { var c = CAT.patternCSS(x[0], "#004AAD", 12), bt = h("button", { type: "button", title: x[0], style: { backgroundImage: c.backgroundImage, backgroundSize: c.backgroundSize, backgroundPosition: c.backgroundPosition } }, [h("span", { text: x[1] })]);
      bt.onclick = function () { A.snap(); A.cur().pattern = { id: x[0], c: pc.value, o: +po.value, s: +ps.value }; A.commit(); }; pg.append(bt); });
    b.append(pg);
  }

  // ---------------------------------------------------------------------------------------------- Fonts, Photos, Keys
  function paneFonts(b) {
    b.append(hint("Click a font to use it on the selected words, or to add a heading in it."));
    ["Clean", "Friendly", "Bold", "Classic", "Handwritten"].forEach(function (g) {
      var list = A.FONT_LIST.filter(function (f) { return f[2] === g; }); b.append(sub(g + " (" + list.length + ")"));
      list.forEach(function (f) { var bt = btn(f[1], function () { var ts = A.sels().filter(function (e) { return e.type === "text"; });
        if (ts.length) A.edit(function (e) { if (e.type === "text") e.font = f[0]; }); else { A.snap(); var t = addText("Add a heading", { font: f[0], size: 22, weight: 700 }, (A.W - 3) / 2, 1.5, 3); A.setSel([t.id]); A.commit(); } }, { "class": "psx-tp" });
        Object.assign(bt.style, { fontFamily: A.FONTS[f[0]], fontSize: "17px", fontWeight: "600" }); b.append(bt); });
    });
    b.append(sub("Total: " + A.FONT_LIST.length + " fonts"));
  }
  function panePhotos(b) {
    b.append(hint("Add one of the studio photos. Pick a photo on the card to get filters, adjustments, masks and flips in the panel on the right."));
    var g = h("div", { "class": "psx-bgs" });
    A.PHOTOS.forEach(function (p) { var bt = h("button", { type: "button", title: p[0], style: { backgroundImage: "url(postcard-studio-" + p[1].slice(7) + ")", backgroundSize: "cover", backgroundPosition: "center" } }, [h("span", { text: p[0] })]);
      bt.onclick = function () { A.snap(); var sq = /square|building|logo|qr/.test(p[1]); var e = A.I(1.6, 0.9, sq ? 1.3 : 1.2, sq ? 1.3 : 1.85, p[1], { name: p[0] }); A.cur().els.push(e); A.setSel([e.id]); A.commit(); }; g.append(bt); });
    b.append(g, btn("Upload your own photo", function () { q("#upload").click(); }));
  }
  function paneKeys(b) { var g = h("div", { "class": "psx-keys" }); CAT.SHORTCUTS.forEach(function (s) { g.append(h("span", { "class": "kbd", text: s[0] }), h("span", { text: s[1] })); }); b.append(g); }

  // ============================================================================================ topbar toggles + rulers
  function topbar() {
    var bar = q(".topbar"), st = q("#status");
    [["psxBleed", "Trim edge"], ["psxRulers", "Rulers"], ["psxCenter", "Center lines"]].forEach(function (t) {
      var cb = h("input", { type: "checkbox", id: t[0] }); cb.onchange = function () { A.render(); rulers(); };
      bar.insertBefore(h("label", { "class": "hint" }, [cb, document.createTextNode(" " + t[1])]), st); });
    bar.insertBefore(btn("Print view", function () { window.open("postcard-studio.html?print=1", "_blank", "noopener"); }, { title: "Opens the front as the print renderer sees it" }), st);
  }
  function rulers() {
    var wrap = document.getElementById("cardwrap"); if (!wrap) return; qa(".psx-ruler", wrap).forEach(function (n) { n.remove(); });
    if (!isOn("psxRulers")) return; var z = q("#card").getBoundingClientRect().width / 550; if (!z) return;
    var tick = function (dir) { return "repeating-linear-gradient(" + dir + ",currentColor 0 1px,transparent 1px " + 25 * z + "px)"; };
    var top = h("div", { "class": "psx-ruler", style: { left: "0", top: "-18px", width: 550 * z + "px", height: "16px", backgroundImage: tick("90deg") + "," + tick("90deg"), backgroundSize: "100% 4px," + 100 * z + "px 9px", backgroundPosition: "0 100%,0 100%", backgroundRepeat: "no-repeat,repeat-x" } });
    var left = h("div", { "class": "psx-ruler", style: { top: "0", left: "-18px", height: 425 * z + "px", width: "16px", backgroundImage: tick("180deg") + "," + tick("180deg"), backgroundSize: "4px 100%,9px " + 100 * z + "px", backgroundPosition: "100% 0,100% 0", backgroundRepeat: "no-repeat,repeat-y" } });
    for (var i = 0; i <= 5; i++) top.append(h("span", { text: String(i), style: { left: i * 100 * z + 2 + "px", top: "0" } }));
    for (i = 0; i <= 4; i++) left.append(h("span", { text: String(i), style: { top: i * 100 * z + 2 + "px", left: "0" } }));
    wrap.append(top, left);
  }

  // ============================================================================================ inspector extras
  var T = {}, I = {}, S = {}, ARR = {};
  function inspectorExtras() {
    // ---- text
    var ts = h("div", { "class": "psx-sect", id: "psxText" });
    T.caseRow = h("div", { "class": "row" }, [h("span", { "class": "hint", text: "Case" })]);
    [["upper", "AA"], ["lower", "aa"], ["title", "Aa"], ["sentence", "Sentence"]].forEach(function (c) { var b = btn(c[1], function () { setCase(c[0]); }, { "aria-pressed": "false", title: c[0] + " case" }); b.dataset.case = c[0]; T.caseRow.append(b); });
    T.bius = h("div", { "class": "row" });
    [["italic", "I", "Italic (Cmd I)"], ["underline", "U", "Underline (Cmd U)"], ["line-through", "S", "Strikethrough"], ["bold", "B", "Bold (Cmd B)"]].forEach(function (x) {
      var b = btn(x[1], function () { toggleStyle(x[0]); }, { "aria-pressed": "false", title: x[2] }); b.dataset.st = x[0]; if (x[0] === "italic") b.style.fontStyle = "italic"; if (x[0] === "underline") b.style.textDecoration = "underline"; if (x[0] === "line-through") b.style.textDecoration = "line-through"; T.bius.append(b); });
    T.list = h("select", { "aria-label": "List" }, [["", "No list"], ["bullet", "Bullets"], ["number", "Numbers"], ["letter", "Letters"], ["dash", "Dashes"], ["circle", "Circles"]].map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
    T.list.onchange = function () { A.edit(function (e) { if (e.type === "text") { if (T.list.value) e.list = T.list.value; else delete e.list; } }); };
    T.bius.append(T.list);
    T.hl = h("div", { "class": "row" }, [h("span", { "class": "hint", text: "Highlight" })]);
    ["", "#FFED00", "#fde68a", "#bae6fd", "#bbf7d0", "#fbcfe8", "#e9d5ff"].forEach(function (c) { var s = h("button", { type: "button", "class": "sw", title: c ? "Highlight " + c : "No highlight", "aria-label": c ? "Highlight " + c : "No highlight", style: { background: c || "repeating-linear-gradient(45deg,#fff 0 3px,#ddd 3px 6px)" } });
      s.onclick = function () { A.edit(function (e) { if (e.type === "text") { if (c) e.hl = c; else delete e.hl; } }); }; T.hl.append(s); });
    T.fx = h("select", { "aria-label": "Effect" }, CAT.TEXT_FX.map(function (f) { return h("option", { value: f[0], text: "Effect: " + f[1] }); }));
    T.fx.onchange = function () { A.edit(function (e) { if (e.type === "text") { if (T.fx.value === "none") delete e.fx; else e.fx = T.fx.value; } }); };
    T.fxc = h("input", { type: "color", "aria-label": "Effect colour", value: "#FFED00" }); T.fxc.oninput = function () { A.liveEdit(function (e) { if (e.type === "text") e.fxc = T.fxc.value; }); };
    T.curve = h("input", { type: "range", min: "-100", max: "100", step: "1", value: "0", "aria-label": "Curve" });
    T.curve.oninput = function () { var v = +T.curve.value; A.liveEdit(function (e) { if (e.type === "text") { if (v) e.curve = v; else delete e.curve; } }); };
    T.ver = h("select", { "aria-label": "Versions: Jack's lines" }); T.ver.onchange = function () { var l = LINES[+T.ver.value]; if (l) setVersion(l); };
    T.verNote = h("span", { "class": "hint" });
    T.style = h("span", { "class": "hint" });
    ts.append(T.caseRow, T.bius, T.hl, h("div", { "class": "grid2" }, [T.fx, h("label", { "class": "f", text: "Effect colour" }, [T.fxc])]), h("label", { "class": "f", text: "Curve (one line)" }, [T.curve]),
      h("h2", { text: "Versions" }), h("div", { "class": "row" }, [btn("Previous", function () { stepVersion(-1); }), btn("Next version", function () { stepVersion(1); }, { "class": "primary" })]), T.ver, T.verNote,
      h("div", { "class": "row" }, [h("span", { "class": "hint", text: "Look" }), btn("Previous", function () { restyle(-1); }), btn("Next look", function () { restyle(1); })]), T.style);
    q("#textSect").append(ts);
    // ---- photo
    var is = h("div", { "class": "psx-sect", id: "psxImg" });
    I.filters = h("div", { "class": "psx-filters" }); I.key = "";
    I.adj = {}; var adjBox = h("div", { "class": "grid2" });
    CAT.ADJUST.forEach(function (a) { var r = h("input", { type: "range", min: String(a[2]), max: String(a[3]), step: String(a[4]), value: String(a[5]), "aria-label": a[1] });
      r.oninput = function () { var v = +r.value; A.liveEdit(function (e) { if (e.type === "img") { e.adj = Object.assign({}, e.adj); if (v === a[5]) delete e.adj[a[0]]; else e.adj[a[0]] = v; } }); };
      I.adj[a[0]] = r; adjBox.append(h("label", { "class": "f", text: a[1] }, [r])); });
    I.mask = h("select", { "aria-label": "Mask" }, CAT.MASKS.map(function (m) { return h("option", { value: m[0], text: "Shape: " + m[1] }); }));
    I.mask.onchange = function () { A.edit(function (e) { if (e.type === "img") { if (I.mask.value === "none") delete e.mask; else e.mask = I.mask.value; } }); };
    I.ovc = h("input", { type: "color", value: "#004AAD", "aria-label": "Tint colour" });
    I.ovo = h("input", { type: "range", min: "0", max: "0.9", step: "0.05", value: "0", "aria-label": "Tint amount" });
    var tint = function () { var c = I.ovc.value, o = +I.ovo.value; A.liveEdit(function (e) { if (e.type === "img") { if (o) { e.ovc = c; e.ovo = o; } else { delete e.ovc; delete e.ovo; } } }); };
    I.ovc.oninput = tint; I.ovo.oninput = tint;
    I.flipV = btn("Flip up-down", function () { A.edit(function (e) { if (e.type === "img") e.flipV = !e.flipV; }); }, { "aria-pressed": "false" });
    is.append(h("h2", { text: "Filters" }), I.filters, h("h2", { text: "Adjust" }), adjBox,
      h("div", { "class": "grid2" }, [I.mask, h("label", { "class": "f", text: "Tint" }, [I.ovc])]), h("label", { "class": "f", text: "Tint amount" }, [I.ovo]),
      h("div", { "class": "row" }, [I.flipV, btn("Fill the card", function () { A.edit(function (e) { if (e.type === "img") { Object.assign(e, { x: 0, y: 0, w: A.W, h: A.H, rot: 0, frame: "plain" }); var a = A.cur().els; a.splice(a.indexOf(e), 1); a.unshift(e); } }); }, { title: "Use as the background photo" }),
        btn("Reset photo", function () { A.edit(function (e) { if (e.type === "img") ["filter", "adj", "flipV", "mask", "ovc", "ovo", "ovm"].forEach(function (k) { delete e[k]; }); }); })]));
    q("#imgSect").append(is);
    // ---- shape
    var ss = h("div", { "class": "psx-sect", id: "psxShape" });
    S.flipX = btn("Flip across", function () { A.edit(function (e) { if (e.type === "shape") e.flipX = !e.flipX; }); }, { "aria-pressed": "false" });
    S.flipY = btn("Flip up-down", function () { A.edit(function (e) { if (e.type === "shape") e.flipY = !e.flipY; }); }, { "aria-pressed": "false" });
    S.shadow = btn("Shadow", function () { A.edit(function (e) { if (e.type === "shape") e.sshadow = !e.sshadow; }); }, { "aria-pressed": "false" });
    ss.append(h("div", { "class": "row" }, [S.flipX, S.flipY, S.shadow, btn("More elements", function () { showPane("elements"); })]));
    q("#shapeSect").append(ss);
    // ---- arrange (any selection)
    var as = h("div", { "class": "row", id: "psxArr" });
    ARR.group = btn("Group", groupSel, { title: "Cmd G" }); ARR.ungroup = btn("Ungroup", ungroupSel, { title: "Shift Cmd G" });
    as.append(ARR.group, ARR.ungroup, btn("Center on card", function () { var ss2 = A.sels().filter(function (e) { return !e.locked; }); if (!ss2.length) return; A.snap(); var u = A.union(ss2), dx = A.W / 2 - (u.x + u.w / 2), dy = A.H / 2 - (u.y + u.h / 2);
      ss2.forEach(function (e) { e.x = +(e.x + dx).toFixed(3); e.y = +(e.y + dy).toFixed(3); }); A.commit(); }),
      btn("Same width", function () { matchSize("w"); }, { title: "Match the first picked item's width" }), btn("Same height", function () { matchSize("h"); }, { title: "Match the first picked item's height" }));
    var lastSect = qa("#insp > .sect"); lastSect[lastSect.length - 1].append(as);
  }
  function matchSize(k) { var ss = A.sels().filter(function (e) { return !e.locked; }); if (ss.length < 2) return; A.snap(); ss.slice(1).forEach(function (e) { if (k === "w" || e.type !== "text") e[k] = ss[0][k]; }); A.commit(); }
  function setCase(c) {
    if (c === "upper") { A.edit(function (e) { if (e.type === "text") { e.upper = !e.upper; delete e.tcase; } }); return; }
    if (c === "sentence") { A.edit(function (e) { if (e.type === "text") { e.upper = false; delete e.tcase; e.text = e.text.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w|\n\s*\w)/g, function (m) { return m.toUpperCase(); }).replace(/\{(\w+)\}/g, function (m) { return m.toLowerCase(); }); } }); return; }
    A.edit(function (e) { if (e.type === "text") { e.upper = false; if (e.tcase === c) delete e.tcase; else e.tcase = c; } });
  }
  function toggleStyle(s) {
    A.edit(function (e) { if (e.type !== "text") return;
      if (s === "italic") e.italic = !e.italic; else if (s === "bold") e.weight = e.weight >= 700 ? 400 : 700; else if (e.tdeco === s) delete e.tdeco; else e.tdeco = s; });
  }
  function candidates(e) { var role = e.vrole || e.name, same = LINES.filter(function (l) { return l.role === role; }); return same.length > 1 ? same : LINES; }
  function stepVersion(dir) { var e = A.sels()[0]; if (!e || e.type !== "text" || !LINES.length) return; var c = candidates(e), i = -1;
    c.forEach(function (l, j) { if (l.text === e.text) i = j; }); setVersion(c[(i + dir + c.length) % c.length]); }
  function setVersion(l) { A.edit(function (e) { if (e.type === "text") { if (!e.vrole) e.vrole = l.role; e.text = l.text; } }); }
  var LOOKS = CAT.TEXT_PRESETS.filter(function (p) { return p.text.indexOf("\n") < 0; });
  function restyle(dir) { var e = A.sels()[0]; if (!e || e.type !== "text") return; var i = restyleAt[e.id] == null ? (dir > 0 ? -1 : 0) : restyleAt[e.id];
    i = (i + dir + LOOKS.length) % LOOKS.length; restyleAt[e.id] = i; var p = LOOKS[i].props;
    A.edit(function (t) { if (t.type !== "text") return; ["font", "weight", "ls", "upper", "italic", "fx", "fxc", "bg", "hl", "tdeco", "curve"].forEach(function (k) { if (p[k] != null) t[k] = p[k]; else delete t[k]; });
      if (!t.bg) t.bg = ""; if (p.color) t.color = p.color; t.upper = !!p.upper; });
    T.style.textContent = "Look " + (i + 1) + " of " + LOOKS.length + ": " + LOOKS[i].name; }

  X.after = function () {
    if (!A || A.PRINT) return;
    var ss = A.sels(), e = ss.length === 1 ? ss[0] : null;
    if (ARR.group) { ARR.group.disabled = ss.length < 2; ARR.ungroup.disabled = !ss.some(function (x) { return x.group; }); }
    if (e && e.type === "shape" && /^i-/.test(e.kind)) { var ks = q("#kindSel"); if (!qa("option", ks).some(function (o) { return o.value === e.kind; })) ks.append(h("option", { value: e.kind, text: e.name || e.kind })); ks.value = e.kind; }
    if (e && e.type === "text") syncText(e); else if (e && e.type === "img") syncImg(e); else if (e && e.type === "shape") syncShape(e);
    rulers();
  };
  function press(b, on) { b.setAttribute("aria-pressed", String(!!on)); }
  var verFor = "";
  function syncText(e) {
    qa("button", T.caseRow).forEach(function (b) { press(b, b.dataset.case === "upper" ? e.upper : e.tcase === b.dataset.case); });
    qa("button", T.bius).forEach(function (b) { var s = b.dataset.st; press(b, s === "italic" ? e.italic : s === "bold" ? e.weight >= 700 : e.tdeco === s); });
    T.list.value = e.list || ""; T.fx.value = FX_BY[e.fx] ? e.fx : "none"; if (okC(e.fxc) && /^#[0-9a-f]{6}$/i.test(e.fxc)) T.fxc.value = e.fxc; T.curve.value = String(clamp(e.curve, -100, 100, 0));
    var key = e.id + "|" + (e.vrole || e.name);
    if (verFor !== key) { verFor = key; T.ver.innerHTML = ""; T.ver.append(h("option", { value: "", text: "Pick one of Jack's lines..." }));
      var c = candidates(e), groups = {}; LINES.forEach(function (l, i) { if (c.indexOf(l) >= 0) (groups[l.role] = groups[l.role] || []).push([l, i]); });
      Object.keys(groups).forEach(function (g) { var og = h("optgroup", { label: g }); groups[g].forEach(function (p) { og.append(h("option", { value: String(p[1]), text: p[0].text.replace(/\n/g, " / ").slice(0, 90) })); }); T.ver.append(og); });
      T.verNote.textContent = c.length + " versions" + (c === LINES ? " (all of Jack's lines)" : " for \"" + (e.vrole || e.name) + "\"") + ". Words come only from the starting designs."; }
    var idx = -1; LINES.forEach(function (l, i) { if (l.text === e.text) idx = i; }); T.ver.value = idx >= 0 ? String(idx) : "";
  }
  function syncImg(e) {
    var key = e.id + "|" + String(e.src).slice(0, 80) + "|" + String(e.src).length;
    if (I.key !== key) { I.key = key; I.filters.innerHTML = "";
      CAT.FILTERS.forEach(function (f) { var b = h("button", { type: "button", title: f[1] }); b.dataset.f = f[0];
        var im = h("img", { alt: "", src: /^studio\//.test(e.src) ? "postcard-studio-" + e.src.slice(7) : e.src }); im.style.filter = f[2]; b.append(im, h("span", { text: f[1] }));
        b.onclick = function () { A.edit(function (t) { if (t.type === "img") { if (f[0] === "none") delete t.filter; else t.filter = f[0]; } }); }; I.filters.append(b); }); }
    qa("button", I.filters).forEach(function (b) { b.classList.toggle("on", (e.filter || "none") === b.dataset.f); });
    CAT.ADJUST.forEach(function (a) { I.adj[a[0]].value = String(e.adj && e.adj[a[0]] != null ? e.adj[a[0]] : a[5]); });
    I.mask.value = e.mask || "none"; I.ovo.value = String(e.ovo || 0); if (okC(e.ovc) && /^#[0-9a-f]{6}$/i.test(e.ovc)) I.ovc.value = e.ovc; press(I.flipV, e.flipV);
  }
  function syncShape(e) { press(S.flipX, e.flipX); press(S.flipY, e.flipY); press(S.shadow, e.sshadow); }

  // ============================================================================================ groups + keyboard
  function groupSel() { var ss = A.sels().filter(function (e) { return !e.mail; }); if (ss.length < 2) return; A.snap(); var g = "g" + ss[0].id; ss.forEach(function (e) { e.group = g; }); A.commit(); status("Grouped " + ss.length + " items"); }
  function ungroupSel() { var ss = A.sels(); if (!ss.some(function (e) { return e.group; })) return; A.snap(); ss.forEach(function (e) { delete e.group; }); A.commit(); status("Ungrouped"); }
  function groupPick() {
    // clicking one member of a group picks the whole group (the page then moves them together)
    q("#card").addEventListener("pointerdown", function (ev) {
      var n = ev.target.closest && ev.target.closest(".el"); if (!n || ev.shiftKey) return;
      var e = A.byId(n.dataset.id); if (!e || !e.group) return;
      var ids = A.cur().els.filter(function (x) { return x.group === e.group && !x.hidden; }).map(function (x) { return x.id; });
      if (!A.sels().some(function (x) { return x.id === e.id; }) || A.sels().length < ids.length) A.setSel(ids);
    }, true);
  }
  function keys() {
    document.addEventListener("keydown", function (ev) {
      var a = document.activeElement; if (a && (a.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(a.tagName))) return;
      var mod = ev.metaKey || ev.ctrlKey, code = ev.code, ss = A.sels().filter(function (e) { return !e.locked; });
      var ed = function (fn) { ev.preventDefault(); if (ss.length) A.edit(fn); };
      if (mod && !ev.altKey && code === "KeyG") { ev.preventDefault(); if (ev.shiftKey) ungroupSel(); else groupSel(); return; }
      if (mod && ev.shiftKey && (code === "BracketRight" || code === "BracketLeft")) { ev.preventDefault(); q(code === "BracketRight" ? "#front2" : "#back2").click(); return; }
      if (mod && ev.altKey && code === "KeyC") { ev.preventDefault(); q("#copyStyle").click(); return; }
      if (mod && ev.altKey && code === "KeyV") { ev.preventDefault(); q("#pasteStyle").click(); return; }
      if (mod && !ev.shiftKey && code === "KeyB") return ed(function (e) { if (e.type === "text") e.weight = e.weight >= 700 ? 400 : 700; });
      if (mod && !ev.shiftKey && code === "KeyI") return ed(function (e) { if (e.type === "text") e.italic = !e.italic; });
      if (mod && !ev.shiftKey && code === "KeyU") return ed(function (e) { if (e.type === "text") { if (e.tdeco === "underline") delete e.tdeco; else e.tdeco = "underline"; } });
      if (mod && ev.shiftKey && code === "KeyK") return ed(function (e) { if (e.type === "text") e.upper = !e.upper; });
      if (ev.altKey && ev.shiftKey && !mod) {
        var al = { KeyL: "left", KeyC: "center", KeyR: "right" }[code]; if (al) return ed(function (e) { if (e.type === "text") e.align = al; });
        if (code === "KeyH") return ed(function (e) { if (e.type === "img") e.flip = !e.flip; else if (e.type === "shape") e.flipX = !e.flipX; });
        if (code === "KeyV") return ed(function (e) { if (e.type === "img") e.flipV = !e.flipV; else if (e.type === "shape") e.flipY = !e.flipY; });
        if (code === "KeyK") { ev.preventDefault(); q("#lockBtn").click(); return; }
      }
      if (mod || ev.altKey) return;
      if (ev.key === "Tab") { ev.preventDefault(); var els = A.cur().els.filter(function (e) { return !e.hidden && !e.locked; }); if (!els.length) return; var cur = A.sels()[0], i = cur ? els.indexOf(cur) : -1;
        A.setSel([els[(i + (ev.shiftKey ? -1 : 1) + els.length) % els.length].id]); A.render(); return; }
      if (ev.key === "?") { showPane(openPane === "keys" ? "" : "keys"); return; }
      if (ev.key === "Escape" && openPane) { showPane(""); return; }
      if (ev.key === "=" || ev.key === "+") { A.zoomBy(1.25); return; }
      if (ev.key === "-" || ev.key === "_") { A.zoomBy(0.8); return; }
      if (ev.key === "0") { A.zoomBy(0); return; }
      var add = { t: function () { q("#addText").click(); }, r: function () { q('[data-shape="box"]').click(); }, c: function () { q('[data-shape="circle"]').click(); }, l: function () { q('[data-shape="line"]').click(); } }[ev.key];
      if (add && !ev.shiftKey) { ev.preventDefault(); add(); }
    });
  }
})();
