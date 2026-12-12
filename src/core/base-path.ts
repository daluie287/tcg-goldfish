/**
 * Deployment base path (e.g. "/tcg-goldfish" on GitHub Pages), "" when served at the root.
 * Inlined at build time from NEXT_PUBLIC_BASE_PATH; keep next.config.ts normalisation in sync.
 */
const raw = (process.env.NEXT_PUBLIC_BASE_PATH || "").trim().replace(/\/+$/, "");
export const BASE_PATH = raw && !raw.startsWith("/") ? `/${raw}` : raw;

/** Prefix a root-relative public asset path with the deployment base path. */
export function withBasePath(path: string): string {
  return `${BASE_PATH}${path}`;
}
