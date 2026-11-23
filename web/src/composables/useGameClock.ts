import { onBeforeUnmount, onMounted, watch } from 'vue'
import { canTick, pause, state, tick, togglePause } from '@/game/store'
import { TICK_MS } from '@/game/data'
import { createClock } from './clock'

/** Runs the battle ticks while mounted. Space toggles pause, a hidden tab pauses the battle. */
export function useGameClock() {
  const clock = createClock({ interval: () => TICK_MS / state.speed, running: canTick, tick })

  const onVisibility = () => {
    if (document.hidden) pause()
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || state.phase !== 'battle' || e.repeat) return
    const target = e.target instanceof HTMLElement ? e.target : null
    if (target?.closest('input, textarea, button, [aria-modal]')) return
    e.preventDefault()
    togglePause()
  }

  watch([() => state.speed, canTick], () => clock.wake())

  onMounted(() => {
    clock.start()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('keydown', onKey)
  })

  onBeforeUnmount(() => {
    clock.stop()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('keydown', onKey)
  })
}
