import { loadJson, saveJson, storageKey, type KVStore, getDefaultStore } from "@/core/storage";
import type { FWDeck } from "./types";

export const FW_KEYS = {
  decks: storageKey("fw", "decks"),
  activeDeck: storageKey("fw", "active-deck"),
  solo: storageKey("fw", "solo-game"),
  versus: storageKey("fw", "versus-game"),
  versusDecks: storageKey("fw", "versus-decks"),
} as const;

function isDeck(v: unknown): v is FWDeck {
  if (!v || typeof v !== "object") return false;
  const d = v as Partial<FWDeck>;
  return (
    typeof d.id === "string" &&
    typeof d.name === "string" &&
    typeof d.leader === "string" &&
    Array.isArray(d.main) &&
    d.main.every((e) => e && typeof e.number === "string" && typeof e.count === "number")
  );
}

export function isDeckList(v: unknown): v is FWDeck[] {
  return Array.isArray(v) && v.every(isDeck);
}

export function loadSavedDecks(store: KVStore | null = getDefaultStore()): FWDeck[] {
  const decks = loadJson<FWDeck[]>(FW_KEYS.decks, [], isDeckList, store);
  return decks.map((d) => ({ ...d, customCards: d.customCards ?? {} }));
}

export function saveDecks(decks: FWDeck[], store: KVStore | null = getDefaultStore()): boolean {
  return saveJson(FW_KEYS.decks, decks, store);
}
