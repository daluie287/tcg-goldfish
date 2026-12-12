#!/usr/bin/env node
/**
 * Sync REAL card catalogs into the repo (bundled for offline use).
 *
 *   npm run sync-cards            # both games
 *   npm run sync-cards -- fw      # Fusion World only
 *   npm run sync-cards -- op      # One Piece only
 *
 * Sources
 *   One Piece    https://optcgapi.com/api/allSetCards/, /api/allSTCards/, /api/allPromos/
 *   Fusion World https://www.dbs-cardgame.com/fw/en/cardlist/ (official Bandai card list:
 *                one list page per product category + one detail page per card)
 *
 * Output: src/games/<game>/data/catalog.json  { source, syncedAt, count, cards: [...] }
 * Each row may carry `img` (official card image URL as published by the source) and,
 * for Fusion World leaders, `img2` (awakened back side). URLs are copied, never built.
 * Card stats are copied verbatim from the source — nothing is invented. Rows that
 * cannot be parsed are skipped and reported.
 *
 * Node ≥ 18 (built-in fetch). No dependencies.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const UA = "tcg-goldfish-card-sync/1.0 (offline goldfish simulator; polite, low-rate)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, { json = false, tries = 4 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA, Accept: json ? "application/json" : "text/html" } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return json ? await res.json() : await res.text();
    } catch (err) {
      lastErr = err;
      await sleep(500 * 2 ** i);
    }
  }
  throw lastErr;
}

/** Run `fn` over items with a small concurrency and a delay between requests per worker. */
async function pool(items, concurrency, delayMs, fn) {
  const out = new Array(items.length);
  let next = 0;
  let done = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
      done++;
      if (done % 200 === 0) process.stdout.write(`  … ${done}/${items.length}\n`);
      await sleep(delayMs);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  return out;
}

async function writeCatalog(game, source, cards) {
  const file = path.join(ROOT, "src/games", game, "data/catalog.json");
  await mkdir(path.dirname(file), { recursive: true });
  cards.sort((a, b) => (a.n < b.n ? -1 : a.n > b.n ? 1 : 0));
  const body = { source, syncedAt: new Date().toISOString(), count: cards.length, cards };
  // One card per line: compact but diff-friendly.
  const json =
    `{"source":${JSON.stringify(body.source)},"syncedAt":${JSON.stringify(body.syncedAt)},"count":${body.count},"cards":[\n` +
    cards.map((c) => JSON.stringify(c)).join(",\n") +
    "\n]}\n";
  await writeFile(file, json);
  console.log(`✔ ${game}: ${cards.length} cards → ${path.relative(ROOT, file)}`);
}

// ─────────────────────────────────────────────────────────────── One Piece ──

const OP_NUMBER = /^(?:OP\d{2}|ST\d{2}|EB\d{2}|PRB\d{2}|P)-\d{3}$/;
const OP_COLORS = new Set(["Red", "Green", "Blue", "Purple", "Black", "Yellow"]);
const OP_TYPES = { Leader: "LEADER", Character: "CHARACTER", Event: "EVENT", Stage: "STAGE" };

const num = (v) => {
  if (v === null || v === undefined || v === "" || v === "-") return 0;
  const n = Number(String(v).replace(/[^\d-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function cleanOPText(t) {
  return String(t ?? "")
    .replace(/^\s*NULL\s*$/i, "")
    .replace(/\s*This card has been officially errata'd\.?/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanOPName(name) {
  return String(name ?? "")
    .replace(/\s*-\s*[A-Z]{1,3}\d{0,2}-\d{3}\s*\(.*?\)\s*$/i, "") // "Zoro - OP01-001 (Alternate Art)"
    .replace(/\s*\((?:Parallel|Alternate Art|SP|Manga|Reprint|\d{3})\)/gi, "")
    .replace(/\s*\((?:Parallel|Alternate Art|SP|Manga|Reprint|\d{3})\)/gi, "")
    .trim();
}

/** Lower is better: prefer the base printing over parallels / alt arts / promos. */
function opVariantRank(c) {
  let r = 0;
  if (c.card_image_id !== c.card_set_id) r += 4;
  if (/parallel|alternate|\(sp\)|manga|reprint/i.test(c.card_name)) r += 2;
  if (c.rarity === "PR" && !String(c.card_set_id).startsWith("P-")) r += 1;
  return r;
}

function toOPRow(c, warn) {
  const n = String(c.card_set_id ?? "").replace(/_.*$/, "").trim();
  if (!OP_NUMBER.test(n)) return warn(`bad number ${c.card_set_id}`);
  const t = OP_TYPES[c.card_type];
  if (!t) return warn(`${n}: unknown type ${c.card_type}`);
  const colors = String(c.card_color ?? "").split(/[\s/]+/).filter((x) => OP_COLORS.has(x));
  if (colors.length === 0) return warn(`${n}: no colour (${c.card_color})`);
  const text = cleanOPText(c.card_text);
  const row = { n, nm: cleanOPName(c.card_name), t, c: colors, cost: num(c.card_cost), p: num(c.card_power) };
  const counter = num(c.counter_amount);
  if (counter) row.ctr = counter;
  if (t === "LEADER" && c.life) row.life = num(c.life);
  if (t === "EVENT") {
    const m = /\[Counter\][^[]*?\+(\d{3,5}) power/i.exec(text);
    if (m) row.ec = Number(m[1]);
  }
  const trig = /\[Trigger\]\s*(.*)$/i.exec(text);
  if (trig) row.tr = trig[1].trim() || "Trigger";
  if (t === "CHARACTER" && /(^|\s)\[Rush\]/.test(text) && !/gains? \[Rush\]/i.test(text.split("[Rush]")[0] + "[Rush]")) row.rush = 1;
  if (t === "CHARACTER" && /^\s*(\[[^\]]+\]\s*)*\[Blocker\]/.test(text)) row.blk = 1;
  if (c.sub_types) row.ty = String(c.sub_types).trim();
  if (c.attribute) row.at = String(c.attribute).trim();
  if (text) row.e = text;
  const img = String(c.card_image ?? "").trim();
  if (/^https:\/\/[^\s"']+\.(?:jpe?g|png|webp)$/i.test(img)) row.img = img;
  return row;
}

async function syncOnePiece() {
  console.log("One Piece: fetching optcgapi.com …");
  const endpoints = ["allSetCards", "allSTCards", "allPromos"];
  const raw = [];
  for (const ep of endpoints) {
    try {
      const data = await get(`https://optcgapi.com/api/${ep}/`, { json: true });
      if (!Array.isArray(data)) throw new Error("not an array");
      console.log(`  ${ep}: ${data.length} rows`);
      raw.push(...data);
    } catch (err) {
      console.warn(`  ⚠ ${ep} skipped: ${err.message}`);
    }
    await sleep(300);
  }
  const best = new Map();
  for (const c of raw) {
    const id = String(c.card_set_id ?? "").replace(/_.*$/, "");
    const prev = best.get(id);
    if (!prev || opVariantRank(c) < opVariantRank(prev)) best.set(id, c);
  }
  const warnings = [];
  const warn = (m) => (warnings.push(m), null);
  const cards = [...best.values()].map((c) => toOPRow(c, warn)).filter(Boolean);
  if (warnings.length) console.warn(`  ⚠ ${warnings.length} rows skipped: ${warnings.slice(0, 8).join("; ")}`);
  if (cards.length < 500) throw new Error(`One Piece: only ${cards.length} cards — refusing to overwrite catalog`);
  await writeCatalog("one-piece", "optcgapi.com (allSetCards, allSTCards, allPromos)", cards);
  return cards.length;
}

// ──────────────────────────────────────────────────────────── Fusion World ──

const FW_BASE = "https://www.dbs-cardgame.com/fw/en/cardlist/";
const FW_NUMBER = /^[A-Z]{1,4}\d{0,2}-\d{2,3}$/;
const FW_COLORS = new Set(["Red", "Blue", "Green", "Yellow", "Black"]);

const decode = (s) =>
  s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();

/** Map of heading → { front, back, plain } values from the detail page's cardData cells. */
function fwCells(html) {
  const cells = {};
  for (const chunk of html.split(/<div class="cardDataCell[^"]*">/).slice(1)) {
    const h = /<h6>([^<]+)<\/h6>/.exec(chunk);
    if (!h) continue;
    const key = h[1].trim().toLowerCase();
    const datas = [...chunk.matchAll(/<div class="data([^"]*)">([\s\S]*?)<\/div>/g)].map((m) => ({
      cls: m[1],
      text: decode(m[2]),
    }));
    const find = (cls) => datas.find((d) => d.cls.split(/\s+/).includes(cls))?.text;
    cells[key] = { front: find("is-front"), back: find("is-back"), plain: datas[0]?.text ?? "" };
    if (key === "color") cells[key].colors = [...chunk.matchAll(/data-color="([^"]+)"/g)].map((x) => x[1]);
  }
  return cells;
}

/**
 * Official card image URLs from a detail page: `<img src="../../images/cards/card/en/<no>_f.webp">`
 * (front) and `…_b.webp` (leader back). Resolved against the detail page URL.
 */
function fwImages(number, html, pageUrl) {
  const out = {};
  for (const m of html.matchAll(/<img[^>]+src="([^"]*\/images\/cards\/card\/[^"]+)"/g)) {
    let url;
    try {
      url = new URL(m[1], pageUrl).href;
    } catch {
      continue;
    }
    const file = url.split("/").pop() ?? "";
    if (!file.toUpperCase().startsWith(number.toUpperCase())) continue;
    if (/_b\.\w+$/i.test(file)) out.back ??= url;
    else out.front ??= url;
  }
  return out;
}

function parseFWDetail(number, html, warn, pageUrl = `${FW_BASE}detail.php?card_no=${encodeURIComponent(number)}`) {
  const nameFront = /<h1 class="cardName is-front">([^<]*)<\/h1>/.exec(html)?.[1];
  const nameBack = /<h1 class="cardName is-back">([^<]*)<\/h1>/.exec(html)?.[1];
  const nameAny = /<h1 class="cardName[^"]*">([^<]*)<\/h1>/.exec(html)?.[1];
  const cells = fwCells(html);
  const typeRaw = cells["card type"]?.plain?.toUpperCase();
  if (!typeRaw) return warn(`${number}: no card type`);
  // Energy markers are tokens, not deck cards.
  if (typeRaw.includes("ENERGY MARKER")) return warn(`${number}: energy marker (excluded)`, "marker");
  const t = typeRaw.startsWith("LEADER") ? "LEADER" : typeRaw.startsWith("BATTLE") ? "BATTLE" : typeRaw.startsWith("EXTRA") ? "EXTRA" : null;
  if (!t) return warn(`${number}: unknown type ${typeRaw}`);
  const colors = (cells.color?.colors ?? []).filter((c) => FW_COLORS.has(c));
  const color = colors.length === 1 ? colors[0] : colors.length > 1 ? "Multi" : null;
  if (!color) return warn(`${number}: no colour`);
  const v = (k, side) => {
    const cell = cells[k];
    if (!cell) return 0;
    const s = side === "back" ? cell.back : cell.front ?? cell.plain;
    return num(s ?? cell.plain);
  };
  const name = decode(nameFront ?? nameAny ?? "");
  const row = { n: number, nm: name, t, c: color, cost: t === "LEADER" ? 0 : v("cost"), p: v("power") };
  const cp = v("combo power");
  if (cp) row.cp = cp;
  const spec = cells["specified cost"]?.plain;
  if (spec && spec !== "-") row.sc = spec.replace(/\s+/g, "");
  const traits = cells["special traits"];
  const tr = traits?.front ?? traits?.plain;
  if (tr && tr !== "-") row.ty = tr;
  const skills = cells.skills;
  const e = skills?.front ?? skills?.plain;
  if (e && e !== "-") row.e = e;
  if (t === "LEADER") {
    row.an = decode(nameBack ?? name);
    row.ap = v("power", "back") || row.p;
    if (skills?.back && skills.back !== "-") row.ae = skills.back;
    if (/\[When Attacking\][^[]*?draw 1 card/i.test(e ?? "")) row.doa = 1;
  }
  if (colors.length > 1) row.cs = colors;
  const imgs = fwImages(number, html, pageUrl);
  if (imgs.front) row.img = imgs.front;
  if (t === "LEADER" && imgs.back) row.img2 = imgs.back;
  return row;
}

async function syncFusionWorld() {
  console.log("Fusion World: fetching dbs-cardgame.com card list …");
  const index = await get(FW_BASE);
  const cats = [...index.matchAll(/data-val="(58\d{4})"[^>]*>([^<]+)</g)].map((m) => ({ id: m[1], name: decode(m[2]) }));
  const uniqueCats = [...new Map(cats.map((c) => [c.id, c])).values()];
  if (uniqueCats.length === 0) throw new Error("Fusion World: no categories found on the card list page");
  console.log(`  ${uniqueCats.length} product categories`);

  const numbers = new Set();
  for (const cat of uniqueCats) {
    const html = await get(`${FW_BASE}?search=true&category%5B%5D=${cat.id}`);
    let n = 0;
    for (const m of html.matchAll(/detail\.php\?card_no=([A-Z0-9-]+)(?:&amp;|&|")/g)) {
      if (FW_NUMBER.test(m[1]) && !numbers.has(m[1])) {
        numbers.add(m[1]);
        n++;
      }
    }
    console.log(`  ${cat.name}: +${n}`);
    await sleep(250);
  }
  const list = [...numbers];
  console.log(`  fetching ${list.length} card detail pages (concurrency 8) …`);
  const warnings = [];
  let markers = 0;
  const warn = (m, kind) => (kind === "marker" ? markers++ : warnings.push(m), null);
  const rows = await pool(list, 8, 50, async (number) => {
    try {
      const html = await get(`${FW_BASE}detail.php?card_no=${encodeURIComponent(number)}`);
      return parseFWDetail(number, html, warn);
    } catch (err) {
      return warn(`${number}: ${err.message}`);
    }
  });
  const cards = rows.filter(Boolean);
  if (markers) console.log(`  ${markers} energy-marker tokens excluded`);
  if (warnings.length) console.warn(`  ⚠ ${warnings.length} cards skipped: ${warnings.slice(0, 8).join("; ")}`);
  if (cards.length < 500) throw new Error(`Fusion World: only ${cards.length} cards — refusing to overwrite catalog`);
  await writeCatalog("fusion-world", "dbs-cardgame.com/fw/en/cardlist (official Bandai card list)", cards);
  return cards.length;
}

// ─────────────────────────────────────────────────────────────────── main ──

export { parseFWDetail, toOPRow, fwImages };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const which = process.argv[2] ?? "all";
  const counts = {};
  if (which === "all" || which === "op") counts["one-piece"] = await syncOnePiece();
  if (which === "all" || which === "fw") counts["fusion-world"] = await syncFusionWorld();
  console.log("\nCatalog counts:", counts);
}
