<script setup lang="ts">
import { computed } from 'vue'
import { RAIDERS_NAME } from '@/game/data'
import { cityReduction, enemyBonus, state, unitsOnAttack } from '@/game/store'
import type { Attack, Tile } from '@/game/types'

const props = defineProps<{ attack: Attack; tile: Tile; dense: boolean }>()

const fightProgress = computed(() =>
  props.attack.status === 'fighting' ? (props.attack.elapsed / props.attack.duration) * 100 : null,
)
const defenders = computed(() => unitsOnAttack(props.attack.id))
const reduction = computed(() => (state.phase !== 'setup' ? cityReduction(props.tile) : 0))
</script>

<template>
  <span class="overlay" :class="{ dense }">
    <span
      v-if="fightProgress !== null"
      class="fight-bar"
      :title="`Fight ${attack.elapsed}/${attack.duration} ticks`"
    >
      <span :style="{ width: `${fightProgress}%` }" />
    </span>
    <span class="attack-info">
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
  </span>
</template>

<style lang="scss" scoped>
@use 'sass:color';
@use '@/styles/variables' as *;

/* See-through badges, the attacking horde is drawn on the canvas underneath. */
$badge-alpha: 0.45;

/* Covers the cell so the badges sit in its corners, clicks still reach the cell. */
.overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;

  > * {
    pointer-events: auto;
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
  background: color.change($color-attack, $alpha: $badge-alpha);
  font-size: 12px;
  font-weight: 700;
  text-align: right;
  text-shadow: 0 1px 2px rgb(0 0 0 / 90%);

  &.merged {
    background: color.change($color-danger, $alpha: $badge-alpha);
    box-shadow: 0 0 8px color.change($color-danger, $alpha: $badge-alpha);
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
  background: color.change($color-health, $alpha: $badge-alpha);
  color: $color-text;
  text-shadow: 0 1px 2px rgb(0 0 0 / 90%);
  font-size: 11px;
  font-weight: 700;
}

.reduction {
  font-size: 10px;
  color: $color-accent;
}

@keyframes incoming-pulse {
  to {
    box-shadow: 0 0 10px $color-attack;
    transform: scale(1.08);
  }
}

.dense {
  .attack-info {
    top: 4px;
    right: 4px;
    gap: 2px;
  }

  .attack-badge {
    padding: 1px 4px;
    font-size: 11px;
  }

  .defenders-badge {
    top: 4px;
    left: 4px;
    padding: 1px 4px;
    font-size: 10px;
  }
}

@media (max-width: $mobile-max) {
  .dense {
    .reduction {
      display: none;
    }

    .attack-info {
      top: 2px;
      right: 2px;
    }

    .attack-badge,
    .defenders-badge {
      padding: 0 3px;
      font-size: 9px;
    }

    .defenders-badge {
      top: 2px;
      left: 2px;
    }
  }
}
</style>
