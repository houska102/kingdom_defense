import type { Direction } from '../types'

// Campaign

export const CAMPAIGN_LENGTH = 10
/** City grid size for each third of the campaign. */
export const GRID_SIZES = [4, 5, 6]
/** Every city is attacked from this side. Set to null to roll a random side per city. */
export const FIXED_ATTACK_DIRECTION: Direction | null = 'north'
export const MIN_GARRISON_PICKS = 3
/** Share of the garrison pool that can be picked for a city. */
export const GARRISON_PICK_RATIO = 3 / 5

// Time

/** Real time of one tick at 1x speed. */
export const TICK_MS = 1000
export const SPEEDS = [1, 2, 4]
/** Ticks in a day. Each day ends with income, upkeep and the card draft. */
export const DAY_TICKS = 20
/** Ticks a fight lasts once it starts. */
export const ATTACK_TICKS = 4
/** Idle units regain 1 endurance every this many ticks. */
export const ENDURANCE_REGEN_TICKS = 5
/** Endurance every defender regains when its fight ends, before passives. */
export const FIGHT_ENDURANCE_REGEN = 0

// Attacks

/** Attacks on day 0, one more every `ATTACK_COUNT_DAYS` days. */
export const BASE_ATTACK_COUNT = 2
export const ATTACK_COUNT_DAYS = 2
/** After this day every day adds one attack on top of the grid cap. */
export const ESCALATION_DAY = 10
/** A day sees this many times `attackCount` attacks. */
export const ATTACKS_PER_DAY_FACTOR = 1.5
/** Every spawn tick adds a roll to the attack charge, an attack hits each time it reaches this. */
export const ATTACK_CHARGE_THRESHOLD = 1000
/** Width of the charge roll on day 1, centred on the day's average charge per tick. */
export const ATTACK_ROLL_SPREAD = 100
/** The charge roll gets this much wider every day. */
export const ATTACK_ROLL_SPREAD_PER_DAY = 50
/** Strength of an attack on day 0, growing by `ATTACK_STRENGTH_PER_DAY`, rolled within ±`ATTACK_STRENGTH_SPREAD`. */
export const BASE_ATTACK_STRENGTH = 3
export const ATTACK_STRENGTH_PER_DAY = 1.5
export const ATTACK_STRENGTH_SPREAD = 1
/** Attacks on tiles behind the front line (rank > 0) hit at this fraction of their strength. */
export const DEEP_ATTACK_FACTOR = 0.5
/** Units rushed into a running fight count with this fraction of their strength (rounded up). */
export const RUSH_STRENGTH_FACTOR = 0.5
/** Chance that an attack in the first city is a typed enemy, growing by the per-city step. */
export const TYPED_ENEMY_BASE_CHANCE = 0.2
export const TYPED_ENEMY_CHANCE_PER_CITY = 0.05

// Events

/** Chance that a fight rolls an event when it starts. */
export const EVENT_CHANCE = 0.2
export const GOOD_EVENT_CHANCE = 0.7
export const MIN_BATTLE_EVENTS = 2
export const MAX_BATTLE_EVENTS = 3
export const GOOD_BATTLE_EVENT_CHANCE = 0.5
/** Gold to buy off a bad omen before the defense starts. */
export const PREVENT_BATTLE_EVENT_COST = 4

// Cards

export const DRAFT_SIZE = 3
export const REPAIR_AMOUNT = 4
export const FORTIFY_AMOUNT = 1
export const REST_HEAL = 1
export const TRIBUTE_MIN = 1
export const TRIBUTE_MAX = 3

// Shop

/** Upgrades offered in the shop after a city falls. */
export const SHOP_SIZE = 6
/** Most upgrades that can be bought in one shop. */
export const SHOP_PICKS = 3
/** Upgrade prices rise by this much every `SHOP_PRICE_CITIES` cities. */
export const SHOP_PRICE_STEP = 2
export const SHOP_PRICE_CITIES = 3
