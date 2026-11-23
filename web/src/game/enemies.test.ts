import { describe, expect, it } from 'vitest'
import { CAMPAIGN_LENGTH } from './data'
import {
  ENEMY_DEFS,
  ENEMY_FACTIONS,
  enemiesOf,
  rollEnemy,
  typedEnemyChance,
  warDrumsFrom,
} from './enemies'
import { createRng } from './rng'
import type { Attack } from './types'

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

  it.each(ENEMY_FACTIONS)('only rolls %s, mixed with plain Raiders', (faction) => {
    const rng = createRng(7)
    const rolls = Array.from({ length: 200 }, () => rollEnemy(faction, 5, rng))
    const typed = rolls.filter((e) => e !== undefined)
    expect(typed.length).toBeGreaterThan(0)
    expect(typed.length).toBeLessThan(rolls.length)
    expect(typed.every((e) => e.faction === faction)).toBe(true)
  })

  it('rolls more typed enemies in later cities', () => {
    const count = (cityIndex: number) => {
      const rng = createRng(3)
      return Array.from({ length: 500 }, () => rollEnemy('orcs', cityIndex, rng)).filter(Boolean)
        .length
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
})
