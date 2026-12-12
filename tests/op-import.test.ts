import { validateDeck } from "@/games/one-piece/validate";
import { describe, expect, it } from "vitest";
import { OP_CARD_NUMBER, exportDecklist, importDecklist, normaliseOPDecklist, parseOPDecklist } from "@/games/one-piece/import";
import { OP_SAMPLE_DECKS } from "@/games/one-piece/decks";
import { deckSize } from "@/games/one-piece/card-db";

const one = (line: string) => parseOPDecklist(line).entries[0];

describe("One Piece decklist line formats", () => {
  it.each([
    ["4x OP01-016", 4, "OP01-016", undefined],
    ["4x OP01-016 Nami", 4, "OP01-016", "Nami"],
    ["4 OP01-016 Nami", 4, "OP01-016", "Nami"],
    ["4xOP01-016", 4, "OP01-016", undefined], // OPTCGSim / Egman
    ["4XST01-012", 4, "ST01-012", undefined],
    ["2 x ST01-014 Guard Point", 2, "ST01-014", "Guard Point"],
    ["4 Nami OP01-016", 4, "OP01-016", "Nami"], // Limitless-style name before number
    ["4 Monkey.D.Luffy (ST01-012)", 4, "ST01-012", "Monkey.D.Luffy"],
    ["OP01-025 x3", 3, "OP01-025", undefined],
    ["1 EB01-001", 1, "EB01-001", undefined],
    ["2 PRB01-001", 2, "PRB01-001", undefined],
    ["1 P-001 Promo Luffy", 1, "P-001", "Promo Luffy"],
    ["1 OP01-120_p1 Shanks", 1, "OP01-120", "Shanks"],
    ["4 op05-067 Zoro-Juurou", 4, "OP05-067", "Zoro-Juurou"],
  ])("%s", (line, count, number, name) => {
    const e = one(line);
    expect(e).toBeDefined();
    expect(e.count).toBe(count);
    expect(e.number).toBe(number);
    expect(e.name).toBe(name);
  });

  it("card number pattern", () => {
    for (const n of ["OP01-001", "ST10-004", "EB01-061", "PRB01-001", "P-042"]) expect(OP_CARD_NUMBER.test(n)).toBe(true);
    for (const n of ["FB01-001", "Nami", "OP1-001"]) expect(OP_CARD_NUMBER.test(n)).toBe(false);
  });

  it("drops OP section headers, keeps line numbers, reports bad lines", () => {
    const text = "Leader (1)\n1 OP01-001 Roronoa Zoro\nCharacter (40)\n4 OP01-016 Nami\nEvent (8):\njunk\nStage (2)\n2 ST01-017";
    expect(normaliseOPDecklist(text).split("\n")).toHaveLength(8);
    const r = parseOPDecklist(text);
    expect(r.entries.map((e) => [e.number, e.count, e.leader])).toEqual([
      ["OP01-001", 1, true],
      ["OP01-016", 4, false],
      ["ST01-017", 2, false],
    ]);
    expect(r.errors.map((e) => e.line)).toEqual([6]);
  });

  it("CRLF + comments", () => {
    const r = parseOPDecklist("// deck\r\n# note\r\n4xOP01-016\r\n");
    expect(r.errors).toEqual([]);
    expect(r.entries[0].line).toBe(3);
  });
});

describe("One Piece import", () => {
  it("leader via 'Leader:' prefix + placeholders for unknown numbers", () => {
    const r = importDecklist("Leader: OP01-001 Roronoa Zoro\n4x OP01-016 Nami\n4x OP99-999 Mystery Pirate\nnot a card", "T", "id1");
    expect(r.deck.leader).toBe("OP01-001");
    expect(r.deck.main).toEqual([
      { number: "OP01-016", count: 4 },
      { number: "OP99-999", count: 4 },
    ]);
    expect(r.placeholders).toEqual(["OP99-999"]);
    expect(r.deck.customCards["OP99-999"]).toMatchObject({ name: "Mystery Pirate", placeholder: true, type: "CHARACTER" });
    expect(r.errors).toHaveLength(1);
  });
  it("infers a known leader number without a header", () => {
    const r = importDecklist("1 OP05-060\n4 OP05-073", "", "x");
    expect(r.deck.leader).toBe("OP05-060");
    expect(r.deck.name).toBe("Imported deck");
  });
  it("OPTCGSim/Egman export: first 1x line is the leader when total is 51 (unknown leader → placeholder leader)", () => {
    const lines = ["1xOP99-001", ...Array.from({ length: 12 }, (_, i) => `4xOP99-${String(i + 10).padStart(3, "0")}`), "2xOP99-030"];
    const r = importDecklist(lines.join("\n"), "Sim", "x");
    expect(r.errors).toEqual([]);
    expect(r.deck.leader).toBe("OP99-001");
    expect(r.deck.customCards["OP99-001"].type).toBe("LEADER");
    expect(deckSize(r.deck)).toBe(50);
    expect(r.warnings).toEqual([]);
  });
  it("warns when no leader", () => {
    expect(importDecklist("4 OP01-016", "n", "x").warnings[0]).toMatch(/leader/i);
  });
  it("export → import round-trips every sample deck", () => {
    for (const d of OP_SAMPLE_DECKS) {
      const r = importDecklist(exportDecklist(d), d.name, d.id);
      expect(r.errors).toEqual([]);
      expect(r.deck.leader).toBe(d.leader);
      expect(deckSize(r.deck)).toBe(50);
      expect(r.deck.main).toEqual(d.main);
      expect(r.placeholders).toEqual([]);
    }
  });
});

describe("error hint", () => {
  it("uses a One Piece example number", () => {
    expect(parseOPDecklist("junk").errors[0].message).toMatch(/OP01-016/);
  });
});

it("preserves illegal merged counts for validation and keeps extra leaders out", () => {
  const r = importDecklist("Leader: 1xOP99-001\r\nOP99-010x4\r\nOP99-010_p1 x1\r\nLeader: OP99-002", "", "d");
  expect(r.deck.leader).toBe("OP99-001");
  expect(r.deck.main).toEqual([{ number: "OP99-010", count: 5 }]);
  expect(r.warnings.join()).toContain("OP99-002");
  expect(validateDeck(r.deck).issues.some((i) => i.level === "error" && i.message.includes("5 copies"))).toBe(true);
});

it("never infers a known character as leader just because the list has 51 cards", () => {
  const r = importDecklist("1xOP01-016\n50xOP99-010", "", "d");
  expect(r.deck.leader).toBe("");
  expect(deckSize(r.deck)).toBe(51);
});
