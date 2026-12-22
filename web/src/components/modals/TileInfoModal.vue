<script setup lang="ts">
import { computed, watch } from 'vue'
import { tileArt } from '@/canvas/art'
import BattleMap from '@/components/board/BattleMap.vue'
import TileExtras from '@/components/board/TileExtras.vue'
import TileInfo from '@/components/board/TileInfo.vue'
import AppModal from '@/components/shared/AppModal.vue'
import { currentEvent, currentNotice, tileById } from '@/game/store'

const props = defineProps<{ tileId: string }>()
const emit = defineEmits<{ close: [] }>()

const tile = computed(() => tileById(props.tileId))

watch(tile, (current) => {
  if (!current) emit('close')
})
</script>

<template>
  <AppModal v-if="tile" :title="tile.def.name" @close="emit('close')">
    <div v-if="tile.field && tile.health > 0" class="preview">
      <BattleMap v-if="!currentEvent() && !currentNotice()" :key="tile.id" :tile="tile" />
    </div>
    <img v-else :src="tileArt(tile.health ? tile.def.id : 'ruin')" alt="" />
    <TileInfo :tile="tile">
      <TileExtras :tile="tile" />
    </TileInfo>
  </AppModal>
</template>

<style scoped>
.preview {
  aspect-ratio: 4 / 3;
  margin-bottom: 16px;
  outline: 1px solid #957345;
  box-shadow: 0 4px 12px #0007;
}

img {
  display: block;
  width: 108px;
  height: 100px;
  object-fit: contain;
  margin: 4px auto 16px;
  filter: drop-shadow(0 6px 6px black);
}
</style>
