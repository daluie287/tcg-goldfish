#!/usr/bin/env node
// Headless Chrome end-to-end QA for the static export.
//
//   npm run build && npm run e2e
//
// Starts a tiny static server for out/ on a free port in 3200-3299, drives
// /usr/bin/google-chrome (override with CHROME_PATH) through each scenario
// with playwright-core, writes screenshots to ../tcg-goldfish-screenshots/
// (override with SCREENSHOT_DIR) and stops the server at the end.
// Any console error, uncaught page error or HTTP response >= 400 fails the
// scenario. Exit code is non-zero when any step fails.
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";

const ROOT = resolve("out");
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";
const SHOTS = resolve(process.env.SCREENSHOT_DIR || "../tcg-goldfish-screenshots");
const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844 };

if (!existsSync(join(ROOT, "index.html"))) {
  console.error("out/ not found — run `npm run build` first.");
  process.exit(1);
}
mkdirSync(SHOTS, { recursive: true });

// ── static server ───────────────────────────────────────────────────────────
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};

function handler(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  let p = normalize(join(ROOT, decodeURIComponent(url.pathname)));
  if (!p.startsWith(ROOT)) return res.writeHead(403).end();
  if (existsSync(p) && statSync(p).isDirectory()) p = join(p, "index.html");
  else if (!existsSync(p) && existsSync(p + ".html")) p += ".html";
  if (!existsSync(p)) {
    res.writeHead(404, { "Content-Type": TYPES[".html"] });
    return res.end("Not found");
  }
  const headers = { "Content-Type": TYPES[extname(p)] || "application/octet-stream" };
  if (p.endsWith("sw.js")) headers["Cache-Control"] = "no-cache";
  res.writeHead(200, headers);
  createReadStream(p).pipe(res);
}

async function listenOnFreePort() {
  for (let port = 3200; port <= 3299; port++) {
    const server = createServer(handler);
    const ok = await new Promise((done) => {
      server.once("error", () => done(false));
      server.listen(port, "127.0.0.1", () => done(true));
    });
    if (ok) return { server, port };
  }
  throw new Error("No free port in 3200-3299");
}

// ── tiny step runner ────────────────────────────────────────────────────────
const results = [];
let current;

const ONLY = process.env.QA_ONLY; // optional substring filter on scenario names

async function scenario(name, fn) {
  if (ONLY && !name.toLowerCase().includes(ONLY.toLowerCase())) return;
  current = { name, passed: 0, failed: 0, failures: [] };
  results.push(current);
  console.log(`\n▶ ${name}`);
  try {
    await fn();
  } catch (e) {
    // A failed step aborts the rest of its scenario (later steps depend on it).
    if (!e.__stepFailure) {
      current.failed++;
      current.failures.push(`scenario aborted: ${e.message}`);
      console.log(`  ✗ scenario aborted: ${e.message}`);
    }
  }
  console.log(`  ${current.failed ? "✗" : "✓"} ${name}: ${current.passed} passed, ${current.failed} failed`);
}

async function step(name, fn) {
  try {
    await fn();
    current.passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    current.failed++;
    const msg = `${name}: ${(e.message || String(e)).split("\n")[0]}`;
    current.failures.push(msg);
    console.log(`  ✗ ${msg}`);
    if (process.env.QA_DEBUG) console.log(e.stack);
    e.__stepFailure = true;
    throw e;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function eq(actual, expected, what) {
  if (actual !== expected) throw new Error(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

// ── browser helpers ─────────────────────────────────────────────────────────
let browser, origin;

/** New context + page that records console errors, page errors and HTTP >= 400. */
async function openPage(viewport = DESKTOP) {
  const context = await browser.newContext({ viewport, baseURL: origin, serviceWorkers: "block" });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const problems = watch(page);
  return { context, page, problems };
}

function watch(page) {
  const problems = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console.error: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  // Navigations legitimately abort in-flight requests (ERR_ABORTED); anything
  // else, e.g. a request that escapes the service worker offline, is a failure.
  page.on("requestfailed", (r) => {
    const why = r.failure()?.errorText ?? "";
    if (!why.includes("ERR_ABORTED")) problems.push(`request failed (${why}): ${r.method()} ${r.url()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });
  return problems;
}

async function noProblems(problems) {
  await step("no console errors, page errors or HTTP >= 400", async () => {
    assert(problems.length === 0, problems.join(" | "));
  });
}

const tid = (page, id) => page.getByTestId(id);
const count = (page, id) => tid(page, id).count();
const text = async (page, id) => (await tid(page, id).first().innerText()).trim();
const num = async (page, id) => Number(await text(page, id));
const attr = async (page, id, a) => tid(page, id).first().getAttribute(a);
const numAttr = async (page, id, a) => Number(await attr(page, id, a));

async function fits(page, width) {
  const w = await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth));
  assert(w <= width, `page is ${w}px wide (> ${width}px): horizontal overflow`);
}

/** Every point of the dialog (12×12 grid) must hit the dialog itself, not something painted over it. */
async function modalOnTop(page, id) {
  const covered = await tid(page, id).evaluate((dialog) => {
    const r = dialog.getBoundingClientRect();
    const hits = [];
    for (let i = 1; i < 12; i++)
      for (let j = 1; j < 12; j++) {
        const el = document.elementFromPoint(r.left + (r.width * i) / 12, r.top + (r.height * j) / 12);
        if (el && !dialog.contains(el)) hits.push(el.getAttribute("data-testid") || el.tagName);
      }
    return [...new Set(hits)];
  });
  assert(covered.length === 0, `modal ${id} is covered by: ${covered.join(", ")}`);
}

/**
 * Select each hand card in turn (prefix for two-sided boards) and stop at the
 * first whose action panel satisfies `want(panelText)` and whose `buttonId`
 * is enabled. Returns true if found (card is left selected).
 */
async function selectHandCard(page, want, buttonId, prefix = "") {
  const n = await count(page, `${prefix}hand-card`);
  for (let i = 0; i < n; i++) {
    await tid(page, `${prefix}hand-card`).nth(i).click();
    const panel = tid(page, `${prefix}hand-actions`);
    const info = await panel.innerText();
    if (want(info) && (await tid(page, `${prefix}${buttonId}`).isEnabled())) return true;
    await tid(page, `${prefix}hand-card`).nth(i).click(); // deselect
  }
  return false;
}

async function freshStorage(page, path) {
  await page.goto(path);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

// ── scenarios ───────────────────────────────────────────────────────────────
async function fwSolo() {
  const { context, page, problems } = await openPage();
  try {
    await step("load /fusion-world/solo/ with 6-card hand and 8 life", async () => {
      await freshStorage(page, "/fusion-world/solo/");
      await tid(page, "go-first").click();
      await tid(page, "hand-card").first().waitFor();
      eq(await count(page, "hand-card"), 6, "hand size");
      eq(await num(page, "life-count"), 8, "life");
      eq(await num(page, "deck-count"), 36, "deck");
    });

    await step("mulligan redraws 6 and is then disabled", async () => {
      assert(await tid(page, "mulligan").isEnabled(), "mulligan should be enabled at setup");
      await tid(page, "mulligan").click();
      eq(await count(page, "hand-card"), 6, "hand after mulligan");
      eq(await num(page, "deck-count"), 36, "deck after mulligan");
      eq(await num(page, "life-count"), 8, "life untouched");
      assert(await tid(page, "mulligan").isDisabled(), "only one mulligan allowed");
    });

    await step("start turn 1 (going first: no draw)", async () => {
      await tid(page, "next-turn").click();
      assert(/Turn 1/.test(await text(page, "turn-indicator")), "turn indicator shows Turn 1");
      eq(await count(page, "hand-card"), 6, "no draw on first player's turn 1");
      assert(await tid(page, "leader-attack").isDisabled(), "no leader attack on first player's turn 1");
    });

    await step("charge energy once per turn", async () => {
      await tid(page, "hand-card").first().click();
      await tid(page, "charge").click();
      eq(await count(page, "energy-card"), 1, "energy");
      eq(await count(page, "hand-card"), 5, "hand after charge");
      await tid(page, "hand-card").first().click();
      assert(await tid(page, "charge").isDisabled(), "second charge disabled");
      await tid(page, "hand-card").first().click();
    });

    await step("play a battle card by paying energy", async () => {
      let played = false;
      for (let turn = 0; turn < 8 && !played; turn++) {
        if (await selectHandCard(page, (t) => /· BATTLE ·/.test(t), "play-card")) {
          const energyBefore = await page.locator('[data-testid="energy-card"][data-rested="false"]').count();
          const cost = Number(/cost (\d+)/.exec(await tid(page, "hand-actions").innerText())[1]);
          await tid(page, "play-card").click();
          eq(await count(page, "battle-card"), 1, "battle area");
          const energyAfter = await page.locator('[data-testid="energy-card"][data-rested="false"]').count();
          eq(energyAfter, energyBefore - cost, "active energy after paying");
          played = true;
        } else {
          await tid(page, "next-turn").click();
          await tid(page, "hand-card").first().click();
          await tid(page, "charge").click();
        }
      }
      assert(played, "no affordable battle card within 8 turns");
    });

    await step("combo card raises the combo calculator total", async () => {
      const before = await numAttr(page, "combo-total", "data-value");
      let found = false;
      for (let i = 0; i < 12 && !found; i++) {
        found = await selectHandCard(page, (t) => /combo \+\d/.test(t), "combo");
        if (!found) await tid(page, "draw").click();
      }
      assert(found, "no combo card found after drawing 12");
      const bonus = Number(/combo \+(\d+)K/.exec(await tid(page, "hand-actions").innerText())[1]) * 1000;
      await tid(page, "combo").click();
      eq(await count(page, "combo-card"), 1, "combo area");
      eq(await numAttr(page, "combo-total", "data-value"), before + bonus, "combo total");
      await tid(page, "buff-5000").click();
      eq(await numAttr(page, "combo-total", "data-value"), before + bonus + 5000, "total with +5K buff");
    });

    await step("take life 4 times (8 → 4), life cards go to hand", async () => {
      const hand = await count(page, "hand-card");
      assert(await tid(page, "awaken").isDisabled(), "awaken disabled at 8 life");
      for (let i = 0; i < 4; i++) await tid(page, "take-life").click();
      eq(await num(page, "life-count"), 4, "life");
      eq(await count(page, "hand-card"), hand + 4, "hand gained life cards");
    });

    await step("awaken at 4 life", async () => {
      const before = await text(page, "leader-power");
      await tid(page, "awaken").click();
      const back = await tid(page, "leader").locator("img").getAttribute("src");
      assert(back.endsWith("_b.webp"), "awakened leader should show back art");
      await page.getByText("AWAKENED", { exact: true }).waitFor();
      assert(await tid(page, "awaken").isDisabled(), "awaken only once");
      assert((await text(page, "leader-power")) !== before, "leader power changes on awaken");
    });

    await step("undo reverts awaken, then the last damage", async () => {
      await tid(page, "undo").click();
      eq(await page.getByText("AWAKENED", { exact: true }).count(), 0, "awakened badge after undo");
      assert(await tid(page, "awaken").isEnabled(), "awaken available again");
      await tid(page, "undo").click();
      eq(await num(page, "life-count"), 5, "life after second undo");
      assert(await tid(page, "awaken").isDisabled(), "awaken disabled at 5 life");
      await tid(page, "take-life").click();
      await tid(page, "awaken").click();
      await capture(page, "fw-solo");
    });

    await step("curve lab: probabilities, turn table and charts", async () => {
      await page.goto("/fusion-world/lab/");
      await tid(page, "lab-turn-table").waitFor();
      const pOpen = await numAttr(page, "lab-p-open", "data-value");
      const pMull = await numAttr(page, "lab-p-mull", "data-value");
      assert(pOpen > 0 && pOpen <= 1, `P(open) in (0,1]: ${pOpen}`);
      assert(pMull >= pOpen && pMull <= 1, `P(mull) ≥ P(open): ${pMull} vs ${pOpen}`);
      assert((await tid(page, "lab-turn-table").locator("tbody tr").count()) > 0, "turn table has rows");
      await tid(page, "cost-curve").waitFor();
      await tid(page, "combo-dist").waitFor();
      await tid(page, "lab-k").fill("2");
      const pOpen2 = await numAttr(page, "lab-p-open", "data-value");
      assert(pOpen2 < pOpen, `P(≥2) < P(≥1): ${pOpen2} vs ${pOpen}`);
      await tid(page, "lab-k").fill("1");
      await capture(page, "fw-odds");
    });

    await noProblems(problems);
  } finally {
    await context.close();
  }
}

async function fwVersus() {
  const { context, page, problems } = await openPage();
  try {
    await step("load split two-sided board at 1280px", async () => {
      await freshStorage(page, "/fusion-world/versus/");
      await tid(page, "split-board").waitFor();
      await tid(page, "first-p1").click();
      eq(await count(page, "p1-hand-card"), 6, "P1 hand");
      eq(await count(page, "p2-hand-card"), 6, "P2 hand");
      eq(await num(page, "p1-life-count"), 8, "P1 life");
    });

    await step("both players mulligan before Begin", async () => {
      await tid(page, "p1-board-mulligan").click();
      await tid(page, "p2-board-mulligan").click();
      eq(await count(page, "p1-board-mulligan"), 0, "P1 mulligan used");
      eq(await count(page, "p2-board-mulligan"), 0, "P2 mulligan used");
    });

    await step("Begin: P1 turn 1, charge", async () => {
      await tid(page, "next-turn").click();
      assert(/P1 to act/.test(await text(page, "match-status")), "P1 to act");
      eq(await count(page, "p1-hand-card"), 6, "P1 no draw turn 1");
      await tid(page, "p1-hand-card").first().click();
      await tid(page, "p1-charge").click();
      eq(await count(page, "p1-energy-card"), 1, "P1 energy");
    });

    await step("End turn: P2 draws, charges and attacks P1", async () => {
      await tid(page, "next-turn").click();
      assert(/P2 to act/.test(await text(page, "match-status")), "P2 to act");
      eq(await count(page, "p2-hand-card"), 7, "P2 drew 1");
      await tid(page, "p2-hand-card").first().click();
      await tid(page, "p2-charge").click();
      eq(await count(page, "p2-energy-card"), 1, "P2 energy");
      assert(await tid(page, "p1-leader-attack").isDisabled(), "inactive player cannot attack");
      await tid(page, "p2-leader-attack").click();
      eq(await attr(page, "p2-leader", "data-rested"), "true", "P2 leader rested");
      await tid(page, "p1-take-life").click();
      eq(await num(page, "p1-life-count"), 7, "P1 took 1 damage");
    });

    await step("inactive player's modal is on top and clickable in split view", async () => {
      // Centre P2's (positioned) leader tile so it sits behind the dialog.
      await tid(page, "p2-leader").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await tid(page, "p1-drop-open").click();
      await tid(page, "p1-drop-modal").waitFor();
      await modalOnTop(page, "p1-drop-modal");
      await tid(page, "modal-close").click();
      eq(await count(page, "p1-drop-modal"), 0, "drop modal closed");
    });

    await step("shared undo history covers both boards", async () => {
      await tid(page, "undo").click();
      eq(await num(page, "p1-life-count"), 8, "P1 life after undo");
      await tid(page, "p1-take-life").click();
      await capture(page, "fw-two-sided");
    });

    await noProblems(problems);
  } finally {
    await context.close();
  }
}

async function opSolo() {
  const { context, page, problems } = await openPage();
  try {
    let life;
    await step("load /one-piece/solo/ with 5-card hand, leader life and 10 DON!!", async () => {
      await freshStorage(page, "/one-piece/solo/");
      await tid(page, "go-first").click();
      await tid(page, "hand-card").first().waitFor();
      eq(await count(page, "hand-card"), 5, "hand");
      life = await num(page, "life-count");
      assert(life === 4 || life === 5, `leader life 4/5, got ${life}`);
      eq(await numAttr(page, "don-count", "data-deck"), 10, "DON!! deck");
    });

    await step("mulligan redraws 5 and is then disabled", async () => {
      await tid(page, "mulligan").click();
      eq(await count(page, "hand-card"), 5, "hand after mulligan");
      eq(await num(page, "life-count"), life, "life untouched");
      assert(await tid(page, "mulligan").isDisabled(), "only one mulligan");
    });

    await step("DON!! phase: +1 on first player's turn 1, +2 after", async () => {
      await tid(page, "next-turn").click();
      eq(await numAttr(page, "don-count", "data-active"), 1, "DON!! active T1");
      eq(await numAttr(page, "don-count", "data-deck"), 9, "DON!! deck T1");
      eq(await count(page, "hand-card"), 5, "no draw T1 going first");
      await tid(page, "attack-warning").waitFor();
      assert(await tid(page, "leader-attack").isDisabled(), "no attack on first player's turn 1");
      await tid(page, "next-turn").click();
      eq(await numAttr(page, "don-count", "data-active"), 3, "DON!! active T2");
      eq(await numAttr(page, "don-count", "data-deck"), 7, "DON!! deck T2");
      eq(await count(page, "hand-card"), 6, "draw on T2");
    });

    await step("attach DON!! to leader: +1000 power", async () => {
      const before = await numAttr(page, "leader-power", "data-value");
      await tid(page, "leader-don").click();
      eq(await numAttr(page, "leader-power", "data-value"), before + 1000, "leader power");
      eq(await numAttr(page, "don-count", "data-active"), 2, "DON!! active after attach");
      eq(await numAttr(page, "don-count", "data-field"), 3, "DON!! on field");
    });

    await step("play a character by resting DON!!", async () => {
      let played = false;
      for (let turn = 0; turn < 6 && !played; turn++) {
        if (await selectHandCard(page, (t) => /· CHARACTER ·/.test(t), "play-card")) {
          const active = await numAttr(page, "don-count", "data-active");
          const cost = Number(/cost (\d+)/.exec(await tid(page, "hand-actions").innerText())[1]);
          await tid(page, "play-card").click();
          eq(await count(page, "character-card"), 1, "characters");
          eq(await attr(page, "character-slot", "data-filled"), "true", "slot 1 filled");
          eq(await numAttr(page, "don-count", "data-active"), active - cost, "DON!! rested for cost");
          played = true;
        } else await tid(page, "next-turn").click();
      }
      assert(played, "no affordable character within 6 turns");
    });

    await step("counter calculator: attack and defend modes", async () => {
      await tid(page, "leader").click();
      await tid(page, "calc-mode-attack").click();
      const atk = await numAttr(page, "attack-power", "data-value");
      await tid(page, "opp-power").fill(String(atk));
      eq(await attr(page, "battle-result", "data-success"), "true", "equal power succeeds");
      await tid(page, "opp-power").fill(String(atk + 1000));
      eq(await attr(page, "battle-result", "data-success"), "false", "higher defender stops attack");

      await tid(page, "calc-mode-defend").click();
      eq(await numAttr(page, "counter-total", "data-value"), 0, "counter total starts at 0");
      // Character counters are free; event counters also need DON!! for their cost.
      const characterCounter = page.locator('[data-testid="counter-option"][data-type="CHARACTER"]');
      for (let i = 0; i < 10 && (await characterCounter.count()) === 0; i++) await tid(page, "draw").click();
      assert((await characterCounter.count()) > 0, "no character counter cards in hand");
      const base = await numAttr(page, "defense-power", "data-value");
      await tid(page, "incoming-power").fill(String(base));
      eq(await attr(page, "battle-result", "data-success"), "true", "unblocked attack hits");
      const option = characterCounter.first();
      const label = Number(/\+(\d+)K/.exec(await option.innerText())[1]) * 1000;
      await option.click();
      const ct = await numAttr(page, "counter-total", "data-value");
      eq(ct, label, "counter total matches the selected card's counter");
      eq(await numAttr(page, "defense-power", "data-value"), base + ct, "defense power includes counter");
      eq(await attr(page, "battle-result", "data-success"), "false", "counter stops the attack");
      const hand = await count(page, "hand-card");
      const trash = await num(page, "trash-count");
      await tid(page, "use-counters").click();
      eq(await count(page, "hand-card"), hand - 1, "counter left hand");
      eq(await num(page, "trash-count"), trash + 1, "counter in trash");
    });

    await step("take life: plain damage moves the top Life card to hand", async () => {
      await tid(page, "trigger-check").uncheck();
      const before = await num(page, "life-count");
      const hand = await count(page, "hand-card");
      await tid(page, "take-life").click();
      eq(await count(page, "trigger-modal"), 0, "no trigger modal with Triggers off");
      eq(await num(page, "life-count"), before - 1, "life");
      eq(await count(page, "hand-card"), hand + 1, "life card to hand");
      await tid(page, "trigger-check").check();
    });

    await step("take life onto a [Trigger] card: modal, Undo from modal, add to hand", async () => {
      // Put Gum-Gum Fire-Fist Pistol Red Hawk (OP01-026, real [Trigger]) on top of Life via deck search → hand → To life.
      const robin = page.locator('[data-testid="hand-card"][title^="OP01-026"]');
      if ((await robin.count()) === 0) {
        await tid(page, "deck-open").click();
        await tid(page, "deck-tab-search").click();
        await tid(page, "deck-search").fill("OP01-026");
        await tid(page, "deck-modal").getByRole("button", { name: "To hand" }).first().click();
        await tid(page, "modal-close").click();
      }
      await robin.first().click();
      await tid(page, "hand-actions").getByRole("button", { name: "To life" }).click();
      const before = await num(page, "life-count");
      const hand = await count(page, "hand-card");
      await tid(page, "take-life").click();
      await tid(page, "trigger-modal").waitFor();
      await modalOnTop(page, "trigger-modal");
      // The modal covers the bottom bar, so it carries its own Undo.
      await tid(page, "trigger-undo").click();
      eq(await count(page, "trigger-modal"), 0, "trigger modal closed by undo");
      eq(await num(page, "life-count"), before, "undo from trigger modal restores life");
      await tid(page, "take-life").click();
      await tid(page, "trigger-hand").click();
      eq(await num(page, "life-count"), before - 1, "life");
      eq(await count(page, "hand-card"), hand + 1, "trigger card added to hand");
      await capture(page, "op-solo");
    });

    await step("curve lab: odds, cost curve and counter distribution", async () => {
      await page.goto("/one-piece/lab/");
      await tid(page, "lab-turn-table").waitFor();
      const pOpen = await numAttr(page, "lab-p-open", "data-value");
      const pMull = await numAttr(page, "lab-p-mull", "data-value");
      assert(pOpen > 0 && pOpen <= 1 && pMull >= pOpen, `odds ${pOpen}/${pMull}`);
      await tid(page, "cost-curve").waitFor();
      await tid(page, "counter-dist").waitFor();
      assert((await text(page, "counter-summary")).length > 0, "counter summary text");
    });

    await noProblems(problems);
  } finally {
    await context.close();
  }
}

const IMPORT_LIST = `Leader: OP01-001 Roronoa Zoro
4x OP01-016 Nami
4x ST01-006
2x OP01-006
4x OP01-013
4x ST01-011
4x OP01-025
4x OP01-017
4x OP01-021
4x OP01-024
4x ST01-012
4x OP01-026
4x OP01-029
2x ST01-014
2x ST01-017`;

async function opVersus() {
  const { context, page, problems } = await openPage();
  try {
    await step("import a decklist in the deck builder", async () => {
      await freshStorage(page, "/one-piece/decks/");
      await tid(page, "deck-import-name").fill("E2E Imported Zoro");
      await tid(page, "deck-import-textarea").fill(IMPORT_LIST);
      await tid(page, "deck-import-button").click();
      const result = await text(page, "deck-import-result");
      assert(/Imported 50 cards \+ leader OP01-001/.test(result), `import result: ${result}`);
      eq(await count(page, "deck-import-error"), 0, "import errors");
      assert(/legal/i.test(await text(page, "deck-legal")), "imported deck is legal");
    });

    await step("quick-add auto-fills real stats from the bundled catalog", async () => {
      await tid(page, "quick-add").click();
      await tid(page, "card-number").fill("OP01-016");
      await tid(page, "card-catalog-hit").waitFor();
      eq(await tid(page, "card-name").inputValue(), "Nami", "catalog name");
      eq(await tid(page, "card-cost").inputValue(), "1", "catalog cost");
      await tid(page, "card-number").fill("OP99-001");
      eq(await count(page, "card-catalog-hit"), 0, "unknown code is not a catalog hit");
      await tid(page, "modal-close").click();
    });

    await step("imported deck is selectable in two-sided mode", async () => {
      await page.goto("/one-piece/versus/");
      await tid(page, "split-board").waitFor();
      await tid(page, "deck-select-p1").selectOption({ label: "E2E Imported Zoro" });
      await tid(page, "first-p1").click();
      assert((await text(page, "p1-board")).includes("E2E Imported Zoro"), "P1 board shows imported deck");
      eq(await count(page, "p1-hand-card"), 5, "P1 hand");
      eq(await num(page, "p1-life-count"), 5, "single-colour leader: 5 life");
    });

    await step("Begin: P1 turn 1 gets 1 DON!!, end turn: P2 gets 2", async () => {
      await tid(page, "next-turn").click();
      eq(await numAttr(page, "p1-don-count", "data-active"), 1, "P1 DON!!");
      await tid(page, "next-turn").click();
      eq(await numAttr(page, "p2-don-count", "data-active"), 2, "P2 DON!!");
      eq(await count(page, "p2-hand-card"), 6, "P2 drew 1");
    });

    await step("inactive player's modal is on top and clickable in split view", async () => {
      // Centre P2's (positioned) leader tile so it sits behind the dialog.
      await tid(page, "p2-leader").evaluate((el) => el.scrollIntoView({ block: "center" }));
      await tid(page, "p1-trash-open").click();
      await tid(page, "p1-trash-modal").waitFor();
      await modalOnTop(page, "p1-trash-modal");
      await tid(page, "modal-close").click();
      eq(await count(page, "p1-trash-modal"), 0, "trash modal closed");
    });

    await step("cross-board battle: P2 leader attacks P1 leader", async () => {
      await tid(page, "match-toggle").click();
      await tid(page, "match-battle").waitFor();
      await tid(page, "p2-leader-don").click();
      const life = await num(page, "p1-life-count");
      eq(await numAttr(page, "match-counter-total", "data-value"), 0, "no counters selected");
      eq(await attr(page, "match-battle-result", "data-success"), "true", "attack hits");
      await tid(page, "match-battle-resolve").click();
      if (await tid(page, "p1-trigger-modal").isVisible()) await tid(page, "p1-trigger-hand").click();
      eq(await num(page, "p1-life-count"), life - 1, "P1 life after battle");
      eq(await attr(page, "p2-leader", "data-rested"), "true", "attacker rested");
    });

    await step("undo restores P1 life", async () => {
      const life = await num(page, "p1-life-count");
      await tid(page, "undo").click();
      if (await tid(page, "p1-trigger-modal").isVisible()) await tid(page, "p1-trigger-undo").click();
      eq(await num(page, "p1-life-count"), life + 1, "P1 life after undo");
      await tid(page, "match-toggle").click();
      await capture(page, "op-two-sided");
    });

    await noProblems(problems);
  } finally {
    await context.close();
  }
}

async function waitForDeckArt(page) {
  await page.waitForFunction(() => {
    const match = document.querySelector('[data-testid="deck-art"]')?.textContent.match(/Art offline (\d+)\/(\d+)/);
    return match && Number(match[1]) > 0 && match[1] === match[2];
  }, null, { timeout: 45000 });
}

async function waitForArt(page) {
  await page.waitForFunction(() => [...document.images].every(img => {
    const r = img.getBoundingClientRect();
    return !r.width || r.bottom <= 0 || r.top >= innerHeight || (img.complete && img.naturalWidth > 0);
  }), null, { timeout: 30000 });
  await page.evaluate(async () => {
    await Promise.all([...document.images].filter(img => {
      const r = img.getBoundingClientRect();
      return r.width && r.bottom > 0 && r.top < innerHeight;
    }).map(img => img.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function capture(page, name) {
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await waitForArt(page);
  await page.screenshot({ path: join(SHOTS, name + ".png") });
}

async function checkPortrait(page, sheet = false) {
  await fits(page, MOBILE.width);
  await waitForArt(page);
  const errors = await page.evaluate((sheet) => {
    const board = document.querySelector('[data-testid="board"]');
    const root = sheet ? board.querySelector(".action-sheet") : board;
    const dock = document.querySelector("nav.fixed").getBoundingClientRect();
    const errors = [];
    for (const el of [root, ...root.querySelectorAll("*")]) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom <= 0 || r.top >= innerHeight) continue;
      if (r.bottom > dock.top + 0.5) errors.push(`${el.tagName} ${el.dataset.testid} bottom ${r.bottom} > ${dock.top}`);
      if (el.matches("[data-card-name]")) {
        const style = getComputedStyle(el);
        if (style.wordBreak !== "normal" || style.overflowWrap !== "normal" || style.hyphens !== "none")
          errors.push("Unsafe wrapping: " + el.textContent);
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          for (const match of node.data.matchAll(/\S+/g)) {
            const range = new Range();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            if (new Set([...range.getClientRects()].map(r => r.top)).size > 1)
              errors.push("Split word: " + match[0]);
          }
        }
      }
    }
    for (const tile of root.querySelectorAll(".card-tile")) {
      if (tile.offsetWidth && !tile.querySelector("img")) errors.push("Missing art: " + tile.title);
    }
    return errors;
  }, sheet);
  assert(!errors.length, errors.join(" | "));
}

async function portrait(fw) {
  const game = fw ? "fusion-world" : "one-piece";
  const short = fw ? "fw" : "op";
  const { context, page, problems } = await openPage(MOBILE);
  const field = fw ? "battle-card" : "character-card";
  const unit = page.locator(`[data-testid="hand-card"][data-type="${fw ? "BATTLE" : "CHARACTER"}"]`);
  const closeSheet = () => page.getByRole("button", { name: "Close actions" }).click();
  try {
    await step("hand sheet above dock, inspection and full art", async () => {
      await page.goto(`/${game}/solo/`);
      await tid(page, "hand-card").first().waitFor();
      await tid(page, "next-turn").click();
      await tid(page, "next-turn").click();
      await tid(page, "hand-card").first().click();
      await checkPortrait(page, true);
      await page.locator(".action-sheet").getByTestId("inspect").click();
      await modalOnTop(page, "card-inspect");
      await waitForArt(page);
      await tid(page, "modal-close").click();
      if (fw) await tid(page, "charge").click();
      else await closeSheet();
    });
    await step("long-press inspects without playing or selecting", async () => {
      await tid(page, "hand-card").first().click({ delay: 600 });
      await tid(page, "card-inspect").waitFor();
      await tid(page, "modal-close").click();
      eq(await count(page, "hand-actions"), 0, "no actions after long press");
    });
    await step("play three cards and inspect field actions", async () => {
      for (let i = 0; i < 3; i++) {
        for (let n = 0; n < 15 && !(await unit.count()); n++) await tid(page, "draw").click();
        await unit.first().click();
        await tid(page, "hand-actions").getByRole("button", { name: "Play free" }).click();
        eq(await count(page, field), i + 1, "field count");
      }
      await tid(page, field).first().click();
      await checkPortrait(page, true);
      await closeSheet();
      while (await count(page, "hand-card") < 5) await tid(page, "draw").click();
    });
    await step("automatic prefetch completes for the active deck", async () => {
      await waitForDeckArt(page);
    });
    await step("populated board has decoded art, intact words and no dock overlap", async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await checkPortrait(page);
      await capture(page, short + "-mobile");
      const hand = await tid(page, "hand-card").first().boundingBox();
      assert(hand.y + hand.height <= (await page.locator("nav.fixed").boundingBox()).y, "hand behind dock");
    });
    await step("inspect leader and check calculator toggle", async () => {
      await page.locator(".leader-actions").getByTestId("inspect").click();
      await modalOnTop(page, "card-inspect");
      const art = tid(page, "card-inspect").locator("img");
      await art.waitFor();
      if (fw) {
        await capture(page, "fw-inspect-mobile");
        const front = await art.getAttribute("src");
        await tid(page, "inspect-flip").click();
        await waitForArt(page);
        assert(await art.getAttribute("src") !== front, "awakened image did not change");
      }
      await tid(page, "modal-close").click();
      eq(await attr(page, "hud-toggle", "aria-expanded"), "false", "initial HUD");
      if (fw) {
        while (!(await unit.count()) && await num(page, "deck-count")) await tid(page, "draw").click();
        await unit.first().click();
        await tid(page, "combo").click();
      } else {
        const options = tid(page, "hand-card").filter({ hasText: /\+\d+K/ });
        while (!(await options.count()) && await num(page, "deck-count")) await tid(page, "draw").click();
        await options.first().click();
        await tid(page, "select-counter").click();
        assert(await numAttr(page, "counter-total", "data-value") > 0, "counter missing from HUD");
      }
      eq(await attr(page, "hud-toggle", "aria-expanded"), "true", "active HUD");
      await tid(page, "hud-toggle").click();
      eq(await attr(page, "hud-toggle", "aria-expanded"), "false", "HUD can be tucked away");
      await fits(page, MOBILE.width);
    });
    await step("two-sided, decks and lab fit at 390px", async () => {
      for (const path of [`/${game}/versus/`, `/${game}/decks/`, `/${game}/lab/`, "/"]) {
        await page.goto(path);
        await page.locator("main").waitFor();
        await fits(page, MOBILE.width);
      }
    });
    await noProblems(problems);
  } finally {
    await context.close();
  }
}

async function offline() {
  // Service workers must be allowed here.
  const context = await browser.newContext({ viewport: DESKTOP, baseURL: origin });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const problems = watch(page);
  try {
    await step("first load installs the service worker and precaches", async () => {
      await page.goto("/");
      await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
      const n = await page.evaluate(async () => {
        const keys = await caches.keys();
        const cache = await caches.open(keys.find((k) => k.startsWith("tcg-goldfish-")));
        return (await cache.keys()).length;
      });
      assert(n > 20, `precache has ${n} entries`);
    });
    await step("visit FW solo online, then reload it offline", async () => {
      await page.goto("/fusion-world/solo/");
      await tid(page, "hand-card").first().waitFor();
      await tid(page, "deck-art").click();
      await waitForDeckArt(page);
      await waitForArt(page);
      await context.setOffline(true);
      await page.reload();
      await tid(page, "hand-card").first().waitFor();
      eq(await count(page, "hand-card"), 6, "hand after offline reload");
      await tid(page, "leader").locator("img").waitFor();
      await waitForArt(page);
      await page.locator(".leader-actions").getByTestId("inspect").click();
      await tid(page, "inspect-flip").click();
      await waitForArt(page);
      eq(await tid(page, "card-inspect").locator("img").count(), 1, "awakened art cached offline");
      await tid(page, "modal-close").click();
      await tid(page, "next-turn").click();
      assert(/Turn 1/.test(await text(page, "turn-indicator")), "game still playable offline");
    });
    await step("navigate to uncached-in-session OP solo while offline", async () => {
      await page.goto("/one-piece/solo/");
      await tid(page, "hand-card").first().waitFor();
      eq(await count(page, "hand-card"), 5, "OP hand offline");
      eq(await page.locator(".card-tile img").count(), 0, "uncached art requests offline");
      eq(await page.locator(".card-tile:visible [data-card-name]").count(), 6, "fallback frames");
    });
    await noProblems(problems);
  } finally {
    await context.setOffline(false).catch(() => {});
    await context.close();
  }
}

// ── main ────────────────────────────────────────────────────────────────────
const { server, port } = await listenOnFreePort();
origin = `http://127.0.0.1:${port}`;
console.log(`Static server: ${origin} (out/)  ·  Chrome: ${CHROME}  ·  Screenshots: ${SHOTS}`);
let exitCode = 1;
try {
  browser = await chromium.launch({ executablePath: CHROME, headless: true });
  await scenario("FW Solo Goldfish", fwSolo);
  await scenario("FW Two-Sided Self-Test", fwVersus);
  await scenario("OP Solo Goldfish", opSolo);
  await scenario("OP Two-Sided + decklist import", opVersus);
  await scenario("FW Solo mobile 390x844", () => portrait(true));
  await scenario("OP Solo mobile 390x844", () => portrait(false));
  await scenario("Offline (service worker)", offline);

  console.log("\n── Summary ──");
  let passed = 0, failed = 0;
  for (const r of results) {
    passed += r.passed;
    failed += r.failed;
    console.log(`${r.failed ? "FAIL" : "PASS"}  ${r.name}: ${r.passed}/${r.passed + r.failed} steps`);
    for (const f of r.failures) console.log(`        - ${f}`);
  }
  console.log(`Total: ${passed} passed, ${failed} failed`);
  exitCode = failed ? 1 : 0;
} finally {
  await browser?.close();
  const closed = new Promise((done) => server.close(done));
  server.closeAllConnections();
  await closed;
  console.log(`Static server on port ${port} stopped.`);
}
process.exit(exitCode);
