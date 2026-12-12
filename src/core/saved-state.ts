import type { CardInstance } from "./zones";

export function isCount(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

type CardCheck = (card: Record<string, unknown>) => boolean;

function validCards(cards: unknown, check: CardCheck): cards is Record<string, unknown> {
  return isRecord(cards) && Object.entries(cards).every(([id, c]) =>
    isRecord(c) && c.number === id && typeof c.name === "string" && typeof c.effect === "string" &&
    isCount(c.cost) && isCount(c.power) && (c.placeholder === undefined || typeof c.placeholder === "boolean") && check(c));
}

export function validDeck(v: unknown, check: CardCheck, maxCount: number): boolean {
  return isRecord(v) && typeof v.id === "string" && typeof v.name === "string" && typeof v.leader === "string" &&
    (v.notes === undefined || typeof v.notes === "string") &&
    Array.isArray(v.main) && v.main.every((e) => isRecord(e) && typeof e.number === "string" && e.number.length > 0 &&
      isCount(e.count) && e.count > 0 && e.count <= maxCount) &&
    (v.customCards == null || validCards(v.customCards, check));
}

// Check every zone together so a physical copy cannot appear twice, even
// across different zones. Game-specific field metadata is checked separately.
export function validPlayer(v: unknown, check: CardCheck, zones: unknown[]): boolean {
  if (!isRecord(v) || v.version !== 1 || typeof v.deckName !== "string" ||
      !isCount(v.turn) || !isCount(v.rng) || v.rng > 0xffffffff ||
      ![v.goingFirst, v.mulliganUsed, v.deckedOut, v.lifeOut].every((x) => typeof x === "boolean") ||
      !Array.isArray(v.log) || !v.log.every((line) => typeof line === "string")) return false;
  const cards = v.cards;
  if (!validCards(cards, check) || !isRecord(v.leader) || typeof v.leader.id !== "string" ||
      !Object.hasOwn(cards, v.leader.id) || typeof v.leader.rested !== "boolean" || !Number.isSafeInteger(v.leader.buff)) return false;
  const seen = new Set<string>();
  const validInstance = (c: CardInstance): boolean => {
    if (!c || typeof c.uid !== "string" || !c.uid || seen.has(c.uid) ||
        typeof c.id !== "string" || !Object.hasOwn(cards, c.id)) return false;
    seen.add(c.uid);
    return true;
  };
  return [v.hand, v.deck, v.life, ...zones].every((zone) => Array.isArray(zone) && zone.every(validInstance));
}

type Seat = "P1" | "P2";

export interface SoloSave<S> {
  version: 1;
  deckId: string;
  goingFirst: boolean;
  state: S;
}

export interface MatchSave<M> {
  version: 1;
  deckIds: Record<Seat, string>;
  first: Seat;
  state: M;
}

type Player = { goingFirst: boolean; turn: number; myTurn?: boolean };

export function validSolo(v: unknown, check: (s: unknown) => s is Player): boolean {
  return isRecord(v) && v.version === 1 && typeof v.deckId === "string" &&
    check(v.state) && v.goingFirst === v.state.goingFirst;
}

export function validMatch(v: unknown, check: (s: unknown) => s is Player): boolean {
  if (!isRecord(v) || v.version !== 1 || !isRecord(v.deckIds) ||
      typeof v.deckIds.P1 !== "string" || typeof v.deckIds.P2 !== "string") return false;
  const m = v.state;
  if (!isRecord(m) || m.version !== 1 || m.first !== v.first || (m.first !== "P1" && m.first !== "P2") ||
      (m.active !== "P1" && m.active !== "P2") || !isCount(m.round) || m.started !== (m.round > 0) ||
      (!m.started && m.active !== m.first) || !isRecord(m.players)) return false;
  for (const seat of ["P1", "P2"]) {
    const player = m.players[seat];
    const waiting = m.started && seat !== m.first && m.active === m.first;
    if (!check(player) || player.goingFirst !== (seat === m.first) || player.turn !== m.round - Number(waiting) ||
        (player.myTurn !== undefined && player.myTurn !== (m.started && m.active === seat))) return false;
  }
  return true;
}
