// After `next build` (static export → out/), inject the precache manifest and a
// content-hash cache version into out/sw.js so every exported asset is available offline.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
if (!existsSync(OUT)) {
  console.error("postbuild-sw: out/ not found (did next build run with output: 'export'?)");
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

// Base path for sub-path hosting (GitHub Pages: /tcg-goldfish). Mirrors next.config.ts.
const rawBase = (process.env.NEXT_PUBLIC_BASE_PATH || "").trim().replace(/\/+$/, "");
const BASE = rawBase && !rawBase.startsWith("/") ? `/${rawBase}` : rawBase;

const files = walk(OUT).filter((f) => !f.endsWith(`${sep}sw.js`) && !f.endsWith(".map") && !f.endsWith(".DS_Store"));
const template = readFileSync("public/sw.js", "utf8");
const hash = createHash("sha256").update(template);
const urls = new Set([`${BASE}/`]);
for (const f of files.sort()) {
  hash.update(f);
  hash.update(readFileSync(f));
  const rel = BASE + "/" + relative(OUT, f).split(sep).join("/");
  urls.add(rel);
  if (rel.endsWith("/index.html")) urls.add(rel.slice(0, -"index.html".length));
}
const version = hash.digest("hex").slice(0, 12);
const manifest = [...urls].sort();

const swPath = join(OUT, "sw.js");
const sw = template.replace("__CACHE_VERSION__", version);
writeFileSync(swPath, `self.__PRECACHE_MANIFEST = ${JSON.stringify(manifest)};\n${sw}`);
// GitHub Pages runs Jekyll otherwise, which drops the _next/ directory.
writeFileSync(join(OUT, ".nojekyll"), "");
console.log(`postbuild-sw: base path "${BASE || "/"}",` + ` precached ${manifest.length} URLs, cache version ${version}`);
