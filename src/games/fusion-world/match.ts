/**
 * Two-sided self-test: two fully independent player states composed into one
 * immutable match state. A single combined undo history over FWMatchState is
 * correct because every snapshot contains both players.
 */
import { createInitialState, reduce as reducePlayer, applyAction } from "./engine";
import type { FWAction, FWDeck, FWPlayerState } from "./types";

export type PlayerId = "P1" | "P2";
export const other = (p: PlayerId): PlayerId => (p === "P1" ? "P2" : "P1");

export interface FWMatchState {
  version: 1;
  players: Record<PlayerId, FWPlayerState>;
  first: PlayerId;
  active: PlayerId;
  /** 0 = pre-game (mulligans), then increments every time the first player starts a turn. */
  round: number;
  started: boolean;
}

export type FWMatchAction =
  | { type: "PLAYER"; player: PlayerId; action: FWAction }
  | { type: "BEGIN" }
  | { type: "END_TURN" };

export function createMatch(decks: Record<PlayerId, FWDeck>, opts: { first: PlayerId; seed: number }): FWMatchState {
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

function setPlayer(m: FWMatchState, p: PlayerId, next: FWPlayerState): FWMatchState {
  if (next === m.players[p]) return m;
  return { ...m, players: { ...m.players, [p]: next } };
}

export function applyMatchAction(m: FWMatchState, a: FWMatchAction): { state: FWMatchState; error?: string } {
  switch (a.type) {
    case "PLAYER": {
      if (a.action.type === "START_TURN") {
        return { state: m, error: "Use the match controls to advance turns." };
      }
      if (a.player !== m.active && (a.action.type === "LEADER_ATTACK" || a.action.type === "CHARGE")) {
        return { state: m, error: "Only the active player can attack or charge." };
      }
      const r = applyAction(m.players[a.player], a.action);
      return { state: setPlayer(m, a.player, r.state), error: r.error };
    }
    case "BEGIN": {
      if (m.started) return { state: m, error: "Match already started." };
      const started = setPlayer(m, m.first, reducePlayer(m.players[m.first], { type: "START_TURN" }));
      return { state: { ...started, started: true, active: m.first, round: 1 } };
    }
    case "END_TURN": {
      if (!m.started) return applyMatchAction(m, { type: "BEGIN" });
      const nextActive = other(m.active);
      const withTurn = setPlayer(m, nextActive, reducePlayer(m.players[nextActive], { type: "START_TURN" }));
      return {
        state: { ...withTurn, active: nextActive, round: nextActive === m.first ? m.round + 1 : m.round },
      };
    }
    default:
      return { state: m };
  }
}

export function reduceMatch(m: FWMatchState, a: FWMatchAction): FWMatchState {
  return applyMatchAction(m, a).state;
}
