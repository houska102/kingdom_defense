import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Raider, Soldier } from '@/game/types'
import {
  BattleMotion,
  carryingLadder,
  FLIGHT_STEPS,
  squadFigures,
  type BattleFrame,
} from './battleMotion'

const enemy: Raider = { id: 7, cell: 13, soldiers: 8, hp: 8, power: 3 }
const soldier = (id: string, x: number, y: number): Soldier => ({
  id,
  x,
  y,
  cell: 13,
  slot: 0,
  power: 1,
  cooldown: 0,
  hp: 1,
  endurance: 1,
})
const frame = (
  step: number,
  members: Soldier[],
  shots: BattleFrame['shots'] = [],
): BattleFrame => ({
  attack: 'north',
  step,
  figures: squadFigures('enemy:7', { ...enemy, members }, 'orc'),
  shots,
})
const shot = { step: 4, from: 13, to: 16, soldiers: 1, x: 1.25, y: 1.5, endX: 4.5, endY: 1.75 }

describe('visible battle motion', () => {
  afterEach(() => vi.restoreAllMocks())

  it('centers incoming troops on the first eight squares of a 3x3 grid and hides reserves', () => {
    const troops = squadFigures('enemy:7', enemy, 'orc')
    expect(troops).toHaveLength(8)
    expect(troops[0]).toMatchObject({ x: 1 + 1 / 6, y: 1 + 1 / 6 })
    expect(troops[2]).toMatchObject({ x: 1 + 5 / 6, y: 1 + 1 / 6 })
    expect(troops[7]).toMatchObject({ x: 1.5, y: 1 + 5 / 6 })
    expect(squadFigures('enemy:7', { ...enemy, queued: true }, 'orc')).toEqual([])
    expect(squadFigures('enemy:7', { ...enemy, members: [] }, 'orc')).toEqual([])
  })

  it('interpolates by ID across in-place updates, casualties, and new arrivals', () => {
    const motion = new BattleMotion()
    motion.advance(0, 50)
    const member = soldier('a', 1.25, 1.5)
    motion.update(frame(1, [member, soldier('b', 2, 3)]), true)
    member.x = 1.75
    member.y = 2.5
    const destination = frame(2, [soldier('c', 4, 4), member])
    motion.update(destination, true)
    motion.advance(25)
    expect(motion.figures).toMatchObject([
      { id: 'c', x: 4, y: 4 },
      { id: 'a', x: 1.5, y: 2 },
    ])
    expect(destination.figures[1].x).toBe(1.75)
    motion.advance(65)
    expect(motion.figures).toEqual(destination.figures)
    expect(motion.moving).toBe(false)
  })

  it('retargets an early step from the displayed position and snaps with reduced motion', () => {
    const motion = new BattleMotion()
    motion.advance(0, 50)
    motion.update(frame(1, [soldier('a', 1, 1)]), true)
    motion.update(frame(2, [soldier('a', 2, 1)]), true)
    motion.advance(12.5)
    motion.update(frame(3, [soldier('a', 3, 1)]), true)
    expect(motion.figures[0].x).toBe(1.25)
    motion.update(frame(4, [soldier('a', 4, 1)], [shot]), false)
    expect(motion.figures[0].x).toBe(4)
    expect(motion.moving).toBe(false)
  })

  it('freezes pending arrows while paused and resumes their stagger at the new speed', () => {
    vi.spyOn(Math, 'random').mockReturnValueOnce(0).mockReturnValueOnce(0.75)
    const motion = new BattleMotion()
    motion.advance(100, 50)
    motion.update(frame(3, [soldier('a', 1, 1)]), true)
    motion.update(frame(4, [soldier('a', 2, 1)], [shot, { ...shot, y: 1.75 }]), true)
    motion.advance(125, 0)
    motion.advance(5125, 25)
    expect(motion.figures[0].x).toBe(1.5)
    expect(motion.flights.map((f) => f.age)).toEqual([0.5, -1.75])
    motion.advance(5137.5)
    expect(motion.figures[0].x).toBe(2)
    expect(motion.flights.map((f) => f.age)).toEqual([1, -1.25])
    motion.advance(5168.75)
    expect(motion.flights.map((f) => f.age)).toEqual([2.25, 0])
  })

  it('keeps each projectile alive through the final frame without replaying retained shots', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValueOnce(0.5).mockReturnValueOnce(0.25)
    const motion = new BattleMotion()
    motion.advance(0, 50)
    const shots = [shot, { ...shot, y: 1.75 }]
    motion.update(frame(3, []), true)
    motion.update(frame(4, [], shots), true)
    motion.advance(50)
    motion.update(frame(5, [], shots), true)
    expect(random).toHaveBeenCalledTimes(2)
    expect(motion.flights).toMatchObject([
      { age: -0.5, x: 1.25, y: 1.5, dx: 3.25, dy: 0.25 },
      { age: 0.25, x: 1.25, y: 1.75, dx: 3.25, dy: 0 },
    ])
    motion.advance((FLIGHT_STEPS + 1) * 50)
    expect(motion.flights).toHaveLength(1)
    motion.advance((FLIGHT_STEPS + 1.5) * 50)
    expect(motion.moving).toBe(false)
  })

  it('never replays movement or shots on a switch or return to a hidden battle', () => {
    const motion = new BattleMotion()
    motion.update(frame(3, [soldier('a', 1, 1)]), true)
    const current = frame(4, [soldier('a', 2, 1)], [shot])
    motion.update({ ...current, attack: 'south' }, true)
    expect(motion.moving).toBe(false)
    motion.update(undefined, true)
    motion.update(current, true)
    motion.update({ ...current, step: 5 }, true)
    expect(motion.figures[0].x).toBe(2)
    expect(motion.moving).toBe(false)
  })

  it('attaches the ladder to the bearer, not the first member or a distant replacement', () => {
    const ladder = { top: 73, carrier: 7, cell: 13, bearer: 'b', raised: false }
    const squad = { ...enemy, members: [soldier('a', 1, 1), soldier('b', 1.5, 1)] }
    expect(carryingLadder(ladder, squad)).toBe(true)
    expect(squadFigures('enemy:7', squad, 'orc', ladder).map((f) => f.carrying)).toEqual([
      false,
      true,
    ])
    expect(carryingLadder({ ...ladder, cell: 14 }, squad)).toBe(false)
  })
})
