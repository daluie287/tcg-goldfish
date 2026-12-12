"use client";
import { useSyncExternalStore, type ReactNode } from "react";

const noopSubscribe = () => () => {};

/** true on the client after hydration, false during static prerender. */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/** Renders children only on the client so they can read localStorage in useState initialisers. */
export function ClientOnly({ children, fallback }: { children: ReactNode; fallback?: ReactNode }) {
  const isClient = useIsClient();
  return <>{isClient ? children : (fallback ?? <div className="p-6 text-center text-slate-400">Loading…</div>)}</>;
}
