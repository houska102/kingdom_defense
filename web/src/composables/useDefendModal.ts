import { computed, ref, shallowRef, watch } from 'vue'
import { holdTicks, incomingAttacks, state, tileById } from '@/game/store'
import type { Attack } from '@/game/types'

/** Open on a new front, but don't reopen a dismissed attack when assignments change. */
export function useDefendModal() {
  const attackId = ref<string | null>(null)
  const live = computed(() => state.attacks.find((a) => a.id === attackId.value))
  const ending = shallowRef<Attack>()
  const attack = computed(() => ending.value ?? (state.phase === 'battle' ? live.value : undefined))

  // Keep the actual final raid (including its last volley) for the view only.
  // Capture removal synchronously, before a new attack or a day change takes over.
  watch(
    [attackId, live],
    ([id, current], [, previous], cleanup) => {
      if (current || !previous || previous.id !== id || state.phase !== 'battle') return
      const tile = tileById(previous.tileId)
      if (!tile || (tile.health && previous.raid?.enemies.length)) return
      ending.value = previous
      const release = holdTicks()
      const timer = setTimeout(() => {
        attackId.value = incomingAttacks()[0]?.id ?? null
      }, 1800)
      cleanup(() => {
        clearTimeout(timer)
        ending.value = undefined
        release()
      })
    },
    { flush: 'sync' },
  )

  watch(
    () => state.phase,
    (phase) => {
      if (phase !== 'battle' && !ending.value) attackId.value = null
    },
  )

  watch(
    () => incomingAttacks().map((a) => a.id),
    (ids, old) => {
      const fresh = ids.find((id) => !old.includes(id))
      if (fresh && !ending.value) attackId.value = fresh
    },
  )

  return { attackId, attack }
}
