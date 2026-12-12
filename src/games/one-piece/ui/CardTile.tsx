"use client";
import type { OPCard, OPColor } from "../types";

const FROM: Record<OPColor, string> = {
  Red: "from-red-700",
  Green: "from-emerald-700",
  Blue: "from-blue-700",
  Purple: "from-purple-700",
  Black: "from-zinc-700",
  Yellow: "from-amber-500",
};
const TO: Record<OPColor, string> = {
  Red: "to-red-950",
  Green: "to-emerald-950",
  Blue: "to-blue-950",
  Purple: "to-purple-950",
  Black: "to-zinc-950",
  Yellow: "to-amber-800",
};

/** Second colour of a dual-colour card (literal class names so Tailwind generates them). */
const TO_DUAL: Record<OPColor, string> = {
  Red: "to-red-700",
  Green: "to-emerald-700",
  Blue: "to-blue-700",
  Purple: "to-purple-700",
  Black: "to-zinc-800",
  Yellow: "to-amber-600",
};

/** Gradient classes: single colour fades dark, dual colour blends first → second. */
export function colorClasses(colors: readonly OPColor[]): string {
  if (colors.length === 0) return "from-slate-600 to-slate-900 border-slate-400/60";
  const [a, b] = colors;
  return `${FROM[a]} ${b ? TO_DUAL[b] : TO[a]} border-white/30`;
}

export const k = (n: number) => (n % 1000 === 0 ? `${n / 1000}K` : n.toLocaleString());

export function CardTile({
  card,
  rested,
  selected,
  power,
  don,
  onClick,
  testId,
  size = "md",
  title,
}: {
  card: OPCard;
  rested?: boolean;
  selected?: boolean;
  /** Live power to show (defaults to the card's base power). */
  power?: number;
  /** Attached DON!! count badge. */
  don?: number;
  onClick?: () => void;
  testId?: string;
  size?: "sm" | "md";
  title?: string;
}) {
  const dims = size === "sm" ? "w-[64px] h-[88px] text-[10px]" : "w-[70px] h-[98px] text-[11px] sm:w-[84px] sm:h-[116px] sm:text-xs";
  const shownPower = power ?? card.power;
  const counter = card.type === "CHARACTER" ? card.counter : card.type === "EVENT" ? (card.eventCounter ?? 0) : 0;
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      data-rested={rested ? "true" : "false"}
      title={title ?? `${card.number} ${card.name}\n${card.effect}${card.trigger ? `\n[Trigger] ${card.trigger}` : ""}`}
      className={`relative shrink-0 ${dims} overflow-hidden rounded-lg border bg-gradient-to-b p-1 text-left leading-tight shadow transition-transform ${colorClasses(card.colors)} ${
        rested ? "rotate-6 opacity-60 grayscale-[40%]" : ""
      } ${selected ? "-translate-y-1 ring-4 ring-sky-400" : ""}`}
    >
      <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-[11px] font-black">
        {card.type === "LEADER" ? "L" : card.cost}
      </span>
      {counter > 0 && (
        <span className={`absolute right-1 top-1 rounded px-1 font-bold ${card.type === "EVENT" ? "bg-sky-900/90 text-sky-200" : "bg-black/70 text-yellow-300"}`}>
          +{k(counter)}
        </span>
      )}
      <span className="mt-6 line-clamp-3 block font-bold text-white">{card.name}</span>
      <span className="absolute bottom-1 left-1 right-1 flex items-end justify-between gap-0.5">
        <span className="font-black text-white">
          {card.type === "EVENT" ? "EVENT" : card.type === "STAGE" ? "STAGE" : k(shownPower)}
          {card.type !== "EVENT" && card.type !== "STAGE" && shownPower !== card.power ? <span className="text-emerald-300">*</span> : null}
        </span>
        <span className="flex items-center gap-0.5">
          {card.trigger && <span className="rounded bg-amber-400 px-0.5 text-[9px] font-black text-black" title="Has [Trigger]">T</span>}
          {don ? <span className="rounded bg-yellow-300 px-1 text-[10px] font-black text-black">D{don}</span> : null}
          {card.placeholder && <span className="text-amber-300">?</span>}
        </span>
      </span>
    </button>
  );
}
