import type { ValidationIssue, ValidationResult } from "@/core/adapter";
import { deckSize, lookupCard } from "./card-db";
import { OP_RULES } from "./rules";
import type { OPDeck } from "./types";

export function validateDeck(deck: OPDeck): ValidationResult {
  const issues: ValidationIssue[] = [];
  const leader = lookupCard(deck, deck.leader);
  if (!deck.leader) issues.push({ level: "error", message: "No leader selected." });
  else if (!leader) issues.push({ level: "warning", message: `Leader ${deck.leader} is not in the card database (placeholder used).` });
  else if (leader.type !== "LEADER") issues.push({ level: "error", message: `${deck.leader} ${leader.name} is not a Leader card.` });
  else if (leader.placeholder) issues.push({ level: "warning", message: `Leader ${deck.leader} is a placeholder — set its colours and power.` });

  const size = deckSize(deck);
  if (size !== OP_RULES.deckSize) {
    issues.push({ level: "warning", message: `Main deck has ${size} cards; a legal deck has exactly ${OP_RULES.deckSize}.` });
  }

  const leaderColors = leader?.type === "LEADER" && leader.colors.length > 0 ? new Set(leader.colors) : null;
  const counts = new Map<string, number>();
  for (const e of deck.main) {
    if (!Number.isSafeInteger(e.count) || e.count <= 0) {
      issues.push({ level: "error", message: `${e.number} needs a positive whole number of copies.` });
      continue;
    }
    counts.set(e.number, (counts.get(e.number) ?? 0) + e.count);
  }
  for (const [num, n] of counts) {
    const c = lookupCard(deck, num);
    if (n > OP_RULES.maxCopies) {
      issues.push({ level: "error", message: `${num}${c ? ` ${c.name}` : ""}: ${n} copies (max ${OP_RULES.maxCopies}).` });
    }
    if (!c) {
      issues.push({ level: "warning", message: `${num} is unknown — placeholder card (edit it in the builder).` });
      continue;
    }
    if (c.type === "LEADER") issues.push({ level: "error", message: `${num} ${c.name} is a Leader and cannot be in the main deck.` });
    if (c.placeholder) issues.push({ level: "warning", message: `${num} ${c.name} is a placeholder — edit its stats.` });
    else if (leaderColors && c.colors.length > 0 && !c.colors.some((col) => leaderColors.has(col))) {
      issues.push({ level: "error", message: `${num} ${c.name} (${c.colors.join("/")}) does not share a colour with the leader.` });
    }
  }

  const legal = size === OP_RULES.deckSize && !issues.some((i) => i.level === "error");
  return { legal, issues };
}
