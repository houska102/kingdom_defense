<script setup lang="ts">
import { computed } from 'vue'
import { selectTileDef, state, tileDef } from '@/game/store'

const entries = computed(() =>
  Object.entries(state.palette).flatMap(([defId, count]) => {
    const def = tileDef(defId)
    return def ? [{ def, count }] : []
  }),
)
</script>

<template>
  <section class="panel">
    <h2>Buildings</h2>
    <p class="hint">Pick a building, then click an empty cell. Click a placed tile to remove it.</p>
    <div class="list">
      <button
        v-for="{ def, count } in entries"
        :key="def.id"
        class="item"
        :class="{ selected: state.selectedTileDefId === def.id }"
        :disabled="count === 0"
        @click="selectTileDef(def.id)"
      >
        <span class="title">
          {{ def.name }} <span class="count">x{{ count }}</span>
        </span>
        <span class="stats">DEF {{ def.defense }} / HP {{ def.health }}</span>
        <span class="desc">{{ def.description }}</span>
      </button>
    </div>
  </section>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.item.selected {
  border-color: $color-accent;
}
</style>
