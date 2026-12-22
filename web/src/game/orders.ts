import { canDeploy, defaultPost, deploy } from './battlefield'
import { createUnit } from './entities'
import { logLine, type Game } from './game'
import {
  attackOnTile,
  awaitingOrders,
  canEscape,
  canHireMercenary,
  currentEvent,
  currentNotice,
  defs,
  isUnitLocked,
  mercenaryCost,
  prepareRaid,
  tileById,
  unitById,
} from './queries'
import type { Tile } from './types'

export function unassignUnit(g: Game, unitId: string) {
  const { state } = g
  if (state.phase !== 'battle' || isUnitLocked(g, unitId)) return
  detach(g, new Set([unitId]))
}

function detach(g: Game, ids: Set<string>) {
  const { state } = g
  for (const attack of state.attacks) {
    const assigned = state.assignments[attack.id]
    if (!assigned?.some((id) => ids.has(id))) continue
    state.assignments[attack.id] = assigned.filter((id) => !ids.has(id))
    for (const id of ids) delete attack.raid?.defenders[id]
    if (attack.rushed) attack.rushed = attack.rushed.filter((id) => !ids.has(id))
    if (attack.status === 'incoming') prepareRaid(g, attack)
  }
}

/**
 * Sends a unit to an attack, moving it from an incoming one. Running fights take reinforcements,
 * rushed in at reduced strength.
 */
export function assignUnit(g: Game, unitId: string, attackId: string, cell?: number) {
  const { state } = g
  const attack = state.attacks.find((a) => a.id === attackId)
  const tile = attack && tileById(g, attack.tileId)
  const unit = unitById(g, unitId)
  if (
    state.phase !== 'battle' ||
    !unit ||
    !tile?.field ||
    !attack ||
    !state.assignments[attackId] ||
    isUnitLocked(g, unitId)
  ) {
    return
  }
  if (!attack.raid) prepareRaid(g, attack)
  const destination = cell ?? defaultPost(tile, attack)
  if (!attack.raid || destination === undefined || !canDeploy(tile, attack, destination)) return
  unassignUnit(g, unitId)
  state.assignments[attackId].push(unitId)
  deploy(attack.raid, unit, destination)
  if (attack.status === 'fighting') (attack.rushed ??= []).push(unitId)
  prepareRaid(g, attack)
}

/** Recalls the unit if it defends `attackId`, otherwise sends it there. */
export function toggleDefend(g: Game, unitId: string, attackId: string) {
  if (g.state.assignments[attackId]?.includes(unitId)) unassignUnit(g, unitId)
  else assignUnit(g, unitId, attackId)
}

/** Removes units from the garrison and from every attack they were sent to. */
export function removeUnits(g: Game, ids: Set<string>) {
  g.state.units = g.state.units.filter((u) => !ids.has(u.id))
  detach(g, ids)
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
  const def = rng.pick(Object.values(defs(g).units))
  state.gold -= cost
  state.mercenariesHired++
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
