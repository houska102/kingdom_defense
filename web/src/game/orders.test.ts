import { describe, expect, it } from 'vitest'
import { ALL_TILE_DEFS, ALL_UNIT_DEFS } from './data'
import { createTile } from './entities'
import { createGame, type Game } from './game'
import { hireMercenary } from './orders'
import { canHireMercenary, canPickUnit, garrisonPool, mercenaryCost } from './queries'
import { placeTile, startCity, toggleUnit } from './setup'

/** A first city in battle with a standing Mercenary Camp (3 gold per hire). */
function campGame(gold: number): Game {
  const g = createGame(42)
  g.state.battleEvents = []
  placeTile(g, 13, 'keep')
  for (const def of garrisonPool(g)) {
    if (canPickUnit(g, def)) toggleUnit(g, def.id)
  }
  startCity(g)
  g.state.tiles.push(createTile(g.state, ALL_TILE_DEFS.mercenaryCamp, 7))
  g.state.gold = gold
  return g
}

describe('hireMercenary', () => {
  it('pays the camp price for one random known unit', () => {
    const g = campGame(5)
    const before = g.state.units.length
    expect(mercenaryCost(g)).toBe(3)

    hireMercenary(g)

    expect(g.state.gold).toBe(2)
    expect(g.state.units).toHaveLength(before + 1)
    expect(Object.keys(ALL_UNIT_DEFS)).toContain(g.state.units.at(-1)!.def.id)
    expect(g.state.reports[0].lines.at(-1)).toMatch(/^Hired .+ for 3 gold\.$/)
  })

  it('raises the price by 1 for every hire in the city', () => {
    const g = campGame(7)
    hireMercenary(g)
    expect(mercenaryCost(g)).toBe(4)
    hireMercenary(g)
    expect(g.state.gold).toBe(0)
    expect(mercenaryCost(g)).toBe(5)
  })

  it('does nothing without enough gold', () => {
    const g = campGame(2)
    const before = g.state.units.length
    expect(canHireMercenary(g)).toBe(false)

    hireMercenary(g)

    expect(g.state.gold).toBe(2)
    expect(g.state.units).toHaveLength(before)
  })

  it('needs a standing camp', () => {
    const g = campGame(10)
    g.state.tiles.find((t) => t.def.id === 'mercenaryCamp')!.health = 0
    expect(mercenaryCost(g)).toBeUndefined()

    hireMercenary(g)

    expect(g.state.gold).toBe(10)
  })
})
