import { describe, expect, it } from 'vitest'
import {
  bonusRecruits,
  buildPalette,
  createCity,
  garrisonPicks,
  garrisonPool,
  gridSizeFor,
  isFreePick,
  mergeUnlocks,
  newCampaign,
  payUpkeep,
  upkeepOf,
} from './campaign'
import {
  ALL_TILE_DEFS,
  ALL_UNIT_DEFS,
  CITY_CONFIGS,
  DEFAULT_PALETTE,
  UNLOCKABLE_TILES,
  UNLOCKABLE_UNITS,
} from './data'
import { createTile, createUnit } from './entities'
import { createRng } from './rng'
import type { Card } from './types'

describe('bonusRecruits', () => {
  const build = (defIds: string[]) => {
    const ids = { nextId: 0 }
    return defIds.map((id, cell) => createTile(ids, ALL_TILE_DEFS[id], cell))
  }

  it('adds one Militia per standing House for a Militia Center', () => {
    const tiles = build(['militiaCenter', 'house', 'house', 'house', 'wall'])
    tiles[3].health = 0
    const recruits = bonusRecruits(tiles)
    expect(recruits.map((u) => u.id)).toEqual(['militia', 'militia'])
  })

  it('adds nothing without a Militia Center or when it is destroyed', () => {
    expect(bonusRecruits(build(['house', 'house']))).toEqual([])
    const tiles = build(['militiaCenter', 'house'])
    tiles[0].health = 0
    expect(bonusRecruits(tiles)).toEqual([])
  })
})

const tileCard = (i: number): Card => ({
  id: `t${i}`,
  name: '',
  description: '',
  target: null,
  effect: { kind: 'unlockTile', tile: UNLOCKABLE_TILES[i] },
  nextCity: true,
})

const unitCard = (i: number): Card => ({
  id: `u${i}`,
  name: '',
  description: '',
  target: null,
  effect: { kind: 'unlockUnit', unit: UNLOCKABLE_UNITS[i] },
  nextCity: true,
})

describe('garrisonPicks', () => {
  it('scales with the pool but never drops below 3', () => {
    expect(garrisonPicks(5)).toBe(3)
    expect(garrisonPicks(6)).toBe(3)
    expect(garrisonPicks(7)).toBe(4)
    expect(garrisonPicks(9)).toBe(5)
    expect(garrisonPicks(1)).toBe(3)
  })
})

describe('Sellswords upkeep', () => {
  const ids = { nextId: 0 }
  const sellswords = () => createUnit(ids, ALL_UNIT_DEFS.sellswords)

  it('are a free pick with upkeep', () => {
    expect(isFreePick(ALL_UNIT_DEFS.sellswords)).toBe(true)
    expect(isFreePick(ALL_UNIT_DEFS.militia)).toBe(false)
    expect(upkeepOf(ALL_UNIT_DEFS.sellswords)).toBe(1)
    expect(upkeepOf(ALL_UNIT_DEFS.militia)).toBe(0)
  })

  it('pays in order and dismisses the ones it cannot pay', () => {
    const militia = createUnit(ids, ALL_UNIT_DEFS.militia)
    const units = [sellswords(), militia, sellswords(), sellswords()]
    const result = payUpkeep(units, 2)
    expect(result.gold).toBe(0)
    expect(result.dismissed).toEqual([units[3]])
  })

  it('dismisses everyone with an empty treasury', () => {
    const units = [sellswords()]
    expect(payUpkeep(units, 0)).toEqual({ gold: 0, dismissed: units })
  })
})

describe('mergeUnlocks', () => {
  it('stacks tile and unit unlocks', () => {
    const first = mergeUnlocks({ tileUnlocks: {}, unitUnlocks: [] }, [tileCard(0), unitCard(0)])
    const second = mergeUnlocks(first, [tileCard(0), tileCard(1), unitCard(0)])
    expect(second.tileUnlocks).toEqual({ [UNLOCKABLE_TILES[0].id]: 2, [UNLOCKABLE_TILES[1].id]: 1 })
    expect(second.unitUnlocks).toEqual([UNLOCKABLE_UNITS[0].id, UNLOCKABLE_UNITS[0].id])
  })

  it('caps unique unit unlocks at 1', () => {
    const captainCard = (id: string): Card => ({
      id,
      name: '',
      description: '',
      target: null,
      effect: { kind: 'unlockUnit', unit: ALL_UNIT_DEFS.captain },
      nextCity: true,
    })
    const unlocks = mergeUnlocks({ tileUnlocks: {}, unitUnlocks: [] }, [
      captainCard('a'),
      captainCard('b'),
    ])
    expect(unlocks.unitUnlocks).toEqual(['captain'])
  })

  it('caps unique tile unlocks at 1', () => {
    const militiaCard = (id: string): Card => ({
      id,
      name: '',
      description: '',
      target: null,
      effect: { kind: 'unlockTile', tile: ALL_TILE_DEFS.militiaCenter },
      nextCity: true,
    })
    const first = mergeUnlocks({ tileUnlocks: {}, unitUnlocks: [] }, [militiaCard('a')])
    const second = mergeUnlocks(first, [militiaCard('b'), militiaCard('c')])
    expect(second.tileUnlocks.militiaCenter).toBe(1)
  })
})

describe('buildPalette', () => {
  it('adds unlocked copies on top of the defaults', () => {
    const palette = buildPalette({ wall: 1, bastion: 2 })
    expect(palette.wall).toBe(DEFAULT_PALETTE.wall + 1)
    expect(palette.bastion).toBe(2)
  })
})

describe('createCity', () => {
  it('carries unlocks into the next city and resets the rest', () => {
    const rng = createRng(1)
    const unlocks = mergeUnlocks({ tileUnlocks: {}, unitUnlocks: [] }, [tileCard(0), unitCard(1)])
    const city = createCity(
      { cityIndex: 1, cityResults: [], ...unlocks, gold: 5, upgrades: [] },
      42,
      rng,
    )

    expect(city.phase).toBe('setup')
    expect(city.gold).toBe(5)
    expect(city.unlocks).toEqual([])
    expect(city.palette[UNLOCKABLE_TILES[0].id]).toBe(1)
    expect(garrisonPool(city.unitUnlocks).map((u) => u.id)).toContain(UNLOCKABLE_UNITS[1].id)
    expect(city.nextId).toBeGreaterThanOrEqual(42)
  })

  it('places prebuilt tiles from the city config', () => {
    const index = CITY_CONFIGS.findIndex((c) => c.prebuilt.length > 0)
    const config = CITY_CONFIGS[index]
    const city = createCity(
      {
        cityIndex: index,
        cityResults: [],
        tileUnlocks: {},
        unitUnlocks: [],
        gold: 0,
        upgrades: [],
      },
      0,
      createRng(2),
    )
    expect(city.tiles).toHaveLength(config.prebuilt.length)
    city.tiles.forEach((tile, i) => {
      expect(tile.prebuilt).toBe(true)
      expect(tile.cell).toBe(config.prebuilt[i].y * city.gridSize + config.prebuilt[i].x)
      expect(tile.health).toBe(config.prebuilt[i].health ?? tile.def.health)
    })
  })

  it('has valid configs for every city', () => {
    expect(CITY_CONFIGS).toHaveLength(10)
    CITY_CONFIGS.forEach((_, cityIndex) => {
      const city = createCity(
        { cityIndex, cityResults: [], tileUnlocks: {}, unitUnlocks: [], gold: 0, upgrades: [] },
        0,
        createRng(cityIndex),
      )
      const cells = city.tiles.map((t) => t.cell)
      expect(new Set(cells).size).toBe(cells.length)
      for (const p of CITY_CONFIGS[cityIndex].prebuilt) {
        expect(p.x).toBeGreaterThanOrEqual(0)
        expect(p.y).toBeGreaterThanOrEqual(0)
        expect(p.x).toBeLessThan(city.gridSize)
        expect(p.y).toBeLessThan(city.gridSize)
      }
      expect(cells.every((c) => c >= 0 && c < city.gridSize ** 2)).toBe(true)
      expect(city.tiles.every((t) => t.def !== undefined)).toBe(true)
    })
  })

  it('rolls 2-3 battle events for every city', () => {
    CITY_CONFIGS.forEach((_, cityIndex) => {
      const city = createCity(
        { cityIndex, cityResults: [], tileUnlocks: {}, unitUnlocks: [], gold: 0, upgrades: [] },
        0,
        createRng(cityIndex),
      )
      expect(city.battleEvents.length).toBeGreaterThanOrEqual(2)
      expect(city.battleEvents.length).toBeLessThanOrEqual(3)
    })
  })

  it('grows the grid each third of the campaign', () => {
    const sizes = CITY_CONFIGS.map((_, i) => gridSizeFor(i))
    expect(sizes).toEqual([4, 4, 4, 4, 5, 5, 5, 6, 6, 6])
  })

  it('starts a new campaign at city 1 with no unlocks', () => {
    const state = newCampaign(createRng(3))
    expect(state.cityIndex).toBe(0)
    expect(state.tileUnlocks).toEqual({})
    expect(state.unitUnlocks).toEqual([])
    expect(state.gold).toBe(0)
  })
})
