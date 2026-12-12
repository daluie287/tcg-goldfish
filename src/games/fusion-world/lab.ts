/** Deck statistics feeding the Opening Hand & Curve Lab. */
import { deckSize, resolveCard } from "./card-db";
import type { FWCard, FWDeck } from "./types";

export interface DeckRow {
  number: string;
  count: number;
  card: FWCard;
}

export function deckRows(deck: FWDeck): DeckRow[] {
  return deck.main.filter((e) => e.count > 0).map((e) => ({ number: e.number, count: e.count, card: resolveCard(deck, e.number) }));
}

/** Cost curve: count of cards per cost (costs >= 7 grouped into "7+"). */
export function costCurve(deck: FWDeck): { label: string; cost: number; count: number }[] {
  const buckets = Array.from({ length: 8 }, (_, i) => ({ label: i === 7 ? "7+" : String(i), cost: i, count: 0 }));
  for (const r of deckRows(deck)) buckets[Math.min(7, Math.max(0, r.card.cost))].count += r.count;
  return buckets;
}

export function comboDistribution(deck: FWDeck): { label: string; value: number; count: number }[] {
  const out = [
    { label: "0", value: 0, count: 0 },
    { label: "+5K", value: 5000, count: 0 },
    { label: "+10K", value: 10000, count: 0 },
  ];
  for (const r of deckRows(deck)) {
    const v = r.card.comboPower;
    const slot = v >= 10000 ? 2 : v >= 5000 ? 1 : 0;
    out[slot].count += r.count;
  }
  return out;
}

export type LabTarget =
  | { kind: "card"; number: string }
  | { kind: "cost"; cost: number; orLess?: boolean }
  | { kind: "combo"; min: number }
  | { kind: "type"; type: FWCard["type"] };

/** Number of "successes" (K) in the deck for a lab target. */
export function successCount(deck: FWDeck, target: LabTarget): number {
  return deckRows(deck).reduce((n, r) => {
    const c = r.card;
    let hit = false;
    switch (target.kind) {
      case "card":
        hit = r.number === target.number;
        break;
      case "cost":
        hit = target.orLess ? c.cost <= target.cost : c.cost === target.cost;
        break;
      case "combo":
        hit = c.comboPower >= target.min;
        break;
      case "type":
        hit = c.type === target.type;
        break;
    }
    return hit ? n + r.count : n;
  }, 0);
}

export { deckSize };
