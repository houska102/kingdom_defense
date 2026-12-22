<script setup lang="ts">
import { computed } from 'vue'
import { squadSize } from '@/game/battlefield'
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
const defender = computed(() => attack.value?.raid?.defenders[props.unit.id])
const soldiers = computed(() => defender.value?.soldiers ?? squadSize(props.unit.id))
const details = computed(() =>
  [tile.value?.def.name, props.unit.def.description].filter(Boolean).join(' · '),
)

/** Estimated losses with the current positions and assignments. */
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
    :ammo="defender?.ammo"
    :rushed="isRushed(unit.id)"
    :title="details"
    :aria-description="targeting ? undefined : details"
  >
    <span>{{ soldiers }} {{ soldiers === 1 ? 'soldier' : 'soldiers' }}</span>
    <span v-if="attack" class="assigned">
      {{ attack.status === 'fighting' ? 'Locked' : 'Defending' }} · {{ position }}
      <template v-if="targeting">{{ tile?.def.name }}</template>
      <strong v-if="defender?.retreating"> · Falling back</strong>
    </span>
    <span v-else>Ready</span>
    <template #notes>
      <span
        v-if="targeting && damage && (damage.enduranceLoss || damage.healthLoss)"
        class="incoming"
      >
        Forecast: −{{ damage.enduranceLoss }} END · −{{ damage.healthLoss }} HP
      </span>
      <strong v-if="dies" class="dies">Lethal damage forecast</strong>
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
