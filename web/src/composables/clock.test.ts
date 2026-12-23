import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createClock, type ClockOptions } from './clock'

function setup(options: Partial<ClockOptions> = {}) {
  const game = { ticks: 0, running: true, interval: 1000 }
  const clock = createClock({
    interval: () => game.interval,
    running: () => game.running,
    tick: () => game.ticks++,
    now: () => Date.now(),
    ...options,
  })
  return { game, clock }
}

describe('createClock', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('ticks once per interval', () => {
    const { game, clock } = setup()
    clock.start()
    vi.advanceTimersByTime(999)
    expect(game.ticks).toBe(0)
    vi.advanceTimersByTime(1)
    expect(game.ticks).toBe(1)
    vi.advanceTimersByTime(2000)
    expect(game.ticks).toBe(3)
  })

  it('catches up the ticks a late timer missed', () => {
    const { game, clock } = setup()
    clock.start()
    // A long task blocks the main thread: the clock moves on but no timer fires.
    vi.setSystemTime(Date.now() + 2500)
    vi.advanceTimersByTime(1000)
    expect(game.ticks).toBe(3)
    vi.advanceTimersByTime(500)
    expect(game.ticks).toBe(4)
  })

  it('drops whole steps beyond maxCatchUp but retains the fraction', () => {
    const { game, clock } = setup({ maxCatchUp: 4 })
    clock.start()
    vi.setSystemTime(Date.now() + 60_250)
    vi.advanceTimersByTime(1000)
    expect(game.ticks).toBe(4)
    vi.advanceTimersByTime(749)
    expect(game.ticks).toBe(4)
    vi.advanceTimersByTime(1)
    expect(game.ticks).toBe(5)
  })

  it('freezes partial progress and excludes time spent paused', () => {
    const { game, clock } = setup()
    clock.start()
    vi.advanceTimersByTime(900)
    game.running = false
    clock.wake()
    vi.advanceTimersByTime(5000)
    expect(game.ticks).toBe(0)

    game.running = true
    clock.wake()
    vi.advanceTimersByTime(99)
    expect(game.ticks).toBe(0)
    vi.advanceTimersByTime(1)
    expect(game.ticks).toBe(1)
  })

  it('scales the remaining fraction after a speed change while suspended', () => {
    const { game, clock } = setup({ now: () => performance.now() })
    game.interval = 50
    clock.start()
    vi.advanceTimersByTime(20)
    game.running = false
    clock.wake()
    game.interval = 25
    clock.wake()
    vi.advanceTimersByTime(5000)
    game.running = true
    clock.wake()
    vi.advanceTimersByTime(14)
    expect(game.ticks).toBe(0)
    vi.advanceTimersByTime(1)
    expect(game.ticks).toBe(1)
  })

  it('keeps pace when substeps take fractional milliseconds', () => {
    const { game, clock } = setup({ now: () => performance.now(), interval: () => 12.5 })
    clock.start()
    vi.advanceTimersByTime(249)
    expect(game.ticks).toBe(19)
    vi.advanceTimersByTime(1)
    expect(game.ticks).toBe(20)
  })

  it('stops catching up when a tick pauses the game', () => {
    const { game, clock } = setup({
      tick: () => {
        game.ticks++
        game.running = false
        clock.wake()
      },
    })
    clock.start()
    vi.setSystemTime(Date.now() + 3000)
    vi.advanceTimersByTime(1000)
    expect(game.ticks).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keeps the progress of the current tick when the speed changes', () => {
    const { game, clock } = setup()
    clock.start()
    vi.advanceTimersByTime(500)
    game.interval = 250
    clock.wake()
    expect(game.ticks).toBe(0)
    // Half a tick was done at 1x, the other half takes 125ms at 4x.
    vi.advanceTimersByTime(125)
    expect(game.ticks).toBe(1)
    vi.advanceTimersByTime(500)
    expect(game.ticks).toBe(3)
  })

  it('stops ticking once stopped, and wake does not restart it', () => {
    const { game, clock } = setup()
    clock.start()
    vi.advanceTimersByTime(1000)
    clock.stop()
    clock.wake()
    vi.advanceTimersByTime(5000)
    expect(game.ticks).toBe(1)
  })
})
