import type {
  TileDef,
  TilePassive,
  TilePassiveKind,
  UnitDef,
  UnitPassive,
  UpgradeDef,
} from '../types'
import { ALL_TILE_DEFS } from './tiles'
import { ALL_UNIT_DEFS, SUMMON_DEFS } from './units'

type PassivePatches = { [K in TilePassiveKind]?: Partial<Extract<TilePassive, { kind: K }>> }

const tileStats =
  (defense: number, health: number) =>
  (def: TileDef): TileDef => ({
    ...def,
    defense: def.defense + defense,
    health: def.health + health,
  })

/**
 * Merges `patches` into the tile's passives of the same kind and replaces its base description,
 * keeping sentences added by `addPassive`.
 */
const retuneTile =
  (description: string, patches: PassivePatches) =>
  (def: TileDef): TileDef => ({
    ...def,
    description: def.description.replace(ALL_TILE_DEFS[def.id].description, description),
    passives: (def.passives ?? []).map((p) => ({ ...p, ...patches[p.kind] }) as TilePassive),
  })

/** Adds `passive` to the tile and `sentence` to its description. */
const addPassive =
  (sentence: string, passive: TilePassive) =>
  (def: TileDef): TileDef => ({
    ...def,
    description: `${def.description} ${sentence}`,
    passives: [...(def.passives ?? []), passive],
  })

const unitStats =
  (strength: number, health = 0, endurance = 0) =>
  (def: UnitDef): UnitDef => ({
    ...def,
    strength: def.strength + strength,
    health: def.health + health,
    endurance: def.endurance + endurance,
  })

/** The same patch for every unit, summons included. */
const everyUnit = (apply: (def: UnitDef) => UnitDef) =>
  Object.fromEntries(
    [...Object.keys(ALL_UNIT_DEFS), ...Object.keys(SUMMON_DEFS)].map((id) => [id, apply]),
  )

const retuneUnit =
  (description: string, patch: Partial<UnitPassive>) =>
  (def: UnitDef): UnitDef => ({
    ...def,
    description,
    passive: def.passive && ({ ...def.passive, ...patch } as UnitPassive),
  })

export const UPGRADE_DEFS: UpgradeDef[] = [
  // Default buildings
  {
    id: 'citadel',
    name: 'Citadel',
    buildingId: 'keep',
    cost: 4,
    description: 'The Keep gets +2 defense and +4 health.',
    tile: tileStats(2, 4),
  },
  {
    id: 'royalGuard',
    name: 'Royal Guard',
    buildingId: 'keep',
    cost: 5,
    description: 'Knights and Paladins get +1 strength and +1 health.',
    units: { knights: unitStats(1, 1), paladins: unitStats(1, 1) },
  },
  {
    id: 'royalTreasury',
    name: 'Royal Treasury',
    buildingId: 'keep',
    cost: 4,
    description: 'The Keep earns 1 gold per day while standing.',
    tile: addPassive('While standing, earns 1 gold per day.', { kind: 'goldIncome', amount: 1 }),
  },
  {
    id: 'murderHoles',
    name: 'Murder Holes',
    buildingId: 'wall',
    cost: 5,
    description: 'Walls also make attacks on adjacent tiles 1 weaker.',
    tile: addPassive('Attacks on adjacent tiles are 1 weaker.', {
      kind: 'adjacentAttackReduction',
      amount: 1,
    }),
  },
  {
    id: 'stoneRamparts',
    name: 'Stone Ramparts',
    buildingId: 'wall',
    cost: 3,
    description: 'Walls get +3 health.',
    tile: tileStats(0, 3),
  },
  {
    id: 'stoneHouses',
    name: 'Stone Houses',
    buildingId: 'house',
    cost: 3,
    description: 'Houses get +1 defense and +2 health.',
    tile: tileStats(1, 2),
  },
  {
    id: 'conscription',
    name: 'Conscription',
    buildingId: 'house',
    cost: 5,
    description: '+1 garrison pick in every city.',
    garrisonPicks: 1,
  },
  {
    id: 'tithes',
    name: 'Tithes',
    buildingId: 'house',
    cost: 4,
    description: 'Every 2 standing Houses earn 1 gold per day.',
    tile: addPassive('Every 2 standing Houses earn 1 gold per day.', {
      kind: 'goldIncome',
      amount: 0.5,
    }),
  },
  {
    id: 'arrowSlits',
    name: 'Arrow Slits',
    buildingId: 'watchtower',
    cost: 4,
    description: 'Watchtowers make attacks on adjacent tiles 2 weaker instead of 1.',
    tile: retuneTile('Attacks on adjacent tiles are 2 weaker.', {
      adjacentAttackReduction: { amount: 2 },
    }),
  },
  {
    id: 'archeryRange',
    name: 'Archery Range',
    buildingId: 'watchtower',
    cost: 5,
    description: 'Archers, Longbowmen and Crossbowmen make the attack they defend 1 weaker more.',
    units: {
      archers: retuneUnit('The attack they defend is 2 weaker.', { amount: 2 }),
      longbowmen: retuneUnit('The attack they defend is 2 weaker. Hardier than archers.', {
        amount: 2,
      }),
      crossbowmen: retuneUnit('The attack they defend is 3 weaker.', { amount: 3 }),
    },
  },
  {
    id: 'drillYard',
    name: 'Drill Yard',
    buildingId: 'barracks',
    cost: 4,
    description: 'Barracks give +2 endurance after each fight instead of +1.',
    tile: retuneTile('While standing, all garrison regains +2 extra endurance after each fight.', {
      garrisonRegen: { amount: 2 },
    }),
  },
  {
    id: 'phalanxDrill',
    name: 'Phalanx Drill',
    buildingId: 'barracks',
    cost: 5,
    description: 'Spear Wall gives +2 strength per other Spearmen instead of +1.',
    units: {
      spearmen: retuneUnit('Spear Wall: +2 strength for each other Spearmen on the same attack.', {
        amount: 2,
      }),
    },
  },
  {
    id: 'recruitmentOffice',
    name: 'Recruitment Office',
    buildingId: 'barracks',
    cost: 10,
    description: 'Recruit cards add 2 units instead of 1 while the Barracks stand.',
    tile: addPassive('While standing, recruit cards add 2 units.', {
      kind: 'recruitBonus',
      amount: 1,
    }),
  },
  {
    id: 'merchantWagons',
    name: 'Merchant Wagons',
    buildingId: 'refugeeCaravan',
    cost: 4,
    description: 'The Refugee Caravan gathers 2 gold per day instead of 1.',
    tile: retuneTile(
      'Gathers 2 gold for every day it survives. Send it away to bring the gold to the next city, lost if destroyed or the city falls.',
      { goldHoard: { amount: 2 } },
    ),
  },
  {
    id: 'armoredWagons',
    name: 'Armored Wagons',
    buildingId: 'refugeeCaravan',
    cost: 3,
    description: 'The Refugee Caravan gets +2 defense and +3 health.',
    tile: tileStats(2, 3),
  },

  // Unlockable buildings
  {
    id: 'ironBastion',
    name: 'Iron Bastion',
    buildingId: 'bastion',
    cost: 4,
    description: 'Bastions get +2 defense.',
    tile: tileStats(2, 0),
  },
  {
    id: 'hospitalWing',
    name: 'Hospital Wing',
    buildingId: 'infirmary',
    cost: 5,
    description: 'The Infirmary heals 2 health per day instead of 1.',
    tile: retuneTile('While standing, all garrison heals 2 health at the end of each day.', {
      garrisonHeal: { amount: 2 },
    }),
  },
  {
    id: 'apothecary',
    name: 'Apothecary',
    buildingId: 'infirmary',
    cost: 5,
    description: 'Every unit gets +1 health.',
    units: everyUnit(unitStats(0, 1)),
  },
  {
    id: 'palisadeSpikes',
    name: 'Palisade Spikes',
    buildingId: 'stockade',
    cost: 3,
    description: 'Stockades get +1 defense and +3 health.',
    tile: tileStats(1, 3),
  },
  {
    id: 'heavyBallista',
    name: 'Heavy Ballista',
    buildingId: 'ballista',
    cost: 5,
    description: 'Ballista Towers make attacks on adjacent tiles 3 weaker instead of 2.',
    tile: retuneTile('Attacks on adjacent tiles are 3 weaker.', {
      adjacentAttackReduction: { amount: 3 },
    }),
  },
  {
    id: 'militiaBarracks',
    name: 'Militia Barracks',
    buildingId: 'militiaCenter',
    cost: 6,
    description:
      'The Militia Center adds 2 Militia per House instead of 1. Militia get +1 strength.',
    tile: retuneTile('When the defense starts, adds 2 Militia to the garrison for each House.', {
      recruitPerTile: { count: 2 },
    }),
    units: { militia: unitStats(1) },
  },
  {
    id: 'drillSergeants',
    name: 'Drill Sergeants',
    buildingId: 'militiaCenter',
    cost: 4,
    description: 'Militia get +1 health and +1 endurance.',
    units: { militia: unitStats(0, 1, 1) },
  },
  {
    id: 'cathedral',
    name: 'Cathedral',
    buildingId: 'chapel',
    cost: 4,
    description: 'The Chapel makes events 25% more likely to be good instead of 10%.',
    tile: retuneTile('While standing, events are 25% more likely to be good.', {
      goodEventBonus: { amount: 0.25 },
    }),
  },
  {
    id: 'consecratedGround',
    name: 'Consecrated Ground',
    buildingId: 'chapel',
    cost: 4,
    description: 'In cities invaded by the Undead, attacks next to the Chapel are 2 weaker.',
    tile: addPassive('In cities invaded by the Undead, attacks on adjacent tiles are 2 weaker.', {
      kind: 'adjacentFactionReduction',
      faction: 'undead',
      amount: 2,
    }),
  },
  {
    id: 'unbreakable',
    name: 'Unbreakable',
    buildingId: 'lastBastion',
    cost: 4,
    description: 'The Last Bastion gets +2 defense and +4 health.',
    tile: tileStats(2, 4),
  },
  {
    id: 'finalRally',
    name: 'Final Rally',
    buildingId: 'lastBastion',
    cost: 5,
    description:
      'The first time the Last Bastion can be attacked, all garrison regains full endurance.',
    tile: addPassive('The first time it can be attacked, all garrison regains full endurance.', {
      kind: 'finalRally',
    }),
  },
  {
    id: 'hiringHall',
    name: 'Hiring Hall',
    buildingId: 'mercenaryCamp',
    cost: 5,
    description: 'The Mercenary Camp earns 2 gold per day and hires start at 2 gold.',
    tile: retuneTile(
      'While standing, earns 2 gold per day and lets you hire a random unit for 2 gold, +1 per hire in this city.',
      { goldIncome: { amount: 2 }, mercenaryHire: { cost: 2 } },
    ),
  },
  {
    id: 'loyalBlades',
    name: 'Loyal Blades',
    buildingId: 'mercenaryCamp',
    cost: 6,
    description: 'Units cost no upkeep while the Mercenary Camp stands.',
    tile: addPassive('While standing, units cost no upkeep.', { kind: 'freeUpkeep' }),
  },
  {
    id: 'storehouse',
    name: 'Storehouse',
    buildingId: 'granary',
    cost: 5,
    description: 'The Granary adds 2 cards to each pick instead of 1.',
    tile: retuneTile('While standing, you choose from 5 cards instead of 3.', {
      draftBonus: { amount: 2 },
    }),
  },
  {
    id: 'stockpiles',
    name: 'Stockpiles',
    buildingId: 'granary',
    cost: 4,
    description: 'If the Granary survives the day, all garrison regains 1 endurance.',
    tile: addPassive('If it survives the day, all garrison regains 1 endurance.', {
      kind: 'garrisonRest',
      amount: 1,
    }),
  },
  {
    id: 'surgeons',
    name: 'Surgeons',
    buildingId: 'fieldHospital',
    cost: 4,
    description: 'The Field Hospital heals every 3 ticks instead of 5.',
    tile: retuneTile(
      'While standing, every 3 ticks the most wounded unit not fighting heals 1 health.',
      { fieldHeal: { every: 3 } },
    ),
  },
  {
    id: 'counterweights',
    name: 'Counterweights',
    buildingId: 'trebuchet',
    cost: 5,
    description: 'The Trebuchet fires every 4 ticks for -3 attack.',
    tile: retuneTile(
      'While standing, every 4 ticks it fires at the strongest running fight, -3 attack for the rest of it.',
      { bombard: { amount: 3, every: 4 } },
    ),
  },
  {
    id: 'wolfhounds',
    name: 'Wolfhounds',
    buildingId: 'kennels',
    cost: 4,
    description: 'The Kennels keep up to 4 War Dogs. War Dogs get +1 strength.',
    tile: retuneTile(
      'While standing, every 10 ticks a War Dog joins the garrison, at most 4 alive.',
      {
        summonUnit: { max: 4 },
      },
    ),
    units: { warDog: unitStats(1) },
  },
  {
    id: 'handlers',
    name: 'Handlers',
    buildingId: 'kennels',
    cost: 3,
    description: 'War Dogs get +1 health and +1 endurance.',
    units: { warDog: unitStats(0, 1, 1) },
  },
  {
    id: 'warningFires',
    name: 'Warning Fires',
    buildingId: 'signalBeacon',
    cost: 4,
    description: 'Fights next to a Signal Beacon last 2 ticks instead of 3.',
    tile: retuneTile('Fights on adjacent tiles last 2 ticks instead of 4.', {
      adjacentFightTicks: { ticks: 2 },
    }),
  },
]

export const UPGRADE_LOOKUP: Record<string, UpgradeDef> = Object.fromEntries(
  UPGRADE_DEFS.map((u) => [u.id, u]),
)
