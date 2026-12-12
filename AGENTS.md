# AGENTS.md

All agent and contributor instructions live in **[CLAUDE.md](./CLAUDE.md)**: architecture, the game adapter interface, the add-a-game guide, rules conventions, coding conventions, test commands and data-testids. Read it before making changes. Games live in `src/games/<game>/` (currently `fusion-world` and `one-piece`); each one's rules conventions and data-testids are listed in CLAUDE.md.

Quick checks: `npm test && npm run lint && npx tsc --noEmit && npm run build`
