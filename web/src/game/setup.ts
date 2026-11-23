import { describeBattleEffect } from './battleEvents'
import { bonusRecruits } from './campaign'
import { ALL_TILE_DEFS, ALL_UNIT_DEFS, PREVENT_BATTLE_EVENT_COST } from './data'
import { createTile, createUnit } from './entities'
import { logLine, type Game } from './game'
import {
  battleModifier,
  canPickUnit,
  canPreventBattleEvent,
  canStartCity,
  currentBattleEvent,
  tileAt,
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
  const def = defId ? ALL_TILE_DEFS[defId] : undefined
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

export function toggleUnit(g: Game, defId: string) {
  const { state } = g
  const picked = state.pickedUnitDefIds
  const def = ALL_UNIT_DEFS[defId]
  if (picked.includes(defId)) {
    state.pickedUnitDefIds = picked.filter((id) => id !== defId)
  } else if (def && canPickUnit(g, def)) {
    picked.push(defId)
  }
}

export function startCity(g: Game) {
  const { state } = g
  if (!canStartCity(g)) return
  state.units = [
    ...state.pickedUnitDefIds.map((id) => ALL_UNIT_DEFS[id]),
    ...bonusRecruits(state.tiles),
  ].map((def) => createUnit(state, def))
  state.selectedTileDefId = null
  state.day = 1
  state.tick = 0
  state.paused = false
  state.attacks = []
  state.assignments = {}
  applyBattleEvents(g)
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
          state.units.push(createUnit(state, rng.pick(Object.values(ALL_UNIT_DEFS))))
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
