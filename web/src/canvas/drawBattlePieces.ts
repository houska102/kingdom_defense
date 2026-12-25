import { HEIGHT, WIDTH } from '@/game/battlefield'
import { art, type Textures } from './art'
import { FLIGHT_STEPS, type BattleMotion } from './battleMotion'

const keys = new Map(Object.entries(art).map(([key, url]) => [url, key]))

/** Rasterize portraits and shadows once per map size, not once per soldier per frame. */
function sprite(source: CanvasImageSource, defender: boolean, size: number) {
  const sprite = document.createElement('canvas')
  sprite.width = sprite.height = size
  const ctx = sprite.getContext('2d')!
  ctx.scale(size, size)
  if (defender) {
    ctx.beginPath()
    ctx.arc(0.5, 0.5, 0.46, 0, 2 * Math.PI)
    ctx.fillStyle = '#14202b'
    ctx.fill()
    ctx.clip()
    ctx.drawImage(source, 0, 0, 1, 1)
    ctx.strokeStyle = '#f4d594'
    ctx.lineWidth = 0.12
    ctx.stroke()
  } else {
    ctx.shadowColor = 'black'
    ctx.shadowBlur = size * 0.06
    ctx.shadowOffsetY = size * 0.08
    ctx.drawImage(source, 0.02, 0, 0.96, 0.94)
  }
  return sprite
}

export function battlePainter(canvas: HTMLCanvasElement, textures: Textures) {
  const ctx = canvas.getContext('2d')!
  const scale = canvas.width / WIDTH
  ctx.setTransform(scale, 0, 0, canvas.height / HEIGHT, 0, 0)
  const sprites = new Map<string, HTMLCanvasElement>()
  const arrow = new Path2D('M-.23 -.02H.06L.02 -.08 .24 0 .02 .08 .06 .02H-.23Z')
  return (motion: BattleMotion) => {
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    for (const { image, defender, x, y } of motion.figures) {
      let portrait = sprites.get(image)
      if (!portrait) {
        portrait = sprite(textures[keys.get(image)!], defender, Math.ceil(scale / 3))
        sprites.set(image, portrait)
      }
      ctx.drawImage(portrait, x - 1 / 6, y - 1 / 6, 1 / 3, 1 / 3)
    }
    // Draw after all portraits so a nearby soldier never hides the bearer.
    for (const { carrying, x, y } of motion.figures) {
      if (!carrying) continue
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(0.45)
      ctx.fillStyle = '#efb74e'
      ctx.shadowColor = 'black'
      ctx.shadowOffsetX = ctx.shadowOffsetY = 1
      ctx.fillRect(-0.11, -0.36, 0.045, 0.72)
      ctx.fillRect(0.065, -0.36, 0.045, 0.72)
      for (let i = -2; i <= 2; i++) ctx.fillRect(-0.075, i * 0.14, 0.15, 0.035)
      ctx.restore()
    }
    for (const { x, y, dx, dy, age } of motion.flights) {
      if (age < 0) continue
      const t = age / FLIGHT_STEPS
      ctx.save()
      ctx.translate(x + t * dx, y + t * dy)
      ctx.rotate(Math.atan2(dy, dx))
      ctx.fillStyle = '#fff8c9'
      ctx.shadowColor = '#ff9b12'
      ctx.shadowBlur = 3
      ctx.fill(arrow)
      ctx.restore()
    }
  }
}
