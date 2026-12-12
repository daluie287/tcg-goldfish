"use client";
import Link from "next/link";
import { useEffect, type ButtonHTMLAttributes, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Variant = "primary" | "secondary" | "danger" | "ghost" | "success";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-orange-500 text-white hover:bg-orange-400 active:bg-orange-600",
  secondary: "bg-slate-700 text-slate-100 hover:bg-slate-600 active:bg-slate-800",
  danger: "bg-rose-700 text-white hover:bg-rose-600 active:bg-rose-800",
  success: "bg-emerald-600 text-white hover:bg-emerald-500 active:bg-emerald-700",
  ghost: "bg-transparent text-slate-200 hover:bg-slate-800 border border-slate-600",
};

export function Btn({
  variant = "secondary",
  className = "",
  small,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        small ? "px-2 text-sm" : "px-3 text-sm sm:text-base"
      } ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  testId,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  testId?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && (testId === "card-inspect" || !document.querySelector('[data-testid="card-inspect"]'))) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, testId]);
  if (!open) return null;
  const dialog = (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid={testId}
        className="flex max-h-[94dvh] w-full max-w-2xl flex-col rounded-t-2xl border border-slate-700 bg-slate-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-700 px-4 py-2">
          <h2 className="text-lg font-bold">{title}</h2>
          <Btn variant="ghost" onClick={onClose} aria-label="Close" data-testid="modal-close">
            ✕
          </Btn>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
  // Portal to <body> so an ancestor's stacking context (e.g. the inactive
  // board's opacity in split two-sided view) can't trap the modal beneath
  // the other board.
  return typeof document === "undefined" ? dialog : createPortal(dialog, document.body);
}

export function TopBar({ title, back = "/", right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-800 bg-[#0b1020]/95 px-2 py-1 backdrop-blur pt-[max(0.25rem,env(safe-area-inset-top))]">
      <Link href={back} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-xl hover:bg-slate-800" aria-label="Back">
        ←
      </Link>
      <h1 className="min-w-0 flex-1 truncate text-base font-bold sm:text-lg">{title}</h1>
      {right}
    </header>
  );
}

export function Disclaimer() {
  return (
    <p className="text-xs text-amber-300/80" data-testid="data-disclaimer">
      Card data comes from the bundled card catalog (unofficial; may lag errata or new sets). Unknown cards are editable placeholders. Edit any card in Decks.
    </p>
  );
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div
      role="status"
      data-testid="toast"
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] mx-auto w-fit max-w-[90vw] rounded-lg bg-rose-700/95 px-4 py-2 text-sm font-semibold text-white shadow-lg"
    >
      {message}
    </div>
  );
}
