// Tiny zero-dependency static server for the exported site in out/.
// Usage: npm start  (PORT env, default 3210)
import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";

const ROOT = resolve("out");
const PORT = Number(process.env.PORT || 3210);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};

if (!existsSync(ROOT)) {
  console.error("out/ not found — run `npm run build` first.");
  process.exit(1);
}

createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");
  let p = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  if (!p.startsWith(ROOT)) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
  else if (!existsSync(p) && existsSync(p + ".html")) p = p + ".html";
  if (!existsSync(p)) {
    const nf = join(ROOT, "404.html");
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    if (existsSync(nf)) createReadStream(nf).pipe(res);
    else res.end("Not found");
    return;
  }
  const headers = { "Content-Type": TYPES[extname(p)] || "application/octet-stream" };
  if (p.endsWith("sw.js")) headers["Cache-Control"] = "no-cache";
  else if (p.includes(`${"/_next/static/"}`)) headers["Cache-Control"] = "public, max-age=31536000, immutable";
  res.writeHead(200, headers);
  createReadStream(p).pipe(res);
}).listen(PORT, () => console.log(`Serving out/ at http://localhost:${PORT}`));
