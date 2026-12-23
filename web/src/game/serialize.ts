import { WIDTH } from './battlefield'
import { BATTLE_EVENT_DEFS, ENEMY_DEFS, EVENT_DEFS } from './data'
import { STEPS_PER_TICK } from './raid'
import type {
  Attack,
  BattleEvent,
  Card,
  CardEffect,
  EnemyDef,
  GameEvent,
  GameState,
  Phase,
  Tile,
  TileDef,
  TriggeredEvent,
  Unit,
  UnitDef,
} from './types'
import { defTables } from './upgrades'

/*
 * Saves keep definitions (tiles, units, enemies, events) as ids and look them up again on load,
 * so balance changes in the data reach games already in progress.
 */

export interface SavedTile extends Omit<Tile, 'def'> {
  defId: string
}

export interface SavedUnit extends Omit<Unit, 'def'> {
  defId: string
}

export interface SavedAttack extends Omit<Attack, 'enemy' | 'event'> {
  enemyId?: string
  eventId?: string
}

export type SavedCardEffect =
  | Exclude<CardEffect, { kind: 'recruitUnit' | 'unlockTile' | 'unlockUnit' }>
  | { kind: 'recruitUnit'; unitId: string; count?: number }
  | { kind: 'unlockUnit'; unitId: string }
  | { kind: 'unlockTile'; tileId: string }

export interface SavedCard extends Omit<Card, 'effect'> {
  effect: SavedCardEffect
}

export interface SavedState extends Omit<
  GameState,
  | 'tiles'
  | 'units'
  | 'attacks'
  | 'battleEvents'
  | 'pendingEvents'
  | 'draft'
  | 'pendingCard'
  | 'unlocks'
> {
  tiles: SavedTile[]
  units: SavedUnit[]
  attacks: SavedAttack[]
  battleEventIds: string[]
  pendingEvents: { attackId: string; eventId: string }[]
  draft: SavedCard[]
  pendingCard: SavedCard | null
  unlocks: SavedCard[]
}

// Saving

const saveTile = ({ def, ...tile }: Tile): SavedTile => ({ ...plainCopy(tile), defId: def.id })
const saveUnit = ({ def, ...unit }: Unit): SavedUnit => ({ ...unit, defId: def.id })

function saveAttack({ enemy, event, ...attack }: Attack): SavedAttack {
  return {
    ...plainCopy(attack),
    ...(enemy && { enemyId: enemy.id }),
    ...(event && { eventId: event.id }),
  }
}

function saveCardEffect(effect: CardEffect): SavedCardEffect {
  switch (effect.kind) {
    case 'recruitUnit':
      return { kind: effect.kind, unitId: effect.unit.id, count: effect.count }
    case 'unlockUnit':
      return { kind: effect.kind, unitId: effect.unit.id }
    case 'unlockTile':
      return { kind: effect.kind, tileId: effect.tile.id }
    default:
      return { ...effect }
  }
}

const saveCard = (card: Card): SavedCard => ({ ...card, effect: saveCardEffect(card.effect) })

export function saveState(state: GameState): SavedState {
  const {
    tiles,
    units,
    attacks,
    battleEvents,
    pendingEvents,
    draft,
    pendingCard,
    unlocks,
    ...rest
  } = state
  return {
    ...plainCopy(rest),
    tiles: tiles.map(saveTile),
    units: units.map(saveUnit),
    attacks: attacks.map(saveAttack),
    battleEventIds: battleEvents.map((e) => e.id),
    pendingEvents: pendingEvents.map((t) => ({ attackId: t.attackId, eventId: t.event.id })),
    draft: draft.map(saveCard),
    pendingCard: pendingCard && saveCard(pendingCard),
    unlocks: unlocks.map(saveCard),
  }
}

/** Plain copy of the fields JSON keeps, works on reactive proxies too. */
function plainCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value))
}

// Loading

/** Thrown when a save names a definition that no longer exists. */
class UnknownId extends Error {}

function lookup<T>(defs: Record<string, T>, id: string | undefined): T {
  const def = id === undefined ? undefined : defs[id]
  if (def === undefined) throw new UnknownId(id)
  return def
}

const byId = <T extends { id: string }>(defs: T[]): Record<string, T> =>
  Object.fromEntries(defs.map((d) => [d.id, d]))

const ENEMY_LOOKUP: Record<string, EnemyDef> = byId(ENEMY_DEFS)
const EVENT_LOOKUP: Record<string, GameEvent> = byId(EVENT_DEFS)
const BATTLE_EVENT_LOOKUP: Record<string, BattleEvent> = byId(BATTLE_EVENT_DEFS)

/** Tile and unit definitions with the save's upgrades applied. */
interface DefLookups {
  tiles: Record<string, TileDef>
  units: Record<string, UnitDef>
}

function defLookups(upgrades: string[]): DefLookups {
  const tables = defTables(upgrades)
  return { tiles: tables.tiles, units: { ...tables.units, ...tables.summons } }
}

const loadTile = (lookups: DefLookups, { defId, ...tile }: SavedTile): Tile => ({
  ...tile,
  def: lookup(lookups.tiles, defId),
})
const loadUnit = (lookups: DefLookups, { defId, ...unit }: SavedUnit): Unit => ({
  ...unit,
  def: lookup(lookups.units, defId),
})

function loadAttack({ enemyId, eventId, ...attack }: SavedAttack): Attack {
  return {
    ...attack,
    ...(enemyId !== undefined && { enemy: lookup(ENEMY_LOOKUP, enemyId) }),
    ...(eventId !== undefined && { event: lookup(EVENT_LOOKUP, eventId) }),
  }
}

function loadCardEffect(lookups: DefLookups, effect: SavedCardEffect): CardEffect {
  switch (effect.kind) {
    case 'recruitUnit':
      return { kind: effect.kind, unit: lookup(lookups.units, effect.unitId), count: effect.count }
    case 'unlockUnit':
      return { kind: effect.kind, unit: lookup(lookups.units, effect.unitId) }
    case 'unlockTile':
      return { kind: effect.kind, tile: lookup(lookups.tiles, effect.tileId) }
    default:
      return effect
  }
}

const loadCard = (lookups: DefLookups, card: SavedCard): Card => ({
  ...card,
  effect: loadCardEffect(lookups, card.effect),
})

const loadTriggered = (t: { attackId: string; eventId: string }): TriggeredEvent => ({
  attackId: t.attackId,
  event: lookup(EVENT_LOOKUP, t.eventId),
})

/** The game state of a save, or null if it names definitions that no longer exist. */
export function loadState(saved: SavedState): GameState | null {
  const {
    tiles,
    units,
    attacks,
    battleEventIds,
    pendingEvents,
    draft,
    pendingCard,
    unlocks,
    ...rest
  } = saved
  try {
    const lookups = defLookups(rest.upgrades)
    const card = (c: SavedCard) => loadCard(lookups, c)
    return {
      ...rest,
      tiles: tiles.map((t) => loadTile(lookups, t)),
      units: units.map((u) => loadUnit(lookups, u)),
      attacks: attacks.map(loadAttack),
      battleEvents: battleEventIds.map((id) => lookup(BATTLE_EVENT_LOOKUP, id)),
      pendingEvents: pendingEvents.map(loadTriggered),
      draft: draft.map(card),
      pendingCard: pendingCard && card(pendingCard),
      unlocks: unlocks.map(card),
    }
  } catch (error) {
    if (error instanceof UnknownId) return null
    throw error
  }
}

// Shape check

const PHASES: Phase[] = ['setup', 'battle', 'draft', 'cityFallen', 'campaignOver']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const NUMBER_FIELDS = [
  'cityIndex',
  'gold',
  'day',
  'tick',
  'speed',
  'gridSize',
  'nextId',
  'battleEventIndex',
  'eventIndex',
  'fallenUnits',
  'escapedGold',
  'mercenariesHired',
  'attackCharge',
] as const

const ARRAY_FIELDS = [
  'cityResults',
  'unitUnlocks',
  'tiles',
  'units',
  'attacks',
  'engaged',
  'pickedUnitDefIds',
  'battleEventIds',
  'pendingEvents',
  'reports',
  'draft',
  'unlocks',
  'notices',
  'upgrades',
  'shop',
  'cart',
] as const

function validRoster(group: unknown) {
  if (!isRecord(group)) return false
  if (group.members === undefined) return true
  return (
    Number.isInteger(group.size) &&
    Number(group.size) > 0 &&
    Array.isArray(group.members) &&
    group.members.length === group.soldiers &&
    group.members.every(
      (s) =>
        isRecord(s) &&
        typeof s.id === 'string' &&
        ['cell', 'slot', 'x', 'y', 'hp', 'endurance', 'power', 'cooldown'].every((k) =>
          Number.isFinite(s[k]),
        ) &&
        (s.route === undefined || Array.isArray(s.route)),
    )
  )
}

/** Checks the fields the game can't run without. Definitions are checked by `loadState`. */
export function isSavedState(value: unknown): value is SavedState {
  if (!isRecord(value)) return false
  return (
    PHASES.includes(value.phase as Phase) &&
    typeof value.paused === 'boolean' &&
    typeof value.substep === 'number' &&
    Number.isInteger(value.substep) &&
    value.substep >= 0 &&
    value.substep < STEPS_PER_TICK &&
    NUMBER_FIELDS.every((key) => typeof value[key] === 'number') &&
    ARRAY_FIELDS.every((key) => Array.isArray(value[key])) &&
    (value.tiles as unknown[]).every((tile) => {
      if (!isRecord(tile)) return false
      const f = tile.field
      return (
        f === undefined ||
        (isRecord(f) &&
          typeof f.wall === 'boolean' &&
          typeof f.entry === 'number' &&
          typeof f.objective === 'number' &&
          Array.isArray(f.blocked) &&
          Array.isArray(f.road) &&
          (f.entries === undefined ||
            (!f.wall &&
              Array.isArray(f.entries) &&
              f.entries[0] === f.entry &&
              f.entries.every(
                (c) =>
                  Number.isInteger(c) && c >= 0 && c < WIDTH && (f.road as number[]).includes(c),
              ))))
      )
    }) &&
    (value.attacks as unknown[]).every((attack) => {
      if (!isRecord(attack)) return false
      const raid = attack.raid
      return (
        raid === undefined ||
        (isRecord(raid) &&
          isRecord(raid.defenders) &&
          Object.values(raid.defenders).every(validRoster) &&
          typeof raid.step === 'number' &&
          typeof raid.committed === 'number' &&
          Array.isArray(raid.enemies) &&
          raid.enemies.every(validRoster) &&
          Array.isArray(raid.ladders) &&
          Array.isArray(raid.shots))
      )
    }) &&
    isRecord(value.tileUnlocks) &&
    isRecord(value.palette) &&
    isRecord(value.assignments)
  )
}
