<script setup lang="ts">
import { computed } from 'vue'
import { isCaravan } from '@/game/caravan'
import { RAIDERS_NAME } from '@/game/enemies'
import { tileDefense } from '@/game/entities'
import {
  attackOnTile,
  cityReduction,
  enemyBonus,
  escapeDamage,
  exposedSidesOf,
  remainingPreview,
  state,
  tileAt,
  unitsOnAttack,
} from '@/game/store'
import type { Direction } from '@/game/types'
import CaravanBadge from '@/components/caravan/CaravanBadge.vue'
import StatBar from '@/components/shared/StatBar.vue'
const FRONT_MARKER = 5
const MARKER_COLOR = '#e0563f'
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
const fightProgress = computed(() =>
  attack.value?.status === 'fighting' ? (attack.value.elapsed / attack.value.duration) * 100 : null,
)
const defenders = computed(() => (attack.value ? unitsOnAttack(attack.value.id) : []))
const reduction = computed(() =>
  tile.value && state.phase !== 'setup' ? cityReduction(tile.value) : 0,
)
const exposed = computed(() => (tile.value ? exposedSidesOf(tile.value) : []))
const dense = computed(() => state.gridSize >= 5)

const frontMarkerShadow = computed(() => {
  if (exposed.value.length === 0) return undefined
  return exposed.value.map((side) => `inset ${MARKER_OFFSETS[side]} 0 ${MARKER_COLOR}`).join(', ')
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
        <span v-if="tile.escaping" class="escaping" :class="{ blocked: escapeDamage(tile) > 0 }">
          {{ escapeDamage(tile) > 0 ? 'escape fails' : 'escaping' }}
        </span>
      </span>
      <StatBar :value="tile.health" :max="tile.def.health" kind="health" :threat="threat" />
      <span
        v-if="fightProgress !== null"
        class="fight-bar"
        :title="`Fight ${attack?.elapsed}/${attack?.duration} ticks`"
      >
        <span :style="{ width: `${fightProgress}%` }" />
      </span>
      <span v-if="attack" class="attack-info">
        <span
          class="attack-badge"
          :class="[
            attack.enemy?.faction,
            { merged: attack.merged > 0, incoming: attack.status === 'incoming' },
          ]"
          :title="attack.enemy ? `${attack.enemy.name}. ${attack.enemy.description}` : RAIDERS_NAME"
        >
          <template v-if="attack.status === 'incoming'">! </template>
          ATK {{ attack.strength + enemyBonus(attack) }}
          <template v-if="attack.merged > 0"> x{{ attack.merged + 1 }}</template>
          <template v-if="attack.deep"> ½</template>
          <span v-if="attack.enemy && !dense" class="enemy-name">{{ attack.enemy.name }}</span>
        </span>
        <span v-if="reduction > 0" class="reduction">-{{ reduction }} tower</span>
      </span>
      <CaravanBadge v-if="isCaravan(tile)" class="hoard-badge" :tile="tile" />
      <span
        v-if="defenders.length"
        class="defenders-badge"
        :title="defenders.map((u) => u.def.name).join(', ')"
      >
        <template v-if="dense">{{ defenders.length }} def</template>
        <template v-else>
          {{ defenders.length }} {{ defenders.length === 1 ? 'defender' : 'defenders' }}
        </template>
      </span>
    </template>
  </button>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.cell {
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
  .attack-info {
    position: absolute;
    top: 6px;
    right: 6px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
  }

  .attack-badge {
    padding: 2px 6px;
    border-radius: 4px;
    background: $color-attack;
    font-size: 12px;
    font-weight: 700;
    text-align: right;

    &.merged {
      background: $color-danger;
      box-shadow: 0 0 8px $color-danger;
    }

    &.incoming {
      animation: incoming-pulse 1s ease-in-out infinite alternate;
    }

    &.undead {
      border-left: 3px solid $color-undead;
    }

    &.demons {
      border-left: 3px solid $color-demons;
    }

    &.orcs {
      border-left: 3px solid $color-orcs;
    }
  }

  .enemy-name {
    display: block;
    font-size: 10px;
    font-weight: 600;
  }

  .fight-bar {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: rgb(0 0 0 / 50%);

    span {
      display: block;
      height: 100%;
      background: $color-attack;
      transition: width 0.25s linear;
    }
  }

  .defenders-badge {
    position: absolute;
    top: 6px;
    left: 6px;
    padding: 2px 6px;
    border-radius: 4px;
    background: $color-health;
    color: $color-bg;
    font-size: 11px;
    font-weight: 700;
  }

  .prebuilt-badge {
    position: absolute;
    top: 6px;
    left: 6px;
    font-size: 10px;
    color: $color-muted;
    text-transform: uppercase;
  }

  .reduction {
    font-size: 10px;
    color: $color-accent;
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

@keyframes incoming-pulse {
  to {
    box-shadow: 0 0 10px $color-attack;
    transform: scale(1.08);
  }
}

.cell.dense {
  gap: 3px;
  padding: 6px;
  font-size: 13px;

  .defense {
    font-size: 11px;
  }

  .attack-info {
    top: 4px;
    right: 4px;
    gap: 2px;
  }

  .attack-badge {
    padding: 1px 4px;
    font-size: 11px;
  }

  .defenders-badge,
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

@media (max-width: 900px) {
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

    .defense,
    .reduction {
      display: none;
    }

    .attack-info {
      top: 2px;
      right: 2px;
    }

    .attack-badge,
    .defenders-badge,
    .prebuilt-badge {
      padding: 0 3px;
      font-size: 9px;
    }

    .defenders-badge,
    .prebuilt-badge {
      top: 2px;
      left: 2px;
    }

    .hoard-badge {
      top: 16px;
      left: 2px;
      font-size: 9px;
    }
  }
}
</style>
