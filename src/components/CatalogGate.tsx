"use client";
import { useEffect, useState, type ReactNode } from "react";
import { fwCatalogLoaded, loadFWCatalog } from "@/games/fusion-world/catalog";
import { loadOPCatalog, opCatalogLoaded } from "@/games/one-piece/catalog";

const LOADERS = {
  "fusion-world": { load: loadFWCatalog, loaded: fwCatalogLoaded },
  "one-piece": { load: loadOPCatalog, loaded: opCatalogLoaded },
} as const;

/**
 * Renders children once the game's bundled card catalog chunk is loaded, so
 * synchronous card lookups (decks, engine, importer) see real card data.
 * If the chunk fails to load the app still works with the fallback card DB.
 */
export function CatalogGate({ game, children }: { game: keyof typeof LOADERS; children: ReactNode }) {
  const { load, loaded } = LOADERS[game];
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    if (ready) return;
    let live = true;
    load()
      .catch((err) => console.warn("Card catalog unavailable; using fallback card data.", err))
      .finally(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [load, ready]);
  return ready ? <>{children}</> : <div className="p-6 text-center text-slate-400" data-testid="catalog-loading">Loading card catalog…</div>;
}
