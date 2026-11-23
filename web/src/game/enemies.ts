import type { StrengthContext } from './combat'
import type { Rng } from './rng'
import type { Attack, EnemyDef, EnemyFaction, EnemyPassive, Unit } from './types'

export const ENEMY_FACTIONS: EnemyFaction[] = ['undead', 'demons', 'orcs']

export const FACTION_NAMES: Record<EnemyFaction, string> = {
  undead: 'Undead',
  demons: 'Demons',
  orcs: 'Orcs',
}

/** Shown for attacks without a typed enemy. */
export const RAIDERS_NAME = 'Raiders'

/** Chance that an attack in the first city is a typed enemy, growing by the per-city step. */
export const TYPED_ENEMY_BASE_CHANCE = 0.2
export const TYPED_ENEMY_CHANCE_PER_CITY = 0.05

export const ENEMY_DEFS: EnemyDef[] = [
  {
    id: 'skeletons',
    name: 'Skeletons',
    faction: 'undead',
    passive: { kind: 'ignoreUnitReduction' },
    description: 'Hollow Bones: arrows pass right through, unit attack reduction does nothing.',
  },
  {
    id: 'ghouls',
    name: 'Ghouls',
    faction: 'undead',
    passive: { kind: 'ravenous', factor: 2 },
    description: 'Ravenous: defenders lose 2 endurance or health for each point of attack they absorb.',
  },
  {
    id: 'wraiths',
    name: 'Wraiths',
    faction: 'undead',
    passive: { kind: 'incorporeal' },
    description: 'Incorporeal: they drift through stone, tile defense is ignored.',
  },
  {
    id: 'necromancer',
    name: 'Necromancer',
    faction: 'undead',
    passive: { kind: 'raiseDead', amount: 1 },
    description: 'Raise Dead: +1 attack for each unit that died in this city.',
  },
  {
    id: 'imps',
    name: 'Imps',
    faction: 'demons',
    passive: { kind: 'torment' },
    description: 'Torment: defenders regain no endurance when the fight ends.',
  },
  {
    id: 'hellhounds',
    name: 'Hellhounds',
    faction: 'demons',
    passive: { kind: 'packHunter', amount: 3 },
    description: 'Pack Hunters: +3 attack when the tile is exposed from more than one side.',
  },
  {
    id: 'hellfireFiends',
    name: 'Hellfire Fiends',
    faction: 'demons',
    passive: { kind: 'hellfire', amount: 1 },
    description: 'Hellfire: if the tile takes damage, adjacent tiles take 1 damage when the fight ends.',
  },
  {
    id: 'pitFiend',
    name: 'Pit Fiend',
    faction: 'demons',
    passive: { kind: 'dread', amount: 1 },
    description: 'Dread: each defender has -1 strength.',
  },
  {
    id: 'goblinLooters',
    name: 'Goblin Looters',
    faction: 'orcs',
    passive: { kind: 'plunder', amount: 1 },
    description: 'Plunder: if the tile takes damage, they steal 1 gold when the fight ends.',
  },
  {
    id: 'goblinSappers',
    name: 'Goblin Sappers',
    faction: 'orcs',
    passive: { kind: 'undermine', amount: 1 },
    description: 'Undermine: if the tile takes damage, it loses 1 defense for good.',
  },
  {
    id: 'trolls',
    name: 'Trolls',
    faction: 'orcs',
    passive: { kind: 'overpower', amount: 1 },
    description: 'Overpower: +1 attack for each defender on the attack.',
  },
  {
    id: 'orcWarchief',
    name: 'Orc Warchief',
    faction: 'orcs',
    passive: { kind: 'warDrums', amount: 1 },
    description: 'War Drums: +1 attack to every other attack in the city while it lasts.',
  },
]

export const enemiesOf = (faction: EnemyFaction) => ENEMY_DEFS.filter((e) => e.faction === faction)

/** Share of attacks that are typed enemies in the city at `cityIndex`. */
export function typedEnemyChance(cityIndex: number): number {
  return Math.min(1, TYPED_ENEMY_BASE_CHANCE + TYPED_ENEMY_CHANCE_PER_CITY * cityIndex)
}

/** A random typed enemy of `faction`, or undefined for plain Raiders. */
export function rollEnemy(faction: EnemyFaction, cityIndex: number, rng: Rng): EnemyDef | undefined {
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
