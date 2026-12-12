/** One Piece Card Game rule constants (single source of truth for engine, UI and docs). */
export const OP_RULES = {
  deckSize: 50,
  maxCopies: 4,
  openingHand: 5,
  mulligans: 1,
  donDeckSize: 10,
  /** Life for a single-colour leader. */
  lifeSingleColor: 5,
  /** Life for a multi-colour leader. */
  lifeMultiColor: 4,
  maxCharacters: 5,
  /** Power per attached DON!! (owner's turn only). */
  donPower: 1000,
  /** DON!! added in the DON!! Phase of the first player's turn 1. */
  donFirstTurnFirstPlayer: 1,
  /** DON!! added in every other DON!! Phase (incl. the second player's turn 1). */
  donPerTurn: 2,
  counterValues: [0, 1000, 2000] as const,
  historyLimit: 100,
  logLimit: 80,
} as const;
