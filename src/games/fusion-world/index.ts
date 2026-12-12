/** Fusion World adapter: wires the pure engine into the generic GameDefinition contract. */
import type { GameDefinition, GameEngine } from "@/core/adapter";
import { lookupCard, placeholderCard } from "./card-db";
import { FW_SAMPLE_DECKS } from "./decks";
import { createInitialState, reduce } from "./engine";
import { FW_CARD_NUMBER, parseFWDecklist } from "./import";
import { FW_RULES } from "./rules";
import type { FWAction, FWCard, FWDeck, FWPlayerState } from "./types";
import { validateDeck } from "./validate";

export const fusionWorldEngine: GameEngine<FWCard, FWDeck, FWPlayerState, FWAction> = {
  rules: {
    deckSize: FW_RULES.deckSize,
    maxCopies: FW_RULES.maxCopies,
    openingHand: FW_RULES.openingHand,
    lifeCount: FW_RULES.lifeCount,
    mulligans: FW_RULES.mulligans,
  },
  cardNumberPattern: FW_CARD_NUMBER,
  lookupCard,
  placeholderCard,
  sampleDecks: FW_SAMPLE_DECKS,
  validateDeck,
  parseDecklist: parseFWDecklist,
  createInitialState,
  reduce,
};

export const fusionWorld: GameDefinition = {
  id: "fusion-world",
  name: "Dragon Ball Super Card Game Fusion World",
  shortName: "Fusion World",
  status: "available",
  tagline: "Leader awakening, 8 life, energy charge, combo math.",
  accent: "from-orange-500 to-red-600",
  modes: [
    { id: "solo", label: "Solo Goldfish", description: "Draw, charge, play & attack an empty board. Keyboard shortcuts.", href: "/fusion-world/solo/" },
    { id: "versus", label: "Two-Sided Self-Test", description: "Play both sides hot-seat with independent states.", href: "/fusion-world/versus/" },
    { id: "decks", label: "Decks & Import", description: "Sample decks, paste a decklist, edit custom cards.", href: "/fusion-world/decks/" },
    { id: "lab", label: "Opening Hand & Curve Lab", description: "Exact hypergeometric odds, cost curve, combo values.", href: "/fusion-world/lab/" },
  ],
  engine: fusionWorldEngine,
};

export * from "./types";
