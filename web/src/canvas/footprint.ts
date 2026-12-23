import { WALL_JOINING_IDS } from '@/game/cityLayout'
import type { Direction } from '@/game/types'
import type { SceneTile } from './cityScene'
import { cellBox } from './horde'
import type { Rect } from './terrain'

/** Buildings sit above the cell centre, the stats overlay covers the bottom of the cell. */
export const BUILDING_LIFT = 0.055

export interface WallSize {
  /** Width of a wall section. */
  thickness: number
  /** Side of the square post in the middle of the cell. */
  post: number
}

export const WALL_SIZES: Record<string, WallSize> = {
  wall: { thickness: 0.26, post: 0.36 },
  bastion: { thickness: 0.36, post: 0.5 },
  stockade: { thickness: 0.22, post: 0.3 },
  lastBastion: { thickness: 0.36, post: 0.5 },
}

/** Both halves use the narrower section so the span fits under both posts. */
export function wallSection(side: Direction, id: string, neighbour = id) {
  const a = WALL_SIZES[id] ?? WALL_SIZES.wall
  const b = WALL_SIZES[neighbour] ?? WALL_SIZES.wall
  return {
    side,
    thickness: Math.min(a.thickness, b.thickness),
    texture: id === 'stockade' || neighbour === 'stockade' ? 'timber' : 'arm',
  }
}

/** Rect from the cell centre to the edge on `side`, `t` wide, as `[u1, v1, u2, v2]`. */
export function wallArm(side: Direction, t: number): [number, number, number, number] {
  const a = 0.5 - t / 2
  const b = 0.5 + t / 2
  switch (side) {
    case 'north':
      return [a, 0, b, 0.5]
    case 'south':
      return [a, 0.5, b, 1]
    case 'west':
      return [0, a, 0.5, b]
    case 'east':
      return [0.5, a, 1, b]
  }
}

/** Lift of a tile's drawing: wall-joined tiles stay centred so their wall arms meet the neighbours'. */
export const tileLift = (defId: string) =>
  defId in WALL_SIZES || WALL_JOINING_IDS.has(defId) ? 0 : BUILDING_LIFT

/** Body of each building as `[u1, v1, u2, v2]` inside its cell, before the lift. */
const BODIES: Record<string, [number, number, number, number]> = {
  keep: [0.08, 0.08, 0.92, 0.92],
  house: [0.27, 0.23, 0.73, 0.76],
  watchtower: [0.26, 0.27, 0.74, 0.7],
  barracks: [0.18, 0.18, 0.82, 0.82],
  ballista: [0.24, 0.24, 0.76, 0.76],
  refugeeCaravan: [0.25, 0.25, 0.75, 0.73],
  trebuchet: [0.26, 0.32, 0.74, 0.74],
  kennels: [0.22, 0.3, 0.78, 0.74],
}
const GENERIC_BODY: [number, number, number, number] = [0.2, 0.2, 0.8, 0.8]
const RUBBLE_BODY: [number, number, number, number] = [0.18, 0.24, 0.82, 0.7]

/** What a tile covers on the board, in board units: its body plus the wall sections it joins. */
export function tileFootprint(tile: SceneTile, gridSize: number): Rect[] {
  const cell = cellBox(tile.cell, gridSize)
  const lift = tileLift(tile.defId)
  const box = ([u1, v1, u2, v2]: [number, number, number, number]): Rect => ({
    x1: cell.x1 + u1,
    y1: cell.y1 - lift + v1,
    x2: cell.x1 + u2,
    y2: cell.y1 - lift + v2,
  })
  if (tile.ruined) return [box(RUBBLE_BODY)]
  const wall = WALL_SIZES[tile.defId]
  const arms = tile.links.map(({ side, thickness }) => box(wallArm(side, thickness)))
  if (wall) {
    const half = wall.post / 2
    return [box([0.5 - half, 0.5 - half, 0.5 + half, 0.5 + half]), ...arms]
  }
  return [box(BODIES[tile.defId] ?? GENERIC_BODY), ...arms]
}
