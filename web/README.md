# Kingdom Defense

Defend a kingdom one city at a time. Lay out each city, pick a garrison, then hold off attacks in a
real-time battle that pauses for your orders. Vue 3, TypeScript, Vite, and CanvasEngine for the city art.

## Commands

Run from `web/`:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm test` | Unit tests (vitest) |
| `npm run typecheck` | Type check (vue-tsc) |
| `npm run lint` | ESLint and Prettier check |
| `npm run format` | Prettier write |
| `npm run build` | Type check and production build |

CI runs lint, tests and build on every pull request. Pushes to `master` deploy to GitHub Pages.

## Layout

- `src/game/`: rules, no Vue. `store.ts` is the reactive facade the UI imports. It binds the
  domain modules (`setup`, `battle`, `orders`, `draft`, `campaignFlow`, `queries`) to one game.
  `createGame()` builds a fresh game for tests.
- `src/game/data/`: every definition table and balance number (tiles, units, enemies, events,
  cities, `balance.ts`). Edit these to tune the game.
- `src/game/save.ts`, `serialize.ts`: saves store definition ids, not whole definitions, so balance
  edits reach existing saves. Bump `SAVE_VERSION` and add a step to `MIGRATIONS` when the shape changes.
- `src/canvas/`: the city drawn on a canvas under the grid.
- `src/components/`: `desktop/` and `mobile/` shells, shared pieces everywhere else.
- `src/composables/`: game clock, board interaction, mobile switch.

## Docs

- [`Game_idea.txt`](../Game_idea.txt): game design.
- [`MOBILE_UI.md`](../MOBILE_UI.md): desktop vs mobile layouts.
- [`CANVAS_GRID.md`](../CANVAS_GRID.md): how the canvas grid is drawn.
