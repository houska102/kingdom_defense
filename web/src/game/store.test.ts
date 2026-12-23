import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ATTACK_CHARGE_THRESHOLD, DAY_TICKS, ENEMY_DEFS, RAIDERS_NAME, UNIT_DEFS } from './data'
import { tileDefense } from './entities'
import { guards, POINT, raiders } from './soldiers'
import * as store from './store'
import { cityTick } from './ticks'
import type { Attack, BattleEvent } from './types'

const { state } = store

/** The Keep behind a row of walls and houses. */
function defaultLayout() {
  store.placeTile(13, 'keep')
  for (const cell of [0, 1, 2]) store.placeTile(cell, 'wall')
  for (const cell of [3, 4, 5, 6]) store.placeTile(cell, 'house')
}

/** The default layout plus one `defId` tile on `cell`. */
const withTile = (defId: string, cell: number) => () => {
  defaultLayout()
  state.palette[defId] = 1
  store.placeTile(cell, defId)
}

/** First city with `layout` built, no omens, the first garrison picks. */
function startBattle(layout = defaultLayout) {
  store.restart()
  state.battleEvents = []
  layout()
  for (const def of store.garrisonPool()) {
    if (store.canPickUnit(def)) store.toggleUnit(def.id)
  }
  store.startCity()
}

/** Plays one tick, clearing whatever would stop it: events, the draft and pauses. */
function playTick() {
  while (store.currentEvent()) store.acknowledgeEvent()
  while (store.currentNotice()) store.acknowledgeNotice()
  if (state.phase === 'draft') store.skipDraft()
  if (state.paused) store.resume()
  store.tick()
}

/** Plays ticks until the city clock reaches `target`. */
function playUntil(target: number) {
  for (let i = 0; i < 500 && cityTick(state.day, state.tick) < target; i++) playTick()
}

/** A battle event that keeps new attacks from spawning, so test fights run alone. */
const calm: BattleEvent = {
  id: 'calm',
  title: 'Calm',
  text: '',
  good: true,
  effect: { kind: 'extraAttacks', amount: -100 },
}

const tileAtCell = (cell: number) => state.tiles.find((t) => t.cell === cell)!
const unitOf = (defId: string) => state.units.find((u) => u.def.id === defId)!

function makeAttack(tileId: string, strength: number, enemyId?: string) {
  const attack: Attack = {
    id: `attack-${tileId}`,
    tileId,
    strength,
    merged: 0,
    status: 'incoming',
    elapsed: 0,
    tileDamageDealt: 0,
    enemy: ENEMY_DEFS.find((e) => e.id === enemyId),
  }
  state.attacks.push(attack)
  state.assignments[attack.id] = []
  state.paused = true
  return attack
}

function finish(attack: Attack) {
  const running = () => state.attacks.some((a) => a.id === attack.id)
  for (let i = 0; i < 60 && running(); i++) playTick()
  expect(running()).toBe(false)
}

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(42)
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('battle ticks', () => {
  it('starts the battle on day 1 with time running', () => {
    startBattle()
    expect(state.phase).toBe('battle')
    expect(state).toMatchObject({ day: 1, tick: 0, paused: false })
    expect(store.canTick()).toBe(true)
  })

  it('stops ticks while held and continues once released', () => {
    startBattle()
    const release = store.holdTicks()
    expect(store.canTick()).toBe(false)
    store.tick()
    expect(state.tick).toBe(0)
    release()
    release()
    expect(store.canTick()).toBe(true)
    expect(state.paused).toBe(false)
  })

  it('pauses on a new attack and only starts the fight on resume', () => {
    startBattle()
    for (let i = 0; i < 500 && state.attacks.length === 0; i++) {
      if (state.phase === 'draft') store.skipDraft()
      store.tick()
    }
    expect(state.attacks).toHaveLength(1)
    const attack = state.attacks[0]
    expect(attack.status).toBe('incoming')
    expect(state.paused).toBe(true)

    const tickBefore = state.tick
    store.tick()
    expect(state.tick).toBe(tickBefore)

    store.resume()
    expect(attack.status).toBe('fighting')
    expect(state.paused).toBe(false)
  })

  it('spawns an attack each time the charge reaches the threshold', () => {
    startBattle()
    state.attackCharge = ATTACK_CHARGE_THRESHOLD - 1
    store.tick()
    expect(state.attacks).toHaveLength(1)
    expect(state.attackCharge).toBeLessThan(ATTACK_CHARGE_THRESHOLD)
  })

  it('shows a notice for a merged attack and waits until it is seen', () => {
    startBattle()
    for (const tile of state.tiles) {
      makeAttack(tile.id, 1).status = 'fighting'
    }
    state.paused = false
    state.attackCharge = ATTACK_CHARGE_THRESHOLD - 1
    store.tick()

    expect(state.attacks).toHaveLength(state.tiles.length)
    expect(store.currentNotice()?.title).toBe('Reinforcements arrive')
    expect(state.paused).toBe(true)
    expect(store.canTick()).toBe(false)

    store.acknowledgeNotice()
    expect(store.currentNotice()).toBeUndefined()
    expect(state.paused).toBe(false)
    expect(store.canTick()).toBe(true)
  })

  it('stays paused after the last notice while new attacks wait for orders', () => {
    startBattle()
    makeAttack(state.tiles[0].id, 5)
    state.notices.push({ title: 'Test', text: '' })
    store.acknowledgeNotice()
    expect(state.paused).toBe(true)
  })

  it.each([1, 7, 42, 1234, 99999])(
    'matches the raid forecast and locks defenders until the last enemy leaves (seed %i)',
    (seed) => {
      vi.spyOn(Date, 'now').mockReturnValue(seed)
      startBattle()
      state.battleEvents = [calm]
      const wall = state.tiles.find((t) => t.def.id === 'wall')!
      const knights = state.units.find((u) => u.def.id === 'knights')!
      const attack: Attack = {
        id: 'attack-test',
        tileId: wall.id,
        strength: 9,
        merged: 0,
        status: 'incoming',
        elapsed: 0,
        tileDamageDealt: 0,
      }
      state.attacks.push(attack)
      state.assignments[attack.id] = []
      state.paused = true

      store.assignUnit(knights.id, attack.id)
      store.resume()
      while (store.currentEvent()) store.acknowledgeEvent()

      const live = state.attacks.find((a) => a.id === attack.id)!
      const expected = store.previewAttack(live)!
      const losses = expected.unitDamage.find((d) => d.unitId === knights.id)!
      const wallHealth = wall.health
      const knightsHealth = knights.health

      expect(store.isUnitLocked(knights.id)).toBe(true)
      store.unassignUnit(knights.id)
      expect(store.unitsOnAttack(live.id).map((u) => u.id)).toEqual([knights.id])

      finish(live)

      expect(state.attacks.some((a) => a.id === attack.id)).toBe(false)
      expect(wallHealth - wall.health).toBe(Math.min(wallHealth, expected.tileDamage))
      expect(knightsHealth - knights.health).toBe(losses.healthLoss)
      expect(store.isUnitLocked(knights.id)).toBe(false)
    },
  )

  it('rushes units sent into a running fight in at half strength', () => {
    startBattle()
    const wall = state.tiles.find((t) => t.def.id === 'wall')!
    const [first, late] = state.units
    const attack: Attack = {
      id: 'attack-rush',
      tileId: wall.id,
      strength: 40,
      merged: 0,
      status: 'incoming',
      elapsed: 0,
      tileDamageDealt: 0,
    }
    state.attacks.push(attack)
    state.assignments[attack.id] = []
    state.paused = true

    store.assignUnit(first.id, attack.id)
    expect(store.isRushed(first.id)).toBe(false)

    store.resume()
    while (store.currentEvent()) store.acknowledgeEvent()
    const live = state.attacks.find((a) => a.id === attack.id)!
    delete live.event

    store.assignUnit(late.id, attack.id)
    expect(store.isRushed(first.id)).toBe(false)
    expect(store.isRushed(late.id)).toBe(true)

    expect(live.rushed).toEqual([late.id])
    expect(live.raid!.defenders[late.id].cell).not.toBe(live.raid!.defenders[first.id].cell)
    store.unassignUnit(late.id)
    expect(store.isUnitLocked(late.id)).toBe(true)
  })

  it('logs the enemy type of new attacks', () => {
    startBattle()
    for (let i = 0; i < 500 && state.attacks.length === 0; i++) {
      if (state.phase === 'draft') store.skipDraft()
      store.tick()
    }
    const enemy = state.attacks[0].enemy?.name ?? RAIDERS_NAME
    expect(state.reports[0].lines.some((line) => line.includes(`(${enemy}, ATK`))).toBe(true)
  })

  it('ends the day with a card draft and starts the next day after it', () => {
    startBattle()
    for (let i = 0; i < DAY_TICKS * 3 && state.phase !== 'draft'; i++) {
      while (store.currentEvent()) store.acknowledgeEvent()
      if (state.paused) store.resume()
      store.tick()
    }
    expect(state.phase).toBe('draft')
    expect(state.tick).toBe(DAY_TICKS)
    expect(store.canTick()).toBe(false)

    store.skipDraft()
    expect(state).toMatchObject({ phase: 'battle', day: 2, tick: 0 })
  })
})

describe('enemy passives at the end of a fight', () => {
  beforeEach(() => {
    startBattle()
    state.battleEvents = [calm]
  })

  /** Starts every incoming attack without events and plays until `attack` ends. */
  function fightOut(attack: Attack) {
    store.resume()
    while (store.currentEvent()) store.acknowledgeEvent()
    for (const a of state.attacks) delete a.event
    finish(attack)
  }

  it.each([0, 2])('ghouls cost double before wall protection (endurance %i)', (endurance) => {
    const wall = tileAtCell(1)
    const knights = unitOf('knights')
    knights.endurance = endurance
    const attack = makeAttack(wall.id, 4, 'ghouls')
    store.assignUnit(knights.id, attack.id)
    store.resume()
    while (store.currentEvent()) store.acknowledgeEvent()
    delete attack.event
    const raid = attack.raid!
    const post = raid.defenders[knights.id]
    const group = raid.enemies[0]
    group.cell = post.cell - 1
    group.members = [raiders(group)[2]]
    const guard = guards(post, knights)[0]
    const stat = endurance ? 'endurance' : 'hp'
    const before = guard[stat]
    store.step()
    // One ghoul's share of a double strike, halved on the parapet.
    expect(before - guard[stat]).toBe(POINT / group.size!)
  })

  it.each([
    [undefined, 1],
    ['imps', 0],
  ])('torment stops defenders regaining endurance (%s)', (enemyId, regained) => {
    const knights = unitOf('knights')
    knights.def = { ...knights.def, passive: { kind: 'enduranceRegen', amount: 1 } }
    knights.endurance = 0
    const attack = makeAttack(tileAtCell(1).id, 3, enemyId)
    store.assignUnit(knights.id, attack.id)
    // Isolate post-fight regen from the city's five-tick recovery.
    store.resume()
    while (store.currentEvent()) store.acknowledgeEvent()
    delete attack.event
    attack.shelled = attack.strength
    store.step()
    expect(store.isUnitLocked(knights.id)).toBe(false)
    expect(knights.endurance).toBe(regained)
  })

  it('hellfire burns the neighbors of a damaged tile and ends attacks on tiles that burn down', () => {
    const [left, wall, right, house] = [0, 1, 2, 5].map(tileAtCell)
    house.health = 1
    const houseAttack = makeAttack(house.id, 1)
    store.resume()
    state.attacks[0].raid!.delay = 40
    const attack = makeAttack(wall.id, 5, 'hellfireFiends')
    fightOut(attack)
    expect(wall.health).toBe(wall.def.health - 2)
    expect(left.health).toBe(left.def.health - 1)
    expect(right.health).toBe(right.def.health - 1)
    expect(house.health).toBe(0)
    expect(state.attacks.some((a) => a.id === houseAttack.id)).toBe(false)
  })

  it('hellfire does not spread from a tile that held', () => {
    const left = tileAtCell(0)
    fightOut(makeAttack(tileAtCell(1).id, 3, 'hellfireFiends'))
    expect(left.health).toBe(left.def.health)
  })

  it.each([
    [5, 4],
    [3, 5],
  ])('goblin looters steal gold only from a damaged tile (ATK %i)', (strength, goldLeft) => {
    state.gold = 5
    fightOut(makeAttack(tileAtCell(1).id, strength, 'goblinLooters'))
    expect(state.gold).toBe(goldLeft)
  })

  it.each([
    [5, 2],
    [3, 3],
  ])(
    'goblin sappers lower the defense of a damaged tile for good (ATK %i)',
    (strength, defense) => {
      const wall = tileAtCell(1)
      fightOut(makeAttack(wall.id, strength, 'goblinSappers'))
      expect(tileDefense(wall)).toBe(defense)
    },
  )
})

describe('tick-timed buildings', () => {
  const warDogs = () => state.units.filter((u) => u.def.id === 'warDog').length

  it('field hospital heals the most wounded unit that is not fighting', () => {
    startBattle(withTile('fieldHospital', 15))
    state.battleEvents = [calm]
    const [militia, spearmen, knights] = ['militia', 'spearmen', 'knights'].map(unitOf)
    militia.health = 1
    spearmen.health = 2
    knights.health = 1
    const attack = makeAttack(tileAtCell(1).id, 3, 'zombies')
    store.assignUnit(knights.id, attack.id)
    store.resume()
    while (store.currentEvent()) store.acknowledgeEvent()
    delete attack.event

    playUntil(4)
    expect(militia.health).toBe(1)
    playUntil(5)
    expect(militia.health).toBe(2)
    expect(spearmen.health).toBe(2)
    expect(knights.health).toBe(1)
  })

  it('field hospital skips units whose fight ends on its tick', () => {
    startBattle(withTile('fieldHospital', 15))
    state.battleEvents = [calm]
    const knights = unitOf('knights')
    knights.health = 1
    const attack = makeAttack(tileAtCell(1).id, 1, 'zombies')
    store.assignUnit(knights.id, attack.id)
    store.resume()
    while (store.currentEvent()) store.acknowledgeEvent()
    delete attack.event

    playUntil(4)
    expect(store.isUnitLocked(knights.id)).toBe(true)
    // End on the fifth tick regardless of how long individual climbers take.
    attack.shelled = attack.strength
    playUntil(5)
    expect(state.attacks).toHaveLength(0)
    expect(knights.health).toBe(1)
  })

  it('trebuchet takes attack off the strongest running fight', () => {
    startBattle(withTile('trebuchet', 15))
    state.battleEvents = [calm]
    const weak = makeAttack(tileAtCell(1).id, 2, 'zombies')
    const strong = makeAttack(tileAtCell(2).id, 4, 'zombies')
    store.resume()

    playUntil(5)
    expect(store.previewAttack(strong)!.reduction).toBe(0)
    playUntil(6)
    expect(strong.shelled).toBe(2)
    expect(weak.shelled).toBeUndefined()
    expect(store.previewAttack(strong)!.reduction).toBe(2)
  })

  it('kennels add a war dog every 10 ticks, at most 2 alive', () => {
    startBattle(withTile('kennels', 15))
    state.battleEvents = [calm]
    const kennels = tileAtCell(15)
    expect(store.nextTrigger(kennels)).toBe(10)
    playUntil(3)
    expect(store.nextTrigger(kennels)).toBe(7)

    playUntil(9)
    expect(warDogs()).toBe(0)
    playUntil(10)
    expect(warDogs()).toBe(1)
    playUntil(30)
    expect(warDogs()).toBe(2)
  })

  it('a destroyed building stops working', () => {
    startBattle(withTile('kennels', 15))
    state.battleEvents = [calm]
    tileAtCell(15).health = 0
    playUntil(10)
    expect(warDogs()).toBe(0)
  })

  it('signal beacons delay the enemy advance on adjacent tiles', () => {
    startBattle(() => {
      store.placeTile(13, 'keep')
      state.palette.signalBeacon = 4
      for (const cell of [0, 1, 2, 3]) store.placeTile(cell, 'signalBeacon')
    })
    expect(store.warningTicks(tileAtCell(13))).toBe(0)

    for (let i = 0; i < 500 && state.attacks.length === 0; i++) playTick()
    const attack = state.attacks[0]
    expect(store.warningTicks(store.tileById(attack.tileId)!)).toBe(1)
    store.tileById(attack.tileId)!.health = 100
    store.resume()

    const start = attack.raid!.enemies.map((e) => e.cell)
    playTick()
    expect(attack.raid!.enemies.map((e) => e.cell)).toEqual(start)
    finish(attack)
  })
})

describe('shop upgrades in battle', () => {
  /** `layout` built with `upgrades` already bought. */
  const upgraded = (upgrades: string[], layout: () => void) => () => {
    state.upgrades = upgrades
    layout()
  }

  /** Plays the rest of the day and ends it with `gold` in the treasury. */
  function endDayWith(gold: number, beforeLastTick = () => {}) {
    playUntil(DAY_TICKS - 1)
    state.gold = gold
    beforeLastTick()
    store.tick()
    expect(state.phase).toBe('draft')
  }

  it.each([
    [4, 3],
    [3, 2],
  ])('Royal Treasury and Tithes: %i Houses earn %i gold a day', (houses, income) => {
    startBattle(upgraded(['royalTreasury', 'tithes'], defaultLayout))
    for (const cell of [3, 4, 5, 6].slice(houses)) tileAtCell(cell).health = 0
    expect(store.goldIncome()).toBe(income)
  })

  it.each([
    [[], 2],
    [['loyalBlades'], 3],
  ])('Loyal Blades skips upkeep (%j)', (upgrades, goldAfter) => {
    startBattle(upgraded(upgrades, withTile('mercenaryCamp', 15)))
    state.battleEvents = [calm]
    state.units.push({ id: 'unit-blade', def: UNIT_DEFS.sellswords, health: 5, endurance: 3 })
    endDayWith(2)
    expect(state.gold).toBe(goldAfter)
    expect(state.units.some((u) => u.id === 'unit-blade')).toBe(true)
  })

  it.each([
    [[], 1],
    [['stockpiles'], 2],
  ])('Stockpiles restore endurance at the end of the day (%j)', (upgrades, endurance) => {
    startBattle(upgraded(upgrades, withTile('granary', 15)))
    state.battleEvents = [calm]
    const spearmen = unitOf('spearmen')
    endDayWith(0, () => (spearmen.endurance = 0))
    expect(spearmen.endurance).toBe(endurance)
  })

  it.each([
    ['undead', 2],
    ['orcs', 0],
  ] as const)(
    'Consecrated Ground weakens attacks next to the Chapel (%s)',
    (faction, reduction) => {
      startBattle(upgraded(['consecratedGround'], withTile('chapel', 9)))
      state.enemyFaction = faction
      expect(store.cityReduction(tileAtCell(5))).toBe(reduction)
    },
  )

  it('Final Rally restores endurance once the Last Bastion loses its cover', () => {
    startBattle(
      upgraded(['finalRally'], () => {
        store.placeTile(12, 'keep')
        for (const cell of [0, 1, 8]) store.placeTile(cell, 'wall')
        state.palette.lastBastion = 1
        store.placeTile(9, 'lastBastion')
      }),
    )
    state.battleEvents = [calm]
    const bastion = tileAtCell(9)
    playTick()
    expect(bastion.rallied).toBeUndefined()

    for (const unit of state.units) unit.endurance = 0
    tileAtCell(8).health = 0
    store.tick()
    expect(bastion.rallied).toBe(true)
    expect(store.currentNotice()?.title).toBe('Final Rally')
    for (const unit of state.units) expect(unit.endurance).toBe(unit.def.endurance)
  })
})
