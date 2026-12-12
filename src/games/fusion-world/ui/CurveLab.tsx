"use client";
import { useMemo, useState } from "react";
import { Disclaimer, TopBar } from "@/components/ui";
import { pAtLeast, pAtLeastWithMulligan, pByTurn } from "@/core/hypergeometric";
import { deckSize } from "../card-db";
import { comboDistribution, costCurve, deckRows, successCount, type LabTarget } from "../lab";
import { FW_RULES } from "../rules";
import { useDecks } from "./useDecks";

const pct = (p: number) => `${(p * 100).toFixed(1)}%`;
const TURNS = [1, 2, 3, 4, 5, 6];

type TargetKind = "card" | "cost" | "costLE" | "combo5" | "combo10" | "battle" | "extra";

/** Single-series bar chart (SVG). Values are direct-labelled; <title> gives hover tooltips. */
function BarChart({ data, title, testId }: { data: { label: string; count: number }[]; title: string; testId: string }) {
  const W = 320;
  const H = 150;
  const pad = { l: 8, r: 8, t: 18, b: 22 };
  const max = Math.max(1, ...data.map((d) => d.count));
  const slot = (W - pad.l - pad.r) / data.length;
  const bw = Math.max(8, slot - 6);
  const plotH = H - pad.t - pad.b;
  return (
    <figure className="min-w-0" data-testid={testId}>
      <figcaption className="mb-1 text-sm font-bold">{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full max-w-md" role="img" aria-label={title}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="#475569" strokeWidth={1} />
        {data.map((d, i) => {
          const h = (d.count / max) * plotH;
          const x = pad.l + i * slot + (slot - bw) / 2;
          const y = H - pad.b - h;
          const r = Math.min(4, h / 2, bw / 2);
          // rounded top, square baseline
          const path =
            h <= 0
              ? ""
              : `M${x},${H - pad.b} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${H - pad.b} Z`;
          return (
            <g key={d.label}>
              <title>{`${d.label}: ${d.count} card${d.count === 1 ? "" : "s"}`}</title>
              <rect x={pad.l + i * slot} y={pad.t - 14} width={slot} height={plotH + 14} fill="transparent" />
              {path && <path d={path} fill="#fb923c" />}
              <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize={11} fill="#e2e8f0">
                {d.count}
              </text>
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="#94a3b8">
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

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
      case "combo5":
        return { kind: "combo", min: 5000 };
      case "combo10":
        return { kind: "combo", min: 10000 };
      case "battle":
        return { kind: "type", type: "BATTLE" };
      case "extra":
        return { kind: "type", type: "EXTRA" };
    }
  }, [kind, effectiveCard, cost]);

  const N = deckSize(deck);
  const K = successCount(deck, target);
  const hand = FW_RULES.openingHand;
  const pOpen = pAtLeast(N, K, hand, kMin);
  const pMull = pAtLeastWithMulligan(N, K, hand, kMin);

  return (
    <div className="min-h-dvh pb-10">
      <TopBar title="Opening Hand & Curve Lab" />
      <main className="mx-auto max-w-4xl px-3 pt-2">
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-sm">
            Deck
            <select
              className="min-h-11 w-full rounded-lg bg-slate-800 px-2"
              value={deck.id}
              data-testid="lab-deck"
              onChange={(e) => decks.setActiveId(e.target.value)}
            >
              {decks.all.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({deckSize(d)})
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            What to find
            <select
              className="min-h-11 w-full rounded-lg bg-slate-800 px-2"
              value={kind}
              data-testid="lab-kind"
              onChange={(e) => setKind(e.target.value as TargetKind)}
            >
              <option value="card">A specific card</option>
              <option value="cost">Cards costing exactly…</option>
              <option value="costLE">Cards costing … or less</option>
              <option value="combo5">Combo cards (+5K or more)</option>
              <option value="combo10">Combo cards (+10K)</option>
              <option value="battle">Battle cards</option>
              <option value="extra">Extra cards</option>
            </select>
          </label>
          {kind === "card" && (
            <label className="text-sm sm:col-span-2">
              Card
              <select
                className="min-h-11 w-full rounded-lg bg-slate-800 px-2"
                value={effectiveCard}
                data-testid="lab-card"
                onChange={(e) => setCardNum(e.target.value)}
              >
                {rows.map((r) => (
                  <option key={r.number} value={r.number}>
                    {r.count}× {r.number} {r.card.name}
                  </option>
                ))}
              </select>
            </label>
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
            <div className="text-3xl font-black text-orange-300" data-testid="lab-p-open" data-value={pOpen}>
              {pct(pOpen)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-900 p-3">
            <div className="text-xs text-slate-400">With 1 mulligan</div>
            <div className="text-3xl font-black text-orange-300" data-testid="lab-p-mull" data-value={pMull}>
              {pct(pMull)}
            </div>
          </div>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          {K} matching card{K === 1 ? "" : "s"} in a {N}-card deck · P(at least {kMin}). Mulligan modelled as an independent fresh
          6-card draw from the full deck: 1 − (1 − p)². Exact BigInt hypergeometric.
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
            Cards seen = 6 + turn draws (going 1st skips the T1 draw). Life cards are a random face-down sample, so they don&apos;t change these odds.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <BarChart title="Cost curve (cards per cost)" data={costCurve(deck)} testId="cost-curve" />
          <BarChart title="Combo value distribution" data={comboDistribution(deck)} testId="combo-dist" />
        </div>
        <div className="mt-4">
          <Disclaimer />
        </div>
      </main>
    </div>
  );
}
