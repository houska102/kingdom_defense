<script setup lang="ts">
import { computed } from 'vue'
import { attackOfUnit, state } from '@/game/store'
import GarrisonList from './GarrisonList.vue'
import UnitCard from './UnitCard.vue'

const available = computed(() => state.units.filter((unit) => !attackOfUnit(unit.id)).length)
</script>

<template>
  <GarrisonList :summary="`${available} available`">
    <p v-if="state.units.length === 0" class="hint">Your whole garrison has fallen.</p>
    <UnitCard v-for="unit in state.units" :key="unit.id" :unit="unit" :targeting="false" />
  </GarrisonList>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.hint {
  margin: 0;
  color: $color-muted;
  font-size: ui(12);
}
</style>
