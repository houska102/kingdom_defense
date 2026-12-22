<script setup lang="ts">
import { watch } from 'vue'
import type { Attack } from '@/game/types'
import { requestPaint, useCityView } from '@/canvas/view'

const props = defineProps<{ attack: Attack }>()
useCityView(() => props.attack.id)
watch(() => props.attack.id, requestPaint)
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" />
</template>

<style scoped>
canvas {
  display: block;
  width: 100%;
  aspect-ratio: 1.1;
  outline: 1px solid #806338;
  outline-offset: -1px;
}
</style>
