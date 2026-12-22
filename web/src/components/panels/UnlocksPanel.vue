<script setup lang="ts">
import { computed } from 'vue'
import { ALL_TILE_DEFS, ALL_UNIT_DEFS } from '@/game/data'
import { state } from '@/game/store'

const kingdomUnlocks = computed(() => {
  const units: Record<string, number> = {}
  for (const id of state.unitUnlocks) units[id] = (units[id] ?? 0) + 1
  return [
    ...Object.entries(state.tileUnlocks).map(([id, n]) => `${ALL_TILE_DEFS[id].name} +${n}`),
    ...Object.entries(units).map(([id, n]) => `${ALL_UNIT_DEFS[id].name}${n > 1 ? ` ×${n}` : ''}`),
  ]
})
</script>

<template>
  <section v-if="state.phase === 'setup' && kingdomUnlocks.length" class="panel">
    <h2>Kingdom unlocks</h2>
    <ul>
      <li v-for="item in kingdomUnlocks" :key="item">{{ item }}</li>
    </ul>
  </section>
  <section v-if="state.unlocks.length" class="panel">
    <h2>Unlocked for later cities</h2>
    <ul>
      <li v-for="card in state.unlocks" :key="card.id">{{ card.name }}</li>
    </ul>
  </section>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

ul {
  margin: 0;
  padding-left: $spacing * 2;
  font-size: 13px;
}
</style>
