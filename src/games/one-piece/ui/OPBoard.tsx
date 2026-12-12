"use client";
import { useMemo, useState, type ReactNode } from "react";
import { Btn, Modal } from "@/components/ui";
import { counterValue } from "../card-db";
import {
  attackBlockReason,
  battleOutcome,
  canMulligan,
  cardOf,
  counterEventCost,
  counterTotal,
  donOnField,
  isFirstPlayerTurnOne,
  leaderCard,
  powerOf,
} from "../engine";
import { OP_RULES } from "../rules";
import type { OPAction, OPPlayerState, OPTarget } from "../types";
import { Hud, Sheet } from "@/components/BoardControls";
import { CardTile, DeckArt, InspectButton, k } from "@/components/CardTile";

export interface OPBoardProps {
  state: OPPlayerState;
  dispatch: (a: OPAction) => void;
  /** Prefix for data-testids in two-sided mode (e.g. "p1-"). */
  idPrefix?: string;
  label?: string;
  active?: boolean;
  /** Show an in-board Mulligan button (two-sided mode). */
  showMulligan?: boolean;
  /** Undo from inside the trigger modal (which covers the bottom bar). */
  onUndo?: () => void;
}

export function Zone({ title, right, children, testId }: { title: ReactNode; right?: ReactNode; children: ReactNode; testId?: string }) {
  return (
    <section className="zone rounded-xl border border-slate-800 bg-slate-900/60 p-2" data-testid={testId}>
      <div className="mb-1 flex min-h-8 flex-wrap items-center justify-between gap-1">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">{title}</h3>
        <div className="flex flex-wrap items-center gap-1">{right}</div>
      </div>
      {children}
    </section>
  );
}

function Stepper({ value, onChange, testId, label }: { value: number; onChange: (v: number) => void; testId: string; label: string }) {
  return (
    <div className="flex items-center gap-1">
      <Btn small aria-label={`${label} −1000`} onClick={() => onChange(Math.max(0, value - 1000))}>
        −1K
      </Btn>
      <input
        type="number"
        step={1000}
        min={0}
        inputMode="numeric"
        aria-label={label}
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
        className="min-h-11 w-24 rounded-lg bg-slate-800 px-2 text-center font-bold tabular-nums"
      />
      <Btn small aria-label={`${label} +1000`} onClick={() => onChange(value + 1000)}>
        +1K
      </Btn>
    </div>
  );
}

export function OPBoard({ state: s, dispatch, idPrefix = "", label, active = true, showMulligan = false, onUndo }: OPBoardProps) {
  const t = (id: string) => `${idPrefix}${id}`;
  const [selHand, setSelHand] = useState<string | null>(null);
  const [targetOpen, setTargetOpen] = useState(false);
  const [selTarget, setSelTarget] = useState<OPTarget>("leader");
  const [trashOpen, setTrashOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [checkTrigger, setCheckTrigger] = useState(true);
  // calculator
  const [mode, setMode] = useState<"attack" | "defend">("attack");
  const [oppPower, setOppPower] = useState(5000);
  const [incoming, setIncoming] = useState(6000);
  const [counterSel, setCounterSel] = useState<string[]>([]);
  const [payEvents, setPayEvents] = useState(true);

  const target: OPTarget = selTarget === "leader" || s.characters.some((c) => c.uid === selTarget) ? selTarget : "leader";
  const leader = leaderCard(s);
  const handCard = selHand ? s.hand.find((c) => c.uid === selHand) : undefined;
  const validCounters = counterSel.filter((uid) => s.hand.some((c) => c.uid === uid));
  const counterOptions = s.hand.filter((c) => counterValue(cardOf(s, c.id)) > 0);

  const toggleCounter = (uid: string) => {
    setCounterSel(validCounters.includes(uid) ? validCounters.filter(u => u !== uid) : [...validCounters, uid]);
  };

  const act = (a: OPAction, clear: "hand" | null = null) => {
    dispatch(a);
    if (clear === "hand") setSelHand(null);
  };

  const leaderPow = powerOf(s, "leader")!;
  const targetPowOwn = powerOf(s, target, true) ?? leaderPow;
  const targetPowDef = powerOf(s, target, false) ?? leaderPow;
  const cTotal = counterTotal(s, validCounters);
  const eventCost = counterEventCost(s, validCounters);
  const attackResult = battleOutcome(targetPowOwn.total, oppPower);
  const defendResult = battleOutcome(incoming, targetPowDef.total + cTotal);
  const attackWhy = attackBlockReason(s, target);
  const targetRested = target === "leader" ? s.leader.rested : (s.characters.find((c) => c.uid === target)?.rested ?? false);
  const slots = Array.from({ length: OP_RULES.maxCharacters }, (_, i) => s.characters[i]);

  return (
    <div className={`game-board flex flex-col gap-2 ${active ? "" : "opacity-90"}`} data-testid={t("board")}>
      {label && (
        <div className="flex items-center justify-between px-1">
          <span className={`min-w-0 truncate text-sm font-black ${active ? "text-sky-400" : "text-slate-400"}`}>
            {label} · {s.deckName}
          </span>
          <span className="flex shrink-0 items-center gap-2 text-xs text-slate-400">
            <DeckArt cards={Object.values(s.cards)} />
            {showMulligan && canMulligan(s) && (
              <Btn small data-testid={t("board-mulligan")} onClick={() => act({ type: "MULLIGAN" })}>
                Mulligan
              </Btn>
            )}
            Turn {s.turn} · {s.goingFirst ? "1st" : "2nd"}
          </span>
        </div>
      )}

      {(s.deckedOut || s.lifeOut) && (
        <div className="rounded-lg bg-rose-900/80 px-3 py-2 text-sm font-bold" data-testid={t("game-over")}>
          {s.deckedOut ? "Deck out — this player would lose." : "Took damage at 0 life — this player would lose."} (Undo or keep goldfishing.)
        </div>
      )}

      <div className="board-summary">
        {/* Leader / life / deck / trash */}
        <section className="leader-zone">
          <CardTile
            card={leader}
            rested={s.leader.rested}
            power={leaderPow.total}
            don={s.leader.don}
            selected={target === "leader"}
            testId={t("leader")}
            onClick={() => { setSelHand(null); setSelTarget("leader"); setTargetOpen(true); }}
          />
          <div className="leader-info min-w-0">
            <div className="text-sm">
              <span data-card-name className="font-bold">{leader.name}</span>{" "}
              <span className="text-xs text-slate-400">{leader.colors.join("/")}</span>
            </div>
            <div className="text-xs text-slate-400" data-testid={t("leader-power")} data-value={leaderPow.total}>
              Power {k(leaderPow.total)}
              {leaderPow.don ? ` (${s.leader.don} DON!!${s.myTurn ? "" : ", inactive on opp. turn"})` : ""}
              {leaderPow.buff ? ` (buff ${leaderPow.buff > 0 ? "+" : ""}${k(leaderPow.buff)})` : ""}
            </div>
            <p className="line-clamp-2 text-xs text-slate-300">{leader.effect}</p>
          </div>
          <div className="leader-counts grid grid-cols-3 gap-1 text-center">
            <div className="rounded-lg bg-slate-800 p-1">
              <div className="text-xs text-slate-400">Life</div>
              <div className="text-xl font-black" data-testid={t("life-count")}>
                {s.life.length}
              </div>
              <Btn small variant="danger" className="w-full" data-testid={t("take-life")} onClick={() => act({ type: "TAKE_LIFE", checkTrigger })}>
                Damage
              </Btn>

            </div>
            <div className="rounded-lg bg-slate-800 p-1">
              <div className="text-xs text-slate-400">Deck</div>
              <div className="text-xl font-black" data-testid={t("deck-count")}>
                {s.deck.length}
              </div>
              <Btn small className="w-full" data-testid={t("deck-open")} onClick={() => setDeckOpen(true)}>
                Peek
              </Btn>
            </div>
            <div className="rounded-lg bg-slate-800 p-1">
              <div className="text-xs text-slate-400">Trash</div>
              <div className="text-xl font-black" data-testid={t("trash-count")}>
                {s.trash.length}
              </div>
              <Btn small className="w-full" data-testid={t("trash-open")} onClick={() => setTrashOpen(true)}>
                View
              </Btn>
            </div>
          </div>
          <div className="leader-actions flex flex-wrap gap-1">
            <Btn
              small
              variant="primary"
              data-testid={t("leader-attack")}
              disabled={!!attackBlockReason(s, "leader")}
              title={attackBlockReason(s, "leader") ?? "Rest the leader to attack"}
              onClick={() => act({ type: "DECLARE_ATTACK", attacker: "leader" })}
            >
              Attack
            </Btn>
            <Btn small data-testid={t("leader-don")} disabled={s.donActive < 1 || !s.myTurn} onClick={() => act({ type: "ATTACH_DON", target: "leader" })}>
              +DON!!
            </Btn>
            <label className="flex min-h-11 cursor-pointer items-center justify-center gap-1 text-[11px] text-slate-300">
              <input type="checkbox" className="h-5 w-5" checked={checkTrigger} data-testid={t("trigger-check")} onChange={(e) => setCheckTrigger(e.target.checked)} />
              Triggers
            </label>
            <InspectButton card={leader} />
          </div>
          {isFirstPlayerTurnOne(s) && (
            <p className="mt-1 rounded bg-amber-900/60 px-2 py-1 text-xs text-amber-200" data-testid={t("attack-warning")}>
              Going first: no attacks on your first turn.
            </p>
          )}
        </section>
        <Hud label={`Battle · ${k(targetPowOwn.total)} power · +${k(cTotal)} counter`} count={validCounters.length}>
          {/* Combat / counter calculator */}
          <Zone
            title="Battle & counter calc"
            testId={t("battle-calc")}
            right={
              <div className="flex rounded-lg border border-slate-700" role="group" aria-label="Calculator mode">
                {(["attack", "defend"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    data-testid={t(`calc-mode-${m}`)}
                    aria-pressed={mode === m}
                    onClick={() => setMode(m)}
                    className={`min-h-11 px-3 text-xs font-bold ${mode === m ? "bg-sky-600 text-white" : "text-slate-300"}`}
                  >
                    {m === "attack" ? "I attack" : "I defend"}
                  </button>
                ))}
              </div>
            }
          >
            {mode === "attack" ? (
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Attacker (selected)</div>
                  <div className="text-2xl font-black text-sky-300" data-testid={t("attack-power")} data-value={targetPowOwn.total}>
                    {targetPowOwn.total.toLocaleString()}
                  </div>
                </div>
                <div className="text-slate-500">vs</div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Opponent defender</div>
                  <Stepper value={oppPower} onChange={setOppPower} testId={t("opp-power")} label="Opponent power" />
                </div>
                <Result success={attackResult.success} testId={t("battle-result")} text={attackResult.success ? "Attack succeeds" : `Fails — need +${k(oppPower - targetPowOwn.total)}`} />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-end gap-2">
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">Incoming attack</div>
                    <Stepper value={incoming} onChange={setIncoming} testId={t("incoming-power")} label="Incoming attack power" />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-slate-400">Defender (selected, no DON!!)</div>
                    <div className="text-2xl font-black tabular-nums" data-testid={t("defense-power")} data-value={targetPowDef.total + cTotal}>
                      {k(targetPowDef.total)} + <span data-testid={t("counter-total")} data-value={cTotal}>{k(cTotal)}</span> = {(targetPowDef.total + cTotal).toLocaleString()}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1" data-testid={t("counter-options")}>
                  {counterOptions.length === 0 && <span className="text-xs text-slate-500">No counter cards in hand.</span>}
                  {counterOptions.map((c) => {
                    const d = cardOf(s, c.id);
                    const on = validCounters.includes(c.uid);
                    return (
                      <CardTile key={c.uid} size="counter" card={d} testId={t("counter-option")} selected={on}
                        onClick={() => toggleCounter(c.uid)} />
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Result
                    success={defendResult.success}
                    testId={t("battle-result")}
                    text={defendResult.success ? `Attack hits — need +${k(defendResult.needed)} more` : "Attack is stopped"}
                  />
                  {eventCost > 0 && (
                    <label className="flex min-h-11 items-center gap-1 text-xs">
                      <input type="checkbox" className="h-5 w-5" checked={payEvents} onChange={(e) => setPayEvents(e.target.checked)} />
                      Pay event cost ({eventCost} DON!!)
                    </label>
                  )}
                  <Btn
                    small
                    variant="danger"
                    data-testid={t("use-counters")}
                    disabled={validCounters.length === 0}
                    onClick={() => {
                      act({ type: "USE_COUNTERS", uids: validCounters, payEvents });
                      setCounterSel([]);
                    }}
                  >
                    Use counters → trash
                  </Btn>
                </div>
              </div>
            )}
          </Zone>
        </Hud>
      </div>

      {/* Character area + stage */}
      <Zone title={`Characters (${s.characters.length}/${OP_RULES.maxCharacters})`} testId={t("character-area")}>
        <div className="grid grid-cols-5 gap-1">
          {slots.map((ch, i) => (
            <div
              key={ch?.uid ?? `empty-${i}`}
              data-testid={t("character-slot")}
              data-index={i}
              data-filled={ch ? "true" : "false"}
              className="flex min-h-[92px] items-start justify-center rounded-lg border border-dashed border-slate-700"
            >
              {ch ? (
                <CardTile
                  size="sm"
                  card={cardOf(s, ch.id)}
                  rested={ch.rested}
                  don={ch.don}
                  power={powerOf(s, ch.uid)!.total}
                  selected={target === ch.uid}
                  testId={t("character-card")}
                  onClick={() => { setSelHand(null); setSelTarget(targetOpen && target === ch.uid ? "leader" : ch.uid); setTargetOpen(!targetOpen || target !== ch.uid); }}
                />
              ) : (
                <span className="self-center text-[10px] text-slate-600">{i + 1}</span>
              )}
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-2" data-testid={t("stage")} data-filled={s.stage ? "true" : "false"}>
          <span className="text-xs font-bold uppercase text-slate-400">Stage</span>
          {s.stage ? (
            <>
              <CardTile size="sm" card={cardOf(s, s.stage.id)} rested={s.stage.rested} testId={t("stage-card")} onClick={() => act({ type: "TOGGLE_REST", target: "stage" })} title="Tap to rest / untap" />
              <span className="min-w-0 flex-1 text-xs text-slate-300">{cardOf(s, s.stage.id).effect}</span>
              <Btn small variant="danger" data-testid={t("stage-trash")} onClick={() => act({ type: "MOVE", uid: s.stage!.uid, from: "stage", to: "trash" })}>
                Trash
              </Btn>
            </>
          ) : (
            <span className="text-xs text-slate-500">No stage.</span>
          )}
        </div>

        <Sheet visible={targetOpen && target === selTarget} close={() => setTargetOpen(false)}
          card={target === "leader" ? leader : cardOf(s, s.characters.find(c => c.uid === target)!.id)}>
          <div className="mt-2 rounded-lg bg-slate-800 p-2" data-testid={t("target-actions")}>
            <div className="mb-1 text-xs">
              <b data-card-name>{target === "leader" ? `Leader · ${leader.name}` : targetPowOwn.name}</b> · {k(targetPowOwn.base)} base
              {targetPowOwn.don ? ` + ${targetPowOwn.don} DON!!` : ""}
              {targetPowOwn.buff ? ` ${targetPowOwn.buff > 0 ? "+" : "−"} ${k(Math.abs(targetPowOwn.buff))} buff` : ""} ={" "}
              <b className="text-sky-300">{k(targetPowOwn.total)}</b> on your turn
            </div>
            <div className="flex flex-wrap gap-1">
              <Btn small variant="primary" data-testid={t("attack")} disabled={!!attackWhy} title={attackWhy ?? "Rest to attack"} onClick={() => act({ type: "DECLARE_ATTACK", attacker: target })}>
                Attack
              </Btn>
              <Btn small variant="success" data-testid={t("don-attach")} disabled={s.donActive < 1 || !s.myTurn} onClick={() => act({ type: "ATTACH_DON", target })}>
                +1 DON!!
              </Btn>
              <Btn small data-testid={t("toggle-rest")} onClick={() => act({ type: "TOGGLE_REST", target })}>
                {targetRested ? "Untap" : "Rest"}
              </Btn>
              <Btn small data-testid={t("buff-1000")} onClick={() => act({ type: "ADD_BUFF", target, amount: 1000 })}>
                +1K
              </Btn>
              <Btn small data-testid={t("buff--1000")} onClick={() => act({ type: "ADD_BUFF", target, amount: -1000 })}>
                −1K
              </Btn>
              {target !== "leader" && (
                <>
                  <Btn small variant="danger" data-testid={t("character-ko")} onClick={() => act({ type: "MOVE", uid: target, from: "characters", to: "trash" })}>
                    K.O. → Trash
                  </Btn>
                  <Btn small onClick={() => act({ type: "MOVE", uid: target, from: "characters", to: "hand" })}>To hand</Btn>
                  <Btn small onClick={() => act({ type: "MOVE", uid: target, from: "characters", to: "deck", position: "bottom" })}>Deck bottom</Btn>
                </>
              )}
            </div>
            {attackWhy && s.turn > 0 && !targetRested && <p className="mt-1 text-[11px] text-amber-300">{attackWhy}</p>}
          </div>
        </Sheet>
      </Zone>

      {/* DON!! cost area */}
      <Zone
        testId={t("don-area")}
        title={
          <span
            data-testid={t("don-count")}
            data-active={s.donActive}
            data-rested={s.donRested}
            data-deck={s.donDeck}
            data-field={donOnField(s)}
          >
            DON!! {s.donActive} active · {s.donRested} rested · deck {s.donDeck}
          </span>
        }
        right={
          <>
            <Btn small data-testid={t("rest-don")} disabled={s.donActive < 1} onClick={() => act({ type: "REST_DON", count: 1 })} title="Rest 1 DON!! (pay a cost)">
              Rest 1
            </Btn>
            <Btn small data-testid={t("unrest-don")} disabled={s.donRested < 1} onClick={() => act({ type: "UNREST_DON", count: 1 })}>
              Untap 1
            </Btn>
            <Btn small data-testid={t("add-don")} disabled={s.donDeck < 1} onClick={() => act({ type: "ADD_DON", count: 1 })} title="Effect: add 1 DON!! from DON!! deck">
              +1
            </Btn>
            <Btn small data-testid={t("return-don")} disabled={s.donActive + s.donRested < 1} onClick={() => act({ type: "RETURN_DON", count: 1 })} title="DON!! −1: return to DON!! deck">
              −1
            </Btn>
          </>
        }
      >
        <div className="flex flex-wrap gap-1" aria-label="DON!! cards">
          {Array.from({ length: s.donActive }, (_, i) => (
            <span key={`a${i}`} className="flex h-8 w-7 items-center justify-center rounded border border-yellow-300 bg-yellow-400 text-[10px] font-black text-black">
              DON
            </span>
          ))}
          {Array.from({ length: s.donRested }, (_, i) => (
            <span key={`r${i}`} className="flex h-8 w-7 rotate-12 items-center justify-center rounded border border-slate-600 bg-slate-700 text-[10px] font-bold text-slate-400">
              DON
            </span>
          ))}
          {s.donActive + s.donRested === 0 && <span className="text-xs text-slate-500">{s.turn === 0 ? "DON!! arrive in your DON!! Phase." : "No DON!! in the cost area."}</span>}
        </div>
      </Zone>

      {/* Hand */}
      <Zone testId={t("hand-zone")} title={`Hand (${s.hand.length})`}>
        <div className="hand-row flex flex-wrap gap-1.5">
          {s.hand.map((c) => (
            <CardTile key={c.uid} card={cardOf(s, c.id)} selected={selHand === c.uid} testId={t("hand-card")} onClick={() => { setTargetOpen(false); setSelHand(selHand === c.uid ? null : c.uid); }} />
          ))}
        </div>
        {handCard && (
          <Sheet card={cardOf(s, handCard.id)} close={() => setSelHand(null)}>
            <HandActions
              key={handCard.uid}
              s={s}
              uid={handCard.uid}
              idPrefix={idPrefix}
              onAction={(a) => act(a, "hand")}
              counterSelected={validCounters.includes(handCard.uid)}
              onCounter={() => {
                setMode("defend");
                toggleCounter(handCard.uid);
                setSelHand(null);
              }}
            />
          </Sheet>
        )}
        {!handCard && s.hand.length > 0 && <p className="mt-1 text-xs text-slate-500">Tap a card for actions (play, discard, deck…).</p>}
      </Zone>

      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-2">
        <button type="button" className="min-h-11 w-full truncate text-left text-xs font-bold uppercase text-slate-400" onClick={() => setLogOpen(!logOpen)}>
          Log {logOpen ? "▾" : "▸"} <span className="normal-case text-slate-500">{s.log[s.log.length - 1]}</span>
        </button>
        {logOpen && (
          <ol className="max-h-48 overflow-y-auto text-xs text-slate-300" data-testid={t("log")}>
            {[...s.log].reverse().map((l, i) => (
              <li key={i} className="border-b border-slate-800 py-0.5">
                {l}
              </li>
            ))}
          </ol>
        )}
      </section>

      <TrashModal open={trashOpen} onClose={() => setTrashOpen(false)} s={s} dispatch={dispatch} idPrefix={idPrefix} />
      <DeckModal open={deckOpen} onClose={() => setDeckOpen(false)} s={s} dispatch={dispatch} idPrefix={idPrefix} />
      <TriggerModal key={s.pendingTrigger?.uid} s={s} dispatch={dispatch} idPrefix={idPrefix} onUndo={onUndo} />
    </div>
  );
}

function Result({ success, text, testId }: { success: boolean; text: string; testId: string }) {
  return (
    <div
      data-testid={testId}
      data-success={success ? "true" : "false"}
      className={`rounded-lg px-3 py-2 text-sm font-black ${success ? "bg-emerald-800 text-emerald-100" : "bg-rose-900 text-rose-100"}`}
    >
      {text}
    </div>
  );
}

function HandActions({ s, uid, idPrefix, onAction, counterSelected, onCounter }: {
  s: OPPlayerState;
  uid: string;
  idPrefix: string;
  onAction: (a: OPAction) => void;
  counterSelected: boolean;
  onCounter: () => void;
}) {
  const t = (id: string) => `${idPrefix}${id}`;
  const c = cardOf(s, s.hand.find((x) => x.uid === uid)!.id);
  const full = c.type === "CHARACTER" && s.characters.length >= OP_RULES.maxCharacters;
  const [replaceUid, setReplaceUid] = useState<string>("");
  const replace = full ? replaceUid || s.characters[0]?.uid : undefined;
  const playable = c.type !== "LEADER";
  const verb = c.type === "EVENT" ? "Activate" : "Play";
  return (
    <div className="mt-2 rounded-lg bg-slate-800 p-2" data-testid={t("hand-actions")}>
      <div className="mb-1 text-xs">
        <b data-card-name>
          {c.number} {c.name}
        </b><span className="hidden md:inline"> · </span>{c.type} · {c.colors.join("/") || "—"} · cost {c.cost}
        {c.type === "CHARACTER" && ` · ${k(c.power)}${c.counter ? ` · counter +${k(c.counter)}` : ""}`}
        {c.eventCounter ? ` · counter +${k(c.eventCounter)}` : ""}
        <div className="text-slate-300">{c.effect}</div>
        {c.trigger && <div className="text-amber-200">[Trigger] {c.trigger}</div>}
      </div>
      {full && (
        <label className="mb-1 flex flex-wrap items-center gap-1 text-xs text-amber-200">
          Character area full — trash:
          <select className="min-h-11 rounded-lg bg-slate-900 px-2" data-testid={t("replace-select")} value={replace} onChange={(e) => setReplaceUid(e.target.value)}>
            {s.characters.map((ch) => (
              <option key={ch.uid} value={ch.uid}>
                {cardOf(s, ch.id).name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-1">
        {playable && (
          <>
            <Btn small variant="primary" data-testid={t("play-card")} disabled={s.donActive < c.cost} onClick={() => onAction({ type: "PLAY_CARD", uid, pay: true, replaceUid: replace })}>
              {verb} (rest {c.cost})
            </Btn>
            <Btn small data-testid={t("play-free")} onClick={() => onAction({ type: "PLAY_CARD", uid, replaceUid: replace })}>
              {verb} free
            </Btn>
          </>
        )}
        <Btn small variant="danger" data-testid={t("discard")} onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "trash" })}>
          Trash
        </Btn>
        <Btn small onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "deck", position: "top" })}>Deck top</Btn>
        <Btn small onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "deck", position: "bottom" })}>Deck bottom</Btn>
        <Btn small onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "life", position: "top" })}>To life</Btn>
        {counterValue(c) > 0 && (
          <Btn small variant="ghost" className="col-span-full" data-testid={t("select-counter")} onClick={onCounter}>
            {counterSelected ? "Remove counter" : "Counter"} +{k(counterValue(c))}
          </Btn>
        )}
      </div>
    </div>
  );
}

function CardRow({ s, id, children }: { s: OPPlayerState; id: string; children: ReactNode }) {
  const c = cardOf(s, id);
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-slate-800 py-1">
      <CardTile card={c} size="thumb" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="text-slate-400">{c.number}</span> <b data-card-name>{c.name}</b>{" "}
        <span className="text-xs text-slate-400">
          {c.colors.join("/")} · {c.cost} · {c.type === "CHARACTER" ? k(c.power) : c.type.toLowerCase()}
          {counterValue(c) ? ` · +${k(counterValue(c))}` : ""}
          {c.trigger ? " · [T]" : ""}
        </span>
      </span>
      <span className="flex flex-wrap gap-1">{children}</span>
    </li>
  );
}

type ModalProps = { open: boolean; onClose: () => void; s: OPPlayerState; dispatch: (a: OPAction) => void; idPrefix: string };

function TrashModal({ open, onClose, s, dispatch, idPrefix }: ModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={`Trash (${s.trash.length})`} testId={`${idPrefix}trash-modal`}>
      {s.trash.length === 0 ? (
        <p className="text-sm text-slate-400">Trash is empty.</p>
      ) : (
        <ul>
          {s.trash.map((c) => (
            <CardRow key={c.uid} s={s} id={c.id}>
              <Btn small variant="primary" data-testid={`${idPrefix}trash-to-hand`} onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "trash", to: "hand" })}>
                To hand
              </Btn>
              {cardOf(s, c.id).type === "CHARACTER" && (
                <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "trash", to: "characters" })}>Play</Btn>
              )}
              <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "trash", to: "deck", position: "top" })}>Deck top</Btn>
              <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "trash", to: "deck", position: "bottom" })}>Bottom</Btn>
            </CardRow>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function DeckModal({ open, onClose, s, dispatch, idPrefix }: ModalProps) {
  const [peekN, setPeekN] = useState(5);
  const [tab, setTab] = useState<"peek" | "search">("peek");
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    return s.deck
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => {
        if (!query) return true;
        const d = cardOf(s, c.id);
        return d.name.toLowerCase().includes(query) || d.number.toLowerCase().includes(query) || d.type.toLowerCase().includes(query);
      })
      .sort((a, b) => cardOf(s, a.c.id).cost - cardOf(s, b.c.id).cost || a.c.id.localeCompare(b.c.id));
  }, [q, s]);
  const shown = tab === "peek" ? s.deck.slice(0, peekN).map((c, i) => ({ c, i })) : results;
  return (
    <Modal open={open} onClose={onClose} title={`Deck (${s.deck.length})`} testId={`${idPrefix}deck-modal`}>
      <div className="mb-2 flex flex-wrap gap-1">
        <Btn small variant={tab === "peek" ? "primary" : "secondary"} onClick={() => setTab("peek")} data-testid={`${idPrefix}deck-tab-peek`}>
          Peek top
        </Btn>
        <Btn small variant={tab === "search" ? "primary" : "secondary"} onClick={() => setTab("search")} data-testid={`${idPrefix}deck-tab-search`}>
          Search
        </Btn>
        <Btn small onClick={() => dispatch({ type: "DRAW" })} data-testid={`${idPrefix}deck-draw`}>
          Draw 1
        </Btn>
        <Btn small onClick={() => dispatch({ type: "SHUFFLE_DECK" })} data-testid={`${idPrefix}deck-shuffle`}>
          Shuffle
        </Btn>
      </div>
      {tab === "peek" ? (
        <label className="mb-2 flex items-center gap-2 text-sm">
          Top
          <input
            type="number"
            min={1}
            max={Math.max(1, s.deck.length)}
            value={peekN}
            data-testid={`${idPrefix}peek-n`}
            onChange={(e) => setPeekN(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
            className="min-h-11 w-20 rounded-lg bg-slate-800 px-2"
          />
          cards (top first)
        </label>
      ) : (
        <input
          type="search"
          placeholder="Filter by name, number or type"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          data-testid={`${idPrefix}deck-search`}
          className="mb-2 min-h-11 w-full rounded-lg bg-slate-800 px-3"
        />
      )}
      <ul>
        {shown.map(({ c, i }) => (
          <CardRow key={c.uid} s={s} id={c.id}>
            {tab === "peek" && <span className="text-xs text-slate-500">#{i + 1}</span>}
            <Btn small variant="primary" onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "hand" })}>
              To hand
            </Btn>
            <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "deck", position: "bottom" })}>Bottom</Btn>
            <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "trash" })}>Trash</Btn>
            <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "life", position: "top" })}>Life</Btn>
          </CardRow>
        ))}
      </ul>
    </Modal>
  );
}

/** Opens automatically while a revealed life card with a [Trigger] awaits a decision. */
function TriggerModal({ s, dispatch, idPrefix, onUndo }: Omit<ModalProps, "open" | "onClose"> & { onUndo?: () => void }) {
  const [replacement, setReplacement] = useState("");
  const t = s.pendingTrigger;
  const c = t ? cardOf(s, t.id) : undefined;
  const full = c?.type === "CHARACTER" && s.characters.length >= OP_RULES.maxCharacters;
  const replaceUid = full ? replacement || s.characters[0].uid : undefined;
  const canPlay = c?.type === "CHARACTER" || c?.type === "STAGE";
  return (
    <Modal open={!!t} onClose={() => dispatch({ type: "RESOLVE_TRIGGER", choice: "hand" })} title="Trigger check" testId={`${idPrefix}trigger-modal`}>
      {c && (
        <div className="flex flex-col gap-3">
          <div className="flex gap-3">
            <CardTile card={c} />
            <div className="min-w-0 flex-1 text-sm">
              <div className="font-bold">
                {c.number} {c.name}
              </div>
              <div className="mt-1 rounded bg-amber-900/50 p-2 text-amber-100">
                <b>[Trigger]</b> {c.trigger}
              </div>
              <p className="mt-1 text-xs text-slate-400">Revealed from Life. Activate the trigger, or add the card to your hand.</p>
            </div>
          </div>
          {full && (
            <label className="text-sm">
              Trash a character to make room
              <select className="min-h-11 w-full rounded-lg bg-slate-800 px-2" data-testid={`${idPrefix}trigger-replace`}
                value={replaceUid} onChange={(e) => setReplacement(e.target.value)}>
                {s.characters.map((ch) => <option key={ch.uid} value={ch.uid}>{cardOf(s, ch.id).name}</option>)}
              </select>
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {canPlay ? (
              <Btn variant="primary" data-testid={`${idPrefix}trigger-play`} onClick={() => dispatch({ type: "RESOLVE_TRIGGER", choice: "play", replaceUid })}>
                Activate: play it
              </Btn>
            ) : null}
            <Btn variant={canPlay ? "secondary" : "primary"} data-testid={`${idPrefix}trigger-activate`} onClick={() => dispatch({ type: "RESOLVE_TRIGGER", choice: "trash" })}>
              Activate → trash
            </Btn>
            <Btn variant="success" data-testid={`${idPrefix}trigger-hand`} onClick={() => dispatch({ type: "RESOLVE_TRIGGER", choice: "hand" })}>
              Add to hand
            </Btn>
            {onUndo && (
              <Btn variant="ghost" data-testid={`${idPrefix}trigger-undo`} onClick={onUndo} title="Undo the damage that revealed this card">
                Undo
              </Btn>
            )}
          </div>
          <p className="text-xs text-slate-500">Effects are not automated: resolve the trigger text yourself with the board controls.</p>
        </div>
      )}
    </Modal>
  );
}
