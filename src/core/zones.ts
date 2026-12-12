/** Generic immutable helpers for card instances living in ordered zones. */
export interface CardInstance {
  /** Unique per physical copy in this game. */
  readonly uid: string;
  /** Card number / id used to look up the definition. */
  readonly id: string;
}

export function findIndexByUid<T extends { uid: string }>(zone: readonly T[], uid: string): number {
  return zone.findIndex((c) => c.uid === uid);
}

export function removeByUid<T extends { uid: string }>(zone: readonly T[], uid: string): [T | undefined, T[]] {
  const i = findIndexByUid(zone, uid);
  if (i < 0) return [undefined, zone.slice()];
  return [zone[i], [...zone.slice(0, i), ...zone.slice(i + 1)]];
}

export function takeTop<T>(zone: readonly T[], n: number): [T[], T[]] {
  const k = Math.max(0, Math.min(n, zone.length));
  return [zone.slice(0, k), zone.slice(k)];
}

export function updateByUid<T extends { uid: string }>(zone: readonly T[], uid: string, fn: (c: T) => T): T[] {
  return zone.map((c) => (c.uid === uid ? fn(c) : c));
}

/** Expand {id,count} entries into card instances with stable uids. */
export function expandEntries(entries: readonly { id: string; count: number }[], prefix = "c"): CardInstance[] {
  const out: CardInstance[] = [];
  let n = 0;
  for (const e of entries) {
    for (let i = 0; i < e.count; i++) out.push({ uid: `${prefix}${n++}`, id: e.id });
  }
  return out;
}

export function countBy<T>(items: readonly T[], key: (t: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const it of items) {
    const k = key(it);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
