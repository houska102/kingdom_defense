import { describe, expect, it } from 'vitest'
import { resume, tick } from './battle'
import { canDeploy, distances, generateField, HEIGHT, PARAPET, row, WIDTH } from './battlefield'
import { ALL_TILE_DEFS, ALL_UNIT_DEFS, EVENT_DEFS } from './data'
import { createTile, createUnit } from './entities'
import { createGame } from './game'
import { assignUnit, unassignUnit } from './orders'
import { combatContext, prepareRaid, remainingPreview, unitsOnAttack } from './queries'
import { advanceRaid } from './raid'
import { parseSave, SAVE_VERSION } from './save'
import { saveState } from './serialize'
import { placeTile, startCity } from './setup'
import type { Attack } from './types'

function front(building = 'wall', strength = 5, seed = 13) {
  const game = createGame(seed)
  const { state } = game
  state.battleEvents = []
  placeTile(game, 0, building)
  placeTile(game, 13, 'keep')
  state.pickedUnitDefIds = ['knights', 'archers', 'militia']
  startCity(game)
  const tile = state.tiles[0]
  const attack: Attack = {
    id: 'raid',
    tileId: tile.id,
    strength,
    elapsed: 0,
    merged: 0,
    tileDamageDealt: 0,
    status: 'incoming',
  }
  state.attacks = [attack]
  state.assignments[attack.id] = []
  const raid = prepareRaid(game, attack)!
  const field = tile.field!
  const step = () =>
    advanceRaid(attack, tile, unitsOnAttack(game, attack.id), combatContext(game, tile, attack))
  const finish = () => {
    for (let i = 0; i < 100 && tile.health && raid.enemies.length; i++) step()
    expect(!tile.health || !raid.enemies.length).toBe(true)
  }
  return { game, state, tile, field, attack, raid, step, finish }
}

describe('generated battlefields', () => {
  it('keeps a connected approach from every edge and a separate map per building', () => {
    const { state } = front('house')
    expect(state.tiles[0].field).not.toEqual(state.tiles[1].field)
    for (let seed = 0; seed < 100; seed++) {
      const field = generateField(state.tiles[0], seed)
      expect(generateField(state.tiles[0], seed)).toEqual(field)
      const costs = distances(field, field.objective)
      expect(costs).toHaveLength(WIDTH * HEIGHT)
      expect(Array.from(costs).filter((n) => n === 999)).toHaveLength(field.blocked.length)
      expect(field.road.some((c) => field.blocked.includes(c))).toBe(false)
    }
  })

  it('rejects rubble, enemy ground, occupied cells and the building without losing a placement', () => {
    const { game, field, attack, raid, state } = front('house')
    const [a, b] = state.units
    assignUnit(game, a.id, attack.id, 96)
    assignUnit(game, b.id, attack.id, 107)
    for (const cell of [0, 107, 108, -1, 40.5, field.objective, ...field.blocked]) {
      assignUnit(game, a.id, attack.id, cell)
      expect(raid.defenders[a.id].cell).toBe(96)
    }
    assignUnit(game, a.id, attack.id, 97)
    expect(raid.defenders[a.id].cell).toBe(97)
    unassignUnit(game, a.id)
    expect(raid.defenders[a.id]).toBeUndefined()
  })

  it.each(['wall', 'stockade', 'lastBastion', 'bastion'])('seals the entire %s', (id) => {
    const { state, attack } = front()
    const tile = createTile(state, ALL_TILE_DEFS[id], 4)
    const field = (tile.field = generateField(tile, 18))
    expect(field.road).toEqual([])
    expect(field.blocked).toEqual([])
    expect(distances(field, field.objective)[field.entry]).toBe(999)
    for (let cell = 0; cell < WIDTH * HEIGHT; cell++) {
      expect(canDeploy(tile, attack, cell)).toBe(row(cell) >= PARAPET)
    }
  })
})

describe('ladder assaults', () => {
  it('requires a raised ladder, limits climbing and spends building defense only once', () => {
    const { raid, tile, attack, step, finish } = front('wall', 4)
    expect(raid.ladders).toHaveLength(1)
    const ladder = raid.ladders[0]
    for (let i = 0; i < 3; i++) {
      step()
      expect(raid.enemies.every((e) => row(e.cell) < PARAPET)).toBe(true)
      expect(raid.blocked).toBe(0)
    }
    expect(ladder.raised).toBe(true)
    step()
    expect(raid.enemies.filter((e) => e.cell === ladder.top)).toHaveLength(1)
    finish()
    expect(raid.blocked).toBe(3)
    expect(attack.tileDamageDealt).toBe(1)
    expect(tile.health).toBe(tile.def.health - 1)
  })

  it('adds a third carrier for Siege Ladders without changing attack power', () => {
    const { game, attack, raid } = front()
    expect(raid.ladders).toHaveLength(2)
    attack.event = EVENT_DEFS.find((e) => e.effect.kind === 'ladder')
    prepareRaid(game, attack)
    expect(new Set(raid.ladders.map((l) => l.carrier)).size).toBe(3)
    expect(raid.enemies).toHaveLength(5)
  })

  it('recovers a dropped ladder and continues after the carrier dies', () => {
    const { raid, step, finish, attack } = front('wall', 4)
    step()
    const first = raid.ladders[0].carrier
    raid.enemies = raid.enemies.filter((e) => e.id !== first)
    step()
    expect(raid.ladders[0].carrier).toBeDefined()
    expect(raid.ladders[0].carrier).not.toBe(first)
    finish()
    expect(raid.ladders[0].raised).toBe(true)
    expect(attack.tileDamageDealt).toBe(0)
  })

  it('adds only the new wave to an ongoing siege without resetting defense or ladders', () => {
    const { game, raid, attack, step, finish } = front('wall', 4)
    for (let i = 0; i < 5; i++) step()
    expect(raid.blocked).toBeGreaterThan(0)
    const before = raid.enemies.length
    const progress = raid.step
    attack.strength += 2
    attack.merged++
    prepareRaid(game, attack)
    expect(raid.enemies.length).toBe(before + 2)
    expect(raid.step).toBe(progress)
    expect(raid.ladders[0].raised).toBe(true)
    finish()
    expect(attack.tileDamageDealt).toBe(3)
  })

  it('carries half hits between the parapet and both protected reserve rows', () => {
    const { state, game, attack, raid, step } = front('wall', 4)
    const knight = state.units[0]
    const top = raid.ladders[0].top
    assignUnit(game, knight.id, attack.id, top)
    for (let i = 0; i < 4; i++) step()
    const post = raid.defenders[knight.id]
    expect(post.halfHit).toBe(true)
    expect(knight.endurance).toBe(2)
    step()
    expect(knight.endurance).toBe(1)
    expect(post.halfHit).toBe(false)
    post.cell = top + WIDTH
    raid.enemies[0].cell = top
    step()
    expect(knight.endurance).toBe(1)
    expect(post.halfHit).toBe(true)
    post.cell = top + 2 * WIDTH
    raid.enemies[0].cell = post.cell - WIDTH
    step()
    expect(post.halfHit).toBe(false)
    expect(knight.endurance).toBe(0)
  })
})

describe('squads', () => {
  it('musters 4–8 soldiers on both sides without rerolling on relocation', () => {
    const sizes = new Set<number>()
    for (let seed = 1; seed <= 12; seed++) {
      const { state, game, attack, raid } = front('wall', seed, seed)
      const before = raid.enemies.map((e) => e.soldiers)
      for (const unit of state.units) {
        assignUnit(game, unit.id, attack.id)
        const count = raid.defenders[unit.id].soldiers
        sizes.add(count)
        assignUnit(game, unit.id, attack.id, 107)
        expect(raid.defenders[unit.id].soldiers).toBe(count)
        unassignUnit(game, unit.id)
      }
      expect(raid.enemies.map((e) => e.soldiers)).toEqual(before)
      for (const count of before) sizes.add(count)
    }
    expect([...sizes].sort()).toEqual([4, 5, 6, 7, 8])
  })

  it('fires a volley from the whole squad for one ammo and tracks casualties', () => {
    const { state, game, attack, raid, step } = front('wall', 24)
    const archer = state.units[1]
    assignUnit(game, archer.id, attack.id, raid.ladders[0].top)
    const post = raid.defenders[archer.id]
    const enemy = raid.enemies[0]
    const count = enemy.soldiers
    step()
    expect(raid.shots).toEqual([expect.objectContaining({ soldiers: post.soldiers })])
    expect(post.ammo).toBe(archer.def.ammo! - 1)
    expect(enemy.hp).toBe(3)
    expect(enemy.soldiers).toBe(Math.ceil(count / 2))
  })

  it('restores groups in a v14 raid without changing positions or ammunition', () => {
    const { game, state, attack, raid } = front()
    const archer = state.units[1]
    assignUnit(game, archer.id, attack.id, raid.ladders[0].top)
    const saved = JSON.parse(
      JSON.stringify(saveState(state), (key, value) => (key === 'soldiers' ? undefined : value)),
    )
    const loaded = parseSave({ version: 14, seed: game.rng.seed(), state: saved })!
    expect(loaded.state.attacks[0].raid).toEqual(raid)
  })
})

describe('defenders', () => {
  it('loses the last endurance point, then moves around an ally to reach cover', () => {
    const { state, game, attack, raid, step } = front('wall', 4)
    const [knight, , militia] = state.units
    const top = raid.ladders[0].top
    knight.endurance = 1
    assignUnit(game, knight.id, attack.id, top)
    assignUnit(game, militia.id, attack.id, top + WIDTH)
    for (let i = 0; i < 7; i++) step()
    expect(knight.endurance).toBe(0)
    expect(raid.defenders[knight.id].retreating).toBe(true)
    expect(row(raid.defenders[knight.id].cell)).toBeGreaterThan(PARAPET)
  })

  it('falls behind fresh units and rejoins on HP without restoring endurance', () => {
    const { state, game, attack, raid, step } = front('wall', 4)
    const [knight, , militia] = state.units
    const top = raid.ladders[0].top
    knight.endurance = 0
    assignUnit(game, knight.id, attack.id, top)
    assignUnit(game, militia.id, attack.id, top + 1)
    const post = raid.defenders[knight.id]
    step()
    expect(post.retreating).toBe(true)
    expect(row(post.cell)).toBeGreaterThan(PARAPET)
    militia.endurance = 0
    raid.enemies[0].cell = post.cell
    step()
    expect(post.retreating).toBe(false)
    expect(knight.endurance).toBe(0)
    expect(post.halfHit).toBe(true)
    expect(knight.health).toBe(knight.def.health)
    raid.enemies[0].cell = post.cell
    step()
    expect(knight.health).toBe(knight.def.health - 1)
  })

  it.each(['archers', 'crossbowmen', 'longbowmen'])(
    '%s spend ammo only on shots, then fight in melee',
    (id) => {
      const { state, game, attack, raid, step, finish } = front('wall', 10)
      const archer = createUnit(state, ALL_UNIT_DEFS[id])
      state.units.push(archer)
      const top = raid.ladders[0].top
      assignUnit(game, archer.id, attack.id, top)
      const post = raid.defenders[archer.id]
      const snapshot = JSON.stringify(raid)
      remainingPreview(game, attack)
      expect(JSON.stringify(raid)).toBe(snapshot)
      for (let i = 0; i < archer.def.ammo!; i++) {
        step()
        expect(raid.shots).toHaveLength(1)
        expect(post.ammo).toBe(archer.def.ammo! - i - 1)
      }
      finish()
      expect(raid.shots).toEqual([])
      expect(archer.endurance).toBeLessThan(archer.def.endurance)
    },
  )

  it('halves strength on a rushed attack, rounded up', () => {
    const { game, attack, raid, state, step } = front('wall', 4)
    const [knight] = state.units
    attack.status = 'fighting'
    const top = raid.ladders[0].top
    assignUnit(game, knight.id, attack.id, top)
    for (let i = 0; i < 4; i++) step()
    expect(raid.enemies[0].hp).toBe(1)
  })
})

it('finishes mixed and undefended raids on generated terrain without a time limit', () => {
  for (const building of ['house', 'wall']) {
    for (let seed = 1; seed <= 64; seed++) {
      const { game, state, tile, attack, raid, finish } = front(building, seed, seed)
      tile.health = 100
      for (const u of state.units.slice(0, seed % 4)) assignUnit(game, u.id, attack.id)
      const before = remainingPreview(game, attack)!
      finish()
      expect(raid.enemies).toHaveLength(0)
      expect(attack.tileDamageDealt).toBe(before.tileDamage)
      if (seed % 4 === 0) expect(attack.tileDamageDealt).toBe(seed - tile.def.defense)
    }
  }
})

it('keeps two raids in sync across save/load with or without inspecting their forecasts', () => {
  const { state, game, attack, raid } = front('wall', 10)
  assignUnit(game, state.units[1].id, attack.id, raid.ladders[0].top)
  const other: Attack = { ...attack, id: 'other', tileId: state.tiles[1].id, raid: undefined }
  state.attacks.push(other)
  state.assignments[other.id] = []
  resume(game)
  state.pendingEvents = []
  tick(game)
  const saved = { version: SAVE_VERSION, seed: game.rng.seed(), state: saveState(state) }
  const loaded = parseSave(JSON.parse(JSON.stringify(saved)))!
  const copy = createGame(loaded.seed, loaded.state)
  for (let i = 0; i < 3; i++) {
    for (const a of state.attacks) remainingPreview(game, a)
    tick(game)
    tick(copy)
    expect(saveState(copy.state)).toEqual(saveState(state))
  }
  expect(other.elapsed).toBe(4)
  expect(attack.elapsed).toBe(4)
})
