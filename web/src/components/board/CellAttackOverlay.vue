<script setup lang="ts">
import { computed } from 'vue'
import { RAIDERS_NAME } from '@/game/data'
import { cityReduction, enemyBonus, unitsOnAttack } from '@/game/store'
import type { Attack, Tile } from '@/game/types'

const props = defineProps<{ attack: Attack; tile: Tile }>()
const defenders = computed(() => unitsOnAttack(props.attack.id))
const reduction = computed(() => cityReduction(props.tile))
</script>

<template>
  <span class="overlay" :class="{ incoming: attack.status === 'incoming' }">
    <span
      class="attack"
      :title="attack.enemy ? `${attack.enemy.name}. ${attack.enemy.description}` : RAIDERS_NAME"
    >
      <template v-if="attack.status === 'incoming'">! </template>
      <span class="label">ATK </span>{{ attack.strength + enemyBonus(attack) }}
      <template v-if="attack.merged"> ×{{ attack.merged + 1 }}</template>
      <template v-if="attack.deep"> ½</template>
    </span>
    <span
      v-if="attack.status === 'fighting'"
      class="ticks"
      :title="`Fight ${attack.elapsed}/${attack.duration} ticks`"
    >
      {{ attack.elapsed }}/{{ attack.duration }}
    </span>
    <span v-else-if="reduction" class="reduction">−{{ reduction }} defense</span>
    <span
      v-if="defenders.length"
      class="defenders"
      :title="defenders.map((u) => u.def.name).join(', ')"
    >
      {{ defenders.length }} def
    </span>
  </span>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.overlay {
  position: absolute;
  inset: 5% 4% auto;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  color: #fff4d8;
  font-size: clamp(8px, 8.4cqw, 15px);
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
  white-space: nowrap;
}
.incoming {
  flex-direction: column;
  align-items: flex-end;
}
.attack,
.ticks,
.defenders {
  border: 1px solid #99764c;
  padding: 0 4%;
  background: #08101bd9;
}
.attack {
  background: #772611e6;
}
.reduction {
  color: $color-accent;
}
.defenders {
  position: absolute;
  top: 110%;
  left: 0;
  color: $color-health;
  border-color: #456140;
  .incoming & {
    top: 0;
  }
}
@container (max-width:85px) {
  .reduction,
  .defenders {
    display: none;
  }
  .attack,
  .ticks {
    padding: 0 2%;
  }
}
@container (max-width:68px) {
  .label {
    display: none;
  }
}
</style>
