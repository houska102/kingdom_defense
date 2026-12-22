import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import { canTick, state } from '@/game/store'
import { loadTextures, type Textures } from './art'
import { advanceTime, battlefield, type SceneHorde } from './cityScene'
import { camera, drawSiege } from './drawSiege'
import { drawCity } from './drawTiles'

const views = new Set<(textures: Textures) => void>()
let frame = 0
let lastFrame = 0
let textures: Textures | undefined

function paint(now: number) {
  frame = 0
  if (!textures || !views.size) return
  const dt = lastFrame ? Math.min(now - lastFrame, 250) : 0
  advanceTime(dt, state.speed, canTick())
  for (const view of views) view(textures)
  const moving =
    battlefield.clusters.some((c) => c.chargeStart !== undefined) ||
    Object.values(battlefield.horde.spread).some(([, end]) => end > battlefield.time.real)
  lastFrame = moving ? now : 0
  if (moving) requestPaint()
}

export function requestPaint() {
  if (!frame && textures && views.size) frame = requestAnimationFrame(paint)
}

/** Each viewport caches its own terrain at device resolution, sharing the animated scene. */
export function useCityView(attackId?: () => string) {
  const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
  let dispose: (() => void) | undefined
  onMounted(() => {
    const el = canvas.value!
    const ctx = el.getContext('2d')!
    const layer = document.createElement('canvas')
    const base = layer.getContext('2d')!
    let previous: SceneHorde | undefined
    let previousId: string | undefined
    let spreading = false
    const resize = new ResizeObserver(([entry]) => {
      const ratio = Math.min(window.devicePixelRatio, 2)
      el.width = layer.width = Math.round(entry.contentRect.width * ratio)
      el.height = layer.height = Math.round(entry.contentRect.height * ratio)
      previous = undefined
      requestPaint()
    })
    const draw = (art: Textures) => {
      if (!el.width || !el.height) return
      const id = attackId?.()
      const { x, y, width } = camera(battlefield, id)
      const scale = el.width / width
      const left = el.width / 2 - scale * x,
        top = el.height / 2 - scale * y
      const { horde, time } = battlefield
      if (previous !== horde || previousId !== id || spreading) {
        previous = horde
        previousId = id
        spreading = Object.values(horde.spread).some(([, end]) => end > time.real)
        base.resetTransform()
        base.fillStyle = '#070f16'
        base.fillRect(0, 0, layer.width, layer.height)
        base.setTransform(scale, 0, 0, scale, left, top)
        drawCity(base, art, battlefield)
      }
      ctx.resetTransform()
      ctx.drawImage(layer, 0, 0)
      ctx.setTransform(scale, 0, 0, scale, left, top)
      drawSiege(ctx, art, battlefield)
    }
    resize.observe(el)
    views.add(draw)
    loadTextures().then((images) => {
      textures = images
      requestPaint()
    })
    dispose = () => {
      resize.disconnect()
      views.delete(draw)
      if (!views.size) {
        cancelAnimationFrame(frame)
        frame = lastFrame = 0
      }
    }
  })
  onBeforeUnmount(() => dispose?.())
}
