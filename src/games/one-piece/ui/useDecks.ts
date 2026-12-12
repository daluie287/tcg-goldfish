"use client";
import { useCallback, useMemo, useState } from "react";
import { loadJson, saveJson } from "@/core/storage";
import { OP_SAMPLE_DECKS } from "../decks";
import { OP_KEYS, loadSavedDecks, saveDecks } from "../storage";
import type { OPDeck } from "../types";

/** Deck library = built-in samples + user decks (localStorage). Client-only. */
export function useDecks() {
  const [saved, setSaved] = useState<OPDeck[]>(() => loadSavedDecks());
  const [activeId, setActiveIdState] = useState<string>(() =>
    loadJson<string>(OP_KEYS.activeDeck, OP_SAMPLE_DECKS[0].id, (v): v is string => typeof v === "string"),
  );

  const all = useMemo(() => [...OP_SAMPLE_DECKS, ...saved], [saved]);
  const byId = useCallback((id: string) => all.find((d) => d.id === id), [all]);
  const active = byId(activeId) ?? OP_SAMPLE_DECKS[0];

  const setActiveId = useCallback((id: string) => {
    setActiveIdState(id);
    saveJson(OP_KEYS.activeDeck, id);
  }, []);

  const upsert = useCallback((deck: OPDeck) => {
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
  return `op-deck-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}
