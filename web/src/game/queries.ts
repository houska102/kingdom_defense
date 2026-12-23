import { exposedSides } from './attacks'
import { defaultPost, deploy } from './battlefield'
import { battleTotal } from './battleEvents'
import {
  cityConfig,
  garrisonPicks as picksForPool,
  garrisonPool as poolForUnlocks,
  isFreePick,
  upkeepOf,
} from './campaign'
import { caravanGold as caravanGoldOf } from './caravan'
import type { CombatResult } from './combat'
import { PREVENT_BATTLE_EVENT_COST } from './data'
import { enemyAttackBonus, enemyFightTicks, warDrumsFrom } from './enemies'
import { isAdjacent, isEscape, passiveTotal, tilePassives } from './entities'
import type { Game } from './game'
import { advanceRaid, copyRaid, createRaid, muster, raidRules, type RaidContext } from './raid'
import { ticksUntil } from './ticks'
import { defTables, upgradePicks } from './upgrades'
import type {
  Attack,
  BattleEffectKind,
  BattleEvent,
  Direction,
  GameEvent,
  Tile,
  TileDef,
  TimedPassive,
  TriggeredEvent,
  Unit,
  UnitDef,
} from './types'

// Campaign and setup

export const currentCity = ({ state }: Game) => cityConfig(state.cityIndex)
/** Definitions with the campaign's upgrades applied. */
export const defs = ({ state }: Game) => defTables(state.upgrades)
export const tileDef = (g: Game, id: string): TileDef | undefined => defs(g).tiles[id]
export const unitDef = (g: Game, id: string): UnitDef | undefined => defs(g).units[id]
export const garrisonPool = ({ state }: Game): UnitDef[] =>
  poolForUnlocks(state.unitUnlocks, state.upgrades)
export const battleModifier = ({ state }: Game, kind: BattleEffectKind) =>
  battleTotal(state.battleEvents, kind)

export const garrisonPicks = (g: Game): number =>
  Math.max(
    1,
    picksForPool(garrisonPool(g).filter((u) => !isFreePick(u)).length) +
      battleModifier(g, 'garrisonPicks') +
      upgradePicks(g.state.upgrades),
  )

const pickedDefs = (g: Game) =>
  g.state.pickedUnitDefIds.map((id) => unitDef(g, id)).filter((u): u is UnitDef => !!u)
/** Picked units that use a garrison pick. */
export const pickedCount = (g: Game) => pickedDefs(g).filter((u) => !isFreePick(u)).length
export const pickedUpkeep = (g: Game) => pickedDefs(g).reduce((sum, u) => sum + upkeepOf(u), 0)

/** Copies of `defId` already picked for the garrison. */
export const pickedCopies = ({ state }: Game, defId: string) =>
  state.pickedUnitDefIds.filter((id) => id === defId).length

/** Whether another copy of `def` can be added to the picked garrison. */
export function canPickUnit(g: Game, def: UnitDef): boolean {
  const { state } = g
  const inPool = garrisonPool(g).filter((u) => u.id === def.id).length
  if (pickedCopies(g, def.id) >= inPool) return false
  return isFreePick(def)
    ? state.gold >= pickedUpkeep(g) + upkeepOf(def)
    : pickedCount(g) < garrisonPicks(g)
}

export function canStartCity(g: Game): boolean {
  const { state } = g
  return (
    state.tiles.some((t) => t.def.essential) &&
    pickedCount(g) === garrisonPicks(g) &&
    state.gold >= pickedUpkeep(g)
  )
}

export const totalDays = ({ state }: Game) => state.cityResults.reduce((sum, r) => sum + r.days, 0)

/** Battle event waiting to be shown in the setup modal. The first city skips the modals. */
export const currentBattleEvent = ({ state }: Game): BattleEvent | undefined =>
  state.phase === 'setup' && state.cityIndex > 0
    ? state.battleEvents[state.battleEventIndex]
    : undefined

/** The bad omen shown in the setup modal can be bought off before its effects apply. */
export function canPreventBattleEvent(g: Game): boolean {
  const event = currentBattleEvent(g)
  return !!event && !event.good && g.state.gold >= PREVENT_BATTLE_EVENT_COST
}

// Board

export const tileAt = ({ state }: Game, cell: number) => state.tiles.find((t) => t.cell === cell)
export const tileById = ({ state }: Game, id: string) => state.tiles.find((t) => t.id === id)
export const unitById = ({ state }: Game, id: string) => state.units.find((u) => u.id === id)
export const attackOnTile = ({ state }: Game, tileId: string) =>
  state.attacks.find((a) => a.tileId === tileId)
export const incomingAttacks = ({ state }: Game) =>
  state.attacks.filter((a) => a.status === 'incoming')

export function attackOfUnit({ state }: Game, unitId: string): Attack | undefined {
  return state.attacks.find((a) => state.assignments[a.id]?.includes(unitId))
}

/** Units on a fight that already started can't be recalled or moved until it ends. */
export const isUnitLocked = (g: Game, unitId: string) =>
  attackOfUnit(g, unitId)?.status === 'fighting'

/** Sent into its fight after it started, so it fights at reduced strength. */
export const isRushed = (g: Game, unitId: string) =>
  !!attackOfUnit(g, unitId)?.rushed?.includes(unitId)

export function unitsOnAttack(g: Game, attackId: string): Unit[] {
  return (g.state.assignments[attackId] ?? [])
    .map((id) => unitById(g, id))
    .filter((u): u is Unit => u !== undefined)
}

/** Reduction applied to attacks on `tile` by passives of other living tiles. */
export function cityReduction({ state }: Game, tile: Tile): number {
  const neighbors = state.tiles.filter(
    (t) => t.id !== tile.id && isAdjacent(t.cell, tile.cell, state.gridSize),
  )
  const factionReduction = neighbors
    .filter((t) => t.health > 0)
    .flatMap((t) => tilePassives(t, 'adjacentFactionReduction'))
    .filter((p) => p.faction === state.enemyFaction)
    .reduce((sum, p) => sum + p.amount, 0)
  return passiveTotal(neighbors, 'adjacentAttackReduction') + factionReduction
}

/** Adjacent beacons give a head start. Multiple beacons don't stack. */
export function warningTicks({ state }: Game, tile: Tile): number {
  const ticks = state.tiles
    .filter((t) => t.health > 0 && isAdjacent(t.cell, tile.cell, state.gridSize))
    .flatMap((t) => tilePassives(t, 'warning'))
    .map((p) => p.ticks)
  return Math.max(0, ...ticks)
}

/** Ticks until the tile's timed passive triggers again, undefined if it has none. */
export function nextTrigger({ state }: Game, tile: Tile): number | undefined {
  const timed = (tile.def.passives ?? []).find((p): p is TimedPassive => 'every' in p)
  return timed && ticksUntil(timed.every, state.day, state.tick)
}

/** Sides from which the enemy can currently reach `tile`. Empty if it is shielded. */
export function exposedSidesOf({ state }: Game, tile: Tile): Direction[] {
  return exposedSides(tile, state.tiles, state.attackDirection, state.gridSize)
}

// Treasury

/**
 * Price of the next mercenary: the cheapest one offered by a standing tile, +1 for every hire
 * in this city. Undefined if no tile can hire.
 */
export function mercenaryCost({ state }: Game): number | undefined {
  const costs = state.tiles
    .filter((t) => t.health > 0)
    .flatMap((t) => tilePassives(t, 'mercenaryHire'))
    .map((p) => p.cost)
  return costs.length ? Math.min(...costs) + state.mercenariesHired : undefined
}

/** Rounded down, Tithes give each House half a gold. */
export const goldIncome = ({ state }: Game) => Math.floor(passiveTotal(state.tiles, 'goldIncome'))
export const caravanGold = ({ state }: Game) => caravanGoldOf(state.tiles)

export function canHireMercenary(g: Game): boolean {
  const cost = mercenaryCost(g)
  return g.state.phase === 'battle' && cost !== undefined && g.state.gold >= cost
}

// Combat

export function combatContext(g: Game, tile: Tile, attack: Attack): RaidContext {
  return {
    cityReduction: cityReduction(g, tile),
    delay: warningTicks(g, tile) + enemyFightTicks(attack.enemy),
    exposedSides: exposedSidesOf(g, tile).length,
    fallenUnits: g.state.fallenUnits,
    warDrums: warDrumsFrom(g.state.attacks, attack.id),
  }
}

/** Attack added on top of `attack.strength` by its enemy passive and the War Drums of others. */
export function enemyBonus(g: Game, attack: Attack): number {
  const tile = tileById(g, attack.tileId)
  if (!tile) return 0
  return enemyAttackBonus(attack, unitsOnAttack(g, attack.id), combatContext(g, tile, attack))
}

/** Populate an incoming front, or add reinforcements without resetting ongoing combat. */
export function prepareRaid(g: Game, attack: Attack) {
  const tile = tileById(g, attack.tileId)
  if (!tile?.field) return
  const ctx = combatContext(g, tile, attack)
  const raid = (attack.raid ??= createRaid(ctx.delay))
  const units = unitsOnAttack(g, attack.id)
  muster(raid, tile.field, raidRules(attack, tile, units, ctx))
  for (const unit of units) {
    if (raid.defenders[unit.id]) continue
    const cell = defaultPost(tile, attack)
    if (cell !== undefined) deploy(raid, unit, cell)
  }
  return raid
}

/** Project this front in isolation. Other raids, future orders and timed buildings can change it. */
export function resolveFight(g: Game, attack: Attack, event?: GameEvent): CombatResult | undefined {
  const target = tileById(g, attack.tileId)
  if (!target?.field) return undefined
  const tile = { ...target }
  const ctx = combatContext(g, target, attack)
  const raid = attack.raid ? copyRaid(attack.raid) : createRaid(ctx.delay)
  const sim = { ...attack, event, raid }
  const original = unitsOnAttack(g, attack.id)
  const units = original.map((u) => ({ ...u }))
  const rules = raidRules(sim, tile, units, ctx)
  const hits = new Map<string, number>()
  let stopped = 0
  // Bound speculative work in case a future passive introduces a stalemate.
  for (let tick = 0; tick < 100 && tile.health; tick++) {
    const alive = units.filter((u) => u.health > 0)
    ctx.fallenUnits = g.state.fallenUnits + units.length - alive.length
    const step = advanceRaid(sim, tile, alive, ctx)
    stopped += step.stopped
    for (const [id, count] of step.hits) hits.set(id, (hits.get(id) ?? 0) + count)
    if (!raid.enemies.length) break
  }
  return {
    attackId: attack.id,
    tileId: tile.id,
    incoming: rules.incoming,
    reduction: rules.reduction,
    effective: rules.power,
    blockedByTile: raid.blocked - (attack.raid?.blocked ?? 0),
    // Casualties can now stop part of a squad. Keep fractional shares out of UI text.
    absorbedByGarrison: Math.round(stopped * 100) / 100,
    tileDamage: target.health - tile.health,
    unitDamage: units.map((u, i) => ({
      unitId: u.id,
      absorbed: Math.round((hits.get(u.id) ?? 0) * 100) / 100,
      enduranceLoss: original[i].endurance - u.endurance,
      healthLoss: original[i].health - u.health,
    })),
  }
}

export const remainingPreview = (g: Game, attack: Attack) => resolveFight(g, attack, attack.event)

export const currentEvent = ({ state }: Game): TriggeredEvent | undefined =>
  state.pendingEvents[state.eventIndex]

export interface EventImpact {
  tile: Tile
  attackBefore: number
  attackAfter: number
  before: CombatResult
  after: CombatResult
}

/** Before/after view of how an event changes its fight. */
export function eventImpact(g: Game, triggered: TriggeredEvent): EventImpact | undefined {
  const attack = g.state.attacks.find((a) => a.id === triggered.attackId)
  const tile = attack && tileById(g, attack.tileId)
  if (!attack || !tile) return undefined
  const before = resolveFight(g, attack)
  const after = resolveFight(g, attack, triggered.event)
  if (!before || !after) return undefined
  return {
    tile,
    attackBefore: before.incoming,
    attackAfter: after.incoming,
    before,
    after,
  }
}

// Battle

/** Ticks run during the battle unless paused, held, or an event or notice is waiting to be seen. */
export const canTick = ({ state, tickHolds }: Game) =>
  state.phase === 'battle' &&
  !state.paused &&
  tickHolds === 0 &&
  state.pendingEvents.length === 0 &&
  state.notices.length === 0

export const currentNotice = ({ state }: Game) => state.notices[0]

/** New attacks wait for orders: the game is paused with fights that start on resume. */
export const awaitingOrders = (g: Game) => g.state.paused && incomingAttacks(g).length > 0

/** A unit locked in a fight other than `attackId`, so it can't be sent there. */
export const isLockedElsewhere = (g: Game, unitId: string, attackId: string) =>
  isUnitLocked(g, unitId) && !g.state.assignments[attackId]?.includes(unitId)

/**
 * Units that could be sent to `attackId`, best picks first: resting units,
 * then units on other incoming attacks, units locked in other fights last.
 */
export function unitsAvailableFor(g: Game, attackId: string): Unit[] {
  const assigned = new Set(g.state.assignments[attackId] ?? [])
  const rank = (unit: Unit) => (isUnitLocked(g, unit.id) ? 2 : attackOfUnit(g, unit.id) ? 1 : 0)
  return g.state.units
    .filter((u) => !assigned.has(u.id))
    .map((unit) => ({ unit, rank: rank(unit) }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ unit }) => unit)
}

export const canEscape = ({ state }: Game, tile: Tile) =>
  state.phase === 'battle' && tile.health > 0 && isEscape(tile)

export type EscapeStatus =
  /** Not attacked, leaves the city at once. */
  | { kind: 'leavesNow' }
  /** Already took damage in its fight, the escape fails. */
  | { kind: 'alreadyHit' }
  /** `damage` still gets through its fight, the escape fails unless defenders block it. */
  | { kind: 'damageGetsThrough'; damage: number }
  /** All damage is blocked, it gets away when the fight ends. An incoming fight can still roll an event. */
  | { kind: 'getsAway'; incoming: boolean }

/** How an escape order for `tile` would turn out with the current defenders. */
export function escapeStatus(g: Game, tile: Tile): EscapeStatus {
  const attack = attackOnTile(g, tile.id)
  if (!attack) return { kind: 'leavesNow' }
  if (attack.tileDamageDealt > 0) return { kind: 'alreadyHit' }
  const damage = remainingPreview(g, attack)?.tileDamage ?? 0
  if (damage > 0) return { kind: 'damageGetsThrough', damage }
  return { kind: 'getsAway', incoming: attack.status === 'incoming' }
}

export const escapeFails = (status: EscapeStatus) =>
  status.kind === 'alreadyHit' || status.kind === 'damageGetsThrough'
