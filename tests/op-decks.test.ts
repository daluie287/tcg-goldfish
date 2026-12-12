import { describe, expect, it } from "vitest";
import { OP_SAMPLE_DECKS } from "@/games/one-piece/decks";
import { OP_CARDS } from "@/games/one-piece/cards";
import { deckCardMap, deckSize, leaderLife, lookupCard } from "@/games/one-piece/card-db";
import { validateDeck } from "@/games/one-piece/validate";
import { counterDistribution, costCurve, successCount, totalCounterValue } from "@/games/one-piece/lab";
import { onePiece, onePieceEngine } from "@/games/one-piece";
import { GAMES } from "@/games/registry";
import { pAtLeast, pAtLeastWithMulligan, pByTurn, cardsSeenByTurn } from "@/core/hypergeometric";
import { OP_RULES } from "@/games/one-piece/rules";
import type { OPDeck } from "@/games/one-piece/types";

describe("sample decks", () => {
  it("there are 3-4 decks", () => {
    expect(OP_SAMPLE_DECKS.length).toBeGreaterThanOrEqual(3);
    expect(OP_SAMPLE_DECKS.length).toBeLessThanOrEqual(4);
  });
  it.each(OP_SAMPLE_DECKS.map((d) => [d.name, d] as const))("%s is legal: 50 cards + leader", (_n, d) => {
    expect(deckSize(d)).toBe(50);
    expect(lookupCard(undefined, d.leader)?.type).toBe("LEADER");
    for (const e of d.main) {
      expect(lookupCard(undefined, e.number), e.number).toBeDefined();
      expect(e.count).toBeLessThanOrEqual(4);
      expect(e.count).toBeGreaterThan(0);
    }
    const v = validateDeck(d);
    expect(v.issues).toEqual([]);
    expect(v.legal).toBe(true);
  });
  it("covers a dual-colour leader (4 life) and single-colour leaders (5 life)", () => {
    const lives = OP_SAMPLE_DECKS.map((d) => leaderLife(lookupCard(undefined, d.leader)!));
    expect(lives).toContain(4);
    expect(lives).toContain(5);
  });
  it("card DB: unique numbers, legal counters, number format", () => {
    expect(new Set(OP_CARDS.map((c) => c.number)).size).toBe(OP_CARDS.length);
    for (const c of OP_CARDS) {
      expect([0, 1000, 2000]).toContain(c.counter);
      expect(c.number).toMatch(onePieceEngine.cardNumberPattern);
      expect(c.colors.length).toBeGreaterThan(0);
      if (c.type !== "CHARACTER") expect(c.counter).toBe(0);
    }
  });
});

describe("validation", () => {
  const base = OP_SAMPLE_DECKS[0];
  it("warns on wrong size", () => {
    const v = validateDeck({ ...base, main: base.main.slice(1) });
    expect(v.legal).toBe(false);
    expect(v.issues.some((i) => i.level === "warning" && /46 cards/.test(i.message))).toBe(true);
  });
  it("errors on >4 copies, leader in main, and colour mismatch", () => {
    expect(validateDeck({ ...base, main: [{ number: "OP01-016", count: 5 }, ...base.main.slice(1)] }).issues.some((i) => /5 copies/.test(i.message))).toBe(true);
    expect(validateDeck({ ...base, leader: "OP01-016" }).legal).toBe(false);
    const offColour: OPDeck = { ...base, main: [...base.main.slice(0, -1), { number: "ST02-007", count: 2 }] };
    expect(validateDeck(offColour).issues.some((i) => i.level === "error" && /colour/.test(i.message))).toBe(true);
  });
});

describe("adapter & registry", () => {
  it("One Piece is available on the home page with distinct mode ids", () => {
    expect(onePiece.status).toBe("available");
    expect(GAMES).toContain(onePiece);
    const ids = GAMES.flatMap((g) => g.modes.map((m) => m.id));
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of onePiece.modes) expect(m.href).toMatch(/^\/one-piece\/[a-z]+\/$/);
  });
  it("engine contract rules", () => {
    expect(onePieceEngine.rules).toEqual({ deckSize: 50, maxCopies: 4, openingHand: 5, lifeCount: 5, mulligans: 1 });
    const s = onePieceEngine.createInitialState(OP_SAMPLE_DECKS[0], { seed: 1, goingFirst: true });
    expect(onePieceEngine.reduce(s, { type: "START_TURN" }).turn).toBe(1);
  });
});

describe("lab stats", () => {
  const d = OP_SAMPLE_DECKS[0];
  it("curve and counter distribution sum to deck size", () => {
    expect(costCurve(d).reduce((n, b) => n + b.count, 0)).toBe(50);
    expect(counterDistribution(d).reduce((n, b) => n + b.count, 0)).toBe(50);
  });
  it("success counts", () => {
    expect(successCount(d, { kind: "card", number: "OP01-016" })).toBe(4);
    expect(successCount(d, { kind: "card", number: "OP99-999" })).toBe(0);
    expect(successCount(d, { kind: "cost", cost: 1, orLess: true })).toBeGreaterThanOrEqual(successCount(d, { kind: "cost", cost: 1 }));
    expect(successCount(d, { kind: "counter", min: 1000 })).toBe(counterDistribution(d)[1].count + counterDistribution(d)[2].count);
    expect(successCount(d, { kind: "counter", min: 2000 })).toBe(counterDistribution(d)[2].count);
    expect(successCount(d, { kind: "type", type: "EVENT" })).toBe(10);
    expect(successCount(d, { kind: "type", type: "STAGE" })).toBe(2);
    // Catalog [Trigger] cards: ST01-002 ×4, OP01-026 ×4, ST01-014 ×2
    expect(successCount(d, { kind: "trigger" })).toBe(4 + 4 + 2);
  });
  it("total counter value includes event counters", () => {
    // Red Zoro (catalog stats): chars OP01-006 2×2000 + OP01-013/ST01-011 8×2000 + OP01-016/OP01-017/ST01-002/OP01-024 16×1000
    // + events OP01-026 4×4000 + OP01-029 4×2000 + ST01-014 2×3000
    expect(totalCounterValue(d)).toBe(4000 + 16000 + 16000 + 16000 + 8000 + 6000);
  });
});

describe("5-card opening hand odds", () => {
  const N = OP_RULES.deckSize;
  const n = OP_RULES.openingHand;
  it("P(at least 1 of a 4-of in 5) = 1 − C(46,5)/C(50,5)", () => {
    const exact = 1 - (46 * 45 * 44 * 43 * 42) / (50 * 49 * 48 * 47 * 46);
    expect(pAtLeast(N, 4, n, 1)).toBeCloseTo(exact, 12);
    expect(pAtLeast(N, 4, n, 1)).toBeCloseTo(0.35304, 4);
  });
  it("with 1 mulligan: 1 − (1 − p)²", () => {
    const p = pAtLeast(N, 4, n, 1);
    expect(pAtLeastWithMulligan(N, 4, n, 1)).toBeCloseTo(1 - (1 - p) ** 2, 12);
  });
  it("by turn N: going first skips the T1 draw", () => {
    expect(cardsSeenByTurn(1, { openingHand: 5, onThePlay: true })).toBe(5);
    expect(cardsSeenByTurn(1, { openingHand: 5, onThePlay: false })).toBe(6);
    expect(cardsSeenByTurn(3, { openingHand: 5, onThePlay: true })).toBe(7);
    expect(pByTurn(N, 4, 1, 1, { openingHand: 5, onThePlay: true })).toBeCloseTo(pAtLeast(N, 4, 5, 1), 12);
    expect(pByTurn(N, 4, 1, 3, { openingHand: 5, onThePlay: false })).toBeCloseTo(pAtLeast(N, 4, 8, 1), 12);
    const play = [1, 2, 3, 4, 5].map((t) => pByTurn(N, 8, 1, t, { openingHand: 5, onThePlay: true }));
    for (let i = 1; i < play.length; i++) expect(play[i]).toBeGreaterThan(play[i - 1]);
  });
});

it("rejects fractional or negative counts even if the deck size still reads 50", () => {
  const deck = OP_SAMPLE_DECKS[0];
  const entry = deck.main[0];
  for (const counts of [[-1, entry.count], [0.5, entry.count - 0.5]]) {
    const main = [...deck.main.slice(1), ...counts.map((count) => ({ ...entry, count }))];
    expect(deckSize({ main })).toBe(50);
    expect(validateDeck({ ...deck, main }).legal).toBe(false);
  }
});

it("uses placeholders when saved card IDs collide with inherited property names", () => {
  const deck = { ...OP_SAMPLE_DECKS[0], leader: "constructor", main: [{ number: "__proto__", count: 1 }] };
  const cards = deckCardMap(deck);
  expect(cards["constructor"]).toMatchObject({ type: "LEADER", placeholder: true });
  expect(Object.hasOwn(cards, "__proto__")).toBe(true);
  expect(cards["__proto__"].placeholder).toBe(true);
});
