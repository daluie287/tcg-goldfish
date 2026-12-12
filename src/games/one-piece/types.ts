import type { CardInstance } from "@/core/zones";
import type { RngState } from "@/core/rng";

export type OPCardType = "LEADER" | "CHARACTER" | "EVENT" | "STAGE";
export type OPColor = "Red" | "Green" | "Blue" | "Purple" | "Black" | "Yellow";
export const OP_COLORS: readonly OPColor[] = ["Red", "Green", "Blue", "Purple", "Black", "Yellow"];
export const OP_TYPES: readonly OPCardType[] = ["LEADER", "CHARACTER", "EVENT", "STAGE"];

export interface OPCard {
  number: string;
  name: string;
  type: OPCardType;
  /** One or two colours. A leader with 2+ colours has 4 life by default. */
  colors: OPColor[];
  /** DON!! cost (0 for leaders). */
  cost: number;
  /** Base power (leaders & characters). */
  power: number;
  /** Character counter value from hand: 0, 1000 or 2000. */
  counter: number;
  /** "Counter: +X power" granted by a counter Event (paid with its DON!! cost). */
  eventCounter?: number;
  /** Leader life override (default: 5 single-colour, 4 multi-colour). */
  life?: number;
  /** [Trigger] text; cards with a trigger open the trigger check when taken from Life. */
  trigger?: string;
  /** Character can attack the turn it is played. */
  rush?: boolean;
  blocker?: boolean;
  effect: string;
  /** Types, e.g. "Straw Hat Crew / Supernovas" (catalog data). */
  traits?: string;
  /** Attribute, e.g. "Slash" (catalog data). */
  attribute?: string;
  /** Official card image URL (catalog data). */
  image?: string;
  /** True when created from an unknown imported number; user should edit. */
  placeholder?: boolean;
}

export interface OPDeckEntry {
  number: string;
  count: number;
}

export interface OPDeck {
  id: string;
  name: string;
  /** Leader card number. */
  leader: string;
  main: OPDeckEntry[];
  /** Custom / edited / placeholder card definitions that override the built-in DB. */
  customCards: Record<string, OPCard>;
  sample?: boolean;
  notes?: string;
  updatedAt?: number;
}

export interface OPLeader {
  id: string;
  rested: boolean;
  /** Temporary power modifier (cleared at your next Refresh Phase). */
  buff: number;
  /** DON!! cards attached (each +1000 on your turn). */
  don: number;
}

export interface OPCharacter extends CardInstance {
  rested: boolean;
  buff: number;
  don: number;
  /** Own turn number this card was played on (summoning sickness unless Rush). */
  playedTurn: number;
}

export interface OPStage extends CardInstance {
  rested: boolean;
}

/** "leader" or the uid of a character. */
export type OPTarget = "leader" | string;

export type OPZone = "hand" | "deck" | "life" | "trash" | "characters" | "stage";

export interface OPPlayerState {
  version: 1;
  deckName: string;
  /** Card definitions used by this game (built-ins + customs), keyed by number. */
  cards: Record<string, OPCard>;
  leader: OPLeader;
  characters: OPCharacter[];
  stage: OPStage | null;
  deck: CardInstance[];
  hand: CardInstance[];
  /** index 0 = top of life. */
  life: CardInstance[];
  trash: CardInstance[];
  /** DON!! cards still in the DON!! deck. */
  donDeck: number;
  /** Active (untapped) DON!! in the cost area. */
  donActive: number;
  /** Rested DON!! in the cost area. */
  donRested: number;
  /** Own turn counter. 0 = setup (mulligan window), 1 = first turn … */
  turn: number;
  /** True while it is this player's turn (attached DON!! only add power then). */
  myTurn: boolean;
  goingFirst: boolean;
  mulliganUsed: boolean;
  /** Life card revealed by TAKE_LIFE that has a [Trigger]; awaiting RESOLVE_TRIGGER. */
  pendingTrigger: CardInstance | null;
  rng: RngState;
  deckedOut: boolean;
  lifeOut: boolean;
  log: string[];
}

export type TriggerChoice = "hand" | "trash" | "play";

export type OPAction =
  | { type: "DRAW"; count?: number }
  | { type: "MULLIGAN" }
  | { type: "START_TURN" }
  | { type: "END_TURN" }
  | { type: "ATTACH_DON"; target: OPTarget; count?: number }
  | { type: "REST_DON"; count: number }
  | { type: "UNREST_DON"; count: number }
  /** Effects: add DON!! from the DON!! deck (active unless `rested`). */
  | { type: "ADD_DON"; count: number; rested?: boolean }
  /** Effects ("DON!! −X"): return DON!! from the cost area (active first) to the DON!! deck. */
  | { type: "RETURN_DON"; count: number }
  | { type: "PLAY_CARD"; uid: string; pay?: boolean; /** trash this character to make room when 5 are in play */ replaceUid?: string }
  | { type: "DECLARE_ATTACK"; attacker: OPTarget; force?: boolean }
  | { type: "TOGGLE_REST"; target: OPTarget | "stage" }
  | { type: "ADD_BUFF"; target: OPTarget; amount: number }
  | { type: "CLEAR_BUFFS" }
  | { type: "USE_COUNTERS"; uids: string[]; payEvents?: boolean }
  | { type: "TAKE_LIFE"; checkTrigger?: boolean }
  | { type: "RESOLVE_TRIGGER"; choice: TriggerChoice; replaceUid?: string }
  | { type: "MOVE"; uid: string; from: OPZone; to: OPZone; position?: "top" | "bottom" }
  | { type: "SHUFFLE_DECK" };

export interface ActionResult {
  state: OPPlayerState;
  error?: string;
}
