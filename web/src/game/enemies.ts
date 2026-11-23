import type { StrengthContext } from './combat'
import { ENEMY_DEFS, TYPED_ENEMY_BASE_CHANCE, TYPED_ENEMY_CHANCE_PER_CITY } from './data'
import type { Rng } from './rng'
import type { Attack, EnemyDef, EnemyFaction, EnemyPassive, Unit } from './types'

export const enemiesOf = (faction: EnemyFaction) => ENEMY_DEFS.filter((e) => e.faction === faction)

/** Share of attacks that are typed enemies in the city at `cityIndex`. */
export function typedEnemyChance(cityIndex: number): number {
  return Math.min(1, TYPED_ENEMY_BASE_CHANCE + TYPED_ENEMY_CHANCE_PER_CITY * cityIndex)
}

/** A random typed enemy of `faction`, or undefined for plain Raiders. */
export function rollEnemy(
  faction: EnemyFaction,
  cityIndex: number,
  rng: Rng,
): EnemyDef | undefined {
  if (rng.next() >= typedEnemyChance(cityIndex)) return undefined
  return rng.pick(enemiesOf(faction))
}

/** The attack's enemy passive if it is of `kind`. */
export function enemyPassive<K extends EnemyPassive['kind']>(
  attack: Pick<Attack, 'enemy'>,
  kind: K,
): Extract<EnemyPassive, { kind: K }> | undefined {
  const passive = attack.enemy?.passive
  return passive?.kind === kind ? (passive as Extract<EnemyPassive, { kind: K }>) : undefined
}

/** Endurance or health a defender loses per point of attack it absorbs. */
export const absorbCost = (attack: Pick<Attack, 'enemy'>) =>
  enemyPassive(attack, 'ravenous')?.factor ?? 1

/** War Drums of every attack except the one with `attackId`. */
export function warDrumsFrom(attacks: Attack[], attackId: string): number {
  return attacks
    .filter((a) => a.id !== attackId)
    .reduce((sum, a) => sum + (enemyPassive(a, 'warDrums')?.amount ?? 0), 0)
}

/** Attack added by the enemy's passive and the War Drums of other attacks. */
export function enemyAttackBonus(attack: Attack, units: Unit[], ctx: StrengthContext): number {
  const drums = ctx.warDrums ?? 0
  const passive = attack.enemy?.passive
  switch (passive?.kind) {
    case 'raiseDead':
      return drums + passive.amount * ctx.fallenUnits
    case 'packHunter':
      return drums + (ctx.exposedSides > 1 ? passive.amount : 0)
    case 'overpower':
      return drums + passive.amount * units.length
    default:
      return drums
  }
}

/** Short label for an enemy passive, e.g. "Tile defense ignored". */
export function describeEnemyPassive(passive: EnemyPassive): string {
  switch (passive.kind) {
    case 'ignoreUnitReduction':
      return 'Unit attack reduction ignored'
    case 'ravenous':
      return `Defenders lose ${passive.factor}x endurance/health per point absorbed`
    case 'incorporeal':
      return 'Tile defense ignored'
    case 'raiseDead':
      return `+${passive.amount} attack per unit fallen this city`
    case 'torment':
      return 'Defenders regain no endurance after the fight'
    case 'packHunter':
      return `+${passive.amount} attack on tiles exposed from 2+ sides`
    case 'hellfire':
      return `Adjacent tiles take ${passive.amount} damage if the tile is hit`
    case 'dread':
      return `Defender strength -${passive.amount} each`
    case 'plunder':
      return `Steals ${passive.amount} gold if the tile is hit`
    case 'undermine':
      return `Tile loses ${passive.amount} defense for good if hit`
    case 'overpower':
      return `+${passive.amount} attack per defender`
    case 'warDrums':
      return `+${passive.amount} attack to every other attack`
  }
}
