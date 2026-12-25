/* Facilities postcard scan page (2750). twohourmaids.com/facilities?c=CODE: when the switch facilities_scan_page_on is ON and the code is a
   printed card, this draws that building's page into #fac-scan and hides the 1813 call-back form (#fac-qr, which still counts the scan
   for the Mac). Switch OFF or an unknown code: it does nothing and the page stays as it is. No libraries; visitor and server text is only
   ever set with textContent (no HTML strings). API: supabase/functions/facilities-card. */
(function () {
  var API = "https://isbhlmihbibdnajvicrj.supabase.co/functions/v1/facilities-card";
  var code = "";
  try { code = (new URLSearchParams(location.search).get("c") || "").toUpperCase().replace(/[^A-Z2-9]/g, ""); } catch (e) {}
  if (code.length !== 6) code = "";

  // The free entry form on /facilities/drawing (no card needed; a ?c= code puts the entry in that card's drawing).
  var rulesForm = document.getElementById("fac-drawing-form");
  if (rulesForm && !rulesForm.getAttribute("data-on")) {
    rulesForm.setAttribute("data-on", "1");
    var rmsg = rulesForm.querySelector(".fs-msg");
    rulesForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = rulesForm.querySelector("button"); btn.disabled = true;
      post({ action: "drawing", name: rulesForm.elements.name.value, email: rulesForm.elements.email.value, building: rulesForm.elements.building.value }).then(function (r) {
        btn.disabled = false;
        rmsg.hidden = false;
        rmsg.textContent = r && r.ok && r.message ? r.message : r && r.on === false ? "The drawing is not open yet." : (r && r.why) || "That did not go through. Please call (763) 230-6795.";
      });
    });
  }

  var root = document.getElementById("fac-scan");
  if (!root || root.getAttribute("data-on") || !code) return;
  root.setAttribute("data-on", "1");

  function post(o) {
    o.code = code;
    return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o) })
      .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
      .catch(function () { return { ok: false, why: "No connection. Please call (763) 230-6795." }; });
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    for (var k in (attrs || {})) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "on") for (var ev in attrs.on) n.addEventListener(ev, attrs.on[ev]);
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function field(label, name, type, extra) {
    var i = el("input", Object.assign({ name: name, type: type || "text", maxlength: "120" }, extra || {}));
    return el("label", {}, [label, i]);
  }
  function say(box, text, bad) { box.textContent = text; box.className = bad ? "fs-msg fs-bad" : "fs-msg"; box.hidden = false; }
  function logEv(ev) { post({ action: "event", event: ev }); }

  var css = "#fac-scan{max-width:720px;margin:0 auto;padding:16px;font:16px/1.45 system-ui,sans-serif;color:#10151e}" +
    "#fac-scan section{border:1px solid #d6dce5;border-radius:12px;background:#fff;padding:16px;margin:0 0 14px}" +
    "#fac-scan h2{font-size:20px;margin:0 0 8px;color:#0a2f51}#fac-scan h1{font-size:24px;margin:0 0 6px;color:#0a2f51}" +
    "#fac-scan .fs-price{font-size:30px;font-weight:800;color:#004aad;margin:4px 0}#fac-scan .fs-small{font-size:13px;color:#5b6573}" +
    "#fac-scan img.fs-draw{display:block;max-width:100%;height:auto;margin:10px 0;border-radius:8px}" +
    "#fac-scan label{display:block;margin:0 0 10px;font-weight:600}#fac-scan input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px;border:1px solid #b8c1ce;border-radius:8px;font:inherit}" +
    "#fac-scan button{min-height:44px;border:0;border-radius:10px;background:#004aad;color:#fff;font:inherit;font-weight:700;cursor:pointer;padding:0 16px}" +
    "#fac-scan .fs-go{width:100%;margin-top:4px}#fac-scan .fs-chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}" +
    "#fac-scan .fs-chips button{background:#eef3fa;color:#0a2f51;border:1px solid #b8c1ce}#fac-scan .fs-chips button[aria-pressed=true]{background:#004aad;color:#fff;border-color:#004aad}" +
    "#fac-scan .fs-msg{font-weight:600;color:#0e7490;margin:8px 0 0}#fac-scan .fs-bad{color:#a11}#fac-scan ul{margin:0;padding-left:20px}" +
    "#fac-scan .fs-video{position:relative;padding-top:56.25%;background:#0a2f51;border-radius:8px;overflow:hidden}#fac-scan .fs-video>*{position:absolute;inset:0;width:100%;height:100%;border:0}" +
    "#fac-scan .fs-soon{background:#0a2f51;border-radius:8px;color:#fff;font-weight:700;text-align:center;padding:28px 16px}" +
    "#fac-scan .fs-fine{font-size:12px;color:#5b6573}#fac-scan a{color:#004aad}";

  post({ action: "card" }).then(function (r) {
    var c = r && r.card;
    if (!c || !c.on) return; // switch OFF or not a printed card: leave the page alone
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    var form = document.getElementById("fac-qr"); if (form) form.hidden = true;
    var S = function (title, kids, id) { return el("section", id ? { id: id } : {}, [title ? el("h2", { text: title }) : null].concat(kids)); };

    // 1. Hello, their building, its drawing
    var hello = S(null, [el("h1", { text: c.hello }), c.drawing_url ? el("img", { class: "fs-draw", src: c.drawing_url, alt: "Drawing of your building", loading: "lazy" }) : null]);

    // 2. The price (only a real, printed price), else the walk-through line
    var price = c.price
      ? S("Your price", [el("div", { class: "fs-price", text: c.price.per_visit + " per visit" }), el("p", { text: "Supplies included." + (c.price.monthly ? " About " + c.price.monthly + " a month" + (c.price.frequency ? ", " + c.price.frequency : "") + "." : "") }),
          c.price.scope ? el("p", { class: "fs-small", text: "Priced for: " + c.price.scope + ". " + c.price_note }) : el("p", { class: "fs-small", text: c.price_note })])
      : S("Your price", [el("p", { text: c.price_note })]);

    // 3. A video, only when one is set (Jack 2026-12-25: no "coming soon" box)
    var v = c.video_url, player;
    if (v && /youtube\.com\/embed\/|player\.vimeo\.com\//.test(v)) player = el("iframe", { src: v, title: "Jack's 90-second video", allow: "fullscreen; picture-in-picture", loading: "lazy" });
    else if (v) player = el("video", { src: v, controls: "", preload: "none", playsinline: "", on: { play: function () { logEv("video"); } } });
    else player = null;
    var video = player ? S("90 seconds with Jack, the owner", [el("div", { class: "fs-video" }, [player])]) : document.createTextNode("");

    // 4. Why buildings switch (Jack's kept lines, 2026-11-30)
    var why = S("Why buildings switch to us", [el("ul", {}, [
      "Every cleaner is our own W-2 employee. No subcontractors.", "A photo report on your phone after every visit.", "Every visit follows our room-by-room checklist.",
      "Insured and background-checked, every cleaner, every visit.", "On-call backup within 48 hours whenever your own person is out.", "One monthly bill per building.",
    ].map(function (t) { return el("li", { text: t }); }))]);

    // 5. Book a walk-through: in person or by video, a day, a time
    var mode = "in_person", at = "", wmsg = el("p", { class: "fs-msg", hidden: "" });
    var modes = el("div", { class: "fs-chips" });
    [["in_person", "In person"], ["video", "By video (15 min)"]].forEach(function (m) {
      modes.appendChild(el("button", { type: "button", "aria-pressed": String(m[0] === mode), text: m[1], on: { click: function (e) {
        mode = m[0]; Array.prototype.forEach.call(modes.children, function (b) { b.setAttribute("aria-pressed", String(b === e.currentTarget)); });
      } } }));
    });
    var dayRow = el("div", { class: "fs-chips" }), timeRow = el("div", { class: "fs-chips" });
    var wf = el("form", { novalidate: "" }, [field("Name", "name"), field("Phone", "phone", "tel", { autocomplete: "tel" }), field("Email", "email", "email", { autocomplete: "email" }),
      field("Building or business", "building", "text", { value: c.company || "" }), wmsg, el("button", { class: "fs-go", type: "submit", text: "Request this walk-through" })]);
    post({ action: "slots" }).then(function (s) {
      (s && s.days || []).forEach(function (d) {
        if (!d.slots.length) return;
        dayRow.appendChild(el("button", { type: "button", "aria-pressed": "false", text: d.label, on: { click: function (e) {
          Array.prototype.forEach.call(dayRow.children, function (b) { b.setAttribute("aria-pressed", String(b === e.currentTarget)); });
          timeRow.replaceChildren(); at = "";
          d.slots.forEach(function (t) {
            timeRow.appendChild(el("button", { type: "button", "aria-pressed": "false", text: t.label, on: { click: function (ev) {
              at = t.at; Array.prototype.forEach.call(timeRow.children, function (b) { b.setAttribute("aria-pressed", String(b === ev.currentTarget)); });
            } } }));
          });
        } } }));
      });
    });
    wf.addEventListener("submit", function (e) {
      e.preventDefault();
      var g = function (n) { return (wf.elements[n].value || "").trim(); };
      if (!at) return say(wmsg, "Pick a day and a time.", true);
      if (!g("phone") && !g("email")) return say(wmsg, "Add a phone number or an email so we can confirm.", true);
      wf.querySelector("button[type=submit]").disabled = true;
      post({ action: "walkthrough", mode: mode, at: at, name: g("name"), phone: g("phone"), email: g("email"), building: g("building") }).then(function (r) {
        if (!r.ok) { wf.querySelector("button[type=submit]").disabled = false; return say(wmsg, r.why || "That did not go through. Please call (763) 230-6795.", true); }
        say(wmsg, r.message + (r.drawing ? " " + r.drawing : ""));
      });
    });
    var walk = S("Book your walk-through", [el("p", { text: "15 minutes. We photograph what we'll detail and give you your price in writing. Too busy? Pick video." }),
      modes, el("p", { class: "fs-small", text: "Pick a day, then a time (Central). We confirm the same business day." }), dayRow, timeRow, wf,
      c.drawing.open ? el("p", { class: "fs-small", text: "Booking a walk-through also enters you in this week's ticket drawing.*" }) : null]);

    // 6. Email me the owner packet
    var pmsg = el("p", { class: "fs-msg", hidden: "" });
    var pf = el("form", { novalidate: "" }, [field("Your name", "name"), field("Email to send it to", "email", "email"), pmsg, el("button", { class: "fs-go", type: "submit", text: "Email me the owner packet" })]);
    pf.addEventListener("submit", function (e) {
      e.preventDefault();
      pf.querySelector("button").disabled = true;
      post({ action: "packet", name: pf.elements.name.value, email: pf.elements.email.value }).then(function (r) {
        pf.querySelector("button").disabled = false;
        say(pmsg, r.ok ? r.message : (r.why || "That did not go through."), !r.ok);
      });
    });
    var packet = S("Not your call? Send it to your owner", [el("p", { text: "One PDF: your price, the 90-day detail, our insurance certificate, workers' comp, W-9 and a sample photo report." }), pf]);

    // 7. A sample Property Elevation Plan
    var plan = el("details", { on: { toggle: function () { if (plan.open) logEv("plan"); } } }, [el("summary", { text: "See a sample Property Elevation Plan for a building like yours" }),
      el("ul", {}, [["Lobby", "baseboards and corners, scuffs on walls, entry mat edges"], ["Restrooms", "grout lines, behind fixtures, vent covers, partition tops"],
        ["Halls and stairs", "handrails, stair nosings, light fixtures, door frames"], ["Break room", "inside microwave and fridge, cabinet fronts, behind appliances"],
        ["Offices", "blinds, high dusting, chair bases, switch plates"]].map(function (p) { return el("li", { text: p[0] + ": " + p[1] }); })),
      el("p", { class: "fs-small", text: "Your real plan is photographed item by item at the walk-through, then detailed in your first 90 days at no extra charge.*" })]);
    var planBox = S("Your whole property detailed in your first 90 days. No extra charge.*", [el("p", { text: "You pay only your regular per-visit price. Every item on your plan gets a before and an after photo." }), plan]);

    // 8. The drawing (free entry; no purchase necessary)
    var drawing = null;
    if (c.drawing.on) {
      var dmsg = el("p", { class: "fs-msg", hidden: "" });
      var df = el("form", { novalidate: "" }, [field("Name", "name"), field("Email", "email", "email"), field("Building or business", "building", "text", { value: c.company || "" }), dmsg,
        el("button", { class: "fs-go", type: "submit", text: "Enter the drawing" })]);
      df.addEventListener("submit", function (e) {
        e.preventDefault();
        df.querySelector("button").disabled = true;
        post({ action: "drawing", name: df.elements.name.value, email: df.elements.email.value, building: df.elements.building.value }).then(function (r) {
          df.querySelector("button").disabled = false;
          say(dmsg, r.ok ? r.message : (r.why || "That did not go through."), !r.ok);
        });
      });
      drawing = S("This week's ticket drawing*", [el("p", { text: c.drawing.open ? "Timberwolves or holiday-show tickets. Enter free by " + c.drawing.closes_label + ". No purchase necessary." : "This drawing is closed. Watch your mail for the next one." }),
        c.drawing.open ? df : null, el("p", { class: "fs-small" }, [el("a", { href: "/facilities/drawing", text: "Official rules" })])]);
    }

    // 9. Already have a cleaner? Save our backup number
    var vcard = "BEGIN:VCARD\nVERSION:3.0\nFN:Facilities by Two Hour Maids (backup cleaning)\nORG:Facilities by Two Hour Maids\nTEL;TYPE=WORK,VOICE:" + c.backup.tel + "\nURL:https://twohourmaids.com/facilities\nEND:VCARD\n";
    var backup = S("Already have a cleaner? Keep them.", [el("p", { text: "Save our backup number for the day they don't show: " + c.backup.display + ". Backup cleaning within 48 hours." }),
      el("p", {}, [el("a", { href: "tel:" + c.backup.tel, text: "Call " + c.backup.display }), " · ",
        el("a", { href: "data:text/vcard;charset=utf-8," + encodeURIComponent(vcard), download: "two-hour-maids-backup.vcf", text: "Save to contacts", on: { click: function () { logEv("backup"); } } })])]);

    var fine = el("p", { class: "fs-fine" }, ["*90-day detail: during your first 90 days on a cleaning plan we detail every item on your Property Elevation Plan at no charge; you pay only your regular per-visit price. You start month to month; after the 90 days you choose to stay month to month or pick a 12-month agreement (",
      el("a", { href: "/facilities/guarantee", text: "terms" }), "). Coffee: a $5 gift card after your walk-through is completed. Drawing: no purchase necessary; enter within 7 days of the date on your card (",
      el("a", { href: "/facilities/drawing", text: "official rules" }), "). Rewards: ", el("a", { href: "/facilities/rewards", text: "rewards terms" }), "."]);

    root.replaceChildren(hello, price, video, planBox, walk, packet, why, drawing || document.createTextNode(""), backup, fine);
  });
})();
