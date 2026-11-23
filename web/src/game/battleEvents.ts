import {
  BATTLE_EVENT_DEFS,
  GOOD_BATTLE_EVENT_CHANCE,
  MAX_BATTLE_EVENTS,
  MIN_BATTLE_EVENTS,
} from './data'
import type { Rng } from './rng'
import type { BattleEffect, BattleEffectKind, BattleEvent } from './types'

const GOOD_BATTLE_EVENTS = BATTLE_EVENT_DEFS.filter((e) => e.good)
const BAD_BATTLE_EVENTS = BATTLE_EVENT_DEFS.filter((e) => !e.good)

/** Rolls 2-3 distinct events, never two with the same effect kind. */
export function rollBattleEvents(rng: Rng, goodChance = GOOD_BATTLE_EVENT_CHANCE): BattleEvent[] {
  const count = rng.int(MIN_BATTLE_EVENTS, MAX_BATTLE_EVENTS)
  const events: BattleEvent[] = []
  for (let i = 0; i < count; i++) {
    const usedKinds = new Set(events.map((e) => e.effect.kind))
    const available = (pool: BattleEvent[]) => pool.filter((e) => !usedKinds.has(e.effect.kind))
    const preferred = available(rng.next() < goodChance ? GOOD_BATTLE_EVENTS : BAD_BATTLE_EVENTS)
    const pool = preferred.length > 0 ? preferred : available(BATTLE_EVENT_DEFS)
    if (pool.length === 0) break
    events.push(rng.pick(pool))
  }
  return events
}

/** Sum of `amount` across events of `kind`. */
export function battleTotal(events: BattleEvent[], kind: BattleEffectKind): number {
  return events
    .map((e) => e.effect)
    .filter((effect) => effect.kind === kind)
    .reduce((sum, effect) => sum + effect.amount, 0)
}

const signed = (n: number) => `${n > 0 ? '+' : ''}${n}`

/** Short human-readable summary of a battle event, e.g. "Every attack +1". */
export function describeBattleEffect(effect: BattleEffect): string {
  switch (effect.kind) {
    case 'attackBonus':
      return `Every attack ${signed(effect.amount)}`
    case 'tileDefense':
      return `Every tile ${signed(effect.amount)} defense`
    case 'extraAttacks':
      return `${signed(effect.amount)} attack each day`
    case 'garrisonPicks':
      return `${signed(effect.amount)} garrison pick`
    case 'gold':
      return `${signed(effect.amount)} gold when the defense starts`
    case 'goodEventChance':
      return `Good event chance ${signed(Math.round(effect.amount * 100))}%`
    case 'draftSize':
      return `${signed(effect.amount)} card in every pick`
    case 'recruits':
      return `${signed(effect.amount)} random unit when the defense starts`
    case 'unitHealthLoss':
      return `Every unit starts with -${effect.amount} HP`
    case 'tileDamage':
      return `${effect.count} random tiles start with -${effect.amount} HP`
  }
}
