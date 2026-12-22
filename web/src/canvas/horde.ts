import type { Direction, EnemyFaction } from '@/game/types'
import { FRAME_CELLS, rotatePoint, seededRandom, type Point, type Rect } from './terrain'

/** Ticks a cluster takes to charge its tile, it lands on the fight's first hit. */
export const CHARGE_TICKS = 1
/** Ticks a cluster takes to fall back into the horde once its fight is over. */
export const RETREAT_TICKS = 1

const MIN_CLUSTER = 4
const MAX_CLUSTER = 30
/** Sub-squares per cell side the fog is built on. */
export const FOG_SUBDIVISIONS = 16
/**
 * Gap the fog keeps to each box a standing tile covers, as a share of the box's short side,
 * clamped: slim walls get the least, big buildings like the Keep the most.
 */
const FOG_GAP_SHARE = 0.3
export const FOG_GAP_MIN = 0.08
export const FOG_GAP_MAX = 0.25
/** How much the time the fog takes to cross a sub-square varies, either way, as a share of it. */
const SPREAD_JITTER = 0.6
/** Body blotches inside the fog, per cell of area. */
const BODIES_PER_CELL = 22
/** Height of a running dot's hop, in cells. */
export const HOP_HEIGHT = 0.05
const HOPS_PER_TICK = 5
/** Most a dot lags behind its cluster, as a share of the route. */
const MAX_STAGGER = 0.15
/** How far in front of the city a cluster gathers before it charges, inside the fog. */
const GATHER_DEPTH = 0.38
/** Most sideways offset of a cluster on its route, so clusters sharing a route don't stack. */
const LANE_SPREAD = 0.15
/** Radius of the smallest fighter, in cells. */
export const DOT_RADIUS = 0.035
/** Gap between the first row of a siege and its target. */
const SIEGE_GAP = 0.008
/** Broader shoulders and wings need room in both the front rank and the rows behind it. */
const SIEGE_RADIUS: Record<EnemyFaction, number> = {
  undead: DOT_RADIUS,
  orcs: 0.076,
  demons: 0.0875,
}
const SIEGE_MAX_ROWS = 10
/** How far a siege wraps around the corners of the side it attacks. */
const SIEGE_WRAP = 0.2
const SIEGE_JITTER = 0.008
/** Spacing of the outline points siege spots are picked from. */
const OUTLINE_STEP = 0.01
/** Share of the route at the end over which a dot stops hopping and starts pushing. */
const LANDING = 0.1
/** How far a landed dot leans into its target, in cells. */
const PRESS_DEPTH = 0.018
const PRESSES_PER_TICK = 2

/** Centre of a grid cell in board units. */
export function cellCentre(cell: number, gridSize: number): Point {
  return {
    x: (cell % gridSize) + FRAME_CELLS + 0.5,
    y: Math.floor(cell / gridSize) + FRAME_CELLS + 0.5,
  }
}

/** Box of a grid cell in board units. */
export function cellBox(cell: number, gridSize: number): Rect {
  const { x, y } = cellCentre(cell, gridSize)
  return { x1: x - 0.5, y1: y - 0.5, x2: x + 0.5, y2: y + 0.5 }
}

/** A point in the fog with a seeded `phase` (0..1) that keeps neighbours out of step. */
export interface FogLump extends Point {
  phase: number
  /** 0..1, how far the fog has grown over its sub-square while spreading, 1 once it's there. */
  grow: number
}

export interface Fog {
  /** Solid parts, merged runs of fogged sub-squares. */
  rects: Rect[]
  /** Centres of the sub-squares on the rim, they swell and shrink a little. */
  lumps: FogLump[]
  /** Blotches inside the mass, so it reads as packed bodies. `phase` also picks dark or light. */
  bodies: FogLump[]
}

/** Sub-squares per side of the fog grid, the city plus its ring of virtual cells. */
const fogSpan = (gridSize: number) => (gridSize + 2) * FOG_SUBDIVISIONS

/** Boxes each standing tile covers, by cell. A standing cell without an entry is covered whole. */
export type Footprints = Record<number, Rect[]>

const boxDistance = (a: Rect, b: Rect) =>
  Math.hypot(Math.max(0, a.x1 - b.x2, b.x1 - a.x2), Math.max(0, a.y1 - b.y2, b.y1 - a.y2))

/** Gap the fog keeps to a box a standing tile covers. */
export const fogGap = (r: Rect) =>
  Math.min(FOG_GAP_MAX, Math.max(FOG_GAP_MIN, FOG_GAP_SHARE * Math.min(r.x2 - r.x1, r.y2 - r.y1)))

interface FogMask {
  span: number
  fogged: (sx: number, sy: number) => boolean
}

let lastMask: { args: unknown[]; mask: FogMask } | undefined

/** Which sub-squares (`sx`, `sy`) the horde covers, see `fogLayout`. Reused while the inputs are the same objects. */
function fogMask(
  gridSize: number,
  direction: Direction,
  openCells: number[],
  footprints: Footprints,
): FogMask {
  const args = [gridSize, direction, openCells, footprints]
  if (lastMask?.args.every((a, i) => a === args[i])) return lastMask.mask
  const q = FOG_SUBDIVISIONS
  const open = new Set(openCells)
  const inGrid = (n: number) => n >= 0 && n < gridSize
  const enemyRow = direction === 'north' || direction === 'west' ? -1 : gridSize
  const vertical = direction === 'north' || direction === 'south'
  /** Cell (`cx`, `cy`) the horde stands on, `-1` and `gridSize` are the ring around the city. */
  const coveredCell = (cx: number, cy: number) => {
    if (inGrid(cx) && inGrid(cy)) return open.has(cy * gridSize + cx)
    return vertical ? cy === enemyRow && inGrid(cx) : cx === enemyRow && inGrid(cy)
  }
  const standingCell = (cx: number, cy: number) =>
    inGrid(cx) && inGrid(cy) && !open.has(cy * gridSize + cx)
  const blocks = (cx: number, cy: number): Rect[] => {
    if (!standingCell(cx, cy)) return []
    const cell = cy * gridSize + cx
    return footprints[cell] ?? [cellBox(cell, gridSize)]
  }

  // Sub-square (sx, sy) sits in cell (floor(sx / q) - 1, floor(sy / q) - 1).
  const span = fogSpan(gridSize)
  const cellOf = (s: number) => Math.floor(s / q) - 1
  const toBoard = (s: number) => FRAME_CELLS - 1 + s / q
  const clear = (sx: number, sy: number) => {
    const box = { x1: toBoard(sx), y1: toBoard(sy), x2: toBoard(sx + 1), y2: toBoard(sy + 1) }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (const r of blocks(cellOf(sx) + dx, cellOf(sy) + dy)) {
          if (boxDistance(box, r) < fogGap(r) - 1e-9) return false
        }
      }
    }
    return true
  }
  /**
   * In a standing cell, the horde only fills the strip between a side it stands on and the
   * front of the tile, so it doesn't seep past the tile into the city.
   */
  const inFront = (sx: number, sy: number) => {
    const cx = cellOf(sx)
    const cy = cellOf(sy)
    const x = toBoard(sx + 0.5)
    const y = toBoard(sy + 0.5)
    const { x1, y1, x2, y2 } = cellBox(cy * gridSize + cx, gridSize)
    const rects = blocks(cx, cy)
    const depth = (toFront: (r: Rect) => number) => Math.min(...rects.map(toFront))
    return (
      (coveredCell(cx, cy - 1) && y - y1 < depth((r) => r.y1 - y1)) ||
      (coveredCell(cx, cy + 1) && y2 - y < depth((r) => y2 - r.y2)) ||
      (coveredCell(cx - 1, cy) && x - x1 < depth((r) => r.x1 - x1)) ||
      (coveredCell(cx + 1, cy) && x2 - x < depth((r) => x2 - r.x2))
    )
  }
  const on = new Uint8Array(span * span)
  for (let sy = 0; sy < span; sy++) {
    for (let sx = 0; sx < span; sx++) {
      const cx = cellOf(sx)
      const cy = cellOf(sy)
      const reached = coveredCell(cx, cy) || (standingCell(cx, cy) && inFront(sx, sy))
      if (reached && clear(sx, sy)) on[sy * span + sx] = 1
    }
  }
  const fogged = (sx: number, sy: number) =>
    sx >= 0 && sy >= 0 && sx < span && sy < span && on[sy * span + sx] === 1
  const mask = { span, fogged }
  lastMask = { args, mask }
  return mask
}

/** Every sub-square the horde covers, as `sy * span + sx`. */
export function fogSquares(
  gridSize: number,
  direction: Direction,
  openCells: number[],
  footprints: Footprints = {},
): number[] {
  const { span, fogged } = fogMask(gridSize, direction, openCells, footprints)
  const squares: number[] = []
  for (let sy = 0; sy < span; sy++) {
    for (let sx = 0; sx < span; sx++) if (fogged(sx, sy)) squares.push(sy * span + sx)
  }
  return squares
}

/**
 * How the fog spreads from the sub-squares it covered `before` onto the new ones it covers
 * `after`. Each new one gets the share (0..1) of the spread it starts growing at (when the
 * sub-square it spreads from is covered) and the share it's covered at. Every sub-square takes a
 * seeded, uneven time to cross, so the front advances raggedly. New sub-squares the old fog
 * can't reach (or with no old fog at all) are left out, they show at once.
 */
export function fogSpread(
  gridSize: number,
  before: number[],
  after: number[],
): Map<number, [number, number]> {
  const span = fogSpan(gridSize)
  const old = new Set(before)
  const fresh = new Set(after.filter((s) => !old.has(s)))
  const cost = (s: number) => 1 + SPREAD_JITTER * (2 * seededRandom(gridSize * 7919 + s + 1)() - 1)
  const reached = new Map<number, [number, number]>()
  const neighbours = (s: number) => {
    const sx = s % span
    return [sx > 0 ? s - 1 : -1, sx < span - 1 ? s + 1 : -1, s - span, s + span]
  }
  const open = new Map<number, [number, number]>(
    after
      .filter((s) => old.has(s) && neighbours(s).some((n) => fresh.has(n)))
      .map((s) => [s, [0, 0]]),
  )
  while (open.size) {
    let [s, times] = open.entries().next().value!
    for (const entry of open) if (entry[1][1] < times[1]) [s, times] = entry
    open.delete(s)
    if (fresh.has(s)) reached.set(s, times)
    for (const n of neighbours(s)) {
      if (!fresh.has(n) || reached.has(n)) continue
      const at = times[1] + cost(n)
      if (at < (open.get(n)?.[1] ?? Infinity)) open.set(n, [times[1], at])
    }
  }
  const last = Math.max(0, ...[...reached.values()].map((t) => t[1]))
  return new Map([...reached].map(([s, [from, to]]) => [s, [from / last, to / last]]))
}

/**
 * Fog of the horde, in board units: one mass over the approach and every open cell
 * (empty or destroyed) the enemy can reach. It also fills the strip of a standing cell between
 * the side it stands on and the front of the tile. It keeps `fogGap` away from every box
 * in `footprints`, corners included, so it hugs slim walls and leaves room around big buildings.
 * Built on a grid of sub-squares that also covers a ring of virtual cells around the city;
 * the ring row on the enemy side is the approach.
 * `reach` (0..1) is how far the fog has grown over a sub-square while spreading: only those at 1
 * are solid, the ones in between are a growing lump on the front.
 */
export function fogLayout(
  gridSize: number,
  direction: Direction,
  openCells: number[] = [],
  footprints: Footprints = {},
  reach: (square: number) => number = () => 1,
): Fog {
  const q = FOG_SUBDIVISIONS
  const step = 1 / q
  const size = gridSize + 2 * FRAME_CELLS
  const mask = fogMask(gridSize, direction, openCells, footprints)
  const { span } = mask
  const grown = (sx: number, sy: number) => (mask.fogged(sx, sy) ? reach(sy * span + sx) : 0)
  const fogged = (sx: number, sy: number) => grown(sx, sy) >= 1
  const toBoard = (s: number) => FRAME_CELLS - 1 + s * step
  const lump = (sx: number, sy: number, grow: number): FogLump => ({
    x: toBoard(sx + 0.5),
    y: toBoard(sy + 0.5),
    phase: seededRandom(gridSize * 100003 + sy * 1000 + sx + 1)(),
    grow,
  })

  const rects: Rect[] = []
  const lumps: FogLump[] = []
  for (let sy = 0; sy < span; sy++) {
    let runStart = -1
    for (let sx = 0; sx <= span; sx++) {
      const grow = sx < span ? grown(sx, sy) : 0
      const on = grow >= 1
      if (on && runStart < 0) runStart = sx
      if (!on && runStart >= 0) {
        rects.push({ x1: toBoard(runStart), y1: toBoard(sy), x2: toBoard(sx), y2: toBoard(sy + 1) })
        runStart = -1
      }
      if (!on) {
        if (grow > 0) lumps.push(lump(sx, sy, grow))
        continue
      }
      const rim =
        !fogged(sx - 1, sy) || !fogged(sx + 1, sy) || !fogged(sx, sy - 1) || !fogged(sx, sy + 1)
      if (rim) lumps.push(lump(sx, sy, 1))
    }
  }

  const bodies: FogLump[] = []
  for (let cy = -1; cy <= gridSize; cy++) {
    for (let cx = -1; cx <= gridSize; cx++) {
      const rand = seededRandom(gridSize * 1000 + (cy + 1) * 100 + cx + 2)
      for (let i = 0; i < BODIES_PER_CELL; i++) {
        const x = FRAME_CELLS + cx + rand()
        const y = FRAME_CELLS + cy + rand()
        const phase = rand()
        const sx = Math.floor((x - FRAME_CELLS + 1) * q)
        const sy = Math.floor((y - FRAME_CELLS + 1) * q)
        const grow = grown(sx, sy)
        if (x >= 0 && y >= 0 && x <= size && y <= size && grow > 0) {
          bodies.push({ x, y, phase, grow })
        }
      }
    }
  }
  return { rects, lumps, bodies }
}

/** Spots a cluster can set off from: in front of every lane, and the centre of every open cell. */
function hordeSpots(gridSize: number, direction: Direction, openCells: number[]): Point[] {
  const f = FRAME_CELLS
  const size = gridSize + 2 * f
  const spots = openCells.map((cell) => cellCentre(cell, gridSize))
  for (let lane = 0; lane < gridSize; lane++) {
    spots.push(rotatePoint(f + lane + 0.5, f - GATHER_DEPTH, size, direction))
  }
  return spots
}

export function clusterSize(strength: number, faction: EnemyFaction = 'undead') {
  const density = DOT_RADIUS / SIEGE_RADIUS[faction]
  return Math.max(
    MIN_CLUSTER,
    Math.min(Math.round(MAX_CLUSTER * density), 3 + Math.round(strength * density)),
  )
}

/** Stable number in 0..1 for an id. */
export function idSeed(id: string): number {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return (h % 10007) / 10007
}

/** Unit step along the axis from `from` towards `to` that covers the most ground. */
function facingAxis(from: Point, to: Point): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  return Math.abs(dx) >= Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }
}

/**
 * Where a cluster gathers before it charges: the horde spot nearest to the target tile
 * (in front of the city or an open cell). `offset` (-1..1) shifts it sideways.
 */
export function chargeStart(
  cell: number,
  gridSize: number,
  direction: Direction,
  openCells: number[] = [],
  offset = 0,
): Point {
  const centre = cellCentre(cell, gridSize)
  const distance = (p: Point) => Math.hypot(p.x - centre.x, p.y - centre.y)
  const start = hordeSpots(gridSize, direction, openCells).reduce((best, p) =>
    distance(p) < distance(best) ? p : best,
  )
  const facing = facingAxis(centre, start)
  const shift = offset * LANE_SPREAD
  return { x: start.x - facing.y * shift, y: start.y + facing.x * shift }
}

/** A spot a dot runs to, pressed against its target. */
export interface SiegeSpot extends Point {
  /** Outward normal of the outline it presses against. */
  normal: Point
}

interface OutlinePoint extends SiegeSpot {
  /** The box of the footprint the point lies on. */
  rect: Rect
}

const distanceTo = (p: Point, r: Rect) =>
  Math.hypot(Math.max(0, r.x1 - p.x, p.x - r.x2), Math.max(0, r.y1 - p.y, p.y - r.y2))

/** Points along the outer outline of a union of boxes, with their outward normals. */
function outline(rects: Rect[]): OutlinePoint[] {
  const inside = (x: number, y: number) =>
    rects.some((r) => x > r.x1 && x < r.x2 && y > r.y1 && y < r.y2)
  const points: OutlinePoint[] = []
  for (const rect of rects) {
    const { x1, y1, x2, y2 } = rect
    const edges: [Point, Point, Point][] = [
      [
        { x: x1, y: y1 },
        { x: x2, y: y1 },
        { x: 0, y: -1 },
      ],
      [
        { x: x1, y: y2 },
        { x: x2, y: y2 },
        { x: 0, y: 1 },
      ],
      [
        { x: x1, y: y1 },
        { x: x1, y: y2 },
        { x: -1, y: 0 },
      ],
      [
        { x: x2, y: y1 },
        { x: x2, y: y2 },
        { x: 1, y: 0 },
      ],
    ]
    for (const [a, b, normal] of edges) {
      const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / OUTLINE_STEP))
      for (let i = 0; i <= steps; i++) {
        const x = a.x + ((b.x - a.x) * i) / steps
        const y = a.y + ((b.y - a.y) * i) / steps
        if (!inside(x + normal.x * 1e-3, y + normal.y * 1e-3)) points.push({ x, y, normal, rect })
      }
    }
  }
  return points
}

/**
 * Spots a cluster's dots run to, packed against the side of `footprint` facing `start`
 * and wrapping a little around its corners. Rows build up outwards once the first is full.
 * Spots stay within the target `cell` sideways and behind, but rows may spill out towards
 * the horde. Always `MAX_CLUSTER` long and ordered nearest to `start` first, so dot `i`
 * keeps spot `i` however big the cluster gets.
 */
export function siegeSpots(
  footprint: Rect[],
  cell: Rect,
  start: Point,
  seed = 0,
  faction: EnemyFaction = 'undead',
): SiegeSpot[] {
  const radius = SIEGE_RADIUS[faction]
  const spacing = radius * 2 + 0.005
  const middle = { x: (cell.x1 + cell.x2) / 2, y: (cell.y1 + cell.y2) / 2 }
  const facing = facingAxis(middle, start)
  const along = (p: Point) => p.x * facing.x + p.y * facing.y
  const front = (r: Rect) => Math.max(along({ x: r.x1, y: r.y1 }), along({ x: r.x2, y: r.y2 }))
  const faces = outline(footprint).filter((p) => {
    const n = along(p.normal)
    return n > 0 || (n === 0 && along(p) >= front(p.rect) - SIEGE_WRAP)
  })
  const bounds: Rect = {
    x1: cell.x1 + Math.min(0, facing.x),
    y1: cell.y1 + Math.min(0, facing.y),
    x2: cell.x2 + Math.max(0, facing.x),
    y2: cell.y2 + Math.max(0, facing.y),
  }
  const inBounds = (p: Point) =>
    p.x >= bounds.x1 && p.x <= bounds.x2 && p.y >= bounds.y1 && p.y <= bounds.y2
  const fromStart = (p: Point) => Math.hypot(p.x - start.x, p.y - start.y)

  const spots: SiegeSpot[] = []
  for (let row = 0; row < SIEGE_MAX_ROWS && spots.length < MAX_CLUSTER; row++) {
    const out = radius + SIEGE_GAP + row * radius * 2
    const candidates = faces
      .map((p) => ({ x: p.x + p.normal.x * out, y: p.y + p.normal.y * out, normal: p.normal }))
      .filter((p) => inBounds(p) && footprint.every((r) => distanceTo(p, r) >= out - 1e-6))
      .sort((a, b) => fromStart(a) - fromStart(b))
    for (const c of candidates) {
      if (spots.length >= MAX_CLUSTER) break
      if (spots.some((s) => Math.hypot(s.x - c.x, s.y - c.y) < spacing)) continue
      spots.push(c)
    }
  }
  if (!spots.length) {
    spots.push({ x: middle.x + facing.x * 0.5, y: middle.y + facing.y * 0.5, normal: facing })
  }
  const placed = spots.length
  while (spots.length < MAX_CLUSTER) spots.push(spots[spots.length % placed])

  const rand = seededRandom(Math.floor(seed * 1e6) + 7)
  return spots.map((s) => ({
    x: s.x + (rand() * 2 - 1) * SIEGE_JITTER,
    y: s.y + (rand() * 2 - 1) * SIEGE_JITTER,
    normal: s.normal,
  }))
}

/** Point `t` (0..1) of the way along `path`, measured by length. */
export function pathPoint(path: Point[], t: number): Point {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y))
  let left = Math.min(1, Math.max(0, t)) * lengths.reduce((a, b) => a + b, 0)
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const k = lengths[i] ? Math.min(1, left / lengths[i]) : 1
      return {
        x: path[i].x + (path[i + 1].x - path[i].x) * k,
        y: path[i].y + (path[i + 1].y - path[i].y) * k,
      }
    }
    left -= lengths[i]
  }
  return path[0]
}

export const easeInOut = (t: number) => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

export interface ClusterTimes {
  /** Battle time the fight started, unset while incoming. */
  chargeStart?: number
  /** Battle time the attack ended, unset while it runs. */
  retreatStart?: number
  /** Path progress when the retreat started. */
  retreatFrom?: number
}

/** Where a cluster is along its path: 0 gathered in front of the city, 1 on the tile. */
export function clusterProgress(times: ClusterTimes, battle: number): number {
  if (times.retreatStart !== undefined) {
    const back = easeInOut((battle - times.retreatStart) / RETREAT_TICKS)
    return (times.retreatFrom ?? 1) * (1 - back)
  }
  if (times.chargeStart === undefined) return 0
  return easeInOut((battle - times.chargeStart) / CHARGE_TICKS)
}

export const retreatDone = (times: ClusterTimes, battle: number) =>
  times.retreatStart !== undefined && battle - times.retreatStart >= RETREAT_TICKS

/** One dot of a cluster: its offset from the cluster centre in board units, plus running quirks. */
export interface ClusterDot extends Point {
  /** 0..1, how far it trails the cluster while running. */
  lag: number
  /** 0..1, keeps its hops out of step with the others. */
  phase: number
}

/**
 * The dots of a cluster. Seeded per attack, adding dots keeps the old ones in place.
 */
export function clusterDots(seed: number, count: number): ClusterDot[] {
  const rand = seededRandom(Math.floor(seed * 1e6) + 1)
  const radius = 0.05 + Math.sqrt(count) * 0.03
  const dots: ClusterDot[] = []
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2
    const r = radius * Math.sqrt(rand())
    dots.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r, lag: rand(), phase: rand() })
  }
  return dots
}

/** A dot's own progress: trails the cluster by up to `MAX_STAGGER`, but starts and lands with it. */
export function staggered(progress: number, lag: number): number {
  const delay = lag * MAX_STAGGER
  return Math.min(1, Math.max(0, (progress - delay) / (1 - delay)))
}

/** 0 while a dot runs, rising to 1 over the last stretch of its route as it lands on its spot. */
export const landed = (progress: number) => Math.min(1, Math.max(0, 1 + (progress - 1) / LANDING))

/**
 * How high a dot is off the ground at battle time `battle`. It stands still while gathered
 * (progress 0) and once it reached its spot (progress 1), and hops while running.
 * Hops fade in as it sets off and out as it lands, so dots don't pop up or drop.
 */
export function hop(progress: number, battle: number, phase: number): number {
  if (progress <= 0) return 0
  const start = Math.min(1, 8 * progress)
  const lift = Math.abs(Math.sin(Math.PI * (battle * HOPS_PER_TICK + phase)))
  return HOP_HEIGHT * start * (1 - landed(progress)) * lift
}

/** How far a landed dot leans into its target at battle time `battle`, in cells. 0 while running. */
export function press(progress: number, battle: number, phase: number): number {
  const shove = 0.5 - 0.5 * Math.cos(2 * Math.PI * (battle * PRESSES_PER_TICK + phase))
  return PRESS_DEPTH * landed(progress) * shove
}
