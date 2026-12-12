import { describe, expect, it } from "vitest";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";
import { FW_CARDS } from "@/games/fusion-world/cards";
import { deckCardMap, deckSize, lookupCard } from "@/games/fusion-world/card-db";
import { validateDeck } from "@/games/fusion-world/validate";
import { comboDistribution, costCurve, successCount } from "@/games/fusion-world/lab";
import type { FWDeck } from "@/games/fusion-world/types";

describe("sample decks", () => {
  it("there are 3-4 decks", () => {
    expect(FW_SAMPLE_DECKS.length).toBeGreaterThanOrEqual(3);
    expect(FW_SAMPLE_DECKS.length).toBeLessThanOrEqual(4);
  });
  it.each(FW_SAMPLE_DECKS.map((d) => [d.name, d] as const))("%s is legal: 50 cards + leader", (_n, d) => {
    expect(deckSize(d)).toBe(50);
    expect(lookupCard(undefined, d.leader)?.type).toBe("LEADER");
    for (const e of d.main) {
      expect(lookupCard(undefined, e.number), e.number).toBeDefined();
      expect(e.count).toBeLessThanOrEqual(4);
    }
    const v = validateDeck(d);
    expect(v.issues).toEqual([]);
    expect(v.legal).toBe(true);
  });
  it("card numbers are unique in the DB", () => {
    expect(new Set(FW_CARDS.map((c) => c.number)).size).toBe(FW_CARDS.length);
  });
  it("combo powers are 0/5K/10K", () => {
    for (const c of FW_CARDS) expect([0, 5000, 10000]).toContain(c.comboPower);
  });
});

describe("validation", () => {
  const base = FW_SAMPLE_DECKS[0];
  it("warns on wrong size (not legal)", () => {
    const d: FWDeck = { ...base, main: base.main.slice(1) };
    const v = validateDeck(d);
    expect(v.legal).toBe(false);
    expect(v.issues.some((i) => i.level === "warning" && /46 cards/.test(i.message))).toBe(true);
  });
  it("errors on >4 copies", () => {
    const d: FWDeck = { ...base, main: [{ number: "FB01-004", count: 5 }, ...base.main.slice(1)] };
    const v = validateDeck(d);
    expect(v.legal).toBe(false);
    expect(v.issues.some((i) => i.level === "error" && /5 copies/.test(i.message))).toBe(true);
  });
  it("errors on leader in main deck / non-leader leader", () => {
    expect(validateDeck({ ...base, leader: "FB01-004" }).legal).toBe(false);
    expect(validateDeck({ ...base, main: [...base.main, { number: "FS02-01", count: 1 }] }).issues.some((i) => /Leader and cannot/.test(i.message))).toBe(true);
  });
});

describe("lab stats", () => {
  const d = FW_SAMPLE_DECKS[0];
  it("curve and combo sums equal deck size", () => {
    expect(costCurve(d).reduce((n, b) => n + b.count, 0)).toBe(50);
    expect(comboDistribution(d).reduce((n, b) => n + b.count, 0)).toBe(50);
  });
  it("success counts", () => {
    expect(successCount(d, { kind: "card", number: "FB01-004" })).toBe(4);
    expect(successCount(d, { kind: "card", number: "NOPE-001" })).toBe(0);
    const c1 = successCount(d, { kind: "cost", cost: 1 });
    const le1 = successCount(d, { kind: "cost", cost: 1, orLess: true });
    expect(le1).toBeGreaterThanOrEqual(c1);
    expect(successCount(d, { kind: "combo", min: 10000 })).toBe(comboDistribution(d)[2].count);
    expect(successCount(d, { kind: "type", type: "EXTRA" })).toBe(4);
  });
});

it("rejects fractional or negative counts even if the deck size still reads 50", () => {
  const deck = FW_SAMPLE_DECKS[0];
  const entry = deck.main[0];
  for (const counts of [[-1, entry.count], [0.5, entry.count - 0.5]]) {
    const main = [...deck.main.slice(1), ...counts.map((count) => ({ ...entry, count }))];
    expect(deckSize({ main })).toBe(50);
    expect(validateDeck({ ...deck, main }).legal).toBe(false);
  }
});

it("uses placeholders when saved card IDs collide with inherited property names", () => {
  const deck = { ...FW_SAMPLE_DECKS[0], leader: "constructor", main: [{ number: "__proto__", count: 1 }] };
  const cards = deckCardMap(deck);
  expect(cards["constructor"]).toMatchObject({ type: "LEADER", placeholder: true });
  expect(Object.hasOwn(cards, "__proto__")).toBe(true);
  expect(cards["__proto__"].placeholder).toBe(true);
});
