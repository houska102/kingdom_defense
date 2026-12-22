<script setup lang="ts">
import { computed } from 'vue'
import { attackOfUnit, isRushed, remainingPreview, state, tileById } from '@/game/store'
import type { Unit } from '@/game/types'
import UnitPortrait from './UnitPortrait.vue'

const props = defineProps<{ unit: Unit; targeting: boolean }>()

const attack = computed(() => attackOfUnit(props.unit.id))
const tile = computed(() => (attack.value ? tileById(attack.value.tileId) : undefined))
const position = computed(() => {
  if (!tile.value) return '?'
  const { cell } = tile.value
  const column = String.fromCharCode(65 + (cell % state.gridSize))
  return `${column}${Math.floor(cell / state.gridSize) + 1}`
})
const ticksLeft = computed(() =>
  attack.value?.status === 'fighting' ? attack.value.duration - attack.value.elapsed : undefined,
)
const details = computed(() =>
  [tile.value?.def.name, props.unit.def.description].filter(Boolean).join(' · '),
)

/** Damage this unit still takes from its fight with the current assignments. */
const damage = computed(() =>
  attack.value
    ? remainingPreview(attack.value)?.unitDamage.find((d) => d.unitId === props.unit.id)
    : undefined,
)
const dies = computed(() => !!damage.value && damage.value.healthLoss >= props.unit.health)
</script>

<template>
  <UnitPortrait
    :def="unit.def"
    :unit="unit"
    :interactive="targeting"
    :damage="damage"
    :rushed="isRushed(unit.id)"
    :title="details"
    :aria-description="targeting ? undefined : details"
  >
    <span v-if="attack" class="assigned">
      {{ ticksLeft === undefined ? 'Defending' : 'Holding' }} {{ position }}
      <template v-if="targeting">{{ tile?.def.name }}</template>
      <template v-if="ticksLeft !== undefined">
        · {{ ticksLeft }} {{ ticksLeft === 1 ? 'tick' : 'ticks' }}
      </template>
    </span>
    <span v-else>Ready</span>
    <template #notes>
      <span v-if="targeting && damage && damage.absorbed > 0" class="incoming">
        −{{ damage.enduranceLoss }} END · −{{ damage.healthLoss }} HP
      </span>
      <strong v-if="dies" class="dies">Will die!</strong>
    </template>
  </UnitPortrait>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.assigned,
.incoming {
  color: $color-accent;
}

.incoming,
.dies {
  grid-column: 1 / -1;
}

.dies {
  color: $color-attack;
}
</style>
