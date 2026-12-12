import { describe, expect, it } from "vitest";
import { nextFloat, seedFrom, shuffle } from "@/core/rng";

describe("rng", () => {
  it("is deterministic for a seed", () => {
    const a = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], 42);
    const b = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], 42);
    expect(a).toEqual(b);
  });
  it("produces a permutation and does not mutate input", () => {
    const input = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const [out] = shuffle(input, 7);
    expect([...out].sort((x, y) => x - y)).toEqual([...input]);
    expect(out).not.toBe(input);
  });
  it("advances state and stays in [0,1)", () => {
    let s = seedFrom("goku");
    for (let i = 0; i < 1000; i++) {
      const [f, n] = nextFloat(s);
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      expect(n).not.toBe(s);
      s = n;
    }
  });
  it("different seeds give different orders", () => {
    const arr = Array.from({ length: 50 }, (_, i) => i);
    expect(shuffle(arr, 1)[0]).not.toEqual(shuffle(arr, 2)[0]);
  });
});
