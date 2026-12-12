import type { Metadata } from "next";
import Link from "next/link";
import { onePiece } from "@/games/one-piece";

export const metadata: Metadata = { title: "One Piece Card Game · TCG Goldfish" };

export default function OnePieceHome() {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-6">
      <Link href="/" className="inline-flex min-h-11 items-center text-sm text-slate-400 underline">
        ← All games
      </Link>
      <h1 className="mt-2 text-2xl font-black">{onePiece.name}</h1>
      <p className="text-sm text-slate-400">{onePiece.tagline}</p>
      <div className="mt-4 grid gap-2">
        {onePiece.modes.map((m) => (
          <Link key={m.id} href={m.href} data-testid={`mode-${m.id}`} className="flex min-h-14 flex-col justify-center rounded-xl bg-slate-800 px-3 py-2 hover:bg-slate-700">
            <span className="font-semibold">{m.label}</span>
            <span className="text-xs text-slate-400">{m.description}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
