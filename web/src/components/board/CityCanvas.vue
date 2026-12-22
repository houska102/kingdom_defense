<script setup lang="ts">
import { watchEffect } from 'vue'
import { syncScene } from '@/canvas/cityScene'
import { requestPaint, useCityView } from '@/canvas/view'
import { state } from '@/game/store'

useCityView()
watchEffect(() => {
  syncScene(state)
  requestPaint()
})
</script>

<template>
  <canvas ref="canvas" aria-hidden="true" />
</template>

<style scoped>
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
