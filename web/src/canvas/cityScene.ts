import { signal } from 'canvasengine'
import { reachableOpenCells } from '@/game/attacks'
import { flankSides, isWall, roadLinks, wallLinks } from '@/game/cityLayout'
import { TICK_MS } from '@/game/data'
import type { Direction, EnemyFaction, GameState, Tile } from '@/game/types'
import { tileFootprint } from './footprint'
import {
  cellBox,
  chargeStart,
  clusterProgress,
  clusterSize,
  fogSpread,
  fogSquares,
  idSeed,
  retreatDone,
  siegeSpots,
  type ClusterTimes,
  type Footprints,
  type SiegeSpot,
} from './horde'
import type { Point } from './terrain'

export { FRAME_CELLS } from './terrain'

/** Ticks the fog takes to spread onto newly open cells, inside the tick before they can be attacked. */
const FOG_SPREAD_TICKS = 0.8

export interface SceneTile {
  cell: number
  defId: string
  ruined: boolean
  /** Sides joined to a neighbouring wall or a cliff, only set on wall and fortified tiles. */
  links: Direction[]
  /** Directions of the roads passing through a wall tile. */
  gates: GateAxis[]
}

export type GateAxis = 'northSouth' | 'eastWest'

export interface Scene {
  tiles: SceneTile[]
  roads: [number, number][]
}

/** Width and height of the square canvas, in CSS pixels. */
export const sceneSize = signal(0)
export const sceneGrid = signal(4)
export const sceneTiles = signal<SceneTile[]>([])
export const sceneRoads = signal<[number, number][]>([])
/** Side the enemy attacks from, the terrain opens towards it. */
export const sceneDirection = signal<Direction>('north')

export function buildScene(tiles: Tile[], gridSize: number, direction: Direction): Scene {
  const walls = wallLinks(tiles, gridSize, flankSides(direction))
  const roads = roadLinks(tiles, gridSize)
  const wallCells = new Set(tiles.filter(isWall).map((t) => t.cell))
  const gates = new Map<number, GateAxis[]>()
  for (const [a, b] of roads) {
    const axis: GateAxis = b - a === 1 ? 'eastWest' : 'northSouth'
    for (const cell of [a, b]) {
      if (!wallCells.has(cell)) continue
      const axes = gates.get(cell) ?? []
      if (!axes.includes(axis)) gates.set(cell, [...axes, axis])
    }
  }
  return {
    tiles: tiles.map((tile) => ({
      cell: tile.cell,
      defId: tile.def.id,
      ruined: tile.health <= 0,
      links: walls.get(tile.cell) ?? [],
      gates: gates.get(tile.cell) ?? [],
    })),
    roads,
  }
}

/** Sets the signal only when its value changed: every set redraws each layer that reads it. */
function update<T>(target: { (): T; set(value: T): void }, value: T) {
  if (JSON.stringify(target()) !== JSON.stringify(value)) target.set(value)
}

export function syncScene(tiles: Tile[], gridSize: number, direction: Direction) {
  const scene = buildScene(tiles, gridSize, direction)
  update(sceneGrid, gridSize)
  update(sceneDirection, direction)
  update(sceneTiles, scene.tiles)
  update(sceneRoads, scene.roads)
}

// Horde

export interface SceneHorde {
  visible: boolean
  faction: EnemyFaction
  /** Empty or destroyed cells the enemy can reach, the horde spreads onto them. */
  openCells: number[]
  /** What every standing tile covers, the fog keeps its gap to it. */
  footprints: Footprints
  /** Fog sub-squares still being spread onto: real time it starts growing over each, and is there. */
  spread: Record<number, [number, number]>
}

/** The dots of one attack, kept after the attack ends until they are back in the horde. */
export interface SceneCluster extends ClusterTimes {
  id: string
  size: number
  /** 0..1, seeds the dot layout and the sideways offset on the route. */
  seed: number
  /** Where it gathers. Set when the cluster shows up, so it doesn't jump when the horde spreads mid-fight. */
  start: Point
  /** Where each dot presses against the target, dot `i` takes spot `i`. Set when it shows up too. */
  spots: SiegeSpot[]
  /** Real time it showed up, it fades in. */
  shownAt: number
}

export interface SceneTime {
  /** Battle clock in ticks, only runs while ticks do and follows the game speed. */
  battle: number
  /** Real milliseconds, drives the fog and cluster wobble and the fade in. */
  real: number
}

export const sceneHorde = signal<SceneHorde>({
  visible: false,
  faction: 'orcs',
  openCells: [],
  footprints: {},
  spread: {},
})
export const sceneClusters = signal<SceneCluster[]>([])
export const sceneTime = signal<SceneTime>({ battle: 0, real: 0 })

const time: SceneTime = { battle: 0, real: 0 }

/** Fog sub-squares last synced, and the board they belong to. */
let fog = { board: '', squares: [] as number[] }

/**
 * Spreads the fog onto the sub-squares it newly covers, flowing out from where it was over
 * `FOG_SPREAD_TICKS` at the current speed. Keeps the windows of a spread still running.
 */
function fogSpreadWindows(
  board: string,
  gridSize: number,
  squares: number[],
  speed: number,
  running: Record<number, [number, number]>,
): Record<number, [number, number]> {
  const before = fog.board === board ? fog.squares : []
  fog = { board, squares }
  const kept = new Set(squares)
  const windows: Record<number, [number, number]> = {}
  for (const [square, times] of Object.entries(running)) {
    if (kept.has(+square) && times[1] > time.real) windows[+square] = times
  }
  const spread = fogSpread(gridSize, before, squares)
  if (!spread.size) return windows
  const duration = (FOG_SPREAD_TICKS * TICK_MS) / speed
  for (const [square, [from, to]] of spread) {
    windows[square] = [time.real + from * duration, time.real + to * duration]
  }
  return windows
}

/** Follows the attacks: clusters gather while incoming, charge when the fight starts, retreat when it ends. */
export function syncAttacks(state: GameState) {
  const visible = state.phase === 'battle' || state.phase === 'draft'
  const { gridSize, attackDirection: direction } = state
  const openCells = visible ? [...reachableOpenCells(state.tiles, direction, gridSize)] : []
  const targets = new Map(
    (visible ? buildScene(state.tiles, gridSize, direction).tiles : []).map((t) => [t.cell, t]),
  )
  const footprints: Footprints = {}
  for (const tile of targets.values()) {
    if (!tile.ruined) footprints[tile.cell] = tileFootprint(tile, gridSize)
  }
  const board = visible ? `${gridSize}:${direction}` : ''
  const squares = visible ? fogSquares(gridSize, direction, openCells, footprints) : []
  const spread = fogSpreadWindows(board, gridSize, squares, state.speed, sceneHorde().spread)
  update(sceneHorde, { visible, faction: state.enemyFaction, openCells, footprints, spread })
  if (!visible) {
    update(sceneClusters, [])
    return
  }
  const cells = new Map(state.tiles.map((t) => [t.id, t.cell]))
  const previous = new Map(sceneClusters().map((c) => [c.id, c]))
  const next: SceneCluster[] = []
  for (const attack of state.attacks) {
    const cell = cells.get(attack.tileId)
    if (cell === undefined) continue
    const old = previous.get(attack.id)
    previous.delete(attack.id)
    const seed = old?.seed ?? idSeed(attack.id)
    const start = old?.start ?? chargeStart(cell, gridSize, direction, openCells, seed * 2 - 1)
    next.push({
      id: attack.id,
      size: clusterSize(attack.strength),
      seed,
      start,
      spots:
        old?.spots ??
        siegeSpots(
          footprints[cell] ?? tileFootprint(targets.get(cell)!, gridSize),
          cellBox(cell, gridSize),
          start,
          seed,
        ),
      shownAt: old?.shownAt ?? time.real,
      chargeStart: old?.chargeStart ?? (attack.status === 'fighting' ? time.battle : undefined),
    })
  }
  for (const gone of previous.values()) {
    if (gone.retreatStart !== undefined) next.push(gone)
    else
      next.push({
        ...gone,
        retreatStart: time.battle,
        retreatFrom: clusterProgress(gone, time.battle),
      })
  }
  update(sceneClusters, next)
}

/** Advances the scene clocks by one animation frame and drops clusters that are back in the horde. */
export function advanceTime(dtMs: number, speed: number, running: boolean) {
  time.real += dtMs
  if (running) time.battle += (dtMs * speed) / TICK_MS
  const clusters = sceneClusters()
  if (clusters.some((c) => retreatDone(c, time.battle))) {
    sceneClusters.set(clusters.filter((c) => !retreatDone(c, time.battle)))
  }
  if (sceneHorde().visible || clusters.length) sceneTime.set({ ...time })
}
