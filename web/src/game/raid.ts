import {
  canShoot,
  distance,
  distances,
  neighbors,
  PARAPET,
  protectedByWall,
  row,
  squadSize,
  WIDTH,
} from './battlefield'
import { unitStrength, type StrengthContext } from './combat'
import { RUSH_STRENGTH_FACTOR } from './data'
import { absorbCost, enemyAttackBonus, enemyPassive } from './enemies'
import { tileDefense } from './entities'
import { eventModifiers } from './events'
import { admitQueues, guardStep, streetAdvance, streetFallback } from './streetCombat'
import { applyAbsorbed } from './ticks'
import type { Attack, Battlefield, Defender, Ladder, Raid, Raider, Tile, Unit } from './types'

export const STEPS_PER_TICK = 2

export interface RaidContext extends StrengthContext {
  cityReduction: number
  delay: number
}

export function raidRules(attack: Attack, tile: Tile, units: Unit[], ctx: RaidContext) {
  const outcome = attack.event ? eventModifiers(attack.event, attack) : { attack, mods: {} }
  const incoming = outcome.attack.strength + enemyAttackBonus(attack, units, ctx)
  const reduction = Math.min(incoming, ctx.cityReduction + (attack.shelled ?? 0))
  const defense =
    outcome.mods.ignoreDefense || enemyPassive(attack, 'incorporeal')
      ? 0
      : Math.max(0, tileDefense(tile) + (outcome.mods.defenseBonus ?? 0))
  return {
    incoming,
    reduction,
    defense,
    power: incoming - reduction,
    bonus: (outcome.mods.strengthBonus ?? 0) - (enemyPassive(attack, 'dread')?.amount ?? 0),
    extraLadder: attack.event?.effect.kind === 'ladder',
  }
}

type Rules = ReturnType<typeof raidRules>

export function createRaid(delay: number): Raid {
  return {
    step: 0,
    nextId: 1,
    delay,
    committed: 0,
    blocked: 0,
    enemies: [],
    defenders: {},
    ladders: [],
    shots: [],
  }
}

export function copyRaid(raid: Raid): Raid {
  return {
    ...raid,
    enemies: raid.enemies.map((e) => ({ ...e })),
    ladders: raid.ladders.map((l) => ({ ...l })),
    defenders: Object.fromEntries(Object.entries(raid.defenders).map(([id, d]) => [id, { ...d }])),
    shots: [],
  }
}

/** One formation shares HP, strength and a cell. Endurance damage costs no soldiers. */
function survivors(soldiers: number, before: number, after: number) {
  return after <= 0 ? 0 : Math.ceil((soldiers * after) / before)
}

/** Keep ranks bounded even on a late-game merge. Larger parties field tougher squads. */
export function muster(raid: Raid, field: Battlefield, rules: Rules) {
  const { enemies, ladders } = raid
  const ladderCount = field.wall
    ? Math.min(rules.power, (rules.power >= 5 ? 2 : 1) + Number(rules.extraLadder))
    : 0
  if (rules.power === raid.committed && (raid.step || ladderCount === ladders.length)) return
  if (!raid.step) {
    enemies.length = ladders.length = raid.committed = 0
    raid.nextId = 1
  }
  let change = rules.power - raid.committed
  raid.committed = rules.power
  for (let i = enemies.length - 1; i >= 0 && change < 0; i--) {
    const enemy = enemies[i]
    const lost = Math.min(-change, enemy.power)
    enemy.power -= lost
    const before = enemy.hp
    enemy.hp = Math.min(enemy.hp, enemy.power * 3)
    enemy.soldiers = survivors(enemy.soldiers, before, enemy.hp)
    if (!enemy.power) enemies.pop()
    change += lost
  }
  const columns = Array.from({ length: WIDTH }, (_, i) => i).sort(
    (a, b) => Math.abs(a - field.entry) - Math.abs(b - field.entry),
  )
  const entries = field.entries
  const free = entries
    ? columns.map((_, i) => entries[(raid.nextId - 1 + i) % entries.length])
    : columns.filter((cell) => !enemies.some((e) => e.cell === cell))
  let count = Math.min(free.length, WIDTH - enemies.length, change)
  for (const cell of free) {
    if (count <= 0) break
    const power = Math.ceil(change / count--)
    const id = raid.nextId++
    enemies.push({
      id,
      cell,
      queued: entries ? true : undefined,
      soldiers: squadSize(id, field.seed),
      power,
      hp: power * 3,
    })
    change -= power
  }
  if (change > 0) {
    const rear = enemies[enemies.length - 1]
    rear.power += change
    rear.hp += 3 * change
  }
  if (entries) admitQueues(enemies, new Set(Object.values(raid.defenders).map((d) => d.cell)))
  if (!field.wall) return
  if (raid.step) {
    recoverLadders(raid)
    return
  }
  const sites = [field.entry, field.entry < 6 ? 9 : 2, field.entry < 6 ? 0 : 11]
  for (let i = ladders.length; i < Math.min(ladderCount, enemies.length); i++) {
    const carrier = enemies[i]
    ladders.push({
      top: PARAPET * WIDTH + sites[i],
      cell: carrier.cell,
      carrier: carrier.id,
      raised: false,
    })
  }
}

type Fighter = { unit: Unit; post: Defender }

function nearest<T>(items: T[], score: (item: T) => number) {
  let best: T | undefined
  let cost = Infinity
  for (const item of items) {
    const next = score(item)
    if (next < cost) {
      best = item
      cost = next
    }
  }
  return best
}

function move(field: Battlefield, from: number, goal: number, occupied?: Set<number>) {
  const costs = distances(field, goal)
  const options = neighbors(from).filter((c) => costs[c] < costs[from] && !occupied?.has(c))
  const direct = nearest(options, (c) => costs[c] * 2 - Number(field.road.includes(c)))
  if (direct !== undefined) return direct
  if (!occupied || occupied.has(goal) || from === goal) return from
  // A fresh ally can be directly between an exhausted fighter and its retreat cell.
  const queue = [{ cell: from, first: from }]
  const seen = new Set(occupied).add(from)
  for (const { cell, first } of queue) {
    for (const next of neighbors(cell)) {
      if (seen.has(next) || costs[next] === 999) continue
      if (next === goal) return first
      seen.add(next)
      queue.push({ cell: next, first: cell === from ? next : first })
    }
  }
  return from
}

/** Recover a dropped ladder from the exact cell where its carrier fell. */
function recoverLadders(raid: Raid) {
  const live = new Set(raid.enemies.map((e) => e.id))
  for (const ladder of raid.ladders) {
    if (ladder.climber && !live.has(ladder.climber)) delete ladder.climber
    if (ladder.raised || (ladder.carrier && live.has(ladder.carrier))) continue
    const candidates = raid.enemies.filter(
      (e) =>
        row(e.cell) < PARAPET &&
        !raid.ladders.some((l) => l.carrier === e.id || l.climber === e.id),
    )
    ladder.carrier = nearest(candidates, (e) => distance(e.cell, ladder.cell))?.id
  }
}

function wallStep(field: Battlefield, raid: Raid, enemy: Raider) {
  const carried = raid.ladders.find((l) => l.carrier === enemy.id)
  if (carried) {
    const base = carried.top - WIDTH
    if (enemy.cell !== carried.cell) {
      enemy.cell = move(field, enemy.cell, carried.cell)
    } else if (enemy.cell !== base) {
      carried.cell = enemy.cell = move(field, enemy.cell, base)
    } else {
      carried.raised = true
      delete carried.carrier
    }
    return
  }
  const climbing = raid.ladders.find((l) => l.climber === enemy.id)
  if (climbing) {
    enemy.cell = climbing.top
    delete climbing.climber
    return
  }
  const ladder = nearest(
    raid.ladders,
    (l) => distance(enemy.cell, l.top - WIDTH) + (l.raised ? 0 : 2),
  )
  if (!ladder) return
  const base = ladder.top - WIDTH
  if (enemy.cell !== base) enemy.cell = move(field, enemy.cell, base)
  else if (ladder.raised && !ladder.climber && !raid.enemies.some((e) => e.cell === ladder.top))
    ladder.climber = enemy.id
}

function inReach(field: Battlefield, ladders: Ladder[], enemy: Raider, cell: number) {
  if (field.wall && row(enemy.cell) < PARAPET) {
    return ladders.some((l) => l.climber === enemy.id && l.top === cell)
  }
  return distance(enemy.cell, cell) <= 1
}

function hit(fighter: Fighter, field: Battlefield, cost: number) {
  const { unit, post } = fighter
  if (protectedByWall(field, post.cell)) {
    const halves = cost + Number(!!post.halfHit)
    post.halfHit = halves % 2 === 1
    cost = Math.floor(halves / 2)
  }
  const before = unit.health
  applyAbsorbed(unit, cost)
  post.soldiers = survivors(post.soldiers, before, unit.health)
}

function retreat(field: Battlefield, fighters: Fighter[], occupied: Set<number>) {
  const fresh = fighters.filter((f) => f.unit.health > 0 && f.unit.endurance > 0)
  for (const { unit, post } of fighters) {
    post.retreating = !unit.endurance && fresh.length > 0
    if (!post.retreating) continue
    if (field.entries) {
      streetFallback(
        field,
        post,
        fresh.map((f) => f.post),
        occupied,
      )
      continue
    }
    const cover = nearest(fresh, (f) => distance(post.cell, f.post.cell))!
    const back = Math.min(8, row(cover.post.cell) + 1)
    const spots = Array.from({ length: WIDTH }, (_, x) => back * WIDTH + x).filter(
      (c) =>
        (field.wall || c !== field.objective) &&
        !field.blocked.includes(c) &&
        (!occupied.has(c) || c === post.cell),
    )
    const goal = nearest(spots, (c) => distance(c, cover.post.cell))
    if (goal === undefined) continue
    occupied.delete(post.cell)
    post.cell = move(field, post.cell, goal, occupied)
    occupied.add(post.cell)
  }
}

/** Exactly the same two movement/combat steps drive live ticks and forecasts. */
export function advanceRaid(attack: Attack, tile: Tile, units: Unit[], ctx: RaidContext) {
  const field = tile.field!
  const raid = attack.raid!
  const rules = raidRules(attack, tile, units, ctx)
  muster(raid, field, rules)
  raid.shots = []
  const hits = new Map<string, number>()
  let stopped = 0
  for (let step = 0; step < STEPS_PER_TICK && raid.enemies.length && tile.health; step++) {
    const waiting = raid.step++ < raid.delay * STEPS_PER_TICK
    const living = units.filter((u) => u.health > 0)
    const fighters = living.map((unit) => ({ unit, post: raid.defenders[unit.id] }))
    const occupied = new Set(fighters.map((f) => f.post.cell))
    if (!field.wall) occupied.add(field.objective)
    if (field.entries) {
      for (const enemy of raid.enemies) occupied.add(enemy.cell)
      for (const entry of field.entries) occupied.add(entry)
    }
    retreat(field, fighters, occupied)
    const active = fighters.filter((f) => !f.post.retreating)
    const retaliation = new Map<number, Fighter>()
    for (const fighter of active) {
      const { unit, post } = fighter
      if (post.ammo && step) continue
      const target = nearest(raid.enemies, (e) => {
        if (e.hp <= 0 || e.queued) return Infinity
        if (post.ammo && !canShoot(field, post.cell, e.cell, unit.def)) return Infinity
        return inReach(field, raid.ladders, e, post.cell) ? -1 : distance(post.cell, e.cell)
      })
      if (!post.ammo && field.entries) {
        const before = post.cell
        guardStep(field, post, raid.enemies, occupied)
        if (post.cell !== before || !target || !inReach(field, raid.ladders, target, post.cell))
          continue
      }
      if (!target) continue
      let strength = Math.max(0, unitStrength(unit, living, ctx) + rules.bonus)
      if (attack.rushed?.includes(unit.id)) strength = Math.ceil(strength * RUSH_STRENGTH_FACTOR)
      if (post.ammo) {
        post.ammo--
        raid.shots.push({ from: post.cell, to: target.cell, soldiers: post.soldiers })
        const passive = unit.def.passive
        if (passive?.kind === 'attackReduction' && !enemyPassive(attack, 'ignoreUnitReduction'))
          strength += passive.amount
      } else if (inReach(field, raid.ladders, target, post.cell)) {
        // Melee exchanges are simultaneous, including a killing blow.
        retaliation.set(target.id, fighter)
      } else {
        const gap = distance(post.cell, target.cell)
        let goal = target.cell
        if (field.wall && row(target.cell) < PARAPET) {
          const ladder = nearest(raid.ladders, (l) => distance(l.top, post.cell))
          if (!ladder || distance(ladder.top, post.cell) > 4) continue
          goal = ladder.top
        } else if (gap > 4) continue
        occupied.delete(post.cell)
        post.cell = move(field, post.cell, goal, occupied)
        occupied.add(post.cell)
        continue
      }
      target.soldiers = survivors(target.soldiers, target.hp, target.hp - strength)
      target.hp -= strength
      if (target.hp <= 0) stopped += target.power
    }
    const advance = field.entries
      ? streetAdvance(
          field,
          fighters.map((f) => f.post),
          raid.enemies,
        )
      : undefined
    for (const enemy of raid.enemies) {
      if (enemy.queued) continue
      const defender =
        retaliation.get(enemy.id) ??
        active.find((f) => f.unit.health > 0 && inReach(field, raid.ladders, enemy, f.post.cell)) ??
        (advance &&
          fighters.find((f) => f.unit.health > 0 && distance(enemy.cell, f.post.cell) === 1))
      if (defender && (enemy.hp > 0 || retaliation.has(enemy.id))) {
        hit(defender, field, absorbCost(attack))
        hits.set(defender.unit.id, (hits.get(defender.unit.id) ?? 0) + 1)
        continue
      }
      if (enemy.hp <= 0 || waiting) continue
      if (field.wall && row(enemy.cell) < PARAPET) {
        wallStep(field, raid, enemy)
      } else if (field.wall || distance(enemy.cell, field.objective) <= 1) {
        const blocked = Math.min(enemy.power, Math.max(0, rules.defense - raid.blocked))
        raid.blocked += blocked
        const damage = Math.min(tile.health, enemy.power - blocked)
        tile.health -= damage
        attack.tileDamageDealt += damage
        enemy.hp = 0
      } else if (advance) {
        advance(enemy)
      } else {
        enemy.cell = move(field, enemy.cell, field.objective)
      }
    }
    raid.enemies = raid.enemies.filter((e) => e.hp > 0)
    if (field.entries) admitQueues(raid.enemies, new Set(fighters.map((f) => f.post.cell)))
    if (field.wall) recoverLadders(raid)
  }
  attack.elapsed++
  return { hits, stopped }
}
