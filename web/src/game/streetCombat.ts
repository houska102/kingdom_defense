import { distance, distances, HEIGHT, neighbors, WIDTH } from './battlefield'
import type { Battlefield, Defender, Raider } from './types'

// Terrain is immutable. Never include transient occupancy in this cache.
const graphs = new WeakMap<Battlefield, number[][]>()
function graph(field: Battlefield) {
  let edges = graphs.get(field)
  if (edges) return edges
  const blocked = new Set(field.blocked)
  const roads = new Set(field.road)
  edges = Array.from({ length: WIDTH * HEIGHT }, (_, cell) =>
    neighbors(cell)
      .filter((n) => !blocked.has(n))
      .sort((a, b) => Number(roads.has(b)) - Number(roads.has(a))),
  )
  graphs.set(field, edges)
  return edges
}

/** A single reverse search serves every raider for this step. */
function openRoutes(field: Battlefield, closed: Set<number>) {
  const edges = graph(field)
  const costs = new Int16Array(edges.length).fill(999)
  costs[field.objective] = 0
  const queue = [field.objective]
  for (const cell of queue) {
    for (const n of edges[cell]) {
      if (costs[n] !== 999 || closed.has(n)) continue
      costs[n] = costs[cell] + 1
      queue.push(n)
    }
  }
  return costs
}

/** Follow the open approach, or advance to engage the blocker if all routes are held.
 * Queues wait for the next cell instead of walking through the squad ahead. */
export function streetAdvance(field: Battlefield, defenders: Defender[], enemies: Raider[]) {
  const edges = graph(field)
  const ordinary = distances(field, field.objective)
  // Route around guarded posts, not every step of a pursuing squad. Replanning around
  // its moving position makes the column reverse course each time the guard moves.
  const held = new Set(defenders.filter((d) => !d.retreating).map((d) => d.home ?? d.cell))
  const open = held.size ? openRoutes(field, held) : ordinary
  const taken = new Set(enemies.filter((e) => !e.queued && e.hp > 0).map((e) => e.cell))
  for (const d of defenders) taken.add(d.cell)
  return (enemy: Raider) => {
    const costs = open[enemy.cell] < 999 ? open : ordinary
    const next = edges[enemy.cell].find((n) => costs[n] < costs[enemy.cell] && !taken.has(n))
    if (next === undefined) return
    taken.delete(enemy.cell)
    enemy.cell = next
    taken.add(next)
  }
}

/** Each entrance admits at most one squad per step. A waiting party isn't a target. */
export function admitQueues(enemies: Raider[], occupied: Set<number>) {
  for (const e of enemies) if (!e.queued) occupied.add(e.cell)
  for (const e of enemies) {
    if (!e.queued || occupied.has(e.cell)) continue
    delete e.queued
    occupied.add(e.cell)
  }
}

/** Track a threat along its natural street until it actually turns off that route.
 * Checking the route with the guard removed prevents the guard's own presence
 * from making its street look empty. Includes squads queued at the entrance. */
export function approachThreatened(field: Battlefield, home: number, enemies: Raider[]) {
  const edges = graph(field)
  const costs = distances(field, field.objective)
  return enemies.some((e) => {
    if (e.hp <= 0) return false
    let cell = e.cell
    while (costs[cell] >= costs[home]) {
      if (cell === home) return true
      const next = edges[cell].find((n) => costs[n] < costs[cell])
      if (next === undefined) break
      cell = next
    }
    return false
  })
}

/** Search from one defender, remembering the first step to each reachable cell. */
function reachable(field: Battlefield, from: number, occupied: Set<number>) {
  const edges = graph(field)
  const first = new Int16Array(edges.length).fill(-1)
  const cells = [from]
  first[from] = from
  for (const cell of cells) {
    for (const n of edges[cell]) {
      if (first[n] !== -1 || occupied.has(n) || n === field.objective) continue
      first[n] = cell === from ? n : first[cell]
      cells.push(n)
    }
  }
  return { first, cells }
}

export function guardStep(
  field: Battlefield,
  post: Defender,
  enemies: Raider[],
  occupied: Set<number>,
) {
  const home = post.home ?? post.cell
  const hold = approachThreatened(field, home, enemies)
  if (hold && home === post.cell) return
  const costs = distances(field, field.objective)
  const { first, cells } = reachable(field, post.cell, occupied)
  let goal = home
  if (!hold) {
    let best = Infinity
    for (const e of enemies) {
      if (e.hp <= 0 || e.queued || costs[e.cell] >= best) continue
      const intercept = cells.find((c) => distance(c, e.cell) === 1)
      if (intercept === undefined) continue
      goal = intercept
      best = costs[e.cell]
    }
  }
  if (first[goal] < 0) {
    // The post may already be occupied. Close to the nearest reachable side.
    const toPost = distances(field, home)
    goal = cells.reduce((a, b) => (toPost[a] <= toPost[b] ? a : b))
  }
  occupied.delete(post.cell)
  post.cell = first[goal]
  occupied.add(post.cell)
}

/** Retreat toward the objective, on the sheltered side of a fresh squad.
 * In a one-cell street, the reserve can trade places with the exhausted guard. */
export function streetFallback(
  field: Battlefield,
  post: Defender,
  fresh: Defender[],
  occupied: Set<number>,
) {
  const costs = distances(field, field.objective)
  const { first, cells } = reachable(field, post.cell, occupied)
  const behind = cells.find((cell) =>
    fresh.some((ally) => distance(cell, ally.cell) === 1 && costs[cell] < costs[ally.cell]),
  )
  if (behind !== undefined) {
    occupied.delete(post.cell)
    post.cell = first[behind]
    occupied.add(post.cell)
    return
  }
  const ally = fresh.find(
    (f) => distance(f.cell, post.cell) === 1 && costs[f.cell] < costs[post.cell],
  )
  if (ally) {
    const old = post.cell
    post.cell = ally.cell
    ally.cell = old
  } else {
    const cover = cells.find((cell) => fresh.some((f) => distance(cell, f.cell) === 1))
    if (cover === undefined) return
    occupied.delete(post.cell)
    post.cell = first[cover]
    occupied.add(post.cell)
  }
}
