import { describe, expect, it } from "vitest";
import { binom, cardsSeenByTurn, pAtLeast, pAtLeastWithMulligan, pByTurn, pmf } from "@/core/hypergeometric";

describe("binom", () => {
  it("known values", () => {
    expect(binom(5, 2)).toBe(10n);
    expect(binom(50, 6)).toBe(15890700n);
    expect(binom(60, 7)).toBe(386206920n);
    expect(binom(10, 0)).toBe(1n);
    expect(binom(10, 11)).toBe(0n);
    expect(binom(100, 50)).toBe(100891344545564193334812497256n);
  });
});

describe("hypergeometric", () => {
  it("P(at least 1 of 4) in opening 6 from 50", () => {
    // 1 - C(46,6)/C(50,6) = 1 - 9366819/15890700
    expect(pAtLeast(50, 4, 6, 1)).toBeCloseTo(1 - 9366819 / 15890700, 12);
    expect(pAtLeast(50, 4, 6, 1)).toBeCloseTo(0.410547, 6);
  });
  it("classic 60-card / 4-of / 7-card hand", () => {
    expect(pAtLeast(60, 4, 7, 1)).toBeCloseTo(0.39949, 4);
  });
  it("pmf sums to 1", () => {
    let total = 0;
    for (let k = 0; k <= 6; k++) total += pmf(50, 12, 6, k);
    expect(total).toBeCloseTo(1, 12);
  });
  it("at least 2", () => {
    const expected = 1 - pmf(50, 4, 6, 0) - pmf(50, 4, 6, 1);
    expect(pAtLeast(50, 4, 6, 2)).toBeCloseTo(expected, 12);
  });
  it("edge cases", () => {
    expect(pAtLeast(50, 4, 6, 0)).toBe(1);
    expect(pAtLeast(50, 4, 6, -1)).toBe(1);
    expect(pAtLeast(50, 4, 6, 5)).toBe(0); // k > copies
    expect(pAtLeast(50, 0, 6, 1)).toBe(0);
    expect(pAtLeast(50, 50, 6, 6)).toBe(1);
    expect(pAtLeast(10, 4, 20, 4)).toBe(1); // n > N clamps to N
    expect(pAtLeast(50, 4, 0, 1)).toBe(0);
    expect(pAtLeast(0, 0, 0, 1)).toBe(0);
    expect(pAtLeast(5, 10, 3, 1)).toBe(1); // K > N clamps
  });
  it("mulligan model", () => {
    const p = pAtLeast(50, 4, 6, 1);
    expect(pAtLeastWithMulligan(50, 4, 6, 1)).toBeCloseTo(1 - (1 - p) ** 2, 12);
    expect(pAtLeastWithMulligan(50, 4, 6, 0)).toBe(1);
  });
  it("cards seen by turn on the play / draw", () => {
    expect(cardsSeenByTurn(1, { openingHand: 6, onThePlay: true })).toBe(6);
    expect(cardsSeenByTurn(1, { openingHand: 6, onThePlay: false })).toBe(7);
    expect(cardsSeenByTurn(3, { openingHand: 6, onThePlay: true })).toBe(8);
    expect(pByTurn(50, 4, 1, 1, { openingHand: 6, onThePlay: true })).toBeCloseTo(pAtLeast(50, 4, 6, 1), 12);
    expect(pByTurn(50, 4, 1, 3, { openingHand: 6, onThePlay: false })).toBeCloseTo(pAtLeast(50, 4, 9, 1), 12);
    expect(pByTurn(50, 4, 1, 3, { openingHand: 6, onThePlay: false, mulligan: true })).toBeCloseTo(
      pAtLeastWithMulligan(50, 4, 9, 1),
      12,
    );
  });
  it("monotonic in draws", () => {
    let prev = 0;
    for (let n = 0; n <= 50; n++) {
      const p = pAtLeast(50, 4, n, 1);
      expect(p).toBeGreaterThanOrEqual(prev - 1e-15);
      prev = p;
    }
    expect(prev).toBe(1);
  });
});
