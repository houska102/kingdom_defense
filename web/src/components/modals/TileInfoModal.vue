<script setup lang="ts">
import { computed, watch } from 'vue'
import { tileArt } from '@/canvas/art'
import TileExtras from '@/components/board/TileExtras.vue'
import TileInfo from '@/components/board/TileInfo.vue'
import AppModal from '@/components/shared/AppModal.vue'
import { tileById } from '@/game/store'

const props = defineProps<{ tileId: string }>()
const emit = defineEmits<{ close: [] }>()

const tile = computed(() => tileById(props.tileId))

watch(tile, (current) => {
  if (!current) emit('close')
})
</script>

<template>
  <AppModal v-if="tile" :title="tile.def.name" @close="emit('close')">
    <img :src="tileArt(tile.health ? tile.def.id : 'ruin')" alt="" />
    <TileInfo :tile="tile">
      <TileExtras :tile="tile" />
    </TileInfo>
  </AppModal>
</template>

<style scoped>
img {
  display: block;
  width: 108px;
  height: 100px;
  object-fit: contain;
  margin: 4px auto 16px;
  filter: drop-shadow(0 6px 6px black);
}
</style>
