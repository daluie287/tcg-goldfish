import { withCatalogArt } from "@/core/card-art";
import { OP_CARD_INDEX } from "./cards";
import { opCatalogCard } from "./catalog";
import { OP_RULES } from "./rules";
import type { OPCard, OPDeck } from "./types";

export function placeholderCard(number: string, name?: string): OPCard {
  return {
    number,
    name: name?.trim() || `Unknown ${number}`,
    type: "CHARACTER",
    colors: [],
    cost: 0,
    power: 0,
    counter: 0,
    effect: "Placeholder imported card — edit me in the Deck Builder.",
    placeholder: true,
  };
}

export function placeholderLeader(number: string, name?: string): OPCard {
  return { ...placeholderCard(number, name), type: "LEADER", power: 5000 };
}

/** Starting Life for a leader: explicit `life` wins, else 5 single-colour / 4 multi-colour. */
export function leaderLife(leader: Pick<OPCard, "colors" | "life">): number {
  if (typeof leader.life === "number" && leader.life > 0) return Math.floor(leader.life);
  return leader.colors.length >= 2 ? OP_RULES.lifeMultiColor : OP_RULES.lifeSingleColor;
}

/**
 * Lookup order: the deck's custom overrides → the bundled real card catalog
 * (once loaded, see `loadOPCatalog`) → the small hand-written fallback DB.
 */
export function lookupCard(deck: Pick<OPDeck, "customCards"> | undefined, number: string): OPCard | undefined {
  const custom = deck?.customCards;
  if (custom && Object.hasOwn(custom, number)) return withCatalogArt(custom[number], opCatalogCard);
  return opCatalogCard(number) ?? (Object.hasOwn(OP_CARD_INDEX, number) ? OP_CARD_INDEX[number] : undefined);
}

export function resolveCard(deck: Pick<OPDeck, "customCards"> | undefined, number: string): OPCard {
  return lookupCard(deck, number) ?? placeholderCard(number);
}

/** All definitions a deck needs, keyed by number. */
export function deckCardMap(deck: OPDeck): Record<string, OPCard> {
  // Snapshot definitions so edits to a deck cannot rewrite either player's history.
  const out: Record<string, OPCard> = Object.create(null);
  const copy = (card: OPCard) => ({ ...card, colors: [...card.colors] });
  out[deck.leader] = copy(lookupCard(deck, deck.leader) ?? placeholderLeader(deck.leader));
  for (const e of deck.main) out[e.number] = copy(resolveCard(deck, e.number));
  return out;
}

export function deckSize(deck: Pick<OPDeck, "main">): number {
  return deck.main.reduce((n, e) => n + Math.max(0, e.count), 0);
}

/** Counter value a hand card contributes when used as a counter (character counter or event counter). */
export function counterValue(c: OPCard): number {
  if (c.type === "CHARACTER") return c.counter;
  if (c.type === "EVENT") return c.eventCounter ?? 0;
  return 0;
}
