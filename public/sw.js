/* TCG Goldfish service worker.
 * - Precaches the full static export (list injected by scripts/postbuild-sw.mjs).
 * - Navigations: cache-first (instant offline), refreshed in the background.
 * - Other same-origin GETs: cache-first, then network (and cached).
 * Bump happens automatically: postbuild injects a content hash as CACHE_VERSION.
 */
const CACHE_VERSION = "__CACHE_VERSION__";
const PRECACHE = self.__PRECACHE_MANIFEST || [];
const CACHE = `tcg-goldfish-${CACHE_VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => undefined))),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("tcg-goldfish-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function normalisePath(url) {
  // "/fusion-world/solo" → "/fusion-world/solo/" (trailingSlash export)
  if (!url.pathname.endsWith("/") && !url.pathname.split("/").pop().includes(".")) return url.pathname + "/";
  return url.pathname;
}

async function fromCache(request, path) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request, { ignoreSearch: true })) || (path ? await cache.match(path, { ignoreSearch: true }) : undefined);
}

async function fetchAndCache(request) {
  const res = await fetch(request);
  if (res && res.ok && res.type === "basic") {
    const cache = await caches.open(CACHE);
    cache.put(request, res.clone()).catch(() => undefined);
  }
  return res;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    const path = normalisePath(url);
    event.respondWith(
      (async () => {
        const cached = await fromCache(path, path);
        const network = fetchAndCache(new Request(path)).catch(() => undefined);
        if (cached) {
          event.waitUntil(network);
          return cached;
        }
        const res = await network;
        if (res) return res;
        return (await fromCache("/", "/index.html")) || new Response("Offline", { status: 503 });
      })(),
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cached = await fromCache(req);
      if (cached) return cached;
      try {
        return await fetchAndCache(req);
      } catch {
        return new Response("", { status: 504 });
      }
    })(),
  );
});
