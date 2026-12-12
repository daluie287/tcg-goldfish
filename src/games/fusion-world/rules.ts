/** Fusion World rule constants (single source of truth for engine, UI and docs). */
export const FW_RULES = {
  deckSize: 50,
  maxCopies: 4,
  openingHand: 6,
  lifeCount: 8,
  mulligans: 1,
  /** Leader may awaken when life is at or below this. */
  awakenLifeThreshold: 4,
  chargesPerTurn: 1,
  comboValues: [0, 5000, 10000] as const,
  historyLimit: 100,
  logLimit: 60,
} as const;
