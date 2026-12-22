# Canvas city grid

The desktop and mobile boards use the same Canvas 2D renderer. The coordinates, interactive
cells, health bars and attack badges are HTML over the canvas. The siege inspector draws the
same scene with a different camera, without the grid overlay.

## Assets

`web/src/assets/` contains WebP sprites and textures adapted from `concepts/`. No concept
screenshots are loaded at runtime. `canvas/art.ts` resolves URLs through Vite and decodes
textures once for all views. The palette and portrait cards use the same URLs.

- Name a building sprite after its definition ID. Use transparent margins and no labels.
- Set the body in `canvas/footprint.ts` or use the default footprint. The first box determines
  the sprite bounds. Further boxes are connected wall sections. These same boxes determine
  where the fog stops and where attackers land.
- Each faction has an attacker sprite, a repeating `<faction>Fog` texture and a glow color
  in `canvas/drawTiles.ts`. `unitArt` maps garrison types to portrait families.

## State and drawing

1. `CityCanvas.vue` watches the reactive game state. `syncScene` in `canvas/cityScene.ts`
   updates the shared `battlefield`, including routes and siege positions.
2. `canvas/view.ts` manages a single animation frame loop. Each mounted canvas has a resize
   observer and a cached background at device resolution (capped at 2×). Placement, damage,
   resizing and the spread of fog invalidate the background. Static scenes stop requesting frames.
3. `drawCity` paints terrain, roads, fog, wall links and buildings. `drawSiege` paints the moving
   attackers and effects. `SiegeView.vue` uses the attack ID to focus on the point of contact.
4. The last unmount cancels the frame loop. Switching layouts does not reset the battle clock.

## Coordinates and layout

One drawing unit equals one cell. A frame of `FRAME_CELLS` (0.6 cells) surrounds the grid, so
the scale is `boardWidth / (gridSize + 2 * FRAME_CELLS)`. `CityGrid.vue` uses the same inset
for its clickable area. The approach, cliffs and fields rotate with the attack direction.

`game/cityLayout.ts` determines walls and roads. Standing walls and fortified buildings join
orthogonal neighbors and the cliffs on their flanks. Roads spread from the Keep through standing
non-wall tiles and can cross one wall via a gate. Destroyed tiles lose their links.

## Horde

`canvas/horde.ts` lays out fog over the approach and reachable open or destroyed cells. It uses
a 16×16 mask per cell and leaves a gap around standing footprints. When a breach opens,
`fogSpread` expands the mask over 0.8 ticks at the current speed. The renderer clips the faction
texture to that mask and lights its edge.

Each attack gets 4–30 fighters based on strength. The nearest horde position and target outline
determine the attack face. Positions stay fixed through other breaches. Incoming attacks show
orders; fighters charge over the first tick, press against the target, then retreat over one tick.
Battle time follows speed and pause; real time drives particles and fog expansion.

Run `npm test` in `web/` for layout, footprint, horde, texture coverage and Vue rendering checks.
