/**
 * Ready-to-play sample decks (exactly 1 leader + 50 cards each).
 * Every number is a real card in the bundled catalog (data/catalog.json, see
 * `npm run sync-cards`); stats are looked up from the catalog at runtime.
 */
import type { FWDeck } from "./types";

function deck(id: string, name: string, leader: string, main: [string, number][], notes: string): FWDeck {
  return {
    id,
    name,
    leader,
    main: main.map(([number, count]) => ({ number, count })),
    customCards: {},
    sample: true,
    notes,
  };
}

export const FW_SAMPLE_DECKS: readonly FWDeck[] = [
  deck(
    "sample-red-goku",
    "Red Son Goku Aggro",
    "FB01-001",
    [
      ["FB01-004", 4], ["FB01-005", 4], ["FB01-018", 4], ["FB01-013", 4], ["FB01-014", 4],
      ["FB01-020", 4], ["FB01-027", 4], ["FB01-012", 4], ["FB01-015", 4], ["FB01-016", 4],
      ["FB01-008", 4], ["FB01-030", 4], ["FB01-023", 2],
    ],
    "Universe 7 aggro: curve out with cheap Universe 7 support, attack every turn, awaken at 4 life for the team-wide +5000.",
  ),
  deck(
    "sample-blue-vegeta",
    "Blue Vegeta Control",
    "FS02-01",
    [
      ["FS02-02", 4], ["FS02-05", 4], ["FS02-03", 4], ["FS02-04", 4], ["FS02-06", 4],
      ["FS02-07", 4], ["FS02-14", 4], ["FS02-09", 4], ["FS02-08", 3], ["FS02-10", 4],
      ["FS02-11", 4], ["FS02-13", 4], ["FS02-12", 3],
    ],
    "Trade 1-for-1 with bounce and removal, keep blockers up, win late with Perfect Cell.",
  ),
  deck(
    "sample-green-broly",
    "Green Broly Ramp",
    "FS03-01",
    [
      ["FS03-02", 4], ["FS03-03", 4], ["FS03-10", 4], ["FS03-04", 4], ["FS03-05", 4],
      ["FS03-13", 4], ["FS03-06", 4], ["FS03-11", 4], ["FS03-12", 3], ["FS03-09", 4],
      ["FS03-14", 4], ["FS03-07", 4], ["FS03-08", 3],
    ],
    "Ramp energy early with Paragus / Vampa, then slam 5–6 cost Broly and Gogeta.",
  ),
  deck(
    "sample-yellow-frieza",
    "Yellow Frieza Tempo",
    "FS04-01",
    [
      ["FS04-02", 4], ["FS04-07", 4], ["FS04-14", 4], ["FS04-03", 4], ["FS04-04", 4],
      ["FS04-05", 4], ["FS04-06", 4], ["FS04-08", 4], ["FS04-09", 4], ["FS04-10", 3],
      ["FS04-11", 4], ["FS04-12", 3], ["FS04-13", 4],
    ],
    "Rest opposing blockers, pick them off with Death Beam / Dodoria, keep pressure with Ginyu Force.",
  ),
];
