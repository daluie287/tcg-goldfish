/**
 * Fusion World single-player engine. PURE & IMMUTABLE: every action returns a
 * new state object (or the *same* reference when rejected, which history uses
 * to skip no-ops). All randomness flows through `state.rng`.
 */
import { shuffle } from "@/core/rng";
import { expandEntries, removeByUid, takeTop, type CardInstance } from "@/core/zones";
import { deckCardMap, placeholderCard } from "./card-db";
import { FW_RULES } from "./rules";
import type {
  ActionResult,
  FWAction,
  FWBattle,
  FWCard,
  FWDeck,
  FWEnergy,
  FWPlayerState,
  FocusTarget,
  ZoneName,
} from "./types";

export interface CreateOptions {
  seed: number;
  goingFirst: boolean;
}

const plain = (c: CardInstance): CardInstance => ({ uid: c.uid, id: c.id });

export function createInitialState(deck: FWDeck, opts: CreateOptions): FWPlayerState {
  const cards = deckCardMap(deck);
  const instances = expandEntries(
    deck.main.map((e) => ({ id: e.number, count: e.count })),
    "c",
  );
  const [shuffled, rng] = shuffle(instances, opts.seed >>> 0);
  const [hand, afterHand] = takeTop(shuffled, FW_RULES.openingHand);
  const [life, rest] = takeTop(afterHand, FW_RULES.lifeCount);
  const leaderCard = cards[deck.leader];
  return {
    version: 1,
    deckName: deck.name,
    cards,
    leader: {
      id: deck.leader,
      awakened: false,
      rested: false,
      buff: 0,
      drawOnAttack: Boolean(leaderCard?.drawOnAttack),
    },
    deck: rest,
    hand,
    life,
    energy: [],
    battle: [],
    combo: [],
    drop: [],
    turn: 0,
    goingFirst: opts.goingFirst,
    mulliganUsed: false,
    chargedThisTurn: false,
    energyMarker: opts.goingFirst ? "none" : "available",
    focus: "leader",
    rng,
    deckedOut: false,
    lifeOut: false,
    log: [`Setup: ${deck.name} — drew ${hand.length}, ${life.length} life. ${opts.goingFirst ? "Going 1st" : "Going 2nd (+1 energy marker)"}.`],
  };
}

// ── selectors ─────────────────────────────────────────────────────────────
export function cardOf(s: FWPlayerState, id: string): FWCard {
  return s.cards[id] ?? placeholderCard(id);
}

export function activeEnergy(s: FWPlayerState): number {
  return s.energy.filter((e) => !e.rested).length;
}

export function availableEnergy(s: FWPlayerState): number {
  return activeEnergy(s) + (s.energyMarker === "available" ? 1 : 0);
}

export function canMulligan(s: FWPlayerState): boolean {
  return s.turn === 0 && !s.mulliganUsed;
}

export function canAwaken(s: FWPlayerState): boolean {
  return !s.leader.awakened && s.life.length <= FW_RULES.awakenLifeThreshold;
}

export function leaderCard(s: FWPlayerState): FWCard {
  return cardOf(s, s.leader.id);
}

export function leaderName(s: FWPlayerState): string {
  const c = leaderCard(s);
  return s.leader.awakened ? (c.awakenedName ?? `${c.name} (Awakened)`) : c.name;
}

export function leaderBasePower(s: FWPlayerState): number {
  const c = leaderCard(s);
  return s.leader.awakened ? (c.awakenedPower ?? c.power) : c.power;
}

export function comboTotal(s: FWPlayerState): number {
  return s.combo.reduce((n, c) => n + cardOf(s, c.id).comboPower, 0);
}

export interface PowerBreakdown {
  target: FocusTarget;
  name: string;
  base: number;
  buff: number;
  combo: number;
  total: number;
}

/** Live total attack/defence power for the focused card. */
export function powerBreakdown(s: FWPlayerState): PowerBreakdown {
  const combo = comboTotal(s);
  if (s.focus !== "leader") {
    const b = s.battle.find((x) => x.uid === s.focus);
    if (b) {
      const base = cardOf(s, b.id).power;
      return { target: b.uid, name: cardOf(s, b.id).name, base, buff: b.buff, combo, total: base + b.buff + combo };
    }
  }
  const base = leaderBasePower(s);
  return { target: "leader", name: leaderName(s), base, buff: s.leader.buff, combo, total: base + s.leader.buff + combo };
}

// ── helpers ───────────────────────────────────────────────────────────────
function withLog(s: FWPlayerState, msg: string): FWPlayerState {
  const log = [...s.log, msg];
  return { ...s, log: log.length > FW_RULES.logLimit ? log.slice(log.length - FW_RULES.logLimit) : log };
}

const ok = (state: FWPlayerState): ActionResult => ({ state });
const fail = (state: FWPlayerState, error: string): ActionResult => ({ state, error });

function drawN(s: FWPlayerState, n: number, reason = "Draw"): FWPlayerState {
  if (n <= 0) return s;
  const [drawn, deck] = takeTop(s.deck, n);
  let next: FWPlayerState = { ...s, deck, hand: [...s.hand, ...drawn] };
  if (drawn.length < n) {
    next = withLog({ ...next, deckedOut: true }, `${reason}: deck is empty — you lose (deck out).`);
  } else {
    next = withLog(next, `${reason}: ${drawn.map((c) => cardOf(s, c.id).name).join(", ")}`);
  }
  return next;
}

/** Rest `amount` active energy, using the energy marker as a last resort. */
function payEnergy(s: FWPlayerState, amount: number): ActionResult {
  if (amount <= 0) return ok(s);
  const active = activeEnergy(s);
  if (availableEnergy(s) < amount) {
    return fail(s, `Not enough energy (need ${amount}, have ${active}${s.energyMarker === "available" ? " + marker" : ""}).`);
  }
  let toRest = Math.min(amount, active);
  const energy = s.energy.map((e) => {
    if (!e.rested && toRest > 0) {
      toRest--;
      return { ...e, rested: true };
    }
    return e;
  });
  const usesMarker = amount > active;
  return ok({ ...s, energy, energyMarker: usesMarker ? "used" : s.energyMarker });
}

function removeFromZone(s: FWPlayerState, zone: ZoneName, uid: string): [CardInstance | undefined, FWPlayerState] {
  const [card, rest] = removeByUid(s[zone] as CardInstance[], uid);
  if (!card) return [undefined, s];
  let next = { ...s, [zone]: rest } as FWPlayerState;
  if (zone === "battle" && s.focus === uid) next = { ...next, focus: "leader" };
  return [plain(card), next];
}

function addToZone(s: FWPlayerState, zone: ZoneName, card: CardInstance, position: "top" | "bottom"): FWPlayerState {
  const c = plain(card);
  switch (zone) {
    case "energy": {
      const e: FWEnergy = { ...c, rested: false };
      return { ...s, energy: [...s.energy, e] };
    }
    case "battle": {
      const b: FWBattle = { ...c, rested: false, buff: 0 };
      return { ...s, battle: [...s.battle, b] };
    }
    default: {
      const list = s[zone] as CardInstance[];
      // deck & life: index 0 is the top. Other zones: append by default.
      const atFront = (zone === "deck" || zone === "life") && position === "top";
      return { ...s, [zone]: atFront ? [c, ...list] : [...list, c] } as FWPlayerState;
    }
  }
}

function moveCard(s: FWPlayerState, uid: string, from: ZoneName, to: ZoneName, position: "top" | "bottom" = "top"): ActionResult {
  const [card, removed] = removeFromZone(s, from, uid);
  if (!card) return fail(s, `Card not found in ${from}.`);
  const next = addToZone(removed, to, card, position);
  return ok(withLog(next, `Moved ${cardOf(s, card.id).name}: ${from} → ${to}${to === "deck" ? ` (${position})` : ""}`));
}

// ── reducer ───────────────────────────────────────────────────────────────
export function applyAction(s: FWPlayerState, a: FWAction): ActionResult {
  if ("count" in a && a.count !== undefined && (!Number.isSafeInteger(a.count) || a.count <= 0)) {
    return fail(s, "Count must be a positive whole number.");
  }
  if (a.type === "ADD_BUFF") {
    if (!Number.isSafeInteger(a.amount)) return fail(s, "Invalid buff.");
    if (a.amount === 0) return ok(s);
  }
  switch (a.type) {
    case "DRAW": {
      const n = a.count ?? 1;
      return ok(drawN(s, n));
    }

    case "MULLIGAN": {
      if (s.turn !== 0) return fail(s, "Mulligan is only allowed before your first turn.");
      if (s.mulliganUsed) return fail(s, "You already used your mulligan.");
      const [shuffled, rng] = shuffle([...s.deck, ...s.hand], s.rng);
      const [hand, deck] = takeTop(shuffled, FW_RULES.openingHand);
      return ok(withLog({ ...s, hand, deck, rng, mulliganUsed: true }, `Mulligan: shuffled hand back, drew ${hand.length}.`));
    }

    case "START_TURN": {
      const turn = s.turn + 1;
      let next: FWPlayerState = {
        ...s,
        turn,
        chargedThisTurn: false,
        leader: { ...s.leader, rested: false, buff: 0 },
        energy: s.energy.map((e) => (e.rested ? { ...e, rested: false } : e)),
        battle: s.battle.map((b) => (b.rested || b.buff ? { ...b, rested: false, buff: 0 } : b)),
        combo: [],
        drop: [...s.drop, ...s.combo],
      };
      next = withLog(next, `── Turn ${turn} ── untapped all.`);
      if (s.goingFirst && turn === 1) {
        next = withLog(next, "Going first: no draw on turn 1.");
      } else {
        next = drawN(next, 1, "Turn draw");
      }
      return ok(next);
    }

    case "CHARGE": {
      if (s.turn === 0) return fail(s, "Start your turn before charging.");
      if (!s.hand.some((c) => c.uid === a.uid)) return fail(s, "Card is not in your hand.");
      if (s.chargedThisTurn && !a.override) return fail(s, "Already charged this turn (use override to charge again).");
      const r = moveCard(s, a.uid, "hand", "energy");
      if (r.error) return r;
      return ok({ ...r.state, chargedThisTurn: true });
    }

    case "TOGGLE_ENERGY": {
      if (!s.energy.some((e) => e.uid === a.uid)) return fail(s, "Energy card not found.");
      return ok({ ...s, energy: s.energy.map((e) => (e.uid === a.uid ? { ...e, rested: !e.rested } : e)) });
    }

    case "PAY_ENERGY": {
      if (!Number.isSafeInteger(a.amount) || a.amount <= 0) return fail(s, "Payment must be a positive whole number.");
      const r = payEnergy(s, a.amount);
      return r.error ? r : ok(withLog(r.state, `Paid ${a.amount} energy.`));
    }

    case "USE_ENERGY_MARKER": {
      if (s.energyMarker !== "available") return fail(s, "No energy marker available.");
      return ok(withLog({ ...s, energyMarker: "used" }, "Used energy marker (+1 energy this payment)."));
    }

    case "TAKE_LIFE": {
      if (s.life.length === 0) {
        if (s.lifeOut) return fail(s, "No life left.");
        return ok(withLog({ ...s, lifeOut: true }, "Took damage at 0 life — you lose."));
      }
      const [top, life] = takeTop(s.life, 1);
      return ok(withLog({ ...s, life, hand: [...s.hand, ...top] }, `Took 1 damage: life → hand (${life.length} life left).`));
    }

    case "AWAKEN": {
      if (s.leader.awakened) return fail(s, "Leader is already awakened.");
      if (s.life.length > FW_RULES.awakenLifeThreshold) {
        return fail(s, `Awaken requires ${FW_RULES.awakenLifeThreshold} or fewer life (you have ${s.life.length}).`);
      }
      const next = { ...s, leader: { ...s.leader, awakened: true } };
      return ok(withLog(next, `Awakened: ${leaderName(next)}.`));
    }

    case "SET_DRAW_ON_ATTACK":
      if (s.leader.drawOnAttack === a.on) return ok(s);
      return ok({ ...s, leader: { ...s.leader, drawOnAttack: a.on } });

    case "LEADER_ATTACK": {
      if (s.turn === 0) return fail(s, "Start your turn before attacking.");
      if (s.goingFirst && s.turn === 1) return fail(s, "The player going first cannot attack on turn 1.");
      if (s.leader.rested) return fail(s, "Leader is already rested.");
      const attacking = { ...s, focus: "leader", leader: { ...s.leader, rested: true } };
      let next = withLog(attacking, `Leader attacks (${powerBreakdown(attacking).total.toLocaleString()} power).`);
      if (s.leader.drawOnAttack) next = drawN(next, 1, "Attack draw");
      return ok(next);
    }

    case "TOGGLE_LEADER_REST":
      return ok({ ...s, leader: { ...s.leader, rested: !s.leader.rested } });

    case "PLAY_BATTLE":
    case "PLAY_EXTRA": {
      const inHand = s.hand.find((c) => c.uid === a.uid);
      if (!inHand) return fail(s, "Card is not in your hand.");
      const def = cardOf(s, inHand.id);
      const expected = a.type === "PLAY_BATTLE" ? "BATTLE" : "EXTRA";
      if (def.type !== expected) return fail(s, `Choose a ${expected} card.`);
      let cur = s;
      if (a.pay) {
        const paid = payEnergy(s, def.cost);
        if (paid.error) return paid;
        cur = paid.state;
      }
      const to: ZoneName = a.type === "PLAY_BATTLE" ? "battle" : "drop";
      const r = moveCard(cur, a.uid, "hand", to);
      if (r.error) return r;
      const verb = a.type === "PLAY_BATTLE" ? "Played" : "Used extra";
      return ok(withLog({ ...r.state, log: cur.log }, `${verb} ${def.name}${a.pay ? ` (paid ${def.cost})` : ""}.`));
    }

    case "TOGGLE_BATTLE_REST": {
      if (!s.battle.some((b) => b.uid === a.uid)) return fail(s, "Battle card not found.");
      return ok({ ...s, battle: s.battle.map((b) => (b.uid === a.uid ? { ...b, rested: !b.rested } : b)) });
    }

    case "PLAY_COMBO": {
      const inst = s.hand.find((c) => c.uid === a.uid);
      if (!inst || cardOf(s, inst.id).type !== "BATTLE") return fail(s, "Choose a Battle card in hand to combo.");
      const r = moveCard(s, a.uid, "hand", "combo");
      if (r.error) return r;
      const c = r.state.combo[r.state.combo.length - 1];
      return ok(withLog({ ...r.state, log: s.log }, `Combo: ${cardOf(s, c.id).name} (+${cardOf(s, c.id).comboPower.toLocaleString()}).`));
    }

    case "CLEAR_COMBO":
      if (s.combo.length === 0) return ok(s);
      return ok(withLog({ ...s, combo: [], drop: [...s.drop, ...s.combo] }, `Combo area cleared (${s.combo.length} to drop).`));

    case "ADD_BUFF": {
      if (a.target === "leader") return ok({ ...s, leader: { ...s.leader, buff: s.leader.buff + a.amount } });
      if (!s.battle.some((b) => b.uid === a.target)) return fail(s, "Buff target not found.");
      return ok({ ...s, battle: s.battle.map((b) => (b.uid === a.target ? { ...b, buff: b.buff + a.amount } : b)) });
    }

    case "CLEAR_BUFFS":
      if (s.leader.buff === 0 && s.battle.every((c) => c.buff === 0)) return ok(s);
      return ok({
        ...s,
        leader: { ...s.leader, buff: 0 },
        battle: s.battle.map((b) => (b.buff ? { ...b, buff: 0 } : b)),
      });

    case "SET_FOCUS": {
      if (a.target === s.focus) return ok(s);
      if (a.target !== "leader" && !s.battle.some((b) => b.uid === a.target)) return fail(s, "Focus target not found.");
      return ok({ ...s, focus: a.target });
    }

    case "MOVE":
      if (a.from === a.to && a.from !== "deck") return fail(s, "Source and destination are the same.");
      return moveCard(s, a.uid, a.from, a.to, a.position ?? "top");

    case "SHUFFLE_DECK": {
      const [deck, rng] = shuffle(s.deck, s.rng);
      return ok(withLog({ ...s, deck, rng }, "Shuffled deck."));
    }

    default: {
      const never: never = a;
      return fail(s, `Unknown action ${(never as { type: string }).type}`);
    }
  }
}

/** Reducer form: rejected actions return the same reference. */
export function reduce(s: FWPlayerState, a: FWAction): FWPlayerState {
  return applyAction(s, a).state;
}
