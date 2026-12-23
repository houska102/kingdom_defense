import { col, distance, distances, neighbors, PARAPET, row, WIDTH } from './battlefield'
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

export function touches(a: Soldier, b: Soldier) {
  // Adjacent streets only: never hit through the closed corner of a block.
  return gap(a, b) <= 0.76 && distance(a.cell, b.cell) <= 1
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
  s.cell = cellAt(slot)
  if (s.route?.[0] === s.cell) s.route = s.route.slice(1)
  occupied.set(slot, s)
}

/** Move toward one exit of the current cell. A reserve may swap with a
 * retreating ally; a ladder bearer has priority over waiting raiders. */
export function walk(
  s: Soldier,
  field: Battlefield,
  occupied: Occupancy,
  goal: number,
  index?: number,
  priority = false,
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
  if (target === field.objective && !field.wall) return
  if (field.wall && row(s.cell) >= PARAPET && row(target) < PARAPET) return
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
