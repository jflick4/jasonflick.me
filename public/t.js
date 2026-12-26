// Anonymous visit counter for the site and its games. Read by /api/pulse; added to the static games at build time by scripts/add-counter.mjs.
// Sends only: which page, first view this visit or not, seconds of active use, whether a game was really played, the referring site's name, phone or computer, and errors.
// No cookies, no ids, no names, and nothing from the address after ? or #.
(function () {
  if (window.__pulse || navigator.webdriver || navigator.globalPrivacyControl || !/(^|\.)jasonflick\.me$|\.vercel\.app$|^localhost$/.test(location.hostname)) return;
  window.__pulse = 1;
  var page = "", secs = 0, unsent = 0, taps = 0, played = false, errs = 0, lastInput = Date.now();
  var clean = function () { return location.pathname.replace(/\/index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, "") || "/"; };
  function send(o) {
    try {
      o.p = page;
      var body = JSON.stringify(o);
      if (!(navigator.sendBeacon && navigator.sendBeacon("/api/pulse", new Blob([body], { type: "application/json" })))) fetch("/api/pulse", { method: "POST", headers: { "content-type": "application/json" }, body: body, keepalive: true }).catch(function () {});
    } catch { /* counting never gets in the way */ }
  }
  function first(key) { try { if (sessionStorage.getItem(key)) return 0; sessionStorage.setItem(key, "1"); return 1; } catch { return 0; } }
  function flush() { if (unsent >= 1) { send({ k: "time", s: Math.min(3600, unsent) }); unsent = 0; } }
  function view() {
    if (page) flush();
    page = clean(); secs = unsent = taps = 0; played = false; lastInput = Date.now();
    var ref = "", isNew = first("pulse.visit");
    if (isNew) try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch { /* no referrer */ }
    send({ k: "view", n: isNew, f: first("pulse:" + page), r: ref, d: /iPad|Tablet/i.test(navigator.userAgent) ? "tablet" : /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "phone" : "computer" });
  }
  function input() { lastInput = Date.now(); taps++; }
  addEventListener("pointerdown", input, true); addEventListener("keydown", input, true);
  addEventListener("pointermove", function () { lastInput = Date.now(); }, { capture: true, passive: true });
  addEventListener("scroll", function () { lastInput = Date.now(); }, { capture: true, passive: true });
  setInterval(function () {
    if (clean() !== page) view();
    if (document.hidden || Date.now() - lastInput > 60000) return;
    secs++; unsent++;
    if (!played && secs >= 20 && taps >= 3) { played = true; send({ k: "play" }); }
  }, 1000);
  document.addEventListener("visibilitychange", function () { if (document.hidden) flush(); });
  addEventListener("pagehide", flush);
  addEventListener("click", function (e) { // which outside links people follow, such as a game hosted elsewhere: the site's name only
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (a && /^https?:$/.test(a.protocol) && a.hostname !== location.hostname) send({ k: "out", h: a.hostname });
  }, true);
  function err(m) { if (errs++ < 5) send({ k: "err", m: String(m || "error").replace(/\b(?:https?|blob|data):\S+/g, "url").slice(0, 120) }); }
  addEventListener("error", function (e) {
    var t = e.target;
    if (t && t !== window && t.tagName) { var u = t.src || t.href || ""; if (u) { try { u = new URL(u, location.href); if (!/^\/_vercel\//.test(u.pathname)) err("did not load: " + (u.host === location.host ? u.pathname : u.hostname)); } catch { /* unreadable address */ } } return; }
    if (e.message) err(e.message + (e.lineno ? " (line " + e.lineno + ")" : ""));
  }, true);
  addEventListener("unhandledrejection", function (e) { var r = e.reason; err("promise: " + ((r && r.message) || r)); });
  view();
})();
