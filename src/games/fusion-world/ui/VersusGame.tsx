"use client";
import { restoreArt } from "@/core/card-art";
import { fwCatalogCard } from "../catalog";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { canUndo, createHistory, pushHistory, resetHistory, undo, type History } from "@/core/history";
import { randomSeed } from "@/core/rng";
import { loadJson, saveJson } from "@/core/storage";
import { Btn, Disclaimer, Toast, TopBar } from "@/components/ui";
import { canMulligan } from "../engine";
import { applyMatchAction, createMatch, type FWMatchAction, type FWMatchState, type PlayerId } from "../match";
import { FW_RULES } from "../rules";
import { FW_KEYS, isSavedVersus, type SavedVersus } from "../storage";
import type { FWAction, FWDeck } from "../types";
import { PlayerBoard } from "./PlayerBoard";
import { useDecks } from "./useDecks";
import { useShortcuts } from "@/components/useShortcuts";
import { useMediaQuery } from "@/components/useMediaQuery";

const PLAYERS: PlayerId[] = ["P1", "P2"];

export function VersusGame() {
  const decks = useDecks();
  const [boot] = useState(() => loadJson<SavedVersus | null>(FW_KEYS.versus, null, isSavedVersus));
  const [deckIds, setDeckIds] = useState<Record<PlayerId, string>>(
    boot?.deckIds ?? { P1: decks.activeId, P2: decks.all[1]?.id ?? decks.activeId },
  );
  const [first, setFirst] = useState<PlayerId>(boot?.first ?? "P1");
  const deckOf = useCallback((p: PlayerId, ids = deckIds): FWDeck => decks.byId(ids[p]) ?? decks.active, [decks, deckIds]);
  const [history, setHistory] = useState<History<FWMatchState>>(() =>
    createHistory(boot ? {
      ...boot.state,
      players: {
        P1: restoreArt(boot.state.players.P1, fwCatalogCard),
        P2: restoreArt(boot.state.players.P2, fwCatalogCard),
      },
    } : createMatch({ P1: deckOf("P1"), P2: deckOf("P2") }, { first, seed: randomSeed() }), FW_RULES.historyLimit),
  );
  const [view, setView] = useState<PlayerId>(boot?.state.active ?? first);
  const [game, setGame] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const m = history.present;
  const wide = useMediaQuery("(min-width: 1024px)");

  useEffect(() => {
    saveJson(FW_KEYS.versus, { version: 1, deckIds, first, state: history.present } satisfies SavedVersus);
  }, [history.present, deckIds, first]);

  const send = useCallback(
    (a: FWMatchAction) => {
      const r = applyMatchAction(history.present, a);
      if (r.error) setToast(r.error);
      setHistory((h) => (h.present === history.present ? pushHistory(h, r.state) : h));
      if (a.type === "END_TURN" || a.type === "BEGIN") setView(r.state.active);
    },
    [history.present],
  );

  const reset = useCallback(
    (ids = deckIds, f = first) => {
      const match = createMatch({ P1: deckOf("P1", ids), P2: deckOf("P2", ids) }, { first: f, seed: randomSeed() });
      setGame((n) => n + 1);
      setHistory((h) => resetHistory(h, match));
      setView(f);
    },
    [deckIds, first, deckOf],
  );

  const playerDispatch = (p: PlayerId) => (a: FWAction) => send({ type: "PLAYER", player: p, action: a });
  const doUndo = useCallback(() => {
    const previous = history.past.at(-1);
    if (previous && previous.active !== history.present.active) setView(previous.active);
    setHistory(undo);
  }, [history]);
  const clearToast = useCallback(() => setToast(null), []);

  useShortcuts({
    d: () => send({ type: "PLAYER", player: m.active, action: { type: "DRAW" } }),
    n: () => send({ type: "END_TURN" }),
    z: doUndo,
    r: () => reset(),
  });

  const opp = (p: PlayerId): PlayerId => (p === "P1" ? "P2" : "P1");

  return (
    <div className="min-h-dvh pb-28">
      <TopBar
        title="Two-Sided Self-Test"
        right={
          <Link href="/fusion-world/solo/" className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs text-slate-300 underline" data-testid="mode-toggle-solo">
            ← Solo
          </Link>
        }
      />
      <main className="mx-auto max-w-[1400px] px-2 pt-2">
        <div className="mb-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          {PLAYERS.map((p) => (
            <label key={p} className="flex min-w-0 items-center gap-2 text-sm">
              <span className="w-6 font-bold">{p}</span>
              <select
                className="min-h-11 min-w-0 flex-1 rounded-lg bg-slate-800 px-2"
                value={deckIds[p]}
                data-testid={`deck-select-${p.toLowerCase()}`}
                onChange={(e) => {
                  const ids = { ...deckIds, [p]: e.target.value };
                  setDeckIds(ids);
                  reset(ids, first);
                }}
              >
                {decks.all.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className="flex items-center gap-1 text-sm">
            First:
            {PLAYERS.map((p) => (
              <button
                key={p}
                type="button"
                data-testid={`first-${p.toLowerCase()}`}
                aria-pressed={first === p}
                className={`min-h-11 min-w-11 rounded-lg px-2 font-semibold ${first === p ? "bg-orange-500 text-white" : "bg-slate-800 text-slate-300"}`}
                onClick={() => {
                  setFirst(p);
                  reset(deckIds, p);
                }}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm" data-testid="match-status">
          <span>
            {m.started ? (
              <>
                Round {m.round} · <b className="text-orange-400">{m.active}</b> to act
              </>
            ) : (
              "Pre-game: both players may mulligan, then Begin."
            )}
          </span>
          {/* hot-seat perspective toggle (narrow screens) */}
          {!wide && <div className="flex rounded-lg border border-slate-700" role="group" aria-label="Perspective">
            {PLAYERS.map((p) => (
              <button
                key={p}
                type="button"
                data-testid={`perspective-${p.toLowerCase()}`}
                aria-pressed={view === p}
                onClick={() => setView(p)}
                className={`min-h-11 px-4 font-bold ${view === p ? "bg-sky-600 text-white" : "text-slate-300"}`}
              >
                {p}
                {m.active === p && m.started ? " •" : ""}
              </button>
            ))}
          </div>}
        </div>

        {wide ? (
          <div className="grid grid-cols-2 gap-3" data-testid="split-board">
            {PLAYERS.map((p) => (
              <div key={`${game}-${p}`} className={`min-w-0 rounded-2xl p-1 ${m.active === p && m.started ? "ring-2 ring-orange-500/70" : ""}`}>
                <PlayerBoard state={m.players[p]} dispatch={playerDispatch(p)} idPrefix={`${p.toLowerCase()}-`} label={p} active={m.active === p} showMulligan />
              </div>
            ))}
          </div>
        ) : (
          <div data-testid="single-board">
            <OpponentStrip m={m} p={opp(view)} />
            <PlayerBoard
              key={`${game}-${view}`}
              state={m.players[view]}
              dispatch={playerDispatch(view)}
              idPrefix={`${view.toLowerCase()}-`}
              label={view}
              active={m.active === view}
              showMulligan
            />
          </div>
        )}
        <div className="mt-3">
          <Disclaimer />
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-800 bg-[#0b1020]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2 backdrop-blur">
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1">
          <Btn variant="primary" data-testid="draw" onClick={() => send({ type: "PLAYER", player: m.active, action: { type: "DRAW" } })}>
            Draw ({m.active})
          </Btn>
          <Btn variant="success" data-testid="next-turn" onClick={() => send({ type: m.started ? "END_TURN" : "BEGIN" })}>
            {m.started ? "End turn" : "Begin"}
          </Btn>
          <Btn
            data-testid="mulligan"
            disabled={!canMulligan(m.players[view])}
            onClick={() => send({ type: "PLAYER", player: view, action: { type: "MULLIGAN" } })}
          >
            Mull {view}
          </Btn>
          <Btn data-testid="undo" disabled={!canUndo(history)} onClick={doUndo}>
            Undo
          </Btn>
          <Btn variant="danger" data-testid="reset" onClick={() => reset()}>
            Reset
          </Btn>
        </div>
      </nav>
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}

function OpponentStrip({ m, p }: { m: FWMatchState; p: PlayerId }) {
  const s = m.players[p];
  return (
    <div className="mb-2 grid grid-cols-5 gap-1 rounded-lg border border-slate-800 bg-slate-900 p-2 text-center text-xs" data-testid="opponent-strip">
      <div>
        <div className="text-slate-400">{p}</div>
        <b>T{s.turn}</b>
      </div>
      <div>
        <div className="text-slate-400">Life</div>
        <b>{s.life.length}</b>
      </div>
      <div>
        <div className="text-slate-400">Hand</div>
        <b>{s.hand.length}</b>
      </div>
      <div>
        <div className="text-slate-400">Battle</div>
        <b>{s.battle.length}</b>
      </div>
      <div>
        <div className="text-slate-400">Energy</div>
        <b>{s.energy.length}</b>
      </div>
    </div>
  );
}
