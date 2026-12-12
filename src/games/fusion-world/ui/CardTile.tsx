"use client";
import type { FWCard } from "../types";

export const COLOR_STYLES: Record<string, string> = {
  Red: "from-red-700 to-red-900 border-red-400/60",
  Blue: "from-blue-700 to-blue-900 border-blue-400/60",
  Green: "from-emerald-700 to-emerald-900 border-emerald-400/60",
  Yellow: "from-amber-500 to-amber-800 border-amber-300/70",
  Black: "from-zinc-700 to-zinc-950 border-zinc-400/60",
  Multi: "from-fuchsia-700 to-slate-900 border-fuchsia-400/60",
};

export const k = (n: number) => (n % 1000 === 0 ? `${n / 1000}K` : n.toLocaleString());

export function CardTile({
  card,
  rested,
  selected,
  buff,
  onClick,
  testId,
  size = "md",
  title,
}: {
  card: FWCard;
  rested?: boolean;
  selected?: boolean;
  buff?: number;
  onClick?: () => void;
  testId?: string;
  size?: "sm" | "md";
  title?: string;
}) {
  const dims = size === "sm" ? "w-[64px] h-[88px] text-[10px]" : "w-[72px] h-[100px] text-[11px] sm:w-[84px] sm:h-[116px] sm:text-xs";
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      data-rested={rested ? "true" : "false"}
      title={title ?? `${card.number} ${card.name}\n${card.effect}`}
      className={`relative shrink-0 ${dims} overflow-hidden rounded-lg border bg-gradient-to-b p-1 text-left leading-tight shadow transition-transform ${
        COLOR_STYLES[card.color] ?? COLOR_STYLES.Multi
      } ${rested ? "rotate-6 opacity-60 grayscale-[40%]" : ""} ${selected ? "ring-4 ring-orange-400 -translate-y-1" : ""}`}
    >
      <span className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/70 text-[11px] font-black">
        {card.type === "LEADER" ? "L" : card.cost}
      </span>
      {card.comboPower > 0 && (
        <span className="absolute right-1 top-1 rounded bg-black/70 px-1 font-bold text-yellow-300">+{k(card.comboPower)}</span>
      )}
      <span className="mt-6 line-clamp-3 block font-bold text-white">{card.name}</span>
      <span className="absolute bottom-1 left-1 right-1 flex items-end justify-between">
        <span className="font-black text-white">
          {card.type === "EXTRA" ? "EXTRA" : k(card.power + (buff ?? 0))}
          {buff ? <span className="text-emerald-300">*</span> : null}
        </span>
        {card.placeholder && <span className="text-amber-300">?</span>}
      </span>
    </button>
  );
}
