import { getDefaultStore, loadJson, saveJson, storageKey, type KVStore } from "@/core/storage";
import { isCount, validDeck, validMatch, validPlayer, validSolo, type MatchSave, type SoloSave } from "@/core/saved-state";
import type { OPMatchState } from "./match";
import { OP_RULES } from "./rules";
import { donOnField } from "./engine";
import { OP_TYPES, OP_COLORS, type OPDeck, type OPPlayerState } from "./types";

export const OP_KEYS = {
  decks: storageKey("op", "decks"),
  activeDeck: storageKey("op", "active-deck"),
  solo: storageKey("op", "solo-game"),
  versus: storageKey("op", "versus-game"),
} as const;

function validCard(c: Record<string, unknown>): boolean {
  return OP_TYPES.some((t) => c.type === t) && Array.isArray(c.colors) && c.colors.every((color) => OP_COLORS.includes(color)) &&
    OP_RULES.counterValues.some((v) => v === c.counter) && (c.trigger === undefined || typeof c.trigger === "string") &&
    [c.rush, c.blocker].every((x) => x === undefined || typeof x === "boolean") &&
    [c.eventCounter, c.life].every((x) => x === undefined || isCount(x));
}

function isPlayer(v: unknown): v is OPPlayerState {
  const s = v as OPPlayerState;
  return !!s && validPlayer(s, validCard, [s.trash, s.characters, s.stage === null ? [] : [s.stage],
    s.pendingTrigger === null ? [] : [s.pendingTrigger]]) &&
    (s.stage === null || typeof s.stage.rested === "boolean") && typeof s.myTurn === "boolean" &&
    s.characters.length <= OP_RULES.maxCharacters && s.characters.every((c) =>
      isCount(c.don) && typeof c.rested === "boolean" && Number.isSafeInteger(c.buff) && isCount(c.playedTurn) && c.playedTurn <= s.turn) &&
    [s.donDeck, s.donActive, s.donRested, s.leader.don].every(isCount) &&
    s.donDeck + donOnField(s) === OP_RULES.donDeckSize;
}

export type SavedSolo = SoloSave<OPPlayerState>;
export type SavedVersus = MatchSave<OPMatchState>;
export const isSavedSolo = (v: unknown): v is SavedSolo => validSolo(v, isPlayer);
export const isSavedVersus = (v: unknown): v is SavedVersus => validMatch(v, isPlayer);

function isDeck(v: unknown): v is OPDeck {
  return validDeck(v, validCard, OP_RULES.deckSize);
}

export function isDeckList(v: unknown): v is OPDeck[] {
  return Array.isArray(v) && v.every(isDeck);
}

export function loadSavedDecks(store: KVStore | null = getDefaultStore()): OPDeck[] {
  const decks = loadJson<unknown[]>(OP_KEYS.decks, [], Array.isArray, store);
  return decks.filter(isDeck).map((d) => ({ ...d, customCards: d.customCards ?? {} }));
}

export function saveDecks(decks: OPDeck[], store: KVStore | null = getDefaultStore()): boolean {
  return saveJson(OP_KEYS.decks, decks, store);
}
