"use client";
import { useState, type ComponentProps, type ReactNode } from "react";
import { CardTile, InspectButton } from "./CardTile";
import { Btn } from "./ui";

export function Hud({ label, count, children }: { label: string; count: number; children: ReactNode }) {
  const [toggle, setToggle] = useState<{ count: number; open: boolean }>();
  // A new selection opens the HUD even after a previous selection was dismissed.
  if (toggle && toggle.count !== count) setToggle(undefined);
  const open = toggle?.open ?? count > 0;
  return (
    <div className="hud min-w-0">
      <button type="button" data-testid="hud-toggle" aria-expanded={open} onClick={() => setToggle({ count, open: !open })}
        className="flex min-h-11 w-full items-center justify-between rounded-full border border-slate-700 bg-slate-800/75 px-4 text-xs font-bold text-sky-200 md:hidden">
        {label}<span>{open ? "−" : "+"}</span>
      </button>
      <div className={open ? "hud-content" : "hud-content hidden md:block"}>{children}</div>
    </div>
  );
}

export function Sheet({ card, close, children, visible = true }: {
  card: ComponentProps<typeof CardTile>["card"];
  close: () => void;
  children: ReactNode;
  visible?: boolean;
}) {
  return (
    <div className={visible ? "action-sheet" : "hidden md:block"} data-testid={visible ? "action-sheet" : undefined}>
      {visible && (
        <div className="flex items-center gap-2 md:hidden">
          <CardTile card={card} size="thumb" />
          <div className="min-w-0 flex-1">
            <strong data-card-name className="block truncate text-sm">{card.name}</strong>
            <span className="text-xs text-slate-400">{card.number}</span>
          </div>
          <InspectButton card={card} />
          <Btn small aria-label="Close actions" onClick={close}>✕</Btn>
        </div>
      )}
      {children}
    </div>
  );
}
