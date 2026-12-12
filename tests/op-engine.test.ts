import { describe, expect, it } from "vitest";
import {
  applyAction,
  attackBlockReason,
  battleOutcome,
  canMulligan,
  counterEventCost,
  counterTotal,
  createInitialState,
  donForTurn,
  donOnField,
  powerOf,
  reduce,
} from "@/games/one-piece/engine";
import { OP_SAMPLE_DECKS } from "@/games/one-piece/decks";
import { leaderLife } from "@/games/one-piece/card-db";
import { OP_RULES } from "@/games/one-piece/rules";
import type { OPAction, OPDeck, OPPlayerState } from "@/games/one-piece/types";
import type { CardInstance } from "@/core/zones";
import { applyWithHistory, createHistory, undo } from "@/core/history";
import { deepFreeze } from "./helpers";

const ZORO = OP_SAMPLE_DECKS[0]; // Red, single colour → 5 life
const SAKAZUKI = OP_SAMPLE_DECKS[1]; // Blue/Black → 4 life
const fresh = (goingFirst = true, seed = 1234, deck: OPDeck = ZORO) => deepFreeze(createInitialState(deck, { seed, goingFirst }));
const run = (s: OPPlayerState, ...actions: OPAction[]) => actions.reduce((acc, a) => deepFreeze(reduce(acc, a)), s);
const total = (s: OPPlayerState) =>
  s.deck.length + s.hand.length + s.life.length + s.trash.length + s.characters.length + (s.stage ? 1 : 0) + (s.pendingTrigger ? 1 : 0);
const donTotal = (s: OPPlayerState) => s.donDeck + donOnField(s);

/** Put a specific card (by number) into hand by swapping it out of the deck — test helper (not via reducer). */
function withHand(s: OPPlayerState, ids: string[]): OPPlayerState {
  const hand: CardInstance[] = ids.map((id, i) => ({ uid: `t${i}`, id }));
  return deepFreeze({ ...s, hand });
}
function withLife(s: OPPlayerState, ids: string[]): OPPlayerState {
  return deepFreeze({ ...s, life: ids.map((id, i) => ({ uid: `l${i}`, id })) });
}
/** Start turns until DON!! active ≥ n (going second gets 2/turn). */
function startTurns(s: OPPlayerState, n: number) {
  let x = s;
  for (let i = 0; i < n; i++) x = run(x, { type: "START_TURN" });
  return x;
}

describe("setup", () => {
  it("deals 5 hand, 5 life (single colour), 40 deck, 10 DON!!; deterministic by seed", () => {
    const s = fresh();
    expect(s.hand).toHaveLength(5);
    expect(s.life).toHaveLength(5);
    expect(s.deck).toHaveLength(40);
    expect(total(s)).toBe(50);
    expect(s.donDeck).toBe(10);
    expect(s.donActive + s.donRested).toBe(0);
    expect(createInitialState(ZORO, { seed: 1234, goingFirst: true })).toEqual(s);
    expect(createInitialState(ZORO, { seed: 99, goingFirst: true }).hand).not.toEqual(s.hand);
    expect(s.turn).toBe(0);
    expect(s.myTurn).toBe(false);
  });
  it("life by leader colour count: single 5, dual 4, explicit override wins", () => {
    expect(leaderLife({ colors: ["Red"] })).toBe(5);
    expect(leaderLife({ colors: ["Blue", "Black"] })).toBe(4);
    expect(leaderLife({ colors: ["Blue", "Black"], life: 6 })).toBe(6);
    expect(leaderLife({ colors: ["Red"], life: 3 })).toBe(3);
    const s = fresh(true, 1, SAKAZUKI);
    expect(s.life).toHaveLength(4);
    expect(s.deck).toHaveLength(41);
    const custom: OPDeck = { ...ZORO, customCards: { "OP01-001": { ...ZORO_LEADER(), life: 3 } } };
    expect(createInitialState(custom, { seed: 1, goingFirst: true }).life).toHaveLength(3);
  });
  it("uids are unique", () => {
    const s = fresh();
    expect(new Set([...s.deck, ...s.hand, ...s.life].map((c) => c.uid)).size).toBe(50);
  });
});

function ZORO_LEADER() {
  return { ...fresh().cards["OP01-001"] };
}

describe("mulligan", () => {
  it("exactly one, only before turn 1; hand reshuffled, life untouched", () => {
    const s = fresh(true, 7);
    expect(canMulligan(s)).toBe(true);
    const r = applyAction(s, { type: "MULLIGAN" });
    expect(r.error).toBeUndefined();
    expect(r.state.hand).toHaveLength(5);
    expect(r.state.life).toBe(s.life);
    expect(total(r.state)).toBe(50);
    expect(r.state.mulliganUsed).toBe(true);
    expect(canMulligan(r.state)).toBe(false);
    const again = applyAction(r.state, { type: "MULLIGAN" });
    expect(again.error).toMatch(/already/);
    expect(again.state).toBe(r.state);
    const t1 = run(fresh(), { type: "START_TURN" });
    expect(applyAction(t1, { type: "MULLIGAN" }).error).toMatch(/before your first turn/);
  });
});

describe("turn structure: draw & DON!! phase", () => {
  it("going 1st: no draw on turn 1, +1 DON!!; then draw 1 and +2 DON!!", () => {
    const t1 = run(fresh(true), { type: "START_TURN" });
    expect(t1.turn).toBe(1);
    expect(t1.myTurn).toBe(true);
    expect(t1.hand).toHaveLength(5);
    expect(t1.donActive).toBe(1);
    expect(t1.donDeck).toBe(9);
    const t2 = run(t1, { type: "START_TURN" });
    expect(t2.hand).toHaveLength(6);
    expect(t2.donActive).toBe(3);
    expect(t2.donDeck).toBe(7);
  });
  it("going 2nd: draws on turn 1 and gets +2 DON!!", () => {
    const t1 = run(fresh(false), { type: "START_TURN" });
    expect(t1.hand).toHaveLength(6);
    expect(t1.deck).toHaveLength(39);
    expect(t1.donActive).toBe(2);
    expect(t1.donDeck).toBe(8);
  });
  it("donForTurn helper", () => {
    expect(donForTurn(1, true)).toBe(1);
    expect(donForTurn(1, false)).toBe(2);
    expect(donForTurn(2, true)).toBe(2);
    expect(donForTurn(5, false)).toBe(2);
  });
  it("DON!! is capped by the 10-card DON!! deck and never created or lost", () => {
    let s = fresh(true);
    for (let i = 0; i < 9; i++) {
      s = run(s, { type: "START_TURN" });
      expect(donTotal(s)).toBe(10);
    }
    expect(s.donDeck).toBe(0);
    expect(s.donActive).toBe(10);
    const going2 = startTurns(fresh(false), 6);
    expect(going2.donActive).toBe(10);
    expect(going2.donDeck).toBe(0);
  });
  it("deck-out sets a flag only", () => {
    let s = run(fresh(false), { type: "DRAW", count: 40 });
    expect(s.deck).toHaveLength(0);
    expect(s.deckedOut).toBe(false);
    s = run(s, { type: "START_TURN" });
    expect(s.deckedOut).toBe(true);
    expect(s.donActive).toBe(2);
  });
});

describe("DON!! attach, rest and refresh", () => {
  it("attach +1000 per DON!! on own turn only; not before turn 1", () => {
    const s0 = fresh(false);
    expect(applyAction(s0, { type: "ATTACH_DON", target: "leader" }).error).toMatch(/Start your turn/);
    const t1 = run(s0, { type: "START_TURN" });
    const a = run(t1, { type: "ATTACH_DON", target: "leader", count: 2 });
    expect(a.leader.don).toBe(2);
    expect(a.donActive).toBe(0);
    expect(powerOf(a, "leader")!.total).toBe(7000);
    expect(powerOf(a, "leader", false)!.total).toBe(5000);
    const tooMany = applyAction(a, { type: "ATTACH_DON", target: "leader" });
    expect(tooMany.error).toMatch(/Not enough active DON/);
    expect(tooMany.state).toBe(a);
    // after END_TURN it is no longer the owner's turn → DON bonus off and no attaching
    const ended = run(a, { type: "END_TURN" });
    expect(ended.myTurn).toBe(false);
    expect(powerOf(ended, "leader")!.total).toBe(5000);
    expect(applyAction(ended, { type: "ATTACH_DON", target: "leader" }).error).toMatch(/own turn/);
  });
  it("refresh returns all attached DON!! to the cost area as active and untaps everything", () => {
    let s = startTurns(fresh(false), 2); // 4 DON
    s = withHand(s, ["OP01-016", "OP01-025"]);
    s = run(
      s,
      { type: "PLAY_CARD", uid: "t0", pay: true }, // Nami, cost 1
      { type: "ATTACH_DON", target: "leader" },
    );
    const nami = s.characters[0].uid;
    s = run(s, { type: "ATTACH_DON", target: nami }, { type: "DECLARE_ATTACK", attacker: "leader" }, { type: "ADD_BUFF", target: nami, amount: 2000 });
    expect(s.donActive).toBe(1);
    expect(s.donRested).toBe(1);
    expect(s.leader.rested).toBe(true);
    const n = run(s, { type: "START_TURN" });
    expect(n.leader).toMatchObject({ don: 0, rested: false, buff: 0 });
    expect(n.characters[0]).toMatchObject({ don: 0, rested: false, buff: 0 });
    expect(n.donRested).toBe(0);
    expect(n.donActive).toBe(4 + 2);
    expect(donTotal(n)).toBe(10);
  });
  it("rest / unrest / add / return DON!!", () => {
    const t = startTurns(fresh(false), 1);
    const r = run(t, { type: "REST_DON", count: 2 });
    expect([r.donActive, r.donRested]).toEqual([0, 2]);
    expect(applyAction(r, { type: "REST_DON", count: 1 }).error).toBeDefined();
    const u = run(r, { type: "UNREST_DON", count: 1 });
    expect([u.donActive, u.donRested]).toEqual([1, 1]);
    const add = run(u, { type: "ADD_DON", count: 1, rested: true });
    expect([add.donRested, add.donDeck]).toEqual([2, 7]);
    const ret = run(add, { type: "RETURN_DON", count: 2 });
    expect([ret.donActive, ret.donRested, ret.donDeck]).toEqual([0, 1, 9]);
    expect(applyAction(ret, { type: "RETURN_DON", count: 5 }).error).toBeDefined();
    expect(donTotal(ret)).toBe(10);
  });
});

describe("playing cards", () => {
  it("pays cost by resting active DON!!; rejects when short", () => {
    const t = startTurns(fresh(false), 1); // 2 active
    const s = withHand(t, ["ST01-012", "OP01-013"]);
    expect(applyAction(s, { type: "PLAY_CARD", uid: "t0", pay: true }).error).toMatch(/Not enough active DON/);
    const p = run(s, { type: "PLAY_CARD", uid: "t1", pay: true });
    expect(p.characters).toHaveLength(1);
    expect(p.characters[0]).toMatchObject({ id: "OP01-013", playedTurn: 1, don: 0 });
    expect([p.donActive, p.donRested]).toEqual([0, 2]);
    const free = run(p, { type: "PLAY_CARD", uid: "t0" });
    expect(free.characters).toHaveLength(2);
  });
  it("events go to trash, stages to the stage zone (replacing the old one)", () => {
    const s = withHand(startTurns(fresh(false), 3), ["ST01-014", "ST01-017", "ST01-017"]);
    const e = run(s, { type: "PLAY_CARD", uid: "t0", pay: true });
    expect(e.trash.map((c) => c.id)).toEqual(["ST01-014"]);
    const st = run(e, { type: "PLAY_CARD", uid: "t1" });
    expect(st.stage?.id).toBe("ST01-017");
    const st2 = run(st, { type: "PLAY_CARD", uid: "t2" });
    expect(st2.stage?.uid).toBe("t2");
    expect(st2.trash.map((c) => c.uid)).toEqual(["t0", "t1"]);
  });
  it("character area is capped at 5; replaceUid trashes one (its DON!! return rested)", () => {
    let s = withHand(startTurns(fresh(false), 1), ["OP01-016", "OP01-016", "OP01-016", "OP01-016", "ST01-006", "ST01-006"]);
    for (let i = 0; i < 5; i++) s = run(s, { type: "PLAY_CARD", uid: `t${i}` });
    expect(s.characters).toHaveLength(5);
    const full = applyAction(s, { type: "PLAY_CARD", uid: "t5" });
    expect(full.error).toMatch(/full/);
    expect(full.state).toBe(s);
    expect(applyAction(s, { type: "MOVE", uid: "t5", from: "hand", to: "characters" }).error).toMatch(/full/);
    s = run(s, { type: "ATTACH_DON", target: "t0" });
    const replaced = run(s, { type: "PLAY_CARD", uid: "t5", replaceUid: "t0" });
    expect(replaced.characters).toHaveLength(5);
    expect(replaced.characters.map((c) => c.uid)).not.toContain("t0");
    expect(replaced.trash.map((c) => c.uid)).toEqual(["t0"]);
    expect(replaced.donRested).toBe(1);
    expect(donTotal(replaced)).toBe(10);
  });
  it("leaders cannot be played", () => {
    const s = withHand(startTurns(fresh(false), 1), ["OP01-001"]);
    expect(applyAction(s, { type: "PLAY_CARD", uid: "t0" }).error).toMatch(/Leader/);
  });
});

describe("attacks", () => {
  it("player going first cannot attack on turn 1", () => {
    const t1 = run(fresh(true), { type: "START_TURN" });
    const r = applyAction(t1, { type: "DECLARE_ATTACK", attacker: "leader" });
    expect(r.error).toMatch(/going first cannot attack/);
    expect(r.state).toBe(t1);
    expect(applyAction(t1, { type: "DECLARE_ATTACK", attacker: "leader", force: true }).error).toMatch(/going first/);
    const t2 = run(t1, { type: "START_TURN" });
    expect(run(t2, { type: "DECLARE_ATTACK", attacker: "leader" }).leader.rested).toBe(true);
  });
  it("player going second can attack on their turn 1", () => {
    const t1 = run(fresh(false), { type: "START_TURN" });
    expect(attackBlockReason(t1, "leader")).toBeNull();
    expect(run(t1, { type: "DECLARE_ATTACK", attacker: "leader" }).leader.rested).toBe(true);
  });
  it("no attack before turn 1, while rested, or on the opponent's turn", () => {
    expect(applyAction(fresh(false), { type: "DECLARE_ATTACK", attacker: "leader" }).error).toBeDefined();
    const t1 = run(fresh(false), { type: "START_TURN" }, { type: "DECLARE_ATTACK", attacker: "leader" });
    expect(applyAction(t1, { type: "DECLARE_ATTACK", attacker: "leader" }).error).toMatch(/rested/);
    const ended = run(fresh(false), { type: "START_TURN" }, { type: "END_TURN" });
    expect(applyAction(ended, { type: "DECLARE_ATTACK", attacker: "leader" }).error).toMatch(/own turn/);
  });
  it("characters need Rush to attack the turn they are played (force overrides)", () => {
    const s = withHand(startTurns(fresh(false), 3), ["OP01-016", "OP01-025"]);
    const p = run(s, { type: "PLAY_CARD", uid: "t0" }, { type: "PLAY_CARD", uid: "t1" });
    expect(applyAction(p, { type: "DECLARE_ATTACK", attacker: "t0" }).error).toMatch(/Rush/);
    expect(applyAction(p, { type: "DECLARE_ATTACK", attacker: "t1" }).error).toBeUndefined(); // OP01-025 has Rush
    expect(applyAction(p, { type: "DECLARE_ATTACK", attacker: "t0", force: true }).error).toBeUndefined();
    const next = run(p, { type: "START_TURN" });
    expect(applyAction(next, { type: "DECLARE_ATTACK", attacker: "t0" }).error).toBeUndefined();
  });
});

describe("counter math", () => {
  it("battleOutcome: attacker ≥ defender succeeds; needed counter shown", () => {
    expect(battleOutcome(5000, 5000)).toMatchObject({ success: true, needed: 1000 });
    expect(battleOutcome(7000, 5000)).toMatchObject({ success: true, needed: 3000 });
    expect(battleOutcome(5000, 6000)).toMatchObject({ success: false, needed: 0 });
  });
  it("counterTotal sums +1K/+2K characters and event counters; non-counters 0", () => {
    // OP01-006 Otama +2000, OP01-016 Nami +1000, ST01-014 Guard Point event +3000 (cost 1), OP01-025 Zoro 0
    const s = withHand(startTurns(fresh(false), 1), ["OP01-006", "OP01-016", "ST01-014", "OP01-025"]);
    expect(counterTotal(s, ["t0", "t1"])).toBe(3000);
    expect(counterTotal(s, ["t0", "t1", "t2"])).toBe(6000);
    expect(counterTotal(s, ["t3", "nope"])).toBe(0);
    expect(counterEventCost(s, ["t0", "t2"])).toBe(1);
    const leaderDefence = powerOf(s, "leader", false)!.total + counterTotal(s, ["t0", "t1", "t2"]);
    expect(leaderDefence).toBe(11000);
    expect(battleOutcome(11000, leaderDefence).success).toBe(true);
    expect(battleOutcome(10000, leaderDefence).success).toBe(false);
  });
  it("USE_COUNTERS discards chosen counters to trash and pays event costs", () => {
    const s = withHand(startTurns(fresh(false), 1), ["OP01-006", "OP01-016", "ST01-014", "OP01-025"]);
    const r = run(s, { type: "USE_COUNTERS", uids: ["t0", "t2"] });
    expect(r.hand.map((c) => c.uid)).toEqual(["t1", "t3"]);
    expect(r.trash.map((c) => c.uid)).toEqual(["t0", "t2"]);
    expect([r.donActive, r.donRested]).toEqual([1, 1]);
    const noPay = run(s, { type: "USE_COUNTERS", uids: ["t2"], payEvents: false });
    expect(noPay.donActive).toBe(2);
    expect(applyAction(s, { type: "USE_COUNTERS", uids: ["t3"] }).error).toMatch(/no counter/);
    expect(applyAction(s, { type: "USE_COUNTERS", uids: [] }).error).toBeDefined();
    const broke = run(s, { type: "REST_DON", count: 2 });
    expect(applyAction(broke, { type: "USE_COUNTERS", uids: ["t2"] }).error).toMatch(/DON/);
  });
});

describe("life & triggers", () => {
  it("TAKE_LIFE moves top life to hand when no trigger", () => {
    const s = withLife(fresh(), ["OP01-016", "OP01-025"]);
    const r = run(s, { type: "TAKE_LIFE" });
    expect(r.life.map((c) => c.uid)).toEqual(["l1"]);
    expect(r.hand.at(-1)?.uid).toBe("l0");
    expect(r.pendingTrigger).toBeNull();
  });
  it("trigger card is revealed and waits for a choice; other damage blocked meanwhile", () => {
    const s = withLife(fresh(), ["ST01-014", "OP01-017", "OP01-016"]);
    const r = run(s, { type: "TAKE_LIFE" });
    expect(r.pendingTrigger?.uid).toBe("l0");
    expect(r.life).toHaveLength(2);
    expect(total(r)).toBe(total(s));
    expect(applyAction(r, { type: "TAKE_LIFE" }).error).toMatch(/trigger/);
    expect(applyAction(r, { type: "START_TURN" }).error).toMatch(/trigger/);
    // activate event trigger → trash
    const act = run(r, { type: "RESOLVE_TRIGGER", choice: "trash" });
    expect(act.trash.map((c) => c.uid)).toEqual(["l0"]);
    expect(act.pendingTrigger).toBeNull();
    // event cannot be "played"
    expect(applyAction(r, { type: "RESOLVE_TRIGGER", choice: "play" }).error).toBeDefined();
    // decline → hand
    expect(run(r, { type: "RESOLVE_TRIGGER", choice: "hand" }).hand.at(-1)?.uid).toBe("l0");
    // character "Play this card" trigger
    const r2 = run(act, { type: "TAKE_LIFE" });
    const played = run(r2, { type: "RESOLVE_TRIGGER", choice: "play" });
    expect(played.characters.map((c) => c.id)).toEqual(["OP01-017"]);
    expect(applyAction(played, { type: "RESOLVE_TRIGGER", choice: "hand" }).error).toBeDefined();
  });
  it("checkTrigger: false skips the reveal", () => {
    const s = withLife(fresh(), ["ST01-014"]);
    expect(run(s, { type: "TAKE_LIFE", checkTrigger: false }).hand.at(-1)?.uid).toBe("l0");
  });
  it("damage at 0 life sets lifeOut (flag only)", () => {
    const s = withLife(fresh(), []);
    const r = run(s, { type: "TAKE_LIFE" });
    expect(r.lifeOut).toBe(true);
    expect(applyAction(r, { type: "TAKE_LIFE" }).error).toBeDefined();
  });
});

describe("zones & moves", () => {
  it("KO a character to trash, recover from trash, deck top/bottom, shuffle", () => {
    let s = withHand(startTurns(fresh(false), 1), ["OP01-016", "OP01-025"]);
    s = run(s, { type: "PLAY_CARD", uid: "t0" }, { type: "ATTACH_DON", target: "t0" });
    s = run(s, { type: "MOVE", uid: "t0", from: "characters", to: "trash" });
    expect(s.characters).toHaveLength(0);
    expect(s.donRested).toBe(1);
    s = run(s, { type: "MOVE", uid: "t0", from: "trash", to: "hand" });
    expect(s.hand.map((c) => c.uid)).toContain("t0");
    s = run(s, { type: "MOVE", uid: "t1", from: "hand", to: "deck", position: "bottom" });
    expect(s.deck.at(-1)?.uid).toBe("t1");
    s = run(s, { type: "MOVE", uid: "t0", from: "hand", to: "deck", position: "top" });
    expect(s.deck[0].uid).toBe("t0");
    const sh = run(s, { type: "SHUFFLE_DECK" });
    expect(sh.rng).not.toBe(s.rng);
    expect([...sh.deck].map((c) => c.uid).sort()).toEqual([...s.deck].map((c) => c.uid).sort());
    expect(applyAction(s, { type: "MOVE", uid: "zzz", from: "hand", to: "trash" }).error).toBeDefined();
  });
});

describe("purity & undo", () => {
  it("deep-frozen states never throw and rejected actions keep the reference", () => {
    const s = fresh();
    for (const a of [{ type: "DECLARE_ATTACK", attacker: "leader" }, { type: "RESOLVE_TRIGGER", choice: "hand" }, { type: "UNREST_DON", count: 1 }] as OPAction[]) {
      const r = applyAction(s, a);
      expect(r.error).toBeDefined();
      expect(r.state).toBe(s);
    }
  });
  it("undo restores exact previous snapshots; no-ops are not recorded", () => {
    let h = createHistory(fresh(false), OP_RULES.historyLimit);
    const seq: OPAction[] = [
      { type: "MULLIGAN" },
      { type: "START_TURN" },
      { type: "ATTACH_DON", target: "leader" },
      { type: "DECLARE_ATTACK", attacker: "leader" },
      { type: "DECLARE_ATTACK", attacker: "leader" }, // rejected (rested) → no history entry
      { type: "TAKE_LIFE", checkTrigger: false },
    ];
    const snaps = [h.present];
    for (const a of seq) {
      const before = h.present;
      h = applyWithHistory(h, reduce, a);
      if (h.present !== before) snaps.push(h.present);
    }
    expect(h.past).toHaveLength(5);
    for (let i = snaps.length - 2; i >= 0; i--) {
      h = undo(h);
      expect(h.present).toBe(snaps[i]);
    }
    expect(h.present.turn).toBe(0);
    expect(h.present.mulliganUsed).toBe(false);
  });
});

it("counts a counter event and its cost once, and rounds required defense to a full counter step", () => {
  const s = withHand(fresh(), ["ST01-014"]);
  expect(counterTotal(s, ["t0", "t0"])).toBe(3000);
  expect(counterEventCost(s, ["t0", "t0"])).toBe(1);
  expect(battleOutcome(6500, 5000).needed).toBe(2000);
});

it("rejects invalid counts without moving cards, corrupting DON!! or creating undo steps", () => {
  const h = createHistory(startTurns(fresh(false), 2));
  for (const count of [NaN, Infinity, 0, -2, 1.5]) {
    for (const type of ["DRAW", "ADD_DON", "REST_DON", "UNREST_DON", "RETURN_DON"] as const) {
      expect(applyWithHistory(h, reduce, { type, count })).toBe(h);
    }
    expect(applyWithHistory(h, reduce, { type: "ATTACH_DON", target: "leader", count })).toBe(h);
  }
});

it("can replace a character on a full board when playing a life trigger", () => {
  let s = withHand(startTurns(fresh(false), 1), Array(5).fill("OP01-016"));
  for (const { uid } of s.hand) s = run(s, { type: "PLAY_CARD", uid });
  s = run(withLife(s, ["OP01-017"]), { type: "ATTACH_DON", target: "t0" }, { type: "TAKE_LIFE" });
  expect(reduce(s, { type: "RESOLVE_TRIGGER", choice: "play" })).toBe(s);
  expect(reduce(s, { type: "RESOLVE_TRIGGER", choice: "play", replaceUid: "bad" })).toBe(s);
  const result = run(s, { type: "RESOLVE_TRIGGER", choice: "play", replaceUid: "t0" });
  expect(result.characters).toHaveLength(5);
  expect(result.characters.at(-1)?.id).toBe("OP01-017");
  expect(result.trash.at(-1)?.uid).toBe("t0");
  expect(result.pendingTrigger).toBeNull();
  expect(result.donRested).toBe(1);
  expect(donTotal(result)).toBe(10);
});
