import type { CityConfig, Direction, TileDef, UnitDef } from './types'

/** City grid size for each third of the campaign. */
export const GRID_SIZES = [4, 5, 6]
/** Every city is attacked from this side. Set to null to roll a random side per city. */
export const FIXED_ATTACK_DIRECTION: Direction | null = 'north'
export const MIN_GARRISON_PICKS = 3
/** Share of the garrison pool that can be picked for a city. */
export const GARRISON_PICK_RATIO = 3 / 5
export const CAMPAIGN_LENGTH = 10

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

export const UNIT_DEFS: Record<string, UnitDef> = {
  militia: {
    id: 'militia',
    name: 'Militia',
    strength: 2,
    health: 3,
    endurance: 2,
    description: 'Cheap and plentiful.',
  },
  spearmen: {
    id: 'spearmen',
    name: 'Spearmen',
    strength: 3,
    health: 3,
    endurance: 3,
    passive: { kind: 'spearWall', amount: 1 },
    description: 'Spear Wall: +1 strength for each other Spearmen on the same attack.',
  },
  knights: {
    id: 'knights',
    name: 'Knights',
    strength: 4,
    health: 5,
    endurance: 2,
    description: 'Hit hard, tire quickly.',
  },
  archers: {
    id: 'archers',
    name: 'Archers',
    strength: 2,
    health: 2,
    endurance: 2,
    passive: { kind: 'attackReduction', amount: 1 },
    description: 'The attack they defend is 1 weaker.',
  },
  veterans: {
    id: 'veterans',
    name: 'Veterans',
    strength: 3,
    health: 4,
    endurance: 3,
    passive: { kind: 'enduranceRegen', amount: 1 },
    description: 'Regain +1 endurance after fighting.',
  },
  sellswords: {
    id: 'sellswords',
    name: 'Sellswords',
    strength: 6,
    health: 5,
    endurance: 3,
    passive: { kind: 'paidBlade', upkeep: 1 },
    description:
      "Paid Blade: free pick, but cost 1 gold per day and leave when you can't pay. Needs 1 gold to hire.",
  },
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
    description: 'Cannot be attacked while another standing tile shares its lane.',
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
    description: 'While standing, earns 1 gold per day and lets you hire a random unit for 3 gold.',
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
    passives: [{ kind: 'adjacentFightTicks', ticks: 3 }],
    description: 'Fights on adjacent tiles last 3 ticks instead of 4.',
  },
]

export const UNLOCKABLE_UNITS: UnitDef[] = [
  {
    id: 'crossbowmen',
    name: 'Crossbowmen',
    strength: 3,
    health: 2,
    endurance: 2,
    passive: { kind: 'attackReduction', amount: 2 },
    description: 'The attack they defend is 2 weaker.',
  },
  {
    id: 'paladins',
    name: 'Paladins',
    strength: 5,
    health: 6,
    endurance: 3,
    description: 'Elite heavy defenders.',
  },
  {
    id: 'longbowmen',
    name: 'Longbowmen',
    strength: 2,
    health: 3,
    endurance: 3,
    passive: { kind: 'attackReduction', amount: 1 },
    description: 'The attack they defend is 1 weaker. Hardier than archers.',
  },
  {
    id: 'wardens',
    name: 'Wardens',
    strength: 3,
    health: 5,
    endurance: 2,
    passive: { kind: 'enduranceRegen', amount: 1 },
    description: 'Regain +1 endurance after fighting.',
  },
  {
    id: 'captain',
    name: 'Captain',
    strength: 2,
    health: 4,
    endurance: 3,
    passive: { kind: 'inspiring', amount: 0.15 },
    description: 'Inspiring: events on the attack they defend are 15% more likely to be good.',
  },
  {
    id: 'berserkers',
    name: 'Barbarian Berserkers',
    strength: 5,
    health: 4,
    endurance: 1,
    passive: { kind: 'lastStand', amount: 3 },
    description: 'Last Stand: +3 strength while at 1 HP.',
  },
  {
    id: 'skirmishers',
    name: 'Skirmishers',
    strength: 2,
    health: 3,
    endurance: 3,
    passive: { kind: 'flanker', amount: 2 },
    description: 'Flanker: +2 strength when the tile they defend is exposed from more than one side.',
  },
  {
    id: 'warlord',
    name: 'Warlord',
    strength: 4,
    health: 5,
    endurance: 2,
    passive: { kind: 'bloodlust', amount: 1 },
    description: 'Bloodlust: +1 strength and +1 max endurance for each unit that died in this city.',
  },
  {
    id: 'standardBearer',
    name: 'Standard Bearer',
    strength: 1,
    health: 4,
    endurance: 3,
    passive: { kind: 'banner', amount: 1 },
    description: 'Banner: +1 strength to every other unit on the same attack.',
  },
]

export const ALL_TILE_DEFS: Record<string, TileDef> = {
  ...TILE_DEFS,
  ...Object.fromEntries(UNLOCKABLE_TILES.map((t) => [t.id, t])),
}

export const ALL_UNIT_DEFS: Record<string, UnitDef> = {
  ...UNIT_DEFS,
  ...Object.fromEntries(UNLOCKABLE_UNITS.map((u) => [u.id, u])),
}

/** Units only added by `summonUnit` tiles, kept out of picks, hires and recruits. */
export const SUMMON_DEFS: Record<string, UnitDef> = {
  warDog: {
    id: 'warDog',
    name: 'War Dog',
    strength: 2,
    health: 1,
    endurance: 1,
    description: 'Bred in the Kennels. Cheap fodder.',
  },
}

/** One entry per city in campaign order. Prebuilt tiles are leftovers from earlier fighting. */
export const CITY_CONFIGS: CityConfig[] = [
  // 4x4
  { name: 'Ashford', attackBonus: 0, prebuilt: [] },
  { name: 'Brightwater', attackBonus: 0.5, prebuilt: [] },
  { name: 'Coldharbour', attackBonus: 1, prebuilt: [{ defId: 'house', x: 1, y: 1, health: 2 }] },
  {
    name: 'Dunmere',
    attackBonus: 1.5,
    prebuilt: [
      { defId: 'wall', x: 0, y: 0 },
      { defId: 'house', x: 3, y: 3, health: 2 },
    ],
  },
  // 5x5
  {
    name: 'Eastmarch',
    attackBonus: 2,
    prebuilt: [
      { defId: 'wall', x: 0, y: 0 },
      { defId: 'wall', x: 4, y: 0 },
      { defId: 'house', x: 2, y: 2, health: 3 },
    ],
  },
  {
    name: 'Fallowmoor',
    attackBonus: 2.5,
    prebuilt: [
      { defId: 'wall', x: 0, y: 0, health: 4 },
      { defId: 'house', x: 2, y: 1 },
      { defId: 'house', x: 1, y: 3, health: 2 },
    ],
  },
  {
    name: 'Greyhaven',
    attackBonus: 3,
    prebuilt: [
      { defId: 'house', x: 1, y: 1, health: 1 },
      { defId: 'house', x: 3, y: 1, health: 2 },
      { defId: 'house', x: 1, y: 3 },
      { defId: 'wall', x: 4, y: 4, health: 3 },
    ],
  },
  // 6x6
  {
    name: 'Highcrag',
    attackBonus: 3.5,
    prebuilt: [
      { defId: 'wall', x: 2, y: 0, health: 4 },
      { defId: 'wall', x: 3, y: 0, health: 4 },
      { defId: 'house', x: 1, y: 5, health: 2 },
      { defId: 'house', x: 4, y: 5, health: 2 },
    ],
  },
  {
    name: 'Ironvale',
    attackBonus: 4,
    prebuilt: [
      { defId: 'house', x: 0, y: 0, health: 2 },
      { defId: 'house', x: 5, y: 0, health: 2 },
      { defId: 'house', x: 0, y: 5, health: 2 },
      { defId: 'house', x: 5, y: 5, health: 2 },
      { defId: 'watchtower', x: 2, y: 2, health: 2 },
    ],
  },
  {
    name: 'Kingsreach',
    attackBonus: 4.5,
    prebuilt: [
      { defId: 'wall', x: 2, y: 2, health: 3 },
      { defId: 'wall', x: 3, y: 3, health: 3 },
      { defId: 'house', x: 0, y: 0, health: 1 },
      { defId: 'house', x: 5, y: 0, health: 2 },
      { defId: 'house', x: 5, y: 5, health: 1 },
    ],
  },
]
