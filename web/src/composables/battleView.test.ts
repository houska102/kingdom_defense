import { effectScope, nextTick } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ALL_TILE_DEFS } from '@/game/data'
import { createTile } from '@/game/entities'
import { createRaid } from '@/game/raid'
import { acknowledgeNotice, canTick, restart, state } from '@/game/store'
import type { Attack } from '@/game/types'
import { useDefendModal } from './useDefendModal'
import { battleShortcut } from './useGameClock'

let scope: ReturnType<typeof effectScope>

beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
  restart()
  state.phase = 'battle'
  state.paused = false
  state.tiles = [createTile(state, ALL_TILE_DEFS.wall, 0)]
})

afterEach(() => {
  scope.stop()
  vi.useRealTimers()
})

function front() {
  const attack: Attack = {
    id: 'first',
    tileId: state.tiles[0].id,
    strength: 1,
    status: 'fighting',
    elapsed: 3,
    merged: 0,
    tileDamageDealt: 0,
    raid: createRaid(0),
  }
  state.attacks = [attack]
  const view = scope.run(useDefendModal)!
  view.attackId.value = attack.id
  return view
}

it('retains the final volley until the outcome clears, then releases the clock', async () => {
  const view = front()
  const raid = state.attacks[0].raid!
  raid.shots = [{ from: 72, to: 60, soldiers: 5 }]
  state.attacks = []
  await nextTick()
  vi.advanceTimersByTime(250)
  expect(view.attack.value?.raid?.shots).toEqual(raid.shots)
  expect(canTick()).toBe(false)
  vi.advanceTimersByTime(1800)
  expect(view.attack.value).toBeUndefined()
  expect(canTick()).toBe(true)
})

it('shows a lost front before opening an attack arriving on the same tick', async () => {
  const view = front()
  state.tiles[0].health = 0
  const tile = createTile(state, ALL_TILE_DEFS.house, 1)
  state.tiles.push(tile)
  const next = { ...state.attacks[0], id: 'next', tileId: tile.id, status: 'incoming' as const }
  state.attacks = [next]
  state.paused = true
  await nextTick()
  expect(view.attack.value?.id).toBe('first')
  battleShortcut({ code: 'Space', preventDefault: vi.fn() } as unknown as KeyboardEvent)
  expect(next.status).toBe('incoming')
  vi.advanceTimersByTime(2000)
  expect(view.attack.value?.id).toBe('next')
  expect(state.paused).toBe(true)
})

it('keeps the result at day end and cancels its timer on dismissal', async () => {
  const view = front()
  state.attacks = []
  state.phase = 'draft'
  await nextTick()
  expect(view.attack.value?.id).toBe('first')
  view.attackId.value = null
  expect(view.attack.value).toBeUndefined()
  expect(vi.getTimerCount()).toBe(0)
})

it('captures Space inside the battle dialog once per press, even on a button', () => {
  const event = {
    code: 'Space',
    target: { tagName: 'BUTTON' },
    preventDefault: vi.fn(),
  }
  battleShortcut(event as unknown as KeyboardEvent)
  expect(state.paused).toBe(true)
  battleShortcut({ ...event, repeat: true } as unknown as KeyboardEvent)
  expect(state.paused).toBe(true)
  expect(event.preventDefault).toHaveBeenCalledTimes(2)
  battleShortcut(event as unknown as KeyboardEvent)
  expect(state.paused).toBe(false)
})

it('keeps a manual pause after dismissing the last notice', () => {
  state.notices = [{ title: 'Final Rally', text: '' }]
  battleShortcut({ code: 'Space', preventDefault: vi.fn() } as unknown as KeyboardEvent)
  acknowledgeNotice()
  expect(state.paused).toBe(true)
})
