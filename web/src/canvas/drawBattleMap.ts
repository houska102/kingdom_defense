import { WIDTH as COLS, HEIGHT as ROWS, PARAPET, col, row } from '@/game/battlefield'
import type { EnemyFaction, Tile } from '@/game/types'
import type { Textures } from './art'
import { aura, glow } from './drawTiles'

type Context = CanvasRenderingContext2D

// Join adjacent road cells at their centres, including bends and branches.
function roads(ctx: Context, art: Textures, cells: number[]) {
  const road = new Set(cells)
  for (const cell of road) {
    const x = col(cell)
    const y = row(cell)
    ctx.save()
    ctx.translate(x + 0.5, y + 0.5)
    if (x < COLS - 1 && road.has(cell + 1)) ctx.drawImage(art.road, -0.26, -0.27, 1.52, 0.54)
    if (road.has(cell + COLS)) {
      ctx.rotate(Math.PI / 2)
      ctx.drawImage(art.road, y === 0 ? -0.5 : -0.26, -0.27, y === 0 ? 1.76 : 1.52, 0.54)
    }
    ctx.restore()
  }
}

function rampart(ctx: Context, art: Textures, id: string) {
  const texture = id === 'stockade' ? art.timber : art.arm
  const shadow = ctx.createLinearGradient(0, PARAPET - 0.6, 0, PARAPET + 1.6)
  shadow.addColorStop(0, '#03081200')
  shadow.addColorStop(0.4, '#030812da')
  shadow.addColorStop(0.8, '#030812dc')
  shadow.addColorStop(1, '#03081200')
  ctx.fillStyle = shadow
  ctx.fillRect(0, PARAPET - 0.6, COLS, 2.2)
  for (let x = 0; x < COLS; x += 2) {
    ctx.drawImage(texture, x - 0.03, PARAPET - 0.06, 2.06, 1.25)
  }
  // Projecting towers at both edges, leaving the whole battlement walkable.
  for (const x of [0, COLS]) {
    ctx.drawImage(art[id] ?? art.wall, x - 0.82, PARAPET - 0.27, 1.64, 1.64)
  }
  for (let x = 1; x < COLS; x += 2) {
    glow(ctx, x, PARAPET + 1.02, 0.65, '#ff7816', 0.55)
    glow(ctx, x, PARAPET + 1.02, 0.16, '#fff2aa', 0.95)
  }
}

/** Static underlay in grid units. Combat movement never invalidates this canvas. */
export function drawBattleMap(
  canvas: HTMLCanvasElement,
  art: Textures,
  tile: Tile,
  faction?: EnemyFaction,
) {
  const ctx = canvas.getContext('2d')
  const field = tile.field
  if (!ctx || !field) return
  ctx.setTransform(canvas.width / COLS, 0, 0, canvas.height / ROWS, 0, 0)
  ctx.fillStyle = '#17201c'
  ctx.fillRect(0, 0, COLS, ROWS)
  const { seed, wall, objective, blocked, entry } = field
  for (let x = -(seed & 15) / 5; x < COLS; x += 3) {
    for (let y = -((seed >> 4) & 15) / 5; y < ROWS; y += 3) {
      ctx.drawImage(art.earth, x, y, 3.03, 3.03)
    }
  }
  if (!wall) roads(ctx, art, field.road)
  if (faction) {
    ctx.save()
    ctx.globalAlpha = 0.65
    for (let x = 0; x < COLS; x += 4) ctx.drawImage(art[`${faction}Fog`], x, -1, 4, 2)
    ctx.restore()
    glow(ctx, entry + 0.5, 0, 2.8, aura[faction], 0.55)
  }
  const shade = ctx.createRadialGradient(6, 4.5, 2, 6, 4.5, 7.5)
  shade.addColorStop(0, '#08101b00')
  shade.addColorStop(1, '#030914ad')
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, COLS, ROWS)

  for (const cell of blocked) {
    const x = col(cell) + 0.5
    const y = row(cell) + 0.5
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((((seed + cell) % 4) * Math.PI) / 2)
    glow(ctx, 0, 0, 0.85, '#000000', 1)
    ctx.drawImage(art.ruin, -0.48, -0.48, 0.96, 0.96)
    ctx.restore()
  }
  if (wall) {
    rampart(ctx, art, tile.def.id)
  } else {
    const x = col(objective) + 0.5
    const y = row(objective) + 0.5
    glow(ctx, x, y, 1.6, '#000000', 1)
    ctx.drawImage(art[tile.def.id] ?? art.house, x - 0.78, y - 0.98, 1.56, 1.48)
    for (const dx of [-0.48, 0.48]) {
      glow(ctx, x + dx, y + 0.31, 0.49, '#ff801b', 0.6)
      glow(ctx, x + dx, y + 0.31, 0.12, '#ffed92', 0.94)
    }
  }
}
