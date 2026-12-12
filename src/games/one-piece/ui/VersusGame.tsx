"use client";
import { restoreArt } from "@/core/card-art";
import { opCatalogCard } from "../catalog";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { canUndo, createHistory, pushHistory, resetHistory, undo, type History } from "@/core/history";
import { randomSeed } from "@/core/rng";
import { loadJson, saveJson } from "@/core/storage";
import { Btn, Disclaimer, Toast, TopBar } from "@/components/ui";
import { useMediaQuery } from "@/components/useMediaQuery";
import { useShortcuts } from "@/components/useShortcuts";
import { counterValue } from "../card-db";
import { attackBlockReason, canMulligan, cardOf, counterEventCost, powerOf } from "../engine";
import { applyMatchAction, createMatch, other, previewBattle, type OPMatchAction, type OPMatchState, type PlayerId } from "../match";
import { OP_RULES } from "../rules";
import { OP_KEYS, isSavedVersus, type SavedVersus } from "../storage";
import type { OPAction, OPDeck, OPTarget } from "../types";
import { CardTile, k } from "@/components/CardTile";
import { OPBoard, Zone } from "./OPBoard";
import { useDecks } from "./useDecks";

const PLAYERS: PlayerId[] = ["P1", "P2"];

export function VersusGame() {
  const decks = useDecks();
  const [boot] = useState(() => loadJson<SavedVersus | null>(OP_KEYS.versus, null, isSavedVersus));
  const [deckIds, setDeckIds] = useState<Record<PlayerId, string>>(boot?.deckIds ?? { P1: decks.activeId, P2: decks.all[1]?.id ?? decks.activeId });
  const [first, setFirst] = useState<PlayerId>(boot?.first ?? "P1");
  const deckOf = useCallback((p: PlayerId, ids = deckIds): OPDeck => decks.byId(ids[p]) ?? decks.active, [decks, deckIds]);
  const [history, setHistory] = useState<History<OPMatchState>>(() =>
    createHistory(boot ? {
      ...boot.state,
      players: {
        P1: restoreArt(boot.state.players.P1, opCatalogCard),
        P2: restoreArt(boot.state.players.P2, opCatalogCard),
      },
    } : createMatch({ P1: deckOf("P1"), P2: deckOf("P2") }, { first, seed: randomSeed() }), OP_RULES.historyLimit),
  );
  const [perspective, setView] = useState<PlayerId>(boot?.state.active ?? first);
  const [battleOpen, setBattleOpen] = useState(false);
  const [game, setGame] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const m = history.present;
  // The defender's trigger modal must also mount on a single-board screen.
  const view = PLAYERS.find((p) => m.players[p].pendingTrigger) ?? perspective;
  const wide = useMediaQuery("(min-width: 1024px)");

  useEffect(() => {
    saveJson(OP_KEYS.versus, { version: 1, deckIds, first, state: history.present } satisfies SavedVersus);
  }, [history.present, deckIds, first]);

  const send = useCallback(
    (a: OPMatchAction) => {
      const r = applyMatchAction(history.present, a);
      if (r.error) setToast(r.error);
      setHistory((h) => (h.present === history.present ? pushHistory(h, r.state) : h));
      if ((a.type === "END_TURN" || a.type === "BEGIN") && !r.error) setView(r.state.active);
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

  const playerDispatch = (p: PlayerId) => (a: OPAction) => send({ type: "PLAYER", player: p, action: a });
  const doUndo = useCallback(() => {
    const previous = history.past.at(-1);
    if (previous && previous.active !== history.present.active) setView(previous.active);
    setHistory(undo);
  }, [history]);
  const clearToast = useCallback(() => setToast(null), []);

  useShortcuts({
    d: () => send({ type: "PLAYER", player: m.active, action: { type: "DRAW" } }),
    n: () => send({ type: m.started ? "END_TURN" : "BEGIN" }),
    m: () => send({ type: "PLAYER", player: view, action: { type: "MULLIGAN" } }),
    z: doUndo,
    r: () => reset(),
  });

  return (
    <div className="min-h-dvh pb-28">
      <TopBar
        title="One Piece · Play-vs-Self"
        back="/one-piece/"
        right={
          <Link href="/one-piece/solo/" className="inline-flex min-h-11 items-center rounded-lg px-2 text-xs text-slate-300 underline" data-testid="mode-toggle-solo">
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
                className={`min-h-11 min-w-11 rounded-lg px-2 font-semibold ${first === p ? "bg-sky-600 text-white" : "bg-slate-800 text-slate-300"}`}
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
                Round {m.round} · <b className="text-sky-400">{m.active}</b> to act
              </>
            ) : (
              "Pre-game: both players may mulligan, then Begin."
            )}
          </span>
          {m.started && (
            <Btn small data-testid="match-toggle" aria-expanded={battleOpen} onClick={() => setBattleOpen(!battleOpen)}>
              {battleOpen ? "Hide battle −" : "Battle +"}
            </Btn>
          )}
          {!wide && (
            <div className="flex rounded-lg border border-slate-700" role="group" aria-label="Perspective">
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
            </div>
          )}
        </div>

        {m.started && (
          <div className={battleOpen ? "hud-content" : "hidden"}>
            <MatchBattle key={m.active} m={m} send={send} />
          </div>
        )}

        {wide ? (
          <div className="grid grid-cols-2 gap-3" data-testid="split-board">
            {PLAYERS.map((p) => (
              <div key={`${game}-${p}`} className={`min-w-0 rounded-2xl p-1 ${m.active === p && m.started ? "ring-2 ring-sky-500/70" : ""}`}>
                <OPBoard state={m.players[p]} dispatch={playerDispatch(p)} idPrefix={`${p.toLowerCase()}-`} label={p} active={m.active === p} showMulligan onUndo={doUndo} />
              </div>
            ))}
          </div>
        ) : (
          <div data-testid="single-board">
            <OpponentStrip m={m} p={other(view)} />
            <OPBoard key={`${game}-${view}`} state={m.players[view]} dispatch={playerDispatch(view)} idPrefix={`${view.toLowerCase()}-`} label={view} active={m.active === view} showMulligan onUndo={doUndo} />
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
          <Btn data-testid="mulligan" disabled={!canMulligan(m.players[view])} onClick={() => send({ type: "PLAYER", player: view, action: { type: "MULLIGAN" } })}>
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

/** Cross-board battle: active player's attacker vs the other player's defender + counters from their hand. */
function MatchBattle({ m, send }: { m: OPMatchState; send: (a: OPMatchAction) => void }) {
  const attP = m.active;
  const defP = other(attP);
  const att = m.players[attP];
  const def = m.players[defP];
  const [attacker, setAttacker] = useState<OPTarget>("leader");
  const [defender, setDefender] = useState<OPTarget>("leader");
  const [counters, setCounters] = useState<string[]>([]);
  const [allowActive, setAllowActive] = useState(false);
  const [payEvents, setPayEvents] = useState(true);

  const a = attacker === "leader" || att.characters.some((c) => c.uid === attacker) ? attacker : "leader";
  const d = defender === "leader" || def.characters.some((c) => c.uid === defender) ? defender : "leader";
  const cs = counters.filter((uid) => def.hand.some((c) => c.uid === uid));
  const preview = previewBattle(m, { attacker: a, defender: d, counters: cs });
  const activeTarget = def.characters.some((c) => c.uid === d && !c.rested);
  const why = attackBlockReason(att, a) ?? (activeTarget && !allowActive ? "Choose a rested character or the leader." : null);
  const options = def.hand.filter((c) => counterValue(cardOf(def, c.id)) > 0);
  const eventCost = counterEventCost(def, cs);
  const label = (s: typeof att, tgt: OPTarget, ownersTurn: boolean) => {
    const p = powerOf(s, tgt, ownersTurn)!;
    return `${tgt === "leader" ? "Leader · " : ""}${p.name} (${k(p.total)})`;
  };

  return (
    <div className="mb-3">
      <Zone title={`Battle: ${attP} attacks ${defP}`} testId="match-battle">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-slate-400">
            {attP} attacker
            <select className="min-h-11 w-full rounded-lg bg-slate-800 px-2 text-sm text-slate-100" data-testid="battle-attacker" value={a}
              onChange={(e) => {
                setAttacker(e.target.value);
                setAllowActive(false);
              }}
            >
              {["leader", ...att.characters.map((c) => c.uid)].map((tgt) => (
                <option key={tgt} value={tgt}>
                  {label(att, tgt, true)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-400">
            {defP} defender
            <select className="min-h-11 w-full rounded-lg bg-slate-800 px-2 text-sm text-slate-100" data-testid="battle-defender" value={d}
              onChange={(e) => {
                setDefender(e.target.value);
                setAllowActive(false);
              }}
            >
              {["leader", ...def.characters.map((c) => c.uid)].map((tgt) => (
                <option key={tgt} value={tgt}>
                  {label(def, tgt, false)}{def.characters.some((c) => c.uid === tgt && !c.rested) ? " · active" : ""}
                </option>
              ))}
            </select>
          </label>
        </div>
        {activeTarget && (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={allowActive} onChange={(e) => setAllowActive(e.target.checked)} />
            A card effect allows attacking this active character
          </label>
        )}
        <div className="mt-2 flex flex-wrap gap-1">
          <span className="w-full text-xs text-slate-400">{defP} counters from hand:</span>
          {options.length === 0 && <span className="text-xs text-slate-500">None.</span>}
          {options.map((c) => {
            const cd = cardOf(def, c.id);
            const on = cs.includes(c.uid);
            return (
              <CardTile key={c.uid} size="counter" card={cd} testId="match-counter-option" selected={on}
                onClick={() => setCounters(on ? cs.filter((u) => u !== c.uid) : [...cs, c.uid])} />
            );
          })}
        </div>
        {preview && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="text-lg font-black tabular-nums">
              {preview.attackPower.toLocaleString()} <span className="text-slate-500">vs</span> {preview.defensePower.toLocaleString()}
            </span>
            <span className="text-xs text-slate-400">
              (counter <span data-testid="match-counter-total" data-value={preview.counter}>+{k(preview.counter)}</span>)
            </span>
            <span
              data-testid="match-battle-result"
              data-success={preview.success ? "true" : "false"}
              className={`rounded-lg px-3 py-2 text-sm font-black ${preview.success ? "bg-emerald-800" : "bg-rose-900"}`}
            >
              {preview.success ? (d === "leader" ? "Hits: 1 damage" : "K.O.") : "Blocked"}
            </span>
            {eventCost > 0 && (
              <label className="flex min-h-11 items-center gap-1 text-xs">
                <input type="checkbox" className="h-5 w-5" checked={payEvents} onChange={(e) => setPayEvents(e.target.checked)} />
                {defP} pays {eventCost} DON!!
              </label>
            )}
            <Btn
              variant="primary"
              data-testid="match-battle-resolve"
              disabled={!!why}
              title={why ?? "Rest attacker, discard counters, apply the result"}
              onClick={() => {
                send({ type: "BATTLE", attacker: a, defender: d, counters: cs, payEvents, allowActive });
                setAllowActive(false);
                setCounters([]);
              }}
            >
              Resolve battle
            </Btn>
            {why && <span className="text-xs text-amber-300">{why}</span>}
          </div>
        )}
      </Zone>
    </div>
  );
}

function OpponentStrip({ m, p }: { m: OPMatchState; p: PlayerId }) {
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
        <div className="text-slate-400">Chars</div>
        <b>{s.characters.length}</b>
      </div>
      <div>
        <div className="text-slate-400">DON!!</div>
        <b>
          {s.donActive}/{s.donActive + s.donRested}
        </b>
      </div>
    </div>
  );
}
