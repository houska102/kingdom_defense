import { onBeforeUnmount, onMounted, watch } from 'vue'
import {
  canTick,
  currentEvent,
  currentNotice,
  pause,
  state,
  step,
  ticksHeld,
  togglePause,
} from '@/game/store'
import { TICK_MS } from '@/game/data'
import { STEPS_PER_TICK } from '@/game/raid'
import { createClock } from './clock'

/** Capture Space before a focused button, summary or map cell can consume it. */
export function battleShortcut(e: KeyboardEvent) {
  if (state.phase !== 'battle' || (e.code !== 'Space' && e.key !== ' ')) return
  e.preventDefault()
  if (e.repeat) return
  if (ticksHeld() || currentEvent() || currentNotice()) pause()
  else togglePause()
}

/** Runs the battle ticks while mounted. Space toggles pause, a hidden tab pauses the battle. */
export function useGameClock() {
  const clock = createClock({
    interval: () => TICK_MS / STEPS_PER_TICK / state.speed,
    running: canTick,
    tick: step,
    maxCatchUp: 4 * STEPS_PER_TICK,
  })

  const onVisibility = () => {
    if (document.hidden) pause()
  }

  watch([() => state.speed, canTick], clock.wake, { flush: 'sync' })

  onMounted(() => {
    clock.start()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('keydown', battleShortcut, true)
  })

  onBeforeUnmount(() => {
    clock.stop()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('keydown', battleShortcut, true)
  })
}
