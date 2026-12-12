import { afterEach, expect, it, vi } from "vitest";
import { artSrc, cacheArt, isArtCached, retryBrokenArt, subscribeArt, isCardArtUrl, markArtBroken, refreshCachedArt, restoreArt, uniqueArtUrls } from "../src/core/card-art";
// @ts-expect-error The catalog CLI is plain JS.
import { fwImages, toOPRow } from "../scripts/sync-cards.mjs";

const fw = "https://www.dbs-cardgame.com/fw/images/cards/card/en/FB01-001_f.webp";
const op = "https://optcgapi.com/media/static/Card_Images/EB01-001.jpg";
afterEach(() => vi.unstubAllGlobals());

it("limits deduplicated art to HTTPS images on the two publishers", () => {
  for (const bad of [undefined, "", "invalid", op + ".js", op.replace("https", "http"), op.replace(".com", ".com.evil")])
    expect(isCardArtUrl(bad)).toBe(false);
  expect(uniqueArtUrls([fw, fw, null, "bad", op])).toEqual([fw, op]);
});

it("renders only cached art offline and suppresses broken images online", async () => {
  vi.stubGlobal("navigator", { onLine: false });
  vi.stubGlobal("caches", { has: async () => true, open: async () => ({ keys: async () => [{ url: fw }] }) });
  await refreshCachedArt();
  expect(artSrc(fw)).toBe(fw);
  expect(artSrc(op)).toBeNull();
  vi.stubGlobal("navigator", { onLine: true });
  expect(artSrc(op)).toBe(op);
  markArtBroken(op);
  expect(artSrc(op)).toBeNull();
});

it("resolves the matching front and awakened art from Bandai markup", () => {
  const html = ["002_f", "001_b", "001_f"].map(id => `<img src="../../images/cards/card/en/FB01-${id}.webp">`).join("");
  expect(fwImages("FB01-001", html, "https://www.dbs-cardgame.com/fw/en/cardlist/detail.php"))
    .toEqual({ front: fw, back: fw.replace("_f.", "_b.") });
});

it("takes the published OP image and ignores malformed URLs", () => {
  const row = { card_set_id: "EB01-001", card_type: "Leader", card_color: "Red", card_name: "Test" };
  expect(toOPRow({ ...row, card_image: op }).img).toBe(op);
  expect(toOPRow({ ...row, card_image: "bad" }).img).toBeUndefined();
});

it("backfills older saves without changing a snapshot's custom text, stats or art", () => {
  const card = { number: "FB01-001", name: "Edited", power: 12345, image: "custom" };
  const save = { cards: { leader: card }, turn: 4 };
  const result = restoreArt(save, number => ({ number, image: fw, awakenedImage: "back" }));
  expect(result).toEqual({ cards: { leader: { ...card, awakenedImage: "back" } }, turn: 4 });
  expect(save.cards.leader).not.toHaveProperty("awakenedImage");
});

it("refreshes worker writes and evictions when the page goes offline", async () => {
  const events = new EventTarget();
  const navigator = { onLine: true };
  const urls = new Set([fw]);
  vi.stubGlobal("window", events);
  vi.stubGlobal("navigator", navigator);
  vi.stubGlobal("caches", {
    has: async () => urls.size > 0,
    open: async () => ({ keys: async () => [...urls].map(url => ({ url })) }),
  });
  const unsubscribe = subscribeArt(() => {});
  await refreshCachedArt();
  expect(isArtCached(fw)).toBe(true);
  const back = fw.replace("_f.", "_b.");
  urls.delete(fw);
  urls.add(back);
  navigator.onLine = false;
  events.dispatchEvent(new Event("offline"));
  await vi.waitFor(() => expect(artSrc(back)).toBe(back));
  expect(artSrc(fw)).toBeNull();
  urls.clear();
  await refreshCachedArt();
  expect(artSrc(back)).toBeNull();
  unsubscribe();
});

it("does not count an opaque image that failed decoding during a cache write", async () => {
  const url = "https://optcgapi.com/test.jpg";
  const cache = {
    match: async () => undefined,
    put: async () => markArtBroken(url),
    delete: vi.fn(async () => true),
  };
  vi.stubGlobal("navigator", { onLine: true });
  vi.stubGlobal("caches", { open: async () => cache });
  vi.stubGlobal("fetch", async () => ({ type: "opaque" }));
  expect(await cacheArt([url])).toMatchObject({ cached: 0, failed: 1 });
  expect(cache.delete).toHaveBeenCalledWith(url, { ignoreVary: true });
  expect(artSrc(url)).toBeNull();
  retryBrokenArt([url]);
  expect(artSrc(url)).toBe(url);
});
