import { describe, expect, it } from 'vitest'
import { applyCard, draftSize, rollDraft } from './cards'
import {
  ALL_TILE_DEFS,
  ALL_UNIT_DEFS,
  CAMPAIGN_LENGTH,
  DRAFT_SIZE,
  TILE_DEFS,
  UNIT_DEFS,
  UNLOCKABLE_TILES,
  UNLOCKABLE_UNITS,
} from './data'
import { createTile, createUnit } from './entities'
import { createRng } from './rng'
import type { Card, GameState } from './types'

const makeState = (): GameState => {
  const state: GameState = {
    phase: 'draft',
    day: 1,
    tick: 0,
    substep: 0,
    engaged: [],
    paused: false,
    speed: 1,
    gridSize: 4,
    attackDirection: 'north',
    enemyFaction: 'undead',
    nextId: 0,
    tiles: [],
    palette: {},
    selectedTileDefId: null,
    pickedUnitDefIds: [],
    units: [],
    attacks: [],
    assignments: {},
    battleEvents: [],
    battleEventIndex: 0,
    pendingEvents: [],
    eventIndex: 0,
    reports: [],
    draft: [],
    pendingCard: null,
    unlocks: [],
    fallReason: null,
    fallenUnits: 0,
    escapedGold: 0,
    mercenariesHired: 0,
    attackCharge: 0,
    notices: [],
    shop: [],
    cart: [],
    cityIndex: 0,
    cityResults: [],
    tileUnlocks: {},
    unitUnlocks: [],
    gold: 0,
    upgrades: [],
  }
  state.tiles.push(createTile(state, TILE_DEFS.wall, 0))
  state.units.push(createUnit(state, UNIT_DEFS.militia))
  return state
}

describe('rollDraft', () => {
  it('offers 3 distinct cards', () => {
    const draft = rollDraft(makeState(), createRng(5))
    expect(draft).toHaveLength(3)
    expect(new Set(draft.map((c) => c.effect.kind)).size).toBe(3)
  })

  it('recruit cards add extra units with a recruit bonus', () => {
    const state = makeState()
    const recruit = (draft: Card[]) => draft.find((c) => c.effect.kind === 'recruitUnit')!
    const card = recruit(rollDraft(state, createRng(5), 10, 1))
    expect(card.effect).toMatchObject({ count: 2 })
    expect(card.name).toContain('2x')
    const unitsBefore = state.units.length
    expect(applyCard(state, card)).toBe(true)
    expect(state.units).toHaveLength(unitsBefore + 2)
  })

  it('offers unlocked units again, but unique ones only once', () => {
    const uniqueIds = UNLOCKABLE_UNITS.filter((u) => u.unique).map((u) => u.id)
    expect(uniqueIds).toEqual(['captain', 'warlord', 'standardBearer'])

    const state = makeState()
    state.unitUnlocks = UNLOCKABLE_UNITS.map((u) => u.id)
    const offered = new Set<string>()
    for (let seed = 0; seed < 100; seed++) {
      for (const card of rollDraft(state, createRng(seed), 10)) {
        if (card.effect.kind === 'unlockUnit') offered.add(card.effect.unit.id)
      }
    }
    expect(offered.size).toBeGreaterThan(0)
    for (const id of uniqueIds) expect(offered.has(id)).toBe(false)
  })

  it('never recruits unique units already in the garrison', () => {
    const state = makeState()
    state.unitUnlocks = ['captain', 'warlord']
    state.units.push(createUnit(state, ALL_UNIT_DEFS.captain))
    const recruited = new Set<string>()
    for (let seed = 0; seed < 200; seed++) {
      for (const card of rollDraft(state, createRng(seed), 10)) {
        if (card.effect.kind === 'recruitUnit') recruited.add(card.effect.unit.id)
      }
    }
    expect(recruited.has('warlord')).toBe(true)
    expect(recruited.has('captain')).toBe(false)
  })

  it('never offers unique tiles that are already unlocked or picked this city', () => {
    const uniqueIds = UNLOCKABLE_TILES.filter((t) => t.unique).map((t) => t.id)
    expect(uniqueIds).toEqual(expect.arrayContaining(['infirmary', 'militiaCenter']))

    const state = makeState()
    state.tileUnlocks = Object.fromEntries(
      uniqueIds.filter((id) => id !== 'militiaCenter').map((id) => [id, 1]),
    )
    state.unlocks = [
      {
        id: 'picked',
        name: '',
        description: '',
        target: null,
        effect: { kind: 'unlockTile', tile: ALL_TILE_DEFS.militiaCenter },
        nextCity: true,
      },
    ]
    let offeredTiles = 0
    for (let seed = 0; seed < 200; seed++) {
      for (const card of rollDraft(state, createRng(seed))) {
        if (card.effect.kind !== 'unlockTile') continue
        offeredTiles++
        expect(uniqueIds).not.toContain(card.effect.tile.id)
      }
    }
    expect(offeredTiles).toBeGreaterThan(0)
  })

  it('offers no next-city cards in the last city', () => {
    const state = makeState()
    state.cityIndex = CAMPAIGN_LENGTH - 1
    for (let seed = 0; seed < 50; seed++) {
      expect(rollDraft(state, createRng(seed)).every((c) => !c.nextCity)).toBe(true)
    }
  })

  it('offers as many different cards as the draft size', () => {
    const state = makeState()
    for (let seed = 0; seed < 50; seed++) {
      const draft = rollDraft(state, createRng(seed), 4)
      expect(draft).toHaveLength(4)
      expect(new Set(draft.map((c) => c.name)).size).toBe(4)
    }
  })
})

describe('draftSize', () => {
  it('adds a card while a Granary stands', () => {
    const ids = { nextId: 0 }
    const wall = createTile(ids, TILE_DEFS.wall, 0)
    const granary = createTile(ids, ALL_TILE_DEFS.granary, 1)
    expect(draftSize([wall])).toBe(DRAFT_SIZE)
    expect(draftSize([wall, granary])).toBe(DRAFT_SIZE + 1)
    granary.health = 0
    expect(draftSize([wall, granary])).toBe(DRAFT_SIZE)
  })
})

describe('applyCard', () => {
  it('repairs a tile without exceeding max health', () => {
    const state = makeState()
    const tile = state.tiles[0]
    tile.health = 4
    const card: Card = {
      id: 'c',
      name: '',
      description: '',
      target: 'tile',
      effect: { kind: 'repairTile', amount: 4 },
      nextCity: false,
    }
    expect(applyCard(state, card, tile.id)).toBe(true)
    expect(tile.health).toBe(tile.def.health)
  })

  it('adds gold to the treasury', () => {
    const state = makeState()
    state.gold = 2
    const card: Card = {
      id: 'c',
      name: '',
      description: '',
      target: null,
      effect: { kind: 'gainGold', amount: 3 },
      nextCity: false,
    }
    expect(applyCard(state, card)).toBe(true)
    expect(state.gold).toBe(5)
  })

  it('records next-city cards in unlocks', () => {
    const state = makeState()
    const card: Card = {
      id: 'c',
      name: '',
      description: '',
      target: null,
      effect: { kind: 'unlockUnit', unit: UNIT_DEFS.knights },
      nextCity: true,
    }
    applyCard(state, card)
    expect(state.unlocks).toEqual([card])
  })

  it('fortifies a tile on top of its existing bonus', () => {
    const state = makeState()
    const tile = state.tiles[0]
    tile.bonusDefense = 1
    const card: Card = {
      id: 'c',
      name: '',
      description: '',
      target: 'tile',
      effect: { kind: 'fortifyTile', amount: 1 },
      nextCity: false,
    }
    expect(applyCard(state, card, tile.id)).toBe(true)
    expect(tile.bonusDefense).toBe(2)
  })

  it('rests a Warlord up to its raised endurance cap', () => {
    const state = makeState()
    const warlord = createUnit(state, ALL_UNIT_DEFS.warlord)
    warlord.endurance = 0
    state.units.push(warlord)
    state.fallenUnits = 2
    const card: Card = {
      id: 'c',
      name: '',
      description: '',
      target: 'unit',
      effect: { kind: 'restUnit', heal: 1 },
      nextCity: false,
    }
    expect(applyCard(state, card, warlord.id)).toBe(true)
    expect(warlord.endurance).toBe(ALL_UNIT_DEFS.warlord.endurance + 2)
  })

  it('rejects a targeted card without a valid target', () => {
    const state = makeState()
    const card: Card = {
      id: 'c',
      name: '',
      description: '',
      target: 'unit',
      effect: { kind: 'restUnit', heal: 1 },
      nextCity: false,
    }
    expect(applyCard(state, card, 'nope')).toBe(false)
  })
})
