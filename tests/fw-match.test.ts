import { describe, expect, it } from "vitest";
import { applyMatchAction, createMatch, reduceMatch, type FWMatchAction, type FWMatchState } from "@/games/fusion-world/match";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";
import { applyWithHistory, createHistory, undo } from "@/core/history";
import { deepFreeze } from "./helpers";

const decks = { P1: FW_SAMPLE_DECKS[0], P2: FW_SAMPLE_DECKS[1] };
const make = (first: "P1" | "P2" = "P1") => deepFreeze(createMatch(decks, { first, seed: 42 }));
const run = (m: FWMatchState, ...as: FWMatchAction[]) => as.reduce((acc, a) => deepFreeze(reduceMatch(acc, a)), m);

describe("two-sided match", () => {
  it("first player selection sets goingFirst and energy marker", () => {
    const m = make("P2");
    expect(m.players.P2.goingFirst).toBe(true);
    expect(m.players.P1.goingFirst).toBe(false);
    expect(m.players.P1.energyMarker).toBe("available");
    expect(m.players.P2.energyMarker).toBe("none");
    expect(m.active).toBe("P2");
  });
  it("independent decks and RNG streams", () => {
    const m = make();
    expect(m.players.P1.deckName).not.toBe(m.players.P2.deckName);
    const same = createMatch({ P1: decks.P1, P2: decks.P1 }, { first: "P1", seed: 42 });
    expect(same.players.P1.hand.map((c) => c.id)).not.toEqual(same.players.P2.hand.map((c) => c.id));
  });
  it("player actions are strictly isolated", () => {
    const m = make();
    const after = run(
      m,
      { type: "PLAYER", player: "P1", action: { type: "TAKE_LIFE" } },
      { type: "PLAYER", player: "P1", action: { type: "MULLIGAN" } },
      { type: "PLAYER", player: "P1", action: { type: "DRAW", count: 3 } },
    );
    expect(after.players.P2).toBe(m.players.P2);
    expect(after.players.P1).not.toBe(m.players.P1);
  });
  it("turn order: BEGIN then END_TURN alternates; first player skips draw", () => {
    let m = run(make(), { type: "BEGIN" });
    expect(m.started).toBe(true);
    expect(m.players.P1.turn).toBe(1);
    expect(m.players.P1.hand).toHaveLength(6);
    expect(m.players.P2.turn).toBe(0);
    m = run(m, { type: "END_TURN" });
    expect(m.active).toBe("P2");
    expect(m.players.P2.turn).toBe(1);
    expect(m.players.P2.hand).toHaveLength(7);
    expect(m.round).toBe(1);
    m = run(m, { type: "END_TURN" });
    expect(m.active).toBe("P1");
    expect(m.round).toBe(2);
    expect(m.players.P1.hand).toHaveLength(7);
    expect(applyMatchAction(m, { type: "BEGIN" }).error).toBeDefined();
  });
  it("mulligan allowed for both before their first turn", () => {
    let m = run(make(), { type: "BEGIN" });
    const r = applyMatchAction(m, { type: "PLAYER", player: "P2", action: { type: "MULLIGAN" } });
    expect(r.error).toBeUndefined();
    m = r.state;
    expect(m.players.P2.mulliganUsed).toBe(true);
    expect(applyMatchAction(m, { type: "PLAYER", player: "P1", action: { type: "MULLIGAN" } }).error).toBeDefined();
  });
  it("combined undo restores both players exactly", () => {
    let h = createHistory(make());
    const seq: FWMatchAction[] = [
      { type: "PLAYER", player: "P2", action: { type: "MULLIGAN" } },
      { type: "BEGIN" },
      { type: "PLAYER", player: "P1", action: { type: "TAKE_LIFE" } },
      { type: "END_TURN" },
      { type: "PLAYER", player: "P2", action: { type: "TAKE_LIFE" } },
    ];
    const snaps = [h.present];
    for (const a of seq) {
      h = applyWithHistory(h, reduceMatch, a);
      snaps.push(h.present);
    }
    for (let i = snaps.length - 2; i >= 0; i--) {
      h = undo(h);
      expect(h.present).toBe(snaps[i]);
    }
  });
  it("rejected player action leaves match reference unchanged", () => {
    const m = make();
    expect(reduceMatch(m, { type: "PLAYER", player: "P1", action: { type: "AWAKEN" } })).toBe(m);
  });
});

it("rejects nested turn starts and out-of-turn charges and attacks without altering either board", () => {
  const m = run(make(), { type: "BEGIN" }, { type: "END_TURN" }, { type: "END_TURN" });
  for (const action of [
    { type: "START_TURN" }, { type: "LEADER_ATTACK" }, { type: "CHARGE", uid: m.players.P2.hand[0].uid },
  ] as const) {
    const r = applyMatchAction(m, { type: "PLAYER", player: "P2", action });
    expect(r.error).toBeDefined();
    expect(r.state).toBe(m);
  }
});

it("snapshots mutable deck definitions separately for each seat and undo", () => {
  const card = { ...make().players.P1.cards[decks.P1.leader] };
  const deck = { ...decks.P1, customCards: { [card.number]: card } };
  const m = createMatch({ P1: deck, P2: deck }, { first: "P1", seed: 2 });
  card.power = 1;
  expect(m.players.P1.cards[card.number].power).toBe(15000);
  expect(m.players.P2.cards[card.number]).not.toBe(m.players.P1.cards[card.number]);
});
