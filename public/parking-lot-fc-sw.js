/* Parking Lot FC service worker: turn alerts only (no caching, so the game itself is always the latest build).
   The server sends { t: title, b: body, u: path to the game, g: game id } when it becomes your turn. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { b: event.data ? event.data.text() : "" }; }
  const url = typeof d.u === "string" && d.u.indexOf("/parking-lot-fc") === 0 ? d.u : "/parking-lot-fc";
  const title = typeof d.t === "string" && d.t ? d.t.slice(0, 60) : "Parking Lot FC";
  const opts = {
    body: typeof d.b === "string" ? d.b.slice(0, 160) : "It's your move.",
    icon: "/parking-lot-fc/icon-192.png",
    badge: "/parking-lot-fc/icon-192.png",
    tag: "plfc-" + String(d.g || "game").slice(0, 32),     // one notification per game: a newer move replaces the old one
    renotify: true,
    data: { u: url },
  };
  // A visible notification must always be shown (iPhone and Chrome both require it for every push).
  event.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const u = (event.notification.data && event.notification.data.u) || "/parking-lot-fc";
  const target = new URL(u, self.location.origin);
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) {
      if (new URL(c.url).pathname.indexOf("/parking-lot-fc") === 0) {
        try { await c.focus(); } catch (e) { /* ignore */ }
        // Same game already on screen? Just focus it. Otherwise open the game this alert is about.
        if (c.url !== target.href && "navigate" in c) { try { await c.navigate(target.href); } catch (e) { /* ignore */ } }
        return;
      }
    }
    await self.clients.openWindow(target.href);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  // The browser rotated the subscription; the page re-subscribes the next time it is opened (and tells the server then).
  event.waitUntil(self.clients.matchAll({ includeUncontrolled: true }).then((cs) => cs.forEach((c) => c.postMessage({ t: "resub" }))));
});
