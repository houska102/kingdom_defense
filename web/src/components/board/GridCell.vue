<script setup lang="ts">
import { computed } from 'vue'
import { isCaravan } from '@/game/caravan'
import { tileDefense } from '@/game/entities'
import {
  attackOnTile,
  escapeFails,
  escapeStatus,
  exposedSidesOf,
  remainingPreview,
  state,
  tileAt,
} from '@/game/store'
import type { Direction } from '@/game/types'
import CaravanBadge from '@/components/caravan/CaravanBadge.vue'
import StatBar from '@/components/shared/StatBar.vue'
import CellAttackOverlay from './CellAttackOverlay.vue'

const FRONT_MARKER = 5
const MARKER_OFFSETS: Record<Direction, string> = {
  north: `0 ${FRONT_MARKER}px`,
  south: `0 -${FRONT_MARKER}px`,
  west: `${FRONT_MARKER}px 0`,
  east: `-${FRONT_MARKER}px 0`,
}

const props = defineProps<{ cell: number; active: boolean }>()

const tile = computed(() => tileAt(props.cell))
const attack = computed(() => (tile.value ? attackOnTile(tile.value.id) : undefined))
const threat = computed(() => (attack.value ? remainingPreview(attack.value)?.tileDamage : 0))
const exposed = computed(() => (tile.value ? exposedSidesOf(tile.value) : []))
/** Null without an escape order, otherwise whether the escape would fail. */
const escapeBlocked = computed(() =>
  tile.value?.escaping ? escapeFails(escapeStatus(tile.value)) : null,
)
const dense = computed(() => state.gridSize >= 5)

const frontMarkerShadow = computed(() => {
  if (exposed.value.length === 0) return undefined
  return exposed.value.map((side) => `inset ${MARKER_OFFSETS[side]} 0 var(--marker)`).join(', ')
})

const title = computed(
  () =>
    [
      exposed.value.length && `Exposed from ${exposed.value.join(', ')}: attacked first`,
      tile.value?.prebuilt && 'Prebuilt: cannot be moved',
    ]
      .filter(Boolean)
      .join('. ') || undefined,
)
</script>

<template>
  <button
    class="cell"
    :class="{
      empty: !tile,
      ruined: tile && tile.health === 0,
      attacked: !!attack,
      active,
      prebuilt: tile?.prebuilt,
      dense,
    }"
    :style="{ boxShadow: frontMarkerShadow }"
    :title="title"
  >
    <template v-if="tile">
      <span class="name">{{ tile.def.name }}</span>
      <span v-if="tile.prebuilt && state.phase === 'setup'" class="prebuilt-badge">Prebuilt</span>
      <span class="defense">
        DEF {{ tileDefense(tile) }}
        <em v-if="tile.bonusDefense > 0">(+{{ tile.bonusDefense }})</em>
        <em v-else-if="tile.bonusDefense < 0" class="lowered">({{ tile.bonusDefense }})</em>
        <span v-if="escapeBlocked !== null" class="escaping" :class="{ blocked: escapeBlocked }">
          {{ escapeBlocked ? 'escape fails' : 'escaping' }}
        </span>
      </span>
      <StatBar :value="tile.health" :max="tile.def.health" kind="health" :threat="threat" />
      <CellAttackOverlay v-if="attack" :attack="attack" :tile="tile" :dense="dense" />
      <CaravanBadge v-if="isCaravan(tile)" class="hoard-badge" :tile="tile" />
    </template>
  </button>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.cell {
  --marker: #{$color-attack};

  position: relative;
  aspect-ratio: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 4px;
  padding: $spacing;
  border: 2px solid transparent;
  border-radius: 0;
  /* The city art is drawn on the canvas underneath, this only keeps the stats readable. */
  background: linear-gradient(to top, rgb(0 0 0 / 65%), transparent 45%);
  color: $color-text;
  font: inherit;
  text-align: left;
  text-shadow: 0 1px 2px rgb(0 0 0 / 80%);
  cursor: pointer;

  &.empty {
    background: none;
  }

  &.ruined {
    opacity: 0.6;
  }

  &.attacked {
    border-color: $color-attack;
  }

  &.active {
    outline: 2px solid $color-accent;
    outline-offset: -4px;
  }

  &:hover {
    background-color: rgb(255 255 255 / 8%);
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .defense {
    font-size: 12px;
    color: $color-muted;

    .lowered {
      color: $color-attack;
    }
  }

  .escaping {
    margin-left: 4px;
    font-style: italic;
    color: $color-accent;

    &.blocked {
      color: $color-attack;
    }
  }

  .prebuilt-badge {
    position: absolute;
    top: 6px;
    left: 6px;
    font-size: 10px;
    color: $color-muted;
    text-transform: uppercase;
  }

  .hoard-badge {
    position: absolute;
    top: 30px;
    left: 6px;
    margin: 0;
    font-size: 12px;
    font-weight: 700;
  }
}

.cell.dense {
  gap: 3px;
  padding: 6px;
  font-size: 13px;

  .defense {
    font-size: 11px;
  }

  .prebuilt-badge {
    top: 4px;
    left: 4px;
    padding: 1px 4px;
    font-size: 10px;
  }

  .hoard-badge {
    top: 24px;
    left: 4px;
    font-size: 11px;
  }
}

@media (max-width: $mobile-max) {
  .cell {
    gap: 2px;
    padding: 4px;
    font-size: 12px;

    .defense {
      font-size: 10px;
    }
  }

  .cell.dense {
    padding: 3px;
    font-size: 10px;

    .defense {
      display: none;
    }

    .prebuilt-badge {
      top: 2px;
      left: 2px;
      padding: 0 3px;
      font-size: 9px;
    }

    .hoard-badge {
      top: 16px;
      left: 2px;
      font-size: 9px;
    }
  }
}
</style>
