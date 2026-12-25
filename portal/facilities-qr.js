/* Facilities postcard QR (1813). twohourmaids.com/facilities?c=CODE: count the scan, show a short form. No libraries. */
(function () {
  var API = "https://isbhlmihbibdnajvicrj.supabase.co/functions/v1/postcard-scan";
  var PHONE = "(763) 230-6795", TEL = "+17632306795";
  var box = document.getElementById("fac-qr");
  if (!box || box.getAttribute("data-on")) return;
  box.setAttribute("data-on", "1");
  var raw = "";
  try { raw = new URLSearchParams(location.search).get("c") || ""; } catch (e) {}
  var code = raw.toUpperCase().replace(/[^A-Z2-9]/g, "");
  if (code.length !== 6) code = "";
  function send(o) {
    try {
      return fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(o), keepalive: true }).catch(function () {});
    } catch (e) { return Promise.resolve(); }
  }
  if (code) {
    var k = "fqr_" + code, seen = false;
    try { seen = sessionStorage.getItem(k) === "1"; sessionStorage.setItem(k, "1"); } catch (e) {}
    if (!seen) send({ code: code, event: "scan" });
  }
  // A postcard scan sees the form first.
  var main = document.getElementById("main");
  if (code && main) {
    main.insertBefore(box, main.firstChild);
    // Book now keeps the card code.
    [].forEach.call(document.querySelectorAll('a[href$="/walkthrough#book"]'), function (a) { a.href = "#fac-qr"; });
  }
  var css = "#fac-qr{max-width:520px;margin:16px auto;padding:16px;border:1px solid #d6dce5;border-radius:12px;background:#fff;color:#10151e}" +
    "#fac-qr h2{font-size:22px;margin:0 0 10px}#fac-qr label{display:block;margin:0 0 10px;font-weight:600}" +
    "#fac-qr input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px;border:1px solid #b8c1ce;border-radius:8px;font:inherit}" +
    "#fac-qr .ck{display:flex;gap:8px;font-weight:400;margin:12px 0 0}#fac-qr .ck input{width:auto;margin:0}" +
    "#fac-qr button{min-height:44px;padding:0 13px;border:1px solid #b8c1ce;border-radius:22px;background:#fff;color:#10151e;font:inherit;cursor:pointer}" +
    "#fac-qr .d{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 12px}#fac-qr [aria-pressed=true],#fac-qr .go{background:#004aad;color:#fff}" +
    "#fac-qr .go{width:100%;font-weight:700}#fac-qr .err{color:#a11}body.fq .mbar,body.fq .fb-book{display:none!important}";
  var st = document.createElement("style");
  st.textContent = css;
  document.head.appendChild(st);
  box.innerHTML =
    '<h2>Book a walk-through</h2><form novalidate><div class="d" role="group" aria-label="Best day"></div>' +
    '<label>Your name<input name="name" maxlength="80" autocomplete="name"></label>' +
    '<label>Phone<input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>' +
    '<p class="err" hidden></p><button class="go">Book my walk-through</button>' +
    '<label class="ck"><input name="stop" type="checkbox">Please stop mailing us</label></form>' +
    '<p>We call you to set the time. Or call <a href="tel:' + TEL + '">' + PHONE + '</a>.</p>';
  // Floating Book now buttons covered the send button.
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { document.body.classList.toggle("fq", e.pop().isIntersecting); }).observe(box);
  var day = "any day", row = box.querySelector(".d"), t = new Date();
  function chip(label, value) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    b.setAttribute("aria-pressed", String(value === day));
    b.onclick = function () { day = value; [].forEach.call(row.children, function (x) { x.setAttribute("aria-pressed", String(x === b)); }); };
    row.appendChild(b);
  }
  chip("Any day", day);
  while (row.children.length < 6) {
    t.setDate(t.getDate() + 1);
    var md = t.getMonth() + 1 + "/" + t.getDate();
    if (t.getDay() % 6 && md !== "12/25" && md !== "1/1") chip(t.toLocaleDateString("en-US", { weekday: "short" }) + " " + md, t.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }));
  }
  var f = box.querySelector("form"), err = box.querySelector(".err");
  f.addEventListener("submit", function (e) {
    e.preventDefault();
    var v = function (n) { return (f.elements[n].value || "").trim(); };
    var stop = f.elements.stop.checked, phone = v("phone");
    if (phone.replace(/\D/g, "").length < 10 && !(stop && !phone)) {
      err.textContent = "Please add your phone number.";
      err.hidden = false;
      return;
    }
    var o = { event: "form", name: v("name"), phone: phone, stop_mail: stop };
    if (phone) o.need = "a walkthrough, " + day;
    if (code) o.code = code;
    f.querySelector(".go").disabled = true;
    send(o).then(function (r) { return r ? r.json().catch(function () { return null; }) : null; }).then(function (j) {
      if (!j || j.filed === false) { // not filed: say so
        err.textContent = "That did not go through. Please call " + PHONE + ".";
        err.hidden = false;
        f.querySelector(".go").disabled = false;
        return;
      }
      var p = document.createElement("p");
      p.textContent = stop && !phone ? "Thanks. We will stop mailing you." : "Thank you! We will call you to set the time.";
      box.replaceChildren(p);
    });
  });
})();
