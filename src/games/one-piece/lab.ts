/** Deck statistics feeding the One Piece Opening Hand & Curve Lab. */
import { counterValue, deckSize, resolveCard } from "./card-db";
import type { OPCard, OPCardType, OPDeck } from "./types";

export interface DeckRow {
  number: string;
  count: number;
  card: OPCard;
}

export function deckRows(deck: OPDeck): DeckRow[] {
  return deck.main.filter((e) => e.count > 0).map((e) => ({ number: e.number, count: e.count, card: resolveCard(deck, e.number) }));
}

/** Cost curve: cards per cost, 0…9 with "10+" grouped. */
export function costCurve(deck: OPDeck): { label: string; cost: number; count: number }[] {
  const buckets = Array.from({ length: 11 }, (_, i) => ({ label: i === 10 ? "10+" : String(i), cost: i, count: 0 }));
  for (const r of deckRows(deck)) buckets[Math.min(10, Math.max(0, r.card.cost))].count += r.count;
  return buckets;
}

/** Character counter distribution: none / +1K / +2K (Events & Stages count as "0"). */
export function counterDistribution(deck: OPDeck): { label: string; value: number; count: number }[] {
  const out = [
    { label: "0", value: 0, count: 0 },
    { label: "+1K", value: 1000, count: 0 },
    { label: "+2K", value: 2000, count: 0 },
  ];
  for (const r of deckRows(deck)) {
    const v = r.card.type === "CHARACTER" ? r.card.counter : 0;
    out[v >= 2000 ? 2 : v >= 1000 ? 1 : 0].count += r.count;
  }
  return out;
}

/** Total counter value in the deck (characters + counter events). */
export function totalCounterValue(deck: OPDeck): number {
  return deckRows(deck).reduce((n, r) => n + counterValue(r.card) * r.count, 0);
}

export type LabTarget =
  | { kind: "card"; number: string }
  | { kind: "cost"; cost: number; orLess?: boolean }
  | { kind: "counter"; min: number }
  | { kind: "type"; type: OPCardType }
  | { kind: "trigger" };

/** Number of "successes" (K) in the deck for a lab target. */
export function successCount(deck: OPDeck, target: LabTarget): number {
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
      case "counter":
        hit = c.type === "CHARACTER" && c.counter >= target.min;
        break;
      case "type":
        hit = c.type === target.type;
        break;
      case "trigger":
        hit = Boolean(c.trigger);
        break;
    }
    return hit ? n + r.count : n;
  }, 0);
}

export { deckSize };
