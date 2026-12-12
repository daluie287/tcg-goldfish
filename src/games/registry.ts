/** Game registry: add new games here (see CLAUDE.md → "Add a new game"). */
import type { GameDefinition } from "@/core/adapter";
import { fusionWorld } from "./fusion-world";
import { onePiece } from "./one-piece";

export const GAMES: readonly GameDefinition[] = [fusionWorld, onePiece];

export function getGame(id: string): GameDefinition | undefined {
  return GAMES.find((g) => g.id === id);
}
