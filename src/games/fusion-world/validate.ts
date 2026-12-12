import type { ValidationIssue, ValidationResult } from "@/core/adapter";
import { deckSize, lookupCard } from "./card-db";
import { FW_RULES } from "./rules";
import type { FWDeck } from "./types";

export function validateDeck(deck: FWDeck): ValidationResult {
  const issues: ValidationIssue[] = [];
  const leader = lookupCard(deck, deck.leader);
  if (!deck.leader) issues.push({ level: "error", message: "No leader selected." });
  else if (!leader) issues.push({ level: "warning", message: `Leader ${deck.leader} is not in the card database (placeholder used).` });
  else if (leader.type !== "LEADER") issues.push({ level: "error", message: `${deck.leader} ${leader.name} is not a Leader card.` });

  const size = deckSize(deck);
  if (size !== FW_RULES.deckSize) {
    issues.push({
      level: "warning",
      message: `Main deck has ${size} cards; a legal deck has exactly ${FW_RULES.deckSize}.`,
    });
  }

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
    if (n > FW_RULES.maxCopies) {
      issues.push({ level: "error", message: `${num}${c ? ` ${c.name}` : ""}: ${n} copies (max ${FW_RULES.maxCopies}).` });
    }
    if (c?.type === "LEADER") issues.push({ level: "error", message: `${num} ${c.name} is a Leader and cannot be in the main deck.` });
    if (!c) issues.push({ level: "warning", message: `${num} is unknown — placeholder card (edit it in the builder).` });
    else if (c.placeholder) issues.push({ level: "warning", message: `${num} ${c.name} is a placeholder — edit its stats.` });
  }

  const legal = size === FW_RULES.deckSize && !issues.some((i) => i.level === "error");
  return { legal, issues };
}
