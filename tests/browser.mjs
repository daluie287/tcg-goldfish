// Run after npm run build. Uses local Chrome or CHROME_PATH, no external site.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";

const origin = "http://localhost:3281";
let browser, server;
before(async () => {
  server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: "3281" }, stdio: ["ignore", "pipe", "inherit"] });
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => { throw new Error("Static server failed to start"); }),
  ]);
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
});
after(async () => {
  await browser?.close();
  server?.kill();
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test(`offline export, layout, persistence and hot-seat controls at ${viewport.width}px`, async (t) => {
    const context = await browser.newContext({ viewport, baseURL: origin });
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const id = (name) => page.getByTestId(name);
    const click = (name) => id(name).first().click();
    async function fits() {
      const width = await page.evaluate(() => Math.max(document.body.scrollWidth, document.documentElement.scrollWidth));
      assert.ok(width <= viewport.width, `${page.url()} overflows to ${width}px`);
    }
    await page.goto("/");
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    const files = JSON.parse(readFileSync("out/sw.js", "utf8").split("\n")[0].split(" = ")[1].slice(0, -1));
    const cached = await page.evaluate(async () => {
      const cache = await caches.open((await caches.keys())[0]);
      return (await cache.keys()).map((r) => new URL(r.url).pathname).sort();
    });
    assert.deepEqual(cached, files);
    await context.setOffline(true);
    await page.reload();
    await fits();

    for (const game of ["fusion-world", "one-piece"]) {
      const fw = game === "fusion-world";
      const prefix = fw ? "FB" : "OP";
      await page.goto(`/${game}/`);
      await fits();
      await page.goto(`/${game}/solo?offline=1`);
      await click("next-turn");
      assert.equal(await id("leader-attack").isDisabled(), true);
      if (fw) {
        await click("go-second");
        await click("next-turn");
        await click("pay-1");
        assert.equal(await id("energy-marker").isDisabled(), true);
      }
      await page.goto(`/${game}/decks/`);
      const long = "W".repeat(80);
      await id("deck-import-name").fill(long);
      await id("deck-import-textarea").fill(`Leader: ${prefix}99-001 ${long}\r\n${prefix}99-002 ${long} x4`);
      await click("deck-import-button");
      await id("deck-import-result").waitFor();
      await fits();
      await click("quick-add");
      await id("card-number").fill(prefix + "99-020");
      await id("card-name").fill("Test");
      await id("card-cost").fill("1.5");
      await click("card-save");
      await id("card-editor").getByText(/whole numbers/).waitFor();
      await click("modal-close");
      await click("play-deck");
      await id("hand-card").first().waitFor();
      assert.equal(await id("hand-card").count(), 4);
      await click("hand-card");
      await fits();
      await click("reset");
      assert.equal(await id("hand-actions").count(), 0);
      await click("next-turn");
      await page.reload();
      assert.match(await id("turn-indicator").innerText(), /Turn 1/);
      await click("mode-toggle-versus");
      await click("next-turn");
      await fits();
      await click("next-turn");
      await click("undo");
      if (viewport.width === 390) {
        await id("p1-board").waitFor();
        await click("perspective-p2");
        assert.equal(await id("p1-board").count(), 0);
      } else await id("split-board").waitFor();
      await fits();
      await page.goto(`/${game}/lab/`);
      await id("lab-k").fill("1.5");
      await id("lab-turn-table").waitFor();
      await fits();
    }
    assert.deepEqual(errors, []);
  });
}

test("same-deck counter selections stay with their seat and hidden defender triggers open on mobile", async (t) => {
  const page = await browser.newPage({ baseURL: origin, viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  const id = (name) => page.getByTestId(name);
  await page.goto("/one-piece/decks/");
  // Ten copies of Carrot (catalog trigger and +1000 counter) guarantee a full opening hand and life.
  await id("deck-import-textarea").fill("Leader: OP01-001\n10xOP01-009");
  await id("deck-import-button").click();
  await id("deck-import-result").waitFor();
  await page.goto("/one-piece/versus/");
  await id("deck-select-p2").selectOption(await id("deck-select-p1").inputValue());
  await id("next-turn").click();
  await id("match-toggle").click();
  for (const option of await id("match-counter-option").all()) await option.click();
  assert.equal(await id("match-counter-total").getAttribute("data-value"), "5000");
  await id("next-turn").click();
  assert.equal(await id("match-counter-total").getAttribute("data-value"), "0");
  await id("match-battle-resolve").click();
  await id("p1-trigger-hand").click();
  await id("p2-board").waitFor();
  await id("undo").click();
  await id("p1-trigger-modal").waitFor();
});

test("a damaged save cannot prevent either client board from loading", async (t) => {
  const page = await browser.newPage({ baseURL: origin });
  t.after(() => page.close());
  page.setDefaultTimeout(5000);
  await page.goto("/");
  await page.evaluate(() => {
    for (const scope of ["fw", "op"]) {
      const key = `tcg-goldfish:v1:${scope}:`;
      const partial = { version: 1, hand: [], characters: [], donDeck: 10 };
      localStorage.setItem(key + "solo-game", JSON.stringify({ version: 1, deckId: "bad", state: partial }));
      localStorage.setItem(key + "versus-game", JSON.stringify({ version: 1, state: { version: 1, players: { P1: partial, P2: partial } } }));
    }
  });
  for (const game of ["fusion-world", "one-piece"]) {
    await page.goto(`/${game}/solo/`);
    await page.getByTestId("hand-card").first().waitFor();
    assert.equal(await page.getByTestId("hand-card").count(), game === "fusion-world" ? 6 : 5);
    await page.goto(`/${game}/versus/`);
    await page.getByTestId("p1-board").waitFor();
    await page.getByTestId("p2-board").waitFor();
  }
});
