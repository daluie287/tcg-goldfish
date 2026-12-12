/**
 * Game-agnostic decklist text parser. Each game supplies a card-number regex.
 *
 * Supported line shapes (case-insensitive, CRLF tolerant):
 *   4x FB01-001 Son Goku        4 FB01-001        FB01-001 x4      FB01-001 x 4
 *   4 Son Goku (FB01-001)       Son Goku [FB01-001] x2             FB01-001
 *   FB01-001 4                  4×FB01-001        1 FB01-001_p1 (alt-art suffix stripped)
 *   Leader: FB01-001 Son Goku   section headers: "Leader", "Main Deck (50)", "Battle", "Extra" …
 *   comments: # …, // …, -- …, ; …   and blank lines are ignored.
 */
export interface ParsedEntry {
  number: string;
  count: number;
  name?: string;
  /** True when the line was in a Leader section or prefixed with "Leader:". */
  leader: boolean;
  line: number;
  raw: string;
}

export interface ParseError {
  line: number;
  raw: string;
  message: string;
}

export interface ParseResult {
  entries: ParsedEntry[];
  errors: ParseError[];
}

export interface ParserOptions {
  /** Regex (no flags needed) matching one card number, e.g. /[A-Z]{1,4}\d{0,2}-\d{2,3}/ */
  cardNumber: RegExp;
  maxCount?: number;
  /** Example card number shown in "no card number" errors (default FB01-001). */
  example?: string;
}

const COMMENT = /^\s*(#|\/\/|--|;)/;
const SECTION = /^\s*(?:\/\/\s*)?(leader|leaders|main(?:\s*deck)?|deck|battle(?:\s*cards?)?|extra(?:\s*cards?)?|side(?:\s*deck)?|don!*(?:\s*deck)?)\s*(?:\(\s*\d+\s*\))?\s*:?\s*$/i;
const LEADER_PREFIX = /^leader(?:\s*[:–-]\s*|\s+)/i;

function cleanName(s: string): string | undefined {
  const name = s
    .replace(/[[\](){}]/g, " ")
    .replace(/\s*[-–|:]\s*$/g, "")
    .replace(/^\s*[-–|:]\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return name.length > 0 ? name : undefined;
}

export function normaliseCardNumber(n: string): string {
  return n.toUpperCase().replace(/_.*$/, "").trim();
}

export function parseDecklist(text: string, opts: ParserOptions): ParseResult {
  const maxCount = opts.maxCount ?? 60;
  const numberRe = new RegExp(`(?<![A-Za-z0-9])(${opts.cardNumber.source})(?:_[A-Za-z0-9]+)?(?![A-Za-z0-9-])`, "i");
  const entries: ParsedEntry[] = [];
  const errors: ParseError[] = [];
  const counts = new Map<string, number>();
  let section: "leader" | "main" = "main";

  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const raw = rawLine.replace(/\t/g, " ").trim();
    const sec = SECTION.exec(raw.replace(/^\[(.+)\]$/, "$1"));
    if (sec) {
      section = /^leader/i.test(sec[1]) ? "leader" : "main";
      return;
    }

    if (raw === "" || COMMENT.test(raw)) return;
    let body = raw;
    let leader = section === "leader";
    if (LEADER_PREFIX.test(body)) {
      leader = true;
      body = body.replace(LEADER_PREFIX, "");
    }
    // "(Leader)" / "[Leader]" tag anywhere
    if (/[([]\s*leader\s*[)\]]/i.test(body)) {
      leader = true;
      body = body.replace(/[([]\s*leader\s*[)\]]/gi, " ");
    }

    // Separate adjacent multipliers before checking card-number boundaries.
    body = body.trim().replace(/^(\d+\s*[x×])(?=[a-z])/i, "$1 ").replace(/(\d|[)\]])([x×]\s*\d+)$/i, "$1 $2");
    const m = numberRe.exec(body);
    if (!m) {
      errors.push({ line: lineNo, raw, message: `No card number found (expected e.g. ${opts.example ?? "FB01-001"})` });
      return;
    }
    const number = normaliseCardNumber(m[1]);
    let rest = (body.slice(0, m.index) + " \u0000 " + body.slice(m.index + m[0].length)).trim();

    if (numberRe.test(rest)) {
      errors.push({ line: lineNo, raw, message: "Expected one card number per line." });
      return;
    }
    if (/^(?:[x×]\s*)?(?:-\d|\d+\.\d)/i.test(rest) || /\s[x×]\s*(?:-\d+|\d+\.\d+)$/i.test(rest)) {
      errors.push({ line: lineNo, raw, message: "Invalid count. Use a positive whole number." });
      return;
    }
    let count: number | undefined;
    // leading count: "4x", "4 x", "4", "x4", "4×"
    const lead = /^(?:[xX×]\s*)?(\d+)\s*[xX×]?(?=\s|$)/.exec(rest);
    if (lead) {
      count = parseInt(lead[1], 10);
      rest = rest.slice(lead[0].length);
    } else {
      const trail = /(?:^|\s)(?:[xX×]\s*(\d+)|(\d+)\s*[xX×]?)\s*$/.exec(rest);
      // A bare trailing number ("FB01-001 4") only counts when there is no name,
      // so names like "Android 17" are not misread as counts.
      const bareOk = trail && (trail[1] !== undefined || cleanName(rest.slice(0, trail.index).replace("\u0000", " ")) === undefined);
      if (trail && bareOk) {
        count = parseInt(trail[1] ?? trail[2], 10);
        rest = rest.slice(0, trail.index);
      }
    }
    if (count === undefined) count = 1;

    if (!Number.isFinite(count) || count <= 0) {
      errors.push({ line: lineNo, raw, message: `Invalid count "${count}"` });
      return;
    }
    // The same import limit must hold after merging duplicates and alt arts.
    const key = `${leader ? "L" : "M"}:${number}`;
    const combined = (counts.get(key) ?? 0) + count;
    if (combined > maxCount) {
      errors.push({ line: lineNo, raw, message: `Count ${combined} is too large (max ${maxCount})` });
      return;
    }
    counts.set(key, combined);
    const name = cleanName(rest.replace("\u0000", " "));
    entries.push({ number, count, name, leader, line: lineNo, raw });
    // A leader header can be followed by a main list without its own header.
    section = "main";
  });

  return { entries, errors };
}

/** Merge duplicate main-deck entries (same number) preserving first-seen order. */
export function mergeEntries(entries: readonly ParsedEntry[]): ParsedEntry[] {
  const map = new Map<string, ParsedEntry>();
  for (const e of entries) {
    const key = `${e.leader ? "L" : "M"}:${e.number}`;
    const prev = map.get(key);
    if (prev) map.set(key, { ...prev, count: prev.count + e.count, name: prev.name ?? e.name });
    else map.set(key, { ...e });
  }
  return [...map.values()];
}
