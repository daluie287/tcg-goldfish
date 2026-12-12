"use client";
import { useRef, useState } from "react";
import { markArtBroken } from "@/core/card-art";
import { useArtSrc, useDeckArt } from "./useCardArt";
import { Btn, Modal } from "./ui";

interface Card {
  number: string;
  name: string;
  image?: string;
  type: string;
  color?: string;
  colors?: string[];
  cost: number;
  specifiedCost?: string;
  power: number;
  comboPower?: number;
  counter?: number;
  eventCounter?: number;
  life?: number;
  traits?: string;
  attribute?: string;
  effect: string;
  trigger?: string;
  awakenedImage?: string;
  awakenedName?: string;
  awakenedPower?: number;
  awakenedEffect?: string;
  placeholder?: boolean;
}

export const k = (n: number) => (n % 1000 === 0 ? `${n / 1000}K` : n.toLocaleString());

const colors: Record<string, string> = {
  Red: "#b91c1c", Green: "#047857", Blue: "#1d4ed8", Yellow: "#b45309",
  Purple: "#7e22ce", Black: "#3f3f46", Multi: "#a21caf",
};

function face(card: Card, back: boolean) {
  return back ? {
    ...card, image: card.awakenedImage, name: card.awakenedName ?? card.name,
    power: card.awakenedPower ?? card.power, effect: card.awakenedEffect ?? card.effect,
  } : card;
}

function Art({ card }: { card: Card }) {
  const src = useArtSrc(card.image);
  const [a = "Multi", b] = card.colors ?? [card.color ?? "Multi"];
  if (!src) return (
    <span className="absolute inset-0 flex items-center justify-center px-1 font-bold text-white"
      style={{ background: `linear-gradient(145deg,${colors[a]},${colors[b] ?? "#111827"})` }}>
      <span data-card-name className="truncate">{card.name}</span>
    </span>
  );
  // Static export. Keep the original URL as the opaque Cache Storage key.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={card.name} loading="lazy" decoding="async" referrerPolicy="no-referrer"
    draggable={false} onError={() => markArtBroken(src)} className="absolute inset-0 size-full object-cover" />;
}

function Inspect({ card, awakened, close }: { card: Card; awakened: boolean; close: () => void }) {
  const [back, flip] = useState(awakened);
  const c = face(card, back);
  const counter = c.eventCounter ?? c.counter;
  return (
    <Modal open onClose={close} title={c.name} testId="card-inspect">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="relative mx-auto aspect-[63/88] w-full max-w-[min(38dvh,340px)] overflow-hidden rounded-xl shadow-xl">
          <Art card={c} />
        </div>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <b className="text-xs tracking-wide text-sky-300">{c.number} · {c.type}</b>
            {card.type === "LEADER" && (card.awakenedImage || card.awakenedPower) &&
              <Btn small data-testid="inspect-flip" onClick={() => flip(!back)}>{back ? "Show front" : "Show awakened"}</Btn>}
          </div>
          <p className="font-bold">{[
            c.color ?? c.colors?.join("/"), c.type !== "LEADER" && `Cost ${c.cost} ${c.specifiedCost ?? ""}`,
            c.power && `Power ${c.power.toLocaleString()}`, c.comboPower != null && c.type === "BATTLE" && `Combo +${c.comboPower}`,
            counter != null && c.type !== "LEADER" && `Counter +${counter}`, c.life && `Life ${c.life}`,
          ].filter(Boolean).join(" · ")}</p>
          <p className="text-slate-400">{[c.attribute, c.traits].filter(Boolean).join(" · ")}</p>
          <p className="whitespace-pre-line leading-relaxed">{c.effect}</p>
          {c.trigger && <p className="text-amber-300">[Trigger] {c.trigger}</p>}
        </div>
      </div>
    </Modal>
  );
}

export function InspectButton({ card, awakened = false }: { card: Card; awakened?: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <Btn small variant="ghost" data-testid="inspect" onClick={() => setOpen(true)}>Inspect</Btn>
    {open && <Inspect card={card} awakened={awakened} close={() => setOpen(false)} />}
  </>;
}

interface TileProps {
  card: Card;
  awakened?: boolean;
  rested?: boolean;
  selected?: boolean;
  buff?: number;
  power?: number;
  don?: number;
  onClick?: () => void;
  testId?: string;
  size?: "counter" | "thumb" | "sm" | "md";
  title?: string;
}

export function CardTile({ card, awakened = false, rested, selected, buff = 0, power, don, onClick, testId, size = "md", title }: TileProps) {
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  const cancel = () => window.clearTimeout(timer.current);
  const c = face(card, awakened);
  const bonus = c.comboPower ?? c.eventCounter ?? c.counter;
  const shownPower = power ?? c.power + buff;
  const dims = { counter: "w-[52px]", thumb: "w-11", sm: "w-16", md: "w-[76px] md:w-[88px]" };
  return <>
    <button type="button" data-testid={testId} data-rested={!!rested} data-type={c.type}
      title={title ?? `${c.number} ${c.name}\n${c.effect}${c.trigger ? `\n[Trigger] ${c.trigger}` : ""}`}
      aria-pressed={selected}
      aria-label={size === "counter" ? `${c.name}, +${bonus} counter` : c.name}
      onPointerDown={() => {
        held.current = false;
        timer.current = window.setTimeout(() => { held.current = true; setOpen(true); }, 480);
      }}
      onPointerCancel={cancel} onPointerLeave={cancel} onPointerUp={cancel}
      onContextMenu={e => { e.preventDefault(); setOpen(true); }}
      onClick={e => {
        if (held.current && e.detail) return;
        if (onClick) onClick();
        else setOpen(true);
      }}
      className={`card-tile relative aspect-[63/88] shrink-0 self-start overflow-hidden rounded-lg bg-slate-800 text-[11px] font-black text-white shadow-md ring-1 ring-white/20 ${dims[size]} ${rested ? "rotate-6 opacity-65 grayscale-[40%]" : ""} ${selected ? "outline-2 outline-offset-1 outline-sky-300" : ""}`}>
      <Art card={c} />
      {size === "counter" ? (
        <>
          {c.type === "EVENT" && <span className="absolute inset-x-0 top-0 bg-sky-950/90 text-sky-100">{c.cost} DON!!</span>}
          <span className="absolute inset-x-0 bottom-0 bg-slate-950/90 text-amber-200">+{k(bonus ?? 0)}</span>
        </>
      ) : size !== "thumb" && <>
        <span className="absolute left-0.5 top-0.5 grid size-5 place-items-center rounded-full bg-slate-950/85 ring-1 ring-white/50">{c.type === "LEADER" ? "L" : c.cost}</span>
        {!!bonus && <span className="absolute right-0.5 top-0.5 rounded bg-slate-950/85 px-1 text-amber-200">+{k(bonus)}</span>}
        <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-linear-to-t from-black via-black/85 to-transparent px-1 pb-0.5 pt-2">
          <span className={shownPower !== c.power ? "text-emerald-300" : ""}>{shownPower || c.type === "CHARACTER" ? k(shownPower) : c.type}</span>
          {don ? <span className="rounded bg-amber-300 px-1 text-black">D{don}</span> : c.trigger ? <span className="text-amber-300">T</span> : c.placeholder && "?"}
        </span>
      </>}
    </button>
    {open && <Inspect card={card} awakened={awakened} close={() => setOpen(false)} />}
  </>;
}

export function DeckArt({ cards }: { cards: Card[] }) {
  const art = useDeckArt(cards.flatMap(c => [c.image, c.awakenedImage]));
  if (!art.total) return null;
  return <button type="button" data-testid="deck-art" title="Cache deck art for offline" aria-label="Cache deck art for offline"
    className="min-h-11 shrink-0 px-2 text-xs font-semibold text-teal-300"
    disabled={art.running || !art.online || art.cached === art.total} onClick={art.start}>
    {art.cached === art.total ? "Art offline" : art.running ? "Saving art" : "↓ Cache art"} {art.cached}/{art.total}
  </button>;
}
