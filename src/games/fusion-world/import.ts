import { mergeEntries, parseDecklist, type ParseError } from "@/core/decklist-parser";
import { lookupCard, placeholderCard, placeholderLeader } from "./card-db";
import { FW_CARD_INDEX } from "./cards";
import type { FWCard, FWDeck } from "./types";

/** Fusion World numbers: FB01-001, FS01-01, FP-001, SB01-001, P-012 … */
export const FW_CARD_NUMBER = /[A-Z]{1,4}\d{0,2}-\d{2,3}/;

export function parseFWDecklist(text: string) {
  return parseDecklist(text, { cardNumber: FW_CARD_NUMBER, maxCount: 50 });
}

export interface ImportResult {
  deck: FWDeck;
  errors: ParseError[];
  warnings: string[];
  placeholders: string[];
}

export function importDecklist(text: string, name: string, id: string): ImportResult {
  const parsed = parseFWDecklist(text);
  const warnings: string[] = [];
  const customCards: Record<string, FWCard> = {};
  const placeholders: string[] = [];
  const entries = mergeEntries(parsed.entries);

  const isLeaderNumber = (num: string) => FW_CARD_INDEX[num]?.type === "LEADER";
  const leaderEntry = entries.find((e) => e.leader) ?? entries.find((e) => isLeaderNumber(e.number));
  if (!leaderEntry && entries.length > 0) {
    warnings.push("No leader line found — choose a leader in the builder.");
  }
  const leaderNum = leaderEntry?.number ?? "";
  if (leaderEntry && leaderEntry.count !== 1) {
    warnings.push(`Leader ${leaderEntry.number} listed ×${leaderEntry.count}; using 1.`);
  }
  if (leaderEntry && !lookupCard(undefined, leaderNum)) {
    customCards[leaderNum] = placeholderLeader(leaderNum, leaderEntry.name);
    placeholders.push(leaderNum);
  }

  const main = [] as { number: string; count: number }[];
  for (const e of entries) {
    if (e === leaderEntry) continue;
    if (leaderEntry && e.number === leaderNum && !e.leader && isLeaderNumber(e.number)) continue;
    const existing = main.find((m) => m.number === e.number);
    if (existing) existing.count += e.count;
    else main.push({ number: e.number, count: e.count });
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

export function exportDecklist(deck: FWDeck): string {
  const lines = [`# ${deck.name}`, "Leader"];
  const name = (n: string) => lookupCard(deck, n)?.name ?? "";
  if (deck.leader) lines.push(`1x ${deck.leader} ${name(deck.leader)}`.trim());
  lines.push("", "Main Deck");
  for (const e of deck.main) lines.push(`${e.count}x ${e.number} ${name(e.number)}`.trim());
  return lines.join("\n");
}
