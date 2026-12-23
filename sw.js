// Keeps the whole site on the device so it opens and works with no connection.
// sw-assets.js (written by tools/build.mjs) lists the files and carries a version that changes whenever any
// of them does: a new version is fetched in full, takes over at once, and the old copy is thrown away.
// version: be7bbdc0d915
importScripts("sw-assets.js");
const CACHE = "flags-" + self.VERSION;

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // "reload" skips the browser's own cache, which can hold a file for ten minutes after a new one is published.
    await Promise.all(self.ASSETS.map(async (url) => {
      const r = await fetch(url, { cache: "reload" });
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      await cache.put(url, r);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("flags-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// The site's own files come from the kept copy; anything else (the progress database) goes to the network.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // The footballers' photos aren't in the list (there are hundreds, and most people never switch them on): each is
  // kept the first time it is fetched, and the page fetches the whole chosen set when the setting is on.
  if (url.pathname.includes("/players/")) {
    e.respondWith((async () => {
      const kept = await caches.open("players-v1");
      const hit = await kept.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) kept.put(e.request, r.clone());
      return r;
    })());
    return;
  }
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request, { ignoreSearch: true }) || (e.request.mode === "navigate" && await cache.match("./"));
    return hit || fetch(e.request);
  })());
});
