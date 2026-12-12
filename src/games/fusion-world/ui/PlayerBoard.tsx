"use client";
import { useMemo, useState } from "react";
import { Btn, Modal } from "@/components/ui";
import {
  activeEnergy,
  availableEnergy,
  canAwaken,
  canMulligan,
  cardOf,
  leaderBasePower,
  leaderCard,
  leaderName,
  powerBreakdown,
} from "../engine";
import { FW_RULES } from "../rules";
import type { FWAction, FWPlayerState } from "../types";
import { Hud, Sheet } from "@/components/BoardControls";
import { CardTile, DeckArt, InspectButton, k } from "@/components/CardTile";

export interface PlayerBoardProps {
  state: FWPlayerState;
  dispatch: (a: FWAction) => void;
  /** Prefix for data-testids in two-sided mode (e.g. "p1-"). */
  idPrefix?: string;
  label?: string;
  active?: boolean;
  /** Show an in-board Mulligan button (two-sided mode). */
  showMulligan?: boolean;
}

function Zone({ title, right, children, testId }: { title: string; right?: React.ReactNode; children: React.ReactNode; testId?: string }) {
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

export function PlayerBoard({ state: s, dispatch, idPrefix = "", label, active = true, showMulligan = false }: PlayerBoardProps) {
  const t = (id: string) => `${idPrefix}${id}`;
  const [selHand, setSelHand] = useState<string | null>(null);
  const [selBattle, setSelBattle] = useState<string | null>(null);
  const [dropOpen, setDropOpen] = useState(false);
  const [deckOpen, setDeckOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const handCard = selHand ? s.hand.find((c) => c.uid === selHand) : undefined;
  const battleCard = selBattle ? s.battle.find((c) => c.uid === selBattle) : undefined;
  const pb = powerBreakdown(s);
  const leader = leaderCard(s);
  const energyActive = activeEnergy(s);

  const act = (a: FWAction, clear: "hand" | "battle" | null = null) => {
    dispatch(a);
    if (clear === "hand") setSelHand(null);
    if (clear === "battle") setSelBattle(null);
  };

  return (
    <div className={`game-board flex flex-col gap-2 ${active ? "" : "opacity-90"}`} data-testid={t("board")}>
      {label && (
        <div className="flex items-center justify-between px-1">
          <span className={`min-w-0 truncate text-sm font-black ${active ? "text-orange-400" : "text-slate-400"}`}>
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
        {/* Leader / life / deck / drop */}
        <section className="leader-zone">
          <CardTile
            card={leader}
            awakened={s.leader.awakened}
            rested={s.leader.rested}
            buff={s.leader.buff}
            testId={t("leader")}
            onClick={() => act({ type: "TOGGLE_LEADER_REST" })}
            title={`${leaderName(s)}\n${s.leader.awakened ? (leader.awakenedEffect ?? "") : leader.effect}`}
          />
          <div className="leader-info min-w-0">
            <div className="text-sm">
              <span data-card-name className="font-bold">{leaderName(s)}</span>{" "}
              {s.leader.awakened && <span className="rounded bg-orange-600 px-1 text-xs font-bold">AWAKENED</span>}
            </div>
            <div className="text-xs text-slate-400" data-testid={t("leader-power")}>
              Power {k(leaderBasePower(s) + s.leader.buff)}
              {s.leader.buff ? ` (buff +${k(s.leader.buff)})` : ""}
            </div>
            <p className="line-clamp-2 text-xs text-slate-300">{s.leader.awakened ? leader.awakenedEffect : leader.effect}</p>
          </div>
          <div className="leader-counts grid grid-cols-3 gap-1 text-center">
            <div className="rounded-lg bg-slate-800 p-1">
              <div className="text-xs text-slate-400">Life</div>
              <div className="text-xl font-black" data-testid={t("life-count")}>
                {s.life.length}
              </div>
              <Btn small variant="danger" className="w-full" data-testid={t("take-life")} onClick={() => act({ type: "TAKE_LIFE" })}>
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
              <div className="text-xs text-slate-400">Drop</div>
              <div className="text-xl font-black" data-testid={t("drop-count")}>
                {s.drop.length}
              </div>
              <Btn small className="w-full" data-testid={t("drop-open")} onClick={() => setDropOpen(true)}>
                View
              </Btn>
            </div>
          </div>
          <div className="leader-actions flex flex-wrap gap-1">
            <Btn small variant="primary" data-testid={t("leader-attack")} disabled={!active || !s.turn || (s.goingFirst && s.turn === 1) || s.leader.rested} onClick={() => act({ type: "LEADER_ATTACK" })}>
              Attack
            </Btn>
            <Btn
              small
              variant="success"
              data-testid={t("awaken")}
              disabled={!canAwaken(s)}
              title={`Awaken requires ${FW_RULES.awakenLifeThreshold} or fewer life`}
              onClick={() => act({ type: "AWAKEN" })}
            >
              Awaken
            </Btn>
            <label className="flex min-h-11 cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-2 text-xs">
              <input
                type="checkbox"
                className="h-5 w-5"
                data-testid={t("draw-on-attack")}
                checked={s.leader.drawOnAttack}
                onChange={(e) => act({ type: "SET_DRAW_ON_ATTACK", on: e.target.checked })}
              />
              Draw on attack
            </label>
            <InspectButton card={leader} awakened={s.leader.awakened} />
          </div>
        </section>
        <Hud label={`Combo · ${k(pb.total)} power`} count={s.combo.length}>
          {/* Combo calculator */}
          <Zone
            title="Combo / Battle calc"
            right={
              <Btn small variant="ghost" data-testid={t("clear-combo")} disabled={s.combo.length === 0} onClick={() => act({ type: "CLEAR_COMBO" })}>
                Clear combos
              </Btn>
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-w-0 flex-1 text-xs text-slate-400">
                Card in battle{" "}
                <select
                  className="block min-h-11 w-full rounded-lg bg-slate-800 px-2 text-sm"
                  data-testid={t("focus-select")}
                  value={s.focus}
                  onChange={(e) => act({ type: "SET_FOCUS", target: e.target.value })}
                >
                  <option value="leader">Leader — {leaderName(s)}</option>
                  {s.battle.map((b) => (
                    <option key={b.uid} value={b.uid}>
                      {cardOf(s, b.id).name} ({k(cardOf(s, b.id).power)})
                    </option>
                  ))}
                </select>
              </label>
              <div className="ml-auto text-right">
                <div className="text-[10px] uppercase text-slate-400">Total power</div>
                <div className="text-3xl font-black text-orange-300" data-testid={t("combo-total")} data-value={pb.total}>
                  {pb.total.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-400">
                  {k(pb.base)} base {pb.buff ? `${pb.buff > 0 ? "+" : ""}${k(pb.buff)} buff ` : ""}+ {k(pb.combo)} combo
                </div>
              </div>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {[5000, 10000, -5000].map((amt) => (
                <Btn key={amt} small data-testid={t(`buff-${amt}`)} onClick={() => act({ type: "ADD_BUFF", target: s.focus, amount: amt })}>
                  {amt > 0 ? "+" : "−"}
                  {k(Math.abs(amt))}
                </Btn>
              ))}
              <Btn small variant="ghost" onClick={() => act({ type: "CLEAR_BUFFS" })} data-testid={t("clear-buffs")}>
                Clear buffs
              </Btn>
            </div>
            {s.combo.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1" data-testid={t("combo-area")}>
                {s.combo.map((c) => (
                  <CardTile
                    key={c.uid}
                    size="sm"
                    card={cardOf(s, c.id)}
                    testId={t("combo-card")}
                    onClick={() => act({ type: "MOVE", uid: c.uid, from: "combo", to: "hand" })}
                    title="Tap to return to hand"
                  />
                ))}
              </div>
            )}
          </Zone>
        </Hud>
      </div>

      {/* Battle area */}
      <Zone testId={t("battle-area")} title={`Battle area (${s.battle.length})`}>
        {s.battle.length === 0 ? (
          <p className="text-xs text-slate-500">Play battle cards from your hand.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {s.battle.map((b) => (
              <CardTile
                key={b.uid}
                card={cardOf(s, b.id)}
                rested={b.rested}
                buff={b.buff}
                selected={selBattle === b.uid}
                testId={t("battle-card")}
                onClick={() => { setSelHand(null); setSelBattle(selBattle === b.uid ? null : b.uid); }}
              />
            ))}
          </div>
        )}
        {battleCard && (
          <Sheet card={cardOf(s, battleCard.id)} close={() => setSelBattle(null)}>
            <div className="mt-2 flex flex-wrap gap-1 rounded-lg bg-slate-800 p-2" data-testid={t("battle-actions")}>
              <span className="w-full text-xs">
                <b data-card-name>{cardOf(s, battleCard.id).name}</b> — {cardOf(s, battleCard.id).effect}
              </span>
              <Btn small variant="primary" data-testid={t("battle-rest")} onClick={() => act({ type: "TOGGLE_BATTLE_REST", uid: battleCard.uid })}>
                {battleCard.rested ? "Untap" : "Attack / Rest"}
              </Btn>
              <Btn small onClick={() => act({ type: "SET_FOCUS", target: battleCard.uid })}>Calc power</Btn>
              <Btn small onClick={() => act({ type: "ADD_BUFF", target: battleCard.uid, amount: 5000 })}>+5K</Btn>
              <Btn small variant="danger" data-testid={t("battle-ko")} onClick={() => act({ type: "MOVE", uid: battleCard.uid, from: "battle", to: "drop" }, "battle")}>
                KO → Drop
              </Btn>
              <Btn small onClick={() => act({ type: "MOVE", uid: battleCard.uid, from: "battle", to: "hand" }, "battle")}>To hand</Btn>
            </div>
          </Sheet>
        )}
      </Zone>

      {/* Energy */}
      <Zone
        testId={t("energy-area")}
        title={`Energy ${energyActive}/${s.energy.length} active`}
        right={
          <>
            {s.energyMarker !== "none" && (
              <Btn
                small
                variant={s.energyMarker === "available" ? "success" : "ghost"}
                data-testid={t("energy-marker")}
                disabled={s.energyMarker !== "available"}
                onClick={() => act({ type: "USE_ENERGY_MARKER" })}
              >
                Marker {s.energyMarker === "available" ? "+1" : "used"}
              </Btn>
            )}
            {[1, 2, 3].map((n) => (
              <Btn key={n} small data-testid={t(`pay-${n}`)} disabled={availableEnergy(s) < n} onClick={() => act({ type: "PAY_ENERGY", amount: n })}>
                Pay {n}
              </Btn>
            ))}
          </>
        }
      >
        {s.energy.length === 0 ? (
          <p className="text-xs text-slate-500">Charge 1 card from hand each turn.</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {s.energy.map((e) => {
              const c = cardOf(s, e.id);
              return (
                <CardTile key={e.uid} card={c} size="thumb" rested={e.rested} testId={t("energy-card")}
                  onClick={() => act({ type: "TOGGLE_ENERGY", uid: e.uid })}
                  title={`${c.name} — tap to ${e.rested ? "untap" : "rest"}`} />
              );
            })}
          </div>
        )}
      </Zone>

      {/* Hand */}
      <Zone testId={t("hand-zone")} title={`Hand (${s.hand.length})`}>
        <div className="hand-row flex flex-wrap gap-1.5">
          {s.hand.map((c) => (
            <CardTile
              key={c.uid}
              card={cardOf(s, c.id)}
              selected={selHand === c.uid}
              testId={t("hand-card")}
              onClick={() => { setSelBattle(null); setSelHand(selHand === c.uid ? null : c.uid); }}
            />
          ))}
        </div>
        {handCard && (
          <Sheet card={cardOf(s, handCard.id)} close={() => setSelHand(null)}>
            <HandActions
              s={s}
              active={active}
              uid={handCard.uid}
              idPrefix={idPrefix}
              onAction={(a) => act(a, "hand")}
            />
          </Sheet>
        )}
        {!handCard && s.hand.length > 0 && <p className="mt-1 text-xs text-slate-500">Tap a card for actions (play, charge, combo…).</p>}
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

      <DropModal open={dropOpen} onClose={() => setDropOpen(false)} s={s} dispatch={dispatch} idPrefix={idPrefix} />
      <DeckModal open={deckOpen} onClose={() => setDeckOpen(false)} s={s} dispatch={dispatch} idPrefix={idPrefix} />
    </div>
  );
}

function HandActions({ s, active, uid, idPrefix, onAction }: { s: FWPlayerState; active: boolean; uid: string; idPrefix: string; onAction: (a: FWAction) => void }) {
  const t = (id: string) => `${idPrefix}${id}`;
  const inst = s.hand.find((c) => c.uid === uid)!;
  const c = cardOf(s, inst.id);
  const affordable = availableEnergy(s) >= c.cost;
  return (
    <div className="mt-2 rounded-lg bg-slate-800 p-2" data-testid={t("hand-actions")}>
      <div className="mb-1 text-xs">
        <b data-card-name>
          {c.number} {c.name}
        </b><span className="hidden md:inline"> · </span>{c.type} · cost {c.cost}
        {c.type !== "EXTRA" && ` · ${k(c.power)}`}
        {c.comboPower > 0 && ` · combo +${k(c.comboPower)}`}
        <div className="text-slate-300">{c.effect}</div>
      </div>
      <div className="flex flex-wrap gap-1">
        {c.type !== "EXTRA" ? (
          <Btn small variant="primary" data-testid={t("play-card")} disabled={!affordable || c.type !== "BATTLE"} onClick={() => onAction({ type: "PLAY_BATTLE", uid, pay: true })}>
            Play (pay {c.cost})
          </Btn>
        ) : (
          <Btn small variant="primary" data-testid={t("play-card")} disabled={!affordable} onClick={() => onAction({ type: "PLAY_EXTRA", uid, pay: true })}>
            Use (pay {c.cost})
          </Btn>
        )}
        <Btn small disabled={c.type === "LEADER"} onClick={() => onAction(c.type === "EXTRA" ? { type: "PLAY_EXTRA", uid } : { type: "PLAY_BATTLE", uid })}>Play free</Btn>
        <Btn small variant="success" data-testid={t("charge")} disabled={!active || !s.turn || s.chargedThisTurn} onClick={() => onAction({ type: "CHARGE", uid })}>
          Charge
        </Btn>
        {active && s.chargedThisTurn && (
          <Btn small variant="ghost" data-testid={t("charge-override")} onClick={() => onAction({ type: "CHARGE", uid, override: true })}>
            Charge (override)
          </Btn>
        )}
        <Btn small data-testid={t("combo")} disabled={c.type !== "BATTLE"} onClick={() => onAction({ type: "PLAY_COMBO", uid })}>
          Combo +{k(c.comboPower)}
        </Btn>
        <Btn small variant="danger" onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "drop" })}>
          Discard
        </Btn>
        <Btn small onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "deck", position: "top" })}>Deck top</Btn>
        <Btn small onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "deck", position: "bottom" })}>Deck bottom</Btn>
        <Btn small onClick={() => onAction({ type: "MOVE", uid, from: "hand", to: "life", position: "top" })}>To life</Btn>
      </div>
    </div>
  );
}

function CardRow({ s, uid, id, children }: { s: FWPlayerState; uid: string; id: string; children: React.ReactNode }) {
  const c = cardOf(s, id);
  return (
    <li className="flex flex-wrap items-center gap-2 border-b border-slate-800 py-1" key={uid}>
      <CardTile card={c} size="thumb" />
      <span className="min-w-0 flex-1 text-sm">
        <span className="text-slate-400">{c.number}</span> <b data-card-name>{c.name}</b>{" "}
        <span className="text-xs text-slate-400">
          {c.color} · {c.cost} · {c.type === "EXTRA" ? "Extra" : k(c.power)}
          {c.comboPower ? ` · +${k(c.comboPower)}` : ""}
        </span>
      </span>
      <span className="flex flex-wrap gap-1">{children}</span>
    </li>
  );
}

function DropModal({ open, onClose, s, dispatch, idPrefix }: { open: boolean; onClose: () => void; s: FWPlayerState; dispatch: (a: FWAction) => void; idPrefix: string }) {
  return (
    <Modal open={open} onClose={onClose} title={`Drop Area (${s.drop.length})`} testId={`${idPrefix}drop-modal`}>
      {s.drop.length === 0 ? (
        <p className="text-sm text-slate-400">Drop area is empty.</p>
      ) : (
        <ul>
          {s.drop.map((c) => (
            <CardRow key={c.uid} s={s} uid={c.uid} id={c.id}>
              <Btn small variant="primary" data-testid={`${idPrefix}drop-to-hand`} onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "drop", to: "hand" })}>
                To hand
              </Btn>
              <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "drop", to: "deck", position: "top" })}>Deck top</Btn>
              <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "drop", to: "deck", position: "bottom" })}>Bottom</Btn>
              <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "drop", to: "energy" })}>Energy</Btn>
            </CardRow>
          ))}
        </ul>
      )}
    </Modal>
  );
}

function DeckModal({ open, onClose, s, dispatch, idPrefix }: { open: boolean; onClose: () => void; s: FWPlayerState; dispatch: (a: FWAction) => void; idPrefix: string }) {
  const [peekN, setPeekN] = useState(3);
  const [tab, setTab] = useState<"peek" | "search">("peek");
  const [q, setQ] = useState("");
  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    return s.deck
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => {
        if (!query) return true;
        const d = cardOf(s, c.id);
        return d.name.toLowerCase().includes(query) || d.number.toLowerCase().includes(query);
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
          placeholder="Filter by name or number"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          data-testid={`${idPrefix}deck-search`}
          className="mb-2 min-h-11 w-full rounded-lg bg-slate-800 px-3"
        />
      )}
      <ul>
        {shown.map(({ c, i }) => (
          <CardRow key={c.uid} s={s} uid={c.uid} id={c.id}>
            {tab === "peek" && <span className="text-xs text-slate-500">#{i + 1}</span>}
            <Btn small variant="primary" onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "hand" })}>
              To hand
            </Btn>
            <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "deck", position: "bottom" })}>Bottom</Btn>
            <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "drop" })}>Drop</Btn>
            <Btn small onClick={() => dispatch({ type: "MOVE", uid: c.uid, from: "deck", to: "energy" })}>Energy</Btn>
          </CardRow>
        ))}
      </ul>
    </Modal>
  );
}
