import { expect, it } from 'vitest'
import { BattleMotion, squadFigures } from '@/canvas/battleMotion'
import { createClock } from '@/composables/clock'
import { holdTicks, step, tick } from './battle'
import { ALL_TILE_DEFS, DAY_TICKS, TICK_MS } from './data'
import { createTile } from './entities'
import { createGame } from './game'
import { assignUnit } from './orders'
import { prepareRaid } from './queries'
import { STEPS_PER_TICK } from './raid'
import { placeTile, startCity } from './setup'
import * as store from './store'
import type { Attack } from './types'

function battle() {
  const game = createGame(13)
  const { state } = game
  state.battleEvents = []
  placeTile(game, 0, 'wall')
  placeTile(game, 1, 'wall')
  placeTile(game, 13, 'keep')
  state.pickedUnitDefIds = ['knights', 'archers', 'militia']
  startCity(game)
  for (const tile of state.tiles.slice(0, 2)) {
    const attack: Attack = {
      id: `attack-${tile.id}`,
      tileId: tile.id,
      status: 'fighting',
      strength: 4,
      elapsed: 0,
      merged: 0,
      tileDamageDealt: 0,
    }
    state.attacks.push(attack)
    state.assignments[attack.id] = []
    prepareRaid(game, attack)!.delay = 5
  }
  return game
}

it('produces identical raids at 1×, 2× and 4× with different render rates or no view', () => {
  function run(speed: number, frameMs?: number) {
    const game = battle()
    const { state } = game
    for (const attack of state.attacks) attack.raid!.delay = 0
    const raid = state.attacks[0].raid!
    let now = 0
    const clock = createClock({
      now: () => now,
      interval: () => TICK_MS / STEPS_PER_TICK / speed,
      running: () => true,
      tick: () => step(game),
      maxCatchUp: STEPS_PER_TICK * 4,
    })
    const view = new BattleMotion()
    const end = (2 * TICK_MS) / speed
    clock.start()
    try {
      while (now < end) {
        now = Math.min(end, now + (frameMs ?? end))
        clock.wake()
        if (frameMs) {
          view.advance(now, TICK_MS / STEPS_PER_TICK / speed)
          view.update(
            {
              attack: 'first',
              step: raid.step,
              figures: raid.enemies.flatMap((e) => squadFigures(String(e.id), e, 'orc')),
              shots: raid.shots,
            },
            true,
          )
        }
      }
    } finally {
      clock.stop()
    }
    expect(state.tick).toBe(2)
    expect(
      state.attacks.every((a) => a.raid!.enemies.some((e) => e.members!.some((s) => s.y > 2))),
    ).toBe(true)
    return state.attacks
  }
  const unseen = run(1)
  expect(run(1, 16)).toEqual(unseen)
  expect(run(2, 33)).toEqual(unseen)
  expect(run(4, 90)).toEqual(unseen)
})

it('advances every front while city effects wait for the twentieth step', () => {
  const game = battle()
  const { state } = game
  for (let i = 1; i < STEPS_PER_TICK; i++) step(game)
  expect(state).toMatchObject({ tick: 0, substep: 19, attackCharge: 0 })
  for (const attack of state.attacks) {
    expect(attack.elapsed).toBe(0)
    expect(attack.raid!.step).toBe(19)
  }
  const release = holdTicks(game)
  tick(game)
  expect(state.substep).toBe(19)
  release()
  tick(game)
  expect(state).toMatchObject({ tick: 1, substep: 0 })
  expect(state.attackCharge).toBeGreaterThan(0)
  for (const attack of state.attacks) {
    expect(attack.elapsed).toBe(1)
    expect(attack.raid!.step).toBe(20)
  }
})

it('settles a lost front immediately but excludes its defenders from this hospital cycle', () => {
  const game = battle()
  const { state } = game
  state.tiles.push(createTile(state, ALL_TILE_DEFS.fieldHospital, 15))
  state.tick = 4
  const [knights, casualty] = state.units
  knights.health = 1
  assignUnit(game, knights.id, state.attacks[0].id)
  step(game)
  expect(state.engaged).toEqual([knights.id])
  state.tiles[0].health = 0
  casualty.health = 0
  step(game)
  expect(state.attacks).toHaveLength(1)
  expect(state.fallenUnits).toBe(1)
  expect(state.tick).toBe(4)
  tick(game)
  expect(state.tick).toBe(5)
  expect(knights.health).toBe(1)
  expect(state.engaged).toEqual([])
})

it('waits for the last substep before ending the day', () => {
  const game = battle()
  game.state.tick = DAY_TICKS - 1
  for (let i = 1; i < STEPS_PER_TICK; i++) step(game)
  expect(game.state.phase).toBe('battle')
  step(game)
  expect(game.state).toMatchObject({ phase: 'draft', tick: DAY_TICKS, substep: 0 })
})

it('shares a running forecast until an order, city tick or pause', () => {
  Object.assign(store.state, battle().state)
  const attack = store.state.attacks[0]
  const initial = store.remainingPreview(attack)
  store.step()
  expect(store.remainingPreview(attack)).toBe(initial)
  store.assignUnit(store.state.units[0].id, attack.id)
  const reinforced = store.remainingPreview(attack)
  expect(reinforced).not.toBe(initial)
  store.tick()
  const updated = store.remainingPreview(attack)
  expect(updated).not.toBe(reinforced)
  store.pause()
  expect(store.remainingPreview(attack)).not.toBe(updated)
})
