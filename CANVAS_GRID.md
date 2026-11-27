# Canvas city grid

The city grid is drawn on a [CanvasEngine](https://canvasengine.net/) canvas (PixiJS underneath).
The canvas draws the city and the terrain around it. Stats, badges, highlights and clicks stay in the HTML cells on top of it.

## Layers

```
CityGrid.vue
├── CityCanvas.vue      canvas, absolutely positioned, pointer-events: none
└── .city-grid          HTML GridCell buttons, transparent, gap 0
```

- Cells sit flush (no gap) so each HTML cell lines up exactly with its canvas cell.
- `.city-grid` is padded by the terrain frame (`FRAME_CELLS`) so the cells sit over the city, not the terrain.
- `GridCell.vue` has no background of its own, only a dark fade at the bottom so the stats stay readable.
- Both the desktop and the mobile layout use `CityGrid`, so both get the canvas.

## Files

| File | Role |
| --- | --- |
| `web/src/game/cityLayout.ts` | Pure rules: which walls join, where roads go. Tested in `cityLayout.test.ts`. |
| `web/src/canvas/cityScene.ts` | Turns game tiles into scene data and holds it in CanvasEngine signals. |
| `web/src/canvas/terrain.ts` | Pure terrain layout around the city, rotated to the attack side. Tested in `terrain.test.ts`. |
| `web/src/canvas/horde.ts` | Pure horde layout, cluster sizes, charge starts, siege spots and timing. Tested in `horde.test.ts`. |
| `web/src/canvas/footprint.ts` | What each tile covers on the board (body plus wall sections), building lift and wall sizes shared with the drawings. |
| `web/src/canvas/CityScene.ce` | The CanvasEngine scene: six `Graphics` layers. |
| `web/src/canvas/drawTiles.ts` | All drawing code, plain Pixi `Graphics` calls. |
| `web/src/components/board/CityCanvas.vue` | Starts, resizes and destroys the canvas, feeds it the game state. |
| `web/src/canvas/ce.d.ts` | Lets TypeScript import `.ce` files. |

`vite.config.ts` registers the `@canvasengine/compiler` plugin, which compiles `.ce` files.

## Data flow

```
store.ts state (Vue reactive)
  -> watchEffect in CityCanvas.vue
  -> syncScene() / buildScene() in cityScene.ts
  -> signals: sceneTiles, sceneRoads, sceneGrid, sceneSize, sceneDirection
  -> draw functions in drawTiles.ts (re-run when a signal they read changes)

store.ts state.attacks / phase / tick
  -> watchEffect in CityCanvas.vue -> syncAttacks() -> signals: sceneHorde, sceneClusters
requestAnimationFrame loop in CityCanvas.vue (every frame)
  -> advanceTime() -> signal: sceneTime -> drawHorde, drawClusters
```

- CanvasEngine creates the Pixi app with `autoStart: false`, so `app.ticker` never fires. The horde
  clock runs on its own `requestAnimationFrame` loop instead.
- CanvasEngine only tracks the signals a `draw` function reads on its first run. Read every signal
  before an early return, or later changes to the skipped ones won't redraw the layer.

- `bootstrapCanvas` can't pass props to the root scene, so the signals are module-level and the draw
  functions import them directly.
- A `Graphics` `draw` function runs inside an effect: every signal it reads makes it redraw.
- Each scene tile carries: `cell`, `defId`, `ruined`, `links` (sides joined to walls) and `gates`
  (road axes crossing a wall).

## Scene layers (`CityScene.ce`)

Drawn bottom to top, each one redraws the whole board:

1. **Ground**: grass checkerboard with faint grid lines, city area only.
2. **Terrain**: everything around the city (see below). Above the ground so the cliff shadows fall onto the city grass.
3. **Roads**: dirt paths from cell centre to cell centre for every road link.
4. **Tiles**: every building, wall and ruin.
5. **Clusters**: the attacking dots. Redraws every frame while clusters exist.
6. **Horde**: the enemy fog (see below), above the clusters so they're hidden until they leave it.
   Redraws every frame while visible.

## Horde

- Shown during the battle and the end-of-day draft, hidden otherwise.
- **Horde**: a dense, solid mass of bodies in a dark, muted faction colour (`fogLayout` in `horde.ts`).
  - Mottled with seeded darker and lighter body blotches (22 per cell of area) that mill around slightly,
    softened by the blur so it reads as a packed crowd.
  - Covers the approach and every open cell the enemy can reach (`reachableOpenCells`, same as open
    flanks), so it pours into the city as the front tiles fall. Those cells always link to the approach
    through side-by-side neighbours, so the fog is one connected mass.
  - Built on a grid of sixteenth-cell sub-squares (`FOG_SUBDIVISIONS`), fine enough for the gaps
    below not to round up much, that also covers a ring of virtual
    cells around the city; the ring row on the enemy side is the approach.
  - The gap is measured to what standing tiles actually cover (`sceneHorde.footprints`, from
    `tileFootprint`), not to their cells. Each box gets `fogGap`: 0.3 of its short side, clamped to
    0.08..0.25 of a cell. Slim walls get 0.08 and the Keep gets 0.25. A standing cell without a footprint
    counts as covered whole.
  - A sub-square is fog when it keeps that gap to every box nearby (corners too) and either its cell is
    covered, or it's in a standing cell, in the strip between a covered neighbour and the front of the
    tile. So the horde presses up to walls and buildings from the side it stands on, but doesn't seep
    past them into the city.
  - The mask is cached while `fogLayout` gets the same `openCells` and `footprints` objects, so the
    per-frame redraw doesn't rebuild it.
  - Drawn as merged row runs of sub-squares. Every rim sub-square gets a small swell (circle whose
    radius breathes on real time) that only nudges into the gap.
  - **Spreading**: when a tile falls, the fog flows onto the new sub-squares from the fog it already
    had (`fogSpread`) instead of popping in. Each sub-square takes a seeded, uneven time to cross
    (±`SPREAD_JITTER`), and starts growing once the one it spreads from is covered, so the front
    surges and stalls unevenly. `syncAttacks` gives each new
    sub-square a real-time window (`sceneHorde.spread`); the whole spread takes `FOG_SPREAD_TICKS`
    (0.8 tick at the current speed), inside the 1 tick before a new cell can be attacked. While
    growing, a sub-square is a growing lump and its bodies grow with it. The first fog of a battle and
    fog that pulls back (a tile built on an open cell) still change at once.
  - Fully opaque, with a `BlurFilter` on the layer (soft edge, scales with the cell size). Clusters
    fade in through the blurred rim as they run out of the fog.
- **Clusters**: every attack gets a cluster of `3 + strength` dots (4..30), in a bright faction colour.
  - Start (`chargeStart`): the horde spot nearest to the target (in front of a lane or an open cell
    centre), shifted sideways by a seeded offset so clusters sharing it don't stack.
  - Siege (`siegeSpots`): every dot runs to its own spot pressed against the target's footprint
    (`tileFootprint`: the building body, or a wall post, plus every wall section the tile joins).
    - Spots line the outline facing the start and wrap up to 0.2 cell around its corners. Joined
      walls are covered along their whole section up to the cell edge.
    - Once the first row is full, more rows build up outwards into the gaps of the last. Spots stay inside
      the target cell sideways and behind, but rows may spill out towards the horde.
    - Always 30 spots, nearest to the start first. Dot `i` takes spot `i`, so a growing cluster keeps
      its old dots in place.
  - Start and spots are fixed when the cluster shows up, so it doesn't jump mid-fight.
  - `incoming`: gathers at the start.
  - `fighting`: charges over 1 tick (`CHARGE_TICKS`), so it lands on the fight's first hit.
    Landed dots stop hopping, then shove into the target along the outline's normal (`press`,
    2 shoves per tick on battle time) and shuffle a little sideways, until the fight ends.
  - Attack gone (fight over, tile fallen): retreats from wherever it is over 1 tick (`RETREAT_TICKS`),
    fades into the horde and is dropped.
  - Running: once it sets off, each dot hops (`hop`, up to `HOP_HEIGHT`, 5 hops per tick on battle time)
    with its own phase. Hops fade in as it sets off and out as it lands. Seen from above, a hop lifts the
    dot up the screen, makes it a bit bigger and leaves a shadow on the ground. Each dot also trails the
    cluster by a seeded lag (`staggered`, up to 15% of the route) but starts and lands with it, so the
    pack stretches while running.
- **Clocks** (`sceneTime`):
  - `battle`: in ticks, advances by `dt * speed / TICK_MS` only while `canTick()`. Charges and
    retreats freeze while paused and follow the 2x / 4x speed.
  - `real`: milliseconds, drives the fog and cluster wobble and the fade in, so they move while paused.

## Terrain

The city sits in a chokepoint, the enemy can only come in from the attack side.

- The board keeps its size. A frame of `FRAME_CELLS` (0.6 of a cell) wraps the grid on every side,
  so a cell is `size / (grid + 2 * FRAME_CELLS)` pixels. `cellAt()` adds the frame offset.
- `terrainLayout(gridSize, direction)` returns everything in board units (1 unit = 1 cell):
  - **Approach**: open trampled ground on the attack side, exactly as wide as the city, with a dirt
    track and pebbles.
  - **Cliffs**: both flanks, the full depth of the board (corners included). Boulders on top, a dark
    rock face and a shadow along the side facing the city.
  - **Fields**: crop patches (wheat, green, fallow) with furrows and hedges, behind the city between the cliffs.
- The layout is built as if the attack comes from the north, then rotated onto `sceneDirection`.
  Only points are rotated, so shading still comes from the top left.
- Positions are seeded by the grid size, so the terrain doesn't change between redraws.

## Walls

- Wall tiles: Wall, Bastion, Stockade, Last Bastion (`WALL_DEF_IDS`).
- Fortified buildings: Keep, Watchtower, Barracks, Ballista Tower (`WALL_JOINING_IDS`).
- A tile joins a neighbour (up, down, left, right) when both are standing and both are walls or fortified.
- A wall or fortified tile on a flank edge (the board sides across the attack direction, `flankSides`)
  also joins the cliff there, so walls can seal the chokepoint from rock to rock.
- A join is drawn as a wall section from the cell centre to the shared edge, so neighbours meet seamlessly.
- Wall and fortified tiles are drawn centred in their cell so their sections line up.
- Ruined tiles (0 health) don't join anything and are drawn as rubble.

## Roads

- Roads start at the Keep. Without a standing Keep there are no roads.
- A breadth-first search spreads from the Keep through standing non-wall tiles (fortified buildings included).
- Every adjacent pair of reached tiles gets a road segment.
- **Gates**: a single standing wall tile with a reached tile on one side and a standing non-wall tile
  directly opposite is crossed. Both segments through the wall are added.
- Two walls in a row, or a wall with nothing behind it, block the road. Ruined tiles block it too.
- Gates are only visible on the Stockade (a road passage with wooden gate leaves). Wall, Bastion
  and Last Bastion are drawn solid over the road.

## Drawing style

- Everything is seen from directly above: buildings are roofs with a small shadow down-right,
  lit from the top left.
- Helpers in `drawTiles.ts`: `gableRoof`, `hipRoof`, `cone`, `roundTower`, `squareMerlons`, `shadow`, `shade`.
- Coordinates are 0..1 inside a cell, `cellAt()` maps them to canvas pixels.
- Non-fortified buildings are lifted up a bit (`BUILDING_LIFT` in `footprint.ts`) because the stats
  overlay covers the bottom of the cell.
- When a drawing's outline changes, update its body box in `footprint.ts` too, so the siege still hugs it.
- Buildings without their own drawer get a hip roof coloured from a hash of their id.

| Tile | Drawing |
| --- | --- |
| Keep | Curtain wall, paved courtyard, slate roof in the middle, round corner towers |
| House | Red gable roof with a chimney |
| Watchtower | Round stone tower, ring of battlements, blue cone roof |
| Barracks | Walled compound: hall roof on top, training yard with a target below |
| Ballista Tower | Square tower with battlements, ballista on a wooden platform aimed north |
| Refugee Caravan | Covered wagon with wheels and a shaft |
| Wall / Bastion / Last Bastion | Stone post with battlements plus wall sections, Last Bastion has a red banner |
| Stockade | Wooden stakes, can show a gate |

## Canvas lifecycle (`CityCanvas.vue`)

- `bootstrapCanvas` runs on mount with `enableLayout: false`. CanvasEngine's flex layout would
  otherwise place the layers side by side instead of on top of each other.
- A `ResizeObserver` updates `sceneSize` and resizes the renderer, because the board width changes
  with the grid size and the layout, not only on window resize.
- On unmount the scene and the Pixi app are destroyed. An unmount during the async bootstrap is handled too.

## Notes

- CanvasEngine and Pixi add a ~1.1 MB chunk to the build (Vite warns about the size).
- `BootstrapOptions` types every Pixi option as required, hence the cast in `CityCanvas.vue`.
