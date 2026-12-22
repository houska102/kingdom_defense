import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateField } from './battlefield'
import { newCampaign } from './campaign'
import { ALL_TILE_DEFS, ENEMY_DEFS, EVENT_DEFS, UNIT_DEFS } from './data'
import { createTile, createUnit } from './entities'
import { createGame } from './game'
import { prepareRaid } from './queries'
import { createRng } from './rng'
import { createSaver, loadSave, parseSave, SAVE_VERSION, writeSave } from './save'
import { loadState, saveState } from './serialize'
import type { GameState } from './types'

const KEY = 'kingdom_defense.save'

/** A campaign in the middle of a battle, with every kind of definition in its state. */
function battleState(): GameState {
  const state = newCampaign(createRng(7))
  state.phase = 'battle'
  state.tiles.push(createTile(state, ALL_TILE_DEFS.wall, 5))
  state.tiles[0].field = generateField(state.tiles[0], 3)
  state.units.push(createUnit(state, UNIT_DEFS.militia))
  state.attacks.push({
    id: 'attack-1',
    tileId: state.tiles[0].id,
    strength: 6,
    merged: 0,
    status: 'fighting',
    elapsed: 1,
    tileDamageDealt: 1,
    enemy: ENEMY_DEFS[0],
    event: EVENT_DEFS[0],
  })
  state.assignments['attack-1'] = [state.units[0].id]
  prepareRaid(createGame(3, state), state.attacks[0])
  state.pendingEvents.push({ attackId: 'attack-1', event: EVENT_DEFS[0] })
  state.draft.push({
    id: 'card-1',
    name: 'Recruit Militia',
    description: '',
    target: null,
    effect: { kind: 'recruitUnit', unit: UNIT_DEFS.militia },
    nextCity: false,
  })
  return state
}

describe('save', () => {
  let store: Record<string, string>

  beforeEach(() => {
    store = {}
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, value: string) => {
        store[key] = value
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('round-trips the state and seed', () => {
    const rng = createRng(7)
    const state = battleState()
    writeSave(state, rng.seed())
    expect(loadSave()).toEqual({ state, seed: rng.seed() })
  })

  it('keeps definitions as ids', () => {
    writeSave(battleState(), 1)
    const saved = JSON.parse(store[KEY]).state
    expect(saved.tiles[0]).toMatchObject({ defId: expect.any(String) })
    expect(saved.tiles[0].def).toBeUndefined()
    expect(saved.attacks[0]).toMatchObject({ enemyId: ENEMY_DEFS[0].id, eventId: EVENT_DEFS[0].id })
    expect(saved.draft[0].effect).toEqual({ kind: 'recruitUnit', unitId: 'militia' })
  })

  it('loads the current definitions, not the ones the game was saved with', () => {
    const saved = saveState(battleState())
    const wall = saved.tiles.find((t) => t.defId === 'wall')!
    const loaded = loadState(JSON.parse(JSON.stringify(saved)))!
    expect(loaded.tiles.find((t) => t.id === wall.id)!.def).toBe(ALL_TILE_DEFS.wall)
  })

  it('migrates version 8 saves that kept whole definitions', () => {
    const state = battleState()
    const v8 = JSON.parse(JSON.stringify({ version: 8, seed: 3, state }))
    expect(parseSave(v8)).toEqual({ state, seed: 3 })
  })

  it('migrates version 9 saves without the attack charge and notices', () => {
    const state = battleState()
    const v9State: Record<string, unknown> = { ...saveState(state) }
    delete v9State.attackCharge
    delete v9State.notices
    const v9 = JSON.parse(JSON.stringify({ version: 9, seed: 3, state: v9State }))
    expect(parseSave(v9)).toEqual({ state, seed: 3 })
  })

  it('migrates version 10 saves without upgrades, crediting a fallen city its escaped gold', () => {
    const state = battleState()
    const v10State: Record<string, unknown> = {
      ...saveState(state),
      phase: 'cityFallen',
      gold: 3,
      escapedGold: 2,
    }
    delete v10State.upgrades
    delete v10State.shop
    const migrated = parseSave(
      JSON.parse(JSON.stringify({ version: 10, seed: 3, state: v10State })),
    )
    expect(migrated?.state).toMatchObject({ gold: 5, upgrades: [], shop: [] })
  })

  it('migrates version 11 saves without the shop cart', () => {
    const state = battleState()
    const v11State: Record<string, unknown> = { ...saveState(state) }
    delete v11State.cart
    const v11 = JSON.parse(JSON.stringify({ version: 11, seed: 3, state: v11State }))
    expect(parseSave(v11)).toEqual({ state, seed: 3 })
  })

  it('migrates version 12 saves without the mercenary hire count', () => {
    const state = battleState()
    const v12State: Record<string, unknown> = { ...saveState(state) }
    delete v12State.mercenariesHired
    const v12 = JSON.parse(JSON.stringify({ version: 12, seed: 3, state: v12State }))
    expect(parseSave(v12)).toEqual({ state, seed: 3 })
  })

  it('migrates a v13 battle without replaying the elapsed half or dropping orders', () => {
    const state = saveState(battleState())
    delete state.tiles[0].field
    const attack = state.attacks[0]
    delete attack.raid
    delete attack.eventId
    delete attack.enemyId
    attack.duration = 4
    attack.elapsed = 2
    const loaded = parseSave({ version: 13, seed: 3, state })!.state
    const live = loaded.attacks[0]
    expect(loaded.tiles[0].field?.wall).toBe(true)
    expect(live.raid?.defenders[loaded.units[0].id]).toBeDefined()
    expect(live.tileDamageDealt).toBe(1)
    expect(live.raid!.enemies.length - (3 - live.raid!.blocked)).toBe(2)
    expect(loaded.pendingEvents).toHaveLength(1)
    expect(live.duration).toBeUndefined()
  })

  it('loads tiles and units with the bought upgrades applied', () => {
    const state = battleState()
    state.upgrades = ['stoneRamparts', 'militiaBarracks']
    const loaded = loadState(JSON.parse(JSON.stringify(saveState(state))))!
    expect(loaded.tiles[0].def.health).toBe(ALL_TILE_DEFS.wall.health + 3)
    expect(loaded.units[0].def.strength).toBe(UNIT_DEFS.militia.strength + 1)
  })

  it('round-trips notices and the attack charge', () => {
    const state = battleState()
    state.attackCharge = 640
    state.notices.push({ title: 'Reinforcements arrive', text: 'More enemies.' })
    writeSave(state, 1)
    expect(loadSave()?.state).toEqual(state)
  })

  it('returns null without a save', () => {
    expect(loadSave()).toBeNull()
  })

  it('discards saves from a newer or unknown older version', () => {
    store[KEY] = JSON.stringify({ version: SAVE_VERSION + 1, seed: 1, state: {} })
    expect(loadSave()).toBeNull()
    store[KEY] = JSON.stringify({ version: 1, seed: 1, state: {} })
    expect(loadSave()).toBeNull()
  })

  it('discards corrupt saves', () => {
    store[KEY] = '{not json'
    expect(loadSave()).toBeNull()
  })

  it('discards saves missing fields the game needs', () => {
    const saved = saveState(battleState()) as Partial<ReturnType<typeof saveState>>
    delete saved.tiles
    expect(parseSave({ version: SAVE_VERSION, seed: 1, state: saved })).toBeNull()
  })

  it('discards saves that name definitions which no longer exist', () => {
    const saved = saveState(battleState())
    saved.units[0].defId = 'removedUnit'
    expect(parseSave({ version: SAVE_VERSION, seed: 1, state: saved })).toBeNull()
  })
})

describe('createSaver', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('writes once for a burst of changes, at most the delay after the first', () => {
    const write = vi.fn()
    const saver = createSaver(write, 1000)
    saver.schedule()
    vi.advanceTimersByTime(600)
    saver.schedule()
    saver.schedule()
    expect(write).not.toHaveBeenCalled()
    vi.advanceTimersByTime(400)
    expect(write).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    expect(write).toHaveBeenCalledTimes(1)
  })

  it('flush writes at once and cancels the pending write', () => {
    const write = vi.fn()
    const saver = createSaver(write, 1000)
    saver.schedule()
    saver.flush()
    expect(write).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5000)
    expect(write).toHaveBeenCalledTimes(1)
  })
})
