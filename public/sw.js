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
  let data;
  try {
    data = e.data?.json();
  } catch {
    return;
  }
  if (!data || typeof data.text !== "string") return;
  e.waitUntil(
    self.registration.showNotification(
      data.test ? "OverPulse · Test alert" : "Wicket! · OverPulse",
      {
        body: data.text,
        tag: data.test ? "overpulse-test" : "wicket-" + data.seq,
        icon: "/icon.svg",
      },
    ),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    (async () => {
      const tabs = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const match = tabs.find(
        (tab) =>
          new URL(tab.url).origin === self.location.origin &&
          new URL(tab.url).pathname === "/",
      );
      if (match) return match.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
