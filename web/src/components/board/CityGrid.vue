<script setup lang="ts">
import { computed } from 'vue'
import { FRAME_CELLS } from '@/canvas/cityScene'
import type { GridHighlight } from '@/composables/useBoardInteraction'
import { attackOnTile, state, tileAt } from '@/game/store'
import AttackBanner from './AttackBanner.vue'
import CityCanvas from './CityCanvas.vue'
import GridCell from './GridCell.vue'

const props = defineProps<{
  /** Highlights cells that react to clicks in the current interaction. */
  highlight: GridHighlight
}>()

const emit = defineEmits<{ cellClick: [cell: number] }>()

const cells = computed(() =>
  Array.from({ length: state.gridSize * state.gridSize }, (_, cell) => cell),
)

/** Keeps the cells inside the terrain frame drawn on the canvas. Percent padding follows the width. */
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${state.gridSize}, minmax(0, 1fr))`,
  padding: `${(FRAME_CELLS / (state.gridSize + 2 * FRAME_CELLS)) * 100}%`,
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
  <div class="battlefield" :class="`from-${state.attackDirection}`">
    <AttackBanner class="banner" />
    <div class="city-board">
      <CityCanvas />
      <div class="city-grid" :style="gridStyle">
        <GridCell
          v-for="cell in cells"
          :key="cell"
          :cell="cell"
          :active="isActive(cell)"
          @click="emit('cellClick', cell)"
        />
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

/* --board-width is set by the page layout and grows with the grid size. */
$grid-width: var(--board-width, 600px);
$side-banner-width: 48px;

.battlefield {
  display: grid;
  gap: $spacing;
  width: min(100%, $grid-width);

  &.from-north {
    grid-template-areas: 'banner' 'grid';
  }

  &.from-south {
    grid-template-areas: 'grid' 'banner';
  }

  &.from-west {
    grid-template-areas: 'banner grid';
    grid-template-columns: auto minmax(0, 1fr);
  }

  &.from-east {
    grid-template-areas: 'grid banner';
    grid-template-columns: minmax(0, 1fr) auto;
  }

  &.from-west,
  &.from-east {
    width: min(100%, calc(#{$grid-width} + #{$side-banner-width}));
  }
}

.banner {
  grid-area: banner;
}

.city-board {
  grid-area: grid;
  position: relative;
  aspect-ratio: 1;
}

/* Cells sit flush so they line up with the canvas cells underneath. */
.city-grid {
  position: relative;
  display: grid;
  box-sizing: border-box;
  height: 100%;
}
</style>
