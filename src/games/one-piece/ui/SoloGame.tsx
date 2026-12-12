"use client";
import { DeckArt } from "@/components/CardTile";
import { restoreArt } from "@/core/card-art";
import { opCatalogCard } from "../catalog";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { canUndo, createHistory, pushHistory, resetHistory, undo, type History } from "@/core/history";
import { randomSeed } from "@/core/rng";
import { loadJson, saveJson } from "@/core/storage";
import { Btn, Disclaimer, Toast, TopBar } from "@/components/ui";
import { useShortcuts } from "@/components/useShortcuts";
import { applyAction, canMulligan, createInitialState } from "../engine";
import { OP_RULES } from "../rules";
import { OP_KEYS, isSavedSolo, type SavedSolo } from "../storage";
import type { OPAction, OPDeck, OPPlayerState } from "../types";
import { OPBoard } from "./OPBoard";
import { useDecks } from "./useDecks";

function newGame(deck: OPDeck, goingFirst: boolean): OPPlayerState {
  return createInitialState(deck, { seed: randomSeed(), goingFirst });
}

export function SoloGame() {
  const decks = useDecks();
  const params = useSearchParams();
  const [requested] = useState(() => decks.byId(params.get("deck") ?? ""));
  const [boot] = useState(() => requested ? null : loadJson<SavedSolo | null>(OP_KEYS.solo, null, isSavedSolo));
  const [deckId, setDeckId] = useState(requested?.id ?? boot?.deckId ?? decks.activeId);
  useEffect(() => {
    // Consume the builder's explicit new game request once. Reloads resume play.
    if (requested) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [requested]);
  const [goingFirst, setGoingFirst] = useState(boot?.goingFirst ?? true);
  const [history, setHistory] = useState<History<OPPlayerState>>(() =>
    createHistory(boot ? restoreArt(boot.state, opCatalogCard) : newGame(decks.byId(deckId) ?? decks.active, goingFirst), OP_RULES.historyLimit),
  );
  const [game, setGame] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const s = history.present;

  useEffect(() => {
    saveJson(OP_KEYS.solo, { version: 1, deckId, goingFirst, state: history.present } satisfies SavedSolo);
  }, [history.present, deckId, goingFirst]);

  const dispatch = useCallback(
    (a: OPAction) => {
      const r = applyAction(history.present, a);
      if (r.error) setToast(r.error);
      setHistory((h) => (h.present === history.present ? pushHistory(h, r.state) : h));
    },
    [history.present],
  );

  const reset = useCallback(
    (nextDeckId = deckId, first = goingFirst) => {
      const deck = decks.byId(nextDeckId) ?? decks.active;
      const fresh = newGame(deck, first);
      setGame((n) => n + 1);
      setHistory((h) => resetHistory(h, fresh));
    },
    [deckId, goingFirst, decks],
  );

  const doUndo = useCallback(() => setHistory((h) => undo(h)), []);
  const clearToast = useCallback(() => setToast(null), []);

  useShortcuts({
    d: () => dispatch({ type: "DRAW" }),
    n: () => dispatch({ type: "START_TURN" }),
    m: () => dispatch({ type: "MULLIGAN" }),
    z: doUndo,
    r: () => reset(),
  });

  return (
    <div className="min-h-dvh pb-28">
      <TopBar
        title="One Piece · Solo Goldfish"
        back="/one-piece/"
        right={
          <Link href="/one-piece/versus/" className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs text-slate-300 underline" data-testid="mode-toggle-versus">
            Two-sided →
          </Link>
        }
      />
      <main className="solo mx-auto max-w-6xl px-2 pt-2">
        <div className="solo-controls">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <select
              className="min-h-11 min-w-0 flex-1 rounded-lg bg-slate-800 px-2"
              value={deckId}
              data-testid="deck-select"
              aria-label="Deck"
              onChange={(e) => {
                setDeckId(e.target.value);
                decks.setActiveId(e.target.value);
                reset(e.target.value, goingFirst);
              }}
            >
              {decks.all.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.sample ? "★ " : ""}
                  {d.name}
                </option>
              ))}
            </select>
            <div className="flex rounded-lg border border-slate-700" role="group" aria-label="Turn order">
              {[true, false].map((f) => (
                <button
                  key={String(f)}
                  type="button"
                  data-testid={f ? "go-first" : "go-second"}
                  aria-pressed={goingFirst === f}
                  className={`min-h-11 px-3 text-sm font-semibold ${goingFirst === f ? "bg-sky-600 text-white" : "text-slate-300"}`}
                  onClick={() => {
                    setGoingFirst(f);
                    reset(deckId, f);
                  }}
                >
                  {f ? "1st" : "2nd"}
                </button>
              ))}
            </div>
          </div>
          <div className="mb-2 flex items-center justify-between gap-2 text-sm">
            <span className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold" data-testid="turn-indicator">
              {s.turn === 0 ? "Setup" : `Turn ${s.turn}`} · DON!! {s.donActive}/{s.donActive + s.donRested}
            </span>
            <DeckArt cards={Object.values(s.cards)} />
          </div>
        </div>
        <OPBoard key={game} state={s} dispatch={dispatch} onUndo={doUndo} />
        <div className="mt-3">
          <span className="hidden text-xs text-slate-500 lg:inline">Keys: D draw · N next turn · M mulligan · Z undo · R reset</span>
          <Disclaimer />
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-[#0b1020]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1">
          <Btn variant="primary" data-testid="draw" onClick={() => dispatch({ type: "DRAW" })} title="Draw (D)">
            Draw
          </Btn>
          <Btn variant="success" data-testid="next-turn" onClick={() => dispatch({ type: "START_TURN" })} title="Next turn (N): refresh, draw, DON!!">
            {s.turn === 0 ? "Start" : "Next turn"}
          </Btn>
          <Btn data-testid="mulligan" disabled={!canMulligan(s)} onClick={() => dispatch({ type: "MULLIGAN" })} title="Mulligan (M)">
            Mulligan
          </Btn>
          <Btn data-testid="undo" disabled={!canUndo(history)} onClick={doUndo} title="Undo (Z)">
            Undo
          </Btn>
          <Btn variant="danger" data-testid="reset" onClick={() => reset()} title="Reset (R)">
            Reset
          </Btn>
        </div>
      </nav>
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}
