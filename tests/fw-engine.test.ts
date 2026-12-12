import { describe, expect, it } from "vitest";
import {
  activeEnergy,
  applyAction,
  canAwaken,
  canMulligan,
  comboTotal,
  createInitialState,
  leaderBasePower,
  powerBreakdown,
  reduce,
} from "@/games/fusion-world/engine";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";
import { FW_RULES } from "@/games/fusion-world/rules";
import type { FWAction, FWPlayerState } from "@/games/fusion-world/types";
import { applyWithHistory, createHistory, undo } from "@/core/history";
import { deepFreeze } from "./helpers";

const DECK = FW_SAMPLE_DECKS[0];
const fresh = (goingFirst = true, seed = 1234) => deepFreeze(createInitialState(DECK, { seed, goingFirst }));
const run = (s: FWPlayerState, ...actions: FWAction[]) => actions.reduce((acc, a) => deepFreeze(reduce(acc, a)), s);
const total = (s: FWPlayerState) =>
  s.deck.length + s.hand.length + s.life.length + s.energy.length + s.battle.length + s.combo.length + s.drop.length;

describe("setup", () => {
  it("deals 6 hand, 8 life, 36 deck; deterministic by seed", () => {
    const s = fresh();
    expect(s.hand).toHaveLength(6);
    expect(s.life).toHaveLength(8);
    expect(s.deck).toHaveLength(36);
    expect(total(s)).toBe(50);
    expect(createInitialState(DECK, { seed: 1234, goingFirst: true })).toEqual(s);
    expect(createInitialState(DECK, { seed: 99, goingFirst: true }).hand).not.toEqual(s.hand);
    expect(s.turn).toBe(0);
  });
  it("uids are unique", () => {
    const s = fresh();
    const uids = [...s.deck, ...s.hand, ...s.life].map((c) => c.uid);
    expect(new Set(uids).size).toBe(50);
  });
  it("energy marker only for player going second", () => {
    expect(fresh(true).energyMarker).toBe("none");
    expect(fresh(false).energyMarker).toBe("available");
  });
});

describe("turn flow", () => {
  it("player going first skips draw on turn 1 only", () => {
    const s0 = fresh(true);
    const s1 = run(s0, { type: "START_TURN" });
    expect(s1.turn).toBe(1);
    expect(s1.hand).toHaveLength(6);
    const s2 = run(s1, { type: "START_TURN" });
    expect(s2.hand).toHaveLength(7);
  });
  it("player going second draws on turn 1", () => {
    const s1 = run(fresh(false), { type: "START_TURN" });
    expect(s1.hand).toHaveLength(7);
    expect(s1.deck).toHaveLength(35);
  });
  it("start turn untaps energy, battle, leader and clears buffs & combo", () => {
    let s = run(fresh(false), { type: "START_TURN" });
    s = run(s, { type: "CHARGE", uid: s.hand[0].uid });
    s = run(s, { type: "MOVE", uid: s.hand[0].uid, from: "hand", to: "battle" });
    const b = s.battle[0].uid;
    s = run(
      s,
      { type: "PAY_ENERGY", amount: 1 },
      { type: "TOGGLE_BATTLE_REST", uid: b },
      { type: "ADD_BUFF", target: b, amount: 5000 },
      { type: "LEADER_ATTACK" },
      { type: "ADD_BUFF", target: "leader", amount: 10000 },
      { type: "PLAY_COMBO", uid: s.hand[0].uid },
    );
    expect(activeEnergy(s)).toBe(0);
    expect(s.battle[0].rested).toBe(true);
    expect(s.leader.rested).toBe(true);
    expect(s.combo).toHaveLength(1);
    const n = run(s, { type: "START_TURN" });
    expect(activeEnergy(n)).toBe(1);
    expect(n.battle[0]).toMatchObject({ rested: false, buff: 0 });
    expect(n.leader).toMatchObject({ rested: false, buff: 0 });
    expect(n.combo).toHaveLength(0);
    expect(n.drop).toHaveLength(s.drop.length + 1);
    expect(n.chargedThisTurn).toBe(false);
    expect(total(n)).toBe(50);
  });
  it("draw from empty deck flags deck-out", () => {
    let s = fresh();
    s = run(s, { type: "DRAW", count: 36 });
    expect(s.deck).toHaveLength(0);
    expect(s.deckedOut).toBe(false);
    s = run(s, { type: "DRAW" });
    expect(s.deckedOut).toBe(true);
    expect(total(s)).toBe(50);
  });
});

describe("mulligan", () => {
  it("exactly once, only before the first turn", () => {
    const s0 = fresh();
    expect(canMulligan(s0)).toBe(true);
    const s1 = run(s0, { type: "MULLIGAN" });
    expect(s1.hand).toHaveLength(6);
    expect(s1.mulliganUsed).toBe(true);
    expect(s1.life).toEqual(s0.life); // life untouched
    expect(s1.deck).toHaveLength(36);
    expect(total(s1)).toBe(50);
    expect(canMulligan(s1)).toBe(false);
    const again = applyAction(s1, { type: "MULLIGAN" });
    expect(again.state).toBe(s1);
    expect(again.error).toMatch(/already/);
  });
  it("not allowed after turn 1 starts", () => {
    const s = run(fresh(), { type: "START_TURN" });
    const r = applyAction(s, { type: "MULLIGAN" });
    expect(r.state).toBe(s);
    expect(r.error).toMatch(/before your first turn/);
  });
});

describe("charge & energy", () => {
  it("one charge per turn with override", () => {
    let s = run(fresh(), { type: "START_TURN" });
    s = run(s, { type: "CHARGE", uid: s.hand[0].uid });
    expect(s.energy).toHaveLength(1);
    expect(s.energy[0].rested).toBe(false);
    const blocked = applyAction(s, { type: "CHARGE", uid: s.hand[0].uid });
    expect(blocked.state).toBe(s);
    expect(blocked.error).toMatch(/Already charged/);
    const forced = run(s, { type: "CHARGE", uid: s.hand[0].uid, override: true });
    expect(forced.energy).toHaveLength(2);
    const next = run(forced, { type: "START_TURN" });
    expect(applyAction(next, { type: "CHARGE", uid: next.hand[0].uid }).error).toBeUndefined();
  });
  it("charge requires card in hand", () => {
    const s = fresh();
    expect(applyAction(s, { type: "CHARGE", uid: s.deck[0].uid }).error).toBeDefined();
  });
  it("toggle energy and pay costs", () => {
    let s = run(fresh(), { type: "START_TURN" });
    s = run(s, { type: "CHARGE", uid: s.hand[0].uid }, { type: "START_TURN" });
    s = run(s, { type: "CHARGE", uid: s.hand[0].uid });
    expect(activeEnergy(s)).toBe(2);
    s = run(s, { type: "TOGGLE_ENERGY", uid: s.energy[0].uid });
    expect(activeEnergy(s)).toBe(1);
    s = run(s, { type: "TOGGLE_ENERGY", uid: s.energy[0].uid });
    const r = applyAction(s, { type: "PAY_ENERGY", amount: 3 });
    expect(r.error).toMatch(/Not enough/);
    s = run(s, { type: "PAY_ENERGY", amount: 2 });
    expect(activeEnergy(s)).toBe(0);
  });
  it("energy marker: once, and used automatically when paying short", () => {
    let s = run(fresh(false), { type: "START_TURN" });
    s = run(s, { type: "CHARGE", uid: s.hand[0].uid });
    s = run(s, { type: "PAY_ENERGY", amount: 2 });
    expect(s.energyMarker).toBe("used");
    expect(activeEnergy(s)).toBe(0);
    expect(applyAction(s, { type: "USE_ENERGY_MARKER" }).error).toMatch(/No energy marker/);
    const t = run(fresh(false), { type: "USE_ENERGY_MARKER" });
    expect(t.energyMarker).toBe("used");
    expect(applyAction(fresh(true), { type: "USE_ENERGY_MARKER" }).error).toBeDefined();
  });
  it("play battle card paying its cost", () => {
    let s = run(fresh(), { type: "START_TURN" });
    s = run(s, { type: "CHARGE", uid: s.hand[0].uid });
    s = run(s, { type: "DRAW", count: s.deck.length });
    const target = s.hand.find((c) => s.cards[c.id].type === "BATTLE" && s.cards[c.id].cost <= 1)!;
    s = run(s, { type: "PLAY_BATTLE", uid: target.uid, pay: true });
    expect(s.battle.map((b) => b.uid)).toContain(target.uid);
    expect(activeEnergy(s)).toBe(1 - s.cards[target.id].cost);
  });
});

describe("life & awaken", () => {
  it("take damage moves top life to hand", () => {
    const s0 = fresh();
    const s1 = run(s0, { type: "TAKE_LIFE" });
    expect(s1.life).toHaveLength(7);
    expect(s1.hand[s1.hand.length - 1]).toEqual(s0.life[0]);
    expect(total(s1)).toBe(50);
  });
  it("awaken only at 4 or fewer life", () => {
    let s = fresh();
    expect(canAwaken(s)).toBe(false);
    expect(applyAction(s, { type: "AWAKEN" }).error).toMatch(/4 or fewer/);
    for (let i = 0; i < 3; i++) s = run(s, { type: "TAKE_LIFE" });
    expect(s.life).toHaveLength(5);
    expect(canAwaken(s)).toBe(false);
    s = run(s, { type: "TAKE_LIFE" });
    expect(s.life).toHaveLength(FW_RULES.awakenLifeThreshold);
    expect(canAwaken(s)).toBe(true);
    const before = leaderBasePower(s);
    s = run(s, { type: "AWAKEN" });
    expect(s.leader.awakened).toBe(true);
    expect(leaderBasePower(s)).toBeGreaterThan(before);
    expect(applyAction(s, { type: "AWAKEN" }).error).toMatch(/already/);
  });
  it("taking damage at 0 life flags a loss", () => {
    let s = fresh();
    for (let i = 0; i < 8; i++) s = run(s, { type: "TAKE_LIFE" });
    expect(s.lifeOut).toBe(false);
    s = run(s, { type: "TAKE_LIFE" });
    expect(s.lifeOut).toBe(true);
  });
  it("leader attack draws when draw-on-attack is on", () => {
    const s = run(fresh(false), { type: "START_TURN" });
    expect(s.leader.drawOnAttack).toBe(true); // FB01-001 sample has it
    const a = run(s, { type: "LEADER_ATTACK" });
    expect(a.hand).toHaveLength(s.hand.length + 1);
    expect(a.leader.rested).toBe(true);
    expect(applyAction(a, { type: "LEADER_ATTACK" }).error).toBeDefined();
    const off = run(s, { type: "SET_DRAW_ON_ATTACK", on: false }, { type: "LEADER_ATTACK" });
    expect(off.hand).toHaveLength(s.hand.length);
  });
});

describe("combo calculator", () => {
  it("total = base + buff + sum of combo power", () => {
    let s = fresh();
    const plus10 = s.hand.find((c) => s.cards[c.id].comboPower === 10000);
    const plus5 = s.hand.find((c) => s.cards[c.id].comboPower === 5000);
    // force known combo cards into hand from anywhere for determinism
    const all = [...s.hand, ...s.deck, ...s.life];
    const ten = plus10 ?? all.find((c) => s.cards[c.id].comboPower === 10000)!;
    const five = plus5 ?? all.find((c) => s.cards[c.id].comboPower === 5000)!;
    const zoneOf = (uid: string) => (s.hand.some((c) => c.uid === uid) ? "hand" : s.deck.some((c) => c.uid === uid) ? "deck" : "life");
    if (zoneOf(ten.uid) !== "hand") s = run(s, { type: "MOVE", uid: ten.uid, from: zoneOf(ten.uid), to: "hand" });
    if (zoneOf(five.uid) !== "hand") s = run(s, { type: "MOVE", uid: five.uid, from: zoneOf(five.uid), to: "hand" });
    s = run(s, { type: "PLAY_COMBO", uid: ten.uid }, { type: "PLAY_COMBO", uid: five.uid }, { type: "ADD_BUFF", target: "leader", amount: 5000 });
    expect(comboTotal(s)).toBe(15000);
    expect(powerBreakdown(s)).toMatchObject({ target: "leader", base: 15000, buff: 5000, combo: 15000, total: 35000 });

    // focus a battle card
    const bc = s.hand.find((c) => s.cards[c.id].type === "BATTLE") ?? s.hand[0];
    s = run(s, { type: "MOVE", uid: bc.uid, from: "hand", to: "battle" }, { type: "SET_FOCUS", target: bc.uid });
    const pb = powerBreakdown(s);
    expect(pb.target).toBe(bc.uid);
    expect(pb.total).toBe(s.cards[bc.id].power + 15000);
    // KO the focused card → focus falls back to leader
    s = run(s, { type: "MOVE", uid: bc.uid, from: "battle", to: "drop" });
    expect(s.focus).toBe("leader");
    s = run(s, { type: "CLEAR_COMBO" });
    expect(comboTotal(s)).toBe(0);
    expect(s.drop.map((c) => c.uid)).toEqual(expect.arrayContaining([ten.uid, five.uid]));
  });
});

describe("zones & moves", () => {
  it("move to deck top/bottom and recover from drop", () => {
    let s = fresh();
    const c = s.hand[0];
    s = run(s, { type: "MOVE", uid: c.uid, from: "hand", to: "drop" });
    expect(s.drop[0].uid).toBe(c.uid);
    s = run(s, { type: "MOVE", uid: c.uid, from: "drop", to: "deck", position: "bottom" });
    expect(s.deck[s.deck.length - 1].uid).toBe(c.uid);
    s = run(s, { type: "MOVE", uid: c.uid, from: "deck", to: "deck", position: "top" });
    expect(s.deck[0].uid).toBe(c.uid);
    s = run(s, { type: "DRAW" });
    expect(s.hand[s.hand.length - 1].uid).toBe(c.uid);
    expect(total(s)).toBe(50);
  });
  it("invalid move is a no-op with error", () => {
    const s = fresh();
    const r = applyAction(s, { type: "MOVE", uid: "nope", from: "hand", to: "drop" });
    expect(r.state).toBe(s);
    expect(r.error).toBeDefined();
  });
  it("shuffle is deterministic and keeps the set", () => {
    const s = fresh();
    const a = run(s, { type: "SHUFFLE_DECK" });
    const b = run(s, { type: "SHUFFLE_DECK" });
    expect(a.deck).toEqual(b.deck);
    expect(a.rng).not.toBe(s.rng);
    expect(a.deck.map((c) => c.uid).sort()).toEqual(s.deck.map((c) => c.uid).sort());
  });
});

describe("immutability & undo integrity", () => {
  it("never mutates frozen input across a long random game", () => {
    let s = fresh(false, 777);
    const snapshot = JSON.stringify(s);
    const acts: ((st: FWPlayerState) => FWAction)[] = [
      () => ({ type: "START_TURN" }),
      (st) => ({ type: "CHARGE", uid: st.hand[0]?.uid ?? "x", override: true }),
      (st) => ({ type: "PLAY_BATTLE", uid: st.hand[0]?.uid ?? "x" }),
      (st) => ({ type: "PLAY_COMBO", uid: st.hand[0]?.uid ?? "x" }),
      () => ({ type: "TAKE_LIFE" }),
      () => ({ type: "LEADER_ATTACK" }),
      () => ({ type: "CLEAR_COMBO" }),
      () => ({ type: "SHUFFLE_DECK" }),
      () => ({ type: "DRAW" }),
      () => ({ type: "PAY_ENERGY", amount: 1 }),
    ];
    const first = s;
    for (let i = 0; i < 200; i++) {
      const prev = s;
      s = deepFreeze(reduce(s, acts[i % acts.length](s)));
      expect(total(s)).toBe(50);
      if (prev !== s) expect(prev).not.toBe(s);
    }
    expect(JSON.stringify(first)).toBe(snapshot);
  });

  it("undo restores exact previous states; rejected actions are not recorded", () => {
    let h = createHistory(fresh(), FW_RULES.historyLimit);
    const states: FWPlayerState[] = [h.present];
    const actions: FWAction[] = [
      { type: "MULLIGAN" },
      { type: "MULLIGAN" }, // rejected → no history entry
      { type: "START_TURN" },
      { type: "TAKE_LIFE" },
      { type: "AWAKEN" }, // rejected (8 → 7 life)
      { type: "DRAW", count: 2 },
    ];
    for (const a of actions) {
      const before = h;
      h = applyWithHistory(h, reduce, a);
      if (h !== before) states.push(h.present);
    }
    expect(h.past).toHaveLength(4);
    for (let i = states.length - 2; i >= 0; i--) {
      h = undo(h);
      expect(h.present).toBe(states[i]);
    }
  });
});

it("prevents a setup charge and a first-turn attack from bypassing the draw skip", () => {
  const setup = fresh();
  expect(reduce(setup, { type: "CHARGE", uid: setup.hand[0].uid })).toBe(setup);
  expect(reduce(setup, { type: "LEADER_ATTACK" })).toBe(setup);
  const first = run(setup, { type: "START_TURN" });
  expect(reduce(first, { type: "LEADER_ATTACK" })).toBe(first);
  expect(run(first, { type: "START_TURN" }, { type: "LEADER_ATTACK" }).hand).toHaveLength(8);
});

it("uses the leader's power even if the previous focus was a battle card", () => {
  const s = run(fresh(false), { type: "START_TURN" });
  const uid = s.hand[0].uid;
  const attack = run(s, { type: "MOVE", uid, from: "hand", to: "battle" },
    { type: "SET_FOCUS", target: uid }, { type: "ADD_BUFF", target: "leader", amount: 5000 },
    { type: "LEADER_ATTACK" });
  expect(attack.focus).toBe("leader");
  expect(attack.log.at(-2)).toContain((20000).toLocaleString());
});

it("rejects wrong card types and does not push invalid payments or empty clears onto undo", () => {
  const s = run(fresh(), { type: "DRAW", count: 36 });
  const extra = s.hand.find((c) => s.cards[c.id].type === "EXTRA")!;
  const h = createHistory(s);
  for (const a of [
    { type: "PLAY_COMBO", uid: extra.uid }, { type: "PLAY_BATTLE", uid: extra.uid },
    { type: "PLAY_EXTRA", uid: s.hand.find((c) => s.cards[c.id].type === "BATTLE")!.uid },
    { type: "CLEAR_BUFFS" }, { type: "PAY_ENERGY", amount: -1 }, { type: "DRAW", count: 0 },
  ] as FWAction[]) expect(applyWithHistory(h, reduce, a)).toBe(h);
});
