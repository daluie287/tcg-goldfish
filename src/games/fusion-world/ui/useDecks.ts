"use client";
import { useCallback, useMemo, useState } from "react";
import { loadJson, saveJson } from "@/core/storage";
import { FW_SAMPLE_DECKS } from "../decks";
import { FW_KEYS, loadSavedDecks, saveDecks } from "../storage";
import type { FWDeck } from "../types";

/** Deck library = built-in samples + user decks (localStorage). Client-only. */
export function useDecks() {
  const [saved, setSaved] = useState<FWDeck[]>(() => loadSavedDecks());
  const [activeId, setActiveIdState] = useState<string>(() =>
    loadJson<string>(FW_KEYS.activeDeck, FW_SAMPLE_DECKS[0].id, (v): v is string => typeof v === "string"),
  );

  const all = useMemo(() => [...FW_SAMPLE_DECKS, ...saved], [saved]);
  const byId = useCallback((id: string) => all.find((d) => d.id === id), [all]);
  const active = byId(activeId) ?? FW_SAMPLE_DECKS[0];

  const setActiveId = useCallback((id: string) => {
    setActiveIdState(id);
    saveJson(FW_KEYS.activeDeck, id);
  }, []);

  const upsert = useCallback((deck: FWDeck) => {
    setSaved((prev) => {
      const d = { ...deck, sample: false, updatedAt: Date.now() };
      const next = prev.some((x) => x.id === d.id) ? prev.map((x) => (x.id === d.id ? d : x)) : [...prev, d];
      saveDecks(next);
      return next;
    });
  }, []);

  const remove = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.filter((x) => x.id !== id);
      saveDecks(next);
      return next;
    });
  }, []);

  return { all, saved, active, activeId: active.id, setActiveId, byId, upsert, remove };
}

export function newDeckId(): string {
  return `deck-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}
