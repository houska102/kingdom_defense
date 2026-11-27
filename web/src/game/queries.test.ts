import { describe, expect, it } from 'vitest'
import { createGame, type Game } from './game'
import { assignUnit, toggleDefend } from './orders'
import {
  awaitingOrders,
  canPickUnit,
  escapeFails,
  escapeStatus,
  garrisonPool,
  isLockedElsewhere,
  tileAt,
  unitsAvailableFor,
} from './queries'
import { placeTile, startCity, toggleUnit } from './setup'
import type { Attack, AttackStatus } from './types'

/** A fresh first city in battle: the Keep behind three walls, the first garrison picks. */
function battleGame(): Game {
  const g = createGame(42)
  g.state.battleEvents = []
  placeTile(g, 13, 'keep')
  for (const cell of [0, 1, 2]) placeTile(g, cell, 'wall')
  for (const def of garrisonPool(g)) {
    if (canPickUnit(g, def)) toggleUnit(g, def.id)
  }
  startCity(g)
  return g
}

function addAttack(g: Game, cell: number, strength: number, status: AttackStatus = 'incoming') {
  const attack: Attack = {
    id: `attack-${cell}`,
    tileId: tileAt(g, cell)!.id,
    strength,
    merged: 0,
    status,
    duration: 4,
    elapsed: 0,
    tileDamageDealt: 0,
  }
  g.state.attacks.push(attack)
  g.state.assignments[attack.id] = []
  return attack
}

describe('garrison picks', () => {
  it('picks as many copies of a unit as it has in the pool', () => {
    const g = createGame(42)
    g.state.unitUnlocks = ['crossbowmen', 'crossbowmen']
    const crossbowmen = garrisonPool(g).find((u) => u.id === 'crossbowmen')!
    toggleUnit(g, 'crossbowmen', 0)
    toggleUnit(g, 'crossbowmen', 1)
    expect(g.state.pickedUnitDefIds).toEqual(['crossbowmen', 'crossbowmen'])
    expect(canPickUnit(g, crossbowmen)).toBe(false)
    toggleUnit(g, 'crossbowmen', 1)
    expect(g.state.pickedUnitDefIds).toEqual(['crossbowmen'])
  })
})

describe('defend orders', () => {
  it('lists resting units first, units on other attacks next, locked units last', () => {
    const g = battleGame()
    const [onOther, locked, ...resting] = g.state.units
    const target = addAttack(g, 0, 5)
    const other = addAttack(g, 1, 5)
    const running = addAttack(g, 2, 5)
    assignUnit(g, onOther.id, other.id)
    assignUnit(g, locked.id, running.id)
    running.status = 'fighting'

    expect(unitsAvailableFor(g, target.id).map((u) => u.id)).toEqual([
      ...resting.map((u) => u.id),
      onOther.id,
      locked.id,
    ])
    expect(isLockedElsewhere(g, locked.id, target.id)).toBe(true)
    expect(isLockedElsewhere(g, locked.id, running.id)).toBe(false)
    expect(isLockedElsewhere(g, onOther.id, target.id)).toBe(false)
  })

  it('leaves out units already defending the attack', () => {
    const g = battleGame()
    const attack = addAttack(g, 0, 5)
    assignUnit(g, g.state.units[0].id, attack.id)
    expect(unitsAvailableFor(g, attack.id)).not.toContain(g.state.units[0])
  })

  it('toggleDefend sends a unit, then recalls it', () => {
    const g = battleGame()
    const unit = g.state.units[0]
    const attack = addAttack(g, 0, 5)
    toggleDefend(g, unit.id, attack.id)
    expect(g.state.assignments[attack.id]).toEqual([unit.id])
    toggleDefend(g, unit.id, attack.id)
    expect(g.state.assignments[attack.id]).toEqual([])
  })

  it('awaits orders only while paused with an incoming attack', () => {
    const g = battleGame()
    expect(awaitingOrders(g)).toBe(false)
    addAttack(g, 0, 5)
    g.state.paused = true
    expect(awaitingOrders(g)).toBe(true)
    g.state.attacks[0].status = 'fighting'
    expect(awaitingOrders(g)).toBe(false)
  })
})

describe('escapeStatus', () => {
  it('leaves at once when not attacked', () => {
    const g = battleGame()
    expect(escapeStatus(g, tileAt(g, 0)!)).toEqual({ kind: 'leavesNow' })
  })

  it('gets away when the defense blocks everything, with an event caveat while incoming', () => {
    const g = battleGame()
    const attack = addAttack(g, 0, 1)
    expect(escapeStatus(g, tileAt(g, 0)!)).toEqual({ kind: 'getsAway', incoming: true })
    attack.status = 'fighting'
    expect(escapeStatus(g, tileAt(g, 0)!)).toEqual({ kind: 'getsAway', incoming: false })
  })

  it('fails when damage gets through or the tile was already hit', () => {
    const g = battleGame()
    const attack = addAttack(g, 0, 20)
    const through = escapeStatus(g, tileAt(g, 0)!)
    expect(through).toMatchObject({ kind: 'damageGetsThrough', damage: expect.any(Number) })
    expect(escapeFails(through)).toBe(true)

    attack.strength = 1
    attack.tileDamageDealt = 1
    const hit = escapeStatus(g, tileAt(g, 0)!)
    expect(hit).toEqual({ kind: 'alreadyHit' })
    expect(escapeFails(hit)).toBe(true)
  })
})
