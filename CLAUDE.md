# CLAUDE.md — TCG Goldfish

This file is for humans and coding agents (Claude, Codex and others). `AGENTS.md` points here.

## What this is

TCG Goldfish is an offline-first, 100% client-side Next.js (App Router) app for goldfishing and practising TCG hands. It is built as a static export (`output: "export"` → `out/`) and runs as a PWA with a service worker. There is **no backend**, so do not add API routes, server actions, or runtime server code.

Phase 1 covers Dragon Ball Super Fusion World. Phase 2 will add the One Piece TCG; a placeholder already exists in `src/games/one-piece`. Dragon Ball Masters and others may follow.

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
    decklist-parser.ts     # generic line parser, parameterised by a card-number RegExp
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
    one-piece/index.ts     # "coming-soon" GameDefinition (no engine yet)
  components/              # shared UI (Btn, Modal, TopBar, Toast, ClientOnly, SW register)
  app/                     # routes: /, /fusion-world/{solo,versus,decks,lab}/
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

1. **Create `src/games/<game-id>/`** and copy the Fusion World module shape: `types.ts`, `rules.ts`, `cards.ts`, `decks.ts`, `card-db.ts`, `engine.ts`, `validate.ts`, `import.ts`, `index.ts`, `ui/`.
2. **Model state** as plain serialisable data. Put card instances in zones as `CardInstance {uid, id}` and keep the RNG state (`rng: number`) inside the state. Never call `Math.random()` in an engine; use `shuffle(items, state.rng)` from `core/rng`.
3. **Write the reducer** with the signature `applyAction(state, action) → { state, error? }`.
   - It must be **pure and immutable**: return new objects, and never mutate.
   - On a rejected action, return the **same state reference** plus an `error` string. The undo history uses reference equality to skip no-ops.
   - Export `reduce = (s, a) => applyAction(s, a).state`.
4. **Set the card-number regex** in `import.ts`, for example `/(?:OP|ST|EB|PRB)\d{2}-\d{3}/` for One Piece, and call `parseDecklist(text, { cardNumber })` from core. Unknown numbers become placeholder cards.
5. **Add sample decks** that are legal for that game, plus a test asserting their size and legality.
6. **Export a `GameDefinition`** from `index.ts` with `status: "available"`, its `modes` (hrefs such as `/<game-id>/solo/`) and `engine`. Register it in `src/games/registry.ts`. For One Piece, replace the placeholder.
7. **Add routes** under `src/app/<game-id>/…/page.tsx`. Each one is a server component that renders `<ClientOnly><YourComponent/></ClientOnly>`, so localStorage can be read in `useState` initialisers.
8. **Reuse shared pieces** where they fit: `core/history` for undo, `core/storage` with `storageKey("<game-scope>", name)`, `core/hypergeometric` for a lab, and `components/ui`.
9. **Write tests** in `tests/<game>-*.test.ts` covering each rule. Deep-freeze states in them (`tests/helpers.ts`).
10. **Run** `npm test && npm run lint && npx tsc --noEmit && npm run build`. The service worker precache picks up new routes automatically at build time.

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
  - Home: `mode-solo`, `mode-versus`, `mode-decks`, `mode-lab`.
- The service worker is registered only in production. `public/sw.js` is a template; `scripts/postbuild-sw.mjs` injects the precache list and a content-hash version into `out/sw.js`.
- Git: commit locally on feature branches. Collaborators (David, Alan and their agents) work through GitHub PRs.
