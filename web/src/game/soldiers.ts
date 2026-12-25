import { col, distance, distances, HEIGHT, neighbors, PARAPET, row, WIDTH } from './battlefield'
import type { Battlefield, Defender, Raider, Soldier, Unit } from './types'

// Divisible by every possible roster size, including a half hit on a wall.
export const POINT = 1680
const STRIDE = WIDTH * 3
export const slotAt = (cell: number, index: number) =>
  (row(cell) * 3 + Math.floor(index / 3)) * STRIDE + col(cell) * 3 + (index % 3)
export const cellAt = (slot: number) =>
  Math.floor(slot / (3 * STRIDE)) * WIDTH + Math.floor((slot % STRIDE) / 3)
const xOf = (slot: number) => ((slot % STRIDE) + 0.5) / 3
const yOf = (slot: number) => (Math.floor(slot / STRIDE) + 0.5) / 3

function recruit(id: string, cell: number, index: number, hp: number): Soldier {
  const slot = slotAt(cell, index)
  return {
    id: `${id}:${index}`,
    cell,
    slot,
    x: xOf(slot),
    y: yOf(slot),
    hp,
    endurance: 0,
    power: 0,
    cooldown: 0,
  }
}

export function raiders(group: Raider) {
  if (group.members) return group.members
  const n = (group.size = group.soldiers)
  group.members = Array.from({ length: n }, (_, i) => ({
    ...recruit(`e${group.id}`, group.cell, i, (group.hp * POINT) / n),
    power: (group.power * POINT) / n,
    route: group.route,
    rerouted: group.rerouted,
    ladderTop: group.ladderTop,
  }))
  return group.members
}

export function guards(post: Defender, unit: Unit) {
  if (!post.members) {
    const n = (post.size = post.soldiers)
    const endurance = unit.endurance * POINT - (post.halfHit ? POINT / 2 : 0)
    post.members = Array.from({ length: n }, (_, i) => ({
      ...recruit(`d${unit.id}`, post.cell, i, (unit.health * POINT + Math.min(0, endurance)) / n),
      endurance: Math.max(0, endurance) / n,
      ammo: post.ammo,
      retreating: post.retreating,
    }))
    delete post.halfHit
  } else {
    // A rally, card or overnight rest can change the campaign card during a fight.
    const members = post.members
    for (const key of ['hp', 'endurance'] as const) {
      const total = members.reduce((sum, s) => sum + s[key], 0)
      const points = key === 'hp' ? unit.health : unit.endurance
      if (points === Math.ceil(total / POINT)) continue
      for (const s of members) s[key] = (points * POINT) / members.length
    }
  }
  return post.members
}

export function updateCard(post: Defender, unit: Unit) {
  if (post.members!.some((s) => s.hp <= 0)) post.members = post.members!.filter((s) => s.hp > 0)
  const live = post.members!
  post.soldiers = live.length
  post.cell = live[0]?.cell ?? post.cell
  post.retreating = live.some((s) => s.retreating)
  if (post.ammo !== undefined) post.ammo = Math.max(0, ...live.map((s) => s.ammo ?? 0))
  unit.health = Math.ceil(live.reduce((sum, s) => sum + s.hp, 0) / POINT)
  unit.endurance = Math.ceil(live.reduce((sum, s) => sum + s.endurance, 0) / POINT)
}

export function gap(a: Soldier, b: Soldier) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

const MELEE_REACH = 0.76

function inReach(x: number, y: number, cell: number, opponent: Soldier) {
  // Adjacent streets only: never hit through the closed corner of a block.
  return (
    Math.abs(x - opponent.x) + Math.abs(y - opponent.y) <= MELEE_REACH &&
    distance(cell, opponent.cell) <= 1
  )
}

export function touches(a: Soldier, b: Soldier) {
  return inReach(a.x, a.y, a.cell, b)
}

/** Each man reserves his own destination before leaving his old slot. Movement
 * consumes distance, not frames, including the remainder at a street corner. */
export function march(s: Soldier, next: () => void, speed: number) {
  while (speed > 1e-8) {
    const dx = xOf(s.slot) - s.x
    const dy = yOf(s.slot) - s.y
    const length = Math.abs(dx) + Math.abs(dy)
    if (length > speed) {
      s.x += (dx * speed) / length
      s.y += (dy * speed) / length
      return
    }
    s.x = xOf(s.slot)
    s.y = yOf(s.slot)
    speed -= length
    if (speed <= 1e-8) return
    const before = s.slot
    next()
    if (s.slot === before) return
  }
}

export type Occupancy = Map<number, Soldier>

function reserve(s: Soldier, slot: number, occupied: Occupancy) {
  occupied.delete(s.slot)
  s.slot = slot
  const cell = cellAt(slot)
  if (cell !== s.cell && s.route?.length) {
    const rejoin = s.route.indexOf(cell)
    if (rejoin >= 0) {
      s.route = s.route.slice(rejoin + 1)
      delete s.routeCell
    } else if (cell === s.routeCell) delete s.routeCell
    else s.routeCell ??= s.cell
  }
  s.cell = cell
  occupied.set(slot, s)
}

// Cardinal steps prevent corner cutting. Cache terrain only, never reservations.
const slotCount = STRIDE * HEIGHT * 3
const edges = Array.from({ length: slotCount }, (_, slot) =>
  [slot - STRIDE, slot + STRIDE, slot - 1, slot + 1].filter(
    (n) => n >= 0 && n < slotCount && Math.abs((n % STRIDE) - (slot % STRIDE)) <= 1,
  ),
)
const terrain = new WeakMap<Battlefield, number[][]>()
function walkableEdges(field: Battlefield) {
  const cached = terrain.get(field)
  if (cached) return cached
  const blocked = new Set(field.blocked)
  if (!field.wall) blocked.add(field.objective)
  const open = edges.map((adjacent, slot) =>
    adjacent.filter((next) => {
      const cell = cellAt(next)
      if (blocked.has(cell)) return false
      // Only the explicit climbing action can cross the parapet.
      return !field.wall || row(cellAt(slot)) < PARAPET === row(cell) < PARAPET
    }),
  )
  terrain.set(field, open)
  return open
}

// Enough to go around a full three-wide rank and back, without planning a new
// route across the map. Each step rechecks the live occupancy of the flank.
const FLANK_STEPS = 8
function laneStep(
  s: Soldier,
  field: Battlefield,
  occupied: Occupancy,
  target: number,
  opponent?: Soldier,
) {
  const open = walkableEdges(field)
  const queue = [s.slot]
  const first = [s.slot]
  const seen = new Set(queue)
  let i = 0
  for (let depth = 0; depth < FLANK_STEPS && i < queue.length; depth++) {
    const end = queue.length
    for (; i < end; i++) {
      for (const next of open[queue[i]]) {
        if (occupied.has(next) || seen.has(next)) continue
        const step = i === 0 ? next : first[i]
        const cell = cellAt(next)
        if (opponent ? inReach(xOf(next), yOf(next), cell, opponent) : cell === target) return step
        seen.add(next)
        queue.push(next)
        first.push(step)
      }
    }
  }
}

interface WalkOptions {
  index?: number
  priority?: boolean
  opponent?: Soldier
}

/** Move toward one exit of the current cell. A reserve may swap with a
 * retreating ally; a ladder bearer has priority over waiting raiders. */
export function walk(
  s: Soldier,
  field: Battlefield,
  occupied: Occupancy,
  goal: number,
  { index, priority, opponent }: WalkOptions = {},
) {
  let target = goal
  if (s.cell !== goal && distance(s.cell, goal) !== 1) {
    const costs = distances(field, goal)
    const next = neighbors(s.cell).find(
      (c) => costs[c] < costs[s.cell] && (field.wall || c !== field.objective),
    )
    if (next === undefined) return
    target = next
  }
  if (field.blocked.includes(target) || (target === field.objective && !field.wall)) return
  if (field.wall && row(s.cell) >= PARAPET && row(target) < PARAPET) return
  const crossing = field.wall && row(s.cell) < PARAPET && row(target) >= PARAPET
  if (!priority && !crossing) {
    if (opponent && gap(s, opponent) <= FLANK_STEPS / 3 + MELEE_REACH) {
      if (touches(s, opponent)) return
      const next = laneStep(s, field, occupied, target, opponent)
      if (next !== undefined) {
        reserve(s, next, occupied)
        return
      }
      if (s.cell === target) return
    }
    if (s.cell !== target) {
      // From a side street the waypoint can be diagonal. Aim for the actual
      // opening, not the first neighbor (often the lane we just left).
      if (target !== goal && (s.routeCell !== undefined || distance(s.cell, goal) === 2)) {
        const next = laneStep(s, field, occupied, goal)
        if (next !== undefined) {
          reserve(s, next, occupied)
          return
        }
      }
      // Check all the way to the exit. A free first step can lead into a
      // dead end and undo the previous sidestep.
      const delta = (row(target) - row(s.cell)) * STRIDE + col(target) - col(s.cell)
      for (let i = 1; i <= 3; i++) {
        const ahead = s.slot + i * delta
        if (occupied.has(ahead)) {
          const next = laneStep(s, field, occupied, target)
          if (next !== undefined) reserve(s, next, occupied)
          else if (i > 1) reserve(s, s.slot + delta, occupied)
          return
        }
        if (cellAt(ahead) === target) break
      }
      reserve(s, s.slot + delta, occupied)
      return
    }
  }
  const dest = slotAt(target, target === goal && index !== undefined ? index : 4)
  const dx = (dest % STRIDE) - (s.slot % STRIDE)
  const dy = Math.floor(dest / STRIDE) - Math.floor(s.slot / STRIDE)
  const horizontal = Math.sign(dx)
  const vertical = Math.sign(dy) * STRIDE
  const steps = Math.abs(dx) > Math.abs(dy) ? [horizontal, vertical] : [vertical, horizontal]
  let swap: Soldier | undefined
  for (const delta of steps) {
    if (!delta) continue
    const slot = s.slot + delta
    const other = occupied.get(slot)
    if (!other) {
      reserve(s, slot, occupied)
      return
    }
    if (priority && other.id[0] === s.id[0] && !other.retreating) swap ??= other
  }
  if (!swap) return
  const old = s.slot
  const slot = swap.slot
  reserve(swap, old, occupied)
  s.slot = slot
  s.cell = cellAt(slot)
  occupied.set(slot, s)
}
