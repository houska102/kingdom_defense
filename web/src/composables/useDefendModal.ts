import { computed, ref, watch } from 'vue'
import { incomingAttacks, state } from '@/game/store'

/** Open on a new front, but don't reopen a dismissed attack when assignments change. */
export function useDefendModal() {
  const attackId = ref<string | null>(null)

  const attack = computed(() =>
    state.phase === 'battle' ? state.attacks.find((a) => a.id === attackId.value) : undefined,
  )

  watch(
    () => incomingAttacks().map((a) => a.id),
    (ids, old) => {
      const fresh = ids.find((id) => !old.includes(id))
      if (fresh) attackId.value = fresh
    },
  )

  return { attackId, attack }
}
