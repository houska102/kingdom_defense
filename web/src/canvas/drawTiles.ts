import type { Direction, EnemyFaction } from '@/game/types'
import type { Textures } from './art'
import type { Battlefield, SceneTile } from './cityScene'
import { tileFootprint, WALL_SIZES } from './footprint'
import { cellCentre, fogLayout } from './horde'
import { FRAME_CELLS, type Rect } from './terrain'

type Context = CanvasRenderingContext2D

const ROTATION: Record<Direction, number> = {
  north: 0,
  east: Math.PI / 2,
  south: Math.PI,
  west: -Math.PI / 2,
}

export const aura: Record<EnemyFaction, string> = {
  undead: '#19badc',
  demons: '#ff5228',
  orcs: '#a2c343',
}

/** A soft pool of light. All positions and radii are in cells, including in the inspector. */
export function glow(
  ctx: Context,
  x: number,
  y: number,
  r: number,
  color: string,
  intensity: number,
) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, r)
  light.addColorStop(0, color)
  light.addColorStop(0.35, `${color}65`)
  light.addColorStop(1, `${color}00`)
  ctx.save()
  ctx.globalAlpha *= intensity
  ctx.fillStyle = light
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  ctx.restore()
}

function repeat(ctx: Context, image: CanvasImageSource, size: number, w: number, h: number) {
  for (let x = 0; x < size; x += w) {
    for (let y = 0; y < size; y += h) ctx.drawImage(image, x, y, w + 0.008, h + 0.008)
  }
}

function terrain(ctx: Context, art: Textures, scene: Battlefield) {
  const { grid, direction, roads } = scene
  const f = FRAME_CELLS
  const size = grid + 2 * f
  ctx.save()
  ctx.translate(size / 2, size / 2)
  ctx.rotate(ROTATION[direction])
  ctx.translate(-size / 2, -size / 2)
  repeat(ctx, art.earth, size, 0.95, 0.9)
  ctx.drawImage(art.approach, f, 0, grid, f)
  ctx.drawImage(art.fields, f, size - f, grid, f)
  ctx.drawImage(art.cliff, 0, 0, f, size)
  ctx.drawImage(art.ridge, size - f, 0, f, size)
  const shade = ctx.createLinearGradient(0, 0, size, 0)
  for (const p of [0, 1]) {
    const edge = Math.abs(p - f / size)
    shade.addColorStop(Math.abs(p - (f - 0.25) / size), '#00000000')
    shade.addColorStop(edge, '#00051490')
    shade.addColorStop(Math.abs(p - (f + 0.32) / size), '#00051400')
  }
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, size, size)
  ctx.restore()

  for (const [from, to] of roads) {
    const { x, y } = cellCentre(from, grid)
    ctx.save()
    ctx.translate(x, y)
    if (to - from === grid) ctx.rotate(Math.PI / 2)
    for (let i = 0; i < 4; i++) ctx.drawImage(art.road, i / 4, -0.066, 0.255, 0.132)
    ctx.restore()
  }
}

function drawFog(ctx: Context, art: Textures, scene: Battlefield) {
  const { grid, direction, time, horde } = scene
  if (!horde.visible) return
  const fog = fogLayout(grid, direction, horde.openCells, horde.footprints, (square) => {
    const window = horde.spread[square]
    if (!window) return 1
    return Math.max(0, Math.min(1, (time.real - window[0]) / (window[1] - window[0])))
  })
  const color = aura[horde.faction]
  ctx.save()
  ctx.beginPath()
  for (const { x1, x2, y1, y2 } of fog.rects) ctx.rect(x1, y1, x2 - x1 + 0.002, y2 - y1 + 0.002)
  for (const { x, y, phase, grow } of fog.lumps) {
    const r = (0.052 + 0.064 * phase) * grow
    ctx.moveTo(x + r, y)
    ctx.arc(x, y, r, 0, Math.PI * 2)
  }
  ctx.clip()
  repeat(ctx, art[`${horde.faction}Fog`], grid + 2 * FRAME_CELLS, 1.65, 0.78)
  ctx.restore()
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const { x, y, phase, grow } of fog.lumps) {
    glow(ctx, x, y, 0.11 + phase * 0.13, color, (0.06 + phase * 0.15) * grow)
  }
  ctx.restore()
}

function wallLinks(ctx: Context, art: Textures, tile: SceneTile, grid: number) {
  const { x, y } = cellCentre(tile.cell, grid)
  const width = (WALL_SIZES[tile.defId] ?? WALL_SIZES.wall).thickness
  const texture = tile.defId === 'stockade' ? art.timber : art.arm
  for (const side of tile.links) {
    ctx.save()
    ctx.translate(x, y)
    const vertical = side === 'north' || side === 'south'
    if (vertical) ctx.rotate(Math.PI / 2)
    const left = side === 'west' || side === 'north' ? -0.504 : 0
    for (let i = 0; i < 2; i++) ctx.drawImage(texture, left + i * 0.252, -width / 2, 0.256, width)
    ctx.restore()
  }
}

function building(ctx: Context, art: Textures, tile: SceneTile, box: Rect) {
  const { x1, y1, x2, y2 } = box
  const w = x2 - x1,
    h = y2 - y1
  const x = x1 + w / 2,
    y = y1 + h / 2
  const id = tile.ruined ? 'ruin' : tile.defId
  glow(ctx, x + 0.025, y + 0.055, Math.max(w, h) * 0.97, '#000000', 1)
  const pad = id === 'keep' ? 0 : 0.025
  ctx.drawImage(art[id] ?? art.house, x1 - pad, y1 - pad, w + pad * 2, h + pad * 2)
  if (tile.ruined) {
    glow(ctx, x, y + 0.06, 0.26, '#ef4907', 0.5)
    return
  }
  for (const axis of tile.gates) {
    ctx.save()
    ctx.translate(x, y)
    if (axis === 'eastWest') ctx.rotate(Math.PI / 2)
    ctx.fillStyle = '#120f0e'
    ctx.fillRect(-0.058, h / 2 - 0.096, 0.116, 0.1)
    ctx.drawImage(art.road, -0.055, h / 2 - 0.03, 0.11, 0.04)
    ctx.restore()
  }
  if (id === 'barracks') return
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const strength = id === 'keep' || id === 'house' ? 0.26 : 0.57
  for (const side of [-1, 1]) {
    const lx = x + side * w * 0.34,
      ly = y2 - h * 0.13
    glow(ctx, lx, ly, 0.18, '#ff6c0c', strength)
    glow(ctx, lx, ly, 0.044, '#ffe894', strength)
  }
  ctx.restore()
}

/** A layer cached between layout changes and redrawn as the fog spreads through a breach. */
export function drawCity(ctx: Context, art: Textures, scene: Battlefield) {
  terrain(ctx, art, scene)
  drawFog(ctx, art, scene)
  for (const tile of scene.tiles) wallLinks(ctx, art, tile, scene.grid)
  for (const tile of scene.tiles) building(ctx, art, tile, tileFootprint(tile, scene.grid)[0])
}
