/**
 * Game adapter contract. Every supported TCG registers a `GameDefinition`
 * in `src/games/registry.ts`. The shared shell (home page, mode picker,
 * offline/PWA, storage, deck import plumbing, curve lab maths) only depends on
 * this interface; game rules live entirely inside `src/games/<game>/`.
 */
import type { ParseResult } from "./decklist-parser";

export type GameStatus = "available" | "coming-soon";

export interface DeckRules {
  /** Required main-deck size for a legal deck. */
  deckSize: number;
  /** Max copies of the same card number. */
  maxCopies: number;
  openingHand: number;
  /** Life / shield count dealt at setup (0 if the game has none). */
  lifeCount: number;
  mulligans: number;
}

export interface ValidationIssue {
  level: "error" | "warning";
  message: string;
}

export interface ValidationResult {
  legal: boolean;
  issues: ValidationIssue[];
}

export interface ModeDefinition {
  id: string;
  label: string;
  description: string;
  href: string;
}

/**
 * The pure engine part of an adapter. `TDeck` is the game's deck model,
 * `TState` the per-session state, `TAction` the reducer action union.
 */
export interface GameEngine<TCard, TDeck, TState, TAction> {
  rules: DeckRules;
  cardNumberPattern: RegExp;
  lookupCard(deck: TDeck, number: string): TCard | undefined;
  placeholderCard(number: string, name?: string): TCard;
  sampleDecks: readonly TDeck[];
  validateDeck(deck: TDeck): ValidationResult;
  parseDecklist(text: string): ParseResult;
  createInitialState(deck: TDeck, options: { seed: number; goingFirst: boolean }): TState;
  reduce(state: TState, action: TAction): TState;
}

export interface GameDefinition {
  id: string;
  name: string;
  shortName: string;
  status: GameStatus;
  tagline: string;
  /** Tailwind gradient classes used for the home tile. */
  accent: string;
  modes: readonly ModeDefinition[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  engine?: GameEngine<any, any, any, any>;
}
