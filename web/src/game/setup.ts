import { describeBattleEffect } from './battleEvents'
import { generateField } from './battlefield'
import { bonusRecruits } from './campaign'
import { PREVENT_BATTLE_EVENT_COST } from './data'
import { createTile, createUnit } from './entities'
import { logLine, type Game } from './game'
import {
  battleModifier,
  canPickUnit,
  canPreventBattleEvent,
  canStartCity,
  currentBattleEvent,
  defs,
  pickedCopies,
  tileAt,
  tileDef,
  unitDef,
} from './queries'

export function acknowledgeBattleEvent(g: Game) {
  if (currentBattleEvent(g)) g.state.battleEventIndex++
}

export function preventBattleEvent(g: Game) {
  const { state } = g
  const event = currentBattleEvent(g)
  if (!event || !canPreventBattleEvent(g)) return
  state.battleEvents.splice(state.battleEventIndex, 1)
  state.gold -= PREVENT_BATTLE_EVENT_COST
  logLine(g, `Prevented [${event.title}] for ${PREVENT_BATTLE_EVENT_COST} gold.`)
}

export function selectTileDef({ state }: Game, defId: string | null) {
  state.selectedTileDefId = state.selectedTileDefId === defId ? null : defId
}

export function placeTile(g: Game, cell: number, defId = g.state.selectedTileDefId) {
  const { state } = g
  const def = defId ? tileDef(g, defId) : undefined
  if (!defId || !def || tileAt(g, cell) || (state.palette[defId] ?? 0) <= 0) return
  state.tiles.push(createTile(state, def, cell))
  state.palette[defId]--
  if (state.palette[defId] === 0 && state.selectedTileDefId === defId)
    state.selectedTileDefId = null
}

export function removeTile(g: Game, cell: number) {
  const { state } = g
  const tile = tileAt(g, cell)
  if (!tile || tile.prebuilt) return
  state.tiles = state.tiles.filter((t) => t !== tile)
  state.palette[tile.def.id] = (state.palette[tile.def.id] ?? 0) + 1
}

/** Adds another copy of `defId` to the picked garrison, if one is left in the pool. */
export function pickUnit(g: Game, defId: string) {
  const def = unitDef(g, defId)
  if (def && canPickUnit(g, def)) g.state.pickedUnitDefIds.push(defId)
}

/** Drops one picked copy of `defId`. */
export function unpickUnit({ state }: Game, defId: string) {
  const index = state.pickedUnitDefIds.lastIndexOf(defId)
  if (index >= 0) state.pickedUnitDefIds.splice(index, 1)
}

/** Toggles copy number `copy` (0-based) of `defId`: drops a copy if it is picked, else adds one. */
export function toggleUnit(g: Game, defId: string, copy = 0) {
  if (pickedCopies(g, defId) > copy) unpickUnit(g, defId)
  else pickUnit(g, defId)
}

export function startCity(g: Game) {
  const { state } = g
  if (!canStartCity(g)) return
  const { units } = defs(g)
  state.units = [
    ...state.pickedUnitDefIds.map((id) => units[id]),
    ...bonusRecruits(state.tiles, state.upgrades),
  ].map((def) => createUnit(state, def))
  state.selectedTileDefId = null
  state.day = 1
  state.tick = 0
  state.paused = false
  state.attacks = []
  state.assignments = {}
  applyBattleEvents(g)
  for (const tile of state.tiles) tile.field = generateField(tile, g.rng.seed())
  state.phase = 'battle'
}

/** Applies the one-time effects of the battle events and the battle-long tile defense. */
function applyBattleEvents(g: Game) {
  const { state, rng } = g
  for (const event of state.battleEvents) {
    const effect = event.effect
    switch (effect.kind) {
      case 'gold':
        state.gold += effect.amount
        break
      case 'recruits':
        for (let i = 0; i < effect.amount; i++) {
          state.units.push(createUnit(state, rng.pick(Object.values(defs(g).units))))
        }
        break
      case 'unitHealthLoss':
        for (const unit of state.units) unit.health = Math.max(1, unit.health - effect.amount)
        break
      case 'tileDamage':
        for (const tile of rng.shuffle(state.tiles).slice(0, effect.count)) {
          tile.health = Math.max(1, tile.health - effect.amount)
        }
        break
    }
    logLine(g, `[${event.title}] ${describeBattleEffect(effect)}.`)
  }
  for (const tile of state.tiles) tile.bonusDefense = battleModifier(g, 'tileDefense')
}
