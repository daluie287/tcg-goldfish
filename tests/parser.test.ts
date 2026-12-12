import { describe, expect, it } from "vitest";
import { mergeEntries, parseDecklist } from "@/core/decklist-parser";
import { FW_CARD_NUMBER, exportDecklist, importDecklist, parseFWDecklist } from "@/games/fusion-world/import";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";
import { deckSize } from "@/games/fusion-world/card-db";

const one = (line: string) => parseFWDecklist(line).entries[0];

describe("decklist parser line formats", () => {
  it.each([
    ["4x FB01-001 Son Goku", 4, "FB01-001", "Son Goku"],
    ["4 FB01-002", 4, "FB01-002", undefined],
    ["FB01-003 x4", 4, "FB01-003", undefined],
    ["FB01-003 x 3", 3, "FB01-003", undefined],
    ["FB01-003 X2", 2, "FB01-003", undefined],
    ["3 Son Goku (FB01-004)", 3, "FB01-004", "Son Goku"],
    ["Krillin [FB01-003] x2", 2, "FB01-003", "Krillin"],
    ["4×FB01-005", 4, "FB01-005", undefined],
    ["2 x FS01-01 Son Goku", 2, "FS01-01", "Son Goku"],
    ["FB01-007", 1, "FB01-007", undefined],
    ["FB01-007 4", 4, "FB01-007", undefined],
    ["1 fb01-139_p1 Alt Art", 1, "FB01-139", "Alt Art"],
    ["\t4x\tFB01-001\tSon Goku\t", 4, "FB01-001", "Son Goku"],
    ["4x FB01-050 Android 17", 4, "FB01-050", "Android 17"],
    ["FB01-050 Android 17", 1, "FB01-050", "Android 17"],
    ["2 FP-005 Promo Card", 2, "FP-005", "Promo Card"],
    ["4 Son Goku - FB01-002", 4, "FB01-002", "Son Goku"],
  ])("%s", (line, count, number, name) => {
    const e = one(line);
    expect(e).toBeDefined();
    expect(e.count).toBe(count);
    expect(e.number).toBe(number);
    expect(e.name).toBe(name);
  });

  it("ignores comments, blanks and handles CRLF", () => {
    const r = parseFWDecklist("# my deck\r\n\r\n// note\r\n-- also\r\n; semi\r\n4x FB01-002\r\n");
    expect(r.errors).toEqual([]);
    expect(r.entries).toHaveLength(1);
    expect(r.entries[0].line).toBe(6);
  });

  it("detects leader via section and prefix and tag", () => {
    const r = parseFWDecklist("Leader\n1x FB01-001 Son Goku\nMain Deck (50)\n4x FB01-002");
    expect(r.entries[0].leader).toBe(true);
    expect(r.entries[1].leader).toBe(false);
    expect(one("Leader: FS02-01 Vegeta").leader).toBe(true);
    expect(one("1 FS03-01 Broly (Leader)").leader).toBe(true);
    expect(one("1 FS03-01 Broly (Leader)").name).toBe("Broly");
  });

  it("reports per-line errors without aborting", () => {
    const r = parseFWDecklist("4x FB01-002\nthis is junk\n0x FB01-003\n99 FB01-004\n4 FB01-005");
    expect(r.entries.map((e) => e.number)).toEqual(["FB01-002", "FB01-005"]);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4]);
    expect(r.errors[0].message).toMatch(/card number/i);
  });

  it("merges duplicates", () => {
    const r = parseFWDecklist("2x FB01-002\n2x FB01-002\n1x FB01-003");
    expect(mergeEntries(r.entries).map((e) => [e.number, e.count])).toEqual([
      ["FB01-002", 4],
      ["FB01-003", 1],
    ]);
  });

  it("generic parser works with another game's pattern", () => {
    const r = parseDecklist("4x OP01-016 Nami\n1 ST01-001", { cardNumber: /(?:OP|ST|EB)\d{2}-\d{3}/ });
    expect(r.entries.map((e) => e.number)).toEqual(["OP01-016", "ST01-001"]);
  });

  it("FW pattern rejects plain words", () => {
    expect(FW_CARD_NUMBER.test("Goku")).toBe(false);
  });
});

describe("Fusion World import", () => {
  it("builds a deck with leader + placeholders for unknown numbers", () => {
    const r = importDecklist("Leader\n1 FB01-001 Son Goku\n\nMain\n4x FB01-002\n4x FB09-999 Mystery Guy\nbad line", "T", "id1");
    expect(r.deck.leader).toBe("FB01-001");
    expect(r.deck.main).toEqual([
      { number: "FB01-002", count: 4 },
      { number: "FB09-999", count: 4 },
    ]);
    expect(r.placeholders).toEqual(["FB09-999"]);
    expect(r.deck.customCards["FB09-999"].name).toBe("Mystery Guy");
    expect(r.deck.customCards["FB09-999"].placeholder).toBe(true);
    expect(r.errors).toHaveLength(1);
  });
  it("infers leader from card DB when no section given", () => {
    const r = importDecklist("1 FS02-01\n4 FS02-02", "", "x");
    expect(r.deck.leader).toBe("FS02-01");
    expect(r.deck.name).toBe("Imported deck");
  });
  it("unknown leader becomes placeholder leader", () => {
    const r = importDecklist("Leader: FB09-001 New Guy\n4 FB01-002", "n", "x");
    expect(r.deck.customCards["FB09-001"].type).toBe("LEADER");
  });
  it("warns when no leader", () => {
    expect(importDecklist("4 FB01-002", "n", "x").warnings[0]).toMatch(/leader/i);
  });
  it("export → import round-trips sample decks", () => {
    for (const d of FW_SAMPLE_DECKS) {
      const r = importDecklist(exportDecklist(d), d.name, d.id);
      expect(r.errors).toEqual([]);
      expect(r.deck.leader).toBe(d.leader);
      expect(deckSize(r.deck)).toBe(50);
      expect(r.deck.main).toEqual(d.main);
    }
  });
});
