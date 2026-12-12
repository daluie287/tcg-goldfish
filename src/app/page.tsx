import Link from "next/link";
import { GAMES } from "@/games/registry";

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl px-4 pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <h1 className="text-3xl font-black tracking-tight">
        TCG <span className="text-orange-400">Goldfish</span>
      </h1>
      <p className="mt-1 text-slate-400">Mock hands, goldfish turns &amp; opening-hand odds. Works offline once loaded.</p>

      <div className="mt-6 grid gap-4">
        {GAMES.map((g) => (
          <section
            key={g.id}
            data-testid={`game-${g.id}`}
            className={`rounded-2xl border border-slate-700 bg-slate-900/70 p-4 ${g.status !== "available" ? "opacity-60" : ""}`}
          >
            <div className={`mb-3 h-1.5 w-24 rounded-full bg-gradient-to-r ${g.accent}`} />
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-xl font-bold">{g.name}</h2>
              {g.status === "coming-soon" && (
                <span className="rounded-full bg-sky-900 px-2 py-0.5 text-xs font-semibold text-sky-200">Coming next</span>
              )}
            </div>
            <p className="text-sm text-slate-400">{g.tagline}</p>
            {g.modes.length > 0 && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {g.modes.map((m) => (
                  <Link
                    key={m.id}
                    href={m.href}
                    data-testid={`mode-${m.id}`}
                    className="flex min-h-14 flex-col justify-center rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 hover:border-orange-400 hover:bg-slate-700"
                  >
                    <span className="font-semibold">{m.label}</span>
                    <span className="text-xs text-slate-400">{m.description}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
      <p className="mt-8 text-xs text-slate-500">
        Fan-made practice tool. Not affiliated with Bandai. Card data is abbreviated reference data and may differ from printed cards.
      </p>
    </main>
  );
}
