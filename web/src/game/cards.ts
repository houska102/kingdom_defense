import { garrisonPool, isLastCity } from './campaign'
import {
  DRAFT_SIZE,
  FORTIFY_AMOUNT,
  REPAIR_AMOUNT,
  REST_HEAL,
  TRIBUTE_MAX,
  TRIBUTE_MIN,
  UNLOCKABLE_TILES,
  UNLOCKABLE_UNITS,
} from './data'
import { createUnit, maxEndurance, nextId, passiveTotal } from './entities'
import type { Rng } from './rng'
import type { Card, GameState, Tile, TileDef, UnitDef } from './types'

export type DraftState = Pick<
  GameState,
  'nextId' | 'cityIndex' | 'tileUnlocks' | 'unitUnlocks' | 'unlocks' | 'upgrades' | 'units'
>

interface CardTemplate {
  nextCity: boolean
  available?: (state: DraftState) => boolean
  make: (state: DraftState, rng: Rng, recruitBonus: number) => Card
}

/** Whether `unit` is already unlocked in the campaign or picked in this city. */
function isUnitTrained(state: DraftState, unit: UnitDef): boolean {
  return (
    state.unitUnlocks.includes(unit.id) ||
    state.unlocks.some((c) => c.effect.kind === 'unlockUnit' && c.effect.unit.id === unit.id)
  )
}

/** Unlockable units, minus unique ones already unlocked in the campaign or picked in this city. */
const trainableUnits = (state: DraftState) =>
  UNLOCKABLE_UNITS.filter((u) => !(u.unique && isUnitTrained(state, u)))

/** Garrison pool, minus unique units already in the garrison. */
function recruitableUnits(state: DraftState): UnitDef[] {
  const inGarrison = new Set(state.units.map((u) => u.def.id))
  return garrisonPool(state.unitUnlocks, state.upgrades).filter(
    (u) => !(u.unique && inGarrison.has(u.id)),
  )
}

/** Unlockable tiles, minus unique ones already unlocked in the campaign or picked in this city. */
function offerableTiles(state: DraftState): TileDef[] {
  const taken = new Set([
    ...Object.keys(state.tileUnlocks).filter((id) => state.tileUnlocks[id] > 0),
    ...state.unlocks.flatMap((c) => (c.effect.kind === 'unlockTile' ? [c.effect.tile.id] : [])),
  ])
  return UNLOCKABLE_TILES.filter((t) => !(t.unique && taken.has(t.id)))
}

const TEMPLATES: CardTemplate[] = [
  {
    nextCity: false,
    make: (state) => ({
      id: nextId(state, 'card'),
      name: 'Repair',
      description: `Restore ${REPAIR_AMOUNT} health to a tile.`,
      target: 'tile',
      effect: { kind: 'repairTile', amount: REPAIR_AMOUNT },
      nextCity: false,
    }),
  },
  {
    nextCity: false,
    make: (state) => ({
      id: nextId(state, 'card'),
      name: 'Fortify',
      description: `A tile permanently gets +${FORTIFY_AMOUNT} defense.`,
      target: 'tile',
      effect: { kind: 'fortifyTile', amount: FORTIFY_AMOUNT },
      nextCity: false,
    }),
  },
  {
    nextCity: false,
    make: (state) => ({
      id: nextId(state, 'card'),
      name: 'Rest',
      description: `A unit regains full endurance and ${REST_HEAL} health.`,
      target: 'unit',
      effect: { kind: 'restUnit', heal: REST_HEAL },
      nextCity: false,
    }),
  },
  {
    nextCity: false,
    make: (state, rng, recruitBonus) => {
      const unit = rng.pick(recruitableUnits(state))
      const count = 1 + recruitBonus
      return {
        id: nextId(state, 'card'),
        name: count > 1 ? `Recruit ${count}x ${unit.name}` : `Recruit ${unit.name}`,
        description:
          count > 1
            ? `Add ${count} ${unit.name} to your garrison.`
            : `Add ${unit.name} to your garrison.`,
        target: null,
        effect: { kind: 'recruitUnit', unit, count },
        nextCity: false,
      }
    },
  },
  {
    nextCity: false,
    make: (state, rng) => {
      const amount = rng.int(TRIBUTE_MIN, TRIBUTE_MAX)
      return {
        id: nextId(state, 'card'),
        name: `Tribute (${amount} gold)`,
        description: `Gain ${amount} gold.`,
        target: null,
        effect: { kind: 'gainGold', amount },
        nextCity: false,
      }
    },
  },
  {
    nextCity: true,
    available: (state) => offerableTiles(state).length > 0,
    make: (state, rng) => {
      const tile = rng.pick(offerableTiles(state))
      return {
        id: nextId(state, 'card'),
        name: `Plans: ${tile.name}`,
        description: `+1 ${tile.name} for every later city. ${tile.description}`,
        target: null,
        effect: { kind: 'unlockTile', tile },
        nextCity: true,
      }
    },
  },
  {
    nextCity: true,
    available: (state) => trainableUnits(state).length > 0,
    make: (state, rng) => {
      const unit = rng.pick(trainableUnits(state))
      const action = isUnitTrained(state, unit)
        ? `+1 ${unit.name} in the garrison pool`
        : `Unlock ${unit.name}`
      return {
        id: nextId(state, 'card'),
        name: `Train ${unit.name}`,
        description: `${action} for every later city. ${unit.description}`,
        target: null,
        effect: { kind: 'unlockUnit', unit },
        nextCity: true,
      }
    },
  },
]

/** Cards offered per draft, raised by `draftBonus` passives of standing tiles. */
export function draftSize(tiles: Tile[]): number {
  return DRAFT_SIZE + passiveTotal(tiles, 'draftBonus')
}

/** `recruitBonus` extra units on recruit cards, from `recruitBonus` passives of standing tiles. */
export function rollDraft(
  state: DraftState,
  rng: Rng,
  size = DRAFT_SIZE,
  recruitBonus = 0,
): Card[] {
  const lastCity = isLastCity(state.cityIndex)
  const templates = TEMPLATES.filter(
    (t) => !(t.nextCity && lastCity) && (t.available?.(state) ?? true),
  )
  return rng
    .shuffle(templates)
    .slice(0, size)
    .map((template) => template.make(state, rng, recruitBonus))
}

/** Applies a card to the state. Returns false if the target is missing or invalid. */
export function applyCard(state: GameState, card: Card, targetId?: string): boolean {
  const effect = card.effect
  switch (effect.kind) {
    case 'repairTile':
    case 'fortifyTile': {
      const tile = state.tiles.find((t) => t.id === targetId && t.health > 0)
      if (!tile) return false
      if (effect.kind === 'repairTile') {
        tile.health = Math.min(tile.def.health, tile.health + effect.amount)
      } else {
        tile.bonusDefense += effect.amount
      }
      return true
    }
    case 'restUnit': {
      const unit = state.units.find((u) => u.id === targetId && u.health > 0)
      if (!unit) return false
      unit.endurance = maxEndurance(unit, state.fallenUnits)
      unit.health = Math.min(unit.def.health, unit.health + effect.heal)
      return true
    }
    case 'recruitUnit':
      for (let i = 0; i < (effect.count ?? 1); i++) state.units.push(createUnit(state, effect.unit))
      return true
    case 'gainGold':
      state.gold += effect.amount
      return true
    case 'unlockTile':
    case 'unlockUnit':
      state.unlocks.push(card)
      return true
  }
}
