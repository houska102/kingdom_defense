import type { Textures } from './art'
import type { Battlefield, SceneCluster } from './cityScene'
import { aura, glow } from './drawTiles'
import { cellCentre, clusterDots, clusterProgress, hop, press, staggered } from './horde'
import { FRAME_CELLS } from './terrain'

/** Aim along the actual charge route. Keep the contact line inside the close-up. */
export function camera(scene: Battlefield, attackId?: string) {
  const size = scene.grid + 2 * FRAME_CELLS
  const target = attackId && scene.clusters.find((c) => c.id === attackId)
  if (!target) return { x: size / 2, y: size / 2, width: size }
  const centre = cellCentre(target.cell, scene.grid)
  const dx = target.start.x - centre.x,
    dy = target.start.y - centre.y
  const front = target.spots[0]
  return Math.abs(dx) > Math.abs(dy)
    ? { x: front.x + 0.065 * Math.sign(dx), y: centre.y, width: 1.08 }
    : { x: centre.x, y: front.y + 0.13 * Math.sign(dy), width: 1.08 }
}

function drawCluster(
  ctx: CanvasRenderingContext2D,
  art: Textures,
  scene: Battlefield,
  cluster: SceneCluster,
) {
  if (cluster.chargeStart === undefined) return
  const { time } = scene
  const { start, spots, seed, size, faction } = cluster
  const progress = clusterProgress(cluster, time.battle)
  const retreat = cluster.retreatStart !== undefined
  const color = aura[faction]
  const centre = cellCentre(cluster.cell, scene.grid)
  const dx = start.x - centre.x,
    dy = start.y - centre.y
  const nx = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0
  const ny = nx === 0 ? Math.sign(dy) : 0
  const angle = Math.atan2(nx, -ny)
  const dots = clusterDots(seed, size)
  ctx.save()
  if (retreat) ctx.globalAlpha = Math.min(1, progress * 3)
  // The first rank is closest to the target, so paint the back ranks first.
  for (let i = size - 1; i >= 0; i--) {
    const d = dots[i]
    const p = staggered(progress, d.lag)
    const spot = spots[i]
    const push = press(p, time.battle, d.phase)
    const sway = Math.sin(d.phase * 35 + time.real / 310) * 0.008
    const x =
      spot.x +
      (start.x + d.x - spot.x) * (1 - p) * (nx ? 0.55 : 0.22) -
      spot.normal.x * push +
      ny * sway
    const y =
      spot.y +
      (start.y + d.y - spot.y) * (1 - p) * (ny ? 0.55 : 0.22) -
      spot.normal.y * push -
      nx * sway
    const lift = hop(p, time.battle, d.phase)
    const spark = (time.real / 660 + d.phase) % 1
    ctx.save()
    const hover = faction === 'demons' ? Math.sin(time.real / 190 + d.phase * 12) * 0.015 : 0
    ctx.translate(x, y - lift * 0.45)
    ctx.rotate(angle)
    glow(ctx, 0, -0.063, 0.18, faction === 'demons' ? '#ffab47' : color, 0.35)
    if (p > 0.95) {
      ctx.globalCompositeOperation = 'lighter'
      glow(ctx, 0, 0.067, 0.12, '#ff6a09', 0.15 + push * 18)
      ctx.globalCompositeOperation = 'source-over'
    }
    ctx.fillStyle = spark < 0.3 && p > 0.92 ? '#ffd789' : color
    ctx.fillRect(d.x * 0.5, -spark * 0.23, 0.003, 0.009 + spark * 0.014)
    // Sparks follow the charge. Front-facing creatures lean into a flank instead of lying sideways.
    if (faction !== 'undead') ctx.rotate(nx * 0.34 - angle)
    ctx.translate(0, hover)
    ctx.rotate(sway * 8 + d.x * 1.5)
    if (d.phase < 0.5) ctx.scale(-1, 1)
    if (faction === 'orcs') {
      ctx.drawImage(i % 2 ? art.orcBrawler : art.orcs, -0.106, -0.093, 0.212, 0.185)
    } else if (faction === 'demons') {
      const width = 0.26 + hover * 1.6
      ctx.drawImage(i % 2 ? art.demonFury : art.demons, -width / 2, -0.145, width, 0.246)
    } else if (i % 3 !== 0 || nx) {
      ctx.drawImage(art.specter, -0.058, -0.152, 0.116, 0.218)
    } else {
      ctx.drawImage(art.undead, -0.077, -0.115, 0.154, 0.19)
    }
    ctx.restore()
  }
  ctx.restore()
}

export function drawSiege(ctx: CanvasRenderingContext2D, art: Textures, scene: Battlefield) {
  for (const cluster of scene.clusters) drawCluster(ctx, art, scene, cluster)
}
