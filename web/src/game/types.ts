export type TilePassive =
  | { kind: 'adjacentAttackReduction'; amount: number }
  | { kind: 'garrisonRegen'; amount: number }
  /** While standing, every living unit regains `amount` health at the end of each day. */
  | { kind: 'garrisonHeal'; amount: number }
  /** At the start of the defense, adds `count` (default 1) `unitDefId` per standing tile of `perTileDefId`. */
  | { kind: 'recruitPerTile'; perTileDefId: string; unitDefId: string; count?: number }
  /** Raises the chance that a triggered event is good by `amount` (0.1 = +10%). */
  | { kind: 'goodEventBonus'; amount: number }
  /** Protected by standing buildings in the same row across the front. */
  | { kind: 'laneAnchor' }
  /** Grants `amount` gold at the end of each day. */
  | { kind: 'goldIncome'; amount: number }
  /** While standing, a random unit (locked ones included) can be hired for `cost` gold. */
  | { kind: 'mercenaryHire'; cost: number }
  /** While standing, the card draft offers `amount` extra cards. */
  | { kind: 'draftBonus'; amount: number }
  /** Stores `amount` gold for every day the tile survives. */
  | { kind: 'goldHoard'; amount: number }
  /** Can be sent away during the battle, taking its hoard to the next city. */
  | { kind: 'escape' }
  /** Every `every` ticks, the most wounded unit that isn't fighting regains `amount` health. */
  | { kind: 'fieldHeal'; amount: number; every: number }
  /** Every `every` ticks, the strongest running fight gets -`amount` attack for the rest of it. */
  | { kind: 'bombard'; amount: number; every: number }
  /** Every `every` ticks, adds a `unitDefId` from `SUMMON_DEFS` while fewer than `max` are alive. */
  | { kind: 'summonUnit'; unitDefId: string; every: number; max: number }
  /** Extra warning before raiders move on adjacent tiles. */
  | { kind: 'warning'; ticks: number }
  /** While standing, recruit cards add `amount` extra units. */
  | { kind: 'recruitBonus'; amount: number }
  /** In cities invaded by `faction`, attacks on adjacent tiles are `amount` weaker. */
  | { kind: 'adjacentFactionReduction'; faction: EnemyFaction; amount: number }
  /** The first time the tile can be attacked, every unit regains full endurance. */
  | { kind: 'finalRally' }
  /** While standing, units cost no upkeep. */
  | { kind: 'freeUpkeep' }
  /** While standing, every unit regains `amount` endurance at the end of each day. */
  | { kind: 'garrisonRest'; amount: number }

export type TilePassiveKind = TilePassive['kind']
/** Passive kinds that carry a numeric `amount`. */
export type AmountPassiveKind = Extract<TilePassive, { amount: number }>['kind']
/** Passives that trigger every `every` ticks of the battle. */
export type TimedPassive = Extract<TilePassive, { every: number }>

export type UnitPassive =
  | { kind: 'attackReduction'; amount: number }
  | { kind: 'enduranceRegen'; amount: number }
  /** +`amount` strength for each other unit of the same type defending the same attack. */
  | { kind: 'spearWall'; amount: number }
  /** Raises the chance that an event on the unit's attack is good by `amount` (0.15 = +15%). */
  | { kind: 'inspiring'; amount: number }
  /** +`amount` strength while the unit is at 1 health. */
  | { kind: 'lastStand'; amount: number }
  /**
   * Doesn't use a garrison pick, can only be picked with at least `upkeep` gold.
   * Costs `upkeep` gold at the end of each day and leaves when it can't be paid.
   */
  | { kind: 'paidBlade'; upkeep: number }
  /** +`amount` strength when the defended tile is exposed from more than one side. */
  | { kind: 'flanker'; amount: number }
  /** +`amount` strength for each unit that died in the current city. */
  | { kind: 'bloodlust'; amount: number }
  /** +`amount` strength to every other unit defending the same attack. */
  | { kind: 'banner'; amount: number }

export type EnemyFaction = 'undead' | 'demons' | 'orcs'

export type EnemyPassive =
  /** Unit `attackReduction` passives don't work against it. */
  | { kind: 'ignoreUnitReduction' }
  /** Each point of damage defenders absorb costs them `factor` endurance or health. */
  | { kind: 'ravenous'; factor: number }
  /** Tile defense is ignored. */
  | { kind: 'incorporeal' }
  /** +`amount` attack for each unit that died in the current city. */
  | { kind: 'raiseDead'; amount: number }
  /** Defenders regain no endurance when the fight ends. */
  | { kind: 'torment' }
  /** +`amount` attack when the tile is exposed from more than one side. */
  | { kind: 'packHunter'; amount: number }
  /** If the tile took damage, adjacent standing tiles take `amount` damage when the fight ends. */
  | { kind: 'hellfire'; amount: number }
  /** Each defender has -`amount` strength (floored at 0). */
  | { kind: 'dread'; amount: number }
  /** If the tile took damage, steals `amount` gold when the fight ends. */
  | { kind: 'plunder'; amount: number }
  /** If the tile took damage, it permanently loses `amount` defense when the fight ends. */
  | { kind: 'undermine'; amount: number }
  /** +`amount` attack for each defender on the attack. */
  | { kind: 'overpower'; amount: number }
  /** +`amount` attack to every other attack in the city while it lasts. */
  | { kind: 'warDrums'; amount: number }
  /** Raiders take extra time to start moving. */
  | { kind: 'shambling'; ticks: number }
  /** Events on its attack are `amount` (0-1) less likely to be good. */
  | { kind: 'darkPrayers'; amount: number }
  /** +`amount` attack while no defender is on the attack. */
  | { kind: 'savage'; amount: number }

export interface EnemyDef {
  id: string
  name: string
  faction: EnemyFaction
  description: string
  passive: EnemyPassive
  /** The faction's common attacker, rolled whenever no typed enemy is. */
  basic?: boolean
}

export interface TileDef {
  id: string
  name: string
  defense: number
  health: number
  description: string
  passives?: TilePassive[]
  /** The city falls when a tile of this type is destroyed. */
  essential?: boolean
  /** Can be unlocked at most once per campaign. */
  unique?: boolean
}

export interface UnitDef {
  id: string
  name: string
  strength: number
  health: number
  endurance: number
  /** Arrows/bolts supplied at deployment, for this raid only. */
  ammo?: number
  description: string
  passive?: UnitPassive
  /** Can be trained at most once per campaign. */
  unique?: boolean
}

/** Bought in the shop between cities, changes tile and unit definitions for the rest of the campaign. */
export interface UpgradeDef {
  id: string
  name: string
  /** Tile def id that must be owned (default or unlocked) for the upgrade to be offered. */
  buildingId: string
  /** Price in the first cities, raised by `SHOP_PRICE_STEP` every few cities. */
  cost: number
  description: string
  /** Applied to the def of `buildingId`. */
  tile?: (def: TileDef) => TileDef
  /** Applied to unit defs by id, summons included. */
  units?: Record<string, (def: UnitDef) => UnitDef>
  /** Extra garrison picks in every city. */
  garrisonPicks?: number
}

export interface Battlefield {
  seed: number
  wall: boolean
  entry: number
  /** Main street first. Absent on walls and pre-street saves. */
  entries?: number[]
  objective: number
  blocked: number[]
  road: number[]
}

/** One live combatant. Positions are in map cells, slot is the reserved third-cell destination.
 * HP, endurance and breach power use integer shares (see POINT in soldiers.ts). */
export interface Soldier {
  id: string
  cell: number
  slot: number
  x: number
  y: number
  hp: number
  endurance: number
  power: number
  cooldown: number
  target?: string
  ammo?: number
  retreating?: boolean
  route?: readonly number[]
  /** Last street on the planned route while flanking through nearby cells. */
  routeCell?: number
  rerouted?: boolean
  ladderTop?: number
}

export interface Defender {
  cell: number
  /** Original deployment post, retained during pursuit and fallback. */
  home?: number
  soldiers: number
  members?: Soldier[]
  size?: number
  ammo?: number
  retreating: boolean
  /** A half point of rampart protection carried to the next blow. */
  halfHit?: boolean
}

export interface Raider {
  id: number
  cell: number
  /** Remaining street cells, or the destination ladder top on a wall. */
  route?: readonly number[]
  ladderTop?: number
  rerouted?: boolean
  /** Waiting just off the map at the entrance in `cell`. */
  queued?: boolean
  soldiers: number
  members?: Soldier[]
  size?: number
  hp: number
  power: number
}

export interface Ladder {
  top: number
  cell: number
  carrier?: number
  climber?: number
  bearer?: string
  climbing?: string
  droppedSlot?: number
  raised: boolean
}

export interface Raid {
  step: number
  delay: number
  nextId: number
  /** Total attack committed, including raiders already killed or gone. */
  committed: number
  blocked: number
  breachShares?: number
  defenders: Record<string, Defender>
  enemies: Raider[]
  ladders: Ladder[]
  shots: {
    from: number
    to: number
    soldiers: number
    step?: number
    x?: number
    y?: number
    endX?: number
    endY?: number
  }[]
}

export interface Tile {
  id: string
  def: TileDef
  cell: number
  health: number
  bonusDefense: number
  field?: Battlefield
  /** Placed by the city config, cannot be removed during setup. */
  prebuilt?: boolean
  /** Gold stored by `goldHoard` passives. */
  hoard?: number
  /** Ordered to escape while attacked, leaves when the fight ends if it took no damage. */
  escaping?: boolean
  /** Its `finalRally` already triggered in this city. */
  rallied?: boolean
}

export interface PrebuiltTile {
  defId: string
  /** Column and row on the city's grid, see `gridSizeFor`. */
  x: number
  y: number
  /** Starting health, defaults to the def's full health. */
  health?: number
}

export interface CityConfig {
  name: string
  /** Flat strength added to every attack in this city. */
  attackBonus: number
  prebuilt: PrebuiltTile[]
}

export interface CityResult {
  name: string
  days: number
  fallReason: string
}

export interface Unit {
  id: string
  def: UnitDef
  health: number
  endurance: number
}

/** `incoming` attacks wait for orders while the game is paused, `fighting` ones deal damage each tick. */
export type AttackStatus = 'incoming' | 'fighting'

export interface Attack {
  id: string
  tileId: string
  strength: number
  /** How many extra attacks were merged into this one because there were not enough tiles. */
  merged: number
  /** Targets a tile behind the front line, so it hits at reduced strength. */
  deep?: boolean
  status: AttackStatus
  /** Only present on old saves, until converted to a raid. */
  duration?: number
  raid?: Raid
  /** Fight ticks already dealt. */
  elapsed: number
  /** Rolled when the fight starts, applies to every tick of it. */
  event?: GameEvent
  /** Tile damage dealt so far, an escaping tile only gets away if this stays 0. */
  tileDamageDealt: number
  /** Units sent in after the fight started, they fight at reduced strength. */
  rushed?: string[]
  /** Enemy of the city's faction, undefined for plain Raiders (older saves). */
  enemy?: EnemyDef
  /** Attack taken off by `bombard` hits, for the rest of the fight. */
  shelled?: number
}

export type CardTarget = 'tile' | 'unit' | null

export type CardEffect =
  | { kind: 'repairTile'; amount: number }
  | { kind: 'fortifyTile'; amount: number }
  | { kind: 'restUnit'; heal: number }
  /** Adds `count` (default 1) copies of `unit`. */
  | { kind: 'recruitUnit'; unit: UnitDef; count?: number }
  | { kind: 'gainGold'; amount: number }
  | { kind: 'unlockTile'; tile: TileDef }
  | { kind: 'unlockUnit'; unit: UnitDef }

export interface Card {
  id: string
  name: string
  description: string
  target: CardTarget
  effect: CardEffect
  /** Next-city cards are recorded in unlocks and applied when the city falls. */
  nextCity: boolean
}

export type Direction = 'north' | 'east' | 'south' | 'west'

export type EventEffect =
  | { kind: 'ladder' }
  | { kind: 'attackDelta'; amount: number }
  | { kind: 'attackMultiplier'; factor: number }
  | { kind: 'defenseDelta'; amount: number }
  | { kind: 'ignoreDefense' }
  | { kind: 'strengthDelta'; amount: number }

export interface GameEvent {
  id: string
  title: string
  text: string
  good: boolean
  effect: EventEffect
}

export interface TriggeredEvent {
  attackId: string
  event: GameEvent
}

export type BattleEffect =
  /** Added to every attack of the battle. */
  | { kind: 'attackBonus'; amount: number }
  /** Added to every tile's defense (floored at 0). */
  | { kind: 'tileDefense'; amount: number }
  /** Extra attacks every day. */
  | { kind: 'extraAttacks'; amount: number }
  | { kind: 'garrisonPicks'; amount: number }
  /** Gold granted when the defense starts. */
  | { kind: 'gold'; amount: number }
  /** Added to the chance that a per-attack event is good (0.1 = +10%). */
  | { kind: 'goodEventChance'; amount: number }
  | { kind: 'draftSize'; amount: number }
  /** Random units (locked ones included) added when the defense starts. */
  | { kind: 'recruits'; amount: number }
  /** Health every unit loses when the defense starts (never below 1). */
  | { kind: 'unitHealthLoss'; amount: number }
  /** `count` random tiles lose `amount` health when the defense starts (never below 1). */
  | { kind: 'tileDamage'; amount: number; count: number }

export type BattleEffectKind = BattleEffect['kind']

export interface BattleEvent {
  id: string
  title: string
  text: string
  good: boolean
  effect: BattleEffect
}

export interface Notice {
  title: string
  text: string
  keepPaused?: boolean
}

export type Phase = 'setup' | 'battle' | 'draft' | 'cityFallen' | 'campaignOver'

export interface TurnReport {
  day: number
  lines: string[]
}

export interface CampaignProgress {
  /** 0-based index into CITY_CONFIGS. */
  cityIndex: number
  cityResults: CityResult[]
  /** tileDefId -> extra copies added to every city's palette. */
  tileUnlocks: Record<string, number>
  /** Unit def ids added to the garrison pool. */
  unitUnlocks: string[]
  /** Campaign-wide treasury, carried between cities. */
  gold: number
  /** Ids of bought upgrades, see `UPGRADE_DEFS`. */
  upgrades: string[]
}

export interface GameState extends CampaignProgress {
  phase: Phase
  /** 1-based day of the defense, 0 during setup. */
  day: number
  /** Ticks already played in the current day. */
  tick: number
  /** Progress and hospital exclusions within the current city tick. */
  substep: number
  engaged: string[]
  /** Paused by the player or by a new attack. Modals and the draft stop ticks on their own. */
  paused: boolean
  /** Tick speed multiplier. */
  speed: number
  gridSize: number
  attackDirection: Direction
  /** Rolled when the city is created, its typed enemies join the attacks. */
  enemyFaction: EnemyFaction
  nextId: number
  tiles: Tile[]
  /** Remaining count of each tile def that can still be placed during setup. */
  palette: Record<string, number>
  selectedTileDefId: string | null
  pickedUnitDefIds: string[]
  units: Unit[]
  attacks: Attack[]
  /** attackId -> unitIds */
  assignments: Record<string, string[]>
  /** Rolled when the city is created, affect the whole defense of the city. */
  battleEvents: BattleEvent[]
  /** Battle events already shown in the setup modal. */
  battleEventIndex: number
  /** Events of fights that just started, shown one by one. Ticks stop until they are seen. */
  pendingEvents: TriggeredEvent[]
  eventIndex: number
  reports: TurnReport[]
  draft: Card[]
  pendingCard: Card | null
  /** Next-city cards picked in the current city. */
  unlocks: Card[]
  fallReason: string | null
  /** Units that died in the current city. */
  fallenUnits: number
  /** Gold carried away by escaped tiles, added to the treasury when the next city starts. */
  escapedGold: number
  /** Mercenaries hired in the current city, each one raises the next hire's price. */
  mercenariesHired: number
  /** Builds up every spawn tick, an attack hits each time it reaches `ATTACK_CHARGE_THRESHOLD`. */
  attackCharge: number
  /** Messages shown one by one. Ticks stop until they are seen. */
  notices: Notice[]
  /** Upgrade ids offered in the shop after the city falls. */
  shop: string[]
  /** Shop upgrade ids picked by the player, bought when the next city starts. */
  cart: string[]
}
