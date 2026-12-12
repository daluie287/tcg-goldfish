"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { artCoverage, artSrc, artVersion, cacheArt, isOnline, subscribeArt, uniqueArtUrls, type ArtProgress } from "@/core/card-art";

/** Re-renders when online state / the art cache / broken images change. */
export function useArtVersion(): number {
  return useSyncExternalStore(subscribeArt, artVersion, () => 0);
}

/** URL to render for a card image (null → stylised frame). */
export function useArtSrc(url: string | undefined | null): string | null {
  useArtVersion();
  return artSrc(url);
}

/**
 * Deck art cache state + a one-tap "cache for offline" action. When `auto` is
 * set, uncached art is prefetched in the background whenever the URL set
 * changes (deck selected / loaded) and the browser is online.
 */
export function useDeckArt(urls: readonly (string | undefined | null)[], auto = true) {
  useArtVersion();
  const key = uniqueArtUrls(urls).join("|");
  const list = key ? key.split("|") : [];
  const [progress, setProgress] = useState<ArtProgress | null>(null);
  const run = useRef(0);

  const online = isOnline();
  function download(key: string) {
    const id = ++run.current;
    const urls = key ? key.split("|") : [];
    return cacheArt(urls, (p) => {
      if (run.current === id) setProgress(p);
    });
  }

  useEffect(() => {
    if (!auto || !key || !online) return;
    // Let the board's own images load first.
    const t = setTimeout(() => void download(key), 1200);
    return () => clearTimeout(t);
  }, [auto, key, online]);

  const done = artCoverage(list);
  return {
    total: list.length,
    cached: done,
    failed: progress?.failed ?? 0,
    running: !!progress?.running,
    online,
    start: () => download(key),
  };
}
