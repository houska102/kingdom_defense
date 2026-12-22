<script setup lang="ts">
import { computed } from 'vue'
import { tileArt } from '@/canvas/art'
import TileExtras from '@/components/board/TileExtras.vue'
import TileInfo from '@/components/board/TileInfo.vue'
import { exposedSidesOf, state } from '@/game/store'
import type { Tile } from '@/game/types'

const props = defineProps<{ tile: Tile }>()
const position = computed(() => {
  const { cell } = props.tile
  return String.fromCharCode(65 + (cell % state.gridSize)) + (1 + Math.floor(cell / state.gridSize))
})
const exposed = computed(() => exposedSidesOf(props.tile))
</script>

<template>
  <section class="preview">
    <h2>{{ tile.def.name }}</h2>
    <div class="location">
      {{ position }} / {{ tile.health ? (exposed.length ? 'Exposed' : 'Sheltered') : 'Ruins' }}
    </div>
    <img :src="tileArt(tile.health ? tile.def.id : 'ruin')" alt="" />
    <TileInfo :tile="tile">
      <TileExtras v-if="tile.health" :tile="tile" preview />
    </TileInfo>
    <p v-if="tile.health && exposed.length">Exposed from {{ exposed.join(', ') }}.</p>
  </section>
</template>

<style scoped lang="scss">
@use '@/styles/variables' as *;

.preview {
  font-size: ui(12);
  line-height: 1.45;
  color: $color-muted;
}

h2 {
  margin: 0.3em 0;
  font: 400 ui(21) / 1.2 $font-display;
  color: $color-text;
}

.location {
  padding-bottom: 0.8em;
  border-bottom: 1px solid $color-border;
  color: $color-accent;
  font-size: ui(10);
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

img {
  display: block;
  width: 68%;
  aspect-ratio: 1;
  object-fit: contain;
  margin: 1.5em auto;
  filter: drop-shadow(0 4px 5px #000b);
}

:deep(.desc) {
  margin-top: 0.6em;
  color: $color-text;
}
</style>
