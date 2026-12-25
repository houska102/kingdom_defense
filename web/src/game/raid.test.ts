import { describe, expect, it } from 'vitest'
import { resume, tick } from './battle'
import {
  canDeploy,
  canShoot,
  distances,
  generateField,
  HEIGHT,
  PARAPET,
  row,
  WIDTH,
} from './battlefield'
import { ALL_TILE_DEFS, ALL_UNIT_DEFS, EVENT_DEFS } from './data'
import { createTile, createUnit } from './entities'
import { createGame } from './game'
import { assignUnit, unassignUnit } from './orders'
import { combatContext, prepareRaid, remainingPreview, unitsOnAttack } from './queries'
import { advanceRaid, advanceRaidStep, STEPS_PER_TICK } from './raid'
import { createRng } from './rng'
import { parseSave, SAVE_VERSION } from './save'
import { saveState } from './serialize'
import { placeTile, startCity } from './setup'
import { guards, march, POINT, raiders, slotAt, touches, walk } from './soldiers'
import { intercept, planRoutes } from './streetCombat'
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
  const update = () =>
    advanceRaidStep(attack, tile, unitsOnAttack(game, attack.id), combatContext(game, tile, attack))
  const step = () =>
    advanceRaid(attack, tile, unitsOnAttack(game, attack.id), combatContext(game, tile, attack))
  const finish = () => {
    for (let i = 0; i < 100 && tile.health && raid.enemies.length; i++) step()
    expect(
      !tile.health || !raid.enemies.length,
      `Unresolved ${building} raid: seed ${seed}, power ${strength}, ${JSON.stringify(raid)}`,
    ).toBe(true)
  }
  return { game, state, tile, field, attack, raid, update, step, finish }
}

describe('real-time raids', () => {
  it('moves soldiers independently within a tick and reserves distinct destinations', () => {
    const { raid, update, attack } = front('keep', 1)
    const members = raiders(raid.enemies[0])
    const start = members.map((s) => s.y)
    update()
    expect(attack.elapsed).toBe(0)
    const progress = members.map((s, i) => Math.round((s.y - start[i]) * 100))
    expect(Math.max(...progress)).toBeGreaterThan(0)
    expect(new Set(progress).size).toBeGreaterThan(1)
    for (let i = 0; i < 8; i++) update()
    expect(new Set(members.map((s) => s.slot)).size).toBe(members.length)
    expect(members.some((s, i) => s.y > start[i] + 0.5)).toBe(true)
  })

  it('resumes a mid-step save exactly, with or without forecasting', () => {
    const { state, game, attack, update, raid } = front('wall', 8)
    assignUnit(game, state.units[1].id, attack.id, raid.ladders[0].top)
    attack.status = 'fighting'
    for (let i = 0; i < 7; i++) update()
    state.substep = 7
    state.engaged = [state.units[1].id]
    const saved = saveState(state)
    const loaded = parseSave({ version: SAVE_VERSION, seed: game.rng.seed(), state: saved })!
    const copy = createGame(loaded.seed, loaded.state)
    expect(copy.state.substep).toBe(7)
    expect(copy.state.engaged).toEqual(state.engaged)
    remainingPreview(copy, copy.state.attacks[0])
    expect(saveState(copy.state)).toEqual(saveState(state))
    tick(copy)
    tick(game)
    expect(saveState(copy.state)).toEqual(saveState(state))
  })

  it('migrates a v16 siege with casualties, spent defense, ammo and a raised ladder', () => {
    const { state, game, attack, raid } = front('wall', 4)
    const archer = state.units[1]
    assignUnit(game, archer.id, attack.id, raid.ladders[0].top)
    attack.status = 'fighting'
    raid.defenders[archer.id].ammo = 1
    raid.step = 6
    raid.blocked = 1
    raid.enemies[0].soldiers = 2
    raid.enemies[0].hp = 1
    raid.ladders[0].raised = true
    delete raid.ladders[0].carrier
    const saved = saveState(state)
    const restored = parseSave({ version: 16, seed: game.rng.seed(), state: saved })!.state
      .attacks[0].raid!
    expect(restored.step).toBe(3 * STEPS_PER_TICK)
    expect(restored.blocked).toBe(1)
    expect(restored.enemies[0].members).toHaveLength(2)
    expect(restored.enemies[0].members![0].hp).toBe(POINT / 2)
    expect(restored.ladders[0].raised).toBe(true)
    expect(restored.defenders[archer.id].members!.every((s) => s.ammo === 1)).toBe(true)
  })
})

describe('generated battlefields', () => {
  it('connects each walkable cell and keeps a separate map per building', () => {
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

  it.each([
    ['house', 3],
    ['barracks', 2],
    ['keep', 1],
  ] as const)('validates the approaches on %s maps', (building, count) => {
    const { tile } = front(building)
    for (let seed = 0; seed < 100; seed++) {
      const field = generateField(tile, seed)
      expect(field.entries).toHaveLength(count)
      const open = Array.from({ length: WIDTH * HEIGHT }, (_, i) => i).filter(
        (c) => !field.blocked.includes(c),
      )
      expect(open.filter((c) => row(c) === 0)).toEqual([...field.entries!].sort((a, b) => a - b))
      expect(open.some((c) => c % WIDTH === 0 || c % WIDTH === WIDTH - 1)).toBe(false)
      expect(
        open.filter((c) => row(c) >= 3 && c !== field.objective).length,
      ).toBeGreaterThanOrEqual(12)
      const costs = distances(field, field.objective)
      expect(open.every((c) => costs[c] < 999)).toBe(true)
      const middle = open.filter((c) => row(c) === 4)
      const choke = field.objective - 4 * WIDTH
      if (count === 1) expect(middle).toEqual([choke])
      const closed = distances({ ...field, blocked: [...field.blocked, choke] }, field.objective)
      expect(field.entries!.some((c) => closed[c] < 999)).toBe(count > 1)
      if (count === 2) expect(costs[field.entries![1]]).toBeGreaterThan(costs[field.entry])
    }
  })

  it('uses starting defenses but never redraws a city after fortification', () => {
    const { tile, field } = front('barracks')
    expect(field.entries).toHaveLength(2)
    tile.bonusDefense += 1
    expect(generateField(tile, 10).entries).toHaveLength(1)
    expect(tile.field?.entries).toHaveLength(2)
    const house = front('house').tile
    house.bonusDefense += 5
    expect(generateField(house, 10).entries).toHaveLength(3)
  })

  it('rejects blocks, enemy ground, occupied cells and the objective without losing a placement', () => {
    const { game, field, attack, raid, state, tile } = front('house')
    const [a, b] = state.units
    const [start, taken, end] = field.road.filter((c) => canDeploy(tile, attack, c))
    assignUnit(game, a.id, attack.id, start)
    assignUnit(game, b.id, attack.id, taken)
    for (const cell of [field.entry, taken, 108, -1, 40.5, field.objective, ...field.blocked]) {
      assignUnit(game, a.id, attack.id, cell)
      expect(raid.defenders[a.id].cell).toBe(start)
    }
    assignUnit(game, a.id, attack.id, end)
    expect(raid.defenders[a.id]).toMatchObject({ cell: end, home: end })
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

/** Two parallel streets. A cross street at row 3 and a back lane reach the objective. */
function junction(power = 2) {
  const f = front('house', power)
  const cells = Array.from({ length: WIDTH * HEIGHT }, (_, i) => i)
  const road = cells.filter((c) => {
    const x = c % WIDTH
    return x === 4 || x === 8 || (x > 4 && x < 8 && [3, 8].includes(row(c)))
  })
  Object.assign(f.field, {
    entry: 4,
    entries: [4, 8],
    objective: 100,
    road,
    blocked: cells.filter((c) => !road.includes(c)),
  })
  f.attack.raid = undefined
  const raid = prepareRaid(f.game, f.attack)!
  return { ...f, raid }
}

describe('street combat', () => {
  it.each(['guard', 'raider'])(
    'lets a rear %s cross a tile border to join a full battle line',
    (side) => {
      const { field, game, state, attack, raid, update } = junction(1)
      // The only flank is the street immediately east of the two fighting cells.
      field.blocked = field.blocked.filter((c) => c !== 65 && c !== 77)
      const unit = state.units.find((u) => u.def.id === 'militia')!
      assignUnit(game, unit.id, attack.id, 76)
      const post = raid.defenders[unit.id]
      const group = raid.enemies[0]
      group.cell = 64
      group.soldiers = post.soldiers = 8
      const attackers = raiders(group)
      const defenders = guards(post, unit)
      const guard = side === 'guard'
      const mover = guard ? defenders[7] : attackers[1]
      // Both ranks are already in reach. Keep them alive throughout the flank.
      const front = (guard ? defenders : attackers).slice(3, 6)
      const opposite = guard ? attackers.slice(5, 8) : defenders.slice(0, 3)
      if (guard) {
        // Complete the last row of the 3x3 formation.
        opposite[0].slot = slotAt(64, 8)
        opposite[0].y = row(64) + 5 / 6
      }
      group.members = guard ? opposite : [...front, mover]
      post.members = guard ? [...front, mover] : opposite
      for (const soldier of [...front, ...opposite]) soldier.cooldown = 100
      for (const soldier of group.members) {
        soldier.route = [76, 88, 100]
        soldier.rerouted = true
      }
      const visited = new Set<number>()
      for (let i = 0; i < 30 && !mover.cooldown; i++) {
        update()
        visited.add(mover.cell)
        const all = [mover, ...front, ...opposite]
        expect(new Set(all.map((s) => s.slot)).size).toBe(all.length)
        expect(all.every((s) => s.hp > 0 && !field.blocked.includes(s.cell))).toBe(true)
      }
      expect(visited.has(guard ? 77 : 65)).toBe(true)
      expect(mover.cooldown).toBeGreaterThan(0)
      expect(opposite.some((s) => s.id === mover.target && touches(mover, s))).toBe(true)
    },
  )

  it('rejoins the same street after passing a full rank through the next tile', () => {
    const { field } = junction()
    field.blocked = field.blocked.filter((c) => c !== 65 && c !== 77)
    const squad = raiders({ id: 1, cell: 64, soldiers: 8, power: 1, hp: 3 })
    const mover = squad[1]
    mover.route = [76, 88, 100]
    const occupied = new Map([mover, ...squad.slice(3, 6)].map((s) => [s.slot, s]))
    const visited = new Set([mover.slot])
    for (let i = 0; i < 8 && mover.cell !== 76; i++) {
      march(mover, () => walk(mover, field, occupied, mover.route![0]), 1 / 3)
      expect(visited.has(mover.slot)).toBe(false)
      visited.add(mover.slot)
      if (mover.cell === 65) expect(mover.routeCell).toBe(64)
    }
    expect(visited.has(slotAt(65, 3))).toBe(true)
    expect(mover.cell).toBe(76)
    expect(mover.routeCell).toBeUndefined()
    expect(mover.route).toEqual([88, 100])
    expect(mover.rerouted).toBeUndefined()
  })

  it.each(['guard', 'raider'])(
    'lets a %s pass a living ally without reversing or spending a reroute',
    (side) => {
      const { field, state } = junction()
      const guard = side === 'guard'
      const exit = guard ? 52 : 76
      const squad = guard
        ? guards({ cell: 64, soldiers: 8, retreating: false }, state.units[0])
        : raiders({ id: 1, cell: 64, soldiers: 8, power: 1, hp: 3 })
      const mover = squad[4]
      const blocker = squad[guard ? 1 : 7]
      if (!guard) mover.route = [exit, 88, 100]
      const occupied = new Map([mover, blocker].map((s) => [s.slot, s]))
      const visited = new Set([mover.slot])
      for (let i = 0; i < 3; i++) {
        march(mover, () => walk(mover, field, occupied, exit), 1 / 3)
        expect(visited.has(mover.slot)).toBe(false)
        visited.add(mover.slot)
        expect(occupied.get(blocker.slot)).toBe(blocker)
        expect(occupied.size).toBe(2)
      }
      expect(mover.cell).toBe(exit)
      expect(blocker.hp).toBeGreaterThan(0)
      expect(mover.rerouted).toBeUndefined()
      if (!guard) expect(mover.route).toEqual([88, 100])
    },
  )

  it('reaches a free melee position around a guard already fighting in the center', () => {
    const { field, state } = junction()
    const squad = guards({ cell: 64, soldiers: 8, retreating: false }, state.units[0])
    const [mover, ally] = [squad[7], squad[4]]
    const foe = raiders({ id: 1, cell: 52, soldiers: 8, power: 1, hp: 3 })[7]
    const occupied = new Map([mover, ally, foe].map((s) => [s.slot, s]))
    expect(touches(ally, foe)).toBe(true)
    expect(touches(mover, foe)).toBe(false)
    for (let i = 0; i < 3; i++)
      march(mover, () => walk(mover, field, occupied, foe.cell, { opponent: foe }), 1 / 3)
    expect(touches(mover, foe)).toBe(true)
    expect(occupied.get(ally.slot)).toBe(ally)
    expect(occupied.size).toBe(3)
  })

  it('backs out of a blocked corner without stepping back into it', () => {
    const { field } = junction()
    const squad = raiders({ id: 1, cell: 64, soldiers: 8, power: 1, hp: 3 })
    const mover = squad[6]
    const ahead = raiders({ id: 2, cell: 76, soldiers: 4, power: 1, hp: 3 })[0]
    const occupied = new Map([mover, squad[7], ahead].map((s) => [s.slot, s]))
    for (const slot of [3, 4, 5, 8]) {
      march(mover, () => walk(mover, field, occupied, 76), 1 / 3)
      expect(mover.slot).toBe(slotAt(64, slot))
    }
    march(mover, () => walk(mover, field, occupied, 76), 1 / 3)
    expect(mover.cell).toBe(76)
  })

  it('waits at a completely sealed street until a side lane opens', () => {
    const { field } = junction()
    const squad = raiders({ id: 1, cell: 64, soldiers: 8, power: 1, hp: 3 })
    const mover = squad[1]
    const occupied = new Map([mover, ...squad.slice(3, 6)].map((s) => [s.slot, s]))
    for (let i = 0; i < 6; i++) {
      walk(mover, field, occupied, 76)
      expect(mover.slot).toBe(slotAt(64, 1))
    }
    occupied.delete(squad[5].slot)
    walk(mover, field, occupied, 76)
    expect(mover.slot).toBe(slotAt(64, 2))
  })

  it('passes a committed ally without turning the column into oncoming traffic', () => {
    const { field } = junction(1)
    const members = raiders({ id: 1, cell: field.entry, soldiers: 6, power: 1, hp: 3 })
    const lead = members[4]
    const follower = members[1]
    planRoutes(field, [], [lead, follower])
    lead.rerouted = true
    planRoutes(field, [{ cell: 64 }], [lead, follower])
    expect(lead.route).toContain(64)
    expect(follower.route).toEqual(lead.route)
    const occupied = new Map([lead, follower].map((s) => [s.slot, s]))
    for (let i = 0; i < 4; i++) {
      march(follower, () => walk(follower, field, occupied, follower.route![0]), 1 / 3)
    }
    expect(follower.cell).toBe(16)
    expect(follower.route).toEqual(lead.route!.slice(1))
    expect(follower.rerouted).toBeUndefined()
  })

  it.each(['house', 'barracks', 'keep'])(
    'queues at entrances without stacking or walking through %s buildings',
    (id) => {
      const { raid, field, tile, step } = front(id, 12)
      tile.health = 100
      expect(raid.enemies.filter((e) => !e.queued).map((e) => e.cell)).toEqual(field.entries)
      for (let i = 0; i < 40 && raid.enemies.length; i++) {
        const live = raid.enemies.filter((e) => !e.queued)
        const soldiers = live.flatMap((e) => e.members ?? [])
        expect(new Set(soldiers.map((s) => s.slot)).size).toBe(soldiers.length)
        expect(soldiers.some((s) => field.blocked.includes(s.cell))).toBe(false)
        expect(
          raid.enemies.filter((e) => e.queued).every((e) => field.entries!.includes(e.cell)),
        ).toBe(true)
        step()
      }
      expect(raid.enemies).toHaveLength(0)
      expect(tile.health).toBe(100 - 12 + tile.def.defense)
    },
  )

  it('moves up to intercept a column turning onto the open flank', () => {
    const { game, attack, raid, state, step } = junction(1)
    const knight = state.units[0]
    assignUnit(game, knight.id, attack.id, 64)
    step()
    expect(raid.defenders[knight.id].cell).toBe(40)
    step()
    expect(raid.enemies).toHaveLength(0)
  })

  it('allows one detour per soldier and sticks to it when the blocker moves again', () => {
    const { raid, field } = junction(1)
    const [enemy] = raiders(raid.enemies[0])
    planRoutes(field, [], [enemy])
    expect(enemy.route).toContain(64)
    const guard = { cell: 64, soldiers: 4, retreating: false }
    planRoutes(field, [guard], [enemy])
    expect(enemy.rerouted).toBe(true)
    expect(enemy.route).toContain(44)
    guard.cell = 68
    planRoutes(field, [guard], [enemy])
    expect(enemy.route).toContain(44)
    expect(enemy.route).toContain(68)
  })

  it('pursues live flankers despite a queue and prioritizes imminent breaches', () => {
    const { game, attack, raid, state, field, update } = junction(2)
    const knight = state.units[0]
    assignUnit(game, knight.id, attack.id, 64)
    const post = raid.defenders[knight.id]
    const [main, flank] = raid.enemies
    flank.cell = 44
    main.queued = true
    update()
    expect(post.members!.every((s) => s.target?.startsWith('e2:'))).toBe(true)
    expect(intercept(field, 64, flank.members![0])).not.toBe(field.objective)
    delete main.queued
    main.cell = 88
    update()
    expect(post.members!.every((s) => s.target?.startsWith('e1:'))).toBe(true)
  })

  it('lets an exhausted guard trade places with a fresh reserve in a narrow street', () => {
    const { field } = junction()
    const [post, reserve] = guards(
      { cell: 64, soldiers: 5, retreating: false },
      front().state.units[0],
    )
    post.retreating = true
    post.slot = slotAt(64, 7)
    reserve.cell = 76
    reserve.slot = slotAt(76, 1)
    walk(
      post,
      field,
      new Map([
        [post.slot, post],
        [reserve.slot, reserve],
      ]),
      76,
      { index: 1, priority: true },
    )
    expect([post.cell, reserve.cell]).toEqual([76, 64])
  })

  it('blocks solid buildings and diagonal corners but allows shots down the street', () => {
    const { field } = junction()
    const def = ALL_UNIT_DEFS.archers
    expect(canShoot(field, 64, 4, def)).toBe(true)
    expect(canShoot(field, 64, 68, def)).toBe(false)
    expect(canShoot(field, 52, 41, def)).toBe(false)
    expect(canShoot(field, 41, 52, def)).toBe(false)
    expect(canShoot(field, 40, 44, def)).toBe(true)
    expect(canShoot(field, 64, 65, def)).toBe(false)
  })

  it('skips a nearer concealed squad and conserves ammo if the last target is hidden', () => {
    const { game, state, attack, raid, update } = junction()
    const archers = state.units[1]
    assignUnit(game, archers.id, attack.id, 64)
    raid.enemies[1].cell = 68
    raid.delay = 5
    const ammo = raid.defenders[archers.id].ammo!
    update()
    expect(raid.shots[0]?.to).toBe(4)
    raid.enemies = [raid.enemies.find((e) => e.id === 2)!]
    for (let i = 0; i < STEPS_PER_TICK; i++) update()
    expect(raid.shots).toEqual([])
    expect(raid.defenders[archers.id].ammo).toBe(ammo - 1)
  })

  it('keeps an old open battlefield and deployed positions intact across loading', () => {
    const { state, game, field, attack } = front('house', 1)
    assignUnit(game, state.units[0].id, attack.id)
    delete field.entries
    field.blocked = []
    const saved = saveState(state)
    const loaded = parseSave({ version: 15, seed: game.rng.seed(), state: saved })!
    expect(loaded.state.tiles[0].field).toEqual(field)
    expect(loaded.state.attacks[0].raid).toEqual(attack.raid)
  })

  it(
    'resolves crowded streets with scattered guards, exhausted reserves and reinforcements',
    { timeout: 60000 },
    () => {
      for (let seed = 0; seed < 150; seed++) {
        const rng = createRng(seed)
        const { tile, state, game, attack, raid, field, step, finish } = front(
          ['keep', 'house', 'barracks'][seed % 3],
          12,
          seed,
        )
        tile.health = 100
        const cells = rng.shuffle(
          Array.from({ length: WIDTH * HEIGHT }, (_, i) => i).filter((c) =>
            canDeploy(tile, attack, c),
          ),
        )
        for (const [index, unit] of state.units.entries()) {
          unit.endurance = rng.int(0, unit.endurance)
          assignUnit(game, unit.id, attack.id, cells[index])
        }
        step()
        step()
        attack.strength += 4
        prepareRaid(game, attack)
        const saved = saveState(state)
        const copy = parseSave({
          version: SAVE_VERSION,
          seed: game.rng.seed(),
          state: saved,
        })!.state
        expect(copy.attacks[0].raid).toEqual(raid)
        expect(copy.tiles[0].field).toEqual(field)
        finish()
      }
    },
  )
})

describe('ladder assaults', () => {
  it('holds the planned ladder top while another squad gets onto the wall', () => {
    const { raid, game, state, attack, step } = front()
    const [first, second] = raid.ladders
    const knight = state.units[0]
    assignUnit(game, knight.id, attack.id, second.top)
    raid.enemies[2].cell = first.top
    step()
    expect(second.raised).toBe(false)
    expect(raid.defenders[knight.id].cell).toBe(second.top)
  })

  it('can switch to a newly raised ladder even after spending the reroute', () => {
    const { raid, step } = front()
    const [first, second] = raid.ladders
    const follower = raid.enemies[2]
    const base = first.top - WIDTH
    first.cell = raid.enemies[0].cell = base
    follower.cell = base
    follower.ladderTop = second.top
    follower.rerouted = true
    step()
    expect(first.raised).toBe(true)
    expect(follower.ladderTop).toBe(first.top)
    expect(follower.rerouted).toBe(true)
  })

  it('requires a raised ladder, limits climbing and spends building defense only once', () => {
    const { raid, tile, attack, update, finish } = front('wall', 4)
    expect(raid.ladders).toHaveLength(1)
    const ladder = raid.ladders[0]
    for (let i = 0; i < 100 && !ladder.raised; i++) {
      update()
      expect(raid.enemies.every((e) => row(e.cell) < PARAPET)).toBe(true)
      expect(raid.blocked).toBe(0)
    }
    expect(ladder.raised).toBe(true)
    for (let i = 0; i < 20; i++) {
      update()
      const onTop = raid.enemies.flatMap((e) => e.members!).filter((s) => s.cell === ladder.top)
      expect(onTop.length).toBeLessThanOrEqual(1)
      if (onTop.length) expect(onTop[0].id).toBe(ladder.climbing)
    }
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

  it.each([0, 1, 2])('charges an individual soldier half a hit on protected row %i', (offset) => {
    const { state, game, attack, raid, update } = front('wall', 1)
    const knight = state.units[0]
    const cell = raid.ladders[0].top + offset * WIDTH
    assignUnit(game, knight.id, attack.id, cell)
    const group = raid.enemies[0]
    group.cell = cell - 1
    const soldier = raiders(group)[2]
    group.members = [soldier]
    const members = guards(raid.defenders[knight.id], knight)
    const before = members.map((s) => s.endurance)
    update()
    expect(members.filter((s, i) => s.endurance !== before[i])).toHaveLength(1)
    expect(before[0] - members[0].endurance).toBe(POINT / group.size! / 2)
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
    const { state, game, attack, raid, update } = front('wall', 24)
    const archer = state.units[1]
    assignUnit(game, archer.id, attack.id, raid.ladders[0].top)
    const post = raid.defenders[archer.id]
    update()
    expect(raid.shots).toHaveLength(post.soldiers)
    expect(new Set(post.members!.map((s) => s.target)).size).toBeGreaterThan(1)
    expect(post.ammo).toBe(archer.def.ammo! - 1)
    const remaining = raid.enemies.flatMap((e) => e.members!).reduce((sum, s) => sum + s.hp, 0)
    expect(remaining).toBeGreaterThanOrEqual((24 * 3 - 3) * POINT)
    expect(remaining).toBeLessThan(24 * 3 * POINT)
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
    for (let i = 0; i < 10 && !raid.defenders[knight.id].retreating; i++) step()
    const men = raid.defenders[knight.id].members!
    expect(men.some((s) => s.retreating && !s.endurance)).toBe(true)
    expect(men.some((s) => s.endurance > 0 && !s.retreating)).toBe(true)
    step()
    expect(men.some((s) => s.y > PARAPET + 1)).toBe(true)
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
    step()
    expect(post.retreating).toBe(false)
    expect(knight.endurance).toBe(0)
    for (let i = 0; i < 10 && knight.health === knight.def.health; i++) step()
    expect(knight.health).toBeLessThan(knight.def.health)
  })

  it.each(['archers', 'crossbowmen', 'longbowmen'])(
    '%s spend ammo only on shots, then fight in melee',
    (id) => {
      const { state, game, attack, raid, update, finish } = front('wall', 10)
      const archer = createUnit(state, ALL_UNIT_DEFS[id])
      state.units.push(archer)
      const top = raid.ladders[0].top
      assignUnit(game, archer.id, attack.id, top)
      const post = raid.defenders[archer.id]
      const snapshot = JSON.stringify(raid)
      remainingPreview(game, attack)
      expect(JSON.stringify(raid)).toBe(snapshot)
      for (let i = 0; i < archer.def.ammo!; i++) {
        for (let j = 0; j < (i ? STEPS_PER_TICK : 1); j++) update()
        expect(raid.shots.length).toBeGreaterThan(0)
        expect(post.ammo).toBe(archer.def.ammo! - i - 1)
      }
      finish()
      expect(raid.shots).toEqual([])
      expect(archer.endurance).toBeLessThan(archer.def.endurance)
    },
  )

  it('halves strength on a rushed attack, rounded up', () => {
    const { game, attack, raid, state, update } = front('wall', 4)
    const [knight] = state.units
    attack.status = 'fighting'
    const top = raid.ladders[0].top
    assignUnit(game, knight.id, attack.id, top)
    const group = raid.enemies[0]
    group.cell = top - 1
    const enemy = raiders(group)[2]
    enemy.hp = POINT * 10
    group.members = [enemy]
    update()
    const post = raid.defenders[knight.id]
    const blows = post.members!.filter((s) => s.cooldown > 0).length
    expect(blows).toBeGreaterThan(0)
    expect(POINT * 10 - enemy.hp).toBe((blows * 2 * POINT) / post.size!)
  })
})

it(
  'finishes mixed and undefended raids on generated terrain without a time limit',
  { timeout: 60000 },
  () => {
    for (const building of ['house', 'barracks', 'keep', 'wall']) {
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
  },
)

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
