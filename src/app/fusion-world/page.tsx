import Link from "next/link";
import { fusionWorld } from "@/games/fusion-world";

export default function FusionWorldHome() {
  return (
    <main className="mx-auto max-w-2xl px-4 pt-6">
      <Link href="/" className="text-sm text-slate-400 underline">
        ← All games
      </Link>
      <h1 className="mt-2 text-2xl font-black">{fusionWorld.name}</h1>
      <div className="mt-4 grid gap-2">
        {fusionWorld.modes.map((m) => (
          <Link key={m.id} href={m.href} data-testid={`mode-${m.id}`} className="flex min-h-14 flex-col justify-center rounded-xl bg-slate-800 px-3 py-2 hover:bg-slate-700">
            <span className="font-semibold">{m.label}</span>
            <span className="text-xs text-slate-400">{m.description}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
