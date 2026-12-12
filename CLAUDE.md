# CLAUDE.md — TCG Goldfish

This file is for humans and coding agents (Claude, Codex and others). `AGENTS.md` points here.

## What this is

TCG Goldfish is an offline-first, 100% client-side Next.js (App Router) app for goldfishing and practising TCG hands. It is built as a static export (`output: "export"` → `out/`) and runs as a PWA with a service worker. There is **no backend**, so do not add API routes, server actions, or runtime server code.

Phase 1 covers Dragon Ball Super Fusion World. Phase 2 adds the One Piece Card Game (`src/games/one-piece`). Dragon Ball Masters and others may follow.

## Commands

| Task | Command |
| --- | --- |
| Dev server | `npm run dev` (port 3200; use ports 3200-3299 for local servers) |
| Unit tests | `npm test` (Vitest, `tests/**/*.test.ts`) |
| Watch tests | `npm run test:watch` |
| Lint | `npm run lint` |
| Types | `npm run typecheck` (or `npx tsc --noEmit`) |
| Static build | `npm run build` (next build + `scripts/postbuild-sw.mjs`) |
| Serve build | `npm start` (serves `out/` on port 3210) |
| E2E QA (after build) | `npm run e2e` (headless `/usr/bin/google-chrome` via `qa/e2e.mjs`; own static server on a free port 3200-3299; screenshots → `../tcg-goldfish-screenshots/`) |
| Regenerate icons | `npm run icons` |

All four checks must pass before a commit: `npm test && npm run lint && npx tsc --noEmit && npm run build`.

## Architecture

```
src/
  core/                    # game-agnostic, pure TS (no React)
    adapter.ts             # GameDefinition / GameEngine interfaces  ← the contract
    rng.ts                 # seeded mulberry32 + Fisher–Yates (state is a uint32 in game state)
    history.ts             # bounded undo stack (default 100); ignores no-op transitions
    zones.ts               # CardInstance {uid,id}, immutable zone helpers
    hypergeometric.ts      # exact BigInt binomials, P(X≥k), mulligan model, by-turn odds
    decklist-parser.ts     # generic line parser, parameterised by a card-number RegExp (+ error example)
    storage.ts             # versioned localStorage keys, safe JSON parse, injectable store
  games/
    registry.ts            # GAMES list → home page tiles & modes
    fusion-world/
      types.ts             # FWCard, FWDeck, FWPlayerState, FWAction
      rules.ts             # FW_RULES constants (deck 50, hand 6, life 8, awaken ≤4 …)
      cards.ts, decks.ts   # reference card DB + 4 sample decks (50 + leader each)
      card-db.ts           # lookup (custom overrides win), placeholders
      engine.ts            # pure reducer: applyAction(state, action) → {state, error?}
      match.ts             # two-sided match = two independent FWPlayerStates
      validate.ts, import.ts, lab.ts, storage.ts
      index.ts             # fusionWorld: GameDefinition (+ fusionWorldEngine)
      ui/                  # React client components for this game
    one-piece/
      types.ts             # OPCard, OPDeck, OPPlayerState (DON!! as counts), OPAction
      rules.ts             # OP_RULES (deck 50, hand 5, life 5/4, DON!! 10, 5 characters …)
      cards.ts, decks.ts   # reference card DB + 4 sample decks (50 + leader each)
      card-db.ts           # lookup (custom overrides win), placeholders, leaderLife, counterValue
      engine.ts            # pure reducer + selectors (powerOf, counterTotal, battleOutcome …)
      match.ts             # two-sided match + cross-board BATTLE action
      validate.ts, import.ts, lab.ts, storage.ts, index.ts
      ui/                  # OPBoard, SoloGame, VersusGame, DeckManager, CurveLab, CardTile
  components/              # shared UI (Btn, Modal, TopBar, Toast, ClientOnly, SW register,
                           #   BarChart, useShortcuts, useMediaQuery)
  app/                     # routes: /, /fusion-world/{solo,versus,decks,lab}/, /one-piece/{solo,versus,decks,lab}/
public/  manifest.json, sw.js (template), icons/
scripts/ postbuild-sw.mjs (precache injection), serve.mjs, gen-icons.mjs
tests/   vitest specs
```

### Game adapter interface (`src/core/adapter.ts`)

```ts
interface GameDefinition {
  id; name; shortName; status: "available" | "coming-soon"; tagline; accent;
  modes: { id; label; description; href }[];   // rendered on the home page
  engine?: GameEngine<TCard, TDeck, TState, TAction>;
}
interface GameEngine<TCard, TDeck, TState, TAction> {
  rules: { deckSize; maxCopies; openingHand; lifeCount; mulligans };
  cardNumberPattern: RegExp;                    // fed to core/decklist-parser
  lookupCard(deck, number); placeholderCard(number, name?);
  sampleDecks; validateDeck(deck); parseDecklist(text);
  createInitialState(deck, { seed, goingFirst }); reduce(state, action);
}
```

The shell (home page, PWA, storage, parser, hypergeometric maths, undo) only knows this contract. Rules, UI boards and card data stay inside `src/games/<game>/`.

## Add a new game (e.g. Dragon Ball Masters, One Piece)

1. **Create `src/games/<game-id>/`** and copy the Fusion World or One Piece module shape: `types.ts`, `rules.ts`, `cards.ts`, `decks.ts`, `card-db.ts`, `engine.ts`, `validate.ts`, `import.ts`, `index.ts`, `ui/`.
2. **Model state** as plain serialisable data. Put card instances in zones as `CardInstance {uid, id}` and keep the RNG state (`rng: number`) inside the state. Never call `Math.random()` in an engine; use `shuffle(items, state.rng)` from `core/rng`.
3. **Write the reducer** with the signature `applyAction(state, action) → { state, error? }`.
   - It must be **pure and immutable**: return new objects, and never mutate.
   - On a rejected action, return the **same state reference** plus an `error` string. The undo history uses reference equality to skip no-ops.
   - Export `reduce = (s, a) => applyAction(s, a).state`.
4. **Set the card-number regex** in `import.ts` (One Piece uses `/(?:OP\d{2}|ST\d{2}|EB\d{2}|PRB\d{2}|P)-\d{3}/`) and call `parseDecklist(text, { cardNumber, example })` from core. Pre-normalise format quirks the generic parser doesn't know (see `normaliseOPDecklist`). Unknown numbers become placeholder cards.
5. **Add sample decks** that are legal for that game, plus a test asserting their size and legality.
6. **Export a `GameDefinition`** from `index.ts` with `status: "available"`, its `modes` (hrefs such as `/<game-id>/solo/`) and `engine`. Register it in `src/games/registry.ts`. Mode ids must be unique across games because the home page renders `data-testid="mode-<id>"` (One Piece uses `op-solo`, `op-versus` …).
7. **Add routes** under `src/app/<game-id>/…/page.tsx`. Each one is a server component that renders `<ClientOnly><YourComponent/></ClientOnly>`, so localStorage can be read in `useState` initialisers.
8. **Reuse shared pieces** where they fit: `core/history` for undo, `core/storage` with `storageKey("<game-scope>", name)`, `core/hypergeometric` for a lab, and `components/ui`.
9. **Write tests** in `tests/<game>-*.test.ts` covering each rule. Deep-freeze states in them (`tests/helpers.ts`).
10. **Run** `npm test && npm run lint && npx tsc --noEmit && npm run build`. The service worker precache picks up new routes automatically at build time.

### Add a new card set (One Piece)

1. **Add card definitions** to `src/games/one-piece/cards.ts` with `card(number, name, type, colors, cost, power, counter, effect, extra)`. Use `extra` for `eventCounter`, `trigger`, `rush`, `blocker` and a leader `life` override.
2. **Check the number format** against `OP_CARD_NUMBER` in `import.ts`. A test checks every DB card matches it, has a colour, and uses a counter of 0, 1000 or 2000.

### Add a new card set (Fusion World)

1. **Add card definitions** to `src/games/fusion-world/cards.ts` with the `card(number, name, type, color, cost, power, comboPower, effect, extra)` helper. Leaders need `awakenedName` and `awakenedPower`, and `drawOnAttack` if it applies.
2. **Check the number format.** It must match `FW_CARD_NUMBER` in `import.ts` (currently `[A-Z]{1,4}\d{0,2}-\d{2,3}`, plus an optional `_p1` alt-art suffix, which is stripped).
3. **Use legal combo values:** combo power must be 0, 5000 or 10000 (a test enforces this), and card numbers must be unique.

Users can also add or override cards per deck at runtime in the deck builder, stored in `deck.customCards`.

## Rules conventions (Fusion World, Phase 1)

- **Setup:** shuffle, draw 6, then put the top 8 into Life. The Life cards are dealt at setup, before the mulligan.
- **Mulligan:** exactly one, and only while `turn === 0`. The whole hand is shuffled back into the deck (Life is untouched), then 6 are drawn.
- **`START_TURN`:**
  - `turn += 1`, and the once-per-turn charge flag resets.
  - Untap the leader, all energy and all battle cards, and clear temporary buffs.
  - Move leftover combo cards to the drop area.
  - Draw 1, except on turn 1 for the player going first.
- **Charge:** once per turn from hand to active energy. `override: true` bypasses the limit.
- **Energy marker:** the player going second gets one. It is spent explicitly with `USE_ENERGY_MARKER`, or automatically when a payment is exactly one short.
- **Damage:** `TAKE_LIFE` moves the top Life card to hand. Taking damage at 0 life sets `lifeOut`; drawing from an empty deck sets `deckedOut`. Both are flags only, so play can continue.
- **Awaken:** allowed only when Life ≤ `FW_RULES.awakenLifeThreshold` (4) and not already awakened. Uses the leader's `awakenedPower`.
- **Total power** = the focused card's base power (leader front or awakened, or a battle card) + its temporary buff + the sum of the combo area's `comboPower`.
- **Two-sided play:** `BEGIN` starts the first player's turn 1. `END_TURN` passes the turn and runs `START_TURN` for the other player. `PLAYER` actions touch only that player's state. One combined undo history covers the whole match.
- **Lab mulligan model:** P(hit in hand 1 OR hand 2), treating the mulligan as an independent fresh draw: `1 − (1 − p)²`.
- **Card data:** card effects are text only. The simulator does not automate effects; the player resolves them by hand using zone moves.

## Rules conventions (One Piece, Phase 2)

- **Setup:** shuffle, draw 5, then put the top N into Life, where N = `leaderLife(leader)`: the leader's explicit `life` if set, else 5 for a single-colour leader and 4 for a multi-colour leader. The DON!! deck starts at 10. (Real rules place Life after the mulligan; dealing it first is statistically equivalent and mirrors Fusion World.)
- **Mulligan:** exactly one, only while `turn === 0`. The hand is shuffled back and 5 are drawn; Life is untouched.
- **DON!! are counts**, not card instances: `donDeck`, `donActive`, `donRested` (cost area) and a `don` count on the leader and each character. Total DON!! is always 10.
- **`START_TURN`:** `turn += 1`, `myTurn = true`.
  - Refresh: all attached DON!! return to the cost area, every DON!! becomes active, the leader, characters and stage untap, buffs clear.
  - Draw 1, except on turn 1 for the player going first.
  - DON!! Phase: +1 on the first player's turn 1, otherwise +2, capped by what is left in the DON!! deck.
- **`END_TURN`** sets `myTurn = false`. Attached DON!! only add +1000 each while `myTurn` (or `powerOf(s, t, ownersTurn)`); they stay attached until your next Refresh.
- **Attach** (`ATTACH_DON`) needs active DON!! and your own turn. Costs are paid by resting active DON!! (`PLAY_CARD { pay: true }`).
- **Attacks** (`DECLARE_ATTACK`): never on the first player's turn 1 (no override), never on the opponent's turn, not while rested. A character played this turn needs `rush` (or `force: true`).
- **Character area** holds at most 5. Playing a 6th needs `replaceUid` (that character is trashed). A new Stage trashes the old one. Cards leaving the field return their attached DON!! to the cost area rested.
- **Counters:** a Character's `counter` (0/1000/2000) or an Event's `eventCounter`. `USE_COUNTERS` moves them to the trash and rests DON!! for the events' costs (`payEvents`, default true). The attack succeeds when attacker power ≥ defender power (`battleOutcome`).
- **Life & triggers:** `TAKE_LIFE` moves the top Life card to hand. If it has a `trigger` (and `checkTrigger !== false`) it becomes `pendingTrigger` instead, and the UI opens the trigger modal. `RESOLVE_TRIGGER` chooses `hand`, `trash` (activate) or `play` (Characters/Stages). `TAKE_LIFE` and `START_TURN` are rejected while a trigger is pending. Damage at 0 Life sets `lifeOut` (flag only).
- **Two-sided play:** like Fusion World, plus `END_TURN` ends the passing player's turn (`myTurn = false`) and `BATTLE { attacker, defender, counters }` resolves a cross-board attack: it rests the attacker, discards the defender's counters, then deals 1 damage (leader) or K.O.s the character on success.
- **Lab:** same hypergeometric maths with a 5-card hand, plus a character counter distribution (0/+1K/+2K) and a cost curve 0…10+.

## Coding conventions

- TypeScript `strict`. Engines are **pure reducers** with no React, DOM or time/random calls; any seed is passed in.
- There is no backend and no network at runtime. Persist only to localStorage through `core/storage`, using versioned keys `tcg-goldfish:v<N>:<scope>:<name>` and validators on load. If you change a persisted shape incompatibly, bump the version.
- Components that read localStorage render inside `<ClientOnly>`. Never read `window` during prerender.
- Tap targets are at least 44px (`min-h-11 min-w-11`). Layouts must have no horizontal scroll at 390px wide. Check both 390×844 and 1280×800.
- **Stable `data-testid`s** are used by Playwright QA, so don't rename them casually.
  - Solo/global: `draw`, `next-turn`, `mulligan`, `undo`, `reset`, `deck-select`, `go-first`, `go-second`, `mode-toggle-versus`, `mode-toggle-solo`.
  - Board: `take-life`, `awaken`, `leader-attack`, `draw-on-attack`, `combo-total` (carries `data-value`), `charge`, `charge-override`, `play-card`, `combo`, `hand-card`, `battle-card`, `energy-card` (carries `data-rested`), `drop-open`, `drop-modal`, `deck-open`, `deck-modal`, `life-count`, `deck-count`, `drop-count`.
  - In two-sided mode, board ids are prefixed `p1-` or `p2-`. Other two-sided ids: `perspective-p1`/`perspective-p2`, `first-p1`/`first-p2`, and `p1-board-mulligan`.
  - Decks: `deck-import-textarea`, `deck-import-button`, `deck-import-result`, `deck-import-error`, `card-editor`, `quick-add`.
  - Lab: `lab-p-open`, `lab-p-mull`, `lab-turn-table`, `cost-curve`, `combo-dist`.
  - Home: `mode-solo`, `mode-versus`, `mode-decks`, `mode-lab` (Fusion World); `mode-op-solo`, `mode-op-versus`, `mode-op-decks`, `mode-op-lab` (One Piece).
  - **One Piece** reuses the solo/global, deck and lab ids above (`draw`, `next-turn`, `mulligan`, `undo`, `reset`, `deck-select`, `go-first`, `go-second`, `mode-toggle-*`, `deck-import-*`, `card-editor`, `quick-add`, `lab-p-open`, `lab-p-mull`, `lab-turn-table`, `cost-curve`), plus:
    - Board: `leader`, `leader-attack`, `leader-don`, `leader-power` (`data-value`), `take-life`, `trigger-check`, `life-count`, `deck-count`, `deck-open`, `deck-modal`, `trash-count`, `trash-open`, `trash-modal`, `trash-to-hand`, `attack-warning`.
    - DON!!: `don-count` (carries `data-active`, `data-rested`, `data-deck`, `data-field`), `don-attach` (selected target), `rest-don`, `unrest-don`, `add-don`, `return-don`.
    - Field: `character-slot` ×5 (`data-index`, `data-filled`), `character-card`, `character-ko`, `stage` (`data-filled`), `stage-card`, `target-actions`, `attack`, `toggle-rest`.
    - Hand: `hand-card`, `play-card`, `play-free`, `discard`, `replace-select`.
    - Calculator: `battle-calc`, `calc-mode-attack`, `calc-mode-defend`, `attack-power`, `opp-power`, `incoming-power`, `defense-power`, `counter-option`, `counter-total` (`data-value`), `battle-result` (`data-success`), `use-counters`.
    - Triggers: `trigger-modal`, `trigger-activate`, `trigger-play`, `trigger-hand`, `trigger-undo` (the modal covers the bottom bar).
    - Two-sided: board ids prefixed `p1-`/`p2-`, plus `match-battle`, `battle-attacker`, `battle-defender`, `match-counter-option`, `match-counter-total`, `match-battle-result`, `match-battle-resolve`.
    - Lab: `counter-dist`, `counter-summary`.
- The service worker is registered only in production. `public/sw.js` is a template; `scripts/postbuild-sw.mjs` injects the precache list and a content-hash version into `out/sw.js`.
- Git: commit locally on feature branches. Collaborators (David, Alan and their agents) work through GitHub PRs.
