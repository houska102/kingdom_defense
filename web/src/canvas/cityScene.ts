import { signal } from 'canvasengine'
import { flankSides, isWall, roadLinks, wallLinks } from '@/game/cityLayout'
import type { Direction, Tile } from '@/game/types'

export { FRAME_CELLS } from './terrain'

export interface SceneTile {
  cell: number
  defId: string
  ruined: boolean
  /** Sides joined to a neighbouring wall or a cliff, only set on wall and fortified tiles. */
  links: Direction[]
  /** Directions of the roads passing through a wall tile. */
  gates: GateAxis[]
}

export type GateAxis = 'northSouth' | 'eastWest'

export interface Scene {
  tiles: SceneTile[]
  roads: [number, number][]
}

/** Width and height of the square canvas, in CSS pixels. */
export const sceneSize = signal(0)
export const sceneGrid = signal(4)
export const sceneTiles = signal<SceneTile[]>([])
export const sceneRoads = signal<[number, number][]>([])
/** Side the enemy attacks from, the terrain opens towards it. */
export const sceneDirection = signal<Direction>('north')

export function buildScene(tiles: Tile[], gridSize: number, direction: Direction): Scene {
  const walls = wallLinks(tiles, gridSize, flankSides(direction))
  const roads = roadLinks(tiles, gridSize)
  const wallCells = new Set(tiles.filter(isWall).map((t) => t.cell))
  const gates = new Map<number, GateAxis[]>()
  for (const [a, b] of roads) {
    const axis: GateAxis = b - a === 1 ? 'eastWest' : 'northSouth'
    for (const cell of [a, b]) {
      if (!wallCells.has(cell)) continue
      const axes = gates.get(cell) ?? []
      if (!axes.includes(axis)) gates.set(cell, [...axes, axis])
    }
  }
  return {
    tiles: tiles.map((tile) => ({
      cell: tile.cell,
      defId: tile.def.id,
      ruined: tile.health <= 0,
      links: walls.get(tile.cell) ?? [],
      gates: gates.get(tile.cell) ?? [],
    })),
    roads,
  }
}

/** Sets the signal only when its value changed: every set redraws each layer that reads it. */
function update<T>(target: { (): T; set(value: T): void }, value: T) {
  if (JSON.stringify(target()) !== JSON.stringify(value)) target.set(value)
}

export function syncScene(tiles: Tile[], gridSize: number, direction: Direction) {
  const scene = buildScene(tiles, gridSize, direction)
  update(sceneGrid, gridSize)
  update(sceneDirection, direction)
  update(sceneTiles, scene.tiles)
  update(sceneRoads, scene.roads)
}
