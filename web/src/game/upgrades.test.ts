import { describe, expect, it } from 'vitest'
import { fallCity, nextCity } from './campaignFlow'
import {
  ALL_TILE_DEFS,
  ALL_UNIT_DEFS,
  SHOP_PICKS,
  SHOP_PRICE_STEP,
  SHOP_SIZE,
  SUMMON_DEFS,
  UNIT_DEFS,
  UPGRADE_DEFS,
  UPGRADE_LOOKUP,
} from './data'
import { createGame, type Game } from './game'
import { garrisonPicks, tileAt } from './queries'
import { createRng } from './rng'
import { placeTile, startCity } from './setup'
import {
  buyUpgrade,
  defTables,
  goldAfterCart,
  ownedBuildings,
  rollShop,
  toggleCartUpgrade,
  upgradeCost,
} from './upgrades'

const fallenGame = (gold: number): Game => {
  const g = createGame(1)
  g.state.gold = gold
  fallCity(g, 'The Keep was destroyed.')
  return g
}

describe('catalog', () => {
  it('has unique ids and upgrades real buildings', () => {
    expect(new Set(UPGRADE_DEFS.map((u) => u.id)).size).toBe(UPGRADE_DEFS.length)
    for (const u of UPGRADE_DEFS) expect(ALL_TILE_DEFS[u.buildingId]).toBeDefined()
  })

  it('offers at least a full shop for the default buildings', () => {
    const owned = ownedBuildings({ tileUnlocks: {} })
    expect(UPGRADE_DEFS.filter((u) => owned.has(u.buildingId)).length).toBeGreaterThanOrEqual(
      SHOP_SIZE,
    )
  })
})

describe('rollShop', () => {
  it('only offers upgrades for owned buildings that were not bought', () => {
    for (let seed = 0; seed < 30; seed++) {
      const progress = { tileUnlocks: { bastion: 1 }, upgrades: ['citadel'] }
      const owned = ownedBuildings(progress)
      const shop = rollShop(progress, createRng(seed))
      expect(shop.length).toBeLessThanOrEqual(SHOP_SIZE)
      expect(new Set(shop).size).toBe(shop.length)
      for (const id of shop) {
        expect(owned.has(UPGRADE_LOOKUP[id].buildingId)).toBe(true)
        expect(id).not.toBe('citadel')
      }
    }
  })
})

describe('upgradeCost', () => {
  it('rises every 3rd city', () => {
    const upgrade = UPGRADE_LOOKUP.citadel
    expect([0, 1, 2].map((i) => upgradeCost(upgrade, i))).toEqual(Array(3).fill(upgrade.cost))
    expect(upgradeCost(upgrade, 3)).toBe(upgrade.cost + SHOP_PRICE_STEP)
    expect(upgradeCost(upgrade, 6)).toBe(upgrade.cost + 2 * SHOP_PRICE_STEP)
  })
})

describe('buyUpgrade', () => {
  it('spends gold and records the upgrade once', () => {
    const g = fallenGame(50)
    const id = g.state.shop[0]
    const price = upgradeCost(UPGRADE_LOOKUP[id], g.state.cityIndex)
    buyUpgrade(g, id)
    buyUpgrade(g, id)
    expect(g.state.upgrades).toEqual([id])
    expect(g.state.gold).toBe(50 - price)
  })

  it('needs enough gold and an offered upgrade', () => {
    const g = fallenGame(0)
    buyUpgrade(g, g.state.shop[0])
    const notOffered = UPGRADE_DEFS.find((u) => !g.state.shop.includes(u.id))!
    g.state.gold = 50
    buyUpgrade(g, notOffered.id)
    expect(g.state.upgrades).toEqual([])
  })

  it('only works while the city has fallen', () => {
    const g = createGame(1)
    g.state.gold = 50
    g.state.shop = ['citadel']
    buyUpgrade(g, 'citadel')
    expect(g.state.upgrades).toEqual([])
  })
})

describe('shop cart', () => {
  it('toggles upgrades without spending gold', () => {
    const g = fallenGame(50)
    const id = g.state.shop[0]
    toggleCartUpgrade(g, id)
    expect(g.state.cart).toEqual([id])
    expect(g.state.gold).toBe(50)
    expect(g.state.upgrades).toEqual([])
    toggleCartUpgrade(g, id)
    expect(g.state.cart).toEqual([])
  })

  it('only takes what the treasury can pay for together', () => {
    const [first, second] = UPGRADE_DEFS
    const g = fallenGame(0)
    g.state.shop = [first.id, second.id]
    g.state.gold = upgradeCost(first, g.state.cityIndex)
    toggleCartUpgrade(g, first.id)
    toggleCartUpgrade(g, second.id)
    expect(g.state.cart).toEqual([first.id])
    expect(goldAfterCart(g)).toBe(0)
  })

  it(`takes at most ${SHOP_PICKS} upgrades`, () => {
    const g = fallenGame(1000)
    g.state.shop = UPGRADE_DEFS.slice(0, SHOP_PICKS + 1).map((u) => u.id)
    for (const id of g.state.shop) toggleCartUpgrade(g, id)
    expect(g.state.cart).toEqual(g.state.shop.slice(0, SHOP_PICKS))
  })

  it('buys the cart when the next city starts', () => {
    const g = fallenGame(50)
    const id = g.state.shop[0]
    const price = upgradeCost(UPGRADE_LOOKUP[id], g.state.cityIndex)
    toggleCartUpgrade(g, id)
    nextCity(g)
    expect(g.state.upgrades).toEqual([id])
    expect(g.state.gold).toBe(50 - price)
    expect(g.state.cart).toEqual([])
  })
})

describe('upgraded definitions', () => {
  it('leave the base definitions alone', () => {
    const tables = defTables(['citadel', 'royalGuard'])
    expect(tables.tiles.keep.defense).toBe(ALL_TILE_DEFS.keep.defense + 2)
    expect(tables.units.knights.strength).toBe(UNIT_DEFS.knights.strength + 1)
    expect(ALL_TILE_DEFS.keep.defense).toBe(3)
    expect(defTables([]).tiles.keep).toBe(ALL_TILE_DEFS.keep)
  })

  it('reach the next city: Militia Barracks doubles the recruits and strengthens Militia', () => {
    const g = createGame(1)
    g.state.tileUnlocks = { militiaCenter: 1 }
    g.state.upgrades = ['militiaBarracks']
    fallCity(g, 'The Keep was destroyed.')
    nextCity(g)
    g.state.palette = { keep: 1, militiaCenter: 1, house: 2 }
    placeTile(g, 0, 'keep')
    placeTile(g, 1, 'militiaCenter')
    placeTile(g, 2, 'house')
    placeTile(g, 3, 'house')
    expect(tileAt(g, 1)?.def.description).toContain('2 Militia')
    g.state.pickedUnitDefIds = []
    g.state.battleEvents = []
    for (let i = 0; i < garrisonPicks(g); i++) g.state.pickedUnitDefIds.push('knights')
    startCity(g)
    const militia = g.state.units.filter((u) => u.def.id === 'militia')
    expect(militia).toHaveLength(4)
    expect(militia[0].def.strength).toBe(UNIT_DEFS.militia.strength + 1)
  })

  it('Drill Sergeants, Handlers and Apothecary change unit stats', () => {
    const tables = defTables(['drillSergeants', 'handlers', 'apothecary'])
    expect(tables.units.militia).toMatchObject({
      health: UNIT_DEFS.militia.health + 2,
      endurance: UNIT_DEFS.militia.endurance + 1,
    })
    expect(tables.units.paladins.health).toBe(ALL_UNIT_DEFS.paladins.health + 1)
    expect(tables.summons.warDog).toMatchObject({
      health: SUMMON_DEFS.warDog.health + 2,
      endurance: SUMMON_DEFS.warDog.endurance + 1,
    })
  })

  it('a retune keeps sentences added by other upgrades', () => {
    const chapel = defTables(['consecratedGround', 'cathedral']).tiles.chapel
    expect(chapel.description).toContain('25% more likely')
    expect(chapel.description).toContain('Undead')
    expect(chapel.passives).toEqual([
      { kind: 'goodEventBonus', amount: 0.25 },
      { kind: 'adjacentFactionReduction', faction: 'undead', amount: 2 },
    ])
  })

  it('Conscription adds a garrison pick', () => {
    const g = createGame(1)
    const before = garrisonPicks(g)
    g.state.upgrades = ['conscription']
    expect(garrisonPicks(g)).toBe(before + 1)
  })
})
