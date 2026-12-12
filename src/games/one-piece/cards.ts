/**
 * Concise REFERENCE card data for the bundled One Piece sample decks.
 *
 * ⚠️ Card numbers and names are real One Piece Card Game cards to the best of
 * our knowledge, but costs, power, counters, triggers and (heavily abbreviated)
 * effect text are approximations for goldfishing practice and may differ from
 * the printed cards and later errata. Edit any card in the Deck Builder (the
 * edit is stored as a custom override on your own deck).
 */
import type { OPCard, OPCardType, OPColor } from "./types";

function card(
  number: string,
  name: string,
  type: OPCardType,
  colors: OPColor[],
  cost: number,
  power: number,
  counter: number,
  effect: string,
  extra: Partial<OPCard> = {},
): OPCard {
  return { number, name, type, colors, cost, power, counter, effect, ...extra };
}

const L = "LEADER" as const;
const C = "CHARACTER" as const;
const E = "EVENT" as const;
const S = "STAGE" as const;
const R: OPColor[] = ["Red"];
const G: OPColor[] = ["Green"];
const B: OPColor[] = ["Black"];
const P: OPColor[] = ["Purple"];

export const OP_CARDS: readonly OPCard[] = [
  // ── Red · Roronoa Zoro (OP01-001) ───────────────────────────────────
  card("OP01-001", "Roronoa Zoro", L, R, 0, 5000, 0, "[DON!! x1] [Your Turn] All of your Characters gain +1000 power."),
  card("OP01-006", "Otama", C, R, 1, 0, 2000, "[On Play] Give up to 1 of your opponent's Characters −2000 power during this turn."),
  card("ST01-006", "Tony Tony.Chopper", C, R, 1, 1000, 1000, "[Blocker]", { blocker: true }),
  card("OP01-016", "Nami", C, R, 1, 2000, 1000, "[On Play] Look at 5 cards from the top of your deck; reveal up to 1 {Straw Hat Crew} card other than Nami and add it to your hand. Place the rest at the bottom."),
  card("OP01-013", "Sanji", C, R, 2, 3000, 1000, "[Activate: Main] [Once Per Turn] You may add 1 card from the top of your Life to your hand: This Character gains +2000 power and [Rush] during this turn."),
  card("ST01-011", "Brook", C, R, 2, 3000, 1000, "[On Play] Give up to 2 of your opponent's Characters −2000 power during this turn."),
  card("OP01-025", "Roronoa Zoro", C, R, 3, 5000, 0, "[Rush]", { rush: true }),
  card("OP01-017", "Nico Robin", C, R, 3, 4000, 1000, "[DON!! x1] [When Attacking] K.O. up to 1 of your opponent's Characters with 3000 power or less.", { trigger: "Play this card." }),
  card("OP01-021", "Franky", C, R, 4, 5000, 1000, "[DON!! x1] This Character can also attack your opponent's active Characters."),
  card("OP01-024", "Monkey.D.Luffy", C, R, 5, 6000, 0, "[DON!! x2] This Character cannot be K.O.'d in battle by ⟨Strike⟩ attribute Characters. [Activate: Main] Give this Character up to 2 rested DON!!."),
  card("ST01-012", "Monkey.D.Luffy", C, R, 5, 6000, 0, "[Rush] [DON!! x2] [When Attacking] Your opponent cannot activate [Blocker] during this battle.", { rush: true }),
  card("OP01-026", "Gum-Gum Fire-Fist Pistol Red Hawk", E, R, 2, 0, 0, "[Counter] Your Leader or 1 Character gains +4000 power during this battle. Then, K.O. up to 1 of your opponent's Characters with 4000 power or less.", { eventCounter: 4000, trigger: "Give up to 1 of your opponent's Leader or Character cards −10000 power during this turn." }),
  card("OP01-029", "Radical Beam!!", E, R, 1, 0, 0, "[Counter] Your Leader or 1 Character gains +2000 power during this battle. If you have 2 or less Life, gain an additional +2000.", { eventCounter: 2000, trigger: "Your Leader or 1 Character gains +1000 power during this turn." }),
  card("ST01-017", "Thousand Sunny", S, R, 2, 0, 0, "[DON!! x1] All of your {Straw Hat Crew} Characters gain +1000 power."),
  card("ST01-014", "Guard Point", E, R, 1, 0, 0, "[Counter] Your Leader or 1 Character gains +3000 power during this battle.", { eventCounter: 3000, trigger: "Your Leader or 1 Character gains +1000 power during this turn." }),

  // ── Blue/Black · Sakazuki (OP05-041) ────────────────────────────────
  card("OP05-041", "Sakazuki", L, ["Blue", "Black"], 0, 5000, 0, "[Activate: Main] [Once Per Turn] You may trash 1 card from your hand: Draw 1 card. [When Attacking] Give up to 1 of your opponent's Characters −1 cost during this turn."),
  card("OP02-101", "Strawberry", C, B, 1, 2000, 1000, "[When Attacking] Give up to 1 of your opponent's Characters −2 cost during this turn."),
  card("ST06-006", "Tashigi", C, B, 1, 2000, 1000, "[Activate: Main] [Once Per Turn] Rest this Character: Give up to 1 of your opponent's Characters −2 cost during this turn."),
  card("ST06-008", "Koby", C, B, 2, 3000, 1000, "[On Play] You may trash 1 card from your hand: K.O. up to 1 of your opponent's Characters with a cost of 0."),
  card("OP02-106", "Tsuru", C, B, 2, 3000, 1000, "[On Play] Give up to 1 of your opponent's Characters −2 cost during this turn."),
  card("OP03-079", "Vergo", C, B, 3, 4000, 1000, "[DON!! x1] This Character cannot be K.O.'d in battle."),
  card("OP03-076", "Rob Lucci", C, B, 3, 5000, 0, "[On Play] You may trash 2 cards from your hand: K.O. up to 1 of your opponent's rested Characters with a cost of 3 or less.", { trigger: "Play this card." }),
  card("ST06-004", "Smoker", C, B, 4, 5000, 1000, "This Character cannot be K.O.'d by effects. [DON!! x1] If your opponent has a Character with a cost of 0, this Character gains +2000 power."),
  card("OP02-096", "Kuzan", C, B, 5, 6000, 0, "[On Play] Draw 1 card. Then, give up to 1 of your opponent's Characters −4 cost during this turn."),
  card("OP02-114", "Borsalino", C, B, 5, 6000, 0, "[Blocker] [Opponent's Turn] This Character cannot be K.O.'d by effects.", { blocker: true }),
  card("OP02-099", "Sakazuki", C, B, 6, 7000, 0, "[On Play] K.O. up to 1 of your opponent's Characters with a cost of 5 or less."),
  card("OP02-117", "Ice Age", E, B, 1, 0, 0, "[Main] Give up to 1 of your opponent's Characters −5 cost during this turn.", { trigger: "Activate this card's [Main] effect." }),
  card("ST06-015", "Great Eruption", E, B, 1, 0, 0, "[Counter] Your Leader or 1 Character gains +2000 power during this battle. Then, K.O. up to 1 of your opponent's Characters with a cost of 0.", { eventCounter: 2000, trigger: "Draw 1 card." }),
  card("ST06-016", "White Out", E, B, 2, 0, 0, "[Counter] Your Leader or 1 Character gains +4000 power during this battle.", { eventCounter: 4000, trigger: "Give up to 1 of your opponent's Characters −3 cost during this turn." }),

  // ── Green · Jewelry Bonney (OP07-019) ───────────────────────────────
  card("OP07-019", "Jewelry Bonney", L, G, 0, 5000, 0, "[Activate: Main] [Once Per Turn] ① (rest 1 DON!!): Rest up to 1 of your opponent's Characters with a cost of 5 or less, or 1 of their DON!! cards."),
  card("ST02-007", "Jewelry Bonney", C, G, 1, 1000, 1000, "[Activate: Main] ① Rest this Character: Look at 5 cards from the top of your deck; reveal up to 1 {Supernovas} card and add it to your hand. Place the rest at the bottom."),
  card("ST02-004", "Capone\"Gang\"Bege", C, G, 2, 3000, 1000, "[Blocker] [DON!! x1] [Opponent's Turn] If this Character is rested, your Leader gains +1000 power.", { blocker: true }),
  card("ST02-011", "Heat", C, G, 2, 3000, 1000, "[On Play] Rest up to 1 of your opponent's Characters with a cost of 2 or less."),
  card("ST02-008", "Scratchmen Apoo", C, G, 2, 2000, 2000, "[DON!! x1] [When Attacking] Rest up to 1 of your opponent's DON!! cards."),
  card("ST02-005", "Killer", C, G, 3, 5000, 0, "[DON!! x1] [When Attacking] [Once Per Turn] K.O. up to 1 of your opponent's rested Characters with a cost of 3 or less.", { trigger: "Play this card." }),
  card("OP01-054", "X.Drake", C, G, 4, 5000, 1000, "[On Play] K.O. up to 1 of your opponent's rested Characters with a cost of 4 or less."),
  card("ST02-010", "Basil Hawkins", C, G, 4, 5000, 1000, "[Blocker] [DON!! x1] [Once Per Turn] When this Character battles, you may set it as active.", { blocker: true }),
  card("ST02-009", "Trafalgar Law", C, G, 5, 6000, 0, "[Activate: Main] [Once Per Turn] Rest 2 DON!!: Set up to 1 of your {Supernovas} Characters as active."),
  card("ST02-013", "Eustass\"Captain\"Kid", C, G, 5, 6000, 0, "[On Play] Rest up to 1 of your opponent's Characters with a cost of 5 or less. [DON!! x1] [When Attacking] This Character gains +1000 power."),
  card("OP01-051", "Eustass\"Captain\"Kid", C, G, 8, 9000, 0, "[Blocker] [Activate: Main] [Once Per Turn] You may rest this Character: Play up to 1 Character with a cost of 3 or less from your hand.", { blocker: true }),
  card("OP01-057", "Paradise Waterfall", E, G, 1, 0, 0, "[Counter] Your Leader or 1 Character gains +2000 power during this battle. Then, set up to 1 of your Characters as active.", { eventCounter: 2000, trigger: "Rest up to 1 of your opponent's Characters with a cost of 4 or less." }),
  card("ST02-016", "Repel", E, G, 2, 0, 0, "[Counter] Your Leader or 1 Character gains +4000 power during this battle. Then, rest up to 1 of your opponent's Characters with a cost of 4 or less.", { eventCounter: 4000, trigger: "Rest up to 1 of your opponent's Characters with a cost of 4 or less." }),
  card("OP01-056", "Demon Face", E, G, 6, 0, 0, "[Main] K.O. up to 2 of your opponent's rested Characters with a cost of 5 or less.", { trigger: "K.O. up to 1 of your opponent's rested Characters with a cost of 5 or less." }),

  // ── Purple · Monkey.D.Luffy (OP05-060) ──────────────────────────────
  card("OP05-060", "Monkey.D.Luffy", L, P, 0, 5000, 0, "[Activate: Main] [Once Per Turn] You may add 1 card from the top of your Life to your hand: If you have 0 or 3+ Characters, add up to 1 DON!! card from your DON!! deck and set it as active."),
  card("OP05-073", "Miss Doublefinger (Zala)", C, P, 1, 1000, 1000, "[On Play] You may trash 1 card from your hand: Add up to 1 DON!! card from your DON!! deck and rest it.", { trigger: "Add up to 1 DON!! card from your DON!! deck and rest it." }),
  card("OP04-064", "Ms. All Sunday", C, P, 2, 3000, 1000, "[On Play] If you have 6 or less DON!! on your field, add up to 1 DON!! card from your DON!! deck and rest it. If you have 8 or more, draw 1 card."),
  card("OP05-063", "O-Robi", C, P, 2, 2000, 2000, "[On Play] If you have 8 or more DON!! cards on your field, K.O. up to 1 of your opponent's Characters with a cost of 3 or less."),
  card("OP05-071", "Bepo", C, P, 2, 3000, 1000, "[When Attacking] DON!! −1: Give up to 1 of your opponent's Characters −2000 power during this turn."),
  card("OP05-067", "Zoro-Juurou", C, P, 3, 4000, 1000, "[When Attacking] If you have 3 or less Life, add up to 1 DON!! card from your DON!! deck and rest it."),
  card("OP05-064", "Killer", C, P, 3, 4000, 1000, "[Blocker] [On K.O.] If you have 8 or more DON!! on your field, draw 1 card.", { blocker: true }),
  card("OP05-069", "Trafalgar Law", C, P, 4, 5000, 1000, "[When Attacking] If your opponent has more DON!! on their field than you, add up to 1 DON!! card from your DON!! deck and set it as active."),
  card("OP05-061", "Uso-Hachi", C, P, 1, 2000, 1000, "[On Play] DON!! −1: Rest up to 1 of your opponent's Characters with a cost of 4 or less."),
  card("OP05-072", "Hone-Kichi", C, P, 4, 5000, 1000, "[On Play] DON!! −2: Give up to 2 of your opponent's Characters −2000 power during this turn.", { trigger: "Play this card." }),
  card("OP05-074", "Eustass\"Captain\"Kid", C, P, 7, 8000, 0, "[Blocker] [On Play] DON!! −1: Add up to 1 DON!! from your DON!! deck and set it active; this Character gains [Rush]... (abbr.)", { blocker: true }),
  card("OP05-077", "Gamma Knife", E, P, 2, 0, 0, "[Main] DON!! −1: Give up to 1 of your opponent's Characters −5000 power during this turn.", { trigger: "Add up to 1 DON!! card from your DON!! deck and set it as active." }),
  card("OP05-076", "When You're at Sea You Fight against Pirates!!", E, P, 1, 0, 0, "[Main] Look at 3 cards from the top of your deck; reveal up to 1 {Straw Hat Crew}, {Kid Pirates} or {Heart Pirates} card and add it to your hand. Place the rest at the bottom."),
  card("OP04-075", "Nez-Palm Cannon", E, P, 1, 0, 0, "[Counter] Your Leader or 1 Character gains +6000 power during this battle. Then, if you have 2 or less Life, add up to 1 DON!! from your DON!! deck and rest it.", { eventCounter: 6000, trigger: "Add up to 1 DON!! card from your DON!! deck and rest it." }),
];

export const OP_CARD_INDEX: Readonly<Record<string, OPCard>> = Object.fromEntries(OP_CARDS.map((c) => [c.number, c]));
