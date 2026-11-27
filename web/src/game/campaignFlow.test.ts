import { describe, expect, it } from 'vitest'
import { fallCity, nextCity, restart } from './campaignFlow'
import { CAMPAIGN_LENGTH, UNLOCKABLE_TILES, UNLOCKABLE_UNITS } from './data'
import { createGame } from './game'
import type { Card } from './types'

const unlockCards = (): Card[] => [
  {
    id: 'card-tile',
    name: '',
    description: '',
    target: null,
    effect: { kind: 'unlockTile', tile: UNLOCKABLE_TILES[0] },
    nextCity: true,
  },
  {
    id: 'card-unit',
    name: '',
    description: '',
    target: null,
    effect: { kind: 'unlockUnit', unit: UNLOCKABLE_UNITS[0] },
    nextCity: true,
  },
]

describe('fallCity', () => {
  it('records the city, applies next-city unlocks and stops the battle', () => {
    const g = createGame(1)
    g.state.phase = 'battle'
    g.state.day = 4
    g.state.unlocks = unlockCards()
    g.state.paused = true
    fallCity(g, 'The Keep was destroyed.')
    expect(g.state.phase).toBe('cityFallen')
    expect(g.state.cityResults).toEqual([
      { name: expect.any(String), days: 3, fallReason: 'The Keep was destroyed.' },
    ])
    expect(g.state.tileUnlocks[UNLOCKABLE_TILES[0].id]).toBe(1)
    expect(g.state.unitUnlocks).toEqual([UNLOCKABLE_UNITS[0].id])
    expect(g.state).toMatchObject({ attacks: [], pendingEvents: [], paused: false })
  })

  it('adds the escaped gold to the treasury and opens the shop', () => {
    const g = createGame(1)
    g.state.gold = 3
    g.state.escapedGold = 2
    fallCity(g, 'The Keep was destroyed.')
    expect(g.state.gold).toBe(5)
    expect(g.state.shop.length).toBeGreaterThan(0)
  })

  it('ends the campaign in the last city', () => {
    const g = createGame(1)
    g.state.cityIndex = CAMPAIGN_LENGTH - 1
    fallCity(g, 'Every tile was destroyed.')
    expect(g.state.phase).toBe('campaignOver')
    expect(g.state.shop).toEqual([])
  })
})

describe('nextCity', () => {
  it('moves on with the treasury, the escaped gold and the unlocks', () => {
    const g = createGame(1)
    g.state.gold = 3
    g.state.escapedGold = 2
    g.state.unlocks = unlockCards()
    fallCity(g, 'The Keep was destroyed.')
    nextCity(g)
    expect(g.state).toMatchObject({ phase: 'setup', cityIndex: 1, gold: 5, escapedGold: 0 })
    expect(g.state.unitUnlocks).toEqual([UNLOCKABLE_UNITS[0].id])
    expect(g.state.cityResults).toHaveLength(1)
  })

  it('does nothing before the city fell', () => {
    const g = createGame(1)
    nextCity(g)
    expect(g.state.cityIndex).toBe(0)
  })
})

describe('restart', () => {
  it('starts a fresh campaign with a new seed', () => {
    const g = createGame(1)
    g.state.cityIndex = 3
    g.state.gold = 9
    restart(g, 5)
    expect(g.state).toMatchObject({ cityIndex: 0, gold: 0, phase: 'setup', cityResults: [] })
    expect(g.rng.seed()).not.toBe(createGame(1).rng.seed())
  })

  it('leaves other games alone', () => {
    const a = createGame(1)
    const b = createGame(1)
    a.state.gold = 7
    restart(b, 2)
    expect(a.state.gold).toBe(7)
  })
})
