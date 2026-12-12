/**
 * One Piece Card Game single-player engine. PURE & IMMUTABLE: every action
 * returns a new state object (or the *same* reference plus an `error` when
 * rejected, which history uses to skip no-ops). All randomness flows through
 * `state.rng`.
 *
 * DON!! cards are identical, so they are modelled as counts: `donDeck`,
 * `donActive`, `donRested` (cost area) and a `don` count on the leader and
 * each character (attached).
 */
import { shuffle } from "@/core/rng";
import { expandEntries, removeByUid, takeTop, type CardInstance } from "@/core/zones";
import { counterValue, deckCardMap, leaderLife, placeholderCard } from "./card-db";
import { OP_RULES } from "./rules";
import type {
  ActionResult,
  OPAction,
  OPCard,
  OPCharacter,
  OPDeck,
  OPPlayerState,
  OPTarget,
  OPZone,
  TriggerChoice,
} from "./types";

export interface CreateOptions {
  seed: number;
  goingFirst: boolean;
}

const plain = (c: CardInstance): CardInstance => ({ uid: c.uid, id: c.id });

export function createInitialState(deck: OPDeck, opts: CreateOptions): OPPlayerState {
  const cards = deckCardMap(deck);
  const instances = expandEntries(
    deck.main.map((e) => ({ id: e.number, count: e.count })),
    "c",
  );
  const [shuffled, rng] = shuffle(instances, opts.seed >>> 0);
  const [hand, afterHand] = takeTop(shuffled, OP_RULES.openingHand);
  const lifeCount = leaderLife(cards[deck.leader]);
  const [life, rest] = takeTop(afterHand, lifeCount);
  return {
    version: 1,
    deckName: deck.name,
    cards,
    leader: { id: deck.leader, rested: false, buff: 0, don: 0 },
    characters: [],
    stage: null,
    deck: rest,
    hand,
    life,
    trash: [],
    donDeck: OP_RULES.donDeckSize,
    donActive: 0,
    donRested: 0,
    turn: 0,
    myTurn: false,
    goingFirst: opts.goingFirst,
    mulliganUsed: false,
    pendingTrigger: null,
    rng,
    deckedOut: false,
    lifeOut: false,
    log: [
      `Setup: ${deck.name} — drew ${hand.length}, ${life.length} life, ${OP_RULES.donDeckSize} DON!! in DON!! deck. ${opts.goingFirst ? "Going 1st" : "Going 2nd"}.`,
    ],
  };
}

// ── selectors ─────────────────────────────────────────────────────────────
export function cardOf(s: OPPlayerState, id: string): OPCard {
  return s.cards[id] ?? placeholderCard(id);
}

export function leaderCard(s: OPPlayerState): OPCard {
  return cardOf(s, s.leader.id);
}

export function canMulligan(s: OPPlayerState): boolean {
  return s.turn === 0 && !s.mulliganUsed;
}

/** Total DON!! on the field (cost area + attached). */
export function donOnField(s: OPPlayerState): number {
  return s.donActive + s.donRested + s.leader.don + s.characters.reduce((n, c) => n + c.don, 0);
}

/** DON!! the player gains in the DON!! Phase of their `turn`. */
export function donForTurn(turn: number, goingFirst: boolean): number {
  return goingFirst && turn === 1 ? OP_RULES.donFirstTurnFirstPlayer : OP_RULES.donPerTurn;
}

/** True during the first player's turn 1 (no attacks allowed). */
export function isFirstPlayerTurnOne(s: OPPlayerState): boolean {
  return s.goingFirst && s.turn === 1;
}

export interface PowerBreakdown {
  target: OPTarget;
  name: string;
  base: number;
  don: number;
  /** don × 1000 when it is the owner's turn, else 0. */
  donBonus: number;
  buff: number;
  total: number;
}

/**
 * Live power of the leader or a character. Attached DON!! only add power during
 * the owner's turn (`ownersTurn`, default `s.myTurn`). Returns undefined for an
 * unknown character uid.
 */
export function powerOf(s: OPPlayerState, target: OPTarget, ownersTurn: boolean = s.myTurn): PowerBreakdown | undefined {
  let base: number;
  let don: number;
  let buff: number;
  let name: string;
  if (target === "leader") {
    const c = leaderCard(s);
    base = c.power;
    don = s.leader.don;
    buff = s.leader.buff;
    name = c.name;
  } else {
    const ch = s.characters.find((c) => c.uid === target);
    if (!ch) return undefined;
    const c = cardOf(s, ch.id);
    base = c.power;
    don = ch.don;
    buff = ch.buff;
    name = c.name;
  }
  const donBonus = ownersTurn ? don * OP_RULES.donPower : 0;
  return { target, name, base, don, donBonus, buff, total: base + donBonus + buff };
}

/** Sum of counter values for the given hand uids (unknown/non-hand uids count 0). */
export function counterTotal(s: OPPlayerState, uids: readonly string[]): number {
  return [...new Set(uids)].reduce((n, uid) => {
    const inst = s.hand.find((c) => c.uid === uid);
    return inst ? n + counterValue(cardOf(s, inst.id)) : n;
  }, 0);
}

/** DON!! cost of the counter Events among the given hand uids. */
export function counterEventCost(s: OPPlayerState, uids: readonly string[]): number {
  return [...new Set(uids)].reduce((n, uid) => {
    const inst = s.hand.find((c) => c.uid === uid);
    const c = inst && cardOf(s, inst.id);
    return c && c.type === "EVENT" ? n + c.cost : n;
  }, 0);
}

export interface BattleOutcome {
  attackPower: number;
  defensePower: number;
  /** Attack succeeds when attacker power ≥ defender power. */
  success: boolean;
  /** Extra defender power needed to stop the attack (0 when it already fails). */
  needed: number;
}

export function battleOutcome(attackPower: number, defensePower: number): BattleOutcome {
  const success = attackPower >= defensePower;
  // Power moves in 1000 steps, so the defender needs to exceed the attacker by one step.
  return { attackPower, defensePower, success, needed: success ? (Math.floor((attackPower - defensePower) / 1000) + 1) * 1000 : 0 };
}

/** Why `attacker` cannot attack right now, or null if it can. */
export function attackBlockReason(s: OPPlayerState, attacker: OPTarget, force = false): string | null {
  if (s.turn === 0) return "Start your turn first.";
  if (!s.myTurn) return "You can only attack during your own turn.";
  if (isFirstPlayerTurnOne(s)) return "The player going first cannot attack on their first turn.";
  if (attacker === "leader") return s.leader.rested ? "Leader is already rested." : null;
  const ch = s.characters.find((c) => c.uid === attacker);
  if (!ch) return "Attacker not found.";
  if (ch.rested) return `${cardOf(s, ch.id).name} is already rested.`;
  if (!force && ch.playedTurn === s.turn && !cardOf(s, ch.id).rush) {
    return `${cardOf(s, ch.id).name} was played this turn and has no [Rush].`;
  }
  return null;
}

// ── helpers ───────────────────────────────────────────────────────────────
function withLog(s: OPPlayerState, msg: string): OPPlayerState {
  const log = [...s.log, msg];
  return { ...s, log: log.length > OP_RULES.logLimit ? log.slice(log.length - OP_RULES.logLimit) : log };
}

const ok = (state: OPPlayerState): ActionResult => ({ state });
const fail = (state: OPPlayerState, error: string): ActionResult => ({ state, error });
const name = (s: OPPlayerState, c: CardInstance) => cardOf(s, c.id).name;

function drawN(s: OPPlayerState, n: number, reason = "Draw"): OPPlayerState {
  if (n <= 0) return s;
  const [drawn, deck] = takeTop(s.deck, n);
  const next: OPPlayerState = { ...s, deck, hand: [...s.hand, ...drawn] };
  if (drawn.length < n) return withLog({ ...next, deckedOut: true }, `${reason}: deck is empty — you lose (deck out).`);
  return withLog(next, `${reason}: ${drawn.map((c) => name(s, c)).join(", ")}`);
}

/** Rest `amount` active DON!! from the cost area. */
function payDon(s: OPPlayerState, amount: number): ActionResult {
  if (amount <= 0) return ok(s);
  if (s.donActive < amount) return fail(s, `Not enough active DON!! (need ${amount}, have ${s.donActive}).`);
  return ok({ ...s, donActive: s.donActive - amount, donRested: s.donRested + amount });
}

function removeFrom(s: OPPlayerState, zone: OPZone, uid: string): [CardInstance | undefined, OPPlayerState] {
  if (zone === "characters") {
    const [ch, rest] = removeByUid(s.characters, uid);
    if (!ch) return [undefined, s];
    // Attached DON!! return to the cost area rested when the card leaves the field.
    return [plain(ch), { ...s, characters: rest, donRested: s.donRested + ch.don }];
  }
  if (zone === "stage") {
    if (!s.stage || s.stage.uid !== uid) return [undefined, s];
    return [plain(s.stage), { ...s, stage: null }];
  }
  const [card, rest] = removeByUid(s[zone], uid);
  if (!card) return [undefined, s];
  return [plain(card), { ...s, [zone]: rest }];
}

function addTo(s: OPPlayerState, zone: OPZone, card: CardInstance, position: "top" | "bottom"): ActionResult {
  const c = plain(card);
  if (zone === "characters") {
    if (s.characters.length >= OP_RULES.maxCharacters) {
      return fail(s, `Character area is full (${OP_RULES.maxCharacters}). Trash a character first.`);
    }
    const ch: OPCharacter = { ...c, rested: false, buff: 0, don: 0, playedTurn: s.turn };
    return ok({ ...s, characters: [...s.characters, ch] });
  }
  if (zone === "stage") {
    const trash = s.stage ? [...s.trash, plain(s.stage)] : s.trash;
    return ok({ ...s, trash, stage: { ...c, rested: false } });
  }
  const list = s[zone];
  // deck & life: index 0 is the top. Other zones: append.
  const atFront = (zone === "deck" || zone === "life") && position === "top";
  return ok({ ...s, [zone]: atFront ? [c, ...list] : [...list, c] });
}

function moveCard(s: OPPlayerState, uid: string, from: OPZone, to: OPZone, position: "top" | "bottom" = "top"): ActionResult {
  const [card, removed] = removeFrom(s, from, uid);
  if (!card) return fail(s, `Card not found in ${from}.`);
  const added = addTo(removed, to, card, position);
  if (added.error) return fail(s, added.error);
  return ok(withLog(added.state, `Moved ${name(s, card)}: ${from} → ${to}${to === "deck" ? ` (${position})` : ""}`));
}

function mapTarget(s: OPPlayerState, target: OPTarget, fn: (x: { rested: boolean; buff: number; don: number }) => { rested: boolean; buff: number; don: number }): OPPlayerState | undefined {
  if (target === "leader") return { ...s, leader: { ...s.leader, ...fn(s.leader) } };
  if (!s.characters.some((c) => c.uid === target)) return undefined;
  return { ...s, characters: s.characters.map((c) => (c.uid === target ? { ...c, ...fn(c) } : c)) };
}

function targetName(s: OPPlayerState, target: OPTarget): string {
  if (target === "leader") return `Leader ${leaderCard(s).name}`;
  const ch = s.characters.find((c) => c.uid === target);
  return ch ? name(s, ch) : "?";
}

function resolveTrigger(s: OPPlayerState, choice: TriggerChoice, replaceUid?: string): ActionResult {
  const t = s.pendingTrigger;
  if (!t) return fail(s, "No trigger to resolve.");
  const c = cardOf(s, t.id);
  const cleared: OPPlayerState = { ...s, pendingTrigger: null };
  switch (choice) {
    case "hand":
      return ok(withLog({ ...cleared, hand: [...s.hand, plain(t)] }, `Trigger declined: ${c.name} added to hand.`));
    case "trash":
      return ok(withLog({ ...cleared, trash: [...s.trash, plain(t)] }, `Trigger activated: ${c.name} → trash. Resolve: ${c.trigger ?? "(no text)"}`));
    case "play": {
      if (c.type !== "CHARACTER" && c.type !== "STAGE") return fail(s, "Only Characters or Stages can be played from a trigger.");
      let next = cleared;
      if (c.type === "CHARACTER" && s.characters.length >= OP_RULES.maxCharacters && replaceUid) {
        const removed = moveCard(cleared, replaceUid, "characters", "trash");
        if (removed.error) return fail(s, removed.error);
        next = removed.state;
      }
      const r = addTo(next, c.type === "CHARACTER" ? "characters" : "stage", t, "top");
      if (r.error) return fail(s, r.error);
      return ok(withLog(r.state, `Trigger activated: played ${c.name} from Life.`));
    }
  }
}

// ── reducer ───────────────────────────────────────────────────────────────
export function applyAction(s: OPPlayerState, a: OPAction): ActionResult {
  if ("count" in a && a.count !== undefined && (!Number.isSafeInteger(a.count) || a.count <= 0)) {
    return fail(s, "Count must be a positive whole number.");
  }
  if (a.type === "ADD_BUFF") {
    if (!Number.isSafeInteger(a.amount)) return fail(s, "Invalid buff.");
    if (a.amount === 0) return ok(s);
  }
  switch (a.type) {
    case "DRAW":
      return ok(drawN(s, a.count ?? 1));

    case "MULLIGAN": {
      if (s.turn !== 0) return fail(s, "Mulligan is only allowed before your first turn.");
      if (s.mulliganUsed) return fail(s, "You already used your mulligan.");
      const [shuffled, rng] = shuffle([...s.deck, ...s.hand], s.rng);
      const [hand, deck] = takeTop(shuffled, OP_RULES.openingHand);
      return ok(withLog({ ...s, hand, deck, rng, mulliganUsed: true }, `Mulligan: shuffled hand back, drew ${hand.length}.`));
    }

    case "START_TURN": {
      if (s.pendingTrigger) return fail(s, "Resolve the revealed trigger first.");
      const turn = s.turn + 1;
      // Refresh Phase: return attached DON!!, set everything active, clear temporary buffs.
      const attached = s.leader.don + s.characters.reduce((n, c) => n + c.don, 0);
      let next: OPPlayerState = {
        ...s,
        turn,
        myTurn: true,
        leader: { ...s.leader, rested: false, buff: 0, don: 0 },
        characters: s.characters.map((c) => ({ ...c, rested: false, buff: 0, don: 0 })),
        stage: s.stage ? { ...s.stage, rested: false } : null,
        donActive: s.donActive + s.donRested + attached,
        donRested: 0,
      };
      next = withLog(next, `── Turn ${turn} ── Refresh: all active${attached ? `, ${attached} attached DON!! returned` : ""}.`);
      // Draw Phase
      next = s.goingFirst && turn === 1 ? withLog(next, "Going first: no draw on turn 1.") : drawN(next, 1, "Draw Phase");
      // DON!! Phase
      const add = Math.min(donForTurn(turn, s.goingFirst), next.donDeck);
      next = { ...next, donDeck: next.donDeck - add, donActive: next.donActive + add };
      next = withLog(next, `DON!! Phase: +${add} DON!! (${next.donActive} active, ${next.donDeck} left in DON!! deck).`);
      if (isFirstPlayerTurnOne(next)) next = withLog(next, "Going first: you cannot attack this turn.");
      return ok(next);
    }

    case "END_TURN": {
      if (s.pendingTrigger) return fail(s, "Resolve the revealed trigger first.");
      if (!s.myTurn) return fail(s, "It is not your turn.");
      return ok(withLog({ ...s, myTurn: false }, `End of turn ${s.turn}.`));
    }

    case "ATTACH_DON": {
      const n = a.count ?? 1;
      if (s.turn === 0) return fail(s, "Start your turn first.");
      if (!s.myTurn) return fail(s, "DON!! can only be attached during your own turn.");
      if (s.donActive < n) return fail(s, `Not enough active DON!! (need ${n}, have ${s.donActive}).`);
      const next = mapTarget(s, a.target, (x) => ({ ...x, don: x.don + n }));
      if (!next) return fail(s, "DON!! target not found.");
      return ok(withLog({ ...next, donActive: s.donActive - n }, `Attached ${n} DON!! to ${targetName(s, a.target)} (+${(n * OP_RULES.donPower).toLocaleString()}).`));
    }

    case "REST_DON": {
      const r = payDon(s, a.count);
      return r.error ? r : ok(withLog(r.state, `Rested ${a.count} DON!!.`));
    }

    case "UNREST_DON": {
      const n = a.count;
      if (s.donRested < n) return fail(s, `Only ${s.donRested} rested DON!!.`);
      return ok({ ...s, donRested: s.donRested - n, donActive: s.donActive + n });
    }

    case "ADD_DON": {
      if (s.donDeck === 0) return fail(s, "DON!! deck is empty.");
      const n = Math.min(a.count, s.donDeck);
      const next = a.rested ? { ...s, donRested: s.donRested + n } : { ...s, donActive: s.donActive + n };
      return ok(withLog({ ...next, donDeck: s.donDeck - n }, `Added ${n} DON!! from DON!! deck (${a.rested ? "rested" : "active"}).`));
    }

    case "RETURN_DON": {
      const n = a.count;
      if (s.donActive + s.donRested < n) return fail(s, `Not enough DON!! in the cost area to return ${n}.`);
      const fromActive = Math.min(n, s.donActive);
      return ok(
        withLog(
          { ...s, donActive: s.donActive - fromActive, donRested: s.donRested - (n - fromActive), donDeck: s.donDeck + n },
          `DON!! −${n}: returned to DON!! deck.`,
        ),
      );
    }

    case "PLAY_CARD": {
      const inst = s.hand.find((c) => c.uid === a.uid);
      if (!inst) return fail(s, "Card is not in your hand.");
      const def = cardOf(s, inst.id);
      if (def.type === "LEADER") return fail(s, "Leaders cannot be played from hand.");
      let cur = s;
      if (def.type === "CHARACTER" && s.characters.length >= OP_RULES.maxCharacters) {
        if (!a.replaceUid) return fail(s, `Character area is full (${OP_RULES.maxCharacters}). Choose a character to trash.`);
        const r = moveCard(cur, a.replaceUid, "characters", "trash");
        if (r.error) return fail(s, r.error);
        cur = r.state;
      }
      if (a.pay) {
        const paid = payDon(cur, def.cost);
        if (paid.error) return fail(s, paid.error);
        cur = paid.state;
      }
      const to: OPZone = def.type === "CHARACTER" ? "characters" : def.type === "STAGE" ? "stage" : "trash";
      const r = moveCard(cur, a.uid, "hand", to);
      if (r.error) return fail(s, r.error);
      const verb = def.type === "EVENT" ? "Activated event" : "Played";
      const note = def.type === "EVENT" ? " — resolve its effect manually" : "";
      return ok(withLog({ ...r.state, log: cur.log }, `${verb} ${def.name}${a.pay ? ` (rested ${def.cost} DON!!)` : ""}${note}.`));
    }

    case "DECLARE_ATTACK": {
      const why = attackBlockReason(s, a.attacker, a.force);
      if (why) return fail(s, why);
      const p = powerOf(s, a.attacker)!;
      const next = mapTarget(s, a.attacker, (x) => ({ ...x, rested: true }))!;
      return ok(withLog(next, `${targetName(s, a.attacker)} attacks with ${p.total.toLocaleString()} power.`));
    }

    case "TOGGLE_REST": {
      if (a.target === "stage") {
        if (!s.stage) return fail(s, "No stage in play.");
        return ok({ ...s, stage: { ...s.stage, rested: !s.stage.rested } });
      }
      const next = mapTarget(s, a.target, (x) => ({ ...x, rested: !x.rested }));
      return next ? ok(next) : fail(s, "Card not found.");
    }

    case "ADD_BUFF": {
      const next = mapTarget(s, a.target, (x) => ({ ...x, buff: x.buff + a.amount }));
      return next ? ok(next) : fail(s, "Buff target not found.");
    }

    case "CLEAR_BUFFS":
      if (s.leader.buff === 0 && s.characters.every((c) => c.buff === 0)) return ok(s);
      return ok({ ...s, leader: { ...s.leader, buff: 0 }, characters: s.characters.map((c) => (c.buff ? { ...c, buff: 0 } : c)) });

    case "USE_COUNTERS": {
      const uids = [...new Set(a.uids)];
      if (uids.length === 0) return fail(s, "Select at least one counter card.");
      for (const uid of uids) {
        const inst = s.hand.find((c) => c.uid === uid);
        if (!inst) return fail(s, "Counter card is not in your hand.");
        if (counterValue(cardOf(s, inst.id)) <= 0) return fail(s, `${name(s, inst)} has no counter value.`);
      }
      const total = counterTotal(s, uids);
      let cur = s;
      const cost = counterEventCost(s, uids);
      if ((a.payEvents ?? true) && cost > 0) {
        const paid = payDon(cur, cost);
        if (paid.error) return fail(s, `Counter events: ${paid.error}`);
        cur = paid.state;
      }
      const set = new Set(uids);
      const used = s.hand.filter((c) => set.has(c.uid));
      cur = { ...cur, hand: s.hand.filter((c) => !set.has(c.uid)), trash: [...s.trash, ...used.map(plain)] };
      return ok(withLog(cur, `Counter +${total.toLocaleString()}: ${used.map((c) => name(s, c)).join(", ")} → trash.`));
    }

    case "TAKE_LIFE": {
      if (s.pendingTrigger) return fail(s, "Resolve the revealed trigger first.");
      if (s.life.length === 0) {
        if (s.lifeOut) return fail(s, "No life left.");
        return ok(withLog({ ...s, lifeOut: true }, "Took damage at 0 life — you lose."));
      }
      const [[top], life] = takeTop(s.life, 1);
      const c = cardOf(s, top.id);
      if ((a.checkTrigger ?? true) && c.trigger) {
        return ok(withLog({ ...s, life, pendingTrigger: plain(top) }, `Took 1 damage: revealed ${c.name} [Trigger] (${life.length} life left).`));
      }
      return ok(withLog({ ...s, life, hand: [...s.hand, plain(top)] }, `Took 1 damage: life → hand (${life.length} life left).`));
    }

    case "RESOLVE_TRIGGER":
      return resolveTrigger(s, a.choice, a.replaceUid);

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
export function reduce(s: OPPlayerState, a: OPAction): OPPlayerState {
  return applyAction(s, a).state;
}
