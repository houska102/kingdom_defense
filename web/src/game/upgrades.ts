import {
  ALL_TILE_DEFS,
  ALL_UNIT_DEFS,
  DEFAULT_PALETTE,
  SHOP_PICKS,
  SHOP_PRICE_CITIES,
  SHOP_PRICE_STEP,
  SHOP_SIZE,
  SUMMON_DEFS,
  UPGRADE_DEFS,
  UPGRADE_LOOKUP,
} from './data'
import type { Game } from './game'
import type { Rng } from './rng'
import type { CampaignProgress, TileDef, UnitDef, UpgradeDef } from './types'

export interface DefTables {
  tiles: Record<string, TileDef>
  /** Units that can be picked, hired or recruited. */
  units: Record<string, UnitDef>
  /** Units only added by `summonUnit` tiles. */
  summons: Record<string, UnitDef>
}

const tableCache = new Map<string, DefTables>()

const boughtDefs = (upgrades: readonly string[]): UpgradeDef[] =>
  upgrades.map((id) => UPGRADE_LOOKUP[id]).filter((u): u is UpgradeDef => u !== undefined)

function applyUnits(defs: Record<string, UnitDef>, upgrades: UpgradeDef[]) {
  const result = { ...defs }
  for (const upgrade of upgrades) {
    for (const [id, apply] of Object.entries(upgrade.units ?? {})) {
      if (result[id]) result[id] = apply(result[id])
    }
  }
  return result
}

/** Tile and unit definitions with the bought upgrades applied, in the order they were bought. */
export function defTables(upgrades: readonly string[]): DefTables {
  const key = upgrades.join(',')
  const cached = tableCache.get(key)
  if (cached) return cached
  const bought = boughtDefs(upgrades)
  const tiles = { ...ALL_TILE_DEFS }
  for (const upgrade of bought) {
    const def = tiles[upgrade.buildingId]
    if (upgrade.tile && def) tiles[upgrade.buildingId] = upgrade.tile(def)
  }
  const tables = {
    tiles,
    units: applyUnits(ALL_UNIT_DEFS, bought),
    summons: applyUnits(SUMMON_DEFS, bought),
  }
  tableCache.set(key, tables)
  return tables
}

export const upgradePicks = (upgrades: readonly string[]) =>
  boughtDefs(upgrades).reduce((sum, u) => sum + (u.garrisonPicks ?? 0), 0)

/** Price of `upgrade` in the shop after the city at `cityIndex` falls. */
export const upgradeCost = (upgrade: UpgradeDef, cityIndex: number) =>
  upgrade.cost + SHOP_PRICE_STEP * Math.floor(cityIndex / SHOP_PRICE_CITIES)

/** Default buildings plus every unlocked tile. */
export function ownedBuildings(progress: Pick<CampaignProgress, 'tileUnlocks'>): Set<string> {
  const unlocked = Object.keys(progress.tileUnlocks).filter((id) => progress.tileUnlocks[id] > 0)
  return new Set([...Object.keys(DEFAULT_PALETTE), ...unlocked])
}

/** Random upgrade ids for owned buildings that weren't bought yet. */
export function rollShop(
  progress: Pick<CampaignProgress, 'tileUnlocks' | 'upgrades'>,
  rng: Rng,
): string[] {
  const owned = ownedBuildings(progress)
  const offerable = UPGRADE_DEFS.filter(
    (u) => owned.has(u.buildingId) && !progress.upgrades.includes(u.id),
  )
  return rng
    .shuffle(offerable)
    .slice(0, SHOP_SIZE)
    .map((u) => u.id)
}

// Game

export const shopOffers = ({ state }: Game): UpgradeDef[] =>
  state.shop.map((id) => UPGRADE_LOOKUP[id]).filter((u): u is UpgradeDef => u !== undefined)

export const shopPrice = ({ state }: Game, upgrade: UpgradeDef) =>
  upgradeCost(upgrade, state.cityIndex)

export const isBought = ({ state }: Game, upgradeId: string) => state.upgrades.includes(upgradeId)

export function canBuyUpgrade(g: Game, upgrade: UpgradeDef): boolean {
  const { state } = g
  return (
    state.phase === 'cityFallen' &&
    state.shop.includes(upgrade.id) &&
    !isBought(g, upgrade.id) &&
    state.gold >= shopPrice(g, upgrade)
  )
}

export function buyUpgrade(g: Game, upgradeId: string) {
  const upgrade = UPGRADE_LOOKUP[upgradeId]
  if (!upgrade || !canBuyUpgrade(g, upgrade)) return
  g.state.gold -= shopPrice(g, upgrade)
  g.state.upgrades.push(upgrade.id)
}

export const isInCart = ({ state }: Game, upgradeId: string) => state.cart.includes(upgradeId)

export const cartCost = (g: Game) =>
  g.state.cart.reduce((sum, id) => {
    const upgrade = UPGRADE_LOOKUP[id]
    return upgrade ? sum + shopPrice(g, upgrade) : sum
  }, 0)

/** Gold left after the upgrades in the cart are bought. */
export const goldAfterCart = (g: Game) => g.state.gold - cartCost(g)

export function canAddToCart(g: Game, upgrade: UpgradeDef): boolean {
  return (
    canBuyUpgrade(g, upgrade) &&
    !isInCart(g, upgrade.id) &&
    g.state.cart.length < SHOP_PICKS &&
    goldAfterCart(g) >= shopPrice(g, upgrade)
  )
}

/** Adds the upgrade to the cart or takes it out. Nothing is bought until `buyCart`. */
export function toggleCartUpgrade(g: Game, upgradeId: string) {
  const { cart } = g.state
  const index = cart.indexOf(upgradeId)
  if (index >= 0) {
    cart.splice(index, 1)
    return
  }
  const upgrade = UPGRADE_LOOKUP[upgradeId]
  if (upgrade && canAddToCart(g, upgrade)) cart.push(upgradeId)
}

export function buyCart(g: Game) {
  for (const id of g.state.cart) buyUpgrade(g, id)
  g.state.cart = []
}
