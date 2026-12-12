import type { CardInstance } from "@/core/zones";
import type { RngState } from "@/core/rng";

export type FWCardType = "LEADER" | "BATTLE" | "EXTRA";
export type FWColor = "Red" | "Blue" | "Green" | "Yellow" | "Black" | "Multi";
export const FW_COLORS: readonly FWColor[] = ["Red", "Blue", "Green", "Yellow", "Black", "Multi"];

export interface FWCard {
  number: string;
  name: string;
  type: FWCardType;
  color: FWColor;
  /** Energy cost (0 for leaders). */
  cost: number;
  /** Base power (battle cards & leader front side). */
  power: number;
  /** Combo power when played to the Combo Area: 0, 5000 or 10000. */
  comboPower: number;
  effect: string;
  /** Special traits, e.g. "Saiyan/Universe 7" (catalog data). */
  traits?: string;
  /** Specified cost colour icons, e.g. "RR" (catalog data). */
  specifiedCost?: string;
  /** Leader back side. */
  awakenedName?: string;
  awakenedPower?: number;
  awakenedEffect?: string;
  /** Leader has a "when this attacks, draw 1" style effect. */
  drawOnAttack?: boolean;
  /** Official card image URL (catalog data, front side). */
  image?: string;
  /** Official image URL of a leader's awakened (back) side. */
  awakenedImage?: string;
  /** True when created from an unknown imported number; user should edit. */
  placeholder?: boolean;
}

export interface FWDeckEntry {
  number: string;
  count: number;
}

export interface FWDeck {
  id: string;
  name: string;
  /** Leader card number. */
  leader: string;
  main: FWDeckEntry[];
  /** Custom / edited / placeholder card definitions that override the built-in DB. */
  customCards: Record<string, FWCard>;
  sample?: boolean;
  notes?: string;
  updatedAt?: number;
}

export interface FWEnergy extends CardInstance {
  rested: boolean;
}

export interface FWBattle extends CardInstance {
  rested: boolean;
  /** Temporary power modifier, cleared at the start of your next turn. */
  buff: number;
}

export interface FWLeader {
  id: string;
  awakened: boolean;
  rested: boolean;
  buff: number;
  drawOnAttack: boolean;
}

export type EnergyMarker = "none" | "available" | "used";

/** "leader" or the uid of a card in the battle area. */
export type FocusTarget = "leader" | string;

export type ZoneName = "hand" | "deck" | "life" | "energy" | "battle" | "combo" | "drop";

export interface FWPlayerState {
  version: 1;
  deckName: string;
  /** Card definitions used by this game (built-ins + customs), keyed by number. */
  cards: Record<string, FWCard>;
  leader: FWLeader;
  deck: CardInstance[];
  hand: CardInstance[];
  life: CardInstance[];
  energy: FWEnergy[];
  battle: FWBattle[];
  combo: CardInstance[];
  drop: CardInstance[];
  /** Own turn counter. 0 = setup (mulligan window), 1 = first turn … */
  turn: number;
  goingFirst: boolean;
  mulliganUsed: boolean;
  chargedThisTurn: boolean;
  energyMarker: EnergyMarker;
  focus: FocusTarget;
  rng: RngState;
  deckedOut: boolean;
  lifeOut: boolean;
  log: string[];
}

export type FWAction =
  | { type: "DRAW"; count?: number }
  | { type: "MULLIGAN" }
  | { type: "START_TURN" }
  | { type: "CHARGE"; uid: string; override?: boolean }
  | { type: "TOGGLE_ENERGY"; uid: string }
  | { type: "PAY_ENERGY"; amount: number }
  | { type: "USE_ENERGY_MARKER" }
  | { type: "TAKE_LIFE" }
  | { type: "AWAKEN" }
  | { type: "SET_DRAW_ON_ATTACK"; on: boolean }
  | { type: "LEADER_ATTACK" }
  | { type: "TOGGLE_LEADER_REST" }
  | { type: "PLAY_BATTLE"; uid: string; pay?: boolean }
  | { type: "PLAY_EXTRA"; uid: string; pay?: boolean }
  | { type: "TOGGLE_BATTLE_REST"; uid: string }
  | { type: "PLAY_COMBO"; uid: string }
  | { type: "CLEAR_COMBO" }
  | { type: "ADD_BUFF"; target: FocusTarget; amount: number }
  | { type: "CLEAR_BUFFS" }
  | { type: "SET_FOCUS"; target: FocusTarget }
  | { type: "MOVE"; uid: string; from: ZoneName; to: ZoneName; position?: "top" | "bottom" }
  | { type: "SHUFFLE_DECK" };

export interface ActionResult {
  state: FWPlayerState;
  error?: string;
}
