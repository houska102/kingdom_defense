import { describe, expect, it } from 'vitest'
import { DIRECTIONS } from '@/game/attacks'
import { ALL_TILE_DEFS } from '@/game/data'
import { createTile } from '@/game/entities'
import type { Direction } from '@/game/types'
import { buildScene, type SceneTile } from './cityScene'
import { tileFootprint, wallSection } from './footprint'
import {
  CHARGE_TICKS,
  DOT_RADIUS,
  FOG_GAP_MAX,
  FOG_GAP_MIN,
  FOG_SUBDIVISIONS,
  HOP_HEIGHT,
  RETREAT_TICKS,
  cellBox,
  chargeStart,
  clusterProgress,
  clusterSize,
  fogGap,
  fogLayout,
  fogSpread,
  fogSquares,
  hop,
  pathPoint,
  press,
  retreatDone,
  siegeSpots,
  staggered,
} from './horde'
import { FRAME_CELLS, terrainLayout, type Point, type Rect } from './terrain'

const f = FRAME_CELLS
const inside = (p: Point, r: Rect) => p.x > r.x1 && p.x < r.x2 && p.y > r.y1 && p.y < r.y2
const tile = (cell: number, defId: string, links: Direction[] = []): SceneTile => ({
  cell,
  defId,
  ruined: false,
  links: links.map((side) => wallSection(side, defId)),
  gates: [],
})

describe('joined wall footprints', () => {
  it.each([
    ['lastBastion', 'wall', 6, 'arm'],
    ['wall', 'lastBastion', 9, 'arm'],
    ['stockade', 'bastion', 6, 'timber'],
  ] as const)('aligns both halves between %s and %s', (from, to, next, texture) => {
    const ids = { nextId: 1 }
    const tiles = [
      createTile(ids, ALL_TILE_DEFS[from], 5),
      createTile(ids, ALL_TILE_DEFS[to], next),
    ]
    const [a, b] = buildScene(tiles, 4, 'north').tiles
    expect(a.links[0].texture).toBe(texture)
    expect(b.links[0].texture).toBe(texture)
    const [, left] = tileFootprint(a, 4)
    const [, right] = tileFootprint(b, 4)
    if (next === 6) {
      expect([left.x2, left.y1, left.y2]).toEqual([right.x1, right.y1, right.y2])
    } else {
      expect([left.y2, left.x1, left.x2]).toEqual([right.y1, right.x1, right.x2])
    }
  })
})

describe('fogLayout', () => {
  const gap = FOG_GAP_MAX
  const fogged = (rects: Rect[], p: Point) => rects.some((r) => inside(p, r))
  /** Gap between two boxes, 0 when they touch or overlap. */
  const distance = (a: Rect, b: Rect) =>
    Math.hypot(Math.max(0, a.x1 - b.x2, b.x1 - a.x2), Math.max(0, a.y1 - b.y2, b.y1 - a.y2))
  const cellBox = (cell: number, grid: number): Rect => {
    const x = (cell % grid) + f
    const y = Math.floor(cell / grid) + f
    return { x1: x, y1: y, x2: x + 1, y2: y + 1 }
  }
  const standing = (grid: number, open: number[]) =>
    Array.from({ length: grid * grid }, (_, cell) => cell).filter((c) => !open.includes(c))

  it('covers the middle of the approach on every attack side', () => {
    for (const direction of DIRECTIONS) {
      const { approach } = terrainLayout(5, direction)
      const middle = { x: (approach.x1 + approach.x2) / 2, y: (approach.y1 + approach.y2) / 2 }
      expect(fogged(fogLayout(5, direction).rects, middle)).toBe(true)
    }
  })

  it('keeps the widest gap to standing cells without a footprint, corners included', () => {
    for (const direction of DIRECTIONS) {
      const open = [1, 5, 6, 10]
      const { rects, lumps, bodies } = fogLayout(4, direction, open)
      for (const cell of standing(4, open)) {
        const box = cellBox(cell, 4)
        for (const r of rects) expect(distance(r, box)).toBeGreaterThanOrEqual(gap - 1e-9)
        for (const p of [...lumps, ...bodies]) {
          expect(distance({ x1: p.x, y1: p.y, x2: p.x, y2: p.y }, box)).toBeGreaterThan(gap - 1e-9)
        }
      }
    }
  })

  describe('around footprints', () => {
    // Front row of a 4x4 grid attacked from the north: walls in cells 0 and 1 joined to the Keep
    // in cell 2, a house in cell 3. The rows behind have no footprints, so stay whole.
    const targets = [
      tile(0, 'wall', ['east']),
      tile(1, 'wall', ['west', 'east']),
      tile(2, 'keep', ['west']),
      tile(3, 'house'),
    ]
    const footprints = Object.fromEntries(targets.map((t) => [t.cell, tileFootprint(t, 4)]))
    const { rects } = fogLayout(4, 'north', [], footprints)
    const nearest = (box: Rect) => Math.min(...rects.map((r) => distance(r, box)))

    it('keeps the gap of each box, scaled by its size', () => {
      for (const box of Object.values(footprints).flat()) {
        for (const r of rects) expect(distance(r, box)).toBeGreaterThanOrEqual(fogGap(box) - 1e-9)
      }
      expect(fogGap(footprints[1][1])).toBe(FOG_GAP_MIN)
      expect(fogGap(footprints[2][0])).toBe(FOG_GAP_MAX)
    })

    it('hugs a slim wall much closer than a whole cell would allow', () => {
      const [, arm] = footprints[1]
      expect(nearest(arm)).toBeLessThan(FOG_GAP_MIN + 1 / FOG_SUBDIVISIONS)
      expect(nearest(footprints[2][0])).toBeLessThan(FOG_GAP_MAX + 1 / FOG_SUBDIVISIONS)
    })

    it('fills in front of a standing tile but not beside or behind it', () => {
      expect(fogged(rects, { x: f + 1.5, y: f + 0.05 })).toBe(true)
      // Beside the house, past its front.
      expect(fogged(rects, { x: f + 3.1, y: f + 0.5 })).toBe(false)
      // Behind the wall, and the city behind the front row.
      expect(fogged(rects, { x: f + 1.5, y: f + 0.9 })).toBe(false)
      expect(fogged(rects, { x: f + 1.5, y: f + 1.5 })).toBe(false)
    })
  })

  it('links the approach to a front-line open cell and on into the city', () => {
    // Open cells 1 (row 0) and 5 (row 1) in column 1 of a 4x4 grid.
    const { rects } = fogLayout(4, 'north', [1, 5])
    for (const y of [f - 0.1, f + 0.1, f + 0.9, f + 1.1]) {
      expect(fogged(rects, { x: f + 1.5, y })).toBe(true)
    }
    // Not in front of the standing front-line tile 0.
    expect(fogged(rects, { x: f + 0.5, y: f - 0.1 })).toBe(false)
  })

  it('puts rim swells only on the edge of the mass', () => {
    // A 2x2 open block in columns 1-2, rows 0-1: its middle is fog on every side.
    const { lumps } = fogLayout(4, 'north', [1, 2, 5, 6])
    expect(lumps.length).toBeGreaterThan(0)
    expect(lumps.some((l) => Math.hypot(l.x - (f + 2), l.y - (f + 0.75)) < 0.2)).toBe(false)
  })

  it('fills the mass with bodies on the board', () => {
    const size = 4 + 2 * f
    const { bodies, rects } = fogLayout(4, 'north', [1, 5])
    expect(bodies.length).toBeGreaterThan(20)
    for (const b of bodies) {
      expect(b.x >= 0 && b.y >= 0 && b.x <= size && b.y <= size).toBe(true)
      expect(rects.some((r) => b.x >= r.x1 && b.x <= r.x2 && b.y >= r.y1 && b.y <= r.y2)).toBe(true)
    }
  })

  it('is deterministic', () => {
    expect(fogLayout(5, 'west', [0, 5])).toEqual(fogLayout(5, 'west', [0, 5]))
  })
})

describe('fogSpread', () => {
  const span = (4 + 2) * FOG_SUBDIVISIONS

  it('flows onto a newly open cell, each sub-square growing once the one before it is covered', () => {
    const before = fogSquares(4, 'north', [])
    const after = fogSquares(4, 'north', [1])
    const spread = fogSpread(4, before, after)
    const fresh = after.filter((s) => !before.includes(s))
    expect([...spread.keys()].sort()).toEqual([...fresh].sort())
    const ends = [...spread.values()].map(([, to]) => to)
    expect(Math.max(...ends)).toBe(1)
    for (const [square, [from, to]] of spread) {
      expect(to).toBeGreaterThan(from)
      const neighbours = [square - 1, square + 1, square - span, square + span]
      const fromOld = from === 0 && neighbours.some((n) => before.includes(n))
      expect(fromOld || neighbours.some((n) => spread.get(n)?.[1] === from)).toBe(true)
    }
  })

  it('takes uneven time per sub-square', () => {
    const spread = fogSpread(4, fogSquares(4, 'north', []), fogSquares(4, 'north', [1]))
    const lengths = new Set([...spread.values()].map(([from, to]) => (to - from).toFixed(6)))
    expect(lengths.size).toBeGreaterThan(3)
  })

  it('leaves nothing to spread without fog to spread from', () => {
    expect(fogSpread(4, [], fogSquares(4, 'north', [1])).size).toBe(0)
  })

  it('grows lumps on the front and keeps it out of the solid mass', () => {
    const before = fogSquares(4, 'north', [])
    const after = fogSquares(4, 'north', [1])
    const spread = fogSpread(4, before, after)
    const fog = fogLayout(4, 'north', [1], {}, (s) => (spread.has(s) ? 0.5 : 1))
    expect(spread.size).toBeGreaterThan(0)
    const cell = { x1: f + 1, y1: f, x2: f + 2, y2: f + 1 }
    const middle = { x: f + 1.5, y: f + 0.5 }
    expect(fog.rects.some((r) => inside(middle, r))).toBe(false)
    expect(fog.lumps.some((l) => l.grow === 0.5 && inside(l, cell))).toBe(true)
  })
})

describe('running dots', () => {
  it('stand still while gathered and once landed, hop while running', () => {
    expect(hop(0, 3.1, 0.2)).toBe(0)
    for (const b of [0.1, 0.2, 0.3, 0.4]) expect(hop(1, b, 0)).toBe(0)
    for (let t = 0.05; t <= 1; t += 0.05) {
      const lift = hop(t, t * 1.7, 0.3)
      expect(lift).toBeGreaterThanOrEqual(0)
      expect(lift).toBeLessThanOrEqual(HOP_HEIGHT)
    }
    expect(Math.max(...[0.1, 0.2, 0.3, 0.4].map((b) => hop(0.5, b, 0)))).toBeGreaterThan(0)
  })

  it('push against the target only once landed', () => {
    for (const b of [0.1, 0.2, 0.3]) expect(press(0.5, b, 0)).toBe(0)
    expect(Math.max(...[0.1, 0.2, 0.3].map((b) => press(1, b, 0)))).toBeGreaterThan(0)
  })

  it('trail the cluster but start and land with it', () => {
    expect(staggered(0, 1)).toBe(0)
    expect(staggered(1, 1)).toBe(1)
    expect(staggered(0.5, 1)).toBeLessThan(0.5)
    expect(staggered(0.5, 0)).toBe(0.5)
  })
})

describe('clusterSize', () => {
  it('grows with strength and stays clamped', () => {
    expect(clusterSize(0)).toBe(4)
    expect(clusterSize(10)).toBe(13)
    expect(clusterSize(500)).toBe(30)
  })
})

describe('chargeStart', () => {
  it('gathers in front of the city for a front line tile', () => {
    // Cell 2 on a 4x4 grid: column 2, row 0.
    const start = chargeStart(2, 4, 'north')
    expect(start.x).toBeCloseTo(f + 2.5)
    expect(start.y).toBeLessThan(f)
    expect(chargeStart(14, 4, 'south').y).toBeGreaterThan(4 + f)
  })

  it('sets off from an adjacent open cell', () => {
    // Cell 6 (column 2, row 1) next to open cell 5 on its west side.
    expect(chargeStart(6, 4, 'north', [1, 5])).toEqual({ x: f + 1.5, y: f + 1.5 })
  })

  it('takes the nearest horde spot for a tile deep in the city', () => {
    // Cell 14 (column 2, row 3): open cell 15 next to it beats the approach 3 rows up.
    expect(chargeStart(14, 4, 'north', [3, 7, 11, 15])).toEqual({ x: f + 3.5, y: f + 3.5 })
    const fromFront = chargeStart(14, 4, 'north')
    expect(fromFront.x).toBeCloseTo(f + 2.5)
    expect(fromFront.y).toBeLessThan(f)
  })

  it('shifts sideways with the offset', () => {
    expect(chargeStart(2, 4, 'north', [], 1).x).toBeGreaterThan(f + 2.5)
    expect(chargeStart(2, 4, 'north', [], -1).x).toBeLessThan(f + 2.5)
  })
})

describe('siegeSpots', () => {
  const distanceTo = (p: Point, r: Rect) =>
    Math.hypot(Math.max(0, r.x1 - p.x, p.x - r.x2), Math.max(0, r.y1 - p.y, p.y - r.y2))
  const gap = (p: Point, rects: Rect[]) => Math.min(...rects.map((r) => distanceTo(p, r)))
  /** A front line tile in column 1 of a 4x4 grid, attacked from the north. */
  const siege = (target: SceneTile) => {
    const footprint = tileFootprint(target, 4)
    const cell = cellBox(target.cell, 4)
    const start = chargeStart(target.cell, 4, 'north')
    return { footprint, cell, spots: siegeSpots(footprint, cell, start, 0.3) }
  }

  it('packs the first dots tight against the side facing the horde', () => {
    const { footprint, cell, spots } = siege(tile(1, 'house'))
    const top = Math.min(...footprint.map((r) => r.y1))
    for (const s of spots.slice(0, 5)) {
      expect(gap(s, footprint)).toBeLessThan(DOT_RADIUS * 2)
      expect(s.y).toBeLessThan(top)
      expect(s.normal).toEqual({ x: 0, y: -1 })
      expect(s.x).toBeGreaterThan(cell.x1)
      expect(s.x).toBeLessThan(cell.x2)
    }
  })

  it('keeps every spot off the target, inside the cell sideways and never behind it', () => {
    const { footprint, cell, spots } = siege(tile(1, 'keep', ['east', 'west']))
    expect(spots).toHaveLength(clusterSize(500))
    const back = Math.max(...footprint.map((r) => r.y2))
    for (const s of spots) {
      expect(gap(s, footprint)).toBeGreaterThan(DOT_RADIUS - 0.01)
      expect(s.x).toBeGreaterThan(cell.x1 - 0.01)
      expect(s.x).toBeLessThan(cell.x2 + 0.01)
      expect(s.y).toBeLessThan(back)
    }
  })

  it('spreads along the wall sections of a joined wall', () => {
    const { cell, spots } = siege(tile(1, 'wall', ['east', 'west']))
    const firstRow = spots.slice(0, 10)
    expect(firstRow.some((s) => s.x < cell.x1 + 0.25)).toBe(true)
    expect(firstRow.some((s) => s.x > cell.x2 - 0.25)).toBe(true)
  })

  it('presses against the side facing an open neighbour', () => {
    // Cell 6 (column 2, row 1) next to open cell 5 on its west side.
    const target = tile(6, 'house')
    const start = chargeStart(6, 4, 'north', [1, 5])
    const spots = siegeSpots(tileFootprint(target, 4), cellBox(6, 4), start)
    expect(spots[0].normal).toEqual({ x: -1, y: 0 })
  })

  it('is deterministic', () => {
    expect(siege(tile(1, 'barracks')).spots).toEqual(siege(tile(1, 'barracks')).spots)
  })
})

describe('pathPoint', () => {
  const path = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 3 },
  ]

  it('walks the path by length', () => {
    expect(pathPoint(path, 0)).toEqual({ x: 0, y: 0 })
    expect(pathPoint(path, 0.25)).toEqual({ x: 1, y: 0 })
    expect(pathPoint(path, 0.5)).toEqual({ x: 1, y: 1 })
    expect(pathPoint(path, 1)).toEqual({ x: 1, y: 3 })
  })
})

describe('clusterProgress', () => {
  it('waits while incoming and lands after the charge', () => {
    expect(clusterProgress({}, 5)).toBe(0)
    expect(clusterProgress({ chargeStart: 5 }, 5)).toBe(0)
    expect(clusterProgress({ chargeStart: 5 }, 5 + CHARGE_TICKS)).toBe(1)
  })

  it('retreats from where it was', () => {
    const times = { chargeStart: 0, retreatStart: 2, retreatFrom: 0.5 }
    expect(clusterProgress(times, 2)).toBe(0.5)
    expect(clusterProgress(times, 2 + RETREAT_TICKS)).toBe(0)
    expect(retreatDone(times, 2 + RETREAT_TICKS / 2)).toBe(false)
    expect(retreatDone(times, 2 + RETREAT_TICKS)).toBe(true)
  })
})
