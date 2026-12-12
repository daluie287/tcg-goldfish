import { loadJson, saveJson, storageKey, type KVStore, getDefaultStore } from "@/core/storage";
import { isCount, validDeck, validMatch, validPlayer, validSolo, type MatchSave, type SoloSave } from "@/core/saved-state";
import type { FWMatchState } from "./match";
import { FW_RULES } from "./rules";
import { FW_COLORS, type FWDeck, type FWPlayerState } from "./types";

export const FW_KEYS = {
  decks: storageKey("fw", "decks"),
  activeDeck: storageKey("fw", "active-deck"),
  solo: storageKey("fw", "solo-game"),
  versus: storageKey("fw", "versus-game"),
  versusDecks: storageKey("fw", "versus-decks"),
} as const;

function validCard(c: Record<string, unknown>): boolean {
  return ["BATTLE", "EXTRA", "LEADER"].some((t) => c.type === t) && FW_COLORS.some((color) => c.color === color) &&
    FW_RULES.comboValues.some((v) => v === c.comboPower) && (c.awakenedPower === undefined || isCount(c.awakenedPower)) &&
    (c.drawOnAttack === undefined || typeof c.drawOnAttack === "boolean") &&
    [c.awakenedName, c.awakenedEffect].every((x) => x === undefined || typeof x === "string");
}

function isPlayer(v: unknown): v is FWPlayerState {
  const s = v as FWPlayerState;
  return !!s && validPlayer(s, validCard, [s.energy, s.battle, s.combo, s.drop]) &&
    [s.leader.awakened, s.leader.drawOnAttack, s.chargedThisTurn].every((x) => typeof x === "boolean") &&
    (s.goingFirst ? s.energyMarker === "none" : s.energyMarker === "available" || s.energyMarker === "used") &&
    s.energy.every((e) => typeof e.rested === "boolean") &&
    s.battle.every((b) => typeof b.rested === "boolean" && Number.isSafeInteger(b.buff)) &&
    (s.focus === "leader" || s.battle.some((b) => b.uid === s.focus));
}

export type SavedSolo = SoloSave<FWPlayerState>;
export type SavedVersus = MatchSave<FWMatchState>;
export const isSavedSolo = (v: unknown): v is SavedSolo => validSolo(v, isPlayer);
export const isSavedVersus = (v: unknown): v is SavedVersus => validMatch(v, isPlayer);

function isDeck(v: unknown): v is FWDeck {
  return validDeck(v, validCard, FW_RULES.deckSize);
}

export function isDeckList(v: unknown): v is FWDeck[] {
  return Array.isArray(v) && v.every(isDeck);
}

export function loadSavedDecks(store: KVStore | null = getDefaultStore()): FWDeck[] {
  const decks = loadJson<unknown[]>(FW_KEYS.decks, [], Array.isArray, store);
  return decks.filter(isDeck).map((d) => ({ ...d, customCards: d.customCards ?? {} }));
}

export function saveDecks(decks: FWDeck[], store: KVStore | null = getDefaultStore()): boolean {
  return saveJson(FW_KEYS.decks, decks, store);
}
