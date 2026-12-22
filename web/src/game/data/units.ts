import type { UnitDef } from '../types'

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
    ammo: 4,
    strength: 2,
    health: 2,
    endurance: 2,
    passive: { kind: 'attackReduction', amount: 1 },
    description: '4 arrows. +1 damage per shot, then melee.',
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

export const UNLOCKABLE_UNITS: UnitDef[] = [
  {
    id: 'crossbowmen',
    name: 'Crossbowmen',
    ammo: 3,
    strength: 3,
    health: 2,
    endurance: 2,
    passive: { kind: 'attackReduction', amount: 2 },
    description: '3 bolts. +2 damage per shot, then melee.',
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
    ammo: 5,
    strength: 2,
    health: 3,
    endurance: 3,
    passive: { kind: 'attackReduction', amount: 1 },
    description: '5 long-range arrows. +1 damage per shot, then melee.',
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
    unique: true,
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
    description:
      'Flanker: +2 strength when the tile they defend is exposed from more than one side.',
  },
  {
    id: 'warlord',
    name: 'Warlord',
    strength: 4,
    health: 5,
    endurance: 2,
    passive: { kind: 'bloodlust', amount: 1 },
    unique: true,
    description:
      'Bloodlust: +1 strength and +1 max endurance for each unit that died in this city.',
  },
  {
    id: 'standardBearer',
    name: 'Standard Bearer',
    strength: 1,
    health: 4,
    endurance: 3,
    passive: { kind: 'banner', amount: 1 },
    unique: true,
    description: 'Banner: +1 strength to every other unit on the same attack.',
  },
]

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
