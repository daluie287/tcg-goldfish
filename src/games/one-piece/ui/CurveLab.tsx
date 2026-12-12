"use client";
import { useMemo, useState } from "react";
import { BarChart } from "@/components/BarChart";
import { Disclaimer, TopBar } from "@/components/ui";
import { pAtLeast, pAtLeastWithMulligan, pByTurn } from "@/core/hypergeometric";
import { CardTile, DeckArt } from "@/components/CardTile";
import { deckCardMap, deckSize, resolveCard } from "../card-db";
import { costCurve, counterDistribution, deckRows, successCount, totalCounterValue, type LabTarget } from "../lab";
import { OP_RULES } from "../rules";
import { useDecks } from "./useDecks";

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const TURNS = [1, 2, 3, 4, 5, 6];

type TargetKind = "card" | "cost" | "costLE" | "counter1" | "counter2" | "character" | "event" | "stage" | "trigger";

export function CurveLab() {
  const decks = useDecks();
  const deck = decks.active;
  const rows = useMemo(() => deckRows(deck), [deck]);
  const [kind, setKind] = useState<TargetKind>("card");
  const [cardNum, setCardNum] = useState<string>(rows[0]?.number ?? "");
  const [cost, setCost] = useState(2);
  const [kMin, setKMin] = useState(1);

  const effectiveCard = rows.some((r) => r.number === cardNum) ? cardNum : (rows[0]?.number ?? "");
  const target: LabTarget = useMemo(() => {
    switch (kind) {
      case "card":
        return { kind: "card", number: effectiveCard };
      case "cost":
        return { kind: "cost", cost };
      case "costLE":
        return { kind: "cost", cost, orLess: true };
      case "counter1":
        return { kind: "counter", min: 1000 };
      case "counter2":
        return { kind: "counter", min: 2000 };
      case "character":
        return { kind: "type", type: "CHARACTER" };
      case "event":
        return { kind: "type", type: "EVENT" };
      case "stage":
        return { kind: "type", type: "STAGE" };
      case "trigger":
        return { kind: "trigger" };
    }
  }, [kind, effectiveCard, cost]);

  const N = deckSize(deck);
  const K = successCount(deck, target);
  const hand = OP_RULES.openingHand;
  const pOpen = pAtLeast(N, K, hand, kMin);
  const pMull = pAtLeastWithMulligan(N, K, hand, kMin);
  const counters = counterDistribution(deck);

  return (
    <div className="min-h-dvh pb-10">
      <TopBar right={<DeckArt cards={Object.values(deckCardMap(deck))} />} title="One Piece · Opening Hand & Curve Lab" back="/one-piece/" />
      <main className="mx-auto max-w-4xl px-3 pt-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            Deck
            <select className="min-h-11 w-full rounded-lg bg-slate-800 px-2" value={deck.id} data-testid="lab-deck" onChange={(e) => decks.setActiveId(e.target.value)}>
              {decks.all.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({deckSize(d)})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            What to find
            <select className="min-h-11 w-full rounded-lg bg-slate-800 px-2" value={kind} data-testid="lab-kind" onChange={(e) => setKind(e.target.value as TargetKind)}>
              <option value="card">A specific card</option>
              <option value="cost">Cards costing exactly…</option>
              <option value="costLE">Cards costing … or less</option>
              <option value="counter1">Counter characters (+1K or more)</option>
              <option value="counter2">Counter characters (+2K)</option>
              <option value="character">Characters</option>
              <option value="event">Events</option>
              <option value="stage">Stages</option>
              <option value="trigger">Cards with [Trigger]</option>
            </select>
          </label>
          {kind === "card" && (
            <div className="flex items-end gap-2">
              {effectiveCard && <CardTile size="thumb" card={resolveCard(deck, effectiveCard)} />}
              <label className="min-w-0 flex-1 text-sm">
                Card
                <select className="min-h-11 w-full rounded-lg bg-slate-800 px-2" value={effectiveCard} data-testid="lab-card" onChange={(e) => setCardNum(e.target.value)}>
                  {rows.map((r) => (
                    <option key={r.number} value={r.number}>
                      {r.count}× {r.number} {r.card.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {(kind === "cost" || kind === "costLE") && (
            <label className="text-sm">
              Cost
              <input
                type="number"
                min={0}
                max={10}
                className="min-h-11 w-full rounded-lg bg-slate-800 px-2"
                value={cost}
                data-testid="lab-cost"
                onChange={(e) => setCost(Math.max(0, Number(e.target.value) || 0))}
              />
            </label>
          )}
          <label className="text-sm">
            At least (k)
            <input
              type="number"
              min={0}
              max={hand + 10}
              className="min-h-11 w-full rounded-lg bg-slate-800 px-2"
              value={kMin}
              data-testid="lab-k"
              onChange={(e) => setKMin(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-center" data-testid="lab-results">
          <div className="rounded-xl bg-slate-900 p-3">
            <div className="text-xs text-slate-400">Opening {hand}</div>
            <div className="text-3xl font-black text-sky-300" data-testid="lab-p-open" data-value={pOpen}>
              {pct(pOpen)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900 p-3">
            <div className="text-xs text-slate-400">With 1 mulligan</div>
            <div className="text-3xl font-black text-sky-300" data-testid="lab-p-mull" data-value={pMull}>
              {pct(pMull)}
            </div>
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {K} matching card{K === 1 ? "" : "s"} in a {N}-card deck · P(at least {kMin}). Mulligan modelled as an independent fresh {hand}-card draw
          from the full deck: 1 − (1 − p)². Exact BigInt hypergeometric.
        </p>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-center text-sm" data-testid="lab-turn-table">
            <thead className="text-xs text-slate-400">
              <tr>
                <th className="py-1 text-left">By your turn</th>
                {TURNS.map((t) => (
                  <th key={t}>T{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { label: "On the play (1st)", onThePlay: true, mulligan: false },
                { label: "On the draw (2nd)", onThePlay: false, mulligan: false },
                { label: "Play + mull", onThePlay: true, mulligan: true },
                { label: "Draw + mull", onThePlay: false, mulligan: true },
              ].map((r) => (
                <tr key={r.label} className="border-t border-slate-800">
                  <td className="py-2 text-left text-xs">{r.label}</td>
                  {TURNS.map((t) => (
                    <td key={t} className="tabular-nums">
                      {pct(pByTurn(N, K, kMin, t, { openingHand: hand, onThePlay: r.onThePlay, mulligan: r.mulligan }))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-xs text-slate-500">
            Cards seen = 5 + turn draws (going 1st skips the T1 draw). Life cards are a random face-down sample, so they don&apos;t change these odds;
            taking damage adds extra cards on top.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <BarChart title="Cost curve (cards per cost)" data={costCurve(deck)} testId="cost-curve" />
          <BarChart title="Character counter distribution" data={counters} testId="counter-dist" />
        </div>
        <p className="mt-2 text-sm text-slate-300" data-testid="counter-summary">
          {counters[1].count + counters[2].count} counter characters (+1K × {counters[1].count}, +2K × {counters[2].count}) · total counter value incl.
          events: <b>{(totalCounterValue(deck) / 1000).toLocaleString()}K</b>
        </p>
        <div className="mt-4">
          <Disclaimer />
        </div>
      </main>
    </div>
  );
}
