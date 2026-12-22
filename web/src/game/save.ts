import { generateField, squadSize } from './battlefield'
import { createGame } from './game'
import { combatContext, prepareRaid, tileById, unitsOnAttack } from './queries'
import { muster, raidRules } from './raid'
import { isSavedState, loadState, saveState } from './serialize'
import { remainingPortion } from './ticks'
import type { GameState } from './types'

const SAVE_KEY = 'kingdom_defense.save'
/** Bump whenever the saved shape changes and add a migration from the previous version. */
export const SAVE_VERSION = 16
/** Longest a change waits before it is saved. */
export const SAVE_DELAY_MS = 1500

export interface SaveData {
  state: GameState
  seed: number
}

/** Upgrades the saved state of version `n` to version `n + 1`. Older versions are discarded. */
const MIGRATIONS: Record<number, (state: unknown) => unknown> = {
  // Version 8 kept whole definitions, version 9 keeps their ids.
  8: (state) => saveState(state as GameState),
  // Version 10 added the attack charge and notices.
  9: (state) => ({ ...(state as object), attackCharge: 0, notices: [] }),
  // Version 11 added upgrades and the shop, a fallen city's escaped gold is already in the treasury.
  10: (state) => {
    const s = state as { phase?: unknown; gold?: number; escapedGold?: number }
    const escaped = s.phase === 'cityFallen' ? (s.escapedGold ?? 0) : 0
    return { ...s, gold: (s.gold ?? 0) + escaped, upgrades: [], shop: [] }
  },
  // Version 12 added the shop cart.
  11: (state) => ({ ...(state as object), cart: [] }),
  // Version 13 counts mercenary hires per city.
  12: (state) => ({ ...(state as object), mercenariesHired: 0 }),
  // Terrain and remaining attack power need the restored building and unit definitions.
  13: (state) => state,
  // Fill squad rosters after the battlefield has been restored.
  14: (state) => state,
  // Preserve open terrain and positions. Only newly generated fields have street entrances.
  15: (state) => state,
}

function migrateSquads(state: GameState) {
  for (const attack of state.attacks) {
    const raid = attack.raid
    if (!raid) continue
    const field = state.tiles.find((tile) => tile.id === attack.tileId)?.field
    for (const enemy of raid.enemies) enemy.soldiers ??= squadSize(enemy.id, field?.seed)
    for (const [id, post] of Object.entries(raid.defenders)) post.soldiers ??= squadSize(id)
    for (const shot of raid.shots) shot.soldiers ??= 1
  }
}

function migrateRaids(state: GameState, seed: number) {
  if (state.phase === 'setup') return
  const game = createGame(seed, state)
  for (const tile of state.tiles) tile.field ??= generateField(tile, seed)
  for (const attack of state.attacks) {
    if (attack.raid) continue
    const tile = tileById(game, attack.tileId)
    if (!tile?.field) continue
    // The old ladders event already committed +3 attack on non-wall buildings.
    if (attack.event?.effect.kind === 'ladder' && !tile.field.wall) {
      attack.strength += 3
      delete attack.event
    }
    const raid = prepareRaid(game, attack)!
    if (attack.duration && attack.elapsed) {
      const left = (total: number) => remainingPortion(total, attack.elapsed, attack.duration!)
      const rules = raidRules(
        attack,
        tile,
        unitsOnAttack(game, attack.id),
        combatContext(game, tile, attack),
      )
      const guard = Math.min(rules.power, rules.defense)
      muster(raid, tile.field, { ...rules, power: left(guard) + left(rules.power - guard) })
      // Don't spawn the elapsed share again, even if this raid is later reinforced.
      raid.step = 1
      raid.delay = 0
      raid.committed = rules.power
      raid.blocked = guard - left(guard)
    }
    delete attack.duration
  }
}

/** The game in a parsed save, migrated to the current version, or null if it can't be used. */
export function parseSave(data: unknown): SaveData | null {
  if (typeof data !== 'object' || data === null) return null
  const { version, seed } = data as { version?: unknown; seed?: unknown }
  if (typeof version !== 'number' || typeof seed !== 'number') return null
  let state = (data as { state?: unknown }).state
  for (let v = version; v < SAVE_VERSION; v++) {
    const migrate = MIGRATIONS[v]
    if (!migrate || !state) return null
    try {
      state = migrate(state)
    } catch {
      return null
    }
  }
  if (version > SAVE_VERSION || !isSavedState(state)) return null
  const loaded = loadState(state)
  if (loaded && version < 14) migrateRaids(loaded, seed)
  if (loaded && version < 15) migrateSquads(loaded)
  return loaded && { state: loaded, seed }
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    return raw ? parseSave(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export function writeSave(state: GameState, seed: number) {
  try {
    const data = { version: SAVE_VERSION, seed, state: saveState(state) }
    localStorage.setItem(SAVE_KEY, JSON.stringify(data))
  } catch {
    // Storage unavailable or full, the game keeps running unsaved.
  }
}

/**
 * Batches saves: `schedule` writes once, at most `delay` ms after the first change,
 * `flush` writes at once.
 */
export function createSaver(write: () => void, delay = SAVE_DELAY_MS) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const flush = () => {
    clearTimeout(timer)
    timer = undefined
    write()
  }
  const schedule = () => {
    timer ??= setTimeout(flush, delay)
  }
  return { schedule, flush }
}
