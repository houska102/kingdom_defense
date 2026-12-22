import { reachableOpenCells } from '@/game/attacks'
import { state, tileById } from '@/game/store'
import type { Attack, Direction } from '@/game/types'
import { battlefield } from './cityScene'
import { cellCentre, chargeStart } from './horde'
import type { Point } from './terrain'

export function approachSide(centre: Point, start: Point): Direction {
  const dx = start.x - centre.x
  const dy = start.y - centre.y
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'east' : 'west'
  return dy > 0 ? 'south' : 'north'
}

export function attackSide(attack: Attack): Direction {
  const { gridSize, attackDirection } = state
  const cell = tileById(attack.tileId)?.cell
  if (cell === undefined) return attackDirection
  const start =
    battlefield.clusters.find((c) => c.id === attack.id)?.start ??
    chargeStart(cell, gridSize, attackDirection, [
      ...reachableOpenCells(state.tiles, attackDirection, gridSize),
    ])
  return approachSide(cellCentre(cell, gridSize), start)
}
