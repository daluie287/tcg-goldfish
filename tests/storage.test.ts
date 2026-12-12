import { describe, expect, it } from "vitest";
import { loadJson, memoryStore, safeJsonParse, saveJson, storageKey, type KVStore } from "@/core/storage";
import { FW_KEYS, loadSavedDecks, saveDecks } from "@/games/fusion-world/storage";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";

describe("storage", () => {
  it("versioned keys", () => {
    expect(storageKey("fw", "decks")).toBe("tcg-goldfish:v1:fw:decks");
    expect(FW_KEYS.solo).toMatch(/^tcg-goldfish:v1:fw:/);
  });
  it("safe parse falls back on garbage", () => {
    expect(safeJsonParse("{not json", 5)).toBe(5);
    expect(safeJsonParse(null, "x")).toBe("x");
    expect(safeJsonParse("", [])).toEqual([]);
    expect(safeJsonParse("null", 3)).toBe(3);
    expect(safeJsonParse('{"a":1}', {})).toEqual({ a: 1 });
    const isArr = (v: unknown): v is number[] => Array.isArray(v);
    expect(safeJsonParse('{"a":1}', [9], isArr)).toEqual([9]);
  });
  it("round trips and survives a throwing store", () => {
    const s = memoryStore();
    expect(saveJson("k", { a: 1 }, s)).toBe(true);
    expect(loadJson("k", null, undefined, s)).toEqual({ a: 1 });
    const broken: KVStore = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
      removeItem: () => undefined,
    };
    expect(loadJson("k", "fallback", undefined, broken)).toBe("fallback");
    expect(saveJson("k", 1, broken)).toBe(false);
    expect(loadJson("k", "nostore", undefined, null)).toBe("nostore");
  });
  it("saved decks validate shape", () => {
    const s = memoryStore({ [FW_KEYS.decks]: '[{"id":1}]' });
    expect(loadSavedDecks(s)).toEqual([]);
    saveDecks([...FW_SAMPLE_DECKS], s);
    expect(loadSavedDecks(s)).toHaveLength(FW_SAMPLE_DECKS.length);
    s.setItem(FW_KEYS.decks, "corrupt{");
    expect(loadSavedDecks(s)).toEqual([]);
  });
});
