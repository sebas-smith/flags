// Keeps the whole site on the device so it opens and works with no connection.
// sw-assets.js (written by tools/build.mjs) lists the files and carries a version that changes whenever any
// of them does, and each file's own fingerprint. A new version takes what hasn't changed from the old copy and
// fetches only the rest, takes over at once, and the old copy is thrown away. (It used to fetch all of it, 5 MB in
// 225 files, so the app needed opening or refreshing a few times before an update showed: Seb, 28 Dec 2026.)
importScripts("sw-assets.js");
const CACHE = "flags-" + self.VERSION;
// The version this file was published with (the build writes it here as well). GitHub's servers keep this file and the
// list apart, each for up to ten minutes, so just after a release one can come new and the other old.
const BUILT = "63bf146a1b8a";

// A file's fingerprint, as tools/build.mjs works it out: with Windows line ends counted as plain ones, since git
// changes them on the way.
async function print(buffer) {
  const b = new Uint8Array(buffer), plain = new Uint8Array(b.length);
  let n = 0;
  for (let i = 0; i < b.length; i++) if (b[i] !== 13 || b[i + 1] !== 10) plain[n++] = b[i];
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", plain.subarray(0, n)));
  return Array.from(sum.subarray(0, 6), (x) => x.toString(16).padStart(2, "0")).join("");
}

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    // From two releases: not installed, before anything is touched. It is tried again the next time the app is opened.
    if (self.VERSION !== BUILT) throw new Error(`the list is ${self.VERSION} and sw.js is ${BUILT}`);
    // Nothing is deleted here, whatever goes wrong: the copy under this version's name can be the very one the app is
    // running from. Files are only added to it, each checked first, so what an update that didn't finish has left is
    // made use of too (this version's own copy is looked in like the older ones). "activate" throws the old ones away.
    // The one thing thrown away: what earlier updates that never finished have left. They are every copy after the
    // first (the one in use is the oldest: "activate" leaves only it), bar this version's own. Left to pile up, a
    // run of failed releases filled a nearly full phone and the next good one couldn't be saved.
    for (const k of (await caches.keys()).filter((k) => k.startsWith("flags-")).slice(1)) if (k !== CACHE) await caches.delete(k);
    const cache = await caches.open(CACHE), old = [];
    for (const k of await caches.keys()) if (k.startsWith("flags-")) old.push(await caches.open(k));
    const done = await Promise.allSettled(self.ASSETS.map(async ([url, want]) => {
      for (const c of old) {
        const kept = await c.match(url);
        if (kept && await print(await kept.clone().arrayBuffer()) === want) return cache.put(url, kept);
      }
      // "reload" skips the browser's own cache, which can hold a file for ten minutes after a new one is published,
      // and the fingerprint in the address skips the host's. A file that still isn't the right one stops the update,
      // so old and new are never mixed; it is tried again the next time the app is opened.
      const r = await fetch(`${url}?v=${want}`, { cache: "reload" });
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      const body = await r.arrayBuffer();
      if (await print(body) !== want) throw new Error(`${url}: not the new one yet`);
      await cache.put(url, new Response(body, { headers: { "content-type": r.headers.get("content-type") || "" } }));
    }));
    // All of it or none: with a part copy the update stops here, the old one carries on, and the next try fetches the rest.
    const failed = done.find((d) => d.status === "rejected");
    if (failed || (await cache.keys()).length < self.ASSETS.length) throw failed?.reason || new Error("the copy came out short");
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
