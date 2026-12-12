# TCG Goldfish

A fast, tactile **mock-hand & self-test ("goldfish") simulator** for trading card games that runs entirely in the browser. It works **offline**, so you can install it to your iPhone home screen and practise on a flight. It also works on desktop.

**Phase 1:** Dragon Ball Super Card Game **Fusion World**. **Phase 2:** **One Piece Card Game**.

> Card text and stats in the bundled sample decks are **concise reference data** for practice. They may differ from the printed cards. You can edit any card in **Decks** (edits are saved as custom overrides on your own deck).

## Features (Fusion World)

- **Solo Goldfish:** a 6-card opening hand, one mulligan, 8 life cards, no draw or attack on turn 1 for the player going first, a once-per-turn charge (with an override), an energy marker for the player going second, leader awakening at 4 or fewer life, and draw-on-attack.
  - Zones: battle area (rest/untap, buffs), combo area with a **live total-power calculator**, energy (tap to rest or untap, pay N), life, hand, drop area (inspect and recover), and deck (peek top N, search, shuffle).
  - Keyboard shortcuts: **D** draw · **N** next turn · **M** mulligan · **Z** undo · **R** reset. Shortcuts are ignored while you type.
- **Two-Sided Self-Test:** P1 and P2 each have a fully independent state. You choose who goes first. Desktop shows a split board; on a phone you switch between players with a hot-seat P1/P2 toggle. One combined undo history covers both players.
- **Undo** for every action (up to 100 steps). Reset clears the history.
- **Decks & Import:** paste decklists in common formats (`4x FB01-001 Name`, `4 FB01-001`, `FB01-001 x4`, `4 Name (FB01-001)`, `Leader:` lines or sections, comments, CRLF). Each bad line gets its own error. Unknown card numbers become editable placeholder cards. The deck has a card editor and quick-add, and decks are saved in localStorage.
- **Opening Hand & Curve Lab:** exact hypergeometric odds (BigInt) for a card, a cost bucket, combo cards or a card type:
  - in the opening 6
  - with one mulligan
  - by turn N, going first or second
  
  It also shows a cost-curve chart and a combo-value (0 / +5K / +10K) chart.
- Four sample decks: Red Son Goku Aggro, Blue Vegeta Control, Green Broly Ramp and Yellow Frieza Tempo. Each is 50 cards plus a leader.

## Features (One Piece)

- **Solo Goldfish:** a 5-card opening hand, one mulligan, and 5 Life for a single-colour leader or 4 for a multi-colour leader (a leader's own `life` value in the card data overrides this). The 10-card DON!! deck is handled for you:
  - The **Refresh Phase** untaps everything and returns all attached DON!! to the cost area as active.
  - The **Draw Phase** skips turn 1 for the player going first.
  - The **DON!! Phase** gives +1 on the first player's turn 1 and +2 on every other turn, until the DON!! deck runs out.
  - Attach active DON!! to the leader or a character (+1000 each, on your turn only) and rest DON!! to pay costs. You can also add DON!! from, or return DON!! to, the DON!! deck for card effects.
  - The player going first **cannot attack on turn 1**. A character needs Rush to attack the turn it was played.
  - Zones: leader, 5 character slots (playing a 6th asks which one to trash), stage, DON!! cost area, Life, hand, trash (inspect and recover) and deck (peek top N, search, shuffle).
  - **Take damage** moves the top Life card to hand. If the card has a **[Trigger]**, a trigger modal reveals it and you choose: activate (trash, or play it for a character), or add to hand.
  - **Battle & counter calculator.** In attack mode it shows your attacker's power (base + DON!! × 1000 + buffs) against an opponent's power. In defend mode it shows the incoming attack against your defender plus the +1000/+2000 character counters and event counters you select from hand. It tells you whether the attack succeeds (attacker ≥ defender), then sends the chosen counters to the trash and pays any event costs.
  - Keyboard shortcuts: **D** draw · **N** next turn · **M** mulligan · **Z** undo · **R** reset.
- **Two-Sided Play-vs-Self:** two isolated player states with one combined undo history. A cross-board **battle panel** pits the active player's attacker against the other player's defender and hand counters, then applies the damage or K.O. (triggers included).
- **Decks & Import:**
  - Accepts `4x OP01-016`, `4 OP01-016 Name`, OPTCGSim/Egman `4xOP01-016` (the leader is detected as the first `1x` line of a 51-card list), Limitless-style `4 Nami OP01-016`, `Leader:` lines, and section headers like `Character (40)`.
  - Unknown cards become editable placeholders. The card editor covers colours, counter, event counter, trigger, Rush/Blocker and the leader's life.
- **Curve Lab:** exact odds for a 5-card opening hand, with one mulligan, and by turn N (going first or second), for a card, a cost bucket, counter characters, a card type or [Trigger] cards. It also shows the cost curve and the character counter distribution (0 / +1K / +2K).
- Four sample decks: **Red Zoro Aggro** (OP01-001), **Blue/Black Sakazuki Control** (OP05-041, 4 life), **Green Bonney Rest** (OP07-019) and **Purple Luffy Ramp** (OP05-060). Each is 50 cards plus a leader.

> ⚠️ The sample lists are practice lists, not tournament-verified. Effects are never automated; resolve them by hand with the board controls.

Both labs model a mulligan as a fresh, independent opening hand after a miss. The turn tables count subsequent draws only once. The simulator deals Life before mulligans and keeps it in place.

## Card catalogs (offline)

Both games ship a **real card catalog** that is bundled into the static export, so lookups work offline:

| Game | File | Source |
| --- | --- | --- |
| Fusion World | `src/games/fusion-world/data/catalog.json` | Official Bandai card list, [dbs-cardgame.com/fw/en/cardlist](https://www.dbs-cardgame.com/fw/en/cardlist/) (every product category, plus one detail page per card) |
| One Piece | `src/games/one-piece/data/catalog.json` | [optcgapi.com](https://optcgapi.com/) `allSetCards`, `allSTCards` and `allPromos` |

When you import a decklist, or type or paste a number in **Quick-add** (e.g. `FB01-001`, `OP01-016`), the real cost, power, combo power or counter, colour, type and text are filled in. Unknown numbers, such as a set newer than your catalog, still become **editable placeholders**. Your own edits are stored per deck and always win over the catalog.

**Refresh after a new set releases:**

```bash
npm run sync-cards        # both games (Fusion World takes several minutes: ~2,300 detail pages, 8 at a time)
npm run sync-cards -- op  # One Piece only
npm run sync-cards -- fw  # Fusion World only
npm test                  # catalog tests check the shape, the counts and that the sample decks still resolve
```

Then commit the regenerated JSON. The script uses Node's built-in `fetch` with no extra dependencies. It retries politely and refuses to overwrite a catalog with fewer than 500 cards. It copies stats verbatim and never invents them.

> ⚠️ **Disclaimer:** card data comes from third-party and official public sources. It is provided for personal practice and may contain errors, or lag behind errata and new releases. TCG Goldfish is an unofficial fan tool and is not affiliated with or endorsed by Bandai, Toei Animation, Shueisha, Bird Studio or Eiichiro Oda. Card names and text belong to their respective owners.

## Run locally

Requires Node 20+ (tested on Node 24).

```bash
npm install
npm run dev          # http://localhost:3200 (service worker disabled in dev)
```

## Checks

```bash
npm test             # vitest run (both engines, matches, parsers, hypergeometric, storage)
npm run lint         # eslint
npm run typecheck    # tsc --noEmit
npm run build        # static export → out/  + generates the offline precache in out/sw.js
npm run test:browser # after build, using installed Chrome or CHROME_PATH on port 3281
```

## Build & serve the static site

```bash
npm run build
npm start            # serves out/ at http://localhost:3210 (PORT=xxxx npm start to change)
```

`npm start` uses `scripts/serve.mjs`, a zero-dependency static server. Any static server works, e.g. `npx serve out`.

## Deploy

The app is a **pure static site** in `out/`, with no backend.

- **Vercel:** import the repo. The framework preset is Next.js and the build command is `npm run build`. Vercel detects `output: "export"` and serves `out/`. Or run `npx vercel --prod`.
- **Netlify / Cloudflare Pages / GitHub Pages / S3:** set the build command to `npm run build` and the publish directory to `out`.
  - The site is served from the domain root (`/`) by default.
- **GitHub Pages** (live at <https://daluie287.github.io/tcg-goldfish/>): the site lives under the sub-path `/tcg-goldfish/`, so build with the base path set:

  ```bash
  npm run build:pages    # NEXT_PUBLIC_BASE_PATH=/tcg-goldfish → out/ (adds .nojekyll)
  npm run deploy:pages   # build:pages + push out/ to the gh-pages branch (scripts/deploy-pages.mjs)
  ```

  `NEXT_PUBLIC_BASE_PATH` (empty by default) sets the Next.js `basePath` and prefixes the manifest/icon links, the service worker registration and the precache list. `manifest.json` uses relative paths, so it works at either location. Pages is configured to serve the `gh-pages` branch from `/`; no GitHub Actions workflow is used.
- The service worker needs **HTTPS** (or `localhost`).

## Install on iPhone & use offline

1. Open the deployed URL in **Safari** on your iPhone.
2. Visit the home page once and wait a few seconds. The service worker precaches every page and asset in the background.
3. Tap **Share → Add to Home Screen**. The app opens full-screen as **TCG Goldfish**.
4. Turn on airplane mode. Everything still works, and your decks and in-progress games are kept on the device in localStorage.

When you're back online, the app picks up the new version automatically on the next launch. The cache is versioned by a content hash.

## Project layout

See [CLAUDE.md](./CLAUDE.md) for the architecture, the game adapter interface and the "add a new game" guide.
