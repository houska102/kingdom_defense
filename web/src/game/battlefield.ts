import { createRng } from './rng'
import type { Attack, Battlefield, Raid, Tile, Unit } from './types'

export const WIDTH = 12
export const HEIGHT = 9
export const PARAPET = 6
export const col = (cell: number) => cell % WIDTH
export const row = (cell: number) => Math.floor(cell / WIDTH)
export const distance = (a: number, b: number) =>
  Math.abs(col(a) - col(b)) + Math.abs(row(a) - row(b))

/** Local coordinates always face the assault: the attacking edge is at the top. */
export function generateField(tile: Tile, citySeed: number): Battlefield {
  const seed = (citySeed + Math.imul(tile.cell + 1, 0x9e3779b9)) >>> 0
  const rng = createRng(seed)
  const wall = ['wall', 'stockade', 'bastion', 'lastBastion'].includes(tile.def.id)
  const entry = rng.int(2, WIDTH - 3)
  const objective = 8 * WIDTH + rng.int(3, WIDTH - 4)
  const field: Battlefield = { seed, entry, objective, wall, blocked: [], road: [] }
  if (wall) return field

  const bend = rng.int(2, 5)
  for (let y = 0; y <= bend; y++) field.road.push(y * WIDTH + entry)
  const dx = Math.sign(col(objective) - entry)
  for (let x = entry; x !== col(objective); x += dx) field.road.push(bend * WIDTH + x + dx)
  for (let y = bend + 1; y < HEIGHT; y++) field.road.push(y * WIDTH + col(objective))

  // Clear perimeter and separated rubble keep every deployment cell reachable.
  const candidates = Array.from({ length: WIDTH * HEIGHT }, (_, cell) => cell)
  for (const cell of rng.shuffle(candidates)) {
    if (row(cell) < 1 || row(cell) >= HEIGHT - 1 || !col(cell) || col(cell) === WIDTH - 1) continue
    if (field.road.includes(cell) || distance(cell, objective) < 2) continue
    if (
      field.blocked.some(
        (b) => Math.abs(row(b) - row(cell)) <= 1 && Math.abs(col(b) - col(cell)) <= 1,
      )
    )
      continue
    field.blocked.push(cell)
    if (field.blocked.length === 9) break
  }
  return field
}

export function neighbors(cell: number) {
  return [cell + WIDTH, cell - 1, cell + 1, cell - WIDTH].filter(
    (n) => n >= 0 && n < WIDTH * HEIGHT && distance(n, cell) === 1,
  )
}

// Immutable terrain: share each reverse breadth-first search with previews and later raids.
const routes = new WeakMap<Battlefield, Map<number, Int16Array>>()
export function distances(field: Battlefield, goal: number) {
  let cache = routes.get(field)
  if (!cache) routes.set(field, (cache = new Map()))
  const cached = cache.get(goal)
  if (cached) return cached
  const costs = new Int16Array(WIDTH * HEIGHT).fill(999)
  costs[goal] = 0
  const queue = [goal]
  for (const cell of queue) {
    for (const next of neighbors(cell)) {
      if (costs[next] !== 999 || field.blocked.includes(next)) continue
      if (field.wall && row(goal) < PARAPET !== row(next) < PARAPET) continue
      costs[next] = costs[cell] + 1
      queue.push(next)
    }
  }
  cache.set(goal, costs)
  return costs
}

export function canDeploy(tile: Tile, attack: Attack, cell: number): boolean {
  const field = tile.field
  if (!field || !Number.isInteger(cell) || cell >= WIDTH * HEIGHT) return false
  if (row(cell) < (field.wall ? PARAPET : 3)) return false
  if ((!field.wall && cell === field.objective) || field.blocked.includes(cell)) return false
  if (attack.raid?.enemies.some((e) => e.cell === cell)) return false
  return !Object.values(attack.raid?.defenders ?? {}).some((d) => d.cell === cell)
}

/** Also used to place defenders from saves made before manual deployment. */
export function defaultPost(tile: Tile, attack: Attack) {
  const field = tile.field!
  const focus = field.wall
    ? (attack.raid?.ladders[0]?.top ?? PARAPET * WIDTH + field.entry)
    : field.objective - WIDTH
  return Array.from({ length: WIDTH * HEIGHT }, (_, i) => i)
    .sort((a, b) => distance(a, focus) - distance(b, focus))
    .find((cell) => canDeploy(tile, attack, cell))
}

/** Stable for a card or raiding party, without consuming a campaign roll on placement. */
export function squadSize(id: string | number, seed = 0) {
  for (const char of String(id)) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
  return createRng(seed).int(4, 8)
}

export function protectedByWall(field: Battlefield, cell: number) {
  return field.wall && row(cell) >= PARAPET && row(cell) < HEIGHT
}

export function deploy(raid: Raid, unit: Unit, cell: number) {
  raid.defenders[unit.id] = {
    cell,
    soldiers: squadSize(unit.id),
    ammo: unit.def.ammo,
    retreating: false,
  }
}
