import { attackCount } from './attacks'
import { splitAbsorbed } from './combat'
import {
  ATTACK_CHARGE_THRESHOLD,
  ATTACK_ROLL_SPREAD,
  ATTACK_ROLL_SPREAD_PER_DAY,
  ATTACKS_PER_DAY_FACTOR,
  DAY_TICKS,
} from './data'
import type { Rng } from './rng'
import type { Unit } from './types'

/** Ticks played in the current city, counted from the start of day 1. */
export function cityTick(day: number, tick: number): number {
  return (day - 1) * DAY_TICKS + tick
}

/** Ticks left until something that triggers every `every` city ticks triggers again. */
export function ticksUntil(every: number, day: number, tick: number): number {
  return every - (cityTick(day, tick) % every)
}

/** Expected attacks per tick on `day`, spread so a whole day sees its share of attacks. */
export function spawnRate(day: number, gridSize: number, extraAttacks = 0): number {
  return (attackCount(day, gridSize) * ATTACKS_PER_DAY_FACTOR + extraAttacks) / DAY_TICKS
}

/** Width of the charge roll on `day`, growing every day. */
export const attackRollSpread = (day: number) =>
  ATTACK_ROLL_SPREAD + Math.max(0, day - 1) * ATTACK_ROLL_SPREAD_PER_DAY

/**
 * Lowest and highest charge a spawn tick can roll on `day`, centred on the day's average.
 * Narrowed when the low end would drop below 0, so the average stays the same.
 */
export function attackChargeRange(
  day: number,
  gridSize: number,
  extraAttacks = 0,
): [number, number] {
  const mean = Math.max(0, spawnRate(day, gridSize, extraAttacks) * ATTACK_CHARGE_THRESHOLD)
  const half = Math.min(attackRollSpread(day) / 2, mean)
  return [Math.round(mean - half), Math.round(mean + half)]
}

/** Charge added to the next attack this tick. */
export function rollAttackCharge(
  day: number,
  gridSize: number,
  extraAttacks: number,
  rng: Rng,
): number {
  const [min, max] = attackChargeRange(day, gridSize, extraAttacks)
  return rng.int(min, max)
}

/** Share of `total` dealt on fight tick `elapsed` (0-based). The shares of all ticks sum to `total`. */
export function tickPortion(total: number, elapsed: number, duration: number): number {
  return Math.floor((total * (elapsed + 1)) / duration) - Math.floor((total * elapsed) / duration)
}

/** Part of `total` still to be dealt after `elapsed` fight ticks. */
export function remainingPortion(total: number, elapsed: number, duration: number): number {
  return total - Math.floor((total * Math.min(elapsed, duration)) / duration)
}

/**
 * Deals absorbed damage to a unit, endurance first, then health, at `cost` per point.
 * Returns what it lost.
 */
export function applyAbsorbed(unit: Unit, amount: number, cost = 1) {
  const { enduranceLoss, healthLoss } = splitAbsorbed(amount, unit, cost)
  unit.endurance -= enduranceLoss
  unit.health -= healthLoss
  return { enduranceLoss, healthLoss }
}
