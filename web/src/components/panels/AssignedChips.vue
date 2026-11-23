<script setup lang="ts">
import { computed } from 'vue'
import { isRushed, isUnitLocked, remainingPreview, unassignUnit, unitsOnAttack } from '@/game/store'
import type { Attack } from '@/game/types'

const props = defineProps<{ attack: Attack }>()

const units = computed(() => unitsOnAttack(props.attack.id))
const remaining = computed(() => remainingPreview(props.attack))

function unitDamage(unitId: string) {
  return remaining.value?.unitDamage.find((d) => d.unitId === unitId)
}

function chipTitle(unitId: string) {
  if (isRushed(unitId)) return 'Rushed in, half strength'
  return isUnitLocked(unitId) ? 'Fighting until the fight ends' : 'Click to recall'
}
</script>

<template>
  <div class="assigned">
    <button
      v-for="unit in units"
      :key="unit.id"
      class="chip"
      :class="{ locked: isUnitLocked(unit.id) }"
      :title="chipTitle(unit.id)"
      @click.stop="unassignUnit(unit.id)"
    >
      {{ unit.def.name }}
      <span v-if="isRushed(unit.id)" class="rushed">½</span>
      <template v-if="remaining">
        (-{{ unitDamage(unit.id)?.enduranceLoss ?? 0 }} end, -{{
          unitDamage(unit.id)?.healthLoss ?? 0
        }}
        hp)
      </template>
      <template v-if="!isUnitLocked(unit.id)">x</template>
    </button>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.assigned {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.chip {
  padding: 2px 8px;
  border: 1px solid $color-border;
  border-radius: 999px;
  background: $color-surface;
  color: $color-text;
  font: inherit;
  font-size: 12px;
  cursor: pointer;

  &.locked {
    border-color: $color-attack;
    cursor: default;
  }

  .rushed {
    color: $color-danger;
    font-weight: 700;
  }
}
</style>
