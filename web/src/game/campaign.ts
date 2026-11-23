import { DIRECTIONS } from './attacks'
import { rollBattleEvents } from './battleEvents'
import {
  ALL_TILE_DEFS,
  ALL_UNIT_DEFS,
  CITY_CONFIGS,
  DEFAULT_PALETTE,
  ENEMY_FACTIONS,
  FIXED_ATTACK_DIRECTION,
  GARRISON_PICK_RATIO,
  GRID_SIZES,
  MIN_GARRISON_PICKS,
  UNIT_DEFS,
} from './data'
import { createTile, tilePassives } from './entities'
import type { Rng } from './rng'
import type { CampaignProgress, Card, CityConfig, GameState, Tile, Unit, UnitDef } from './types'

export const cityConfig = (cityIndex: number): CityConfig => CITY_CONFIGS[cityIndex]

/** 4x4 in the first third of the campaign, 5x5 in the second, 6x6 in the last. */
export function gridSizeFor(cityIndex: number): number {
  const third = Math.floor((cityIndex * GRID_SIZES.length) / CITY_CONFIGS.length)
  return GRID_SIZES[Math.min(third, GRID_SIZES.length - 1)]
}

export const isLastCity = (cityIndex: number) => cityIndex >= CITY_CONFIGS.length - 1

export function buildPalette(tileUnlocks: Record<string, number>): Record<string, number> {
  const palette = { ...DEFAULT_PALETTE }
  for (const [defId, count] of Object.entries(tileUnlocks)) {
    palette[defId] = (palette[defId] ?? 0) + count
  }
  return palette
}

export function garrisonPool(unitUnlocks: string[]): UnitDef[] {
  return [...Object.values(UNIT_DEFS), ...unitUnlocks.map((id) => ALL_UNIT_DEFS[id])]
}

export function garrisonPicks(poolSize: number): number {
  return Math.max(MIN_GARRISON_PICKS, Math.floor(poolSize * GARRISON_PICK_RATIO))
}

/** Gold a unit costs at the end of each day. */
export const upkeepOf = (def: UnitDef) =>
  def.passive?.kind === 'paidBlade' ? def.passive.upkeep : 0

/** Units with upkeep don't use a garrison pick and don't count toward the pool size for picks. */
export const isFreePick = (def: UnitDef) => def.passive?.kind === 'paidBlade'

/** Pays upkeep in unit order, units that can't be paid are dismissed. */
export function payUpkeep(units: Unit[], gold: number): { gold: number; dismissed: Unit[] } {
  const dismissed: Unit[] = []
  for (const unit of units) {
    const cost = upkeepOf(unit.def)
    if (cost === 0) continue
    if (gold >= cost) gold -= cost
    else dismissed.push(unit)
  }
  return { gold, dismissed }
}

/** Folds next-city cards into the campaign unlocks. Unit and unique tile unlocks never duplicate. */
export function mergeUnlocks(
  progress: Pick<CampaignProgress, 'tileUnlocks' | 'unitUnlocks'>,
  cards: Card[],
): Pick<CampaignProgress, 'tileUnlocks' | 'unitUnlocks'> {
  const tileUnlocks = { ...progress.tileUnlocks }
  const unitUnlocks = [...progress.unitUnlocks]
  for (const card of cards) {
    if (card.effect.kind === 'unlockTile') {
      const { id, unique } = card.effect.tile
      tileUnlocks[id] = unique ? 1 : (tileUnlocks[id] ?? 0) + 1
    } else if (card.effect.kind === 'unlockUnit' && !unitUnlocks.includes(card.effect.unit.id)) {
      unitUnlocks.push(card.effect.unit.id)
    }
  }
  return { tileUnlocks, unitUnlocks }
}

/** Extra units granted by `recruitPerTile` passives of standing tiles at the start of the defense. */
export function bonusRecruits(tiles: Tile[]): UnitDef[] {
  const standing = tiles.filter((t) => t.health > 0)
  return standing.flatMap((tile) =>
    tilePassives(tile, 'recruitPerTile').flatMap((passive) => {
      const count = standing.filter((t) => t.def.id === passive.perTileDefId).length
      return Array.from({ length: count }, () => ALL_UNIT_DEFS[passive.unitDefId])
    }),
  )
}

/** Fresh state for the city at `progress.cityIndex`, keeping campaign progress. */
export function createCity(progress: CampaignProgress, nextId: number, rng: Rng): GameState {
  const config = cityConfig(progress.cityIndex)
  const state: GameState = {
    ...progress,
    phase: 'setup',
    day: 0,
    tick: 0,
    paused: false,
    speed: 1,
    gridSize: gridSizeFor(progress.cityIndex),
    attackDirection: FIXED_ATTACK_DIRECTION ?? rng.pick(DIRECTIONS),
    nextId,
    tiles: [],
    palette: buildPalette(progress.tileUnlocks),
    selectedTileDefId: null,
    pickedUnitDefIds: [],
    units: [],
    attacks: [],
    assignments: {},
    battleEvents: rollBattleEvents(rng),
    enemyFaction: rng.pick(ENEMY_FACTIONS),
    battleEventIndex: 0,
    pendingEvents: [],
    eventIndex: 0,
    reports: [],
    draft: [],
    pendingCard: null,
    unlocks: [],
    fallReason: null,
    fallenUnits: 0,
    escapedGold: 0,
    attackCharge: 0,
    notices: [],
  }
  for (const p of config.prebuilt) {
    const tile = createTile(state, ALL_TILE_DEFS[p.defId], p.y * state.gridSize + p.x)
    tile.health = p.health ?? tile.def.health
    tile.prebuilt = true
    state.tiles.push(tile)
  }
  return state
}

export function newCampaign(rng: Rng): GameState {
  return createCity(
    { cityIndex: 0, cityResults: [], tileUnlocks: {}, unitUnlocks: [], gold: 0 },
    0,
    rng,
  )
}
