import { withCatalogArt } from "@/core/card-art";
import { FW_CARD_INDEX } from "./cards";
import { fwCatalogCard } from "./catalog";
import type { FWCard, FWDeck } from "./types";

export function placeholderCard(number: string, name?: string): FWCard {
  return {
    number,
    name: name?.trim() || `Unknown ${number}`,
    type: "BATTLE",
    color: "Multi",
    cost: 0,
    power: 0,
    comboPower: 0,
    effect: "Placeholder imported card — edit me in the Deck Builder.",
    placeholder: true,
  };
}

export function placeholderLeader(number: string, name?: string): FWCard {
  return {
    ...placeholderCard(number, name),
    type: "LEADER",
    power: 15000,
    awakenedName: `${name?.trim() || `Unknown ${number}`} (Awakened)`,
    awakenedPower: 20000,
  };
}

/**
 * Lookup order: the deck's custom overrides → the bundled real card catalog
 * (once loaded, see `loadFWCatalog`) → the small hand-written fallback DB.
 */
export function lookupCard(deck: Pick<FWDeck, "customCards"> | undefined, number: string): FWCard | undefined {
  const custom = deck?.customCards;
  if (custom && Object.hasOwn(custom, number)) return withCatalogArt(custom[number], fwCatalogCard);
  return fwCatalogCard(number) ?? (Object.hasOwn(FW_CARD_INDEX, number) ? FW_CARD_INDEX[number] : undefined);
}

export function resolveCard(deck: Pick<FWDeck, "customCards"> | undefined, number: string): FWCard {
  return lookupCard(deck, number) ?? placeholderCard(number);
}

/** All definitions a deck needs, keyed by number. */
export function deckCardMap(deck: FWDeck): Record<string, FWCard> {
  // Snapshot definitions so edits to a deck cannot rewrite either player's history.
  const out: Record<string, FWCard> = Object.create(null);
  const copy = (card: FWCard) => ({ ...card });
  out[deck.leader] = copy(lookupCard(deck, deck.leader) ?? placeholderLeader(deck.leader));
  for (const e of deck.main) out[e.number] = copy(resolveCard(deck, e.number));
  return out;
}

export function deckSize(deck: Pick<FWDeck, "main">): number {
  return deck.main.reduce((n, e) => n + Math.max(0, e.count), 0);
}
