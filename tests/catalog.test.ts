import { describe, expect, it } from "vitest";
import fwCatalogFile from "@/games/fusion-world/data/catalog.json";
import opCatalogFile from "@/games/one-piece/data/catalog.json";
import { fwCatalogCard, fwCatalogCards, fwCatalogLoaded, fwRowToCard, type FWCatalogFile } from "@/games/fusion-world/catalog";
import { lookupCard as fwLookup, deckCardMap as fwDeckCardMap } from "@/games/fusion-world/card-db";
import { importDecklist as fwImport, FW_CARD_NUMBER } from "@/games/fusion-world/import";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";
import { opCatalogCard, opCatalogCards, opCatalogLoaded, opRowToCard, type OPCatalogFile } from "@/games/one-piece/catalog";
import { lookupCard as opLookup, leaderLife, counterValue } from "@/games/one-piece/card-db";
import { importDecklist as opImport, OP_CARD_NUMBER } from "@/games/one-piece/import";
import { OP_SAMPLE_DECKS } from "@/games/one-piece/decks";

const FW = fwCatalogFile as unknown as FWCatalogFile;
const OP = opCatalogFile as unknown as OPCatalogFile;

describe("bundled catalog files", () => {
  it.each([
    ["fusion-world", FW],
    ["one-piece", OP],
  ] as const)("%s catalog has metadata, a matching count and unique numbers", (_g, file) => {
    expect(file.source).toMatch(/\S/);
    expect(Number.isNaN(Date.parse(file.syncedAt))).toBe(false);
    expect(file.count).toBe(file.cards.length);
    expect(file.count).toBeGreaterThan(1000);
    expect(new Set(file.cards.map((c) => c.n)).size).toBe(file.count);
  });

  it("every Fusion World row is well formed", () => {
    for (const r of FW.cards) {
      expect(r.n, r.n).toMatch(new RegExp(`^${FW_CARD_NUMBER.source}$`));
      expect(["LEADER", "BATTLE", "EXTRA"]).toContain(r.t);
      expect(["Red", "Blue", "Green", "Yellow", "Black", "Multi"]).toContain(r.c);
      expect(r.nm.length, r.n).toBeGreaterThan(0);
      expect(Number.isSafeInteger(r.cost) && r.cost >= 0).toBe(true);
      expect(Number.isSafeInteger(r.p) && r.p >= 0).toBe(true);
    }
  });

  it("every One Piece row is well formed", () => {
    for (const r of OP.cards) {
      expect(r.n, r.n).toMatch(new RegExp(`^${OP_CARD_NUMBER.source}$`));
      expect(["LEADER", "CHARACTER", "EVENT", "STAGE"]).toContain(r.t);
      expect(r.c.length, r.n).toBeGreaterThan(0);
      expect(r.nm.length, r.n).toBeGreaterThan(0);
    }
  });
});

describe("catalog lookup", () => {
  it("loads both catalogs (test setup mirrors <CatalogGate>)", () => {
    expect(fwCatalogLoaded()).toBe(true);
    expect(opCatalogLoaded()).toBe(true);
    expect(fwCatalogCards().length).toBe(FW.count);
    expect(opCatalogCards().length).toBe(OP.count);
  });

  it("FB01-001 resolves to the real Son Goku leader with both sides", () => {
    const c = fwLookup(undefined, "FB01-001")!;
    expect(c.name).toBe("Son Goku");
    expect(c.type).toBe("LEADER");
    expect(c.color).toBe("Red");
    expect(c.power).toBe(15000);
    expect(c.awakenedPower).toBe(20000);
    expect(c.drawOnAttack).toBe(true);
    expect(c.placeholder).toBeUndefined();
  });

  it("FW battle cards carry cost, power and combo power from the catalog", () => {
    const row = FW.cards.find((r) => r.t === "BATTLE" && r.cp)!;
    const c = fwLookup(undefined, row.n)!;
    expect(c).toEqual(fwRowToCard(row));
    expect(c.comboPower).toBe(row.cp);
  });

  it("OP01-001 resolves to the real Zoro leader (life 5) and counters come from the catalog", () => {
    const zoro = opLookup(undefined, "OP01-001")!;
    expect(zoro.name).toBe("Roronoa Zoro");
    expect(zoro.type).toBe("LEADER");
    expect(zoro.colors).toEqual(["Red"]);
    expect(zoro.power).toBe(5000);
    expect(leaderLife(zoro)).toBe(5);
    const nami = opLookup(undefined, "OP01-016")!;
    expect(nami).toMatchObject({ name: "Nami", type: "CHARACTER", cost: 1, power: 2000, counter: 1000 });
    expect(counterValue(nami)).toBe(1000);
  });

  it("OP counter events get their +power parsed from [Counter] text", () => {
    const ev = opLookup(undefined, "OP01-029")!;
    expect(ev.type).toBe("EVENT");
    expect(ev.eventCounter).toBeGreaterThan(0);
    expect(ev.effect).toMatch(/\[Counter\]/);
  });

  it("normalises case and alt-art suffixes", () => {
    expect(fwCatalogCard("fb01-001_p1")?.number).toBe("FB01-001");
    expect(opCatalogCard("op01-016_p1")?.number).toBe("OP01-016");
  });

  it("a deck's custom override wins over the catalog", () => {
    const custom = { ...fwLookup(undefined, "FB01-001")!, power: 99999 };
    expect(fwLookup({ customCards: { "FB01-001": custom } }, "FB01-001")?.power).toBe(99999);
    const opCustom = { ...opLookup(undefined, "OP01-016")!, counter: 2000 };
    expect(opLookup({ customCards: { "OP01-016": opCustom } }, "OP01-016")?.counter).toBe(2000);
  });

  it("unknown / unreleased codes are not in the catalog", () => {
    expect(fwLookup(undefined, "FB99-001")).toBeUndefined();
    expect(opLookup(undefined, "OP99-001")).toBeUndefined();
  });

  it("row converters keep only engine fields with sane defaults", () => {
    expect(fwRowToCard({ n: "X-01", nm: "X", t: "BATTLE", c: "Red", cost: 2, p: 10000 })).toEqual({
      number: "X-01", name: "X", type: "BATTLE", color: "Red", cost: 2, power: 10000, comboPower: 0, effect: "",
    });
    expect(opRowToCard({ n: "OP01-999", nm: "Y", t: "EVENT", c: ["Red"], cost: 1, p: 0, ctr: 1000, ec: 2000 })).toEqual({
      number: "OP01-999", name: "Y", type: "EVENT", colors: ["Red"], cost: 1, power: 0, counter: 0, eventCounter: 2000, effect: "",
    });
  });
});

describe("import uses the catalog, falls back to placeholders", () => {
  it("Fusion World: known codes auto-fill, unknown codes become editable placeholders", () => {
    const text = ["Leader", "1x FB01-001", "Main Deck", "4x FB01-003", "4x FB99-001 Future Card"].join("\n");
    const r = fwImport(text, "t", "t");
    expect(r.deck.leader).toBe("FB01-001");
    expect(r.placeholders).toEqual(["FB99-001"]);
    expect(Object.keys(r.deck.customCards)).toEqual(["FB99-001"]);
    expect(r.deck.customCards["FB99-001"]).toMatchObject({ name: "Future Card", placeholder: true });
    const map = fwDeckCardMap(r.deck);
    expect(map["FB01-003"].placeholder).toBeUndefined();
    expect(map["FB01-003"].power).toBeGreaterThan(0);
  });

  it("Fusion World: a catalog leader is detected without a Leader header", () => {
    const r = fwImport("1x FB01-001\n4x FB01-003", "t", "t");
    expect(r.deck.leader).toBe("FB01-001");
  });

  it("One Piece: known codes auto-fill, unknown codes become editable placeholders", () => {
    const text = ["1xOP01-001", "4xOP01-016", "4xOP99-001"].join("\n");
    const r = opImport(text, "t", "t");
    expect(r.deck.leader).toBe("OP01-001");
    expect(r.placeholders).toEqual(["OP99-001"]);
    expect(r.deck.customCards["OP99-001"].placeholder).toBe(true);
  });
});

describe("sample decks use real catalog cards", () => {
  it.each(FW_SAMPLE_DECKS.map((d) => [d.name, d] as const))("FW %s: every number is in the catalog", (_n, d) => {
    expect(fwCatalogCard(d.leader)?.type).toBe("LEADER");
    for (const e of d.main) {
      const c = fwCatalogCard(e.number);
      expect(c, e.number).toBeDefined();
      expect(c!.type, e.number).not.toBe("LEADER");
    }
  });

  it.each(OP_SAMPLE_DECKS.map((d) => [d.name, d] as const))("OP %s: every number is in the catalog", (_n, d) => {
    const leader = opCatalogCard(d.leader);
    expect(leader?.type).toBe("LEADER");
    for (const e of d.main) {
      const c = opCatalogCard(e.number);
      expect(c, e.number).toBeDefined();
      expect(c!.type, e.number).not.toBe("LEADER");
      expect(c!.colors.some((col) => leader!.colors.includes(col)), `${e.number} colour`).toBe(true);
    }
  });
});
