/**
 * Bounded undo history for immutable state. `push` ignores no-op transitions
 * (same reference) so failed/rejected actions never pollute the stack.
 */
export interface History<S> {
  readonly past: readonly S[];
  readonly present: S;
  readonly limit: number;
}

export const DEFAULT_HISTORY_LIMIT = 100;

export function createHistory<S>(present: S, limit = DEFAULT_HISTORY_LIMIT): History<S> {
  return { past: [], present, limit: Number.isFinite(limit) ? Math.max(1, Math.floor(limit)) : DEFAULT_HISTORY_LIMIT };
}

export function pushHistory<S>(h: History<S>, next: S): History<S> {
  if (Object.is(next, h.present)) return h;
  const past = [...h.past, h.present];
  const trimmed = past.length > h.limit ? past.slice(past.length - h.limit) : past;
  return { past: trimmed, present: next, limit: h.limit };
}

export function undo<S>(h: History<S>): History<S> {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], limit: h.limit };
}

export function canUndo<S>(h: History<S>): boolean {
  return h.past.length > 0;
}

/** Reset clears the stack entirely. */
export function resetHistory<S>(h: History<S>, fresh: S): History<S> {
  return createHistory(fresh, h.limit);
}

/** Apply a reducer through history in one step. */
export function applyWithHistory<S, A>(h: History<S>, reducer: (s: S, a: A) => S, action: A): History<S> {
  return pushHistory(h, reducer(h.present, action));
}
