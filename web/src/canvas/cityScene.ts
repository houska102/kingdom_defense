import { neighborCell, reachableOpenCells } from '@/game/attacks'
import { flankSides, isWall, roadLinks, wallLinks } from '@/game/cityLayout'
import { TICK_MS } from '@/game/data'
import type { Direction, EnemyFaction, GameState, Tile } from '@/game/types'
import { tileFootprint, wallSection } from './footprint'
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
  links: ReturnType<typeof wallSection>[]
  /** Directions of the roads passing through a wall tile. */
  gates: GateAxis[]
}

export type GateAxis = 'northSouth' | 'eastWest'

export interface Scene {
  tiles: SceneTile[]
  roads: [number, number][]
}

export function buildScene(tiles: Tile[], gridSize: number, direction: Direction): Scene {
  const walls = wallLinks(tiles, gridSize, flankSides(direction))
  const ids = new Map(tiles.map((t) => [t.cell, t.def.id]))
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
      links: (walls.get(tile.cell) ?? []).map((side) => {
        const next = neighborCell(tile.cell, side, gridSize)
        return wallSection(side, tile.def.id, next === undefined ? undefined : ids.get(next))
      }),
      gates: gates.get(tile.cell) ?? [],
    })),
    roads,
  }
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
  cell: number
  faction: EnemyFaction
  size: number
  /** 0..1, seeds the dot layout and the sideways offset on the route. */
  seed: number
  /** Where it gathers. Set when the cluster shows up, so it doesn't jump when the horde spreads mid-fight. */
  start: Point
  /** Where each dot presses against the target, dot `i` takes spot `i`. Set when it shows up too. */
  spots: SiegeSpot[]
}

export interface SceneTime {
  /** Battle clock in ticks, only runs while ticks do and follows the game speed. */
  battle: number
  /** Real milliseconds, drives the fog and cluster wobble and the fade in. */
  real: number
}

export interface Battlefield extends Scene {
  grid: number
  direction: Direction
  horde: SceneHorde
  clusters: SceneCluster[]
  time: SceneTime
}

/** The board and all detail views share one animation clock and the same siege positions. */
export const battlefield: Battlefield = {
  grid: 4,
  direction: 'north',
  tiles: [],
  roads: [],
  horde: { visible: false, faction: 'orcs', openCells: [], footprints: {}, spread: {} },
  clusters: [],
  time: { battle: 0, real: 0 },
}
const { time } = battlefield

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
export function syncScene(state: GameState) {
  const visible = state.phase === 'battle' || state.phase === 'draft'
  const { gridSize, attackDirection: direction } = state
  const scene = buildScene(state.tiles, gridSize, direction)
  Object.assign(battlefield, scene, { grid: gridSize, direction })
  const openCells = visible ? [...reachableOpenCells(state.tiles, direction, gridSize)] : []
  const targets = new Map(scene.tiles.map((t) => [t.cell, t]))
  const footprints: Footprints = {}
  for (const tile of targets.values()) {
    if (!tile.ruined) footprints[tile.cell] = tileFootprint(tile, gridSize)
  }
  const board = visible ? `${gridSize}:${direction}` : ''
  const squares = visible ? fogSquares(gridSize, direction, openCells, footprints) : []
  const spread = fogSpreadWindows(board, gridSize, squares, state.speed, battlefield.horde.spread)
  battlefield.horde = { visible, faction: state.enemyFaction, openCells, footprints, spread }
  if (!visible) {
    battlefield.clusters = []
    return
  }
  const cells = new Map(state.tiles.map((t) => [t.id, t.cell]))
  const previous = new Map(battlefield.clusters.map((c) => [c.id, c]))
  const next: SceneCluster[] = []
  for (const attack of state.attacks) {
    const cell = cells.get(attack.tileId)
    if (cell === undefined) continue
    const faction = attack.enemy?.faction ?? state.enemyFaction
    const prior = previous.get(attack.id)
    const old = prior?.faction === faction && prior.cell === cell ? prior : undefined
    previous.delete(attack.id)
    const seed = old?.seed ?? idSeed(attack.id)
    const start = old?.start ?? chargeStart(cell, gridSize, direction, openCells, seed * 2 - 1)
    next.push({
      id: attack.id,
      cell,
      faction,
      size: clusterSize(attack.strength, faction),
      seed,
      start,
      spots:
        old?.spots ??
        siegeSpots(
          footprints[cell] ?? tileFootprint(targets.get(cell)!, gridSize),
          cellBox(cell, gridSize),
          start,
          seed,
          faction,
        ),
      chargeStart:
        old?.chargeStart ??
        (attack.status === 'fighting' ? time.battle - attack.elapsed : undefined),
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
  battlefield.clusters = next
}

/** Advances the scene clocks by one animation frame and drops clusters that are back in the horde. */
export function advanceTime(dtMs: number, speed: number, running: boolean) {
  time.real += dtMs
  if (running) time.battle += (dtMs * speed) / TICK_MS
  const { clusters } = battlefield
  if (clusters.some((c) => retreatDone(c, time.battle))) {
    battlefield.clusters = clusters.filter((c) => !retreatDone(c, time.battle))
  }
}
