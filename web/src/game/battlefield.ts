import { tileDefense } from './entities'
import { createRng, type Rng } from './rng'
import type { Attack, Battlefield, Raid, Tile, Unit, UnitDef } from './types'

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
  if (wall) {
    const entry = rng.int(2, WIDTH - 3)
    const objective = 8 * WIDTH + rng.int(3, WIDTH - 4)
    return { seed, entry, objective, wall, blocked: [], road: [] }
  }
  return streets(tile, seed, rng)
}

const strategic = new Set([
  'barracks',
  'watchtower',
  'ballista',
  'militiaCenter',
  'granary',
  'trebuchet',
])

/** Carve disjoint routes to separate faces of the objective before connecting them. */
function streets(tile: Tile, seed: number, rng: Rng): Battlefield {
  const security = tileDefense(tile) + Number(strategic.has(tile.def.id))
  const keep = tile.def.essential
  const lanes = keep ? 1 : tile.def.id === 'house' || !security ? 3 : security >= 4 ? 1 : 2
  const center = rng.int(5, 6)
  const objective = (HEIGHT - 1) * WIDTH + center
  const side = rng.pick([-1, 1])
  const main = center + side * (lanes === 1 ? rng.int(1, 3) : rng.int(0, 1))
  const entries = [main]
  const road = new Set<number>()
  const courts = new Set<number>()
  const pave = (x: number, y: number) => road.add(y * WIDTH + x)
  const across = (y: number, a: number, b: number) => {
    for (let x = Math.min(a, b); x <= Math.max(a, b); x++) pave(x, y)
  }
  const plaza = (x: number, y: number, radius: number) => {
    for (let i = Math.max(1, x - radius); i <= Math.min(WIDTH - 2, x + radius); i++)
      courts.add(y * WIDTH + i)
  }

  const bend = rng.int(2, 3)
  for (let y = 0; y < HEIGHT; y++) pave(y < bend ? main : center, y)
  across(bend, main, center)
  plaza(main, 1, security > 1 ? 1 : 2)

  if (lanes === 1) {
    // Only one cell crosses row 4. A forecourt and rear square leave room to maneuver.
    plaza(center, 3, 2)
    plaza(center, 6, 1)
    plaza(center, 7, 3)
    plaza(center, 8, 2)
    across(7, center - 2, center + 2)
  } else {
    for (const sign of lanes === 2 ? [-side] : [-1, 1]) {
      const edge = sign < 0 ? 1 : WIDTH - 2
      const start = edge - sign * rng.int(0, 1)
      const end = edge - sign * (start === edge ? rng.int(1, 2) : 0)
      entries.push(start)
      const turn = rng.int(4, 6)
      for (let y = 0; y < HEIGHT; y++) pave(y < turn ? start : end, y)
      across(turn, start, end)
      across(8, end, center)
      const junction = rng.int(2, 4)
      across(junction, start, junction < bend ? main : center)
      if (security < 2) plaza(start, junction + 1, 1)
    }
    plaza(center, 7, security >= 2 ? 1 : 2)
    if (lanes === 2) {
      // A short side court, not another way around the main approach.
      across(6, center, center + side * 3)
      plaza(center + side * 2, 7, 1)
    }
  }
  const blocked = Array.from({ length: WIDTH * HEIGHT }, (_, i) => i).filter(
    (cell) => !road.has(cell) && !courts.has(cell),
  )
  return { seed, wall: false, entry: main, entries, objective, blocked, road: [...road] }
}

export function neighbors(cell: number) {
  return [cell + WIDTH, cell - 1, cell + 1, cell - WIDTH].filter(
    (n) => n >= 0 && n < WIDTH * HEIGHT && distance(n, cell) === 1,
  )
}

/** Trace the segment between cell centers. At a corner both bordering cells must be clear. */
export function canShoot(field: Battlefield, from: number, to: number, def: UnitDef): boolean {
  if (!def.ammo || distance(from, to) > (def.id === 'longbowmen' ? 11 : 8)) return false
  if (!field.entries) return true // Wall assaults and old open-field saves.
  const solid = (cell: number) => cell === field.objective || field.blocked.includes(cell)
  if (solid(from) || solid(to)) return false
  const dx = col(to) - col(from)
  const dy = row(to) - row(from)
  const x = Math.sign(dx)
  const y = Math.sign(dy) * WIDTH
  let cell = from
  let crossedX = 0,
    crossedY = 0
  while (cell !== to) {
    const nextX = (2 * crossedX + 1) * Math.abs(dy)
    const nextY = (2 * crossedY + 1) * Math.abs(dx)
    if (nextX === nextY && (solid(cell + x) || solid(cell + y))) return false
    if (nextX <= nextY) {
      cell += x
      crossedX++
    }
    if (nextY <= nextX) {
      cell += y
      crossedY++
    }
    if (solid(cell)) return false
  }
  return true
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
  const occupies = (group: { cell: number; members?: { cell: number; x: number; y: number }[] }) =>
    group.cell === cell ||
    group.members?.some(
      (s) => s.cell === cell || Math.floor(s.y) * WIDTH + Math.floor(s.x) === cell,
    )
  if (attack.raid?.enemies.some(occupies)) return false
  return !Object.values(attack.raid?.defenders ?? {}).some(occupies)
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
    home: cell,
    soldiers: squadSize(unit.id),
    ammo: unit.def.ammo,
    retreating: false,
  }
}
