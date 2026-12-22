import type { CombatModifiers } from './combat'
import { EVENT_CHANCE, EVENT_DEFS, GOOD_EVENT_CHANCE } from './data'
import { enemyPassive } from './enemies'
import { passiveTotal } from './entities'
import type { Rng } from './rng'
import type { Attack, GameEvent, Tile, TriggeredEvent, Unit } from './types'

/** Chance that a triggered event is good, raised by `goodEventBonus` passives of standing tiles. */
export function goodEventChance(tiles: Tile[]): number {
  return Math.min(1, GOOD_EVENT_CHANCE + passiveTotal(tiles, 'goodEventBonus'))
}

/** Good event chance added by `inspiring` passives of the units defending an attack. */
export function inspiringBonus(units: Unit[]): number {
  return units.reduce(
    (sum, u) => sum + (u.def.passive?.kind === 'inspiring' ? u.def.passive.amount : 0),
    0,
  )
}

/** Good event chance of one attack: `base`, its defenders' Inspiring and its enemy's Dark Prayers. */
export function attackGoodChance(base: number, attack: Attack, units: Unit[]): number {
  const darkPrayers = enemyPassive(attack, 'darkPrayers')?.amount ?? 0
  return Math.min(1, Math.max(0, base + inspiringBonus(units) - darkPrayers))
}

const GOOD_EVENTS = EVENT_DEFS.filter((e) => e.good)
const BAD_EVENTS = EVENT_DEFS.filter((e) => !e.good)
const OPEN_GROUND_EVENTS = BAD_EVENTS.filter((e) => e.effect.kind !== 'ladder')

/**
 * Each attack has `chance` to trigger an event, which is good with probability `goodChance`.
 * `goodChance` can be a function to give each attack its own chance.
 */
export function rollEvents(
  attacks: Attack[],
  rng: Rng,
  chance = EVENT_CHANCE,
  goodChance: number | ((attack: Attack) => number) = GOOD_EVENT_CHANCE,
): TriggeredEvent[] {
  return attacks.flatMap((attack) => {
    if (rng.next() >= chance) return []
    const good = typeof goodChance === 'function' ? goodChance(attack) : goodChance
    const pool =
      rng.next() < good
        ? GOOD_EVENTS
        : attack.raid?.ladders.length
          ? BAD_EVENTS
          : OPEN_GROUND_EVENTS
    return [{ attackId: attack.id, event: rng.pick(pool) }]
  })
}

export interface EventOutcome {
  attack: Attack
  mods: CombatModifiers
}

/** Returns the attack with its strength adjusted by the event and the modifiers for combat. */
export function eventModifiers(event: GameEvent, attack: Attack): EventOutcome {
  const effect = event.effect
  switch (effect.kind) {
    case 'ladder':
      return { attack, mods: {} }
    case 'attackDelta':
      return {
        attack: { ...attack, strength: Math.max(0, attack.strength + effect.amount) },
        mods: {},
      }
    case 'attackMultiplier': {
      const scaled = attack.strength * effect.factor
      const strength = effect.factor >= 1 ? Math.ceil(scaled) : Math.floor(scaled)
      return { attack: { ...attack, strength }, mods: {} }
    }
    case 'defenseDelta':
      return { attack, mods: { defenseBonus: effect.amount } }
    case 'ignoreDefense':
      return { attack, mods: { ignoreDefense: true } }
    case 'strengthDelta':
      return { attack, mods: { strengthBonus: effect.amount } }
  }
}

/** Short human-readable summary of what an event does, e.g. "Attack +3". */
export function describeEffect(event: GameEvent): string {
  const effect = event.effect
  switch (effect.kind) {
    case 'ladder':
      return 'One extra assault ladder'
    case 'attackDelta':
      return `Attack ${effect.amount > 0 ? '+' : ''}${effect.amount}`
    case 'attackMultiplier':
      return effect.factor >= 1 ? `Attack x${effect.factor}` : 'Attack halved'
    case 'defenseDelta':
      return `Tile defense ${effect.amount > 0 ? '+' : ''}${effect.amount}`
    case 'ignoreDefense':
      return 'Tile defense ignored'
    case 'strengthDelta':
      return `Defender strength ${effect.amount > 0 ? '+' : ''}${effect.amount} each`
  }
}
