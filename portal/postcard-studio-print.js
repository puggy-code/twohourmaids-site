/* Postcard Studio: the Print file button (pipeline 15). Owner: Claude for Jack, 2026-12-22.
   Makes one two-page PDF (front, back) from the open design through the browser's own Print > Save as PDF. Words, shapes and codes that are
   drawn stay sharp because they go out as text and vectors, not as a picture of the screen; photos keep their own pixels.
     card   5.5 x 4.25 in, exactly the card. For our own copier, one card at a time. The daily mailing still prints from the Mac
            (bridge-os team/bos_postcard_vector.py), which fills in each address.
     shop   5.75 x 4.5 in: the same card with 1/8 in of extra color past every edge ("bleed"), what a print shop asks for. Nothing on the
            card moves, so the safe edge and the post office strip stay where they are.
   It never sends or orders anything. Interface: window.StudioPrintFile.init(api); the pure parts are exported for jest. */
(function (root) {
  "use strict";
  var W = 5.5, H = 4.25, BLEED = 0.125, IN = 100, EDGE = 0.02, MIN_DPI = 200;
  var TAGS = /\{(company|address|city|zip|price|date|street)\}/;

  // The same card with everything that touches an edge carried 1/8 in past it. Words never move. Turned, framed, rounded or see-through-edged
  // pieces are left alone: stretching those would change the design.
  function withBleed(card, bleed) {
    var b = bleed == null ? BLEED : bleed, out = JSON.parse(JSON.stringify(card));
    (out.els || []).forEach(function (e) {
      if (e.type === "text" || e.rot || e.mail) return;
      if (e.type === "img" && ((e.frame && e.frame !== "plain") || e.radius || e.bw)) return;
      if (e.type === "shape" && ["box", "wave", "line", "dots", "check", "stripe"].indexOf(e.kind) < 0) return;
      var x2 = e.x + e.w, y2 = e.y + e.h;
      var left = e.x <= EDGE, right = x2 >= W - EDGE, top = e.y <= EDGE, bottom = y2 >= H - EDGE;
      if (!left && !right && !top && !bottom) return;
      if (e.type === "shape" && e.kind === "line" && (top || bottom) && !left && !right) return; // a thicker line is a different line
      if (left) e.x = Math.min(e.x, -b);
      if (right) x2 = Math.max(x2, W + b);
      if (e.kind !== "line") { if (top) e.y = Math.min(e.y, -b); if (bottom) y2 = Math.max(y2, H + b); }
      e.w = x2 - e.x; e.h = y2 - e.y;
    });
    return out;
  }

  // Without the mailing block (their address and the gray stamp box), for cards a print shop makes and the Mac addresses later.
  function withoutAddress(card) {
    var out = JSON.parse(JSON.stringify(card));
    out.els = (out.els || []).filter(function (e) { return !(e.mail && (e.kind === "stampbox" || TAGS.test(e.text || ""))); });
    return out;
  }

  // Dots per inch a picture really gets on paper: its own pixels over the inches they are spread across.
  function photoDpi(px, py, w, h, zoom, contain) {
    if (!(px > 0 && py > 0 && w > 0 && h > 0)) return null;
    var perIn = contain ? Math.max(px / w, py / h) : Math.min(px / w, py / h);
    return Math.round(perIn / (zoom > 0 ? zoom : 1));
  }

  // Words that change per recipient: in one print file every card says the same thing.
  function mergeNames(card, addressToo) {
    return (card.els || []).filter(function (e) { return !e.hidden && (addressToo || !e.mail) && (TAGS.test(e.text || "") || TAGS.test(e.label || "")); })
      .map(function (e) { return e.name || "Text"; });
  }

  function pageCss(bleed) { return "@page{size:" + (W + 2 * bleed) + "in " + (H + 2 * bleed) + "in;margin:0}"; }

  function init(A) {
    var btn = document.getElementById("printFileBtn"), dlg = document.getElementById("printFileDlg");
    if (!btn || !dlg) return;
    var list = document.getElementById("pfProblems"), addr = document.getElementById("pfAddress"), go = document.getElementById("pfGo");
    function shop() { return dlg.querySelector('input[name="pfKind"]:checked').value === "shop"; }
    function prepared(side) {
      var c = A.card(side);
      if (!addr.checked) c = withoutAddress(c);
      return shop() ? withBleed(c) : c;
    }
    function problems() {
      var out = [];
      ["front", "back"].forEach(function (side) {
        var name = side === "front" ? "Front: " : "Back: ";
        A.problems(side).forEach(function (p) { if (p.lvl !== "ok") out.push({ lvl: p.lvl, msg: name + p.msg }); });
        A.draw(side, A.card(side)).querySelectorAll(".el.img:not(.ghost)").forEach(function (el) {
          var e = A.card(side).els.filter(function (x) { return x.id === el.dataset.id; })[0], im = el.querySelector("img.ph");
          if (!e || !im) return;
          var dpi = photoDpi(im.naturalWidth, im.naturalHeight, e.w, e.h, e.zoom, im.style.objectFit === "contain");
          if (dpi && dpi < MIN_DPI) out.push({ lvl: "warn", msg: name + '"' + e.name + '" has ' + dpi + " dots per inch and will print soft. Use a bigger photo or make it smaller." });
        });
        var m = mergeNames(A.card(side), addr.checked);
        if (m.length) out.push({ lvl: "warn", msg: name + m.join(", ") + (m.length > 1 ? " are" : " is") + " filled in from Preview as. Every card in this file will say the same thing." });
      });
      A.redraw();
      return out;
    }
    function refresh() {
      var p = problems(); list.innerHTML = "";
      (p.length ? p : [{ lvl: "ok", msg: "Ready to print." }]).forEach(function (o) {
        var r = document.createElement("div"), d = document.createElement("span"), t = document.createElement("span");
        r.className = "check"; d.className = "dot " + o.lvl; t.textContent = o.msg; r.append(d, t); list.append(r);
      });
    }
    function build() {
      var old = document.getElementById("psout"); if (old) old.remove();
      var bleed = shop() ? BLEED : 0, out = document.createElement("div"), css = document.createElement("style");
      out.id = "psout"; css.textContent = pageCss(bleed); out.append(css);
      ["front", "back"].forEach(function (side) {
        var c = prepared(side), page = document.createElement("div"), art = document.createElement("div");
        page.className = "pspage"; page.style.cssText = "width:" + (W + 2 * bleed) + "in;height:" + (H + 2 * bleed) + "in;background:" + (c.bg || "#fff");
        art.className = "psart"; art.innerHTML = A.draw(side, c).innerHTML; art.style.left = art.style.top = bleed + "in";
        art.querySelectorAll(".selbox,.guide,.safe,.zone,.gridov,.psx-bleed,.psx-cl,.ghost,svg.overlay").forEach(function (n) { n.remove(); });
        art.querySelectorAll(".psx-pat").forEach(function (n) { n.style.inset = -bleed * IN + "px"; });
        page.append(art); out.append(page);
      });
      A.redraw(); document.body.append(out);
      return out;
    }
    btn.onclick = function () { refresh(); dlg.showModal(); };
    dlg.querySelectorAll('input[name="pfKind"]').forEach(function (r) { r.onchange = function () { addr.checked = !shop(); refresh(); }; });
    addr.onchange = refresh;
    document.getElementById("pfClose").onclick = function () { dlg.close(); };
    go.onclick = function () {
      var out = build(); dlg.close();
      var pics = [].slice.call(out.querySelectorAll("img")).map(function (i) { return i.decode ? i.decode().catch(function () {}) : null; });
      Promise.all(pics.concat(document.fonts ? [document.fonts.ready] : [])).then(function () { window.print(); });
    };
    window.addEventListener("afterprint", function () { var o = document.getElementById("psout"); if (o) o.remove(); });
    api.build = build;
  }

  var api = { init: init, withBleed: withBleed, withoutAddress: withoutAddress, photoDpi: photoDpi, mergeNames: mergeNames, pageCss: pageCss, BLEED: BLEED };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.StudioPrintFile = api;
})(typeof self !== "undefined" ? self : this);
