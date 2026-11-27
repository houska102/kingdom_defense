<script setup lang="ts">
import { bootstrapCanvas, destroyElement, type BootstrapOptions } from 'canvasengine'
import { onBeforeUnmount, onMounted, useTemplateRef, watchEffect } from 'vue'
import CityScene from '@/canvas/CityScene.ce'
import { advanceTime, sceneSize, syncAttacks, syncScene } from '@/canvas/cityScene'
import { canTick, state } from '@/game/store'

type Bootstrapped = Awaited<ReturnType<typeof bootstrapCanvas>>

const host = useTemplateRef<HTMLDivElement>('host')
let canvas: Bootstrapped | undefined
let unmounted = false

watchEffect(() => syncScene(state.tiles, state.gridSize, state.attackDirection))
watchEffect(() => syncAttacks(state))

/** Longest frame the horde clocks advance by, so a stalled tab doesn't jump the animation. */
const MAX_FRAME_MS = 250
let frame = 0
let lastFrame = 0

// CanvasEngine starts Pixi with `autoStart: false`, so `app.ticker` never fires.
function onFrame(now: number) {
  if (lastFrame) advanceTime(Math.min(now - lastFrame, MAX_FRAME_MS), state.speed, canTick())
  lastFrame = now
  frame = requestAnimationFrame(onFrame)
}

const observer = new ResizeObserver(([entry]) => {
  sceneSize.set(entry.contentRect.width)
  canvas?.app.resize()
})

function destroy(target: Bootstrapped) {
  target.hmrSubscription?.unsubscribe()
  destroyElement(target.canvasElement)
  target.app.destroy(true)
}

onMounted(async () => {
  const el = host.value!
  sceneSize.set(el.clientWidth)
  observer.observe(el)
  frame = requestAnimationFrame(onFrame)
  // BootstrapOptions types every Pixi option as required.
  const result = await bootstrapCanvas(el, CityScene, {
    // Layers draw in absolute board coordinates, flex layout would lay them out side by side.
    enableLayout: false,
    resolution: window.devicePixelRatio,
    autoDensity: true,
  } as BootstrapOptions)
  if (unmounted) destroy(result)
  else canvas = result
})

onBeforeUnmount(() => {
  unmounted = true
  cancelAnimationFrame(frame)
  observer.disconnect()
  if (canvas) destroy(canvas)
  canvas = undefined
})
</script>

<template>
  <div ref="host" class="city-canvas" aria-hidden="true" />
</template>

<style lang="scss" scoped>
@use '@/styles/variables' as *;

.city-canvas {
  position: absolute;
  inset: 0;
  overflow: hidden;
  border-radius: $radius;
  pointer-events: none;

  :deep(canvas) {
    display: block;
  }
}
</style>
