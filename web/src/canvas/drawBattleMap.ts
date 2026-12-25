import { WIDTH as COLS, HEIGHT as ROWS, PARAPET, col, row } from '@/game/battlefield'
import { createRng, type Rng } from '@/game/rng'
import type { Battlefield, EnemyFaction, Tile } from '@/game/types'
import type { Textures } from './art'
import { aura, glow } from './drawTiles'

type Context = CanvasRenderingContext2D

function paving(ctx: Context, art: Textures, field: Battlefield) {
  // Packed earth in the yards. Clip one continuous cobbled surface to the
  // whole street network so bends, crossings and wider squares have no seams.
  ctx.fillStyle = '#96795180'
  ctx.fillRect(0, 0, COLS, ROWS)
  ctx.save()
  ctx.beginPath()
  for (const cell of field.road) ctx.rect(col(cell), row(cell), 1, 1)
  ctx.clip()
  ctx.fillStyle = '#ab9572'
  ctx.fillRect(0, 0, COLS, ROWS)
  ctx.globalAlpha = 0.7
  const rng = createRng(field.seed)
  for (let y = 0; y < ROWS; y += 0.5) {
    for (let x = -rng.next(); x < COLS; x += 1.25) {
      // Only the stone centre of the road strip, without its grassy verges.
      ctx.drawImage(art.road, 1, 4, 36, 14, x, y, 1.26, 0.51)
    }
  }
  ctx.restore()

  // Kerbs and a short cast shadow follow only the outer edges of the blocks.
  ctx.save()
  ctx.beginPath()
  for (const cell of field.blocked) ctx.rect(col(cell), row(cell), 1, 1)
  ctx.lineJoin = 'round'
  ctx.lineWidth = 0.32
  ctx.strokeStyle = '#17131566'
  ctx.stroke()
  ctx.lineWidth = 0.18
  ctx.strokeStyle = '#baa782'
  ctx.stroke()
  ctx.lineWidth = 0.13
  ctx.strokeStyle = '#4e4337'
  ctx.stroke()
  ctx.fillStyle = '#080b13'
  ctx.fill()
  ctx.restore()
}

function roof(ctx: Context, art: Textures, rng: Rng, cell: number, w: number, h: number) {
  ctx.save()
  ctx.translate(col(cell) + w / 2, row(cell) + h / 2)
  if (h > w) ctx.rotate(-Math.PI / 2)
  const length = Math.max(w, h) - 0.08
  const depth = Math.min(w, h) - 0.08
  ctx.translate(-length / 2, -depth / 2)

  if (w === h) {
    // Hipped slate roof and masonry below the eaves, without the Keep towers.
    ctx.drawImage(art.keep, 38, 29, 68, 76, 0, 0, length, depth)
  } else {
    // Pair the barracks' dormered frontage with a shorter, shaded back pitch.
    ctx.save()
    ctx.translate(0, 0.36)
    ctx.scale(1, -1)
    ctx.drawImage(art.barracks, 15, 14, 109, 26, 0, 0, length, 0.36)
    ctx.fillStyle = '#10182b66'
    ctx.fillRect(0, 0, length, 0.36)
    ctx.restore()
    ctx.drawImage(art.barracks, 15, 11, 109, 44, 0, 0.33, length, depth - 0.33)
  }
  // Weathered copper, brick and slate, retaining the painted tile highlights.
  ctx.globalCompositeOperation = 'color'
  ctx.fillStyle = rng.pick(['#924b32aa', '#726253bb', '#41596acc', '#535c55bb'])
  ctx.fillRect(0, 0, length, depth)
  ctx.globalCompositeOperation = 'source-over'
  if (rng.next() < 0.35) {
    ctx.drawImage(art.house, 63, 6, 15, 35, 0.1 + rng.next() * (length - 0.4), 0, 0.17, 0.4)
  }
  ctx.restore()
}

function cityBlocks(ctx: Context, art: Textures, field: Battlefield) {
  const rng = createRng(field.seed)
  const lots = new Set(field.blocked)
  // Pack the solid footprint in reading order. Never bridge an alley, even
  // where the end of a row and the start of the next are both built up.
  for (let cell = 0; cell < COLS * ROWS; cell++) {
    if (!lots.has(cell)) continue
    const across = col(cell) + 1 < COLS && lots.has(cell + 1)
    const down = lots.has(cell + COLS)
    let w = 1
    let h = 1
    if (across && down && lots.has(cell + COLS + 1) && rng.next() < 0.45) {
      w = h = 2
    } else if (across && (!down || rng.next() < 0.5)) {
      w = col(cell) + 2 < COLS && lots.has(cell + 2) ? 3 : 2
    } else if (down) {
      h = lots.has(cell + 2 * COLS) ? 3 : 2
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) lots.delete(cell + x + y * COLS)
    }
    roof(ctx, art, rng, cell, w, h)
  }
}

function streetMouths(ctx: Context, art: Textures, entries: number[], faction?: EnemyFaction) {
  const color = faction ? aura[faction] : '#ff6936'
  for (const [index, cell] of entries.entries()) {
    const x = col(cell) + 0.5
    const main = index === 0
    if (faction) {
      ctx.save()
      ctx.globalAlpha = main ? 0.7 : 0.5
      ctx.drawImage(art[`${faction}Fog`], x - 1, -0.4, 2, 1)
      ctx.restore()
    }
    glow(ctx, x, 0, main ? 1.25 : 0.85, color, 0.7)
    for (const side of [-1, 1]) {
      const post = x + side * 0.46
      ctx.drawImage(art.arm, post - 0.11, -0.04, 0.22, main ? 0.45 : 0.32)
      glow(ctx, post, 0.1, 0.32, color, 1)
      glow(ctx, post, 0.1, 0.1, '#fff4cf', 1)
    }
  }
}

function stronghold(ctx: Context, art: Textures, id: string, cell: number) {
  const x = col(cell) + 0.5
  const y = row(cell) + 0.5
  glow(ctx, x, y, 1.55, '#ffac32', 0.8)
  ctx.fillStyle = '#ffcf71'
  ctx.fillRect(x - 0.5, y - 0.5, 1, 1)
  ctx.fillStyle = '#382419'
  ctx.fillRect(x - 0.45, y - 0.45, 0.9, 0.9)
  ctx.drawImage(art[id] ?? art.house, x - 0.56, y - 0.69, 1.12, 1.13)
  for (const dx of [-0.44, 0.44]) {
    glow(ctx, x + dx, y + 0.37, 0.55, '#ff8316', 0.85)
    glow(ctx, x + dx, y + 0.37, 0.14, '#fff6ba', 1)
  }
}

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

function crack(ctx: Context, rng: Rng) {
  ctx.rotate(rng.next() * Math.PI)
  const length = 0.7 + rng.next() * 0.9
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-length / 2, 0)
  for (let i = 1; i <= 8; i++) {
    const x = (i / 8 - 0.5) * length
    const y = (rng.next() - 0.5) * 0.21
    ctx.lineTo(x, y)
    if (i === 3 || i === 5) {
      const side = i === 3 ? 1 : -1
      ctx.lineTo(x + 0.06, y + side * 0.14)
      ctx.lineTo(x + rng.next() * 0.22, y + side * 0.29)
      ctx.moveTo(x, y)
    }
  }
  ctx.strokeStyle = '#f8dcb34d'
  ctx.lineWidth = 0.065
  ctx.stroke()
  ctx.strokeStyle = '#170f0ccc'
  ctx.lineWidth = 0.036
  ctx.stroke()
}

function debris(ctx: Context, rng: Rng) {
  const count = rng.int(4, 9)
  for (let i = 0; i < count; i++) {
    ctx.save()
    ctx.translate((rng.next() - 0.5) * 0.66, (rng.next() - 0.5) * 0.45)
    ctx.rotate(rng.next() * Math.PI)
    const size = 0.035 + rng.next() * 0.065
    ctx.scale(size, size)
    ctx.beginPath()
    ctx.moveTo(-1, 0)
    ctx.lineTo(-0.4, -0.8)
    ctx.lineTo(0.9, -0.5)
    ctx.lineTo(0.7, 0.6)
    ctx.lineTo(-0.6, 0.8)
    ctx.closePath()
    ctx.strokeStyle = '#160f0bb3'
    ctx.lineWidth = 0.6
    ctx.stroke()
    ctx.fillStyle = rng.pick(['#706253', '#a5967f', '#554c43', '#b7ab96'])
    ctx.fill()
    ctx.fillStyle = '#fff0c977'
    ctx.fillRect(-0.42, -0.55, 0.95, 0.23)
    ctx.restore()
  }
}

function brazier(ctx: Context, rng: Rng, x: number, y: number) {
  ctx.save()
  ctx.translate(x, y)
  glow(ctx, 0, 0.12, 0.36, '#100b08', 1)
  glow(ctx, 0, -0.04, 0.85, '#ff7716', 0.85)
  // Iron foot, bowl and glowing coals, viewed from above.
  ctx.fillStyle = '#251b18'
  ctx.fillRect(-0.11, 0.05, 0.22, 0.12)
  ctx.beginPath()
  ctx.ellipse(0, 0, 0.17, 0.13, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#d84308'
  ctx.fill()
  ctx.strokeStyle = '#342622'
  ctx.lineWidth = 0.05
  ctx.stroke()
  for (const dx of [-0.08, 0.08, 0]) {
    const height = (dx ? 0.12 : 0.22) + rng.next() * 0.09
    ctx.beginPath()
    ctx.moveTo(dx - 0.07, 0)
    ctx.quadraticCurveTo(dx - 0.08, -height / 2, dx + 0.04, -height)
    ctx.quadraticCurveTo(dx + 0.02, -height / 2, dx + 0.07, 0)
    ctx.fillStyle = dx ? '#ff9916' : '#ffe975'
    ctx.fill()
  }
  glow(ctx, 0, -0.04, 0.17, '#fff9b9', 1)
  ctx.restore()
}

function rampart(ctx: Context, art: Textures, id: string, seed: number) {
  // Mirror only the tower's inner paving so the stones meet across the whole deck.
  const tower = art[id] ?? art.wall
  const [sx, sy, size] = id === 'bastion' || id === 'lastBastion' ? [39, 30, 34] : [42, 32, 56]
  for (let y = PARAPET; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      ctx.save()
      ctx.translate(x + 0.5, y + 0.5)
      ctx.scale(x % 2 ? -1 : 1, y % 2 ? -1 : 1)
      ctx.drawImage(tower, sx, sy, size, size, -0.51, -0.51, 1.02, 1.02)
      ctx.restore()
    }
  }

  const shadow = ctx.createLinearGradient(0, PARAPET, 0, ROWS)
  shadow.addColorStop(0, '#030812cc')
  shadow.addColorStop(0.2, '#03081233')
  shadow.addColorStop(1, '#03081266')
  ctx.fillStyle = shadow
  ctx.fillRect(0, PARAPET, COLS, ROWS - PARAPET)

  // Sample distinct patches of wear from this battlefield's permanent seed.
  const rng = createRng(seed)
  const cells = rng.shuffle(
    Array.from({ length: COLS * (ROWS - PARAPET) }, (_, i) => PARAPET * COLS + i),
  )
  const cracks = rng.int(5, 8)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, PARAPET, COLS, ROWS - PARAPET)
  ctx.clip()
  for (const [i, cell] of cells.slice(0, cracks + rng.int(7, 11)).entries()) {
    ctx.save()
    ctx.translate(col(cell) + 0.2 + rng.next() * 0.6, row(cell) + 0.2 + rng.next() * 0.6)
    if (i < cracks) crack(ctx, rng)
    else debris(ctx, rng)
    ctx.restore()
  }
  ctx.restore()

  // Keep a single crenellated edge facing the attackers.
  const rim = id === 'stockade' ? art.timber : art.arm
  for (let x = 0; x < COLS; x += 2) {
    ctx.drawImage(rim, 0, 0, 200, 42, x - 0.01, PARAPET - 0.16, 2.02, 0.42)
  }
  // Give each fire its own stretch of wall, between columns and clear of ladders.
  const count = rng.int(1, 3)
  const span = COLS / count
  for (let i = 0; i < count; i++) {
    const x = i * span + rng.int(1, span - 1)
    brazier(ctx, rng, x, PARAPET + (rng.next() < 0.7 ? 0.3 : 1.3))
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
  const entries = wall ? undefined : field.entries
  if (entries) {
    paving(ctx, art, field)
    cityBlocks(ctx, art, field)
  } else if (!wall) roads(ctx, art, field.road)
  if (faction && !entries) {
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

  if (entries) {
    streetMouths(ctx, art, entries, faction)
    stronghold(ctx, art, tile.def.id, objective)
    return
  }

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
    rampart(ctx, art, tile.def.id, seed)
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
