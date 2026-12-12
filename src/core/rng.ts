/**
 * Deterministic, serialisable PRNG (mulberry32). The RNG state is a single
 * uint32 stored inside game state so reducers stay pure and replayable.
 */
export type RngState = number;

export function seedFrom(input: string | number): RngState {
  if (typeof input === "number") return input >>> 0;
  // FNV-1a 32-bit hash of the string
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Returns [float in [0,1), nextState]. */
export function nextFloat(state: RngState): [number, RngState] {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return [value, next];
}

/** Fisher–Yates shuffle returning a new array and the advanced RNG state. */
export function shuffle<T>(items: readonly T[], state: RngState): [T[], RngState] {
  const out = items.slice();
  let s = state;
  for (let i = out.length - 1; i > 0; i--) {
    const [f, n] = nextFloat(s);
    s = n;
    const j = Math.floor(f * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return [out, s];
}

/** Non-deterministic seed for real play sessions (tests pass explicit seeds). */
export function randomSeed(): RngState {
  if (typeof crypto !== "undefined" && "getRandomValues" in crypto) {
    const a = new Uint32Array(1);
    crypto.getRandomValues(a);
    return a[0] >>> 0;
  }
  return Math.floor(Math.random() * 2 ** 32) >>> 0;
}
