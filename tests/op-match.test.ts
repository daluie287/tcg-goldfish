import { describe, expect, it } from "vitest";
import { applyMatchAction, createMatch, previewBattle, reduceMatch, type OPMatchAction, type OPMatchState } from "@/games/one-piece/match";
import { OP_SAMPLE_DECKS } from "@/games/one-piece/decks";
import { applyWithHistory, createHistory, undo } from "@/core/history";
import { deepFreeze } from "./helpers";

const decks = { P1: OP_SAMPLE_DECKS[0], P2: OP_SAMPLE_DECKS[1] };
const make = (first: "P1" | "P2" = "P1") => deepFreeze(createMatch(decks, { first, seed: 42 }));
const run = (m: OPMatchState, ...as: OPMatchAction[]) => as.reduce((acc, a) => deepFreeze(reduceMatch(acc, a)), m);

describe("two-sided match", () => {
  it("first player selection; life per leader colours", () => {
    const m = make("P2");
    expect(m.players.P2.goingFirst).toBe(true);
    expect(m.players.P1.goingFirst).toBe(false);
    expect(m.active).toBe("P2");
    expect(m.players.P1.life).toHaveLength(5); // Red Zoro
    expect(m.players.P2.life).toHaveLength(4); // Blue/Black Sakazuki
  });
  it("independent RNG streams even with the same deck", () => {
    const same = createMatch({ P1: decks.P1, P2: decks.P1 }, { first: "P1", seed: 42 });
    expect(same.players.P1.hand.map((c) => c.id)).not.toEqual(same.players.P2.hand.map((c) => c.id));
  });
  it("player actions are strictly isolated", () => {
    const m = make();
    const after = run(
      m,
      { type: "PLAYER", player: "P1", action: { type: "TAKE_LIFE", checkTrigger: false } },
      { type: "PLAYER", player: "P1", action: { type: "MULLIGAN" } },
      { type: "PLAYER", player: "P1", action: { type: "DRAW", count: 3 } },
    );
    expect(after.players.P2).toBe(m.players.P2);
    expect(after.players.P1).not.toBe(m.players.P1);
  });
  it("turn order: first player T1 no draw +1 DON, second player T1 draw +2 DON; myTurn flips", () => {
    let m = run(make(), { type: "BEGIN" });
    expect(m.players.P1).toMatchObject({ turn: 1, myTurn: true, donActive: 1 });
    expect(m.players.P1.hand).toHaveLength(5);
    expect(m.players.P2).toMatchObject({ turn: 0, myTurn: false });
    m = run(m, { type: "END_TURN" });
    expect(m.active).toBe("P2");
    expect(m.players.P1.myTurn).toBe(false);
    expect(m.players.P2).toMatchObject({ turn: 1, myTurn: true, donActive: 2 });
    expect(m.players.P2.hand).toHaveLength(6);
    expect(m.round).toBe(1);
    m = run(m, { type: "END_TURN" });
    expect(m.active).toBe("P1");
    expect(m.round).toBe(2);
    expect(m.players.P1).toMatchObject({ turn: 2, donActive: 3 });
    expect(applyMatchAction(m, { type: "BEGIN" }).error).toBeDefined();
  });
  it("the inactive player cannot attach DON!! or attack", () => {
    const m = run(make(), { type: "BEGIN" });
    expect(applyMatchAction(m, { type: "PLAYER", player: "P2", action: { type: "ATTACH_DON", target: "leader" } }).error).toBeDefined();
    expect(applyMatchAction(m, { type: "PLAYER", player: "P2", action: { type: "DECLARE_ATTACK", attacker: "leader" } }).error).toBeDefined();
  });
  it("first player cannot battle on turn 1", () => {
    const m = run(make(), { type: "BEGIN" });
    const r = applyMatchAction(m, { type: "BATTLE", attacker: "leader", defender: "leader", counters: [] });
    expect(r.error).toMatch(/going first/);
    expect(r.state).toBe(m);
  });
  it("BATTLE: DON!! power vs counters from the defender's hand; success deals 1 damage", () => {
    let m = run(make(), { type: "BEGIN" }, { type: "END_TURN" }); // P2's turn 1 (2 DON)
    m = run(m, { type: "PLAYER", player: "P2", action: { type: "ATTACH_DON", target: "leader", count: 2 } });
    const p1 = m.players.P1;
    // force a known P1 hand: Nami (+1000), Otama (+2000)
    m = deepFreeze({ ...m, players: { ...m.players, P1: { ...p1, hand: [{ uid: "h0", id: "OP01-016" }, { uid: "h1", id: "OP01-006" }], life: [{ uid: "L0", id: "OP01-025" }, ...p1.life.slice(1)] } } });
    // 7000 vs 5000 + 1000 → hit
    expect(previewBattle(m, { attacker: "leader", defender: "leader", counters: ["h0"] })).toMatchObject({ attackPower: 7000, defensePower: 6000, success: true, counter: 1000 });
    // 7000 vs 5000 + 3000 → blocked
    expect(previewBattle(m, { attacker: "leader", defender: "leader", counters: ["h0", "h1"] })).toMatchObject({ defensePower: 8000, success: false });
    const hit = run(m, { type: "BATTLE", attacker: "leader", defender: "leader", counters: ["h0"] });
    expect(hit.players.P2.leader.rested).toBe(true);
    expect(hit.players.P1.trash.map((c) => c.uid)).toEqual(["h0"]);
    expect(hit.players.P1.life).toHaveLength(4);
    expect(hit.players.P1.hand.map((c) => c.uid)).toEqual(["h1", "L0"]);
    const blocked = run(m, { type: "BATTLE", attacker: "leader", defender: "leader", counters: ["h0", "h1"] });
    expect(blocked.players.P1.life).toHaveLength(5);
    expect(blocked.players.P1.trash).toHaveLength(2);
    expect(blocked.players.P2.log.at(-1)).toMatch(/blocked/);
  });
  it("defender DON!! do not add power on the attacker's turn", () => {
    let m = run(make("P2"), { type: "BEGIN" }, { type: "PLAYER", player: "P2", action: { type: "ATTACH_DON", target: "leader" } }, { type: "END_TURN" });
    // P1's turn: P2 leader still has 1 DON attached but it is not P2's turn
    expect(m.players.P2.leader.don).toBe(1);
    expect(previewBattle(m, { attacker: "leader", defender: "leader", counters: [] })).toMatchObject({ attackPower: 5000, defensePower: 5000, success: true });
    m = run(m, { type: "BATTLE", attacker: "leader", defender: "leader", counters: [] });
    expect(m.players.P2.life).toHaveLength(3); // 4 life (dual colour) − 1
  });
  it("combined undo restores both players exactly", () => {
    let h = createHistory(make());
    const seq: OPMatchAction[] = [
      { type: "PLAYER", player: "P2", action: { type: "MULLIGAN" } },
      { type: "BEGIN" },
      { type: "PLAYER", player: "P1", action: { type: "ATTACH_DON", target: "leader" } },
      { type: "END_TURN" },
      { type: "BATTLE", attacker: "leader", defender: "leader", counters: [] },
    ];
    const snaps = [h.present];
    for (const a of seq) {
      h = applyWithHistory(h, reduceMatch, a);
      snaps.push(h.present);
    }
    expect(new Set(snaps).size).toBe(snaps.length);
    for (let i = snaps.length - 2; i >= 0; i--) {
      h = undo(h);
      expect(h.present).toBe(snaps[i]);
    }
  });
  it("rejected player action leaves the match reference unchanged", () => {
    const m = make();
    expect(reduceMatch(m, { type: "PLAYER", player: "P1", action: { type: "RESOLVE_TRIGGER", choice: "hand" } })).toBe(m);
  });
});
