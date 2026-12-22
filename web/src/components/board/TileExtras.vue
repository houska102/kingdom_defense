<script setup lang="ts">
import { computed } from 'vue'
import CaravanInfo from '@/components/caravan/CaravanInfo.vue'
import { isCaravan } from '@/game/caravan'
import { isEscape } from '@/game/entities'
import { nextTrigger, state } from '@/game/store'
import type { Tile } from '@/game/types'
import EscapeAction from './EscapeAction.vue'

const props = defineProps<{ tile: Tile; preview?: boolean }>()

const countdown = computed(() =>
  state.phase === 'battle' && props.tile.health > 0 ? nextTrigger(props.tile) : undefined,
)
</script>

<template>
  <CaravanInfo v-if="isCaravan(tile)" :tile="tile" />
  <EscapeAction v-if="!preview && isEscape(tile)" :tile="tile" />
  <span v-if="countdown !== undefined" class="countdown">
    Next in {{ countdown }} {{ countdown === 1 ? 'tick' : 'ticks' }}.
  </span>
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.countdown {
  font-size: 13px;
  color: $color-accent;
  font-weight: 600;
}
</style>
