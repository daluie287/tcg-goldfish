import { getDefaultStore, loadJson, saveJson, storageKey, type KVStore } from "@/core/storage";
import type { OPDeck } from "./types";

export const OP_KEYS = {
  decks: storageKey("op", "decks"),
  activeDeck: storageKey("op", "active-deck"),
  solo: storageKey("op", "solo-game"),
  versus: storageKey("op", "versus-game"),
} as const;

function isDeck(v: unknown): v is OPDeck {
  if (!v || typeof v !== "object") return false;
  const d = v as Partial<OPDeck>;
  return (
    typeof d.id === "string" &&
    typeof d.name === "string" &&
    typeof d.leader === "string" &&
    Array.isArray(d.main) &&
    d.main.every((e) => e && typeof e.number === "string" && typeof e.count === "number")
  );
}

export function isDeckList(v: unknown): v is OPDeck[] {
  return Array.isArray(v) && v.every(isDeck);
}

export function loadSavedDecks(store: KVStore | null = getDefaultStore()): OPDeck[] {
  return loadJson<OPDeck[]>(OP_KEYS.decks, [], isDeckList, store).map((d) => ({ ...d, customCards: d.customCards ?? {} }));
}

export function saveDecks(decks: OPDeck[], store: KVStore | null = getDefaultStore()): boolean {
  return saveJson(OP_KEYS.decks, decks, store);
}
