import { computed, ref, watch } from 'vue'
import { useDefendModal } from '@/composables/useDefendModal'
import { attackOnTile, chooseCardTarget, state, tileAt } from '@/game/store'

export type GridHighlight = 'empty' | 'filled' | 'attacked' | 'alive' | null

interface BoardOptions {
  /** Handles a click during setup. Returns false to show the building info instead. */
  onSetupClick: (cell: number) => boolean
  /** Cells highlighted during setup. */
  setupHighlight?: () => GridHighlight
}

/**
 * What clicking the board does in each phase, shared by the desktop and mobile layouts:
 * setup is up to the layout, attacked tiles open the Defend modal, a tile card picks its target,
 * anything else shows the building info.
 */
export function useBoardInteraction({ onSetupClick, setupHighlight }: BoardOptions) {
  const cityOver = computed(() => state.phase === 'cityFallen' || state.phase === 'campaignOver')
  const inBattle = computed(() => state.phase === 'battle' || state.phase === 'draft')
  const tileTargeting = computed(
    () => state.phase === 'draft' && state.pendingCard?.target === 'tile',
  )

  const infoTileId = ref<string | null>(null)
  const { attackId: defendAttackId, attack: defendAttack } = useDefendModal()

  watch(defendAttack, (attack) => {
    if (attack) infoTileId.value = null
  })

  watch(
    () => state.phase,
    (phase) => {
      if (phase !== 'battle') defendAttackId.value = null
      infoTileId.value = null
    },
  )

  const gridHighlight = computed((): GridHighlight => {
    switch (state.phase) {
      case 'setup':
        return setupHighlight?.() ?? null
      case 'battle':
        return 'attacked'
      case 'draft':
        return tileTargeting.value ? 'alive' : null
      default:
        return null
    }
  })

  function onCellClick(cell: number) {
    if (state.phase === 'setup' && onSetupClick(cell)) return
    const tile = tileAt(cell)
    if (!tile) return
    const attack = attackOnTile(tile.id)
    if (state.phase === 'battle' && attack) defendAttackId.value = attack.id
    else if (tileTargeting.value) chooseCardTarget(tile.id)
    else infoTileId.value = tile.id
  }

  return {
    cityOver,
    inBattle,
    tileTargeting,
    gridHighlight,
    onCellClick,
    infoTileId,
    defendAttackId,
    defendAttack,
  }
}
