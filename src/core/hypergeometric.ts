/**
 * Exact hypergeometric probabilities using BigInt binomials.
 *
 * N = population (deck size), K = successes in population (copies),
 * n = draws (cards seen), k = minimum hits wanted.
 */
const binomCache = new Map<string, bigint>();

export function binom(n: number, k: number): bigint {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(k)) throw new Error("binom requires integers");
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

export function ratio(num: bigint, den: bigint): number {
  if (den === 0n) return 0;
  // Keep significant digits even in the far tail. Large binomials can exceed
  // Number.MAX_VALUE, so scale both operands before converting them.
  const shift = Math.max(0, den.toString(2).length - 1023);
  if (!shift) return Number(num) / Number(den);
  // Scale the numerator separately to retain precision for subnormal results.
  const numShift = Math.max(0, num.toString(2).length - 1023);
  return (Number(num >> BigInt(numShift)) / Number(den >> BigInt(shift))) * 2 ** (numShift - shift);
}

interface Params {
  N: number;
  K: number;
  n: number;
}

function normalise({ N, K, n }: Params): Params {
  const NN = Number.isSafeInteger(Math.floor(N)) ? Math.max(0, Math.floor(N)) : 0;
  const KK = Math.max(0, Math.min(Math.floor(K || 0), NN));
  const nn = Math.max(0, Math.min(Math.floor(n || 0), NN));
  return { N: NN, K: KK, n: nn };
}

/** P(X = k) */
export function pmf(N: number, K: number, n: number, k: number): number {
  const p = normalise({ N, K, n });
  if (!Number.isInteger(k) || k < 0 || k > p.n || k > p.K || p.n - k > p.N - p.K) return 0;
  return ratio(binom(p.K, k) * binom(p.N - p.K, p.n - k), binom(p.N, p.n));
}

/** P(X >= k). k <= 0 → 1; k > copies or k > draws → 0. n > N is clamped to N. */
export function pAtLeast(N: number, K: number, n: number, k: number): number {
  if (k <= 0) return 1;
  if (!Number.isFinite(k)) return 0;
  k = Math.ceil(k);
  const p = normalise({ N, K, n });
  const hi = Math.min(p.n, p.K);
  if (k > hi) return 0;
  if (k <= p.n - (p.N - p.K)) return 1;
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
  return p * (2 - p);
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
  const t = Math.max(1, Math.floor(turn || 1));
  const draws = opts.onThePlay ? t - 1 : t;
  return opts.openingHand + draws + t * (opts.extraCards ?? 0);
}

export function pByTurn(
  N: number,
  K: number,
  k: number,
  turn: number,
  opts: TurnOptions & { mulligan?: boolean },
): number {
  const n = cardsSeenByTurn(turn, opts);
  const byTurn = pAtLeast(N, K, n, k);
  if (!opts.mulligan) return byTurn;
  // Keep an opening hit. Only an opening miss gets a fresh hand followed
  // by turn draws. Those later draws happen just once.
  const opening = pAtLeast(N, K, opts.openingHand, k);
  return opening + (1 - opening) * byTurn;
}
