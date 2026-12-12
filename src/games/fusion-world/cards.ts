/**
 * Concise REFERENCE card data for the bundled sample decks.
 *
 * ⚠️ Card numbers, names and stats are a best-effort approximation of real
 * Fusion World cards for goldfishing practice. Text is abbreviated and stats
 * may differ from the printed cards. Edit any card in the Deck Builder (the
 * edit is stored as a custom override on your deck).
 */
import type { FWCard, FWCardType, FWColor } from "./types";

function card(
  number: string,
  name: string,
  type: FWCardType,
  color: FWColor,
  cost: number,
  power: number,
  comboPower: number,
  effect: string,
  extra: Partial<FWCard> = {},
): FWCard {
  return { number, name, type, color, cost, power, comboPower, effect, ...extra };
}

const L = "LEADER" as const;
const B = "BATTLE" as const;
const X = "EXTRA" as const;

export const FW_CARDS: readonly FWCard[] = [
  // ── Red · Son Goku aggro ─────────────────────────────────────────────
  card("FB01-001", "Son Goku", L, "Red", 0, 15000, 0, "[Attack] If you have 4 or fewer life, draw 1 (approx.).", {
    awakenedName: "Son Goku : SSj", awakenedPower: 20000,
    awakenedEffect: "[Awaken] Draw 2. [Attack] +5000 power this battle.",
    drawOnAttack: true,
  }),
  card("FB01-002", "Son Goku : Childhood", B, "Red", 1, 10000, 10000, "[On Play] Look at top 3, add 1 Son Goku card to hand."),
  card("FB01-003", "Krillin", B, "Red", 1, 10000, 10000, "[Blocker]"),
  card("FB01-004", "Yamcha", B, "Red", 2, 15000, 5000, "[On Play] Draw 1, then discard 1."),
  card("FB01-005", "Tien Shinhan", B, "Red", 2, 15000, 5000, "[Attack] +5000 power if you have a rested energy."),
  card("FB01-006", "Son Gohan : Childhood", B, "Red", 2, 10000, 10000, "[Blocker] [On Play] Draw 1."),
  card("FB01-007", "Piccolo", B, "Red", 3, 20000, 5000, "[On Play] KO 1 opponent battle card with power 15000 or less."),
  card("FB01-008", "Son Goku : SSj", B, "Red", 4, 25000, 5000, "[Double Strike] [On Play] Your leader gains +5000 this turn."),
  card("FB01-009", "Master Roshi", B, "Red", 3, 15000, 10000, "[On Play] Add 1 Red card costing 2 or less from drop to hand."),
  card("FB01-010", "Bulma", B, "Red", 1, 5000, 10000, "[On Play] Look at top 5, reveal and add 1 Son Goku to hand."),
  card("FB01-014", "Chi-Chi", B, "Red", 1, 5000, 10000, "[On Play] Draw 1 if you have a Son Goku battle card."),
  card("FB01-011", "Kamehameha", X, "Red", 2, 0, 0, "[Main] KO 1 opponent battle card with power 20000 or less."),
  card("FB01-012", "Instant Transmission", X, "Red", 1, 0, 0, "[Counter] +10000 power to your leader during this battle."),
  card("FB01-013", "Spirit Bomb", X, "Red", 5, 0, 0, "[Main] KO up to 2 opponent battle cards with total power 40000 or less."),

  // ── Blue · Vegeta control ───────────────────────────────────────────
  card("FS02-01", "Vegeta", L, "Blue", 0, 15000, 0, "[Activate Main] Once per turn, pay 1: draw 1, then discard 1 (approx.).", {
    awakenedName: "Vegeta : SSj", awakenedPower: 20000,
    awakenedEffect: "[Awaken] Draw 1, add 1 life card to hand. [Attack] Opponent discards 1 if 3+ cards in hand.",
  }),
  card("FS02-02", "Vegeta : Childhood", B, "Blue", 1, 10000, 10000, "[Blocker]"),
  card("FS02-03", "Nappa", B, "Blue", 2, 15000, 5000, "[On Play] Opponent discards 1 card if they have 6+ cards in hand."),
  card("FS02-04", "Trunks : Youth", B, "Blue", 2, 15000, 5000, "[On Play] Draw 1. [Blocker]"),
  card("FS02-05", "Bulma", B, "Blue", 1, 5000, 10000, "[On Play] Draw 2, then place 1 card from hand at bottom of deck."),
  card("FS02-06", "Android 18", B, "Blue", 3, 20000, 5000, "[On Play] Rest 1 opponent battle card costing 3 or less."),
  card("FS02-07", "Android 17", B, "Blue", 3, 20000, 5000, "[Blocker] [On Play] Draw 1."),
  card("FS02-08", "Cell : Perfect", B, "Blue", 5, 30000, 0, "[On Play] Return 1 opponent battle card to hand."),
  card("FS02-09", "Vegeta : SSj", B, "Blue", 4, 25000, 5000, "[On Play] KO 1 rested opponent battle card."),
  card("FS02-14", "Trunks : SSj", B, "Blue", 3, 20000, 5000, "[On Play] Return 1 opponent battle card costing 2 or less to hand."),
  card("FS02-10", "Saiyan Pod", X, "Blue", 1, 0, 0, "[Main] Draw 2, then discard 1."),
  card("FS02-11", "Galick Gun", X, "Blue", 2, 0, 0, "[Main] Return 1 opponent battle card costing 3 or less to hand."),
  card("FS02-12", "Final Flash", X, "Blue", 4, 0, 0, "[Main] KO 1 opponent battle card. Draw 1."),
  card("FS02-13", "Big Bang Attack", X, "Blue", 2, 0, 0, "[Counter] Negate 1 attack on your leader."),

  // ── Green · Broly ramp ──────────────────────────────────────────────
  card("FS03-01", "Broly", L, "Green", 0, 15000, 0, "[Activate Main] Once per turn: charge 1 card from hand to energy rested (approx.).", {
    awakenedName: "Broly : Full Power", awakenedPower: 25000,
    awakenedEffect: "[Awaken] Charge top card of deck. [Attack] +5000 if you have 7+ energy.",
  }),
  card("FS03-02", "Paragus", B, "Green", 1, 10000, 10000, "[On Play] Charge the top card of your deck to energy (rested)."),
  card("FS03-03", "Cheelai", B, "Green", 1, 10000, 10000, "[On Play] Look at top 3, add 1 Broly card to hand."),
  card("FS03-04", "Lemo", B, "Green", 2, 15000, 5000, "[Blocker] [On Play] Untap 1 energy."),
  card("FS03-05", "Broly : Youth", B, "Green", 2, 15000, 5000, "[On Play] Charge 1 from hand to energy (rested)."),
  card("FS03-06", "Beets", B, "Green", 3, 20000, 5000, "[Blocker]"),
  card("FS03-07", "Broly : SSj", B, "Green", 5, 30000, 0, "[Double Strike] Cannot be KO'd by opponent extra cards."),
  card("FS03-08", "Gogeta : SSj", B, "Green", 6, 35000, 0, "[On Play] KO up to 2 opponent battle cards costing 4 or less."),
  card("FS03-09", "Frieza (Green)", B, "Green", 4, 25000, 5000, "[On Play] Charge 1 card from drop to energy (rested)."),
  card("FS03-13", "Kale", B, "Green", 2, 15000, 5000, "[Attack] +5000 power if you have 5+ energy."),
  card("FS03-14", "Son Goku : SSGSS", B, "Green", 4, 25000, 5000, "[On Play] Charge 1 from hand to energy (rested). Draw 1."),
  card("FS03-10", "Planet Vampa", X, "Green", 1, 0, 0, "[Main] Charge top card of deck to energy (active)."),
  card("FS03-11", "Gigantic Roar", X, "Green", 3, 0, 0, "[Main] KO 1 opponent battle card with power 25000 or less."),
  card("FS03-12", "Eraser Blow", X, "Green", 2, 0, 0, "[Counter] +10000 power to 1 of your cards during this battle."),

  // ── Yellow · Frieza tempo ───────────────────────────────────────────
  card("FS04-01", "Frieza", L, "Yellow", 0, 15000, 0, "[Activate Main] Once per turn: rest 1 opponent battle card costing 2 or less (approx.).", {
    awakenedName: "Frieza : Full Power", awakenedPower: 20000,
    awakenedEffect: "[Awaken] Draw 2, discard 1. [Attack] KO 1 rested opponent battle card costing 2 or less.",
  }),
  card("FS04-02", "Guldo", B, "Yellow", 1, 10000, 10000, "[On Play] Rest 1 opponent battle card costing 1 or less."),
  card("FS04-03", "Recoome", B, "Yellow", 2, 15000, 5000, "[Blocker]"),
  card("FS04-04", "Burter", B, "Yellow", 2, 15000, 5000, "[On Play] Draw 1 if you control another Ginyu Force card."),
  card("FS04-05", "Jeice", B, "Yellow", 2, 15000, 5000, "[Attack] +5000 power if opponent has a rested battle card."),
  card("FS04-06", "Captain Ginyu", B, "Yellow", 3, 20000, 5000, "[On Play] Look at top 5, add 1 Ginyu Force card to hand."),
  card("FS04-07", "Zarbon", B, "Yellow", 1, 5000, 10000, "[On Play] Rest 1 opponent energy."),
  card("FS04-08", "Dodoria", B, "Yellow", 3, 20000, 5000, "[On Play] KO 1 rested opponent battle card costing 3 or less."),
  card("FS04-09", "Frieza : Final Form", B, "Yellow", 4, 25000, 5000, "[On Play] Rest up to 2 opponent battle cards."),
  card("FS04-10", "Cooler", B, "Yellow", 5, 30000, 0, "[On Play] KO 1 rested opponent battle card."),
  card("FS04-14", "Frieza Soldier", B, "Yellow", 1, 5000, 10000, "[Blocker]"),
  card("FS04-11", "Death Beam", X, "Yellow", 1, 0, 0, "[Main] KO 1 rested opponent battle card costing 2 or less."),
  card("FS04-12", "Supernova", X, "Yellow", 4, 0, 0, "[Main] KO all opponent battle cards with power 15000 or less."),
  card("FS04-13", "Ginyu Force Pose", X, "Yellow", 0, 0, 0, "[Main] Draw 1 if you control 3+ Ginyu Force cards."),
];

export const FW_CARD_INDEX: Readonly<Record<string, FWCard>> = Object.freeze(
  Object.fromEntries(FW_CARDS.map((c) => [c.number, c])),
);
