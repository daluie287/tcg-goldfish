import { mergeEntries, parseDecklist, type ParseError } from "@/core/decklist-parser";
import { lookupCard, placeholderCard, placeholderLeader } from "./card-db";
import { OP_CARD_INDEX } from "./cards";
import { OP_RULES } from "./rules";
import type { OPCard, OPDeck } from "./types";

/** One Piece numbers: OP01-001, ST01-012, EB01-001, PRB01-001, P-001 (alt-art `_p1` suffix stripped by the core parser). */
export const OP_CARD_NUMBER = /(?:OP\d{2}|ST\d{2}|EB\d{2}|PRB\d{2}|P)-\d{3}/;

/** OP section headers the generic parser does not know ("Character (40)", "Events:", "Stage (2)" …). */
const OP_SECTION = /^\s*(?:characters?|events?|stages?|total(?:\s*cards?)?\s*:?\s*\d*)\s*(?:\(\s*\d+\s*\))?\s*:?\s*$/i;

/**
 * Normalise OP-specific export quirks before the generic parser runs:
 * - OPTCGSim / Egman style "4xOP01-016" (no space between count and number)
 * - section headers such as "Character (40)" / "Event (8)" (rewritten as a main-deck header, keeping line numbers)
 */
export function normaliseOPDecklist(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => (OP_SECTION.test(line) ? "Main Deck" : line.replace(/^(\s*\d+)\s*[xX×]\s*(?=(?:OP|ST|EB|PRB|P)\d{0,2}-\d{3})/i, "$1x ")))
    .join("\n");
}

export function parseOPDecklist(text: string) {
  return parseDecklist(normaliseOPDecklist(text), { cardNumber: OP_CARD_NUMBER, maxCount: OP_RULES.deckSize, example: "OP01-016" });
}

export interface ImportResult {
  deck: OPDeck;
  errors: ParseError[];
  warnings: string[];
  placeholders: string[];
}

export function importDecklist(text: string, name: string, id: string): ImportResult {
  const parsed = parseOPDecklist(text);
  const warnings: string[] = [];
  const customCards: Record<string, OPCard> = {};
  const placeholders: string[] = [];
  const entries = mergeEntries(parsed.entries);

  const isLeaderNumber = (num: string) => OP_CARD_INDEX[num]?.type === "LEADER";
  let leaderEntry = entries.find((e) => e.leader) ?? entries.find((e) => isLeaderNumber(e.number));
  // Sim exports (OPTCGSim / Egman) list the leader first as "1xOP01-001" with no header:
  // 1 copy first + 51 cards in total ⇒ the first line is the leader.
  const total = entries.reduce((n, e) => n + e.count, 0);
  if (!leaderEntry && entries.length > 1 && entries[0].count === 1 && !OP_CARD_INDEX[entries[0].number] && total === OP_RULES.deckSize + 1) {
    leaderEntry = entries[0];
  }
  if (!leaderEntry && entries.length > 0) warnings.push("No leader line found — choose a leader in the builder.");
  const leaderNum = leaderEntry?.number ?? "";
  if (leaderEntry && leaderEntry.count !== 1) warnings.push(`Leader ${leaderEntry.number} listed ×${leaderEntry.count}; using 1.`);
  if (leaderEntry && !lookupCard(undefined, leaderNum)) {
    customCards[leaderNum] = placeholderLeader(leaderNum, leaderEntry.name);
    placeholders.push(leaderNum);
  }

  const main: { number: string; count: number }[] = [];
  for (const e of entries) {
    if (e === leaderEntry) continue;
    if (e.number === leaderNum || e.leader || isLeaderNumber(e.number)) {
      warnings.push(`Additional leader ${e.number} on line ${e.line} ignored. Using ${leaderNum}.`);
      continue;
    }
    main.push({ number: e.number, count: e.count });
    if (!lookupCard(undefined, e.number) && !customCards[e.number]) {
      customCards[e.number] = placeholderCard(e.number, e.name);
      placeholders.push(e.number);
    }
  }

  return {
    deck: { id, name: name.trim() || "Imported deck", leader: leaderNum, main, customCards, updatedAt: Date.now() },
    errors: parsed.errors,
    warnings,
    placeholders,
  };
}

export function exportDecklist(deck: OPDeck): string {
  const lines = [`# ${deck.name}`, "Leader"];
  const nm = (n: string) => lookupCard(deck, n)?.name ?? "";
  if (deck.leader) lines.push(`1x ${deck.leader} ${nm(deck.leader)}`.trim());
  lines.push("", "Main Deck");
  for (const e of deck.main) lines.push(`${e.count}x ${e.number} ${nm(e.number)}`.trim());
  return lines.join("\n");
}
