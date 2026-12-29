// Anonymous visit counter for the site and its games. Read by /api/pulse; added to the static games at build time by scripts/add-counter.mjs.
// Sends only: which page, first view this visit or not, seconds of active use, whether a game was really played, the referring site's name, phone or computer, and errors.
// No cookies, no ids, no names, and nothing from the address after ? or #.
// First-time or returning: the browser keeps the day it last played each game (localStorage "pulse.played") and sends only "first time", "back on a new day" or neither.
(function () {
  if (window.__pulse || navigator.webdriver || navigator.globalPrivacyControl || !/(^|\.)jasonflick\.me$|\.vercel\.app$|^localhost$/.test(location.hostname)) return;
  window.__pulse = 1;
  var page = "", secs = 0, unsent = 0, taps = 0, played = false, errs = 0, lastInput = Date.now();
  var SITE = /^\/($|(about|press|now|contact|wonder|experiment|all-of-it|simulation-clock)(\/|$))/; // pages of the site itself; the rest are games
  var clean = function () { return location.pathname.replace(/\/index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, "") || "/"; };
  function send(o) {
    try {
      o.p = page;
      var body = JSON.stringify(o);
      if (!(navigator.sendBeacon && navigator.sendBeacon("/api/pulse", new Blob([body], { type: "application/json" })))) fetch("/api/pulse", { method: "POST", headers: { "content-type": "application/json" }, body: body, keepalive: true }).catch(function () {});
    } catch { /* counting never gets in the way */ }
  }
  function first(key) { try { if (sessionStorage.getItem(key)) return 0; sessionStorage.setItem(key, "1"); return 1; } catch { return 0; } }
  // 1 = never played before in this browser, 2 = played on an earlier day, 0 = already counted today or can't tell. `all` is the same for the games as a group.
  function player() {
    var o = { w: 0, a: 0 };
    try {
      var day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(Date.now());
      var seen = JSON.parse(localStorage.getItem("pulse.played") || "{}") || {}, kind = function (k) { return !seen[k] ? 1 : seen[k] === day ? 0 : 2; };
      var w = kind(page), a = kind("all");
      seen[page] = seen.all = day; localStorage.setItem("pulse.played", JSON.stringify(seen));
      o.w = w; o.a = a;                                                  // only once it is saved, so a browser that keeps nothing isn't "new" every time
    } catch { /* storage is off */ }
    return o;
  }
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
    if (!played && secs >= 20 && taps >= 3) { played = true; var o = { k: "play" }; if (!SITE.test(page)) { var who = player(); o.w = who.w; o.a = who.a; } send(o); }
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
