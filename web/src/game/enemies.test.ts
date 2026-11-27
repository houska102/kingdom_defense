import { describe, expect, it } from 'vitest'
import { CAMPAIGN_LENGTH, ENEMY_DEFS, ENEMY_FACTIONS } from './data'
import {
  absorbCost,
  basicEnemyOf,
  enemiesOf,
  enemyAttackBonus,
  enemyFightTicks,
  rollEnemy,
  typedEnemyChance,
  warDrumsFrom,
} from './enemies'
import { createRng } from './rng'
import type { Attack, Unit } from './types'

const attack = (id: string, enemyId?: string): Attack => ({
  id,
  tileId: `tile-${id}`,
  strength: 5,
  merged: 0,
  status: 'fighting',
  duration: 4,
  elapsed: 0,
  tileDamageDealt: 0,
  enemy: ENEMY_DEFS.find((e) => e.id === enemyId),
})

describe('typedEnemyChance', () => {
  it('rises from 20% in the first city to 65% in the last', () => {
    expect(typedEnemyChance(0)).toBeCloseTo(0.2)
    expect(typedEnemyChance(CAMPAIGN_LENGTH - 1)).toBeCloseTo(0.65)
    for (let i = 1; i < CAMPAIGN_LENGTH; i++) {
      expect(typedEnemyChance(i)).toBeGreaterThan(typedEnemyChance(i - 1))
    }
  })
})

describe('rollEnemy', () => {
  it('gives every faction four enemy types', () => {
    for (const faction of ENEMY_FACTIONS) expect(enemiesOf(faction)).toHaveLength(4)
  })

  it('gives every faction one basic unit', () => {
    for (const faction of ENEMY_FACTIONS) {
      expect(basicEnemyOf(faction).faction).toBe(faction)
      expect(enemiesOf(faction)).not.toContain(basicEnemyOf(faction))
    }
  })

  it.each(ENEMY_FACTIONS)('only rolls %s, mixed with its basic unit', (faction) => {
    const rng = createRng(7)
    const rolls = Array.from({ length: 200 }, () => rollEnemy(faction, 5, rng))
    const typed = rolls.filter((e) => !e.basic)
    expect(typed.length).toBeGreaterThan(0)
    expect(typed.length).toBeLessThan(rolls.length)
    expect(rolls.every((e) => e.faction === faction)).toBe(true)
  })

  it('rolls more typed enemies in later cities', () => {
    const count = (cityIndex: number) => {
      const rng = createRng(3)
      return Array.from({ length: 500 }, () => rollEnemy('orcs', cityIndex, rng)).filter(
        (e) => !e.basic,
      ).length
    }
    expect(count(CAMPAIGN_LENGTH - 1)).toBeGreaterThan(count(0))
  })
})

describe('warDrumsFrom', () => {
  it('sums the war drums of every other attack', () => {
    const attacks = [attack('a', 'orcWarchief'), attack('b', 'orcWarchief'), attack('c', 'trolls')]
    expect(warDrumsFrom(attacks, 'a')).toBe(1)
    expect(warDrumsFrom(attacks, 'c')).toBe(2)
    expect(warDrumsFrom([attack('d')], 'x')).toBe(0)
  })

  it('counts a warchief whose attack is still incoming', () => {
    const incoming: Attack = { ...attack('a', 'orcWarchief'), status: 'incoming' }
    expect(warDrumsFrom([incoming, attack('b')], 'b')).toBe(1)
  })
})

describe('enemyAttackBonus', () => {
  const units = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `u${i}` }) as Unit)
  const ctx = { exposedSides: 1, fallenUnits: 0 }

  it('gives plain raiders nothing but the war drums of others', () => {
    expect(enemyAttackBonus(attack('a'), units(3), ctx)).toBe(0)
    expect(enemyAttackBonus(attack('a'), units(3), { ...ctx, warDrums: 2 })).toBe(2)
  })

  it('grows with fallen units for the necromancer', () => {
    expect(enemyAttackBonus(attack('a', 'necromancer'), [], { ...ctx, fallenUnits: 3 })).toBe(3)
  })

  it('adds the pack bonus for hellhounds only when exposed from more than one side', () => {
    const hounds = attack('a', 'hellhounds')
    expect(enemyAttackBonus(hounds, [], ctx)).toBe(0)
    expect(enemyAttackBonus(hounds, [], { ...ctx, exposedSides: 2 })).toBe(3)
  })

  it('grows with every defender for trolls, on top of war drums', () => {
    expect(enemyAttackBonus(attack('a', 'trolls'), units(4), { ...ctx, warDrums: 1 })).toBe(5)
  })

  it('adds the savage bonus for orc grunts only while undefended', () => {
    const grunts = attack('a', 'orcGrunts')
    expect(enemyAttackBonus(grunts, [], ctx)).toBe(1)
    expect(enemyAttackBonus(grunts, units(1), ctx)).toBe(0)
  })
})

describe('enemyFightTicks', () => {
  it('makes zombie fights 1 tick longer', () => {
    expect(enemyFightTicks(attack('a', 'zombies').enemy)).toBe(1)
    expect(enemyFightTicks(attack('a', 'trolls').enemy)).toBe(0)
    expect(enemyFightTicks(undefined)).toBe(0)
  })
})

describe('absorbCost', () => {
  it('doubles what defenders lose against ravenous ghouls', () => {
    expect(absorbCost(attack('a', 'ghouls'))).toBe(2)
    expect(absorbCost(attack('a', 'trolls'))).toBe(1)
    expect(absorbCost(attack('a'))).toBe(1)
  })
})
