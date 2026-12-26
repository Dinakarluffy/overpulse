const VERSION = "overpulse-1";
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      const html = await fetch("/", { cache: "reload" });
      const body = await html.clone().text();
      await cache.addAll([
        "/icon.svg",
        "/site.webmanifest",
        ...Array.from(
          body.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g),
          (m) => m[1],
        ),
      ]);
      await cache.put("/", html);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== "GET" ||
    url.origin !== location.origin ||
    !/^\/(?:assets\/|icon.svg|site.webmanifest|$)/.test(url.pathname)
  )
    return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      try {
        const res = await fetch(event.request);
        if (res.ok) await cache.put(event.request, res.clone());
        return res;
      } catch {
        return (await cache.match(event.request)) || Response.error();
      }
    })(),
  );
});
self.addEventListener("push", (e) => {
  const data = e.data.json();
  e.waitUntil(
    self.registration.showNotification("Wicket! · OverPulse", {
      body: data.text,
      tag: "wicket-" + data.seq,
      icon: "/icon.svg",
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow("/"));
});
