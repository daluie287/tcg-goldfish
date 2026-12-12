import { describe, expect, it } from "vitest";
import { applyWithHistory, canUndo, createHistory, pushHistory, resetHistory, undo } from "@/core/history";

describe("history", () => {
  it("push / undo", () => {
    let h = createHistory({ n: 0 });
    h = pushHistory(h, { n: 1 });
    h = pushHistory(h, { n: 2 });
    expect(h.present.n).toBe(2);
    h = undo(h);
    expect(h.present.n).toBe(1);
    h = undo(h);
    expect(h.present.n).toBe(0);
    expect(canUndo(h)).toBe(false);
    expect(undo(h)).toBe(h);
  });
  it("ignores no-op (same reference) transitions", () => {
    const h = createHistory({ n: 0 });
    expect(pushHistory(h, h.present)).toBe(h);
    expect(applyWithHistory(h, (s) => s, "noop")).toBe(h);
  });
  it("is bounded", () => {
    let h = createHistory(0, 100);
    for (let i = 1; i <= 250; i++) h = pushHistory(h, i);
    expect(h.past.length).toBe(100);
    expect(h.past[0]).toBe(150);
    for (let i = 0; i < 100; i++) h = undo(h);
    expect(h.present).toBe(150);
    expect(canUndo(h)).toBe(false);
  });
  it("reset clears the stack", () => {
    let h = createHistory(0);
    h = pushHistory(h, 1);
    h = resetHistory(h, 9);
    expect(h.present).toBe(9);
    expect(h.past).toHaveLength(0);
  });
});

it("keeps the stack bounded for fractional and non-finite limits", () => {
  let h = createHistory(0, 1.5);
  for (let i = 1; i <= 5; i++) h = pushHistory(h, i);
  expect(h.past).toEqual([4]);
  expect(createHistory(0, NaN).limit).toBe(100);
  expect(createHistory(0, Infinity).limit).toBe(100);
});
