import type { TileDef } from '../types'

export const TILE_DEFS: Record<string, TileDef> = {
  keep: {
    id: 'keep',
    name: 'Keep',
    defense: 3,
    health: 10,
    essential: true,
    description: 'Heart of the city. If it falls, the city falls.',
  },
  wall: {
    id: 'wall',
    name: 'Wall',
    defense: 3,
    health: 6,
    description: 'Sturdy and hard to break through.',
  },
  house: {
    id: 'house',
    name: 'House',
    defense: 0,
    health: 4,
    description: 'Cheap filler that soaks up attacks.',
  },
  watchtower: {
    id: 'watchtower',
    name: 'Watchtower',
    defense: 1,
    health: 4,
    passives: [{ kind: 'adjacentAttackReduction', amount: 1 }],
    description: 'Attacks on adjacent tiles are 1 weaker.',
  },
  barracks: {
    id: 'barracks',
    name: 'Barracks',
    defense: 2,
    health: 5,
    passives: [{ kind: 'garrisonRegen', amount: 1 }],
    description: 'While standing, all garrison regains +1 extra endurance after each fight.',
  },
  refugeeCaravan: {
    id: 'refugeeCaravan',
    name: 'Refugee Caravan',
    defense: 0,
    health: 2,
    passives: [{ kind: 'goldHoard', amount: 1 }, { kind: 'escape' }],
    description:
      'Gathers 1 gold for every day it survives. Send it away to bring the gold to the next city, lost if destroyed or the city falls.',
  },
}

export const DEFAULT_PALETTE: Record<string, number> = {
  keep: 1,
  wall: 3,
  house: 4,
  watchtower: 2,
  barracks: 1,
  refugeeCaravan: 1,
}

export const UNLOCKABLE_TILES: TileDef[] = [
  {
    id: 'bastion',
    name: 'Bastion',
    defense: 4,
    health: 8,
    description: 'A fortified wall section.',
  },
  {
    id: 'infirmary',
    name: 'Infirmary',
    defense: 1,
    health: 4,
    unique: true,
    passives: [{ kind: 'garrisonHeal', amount: 1 }],
    description: 'While standing, all garrison heals 1 health at the end of each day.',
  },
  {
    id: 'stockade',
    name: 'Stockade',
    defense: 2,
    health: 7,
    description: 'Thick timber walls that take a beating.',
  },
  {
    id: 'ballista',
    name: 'Ballista Tower',
    defense: 1,
    health: 5,
    passives: [{ kind: 'adjacentAttackReduction', amount: 2 }],
    description: 'Attacks on adjacent tiles are 2 weaker.',
  },
  {
    id: 'militiaCenter',
    name: 'Militia Center',
    defense: 2,
    health: 4,
    unique: true,
    passives: [{ kind: 'recruitPerTile', perTileDefId: 'house', unitDefId: 'militia' }],
    description: 'When the defense starts, adds 1 Militia to the garrison for each House.',
  },
  {
    id: 'chapel',
    name: 'Chapel',
    defense: 0,
    health: 4,
    unique: true,
    passives: [{ kind: 'goodEventBonus', amount: 0.1 }],
    description: 'While standing, events are 10% more likely to be good.',
  },
  {
    id: 'lastBastion',
    name: 'Last Bastion',
    defense: 4,
    health: 8,
    unique: true,
    passives: [{ kind: 'laneAnchor' }],
    description:
      'Protected by other standing buildings in its row unless it is the only target left.',
  },
  {
    id: 'mercenaryCamp',
    name: 'Mercenary Camp',
    defense: 1,
    health: 4,
    unique: true,
    passives: [
      { kind: 'goldIncome', amount: 1 },
      { kind: 'mercenaryHire', cost: 3 },
    ],
    description:
      'While standing, earns 1 gold per day and lets you hire a random unit for 3 gold, +1 per hire in this city.',
  },
  {
    id: 'granary',
    name: 'Granary',
    defense: 2,
    health: 5,
    unique: true,
    passives: [{ kind: 'draftBonus', amount: 1 }],
    description: 'While standing, you choose from 4 cards instead of 3.',
  },
  {
    id: 'fieldHospital',
    name: 'Field Hospital',
    defense: 0,
    health: 3,
    unique: true,
    passives: [{ kind: 'fieldHeal', amount: 1, every: 5 }],
    description: 'While standing, every 5 ticks the most wounded unit not fighting heals 1 health.',
  },
  {
    id: 'trebuchet',
    name: 'Trebuchet',
    defense: 1,
    health: 4,
    unique: true,
    passives: [{ kind: 'bombard', amount: 2, every: 6 }],
    description:
      'While standing, every 6 ticks it fires at the strongest running fight, -2 attack for the rest of it.',
  },
  {
    id: 'kennels',
    name: 'Kennels',
    defense: 1,
    health: 3,
    unique: true,
    passives: [{ kind: 'summonUnit', unitDefId: 'warDog', every: 10, max: 2 }],
    description: 'While standing, every 10 ticks a War Dog joins the garrison, at most 2 alive.',
  },
  {
    id: 'signalBeacon',
    name: 'Signal Beacon',
    defense: 0,
    health: 3,
    passives: [{ kind: 'warning', ticks: 1 }],
    description: 'Delays the enemy advance on adjacent tiles by 1 tick.',
  },
]

export const ALL_TILE_DEFS: Record<string, TileDef> = {
  ...TILE_DEFS,
  ...Object.fromEntries(UNLOCKABLE_TILES.map((t) => [t.id, t])),
}
