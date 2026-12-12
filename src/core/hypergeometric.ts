/**
 * Exact hypergeometric probabilities using BigInt binomials.
 *
 * N = population (deck size), K = successes in population (copies),
 * n = draws (cards seen), k = minimum hits wanted.
 */
const binomCache = new Map<string, bigint>();

export function binom(n: number, k: number): bigint {
  if (!Number.isInteger(n) || !Number.isInteger(k)) throw new Error("binom requires integers");
  if (k < 0 || n < 0 || k > n) return 0n;
  const kk = Math.min(k, n - k);
  const key = `${n},${kk}`;
  const cached = binomCache.get(key);
  if (cached !== undefined) return cached;
  let r = 1n;
  for (let i = 1; i <= kk; i++) {
    r = (r * BigInt(n - kk + i)) / BigInt(i);
  }
  binomCache.set(key, r);
  return r;
}

const SCALE = 10n ** 18n;
export function ratio(num: bigint, den: bigint): number {
  if (den === 0n) return 0;
  return Number((num * SCALE) / den) / 1e18;
}

interface Params {
  N: number;
  K: number;
  n: number;
}

function normalise({ N, K, n }: Params): Params {
  const NN = Math.max(0, Math.floor(N));
  const KK = Math.max(0, Math.min(Math.floor(K), NN));
  const nn = Math.max(0, Math.min(Math.floor(n), NN));
  return { N: NN, K: KK, n: nn };
}

/** P(X = k) */
export function pmf(N: number, K: number, n: number, k: number): number {
  const p = normalise({ N, K, n });
  if (k < 0 || k > p.n || k > p.K || p.n - k > p.N - p.K) return 0;
  return ratio(binom(p.K, k) * binom(p.N - p.K, p.n - k), binom(p.N, p.n));
}

/** P(X >= k). k <= 0 → 1; k > copies or k > draws → 0. n > N is clamped to N. */
export function pAtLeast(N: number, K: number, n: number, k: number): number {
  if (k <= 0) return 1;
  const p = normalise({ N, K, n });
  const hi = Math.min(p.n, p.K);
  if (k > hi) return 0;
  let num = 0n;
  for (let i = k; i <= hi; i++) num += binom(p.K, i) * binom(p.N - p.K, p.n - i);
  return ratio(num, binom(p.N, p.n));
}

/**
 * Probability of hitting in the opening hand OR (after mulliganing a miss)
 * in the second hand, modelling the mulligan as an independent fresh draw
 * from the full deck: 1 - (1 - p)^2.
 */
export function pAtLeastWithMulligan(N: number, K: number, n: number, k: number): number {
  const p = pAtLeast(N, K, n, k);
  return 1 - (1 - p) * (1 - p);
}

export interface TurnOptions {
  openingHand: number;
  /** true = going first (skips the turn-1 draw). */
  onThePlay: boolean;
  /** extra cards per turn beyond the normal draw (e.g. life taken); default 0 */
  extraCards?: number;
}

/** Cards seen from the deck by the start of your turn `turn` (1-based) after the draw step. */
export function cardsSeenByTurn(turn: number, opts: TurnOptions): number {
  const t = Math.max(1, Math.floor(turn));
  const draws = opts.onThePlay ? t - 1 : t;
  return opts.openingHand + draws + (opts.extraCards ?? 0);
}

export function pByTurn(
  N: number,
  K: number,
  k: number,
  turn: number,
  opts: TurnOptions & { mulligan?: boolean },
): number {
  const n = cardsSeenByTurn(turn, opts);
  if (!opts.mulligan) return pAtLeast(N, K, n, k);
  // Mulligan model (documented assumption): the mulligan is treated as an
  // independent fresh draw of the whole n-card window, i.e. 1 - (1 - p)^2.
  // This is an upper-bound style approximation; exact mulligan decisions
  // depend on player heuristics.
  return pAtLeastWithMulligan(N, K, n, k);
}
