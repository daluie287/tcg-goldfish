"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Btn, Disclaimer, Modal, TopBar } from "@/components/ui";
import { deckCardMap, deckSize, leaderLife, lookupCard, placeholderCard, resolveCard } from "../card-db";
import { OP_CARDS } from "../cards";
import { opCatalogCard, opCatalogCards } from "../catalog";
import { exportDecklist, importDecklist, type ImportResult } from "../import";
import { OP_RULES } from "../rules";
import { OP_COLORS, OP_TYPES, type OPCard, type OPCardType, type OPColor, type OPDeck } from "../types";
import { validateDeck } from "../validate";
import { CardTile, DeckArt, k } from "@/components/CardTile";
import { newDeckId, useDecks } from "./useDecks";

export function DeckManager() {
  const decks = useDecks();
  const [selectedId, setSelectedId] = useState(decks.activeId);
  const deck = decks.byId(selectedId) ?? decks.active;
  const [importName, setImportName] = useState("");
  const [importText, setImportText] = useState("");
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [editing, setEditing] = useState<OPCard | null>(null);
  const [editCount, setEditCount] = useState<number | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [copied, setCopied] = useState(false);

  const validation = useMemo(() => validateDeck(deck), [deck]);
  const editable = !deck.sample;
  const size = deckSize(deck);
  const leader = resolveCard(deck, deck.leader);

  const select = (id: string) => {
    setSelectedId(id);
    decks.setActiveId(id);
  };

  const update = (patch: Partial<OPDeck>) => {
    if (!editable) return;
    decks.upsert({ ...deck, ...patch });
  };

  const duplicate = () => {
    const copy: OPDeck = { ...deck, id: newDeckId(), name: `${deck.name} (copy)`, sample: false, main: deck.main.map((e) => ({ ...e })) };
    decks.upsert(copy);
    select(copy.id);
  };

  const doImport = () => {
    const r = importDecklist(importText, importName || "Imported deck", newDeckId());
    setImportResult(r);
    if (r.deck.main.length > 0 || r.deck.leader) {
      decks.upsert(r.deck);
      select(r.deck.id);
    }
  };

  const setCount = (number: string, count: number) => {
    const c = Math.max(0, Math.min(OP_RULES.deckSize, count));
    const main = c === 0 ? deck.main.filter((e) => e.number !== number) : deck.main.map((e) => (e.number === number ? { ...e, count: c } : e));
    update({ main });
  };

  const saveCard = (card: OPCard, count: number | null) => {
    const customCards = { ...deck.customCards, [card.number]: { ...card, placeholder: false } };
    if (card.type === "LEADER") {
      update({ customCards, leader: card.number, main: deck.main.filter((e) => e.number !== card.number) });
    } else if (count !== null) {
      const exists = deck.main.some((e) => e.number === card.number);
      const main = exists ? deck.main.map((e) => (e.number === card.number ? { ...e, count } : e)) : [...deck.main, { number: card.number, count }];
      update({ customCards, main: main.filter((e) => e.count > 0) });
    } else {
      update({ customCards });
    }
    setEditing(null);
  };

  const leaderOptions = useMemo(() => {
    const catalog = opCatalogCards();
    const builtIn = (catalog.length > 0 ? catalog : OP_CARDS).filter((c) => c.type === "LEADER");
    const custom = Object.values(deck.customCards).filter((c) => c.type === "LEADER" && !builtIn.some((b) => b.number === c.number));
    return [...builtIn, ...custom];
  }, [deck.customCards]);

  const exportText = exportDecklist(deck);

  return (
    <div className="min-h-dvh pb-10">
      <TopBar title="One Piece · Decks & Import" back="/one-piece/" />
      <main className="mx-auto grid max-w-6xl gap-3 px-2 pt-2 lg:grid-cols-[300px_1fr]">
        <aside className="flex min-w-0 flex-col gap-2">
          <h2 className="text-sm font-bold uppercase text-slate-400">Your decks</h2>
          <ul className="flex flex-col gap-1" data-testid="deck-list">
            {decks.all.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  data-testid={`deck-item-${d.id}`}
                  onClick={() => select(d.id)}
                  className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm ${
                    d.id === deck.id ? "bg-sky-500/20 ring-1 ring-sky-400" : "bg-slate-800 hover:bg-slate-700"
                  }`}
                >
                  <span className="truncate">
                    {d.sample ? "★ " : ""}
                    {d.name}
                  </span>
                  <span className="text-xs text-slate-400">{deckSize(d)}</span>
                </button>
              </li>
            ))}
          </ul>

          <section className="mt-2 rounded-xl border border-slate-700 bg-slate-900 p-3">
            <h2 className="mb-2 font-bold">Import decklist</h2>
            <input
              className="mb-2 min-h-11 w-full rounded-lg bg-slate-800 px-3"
              placeholder="Deck name"
              value={importName}
              data-testid="deck-import-name"
              onChange={(e) => setImportName(e.target.value)}
            />
            <textarea
              className="h-40 w-full rounded-lg bg-slate-800 p-2 font-mono text-sm"
              placeholder={"1xOP01-001\n4xOP01-016\n\nor\nLeader: OP01-001 Roronoa Zoro\n4x OP01-016 Nami\n4 Nami OP01-016"}
              value={importText}
              data-testid="deck-import-textarea"
              onChange={(e) => setImportText(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Accepts OPTCGSim / Egman (<code>4xOP01-016</code>), Limitless (<code>4 Nami OP01-016</code>), <code>4x OP01-016 Name</code>, Leader lines or sections.
            </p>
            <Btn variant="primary" className="mt-2 w-full" data-testid="deck-import-button" disabled={!importText.trim()} onClick={doImport}>
              Import &amp; save
            </Btn>
            {importResult && (
              <div className="mt-2 text-xs" data-testid="deck-import-result">
                <p className="text-emerald-300">
                  Imported {deckSize(importResult.deck)} cards{importResult.deck.leader ? ` + leader ${importResult.deck.leader}` : ""}.
                </p>
                {importResult.placeholders.length > 0 && <p className="text-amber-300">Placeholders (edit stats): {importResult.placeholders.join(", ")}</p>}
                {importResult.warnings.map((w, i) => (
                  <p key={i} className="text-amber-300">
                    {w}
                  </p>
                ))}
                {importResult.errors.map((e) => (
                  <p key={e.line} className="break-words text-rose-300" data-testid="deck-import-error">
                    Line {e.line}: {e.message} — <code>{e.raw}</code>
                  </p>
                ))}
              </div>
            )}
          </section>
        </aside>

        <section className="min-w-0 rounded-xl border border-slate-700 bg-slate-900 p-3">
          <div className="flex flex-wrap items-center gap-2">
            {editable ? (
              <input
                className="min-h-11 min-w-0 flex-1 rounded-lg bg-slate-800 px-3 text-lg font-bold"
                value={deck.name}
                aria-label="Deck name"
                data-testid="deck-name"
                onChange={(e) => update({ name: e.target.value })}
              />
            ) : (
              <h2 className="flex-1 text-lg font-bold">★ {deck.name}</h2>
            )}
            <span className={`rounded-full px-2 py-1 text-xs font-bold ${validation.legal ? "bg-emerald-800" : "bg-amber-800"}`} data-testid="deck-legal">
              {size}/{OP_RULES.deckSize} · {validation.legal ? "Legal" : "Not legal"}
            </span>
          </div>
          {deck.notes && <p className="mt-1 text-sm text-slate-400">{deck.notes}</p>}

          <div className="mt-2 flex flex-wrap gap-1">
            <Link
              href={`/one-piece/solo/?deck=${encodeURIComponent(deck.id)}`}
              className="inline-flex min-h-11 items-center rounded-lg bg-sky-600 px-3 text-sm font-semibold"
              onClick={() => decks.setActiveId(deck.id)}
              data-testid="play-deck"
            >
              Goldfish this deck
            </Link>
            <Btn onClick={duplicate} data-testid="duplicate-deck">
              {deck.sample ? "Duplicate to edit" : "Duplicate"}
            </Btn>
            <Btn onClick={() => setShowExport(true)} data-testid="export-deck">
              Export
            </Btn>
            {editable && (
              <>
                <Btn
                  data-testid="quick-add"
                  onClick={() => {
                    setEditing({ ...placeholderCard(""), name: "", placeholder: false, effect: "", colors: leader.colors.slice(0, 1) });
                    setEditCount(4);
                  }}
                >
                  + Quick-add card
                </Btn>
                <Btn
                  variant="danger"
                  data-testid="delete-deck"
                  onClick={() => {
                    if (window.confirm(`Delete "${deck.name}"?`)) {
                      decks.remove(deck.id);
                      select(decks.all[0].id);
                    }
                  }}
                >
                  Delete
                </Btn>
              </>
            )}
          </div>

          {validation.issues.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-xs" data-testid="deck-issues">
              {validation.issues.map((i, idx) => (
                <li key={idx} className={i.level === "error" ? "text-rose-300" : "text-amber-300"}>
                  {i.level === "error" ? "✖" : "⚠"} {i.message}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-slate-800 p-2 text-sm">
            {deck.leader && <CardTile card={resolveCard(deck, deck.leader)} size="thumb" />}
            <span className="font-bold">Leader:</span>
            {editable ? (
              <select className="min-h-11 min-w-[14rem] flex-1 rounded-lg bg-slate-900 px-2" value={deck.leader} data-testid="leader-select" onChange={(e) => update({ leader: e.target.value })}>
                {!deck.leader && <option value="">— choose —</option>}
                {!leaderOptions.some((l) => l.number === deck.leader) && deck.leader && <option value={deck.leader}>{deck.leader}</option>}
                {leaderOptions.map((l) => (
                  <option key={l.number} value={l.number}>
                    {l.number} {l.name} ({l.colors.join("/")})
                  </option>
                ))}
              </select>
            ) : (
              <span>
                {deck.leader} {leader.name} ({leader.colors.join("/")})
              </span>
            )}
            {deck.leader && (
              <span className="rounded bg-slate-900 px-2 py-1 text-xs" data-testid="leader-life">
                {leaderLife(leader)} life · {k(leader.power)}
              </span>
            )}
            {editable && deck.leader && (
              <Btn
                small
                onClick={() => {
                  setEditing({ ...leader, type: "LEADER" });
                  setEditCount(null);
                }}
              >
                Edit leader
              </Btn>
            )}
          </div>

          <DeckArt cards={Object.values(deckCardMap(deck))} />
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm" data-testid="deck-table">
              <thead className="text-left text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-1">#</th>
                  <th>Card</th>
                  <th className="hidden sm:table-cell">Cost</th>
                  <th className="hidden sm:table-cell">Power</th>
                  <th className="hidden sm:table-cell">Counter</th>
                  <th className="text-right">Copies</th>
                </tr>
              </thead>
              <tbody>
                {deck.main.map((e) => {
                  const c = resolveCard(deck, e.number);
                  const counter = c.type === "CHARACTER" ? c.counter : (c.eventCounter ?? 0);
                  return (
                    <tr key={e.number} className="border-t border-slate-800" data-testid="deck-row">
                      <td className="py-1 pr-2 text-xs text-slate-400">
                        <div className="flex items-center gap-2"><CardTile card={c} size="thumb" /><span className="hidden sm:inline">{e.number}</span></div>
                      </td>
                      <td className="min-w-0">
                        <button
                          type="button"
                          className="min-h-11 min-w-11 text-left"
                          onClick={() => {
                            setEditing(c);
                            setEditCount(e.count);
                          }}
                          title={c.effect}
                        >
                          <span data-card-name className={c.placeholder ? "text-amber-300" : ""}>{c.name}</span>
                          {c.trigger && <span className="ml-1 rounded bg-amber-400 px-1 text-[10px] font-black text-black">T</span>}
                          <span className="block text-xs text-slate-500 sm:hidden">
                            {c.type.toLowerCase()} · {c.cost} · {c.type === "CHARACTER" ? k(c.power) : "—"}
                            {counter ? ` · +${k(counter)}` : ""}
                          </span>
                        </button>
                      </td>
                      <td className="hidden sm:table-cell">{c.cost}</td>
                      <td className="hidden sm:table-cell">{c.type === "CHARACTER" ? k(c.power) : c.type.toLowerCase()}</td>
                      <td className="hidden sm:table-cell">{counter ? `+${k(counter)}${c.type === "EVENT" ? " (ev)" : ""}` : "—"}</td>
                      <td className="text-right">
                        {editable ? (
                          <span className="inline-flex items-center gap-1">
                            <Btn small aria-label={`Remove one ${c.name}`} onClick={() => setCount(e.number, e.count - 1)}>
                              −
                            </Btn>
                            <span className={`w-6 text-center font-bold ${e.count > OP_RULES.maxCopies ? "text-rose-400" : ""}`}>{e.count}</span>
                            <Btn small aria-label={`Add one ${c.name}`} onClick={() => setCount(e.number, e.count + 1)}>
                              +
                            </Btn>
                          </span>
                        ) : (
                          <b>{e.count}</b>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!editable && <p className="mt-2 text-xs text-slate-400">Sample decks are read-only. Duplicate to edit cards and counts.</p>}
          <div className="mt-3">
            <Disclaimer />
          </div>
        </section>
      </main>

      <Modal open={showExport} onClose={() => setShowExport(false)} title="Export decklist" testId="export-modal">
        <textarea readOnly className="h-64 w-full rounded-lg bg-slate-800 p-2 font-mono text-sm" value={exportText} data-testid="export-text" />
        <Btn
          variant="primary"
          className="mt-2"
          onClick={() => {
            navigator.clipboard?.writeText(exportText).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          {copied ? "Copied ✓" : "Copy"}
        </Btn>
      </Modal>

      {editing && (
        <CardEditor
          card={editing}
          count={editCount}
          readOnly={!editable}
          isNew={!editing.number || !lookupCard(deck, editing.number)}
          onClose={() => setEditing(null)}
          onSave={saveCard}
        />
      )}
    </div>
  );
}

function CardEditor({
  card,
  count,
  readOnly,
  isNew,
  onClose,
  onSave,
}: {
  card: OPCard;
  count: number | null;
  readOnly: boolean;
  isNew: boolean;
  onClose: () => void;
  onSave: (c: OPCard, count: number | null) => void;
}) {
  const [c, setC] = useState<OPCard>(card);
  const [n, setN] = useState<number | null>(count);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof OPCard>(key: K, v: OPCard[K]) => setC((prev) => ({ ...prev, [key]: v }));
  const [catalogHit, setCatalogHit] = useState(false);
  /** Typing / pasting a known card number auto-fills real stats from the bundled catalog. */
  const fillFromCatalog = (value: string) => {
    const hit = opCatalogCard(value);
    setCatalogHit(!!hit);
    setC((prev) => (hit ? { ...structuredClone(hit), number: value } : { ...prev, number: value }));
  };
  const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const field = "min-h-11 w-full rounded-lg bg-slate-800 px-3";
  const setColor = (i: 0 | 1, v: string) => {
    const next = [...c.colors];
    if (v === "") next.splice(i, 1);
    else next[i] = v as OPColor;
    set("colors", [...new Set(next.filter(Boolean))]);
  };

  const submit = () => {
    const number = c.number.trim().toUpperCase();
    if (!number) return setErr("Card number is required.");
    if (!c.name.trim()) return setErr("Name is required.");
    if (n !== null && (!Number.isSafeInteger(n) || n < 0 || n > 50)) return setErr("Enter a whole number of copies from 0 to 50.");
    if ([c.cost, c.power, c.life, c.eventCounter].some((v) => v !== undefined && (!Number.isSafeInteger(v) || v < 0))) {
      return setErr("Card stats must be non-negative whole numbers.");
    }
    if (c.colors.length === 0) return setErr("Pick at least one colour.");
    const cleaned: OPCard = {
      ...c,
      number,
      name: c.name.trim(),
      counter: c.type === "CHARACTER" ? c.counter : 0,
      eventCounter: c.type === "EVENT" && c.eventCounter ? c.eventCounter : undefined,
      life: c.type === "LEADER" && c.life ? c.life : undefined,
      trigger: c.trigger?.trim() || undefined,
    };
    onSave(cleaned, c.type === "LEADER" ? null : n);
  };

  return (
    <Modal open onClose={onClose} title={readOnly ? card.name : isNew ? "Quick-add card" : `Edit ${card.number}`} testId="card-editor">
      <fieldset disabled={readOnly} className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">
          Number
          <input className={field} value={c.number} data-testid="card-number" disabled={!isNew} onChange={(e) => fillFromCatalog(e.target.value)} placeholder="OP01-016" />
          {isNew && catalogHit && (
            <span className="mt-1 block text-xs text-emerald-300" data-testid="card-catalog-hit">
              Filled from the card catalog
            </span>
          )}
        </label>
        <label className="text-sm">
          Name
          <input className={field} value={c.name} data-testid="card-name" onChange={(e) => set("name", e.target.value)} />
        </label>
        <label className="text-sm">
          Type
          <select className={field} value={c.type} data-testid="card-type" onChange={(e) => set("type", e.target.value as OPCardType)}>
            {OP_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label>
            Colour
            <select className={field} value={c.colors[0] ?? ""} data-testid="card-color" onChange={(e) => setColor(0, e.target.value)}>
              <option value="">—</option>
              {OP_COLORS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            2nd colour
            <select className={field} value={c.colors[1] ?? ""} data-testid="card-color-2" onChange={(e) => setColor(1, e.target.value)}>
              <option value="">none</option>
              {OP_COLORS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
        {c.type !== "LEADER" && (
          <label className="text-sm">
            Cost
            <input type="number" min={0} className={field} value={c.cost} data-testid="card-cost" onChange={(e) => set("cost", num(e.target.value))} />
          </label>
        )}
        {(c.type === "LEADER" || c.type === "CHARACTER") && (
          <label className="text-sm">
            Power
            <input type="number" step={1000} min={0} className={field} value={c.power} data-testid="card-power" onChange={(e) => set("power", num(e.target.value))} />
          </label>
        )}
        {c.type === "CHARACTER" && (
          <label className="text-sm">
            Counter
            <select className={field} value={c.counter} data-testid="card-counter" onChange={(e) => set("counter", num(e.target.value))}>
              {OP_RULES.counterValues.map((v) => (
                <option key={v} value={v}>
                  {v === 0 ? "none" : `+${k(v)}`}
                </option>
              ))}
            </select>
          </label>
        )}
        {c.type === "EVENT" && (
          <label className="text-sm">
            [Counter] event power (0 = none)
            <input type="number" step={1000} min={0} className={field} value={c.eventCounter ?? 0} data-testid="card-event-counter" onChange={(e) => set("eventCounter", num(e.target.value))} />
          </label>
        )}
        {c.type === "LEADER" && (
          <label className="text-sm">
            Life (blank = {c.colors.length >= 2 ? OP_RULES.lifeMultiColor : OP_RULES.lifeSingleColor} by colours)
            <input
              type="number"
              min={0}
              max={10}
              className={field}
              value={c.life ?? ""}
              data-testid="card-life"
              onChange={(e) => set("life", e.target.value === "" ? undefined : num(e.target.value))}
            />
          </label>
        )}
        {c.type !== "LEADER" && n !== null && (
          <label className="text-sm">
            Copies in deck
            <input type="number" min={0} max={50} className={field} value={n} data-testid="card-count" onChange={(e) => setN(Math.max(0, num(e.target.value)))} />
          </label>
        )}
        {c.type === "CHARACTER" && (
          <div className="flex gap-3 text-sm">
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={!!c.rush} onChange={(e) => set("rush", e.target.checked)} />
              Rush
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="h-5 w-5" checked={!!c.blocker} onChange={(e) => set("blocker", e.target.checked)} />
              Blocker
            </label>
          </div>
        )}
        {c.type !== "LEADER" && (
          <label className="text-sm sm:col-span-2">
            [Trigger] text (blank = no trigger)
            <input className={field} value={c.trigger ?? ""} data-testid="card-trigger" onChange={(e) => set("trigger", e.target.value)} />
          </label>
        )}
        <label className="text-sm sm:col-span-2">
          Effect (short)
          <textarea className="h-20 w-full rounded-lg bg-slate-800 p-2" value={c.effect} data-testid="card-effect" onChange={(e) => set("effect", e.target.value)} />
        </label>
      </fieldset>
      {err && <p className="mt-2 text-sm text-rose-300">{err}</p>}
      {!readOnly && (
        <div className="mt-3 flex gap-2">
          <Btn variant="primary" onClick={submit} data-testid="card-save">
            Save card
          </Btn>
          <Btn variant="ghost" onClick={onClose}>
            Cancel
          </Btn>
        </div>
      )}
    </Modal>
  );
}
