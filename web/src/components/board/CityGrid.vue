<script setup lang="ts">
import { computed } from 'vue'
import { FRAME_CELLS } from '@/canvas/cityScene'
import type { GridHighlight } from '@/composables/useBoardInteraction'
import { attackOnTile, state, tileAt } from '@/game/store'
import CityCanvas from './CityCanvas.vue'
import GridCell from './GridCell.vue'

const props = defineProps<{
  /** Highlights cells that react to clicks in the current interaction. */
  highlight: GridHighlight
}>()

const emit = defineEmits<{ cellClick: [cell: number]; inspect: [cell: number | null] }>()

const cells = computed(() =>
  Array.from({ length: state.gridSize * state.gridSize }, (_, cell) => cell),
)

/** Match the inset and cell size of the underlying canvas for all campaign grid sizes. */
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${state.gridSize}, minmax(0, 1fr))`,
  gridTemplateRows: `repeat(${state.gridSize}, minmax(0, 1fr))`,
  inset: `${(FRAME_CELLS / (state.gridSize + 2 * FRAME_CELLS)) * 100}%`,
}))

function isActive(cell: number): boolean {
  const tile = tileAt(cell)
  switch (props.highlight) {
    case 'empty':
      return !tile
    case 'filled':
      return !!tile && !tile.prebuilt
    case 'attacked':
      return !!tile && !!attackOnTile(tile.id)
    case 'alive':
      return !!tile && tile.health > 0
    default:
      return false
  }
}
</script>

<template>
  <div class="city-board">
    <CityCanvas />
    <div class="city-grid" :style="gridStyle" @mouseleave="emit('inspect', null)">
      <template v-for="n in state.gridSize" :key="`axis-${n}`">
        <span aria-hidden="true" class="column" :style="{ gridColumn: `${n} / ${n + 1}` }">{{
          String.fromCharCode(64 + n)
        }}</span>
        <span aria-hidden="true" class="row" :style="{ gridRow: `${n} / ${n + 1}` }">{{ n }}</span>
      </template>
      <GridCell
        v-for="cell in cells"
        :key="cell"
        :cell="cell"
        :active="isActive(cell)"
        @mouseenter="emit('inspect', cell)"
        @focus="emit('inspect', cell)"
        @blur="emit('inspect', null)"
        @click="emit('cellClick', cell)"
      />
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.city-board {
  position: relative;
  aspect-ratio: 1;
  width: 100%;
  flex: none;
  border: 1px solid $color-border;
  container-type: inline-size;
  background: #1b211f url('@/assets/earth.webp');
}

.city-grid {
  position: absolute;
  display: grid;
  outline: 1px solid #d9c58538;
}

.column,
.row {
  position: absolute;
  display: grid;
  place-items: center;
  color: $color-text;
  font: 600 clamp(9px, 1.95cqw, 16px) $font-display;
  text-shadow:
    0 1px 2px #000,
    0 0 4px #000;
}
.column {
  inset: auto 0 100%;
  height: 6cqw;
}
.row {
  inset: 0 100% 0 auto;
  width: 6cqw;
}
</style>
