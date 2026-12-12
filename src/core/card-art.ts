/**
 * Official card artwork: offline-aware availability and a persistent image cache.
 *
 * Card images live on the publishers' servers (URLs are copied into the
 * bundled catalogs by scripts/sync-cards.mjs). They are cross-origin without
 * CORS headers, so they are fetched `no-cors` and stored as opaque responses
 * in a dedicated Cache Storage bucket (`ART_CACHE`). The service worker
 * (public/sw.js) serves that bucket cache-first, so art works offline once a
 * deck has been cached. The bucket name does not start with the app-shell
 * prefix, so app updates never delete it.
 *
 * Rendering rule (`artSrc`): online → render art (a failed load falls back
 * silently to the stylised frame and is remembered as broken); offline →
 * render art only when it is known to be in the art cache, so no request can
 * fail while offline.
 */

/** Keep in sync with public/sw.js (tests/sw-art.test.ts enforces this). */
export const ART_CACHE = "tcg-card-art-v1";
export const ART_HOSTS: readonly string[] = ["www.dbs-cardgame.com", "optcgapi.com"];

/** True for an https card-image URL on a known publisher host. */
export function isCardArtUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && ART_HOSTS.includes(u.hostname) && /\.(?:webp|jpe?g|png)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

/** Unique, valid art URLs (order preserved). */
export function uniqueArtUrls(urls: Iterable<string | undefined | null>): string[] {
  const out = new Set<string>();
  for (const u of urls) if (isCardArtUrl(u)) out.add(u);
  return [...out];
}

interface CardImages {
  number: string;
  image?: string;
  awakenedImage?: string;
}

/** Fill art missing from older saves, preserving snapshot stats and custom text. */
export function withCatalogArt<T extends CardImages>(card: T, lookup: (number: string) => CardImages | undefined): T {
  const published = lookup(card.number);
  if (!published) return card;
  const front = !card.image && published.image;
  const back = !card.awakenedImage && published.awakenedImage;
  if (!front && !back) return card;
  return { ...card, ...(front && { image: front }), ...(back && { awakenedImage: back }) };
}

export function restoreArt<T extends CardImages, S extends { cards: Record<string, T> }>(
  state: S, lookup: (number: string) => CardImages | undefined,
): S {
  const cards = Object.fromEntries(Object.entries(state.cards).map(([id, card]) => [id, withCatalogArt(card, lookup)]));
  return { ...state, cards };
}

// ── browser store (no-ops on the server / in tests without window) ──────────

type Listener = () => void;
const listeners = new Set<Listener>();
const cached = new Set<string>();
const broken = new Set<string>();
let version = 0;
let started = false;
let onlineNow = true;

function emit() {
  version++;
  for (const l of listeners) l();
}

function hasCaches() {
  try {
    return typeof caches !== "undefined";
  } catch {
    // Accessing the CacheStorage getter itself can throw in restricted contexts.
    return false;
  }
}

/** Re-read which art URLs are in the art cache (does not create the bucket). */
export async function refreshCachedArt(): Promise<void> {
  if (!hasCaches()) return;
  try {
    const previous = new Set(cached);
    const keys = await caches.has(ART_CACHE) ? await (await caches.open(ART_CACHE)).keys() : [];
    const stored = new Set(keys.map(r => r.url));
    let changed = false;
    // Only prune entries known before the scan. Downloads can finish during it.
    for (const url of previous) {
      if (!stored.has(url) && cached.delete(url)) changed = true;
    }
    for (const url of stored) {
      if (!cached.has(url) && !broken.has(url)) {
        cached.add(url);
        changed = true;
      }
    }
    if (changed) emit();
  } catch {
    /* storage unavailable (private mode etc.) — art just isn't cached */
  }
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  onlineNow = navigator.onLine !== false;
  const update = () => {
    const next = navigator.onLine !== false;
    if (next !== onlineNow) {
      onlineNow = next;
      // Coming back online: give previously failed images another chance.
      if (next) broken.clear();
      // The worker also writes images independently of deck downloads.
      void refreshCachedArt();
      emit();
    }
  };
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  void refreshCachedArt();
}

export function subscribeArt(listener: Listener): () => void {
  start();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const artVersion = (): number => version;
export const isOnline = (): boolean => (typeof navigator === "undefined" ? true : navigator.onLine !== false);
export const isArtCached = (url: string): boolean => cached.has(url);

/** The URL to render for a card image, or null to show the stylised frame. */
export function artSrc(url: string | undefined | null): string | null {
  if (!isCardArtUrl(url) || broken.has(url)) return null;
  if (isOnline()) return url;
  return cached.has(url) ? url : null;
}

/** An <img> failed: stop rendering this URL (until reconnect or a manual retry). */
export function markArtBroken(url: string): void {
  if (broken.has(url)) return;
  broken.add(url);
  cached.delete(url);
  // Opaque errors are indistinguishable from images until decoding fails.
  if (hasCaches()) void caches.open(ART_CACHE).then(cache => cache.delete(url, { ignoreVary: true })).catch(() => {});
  emit();
}

/** A manual cache request can retry transient image failures without reconnecting. */
export function retryBrokenArt(urls: readonly string[]): void {
  if (!isOnline()) return;
  let changed = false;
  for (const url of urls) if (broken.delete(url)) changed = true;
  if (changed) emit();
}

export interface ArtProgress {
  total: number;
  cached: number;
  failed: number;
  running: boolean;
}

/** How many of `urls` are already in the art cache. */
export function artCoverage(urls: readonly string[]): number {
  return urls.reduce((n, u) => n + (cached.has(u) ? 1 : 0), 0);
}

const inflight = new Map<string, Promise<boolean>>();

async function cacheOne(cache: Cache, url: string): Promise<boolean> {
  if (broken.has(url)) return false;
  if (cached.has(url)) return true;
  let p = inflight.get(url);
  if (!p) {
    p = (async () => {
      try {
        if (await cache.match(url)) {
          if (broken.has(url)) return false;
          cached.add(url);
          return true;
        }
        // Cross-origin without CORS headers → opaque response; images can still display it.
        const res = await fetch(url, { mode: "no-cors", credentials: "omit", referrerPolicy: "no-referrer" });
        if (!(res.ok || res.type === "opaque")) return false;
        if (broken.has(url)) return false;
        // A controlling worker may already have stored this opaque response.
        if (!(await cache.match(url))) await cache.put(url, res);
        if (broken.has(url)) {
          await cache.delete(url, { ignoreVary: true });
          return false;
        }
        cached.add(url);
        return true;
      } catch {
        return false;
      } finally {
        inflight.delete(url);
      }
    })();
    inflight.set(url, p);
  }
  return p;
}

/**
 * Download every uncached URL into the art cache (online only, small
 * concurrency). Failures are counted, never thrown or logged.
 */
export async function cacheArt(urls: readonly string[], onProgress?: (p: ArtProgress) => void, concurrency = 4): Promise<ArtProgress> {
  const list = uniqueArtUrls(urls);
  const progress: ArtProgress = { total: list.length, cached: artCoverage(list), failed: 0, running: true };
  const report = () => onProgress?.({ ...progress });
  if (!hasCaches() || !isOnline()) {
    progress.running = false;
    report();
    return progress;
  }
  start();
  report();
  let cache: Cache;
  try {
    cache = await caches.open(ART_CACHE);
  } catch {
    progress.running = false;
    report();
    return progress;
  }
  const todo = list.filter((u) => !cached.has(u));
  let next = 0;
  const worker = async () => {
    while (next < todo.length) {
      const url = todo[next++];
      if (!isOnline()) {
        progress.failed++;
        continue;
      }
      if (await cacheOne(cache, url)) progress.cached++;
      else progress.failed++;
      report();
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, worker));
  progress.cached = artCoverage(list);
  progress.running = false;
  emit();
  report();
  return progress;
}
