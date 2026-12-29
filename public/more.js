// "More games" at the end of a game: two others on this site, shown under the final score. Added to the static games at build time by scripts/add-counter.mjs.
// First slot: the most played game this week (from /api/pulse?top=1). Second slot: one of the rest, in rotation, so quiet games get a turn. Games this browser hasn't played go first.
// It never shows during play or between the rounds of a live match. A new game needs a line in GAMES, a picture in public/images/more/ and, to show the strip itself, a rule in ENDS.
(function () {
  var GAMES = {
    "/hostile-takeover": ["Hostile Takeover", "Interns, lawyers and a chairman. One wobbly office brawl."],
    "/parking-lot-fc": ["Parking Lot FC", "Street soccer after dark, played with cars."],
    "/upwords": ["Word Clash", "Stack letters on letters, against the computer or a friend."],
    "/midnight-lot": ["Midnight Lot", "One noodle cart. Build a whole night market."],
    "/window-watch": ["Window Watch", "Find twelve red jackets before midnight."],
    "/pixel-cloud": ["Pixel Cloud Golf", "Hit a shot and the painting flies apart."]
  };
  var $ = function (q) { return document.querySelector(q); }, off = function (el) { return !el || el.style.display === "none"; };
  var roomy = function (el, gap) { el.style.maxHeight = "calc(100dvh - " + gap + "px)"; el.style.overflowY = "auto"; return el; }; // cards that could outgrow a short screen scroll instead
  // Where the strip goes when the game is over; null while it isn't.
  var windowWatch = function () { return $("#end:not([hidden]) .panel"); };
  var ENDS = {
    "/hostile-takeover": function () {
      var s = document.body.dataset.screen;
      if (s === "over") return off($("#r-review")) ? roomy($("#result"), 0) : null;                                          // against the computer; the review button is there only in a match with people
      if (s === "review") return !off($("#rv-next")) && $("#rv-next").textContent === "Rematch" ? $("#rv-page") : null; // a match with people, once it is decided
      return null;
    },
    "/parking-lot-fc": function () { return $("#scrOver:not([hidden]) .card"); },
    "/upwords": function () { var m = $(".gameover-modal"); if (m) roomy(m, 40); return m && m.lastElementChild; },
    "/midnight-lot": function () { return /^(Made it home|Caught in the torchlight|Out of time|You backed out)$/.test(($("#mTitle") || {}).textContent) ? $("#modal:not([hidden]) .card") && roomy($("#modal .card"), 32) : null; }, // the end of a raid
    "/window-watch": windowWatch, "/window-watch/glasses": windowWatch
  };
  var page = location.pathname.replace(/\/index\.html$/, "").replace(/\.html$/, "").replace(/\/+$/, ""), end = ENDS[page], here = page.replace(/\/glasses$/, "");
  if (window.__more || !end) return;
  window.__more = 1;
  var host = null, top = null, asked = false, turn = Math.floor(Math.random() * 10), showing = false;

  function count(o) { // same rules as the counter: it is off wherever t.js is off
    if (!window.__pulse) return;
    try { o.p = here; navigator.sendBeacon("/api/pulse", new Blob([JSON.stringify(o)], { type: "application/json" })); } catch { /* counting never gets in the way */ }
  }
  function pick() {
    var seen = {}; try { seen = JSON.parse(localStorage.getItem("pulse.played") || "{}") || {}; } catch { /* storage is off */ }
    var rank = (top || []).filter(function (g) { return GAMES[g] && g !== here; }), all = Object.keys(GAMES).filter(function (g) { return g !== here; });
    var fresh = function (list) { var f = list.filter(function (g) { return !seen[g]; }); return f.length ? f : list; };
    var first = fresh(rank.slice(0, 2))[0], rest = fresh(all.filter(function (g) { return g !== first; }));
    var out = first ? [first] : [];
    while (out.length < 2) { var left = rest.filter(function (g) { return out.indexOf(g) < 0; }); if (!left.length) left = all.filter(function (g) { return out.indexOf(g) < 0; }); out.push(left[turn++ % left.length]); }
    return { list: out, popular: first };
  }
  function draw() {
    if (!host) {
      host = document.createElement("div"); host.id = "more-games";
      host.style.cssText = /* Word Clash's card is dark but its inherited text colour is too */ "display:block;width:100%;box-sizing:border-box;margin:16px 0 0;flex:none;grid-column:1/-1;text-align:left" + (page === "/upwords" ? ";color:#fff5e0" : "");
      host.attachShadow({ mode: "open" });
      ["pointerdown", "pointerup", "mousedown", "touchstart", "touchend", "click", "keydown"].forEach(function (n) { host.addEventListener(n, function (e) { e.stopPropagation(); }); }); // a tap here is not a move in the game
    }
    var p = pick();
    host.shadowRoot.innerHTML = "<style>" +
      "nav{border-top:1px solid;border-color:color-mix(in srgb,currentColor 22%,transparent);padding-top:12px;font:400 14px/1.3 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;letter-spacing:normal;text-transform:none}" +
      "p{margin:0 0 8px;font-size:13px;font-weight:600;opacity:.8}div{display:grid;gap:8px}" +
      "a{display:flex;align-items:center;gap:12px;min-height:60px;box-sizing:border-box;padding:6px 12px 6px 6px;border-radius:12px;color:inherit;text-decoration:none;background:color-mix(in srgb,currentColor 9%,transparent);-webkit-tap-highlight-color:transparent}" +
      "a:hover{background:color-mix(in srgb,currentColor 17%,transparent)}a:focus-visible{outline:3px solid currentColor;outline-offset:2px}" +
      "img{width:64px;height:48px;border-radius:8px;object-fit:cover;flex:none}span{min-width:0}b{display:block;font-size:15px;font-weight:700}i{font-style:normal;opacity:.8;font-size:13px;display:block}em{font-style:normal;font-size:12px;font-weight:600;opacity:.8;margin-left:8px;white-space:nowrap}" +
      "</style><nav aria-label='More games'><p>More games on jasonflick.me</p><div>" + p.list.map(function (g) {
        return "<a href='" + g + "' data-g='" + g + "'><img src='/images/more" + g + ".jpg' alt='' width='64' height='48'><span><b>" + GAMES[g][0] + (g === p.popular ? "<em>Popular this week</em>" : "") + "</b><i>" + GAMES[g][1] + "</i></span></a>";
      }).join("") + "</div></nav>";
    host.shadowRoot.querySelectorAll("a").forEach(function (a) { a.addEventListener("click", function () { count({ k: "more", g: a.dataset.g }); }); });
  }
  function ask() {
    asked = true;
    fetch("/api/pulse?top=1").then(function (r) { return r.json(); }).then(function (j) { top = Array.isArray(j.top) ? j.top : []; }).catch(function () { top = []; });
  }
  setInterval(function () {
    if (document.hidden) return;
    var at = end();
    if (!at) { if (showing) { showing = false; host.remove(); } return; }
    if (!asked) { ask(); return; }
    if (!top) return;                                      // wait for the answer, so the strip doesn't change under a finger
    if (!showing) { showing = true; draw(); count({ k: "more" }); }
    if (host.parentNode !== at) at.appendChild(host);       // also puts it back if the game redraws its card
  }, 500);
})();
