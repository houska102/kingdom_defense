import { ALL_UNIT_DEFS } from './data'
import { createUnit } from './entities'
import { logLine, type Game } from './game'
import {
  attackOnTile,
  awaitingOrders,
  canEscape,
  canHireMercenary,
  currentEvent,
  currentNotice,
  isUnitLocked,
  mercenaryCost,
  tileById,
  unitById,
} from './queries'
import type { Tile } from './types'

export function unassignUnit(g: Game, unitId: string) {
  const { state } = g
  if (state.phase !== 'battle' || isUnitLocked(g, unitId)) return
  for (const attackId of Object.keys(state.assignments)) {
    state.assignments[attackId] = state.assignments[attackId].filter((id) => id !== unitId)
  }
}

/**
 * Sends a unit to an attack, moving it from an incoming one. Running fights take reinforcements,
 * rushed in at reduced strength.
 */
export function assignUnit(g: Game, unitId: string, attackId: string) {
  const { state } = g
  const attack = state.attacks.find((a) => a.id === attackId)
  if (
    state.phase !== 'battle' ||
    !unitById(g, unitId) ||
    !attack ||
    !state.assignments[attackId] ||
    isUnitLocked(g, unitId)
  ) {
    return
  }
  unassignUnit(g, unitId)
  state.assignments[attackId].push(unitId)
  if (attack.status === 'fighting') (attack.rushed ??= []).push(unitId)
}

/** Recalls the unit if it defends `attackId`, otherwise sends it there. */
export function toggleDefend(g: Game, unitId: string, attackId: string) {
  if (g.state.assignments[attackId]?.includes(unitId)) unassignUnit(g, unitId)
  else assignUnit(g, unitId, attackId)
}

/** Removes units from the garrison and from every attack they were sent to. */
export function removeUnits({ state }: Game, ids: Set<string>) {
  state.units = state.units.filter((u) => !ids.has(u.id))
  for (const attackId of Object.keys(state.assignments)) {
    state.assignments[attackId] = state.assignments[attackId].filter((id) => !ids.has(id))
  }
}

export function acknowledgeEvent(g: Game) {
  const { state } = g
  if (!currentEvent(g)) return
  state.eventIndex++
  if (state.eventIndex >= state.pendingEvents.length) {
    state.pendingEvents = []
    state.eventIndex = 0
  }
}

/** Drops the shown notice. The last one lets time run again unless new attacks wait for orders. */
export function acknowledgeNotice(g: Game) {
  const { state } = g
  if (!currentNotice(g)) return
  state.notices.shift()
  if (state.notices.length === 0 && state.phase === 'battle' && !awaitingOrders(g)) {
    state.paused = false
  }
}

export function hireMercenary(g: Game) {
  const { state, rng } = g
  const cost = mercenaryCost(g)
  if (!canHireMercenary(g) || cost === undefined) return
  const def = rng.pick(Object.values(ALL_UNIT_DEFS))
  state.gold -= cost
  state.units.push(createUnit(state, def))
  logLine(g, `Hired ${def.name} for ${cost} gold.`)
}

/** Removes the tile from the city, its hoard is kept for the next city. */
export function departTile(g: Game, tile: Tile) {
  const { state } = g
  const gold = tile.hoard ?? 0
  state.tiles = state.tiles.filter((t) => t.id !== tile.id)
  state.escapedGold += gold
  logLine(
    g,
    gold > 0
      ? `${tile.def.name} escaped with ${gold} gold for the next city.`
      : `${tile.def.name} escaped.`,
  )
}

/** Unattacked tiles leave at once, attacked ones toggle an escape order for the end of their fight. */
export function escapeTile(g: Game, tileId: string) {
  const tile = tileById(g, tileId)
  if (!tile || !canEscape(g, tile)) return
  if (attackOnTile(g, tile.id)) tile.escaping = !tile.escaping
  else departTile(g, tile)
}
