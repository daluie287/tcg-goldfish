/* Keep HTML, Next route data and chunks from the same static export together. */
const CACHE_VERSION = "__CACHE_VERSION__";
const PRECACHE = self.__PRECACHE_MANIFEST || [];
const CACHE = `tcg-goldfish-${CACHE_VERSION}`;

self.addEventListener("install", (event) => {
  // addAll commits atomically. A missing chunk must fail installation so
  // the last complete worker can keep serving its clients.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })))),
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

async function serve(request, url) {
  const navigation = request.mode === "navigate";
  const path = navigation ? normalisePath(url) : url.pathname;
  const cache = await caches.open(CACHE);
  // Next adds a variable ?_rsc token to the exported .txt payloads.
  const cached = await cache.match(path, { ignoreSearch: true });
  // Next's static-export prefetcher probes routes with HEAD before fetching
  // their payloads, so answer HEAD from the same cache (headers, no body).
  if (cached) return request.method === "HEAD" ? new Response(null, { status: cached.status, statusText: cached.statusText, headers: cached.headers }) : cached;
  try {
    return await fetch(request);
  } catch {
    // The app shell lives at the registration scope ("/" or "/tcg-goldfish/").
    if (navigation) return (await cache.match(new URL(self.registration.scope).pathname)) || new Response("Offline", { status: 503 });
    return new Response(null, { status: 504 });
  }
}

// Persistent across shell deployments. Keep in sync with core/card-art.ts.
const ART_CACHE = "tcg-card-art-v1";
const ART_HOSTS = ["www.dbs-cardgame.com", "optcgapi.com"];

async function serveArt(request) {
  let cache;
  try {
    cache = await caches.open(ART_CACHE);
    const hit = await cache.match(request);
    if (hit) return hit;
  } catch {
    // Private browsing may disable storage entirely.
  }
  try {
    const response = await fetch(request);
    if (cache && (response.ok || response.type === "opaque")) {
      await cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return new Response(null, { status: 504 });
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" && req.method !== "HEAD") return;
  const url = new URL(req.url);
  if (req.method === "GET" && req.mode === "no-cors" && url.protocol === "https:" &&
      ART_HOSTS.includes(url.hostname) && /\.(?:webp|jpe?g|png)$/i.test(url.pathname)) {
    event.respondWith(serveArt(req));
    return;
  }
  if (url.origin !== self.location.origin) return;
  event.respondWith(serve(req, url));
});
