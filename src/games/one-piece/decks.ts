/**
 * Ready-to-play One Piece sample decks (exactly 1 leader + 50 cards each).
 *
 * Every number is a real card in the bundled catalog (data/catalog.json, see
 * `npm run sync-cards`); stats are looked up from the catalog at runtime. The
 * lists follow real archetypes but are practice lists, not tournament-verified.
 */
import type { OPDeck } from "./types";

function deck(id: string, name: string, leader: string, main: [string, number][], notes: string): OPDeck {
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

export const OP_SAMPLE_DECKS: readonly OPDeck[] = [
  deck(
    "op-sample-red-zoro",
    "Red Zoro Aggro",
    "OP01-001",
    [
      ["OP01-016", 4], ["ST01-006", 4], ["OP01-006", 2], ["OP01-013", 4], ["ST01-011", 4],
      ["OP01-025", 4], ["OP01-017", 4], ["ST01-002", 4], ["OP01-024", 4], ["ST01-012", 4],
      ["OP01-026", 4], ["OP01-029", 4], ["ST01-014", 2], ["ST01-017", 2],
    ],
    "Single-colour leader (5 life). Attach DON!! to the leader for the team-wide +1000, curve Rush threats.",
  ),
  deck(
    "op-sample-bb-sakazuki",
    "Blue/Black Sakazuki Control",
    "OP05-041",
    [
      ["OP02-101", 4], ["ST06-006", 4], ["ST06-008", 4], ["OP02-106", 4], ["OP03-079", 4],
      ["OP02-103", 4], ["ST06-004", 4], ["OP02-096", 4], ["OP02-114", 4], ["OP02-099", 4],
      ["OP02-117", 4], ["ST06-015", 4], ["ST06-016", 2],
    ],
    "Dual-colour leader (4 life). Cost reduction into K.O. removal; loot with the leader.",
  ),
  deck(
    "op-sample-green-bonney",
    "Green Bonney Rest",
    "OP07-019",
    [
      ["ST02-007", 4], ["ST02-004", 4], ["ST02-011", 4], ["ST02-008", 4], ["ST02-005", 4],
      ["OP01-054", 4], ["ST02-010", 4], ["ST02-009", 4], ["ST02-013", 4], ["OP01-051", 2],
      ["OP01-057", 4], ["ST02-016", 4], ["OP01-056", 4],
    ],
    "Rest opposing characters and DON!!, then K.O. rested targets.",
  ),
  deck(
    "op-sample-purple-luffy",
    "Purple Luffy Ramp",
    "OP05-060",
    [
      ["OP05-073", 4], ["OP04-064", 4], ["OP05-063", 4], ["OP05-071", 4], ["OP05-067", 4],
      ["OP05-064", 4], ["OP05-069", 4], ["OP05-072", 4], ["OP05-074", 4], ["OP05-061", 2],
      ["OP05-077", 4], ["OP05-076", 4], ["OP04-075", 4],
    ],
    "Trade Life for DON!! ramp with the leader; DON!! −X effects pay off big turns.",
  ),
];
