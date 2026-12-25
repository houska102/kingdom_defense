import { distances, HEIGHT, neighbors, WIDTH } from './battlefield'
import type { Battlefield, Raider, Soldier } from './types'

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

function pathFrom(
  field: Battlefield,
  cell: number,
  costs: Int16Array,
  traffic?: Map<number, number>,
) {
  const edges = graph(field)
  const path: number[] = []
  while (costs[cell] > 0) {
    const next = traffic?.get(cell) ?? edges[cell].find((n) => costs[n] < costs[cell])
    if (next === undefined) break
    path.push(next)
    cell = next
  }
  return path
}

// Where two columns meet, follow the existing column to the objective.
// Otherwise two committed routes could face each other in a one-cell alley.
type Walker = Pick<Soldier, 'cell' | 'route' | 'routeCell' | 'rerouted' | 'hp'>

function trafficAhead(enemies: Walker[], except: Walker) {
  const traffic = new Map<number, number>()
  for (const e of enemies) {
    if (e === except || !e.route || e.hp <= 0) continue
    // A flank is not a new street connection for the column behind it.
    let cell = e.routeCell ?? e.cell
    for (const next of e.route) {
      traffic.set(cell, next)
      cell = next
    }
  }
  return traffic
}

/** Plan before guards move so they can intercept the actual approach. A soldier
 * can reroute once around a new blocker. Local flanking doesn't spend that reroute. */
export function planRoutes(
  field: Battlefield,
  defenders: Pick<Soldier, 'cell' | 'retreating'>[],
  enemies: Walker[],
) {
  const ordinary = distances(field, field.objective)
  const held = new Set(defenders.filter((d) => !d.retreating).map((d) => d.cell))
  const open = held.size ? openRoutes(field, held) : ordinary
  for (const enemy of enemies) {
    if (enemy.hp <= 0 || enemy.routeCell !== undefined) continue
    if (!enemy.route) {
      enemy.route = pathFrom(
        field,
        enemy.cell,
        open[enemy.cell] < 999 ? open : ordinary,
        trafficAhead(enemies, enemy),
      )
    } else if (!enemy.rerouted && open[enemy.cell] < 999 && enemy.route.some((n) => held.has(n))) {
      const detour = pathFrom(field, enemy.cell, open, trafficAhead(enemies, enemy))
      if (detour.some((n) => held.has(n))) continue
      enemy.route = detour
      enemy.rerouted = true
    }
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

/** Aim for the first point a guard can reach before the raider passes it.
 * If a queue stalls the column, close the remaining distance to make contact. */
export function intercept(field: Battlefield, from: number, enemy: Walker) {
  const route = enemy.route ?? []
  const costs = distances(field, from)
  if (costs[enemy.cell] <= 1) return enemy.cell
  for (let i = 0; i < route.length - 1; i++) {
    if (costs[route[i]] <= i + 1) return route[i] === from ? enemy.cell : route[i]
  }
  return enemy.cell
}
