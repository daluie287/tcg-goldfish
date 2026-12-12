import { describe, expect, it } from "vitest";
import { memoryStore, safeJsonParse } from "@/core/storage";
import { FW_SAMPLE_DECKS } from "@/games/fusion-world/decks";
import { OP_SAMPLE_DECKS } from "@/games/one-piece/decks";
import * as fw from "@/games/fusion-world/storage";
import * as op from "@/games/one-piece/storage";
import * as fwMatch from "@/games/fusion-world/match";
import * as opMatch from "@/games/one-piece/match";

const opts = { first: "P2", seed: 123 } as const;
const fwDeck = FW_SAMPLE_DECKS[0];
const opDeck = OP_SAMPLE_DECKS[0];
const games = [
  { id: "FW", ...fw, deck: fwDeck, key: fw.FW_KEYS.decks,
    match: fwMatch.reduceMatch(fwMatch.createMatch({ P1: fwDeck, P2: fwDeck }, opts), { type: "BEGIN" }) },
  { id: "OP", ...op, deck: opDeck, key: op.OP_KEYS.decks,
    match: opMatch.reduceMatch(opMatch.createMatch({ P1: opDeck, P2: opDeck }, opts), { type: "BEGIN" }) },
];

describe.each(games)("$id persisted data", ({ deck, key, match, loadSavedDecks, isSavedSolo, isSavedVersus }) => {
  const state = match.players.P2;
  const solo = { version: 1, state, deckId: deck.id, goingFirst: true };
  const versus = { version: 1, state: match, first: opts.first, deckIds: { P1: deck.id, P2: deck.id } };

  it("round-trips solo and match saves, including the second seat going first", () => {
    expect(isSavedSolo(JSON.parse(JSON.stringify(solo)))).toBe(true);
    expect(isSavedVersus(JSON.parse(JSON.stringify(versus)))).toBe(true);
  });

  it("rejects damaged nested saves, duplicate instances, missing definitions and invalid metadata", () => {
    for (const patch of [
      { leader: null }, { deck: null }, { hand: [null] }, { life: [state.hand[0]] }, { log: [{}] },
      { cards: {} }, { cards: { ...state.cards, [deck.leader]: { ...state.cards[deck.leader], cost: 0.5 } } },
      { rng: -1 }, { turn: -1 }, { goingFirst: false },
    ]) {
      const broken = { ...state, ...patch };
      expect(isSavedSolo({ ...solo, state: broken })).toBe(false);
      expect(isSavedVersus({ ...versus, state: { ...match, players: { ...match.players, P2: broken } } })).toBe(false);
    }
    for (const patch of [{ active: "P3" }, { active: "P1" }, { round: 4 }, { players: {} }]) {
      expect(isSavedVersus({ ...versus, state: { ...match, ...patch } })).toBe(false);
    }
    expect(isSavedVersus({ ...versus, deckIds: null })).toBe(false);
  });

  it("salvages valid sibling decks and rejects dangerous expansion counts and malformed custom cards", () => {
    const invalid = [1.5, -1, 0, 1e12].map((count) => ({ ...deck, main: [{ ...deck.main[0], count }] }));
    const store = memoryStore({ [key]: JSON.stringify([...invalid, { ...deck, customCards: { invalid: null } }, deck]) });
    expect(loadSavedDecks(store)).toEqual([deck]);
  });
});

it("falls back on invalid DON!! totals, missing colors, malformed trigger cards and stale FW focus", () => {
  const opState = games[1].match.players.P2;
  const fallback = null;
  for (const patch of [{ donDeck: 10 }, { pendingTrigger: {} }, { characters: [null] },
    { cards: { ...opState.cards, [opDeck.leader]: { ...opState.cards[opDeck.leader], colors: null } } }]) {
    const raw = JSON.stringify({ version: 1, deckId: opDeck.id, goingFirst: true, state: { ...opState, ...patch } });
    expect(safeJsonParse(raw, fallback, op.isSavedSolo)).toBeNull();
  }
  const fwState = games[0].match.players.P2;
  expect(fw.isSavedSolo({ version: 1, deckId: fwDeck.id, goingFirst: true, state: { ...fwState, focus: "missing" } })).toBe(false);
});
