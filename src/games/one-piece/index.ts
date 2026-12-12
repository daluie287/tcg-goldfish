/** One Piece adapter: wires the pure engine into the generic GameDefinition contract. */
import type { GameDefinition, GameEngine } from "@/core/adapter";
import { lookupCard, placeholderCard } from "./card-db";
import { OP_SAMPLE_DECKS } from "./decks";
import { createInitialState, reduce } from "./engine";
import { OP_CARD_NUMBER, parseOPDecklist } from "./import";
import { OP_RULES } from "./rules";
import type { OPAction, OPCard, OPDeck, OPPlayerState } from "./types";
import { validateDeck } from "./validate";

export const onePieceEngine: GameEngine<OPCard, OPDeck, OPPlayerState, OPAction> = {
  rules: {
    deckSize: OP_RULES.deckSize,
    maxCopies: OP_RULES.maxCopies,
    openingHand: OP_RULES.openingHand,
    lifeCount: OP_RULES.lifeSingleColor,
    mulligans: OP_RULES.mulligans,
  },
  cardNumberPattern: OP_CARD_NUMBER,
  lookupCard,
  placeholderCard,
  sampleDecks: OP_SAMPLE_DECKS,
  validateDeck,
  parseDecklist: parseOPDecklist,
  createInitialState,
  reduce,
};

export const onePiece: GameDefinition = {
  id: "one-piece",
  name: "One Piece Card Game",
  shortName: "One Piece",
  status: "available",
  tagline: "DON!! deck & attach, 5/4 life with triggers, counter calculator.",
  accent: "from-sky-500 to-indigo-600",
  modes: [
    { id: "op-solo", label: "Solo Goldfish", description: "DON!! phase, attach, play & attack an empty board. Keyboard shortcuts.", href: "/one-piece/solo/" },
    { id: "op-versus", label: "Two-Sided Play-vs-Self", description: "Both sides hot-seat: battles, counters, life & triggers.", href: "/one-piece/versus/" },
    { id: "op-decks", label: "Decks & Import", description: "Sample decks, paste OPTCGSim/Egman/Limitless lists, edit cards.", href: "/one-piece/decks/" },
    { id: "op-lab", label: "Opening Hand & Curve Lab", description: "5-card hand odds, mulligan, by-turn, cost & counter curves.", href: "/one-piece/lab/" },
  ],
  engine: onePieceEngine,
};

export * from "./types";
