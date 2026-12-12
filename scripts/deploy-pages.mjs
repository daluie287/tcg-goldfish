#!/usr/bin/env node
// Publish the Pages build in out/ (from `npm run build:pages`) to the `gh-pages` branch.
// Usage: npm run deploy:pages
// Uses a temporary git worktree so the working tree on main stays untouched.
// Does not touch .github/workflows/ (the gh token has no `workflow` scope).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", ...opts }).trim();

if (!existsSync("out/index.html") || !existsSync("out/.nojekyll")) {
  console.error("deploy-pages: out/ is missing or was not built with `npm run build:pages`");
  process.exit(1);
}
const sw = readdirSync("out").includes("sw.js") ? (await import("node:fs")).readFileSync("out/sw.js", "utf8").split("\n")[0] : "";
if (!sw.includes('"/tcg-goldfish/"')) {
  console.error("deploy-pages: out/sw.js precache is not under /tcg-goldfish/ — run `npm run build:pages`");
  process.exit(1);
}

const source = run("git", ["rev-parse", "--short", "HEAD"]);
run("git", ["fetch", "origin"]);
const remoteHasBranch = run("git", ["ls-remote", "--heads", "origin", "gh-pages"]).length > 0;
const dir = mkdtempSync(join(tmpdir(), "gh-pages-deploy-"));
try {
  if (remoteHasBranch) {
    run("git", ["worktree", "add", "--detach", dir, "origin/gh-pages"]);
    run("git", ["-C", dir, "checkout", "-B", "gh-pages", "origin/gh-pages"]);
  } else {
    run("git", ["worktree", "add", "--detach", dir, "HEAD"]);
    run("git", ["-C", dir, "checkout", "--orphan", "gh-pages"]);
  }
  run("git", ["-C", dir, "rm", "-rfq", "--ignore-unmatch", "."]);
  for (const name of readdirSync(dir)) if (name !== ".git") rmSync(join(dir, name), { recursive: true, force: true });
  cpSync("out", dir, { recursive: true });
  writeFileSync(join(dir, ".nojekyll"), "");
  run("git", ["-C", dir, "add", "-A"]);
  if (run("git", ["-C", dir, "status", "--porcelain"]).length === 0) {
    console.log("deploy-pages: gh-pages already up to date");
  } else {
    run("git", ["-C", dir, "commit", "-qm", `Deploy GitHub Pages build from main@${source}`]);
    run("git", ["-C", dir, "push", "origin", "gh-pages:gh-pages"]);
    console.log(`deploy-pages: pushed ${run("git", ["-C", dir, "rev-parse", "--short", "HEAD"])} to origin/gh-pages`);
  }
} finally {
  try { run("git", ["worktree", "remove", "--force", dir]); } catch { rmSync(dir, { recursive: true, force: true }); }
  run("git", ["worktree", "prune"]);
}
