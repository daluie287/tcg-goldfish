/**
 * Two-sided Play-vs-Self: two fully independent player states composed into
 * one immutable match state. A single combined undo history over OPMatchState
 * is correct because every snapshot contains both players.
 */
import { applyAction, battleOutcome, counterTotal, createInitialState, powerOf, type BattleOutcome } from "./engine";
import { OP_RULES } from "./rules";
import type { OPAction, OPDeck, OPPlayerState, OPTarget } from "./types";

export type PlayerId = "P1" | "P2";
export const other = (p: PlayerId): PlayerId => (p === "P1" ? "P2" : "P1");

export interface OPMatchState {
  version: 1;
  players: Record<PlayerId, OPPlayerState>;
  first: PlayerId;
  active: PlayerId;
  /** 0 = pre-game (mulligans), then increments every time the first player starts a turn. */
  round: number;
  started: boolean;
}

export interface BattleSpec {
  /** Attacker belongs to the active player. */
  attacker: OPTarget;
  /** Defender belongs to the other player. */
  defender: OPTarget;
  /** Defender's hand uids used as counters (moved to their trash). */
  counters: string[];
  /** Rest DON!! for counter Events' costs (default true). */
  payEvents?: boolean;
  /** Manual card effect allowing attacks against active Characters. */
  allowActive?: boolean;
}

export type OPMatchAction =
  | { type: "PLAYER"; player: PlayerId; action: OPAction }
  | { type: "BEGIN" }
  | { type: "END_TURN" }
  | ({ type: "BATTLE" } & BattleSpec);

export function createMatch(decks: Record<PlayerId, OPDeck>, opts: { first: PlayerId; seed: number }): OPMatchState {
  return {
    version: 1,
    players: {
      P1: createInitialState(decks.P1, { seed: opts.seed, goingFirst: opts.first === "P1" }),
      // independent seed stream for P2
      P2: createInitialState(decks.P2, { seed: (opts.seed ^ 0x9e3779b9) >>> 0, goingFirst: opts.first === "P2" }),
    },
    first: opts.first,
    active: opts.first,
    round: 0,
    started: false,
  };
}

function setPlayer(m: OPMatchState, p: PlayerId, next: OPPlayerState): OPMatchState {
  if (next === m.players[p]) return m;
  return { ...m, players: { ...m.players, [p]: next } };
}

/** Pure preview of a battle between the active player's attacker and the other player's defender. */
export function previewBattle(m: OPMatchState, spec: Pick<BattleSpec, "attacker" | "defender" | "counters">): (BattleOutcome & { counter: number }) | undefined {
  const att = m.players[m.active];
  const def = m.players[other(m.active)];
  const a = powerOf(att, spec.attacker, true);
  const d = powerOf(def, spec.defender, false);
  if (!a || !d) return undefined;
  const counter = counterTotal(def, spec.counters);
  return { ...battleOutcome(a.total, d.total + counter), counter };
}

export function applyMatchAction(m: OPMatchState, a: OPMatchAction): { state: OPMatchState; error?: string } {
  switch (a.type) {
    case "PLAYER": {
      if (a.action.type === "START_TURN" || a.action.type === "END_TURN") {
        return { state: m, error: "Use the match controls to advance turns." };
      }
      const r = applyAction(m.players[a.player], a.action);
      return { state: setPlayer(m, a.player, r.state), error: r.error };
    }
    case "BEGIN": {
      if (m.started) return { state: m, error: "Match already started." };
      const r = applyAction(m.players[m.first], { type: "START_TURN" });
      if (r.error) return { state: m, error: r.error };
      return { state: { ...setPlayer(m, m.first, r.state), started: true, active: m.first, round: 1 } };
    }
    case "END_TURN": {
      if (!m.started) return applyMatchAction(m, { type: "BEGIN" });
      const passing = m.active;
      const nextActive = other(passing);
      const ended = applyAction(m.players[passing], { type: "END_TURN" });
      if (ended.error) return { state: m, error: ended.error };
      const started = applyAction(m.players[nextActive], { type: "START_TURN" });
      if (started.error) return { state: m, error: `${nextActive}: ${started.error}` };
      const withTurns = setPlayer(setPlayer(m, passing, ended.state), nextActive, started.state);
      return { state: { ...withTurns, active: nextActive, round: nextActive === m.first ? m.round + 1 : m.round } };
    }
    case "BATTLE": {
      if (!m.started) return { state: m, error: "Begin the match first." };
      const attP = m.active;
      const defP = other(attP);
      if (m.players[attP].pendingTrigger || m.players[defP].pendingTrigger) {
        return { state: m, error: "Resolve the revealed trigger first." };
      }
      if (!a.allowActive && m.players[defP].characters.some((c) => c.uid === a.defender && !c.rested)) {
        return { state: m, error: "Only rested Characters can be attacked without a card effect." };
      }
      const preview = previewBattle(m, a);
      if (!preview) return { state: m, error: "Attacker or defender not found." };
      const declared = applyAction(m.players[attP], { type: "DECLARE_ATTACK", attacker: a.attacker });
      if (declared.error) return { state: m, error: declared.error };
      let def = m.players[defP];
      if (a.counters.length > 0) {
        const r = applyAction(def, { type: "USE_COUNTERS", uids: a.counters, payEvents: a.payEvents });
        if (r.error) return { state: m, error: `${defP}: ${r.error}` };
        def = r.state;
      }
      const defName = a.defender === "leader" ? "Leader" : (powerOf(m.players[defP], a.defender, false)?.name ?? "?");
      let summary = `Battle → ${defP} ${defName}: ${preview.attackPower.toLocaleString()} vs ${preview.defensePower.toLocaleString()}`;
      if (preview.success) {
        const hit =
          a.defender === "leader"
            ? applyAction(def, { type: "TAKE_LIFE" })
            : applyAction(def, { type: "MOVE", uid: a.defender, from: "characters", to: "trash" });
        if (hit.error) return { state: m, error: `${defP}: ${hit.error}` };
        def = hit.state;
        summary += a.defender === "leader" ? " — hit! 1 damage." : " — K.O.!";
      } else {
        summary += " — blocked.";
      }
      const attState = { ...declared.state, log: [...declared.state.log, summary].slice(-OP_RULES.logLimit) };
      return { state: setPlayer(setPlayer(m, attP, attState), defP, def) };
    }
    default:
      return { state: m };
  }
}

export function reduceMatch(m: OPMatchState, a: OPMatchAction): OPMatchState {
  return applyMatchAction(m, a).state;
}
