import {
  canShoot,
  distance,
  distances,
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
import { admitQueues, intercept, planRoutes } from './streetCombat'
import { gap, guards, march, POINT, raiders, slotAt, touches, updateCard, walk } from './soldiers'
import type { Attack, Battlefield, Raid, Soldier, Tile, Unit } from './types'

export const STEPS_PER_TICK = 20
const MELEE = STEPS_PER_TICK / 2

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
    enemies: raid.enemies.map((e) => ({ ...e, members: e.members?.map((s) => ({ ...s })) })),
    ladders: raid.ladders.map((l) => ({ ...l })),
    defenders: Object.fromEntries(
      Object.entries(raid.defenders).map(([id, d]) => [
        id,
        { ...d, members: d.members?.map((s) => ({ ...s })) },
      ]),
    ),
    shots: [],
  }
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
    enemy.hp = Math.min(enemy.hp, enemy.power * 3)
    if (enemy.members && enemy.power) {
      for (const s of enemy.members) {
        s.power = Math.min(s.power, (enemy.power * POINT) / enemy.size!)
        s.hp = Math.min(s.hp, s.power * 3)
      }
    }
    if (!enemy.power) enemies.pop()
    change += lost
  }
  const columns = Array.from({ length: WIDTH }, (_, i) => i).sort(
    (a, b) => Math.abs(a - field.entry) - Math.abs(b - field.entry),
  )
  const entries = field.entries
  const occupied = new Set(
    [...Object.values(raid.defenders), ...enemies.filter((e) => !e.queued)].flatMap(
      (group) => group.members?.map((s) => s.cell) ?? [group.cell],
    ),
  )
  const free = entries
    ? columns.map((_, i) => entries[(raid.nextId - 1 + i) % entries.length])
    : columns.filter((cell) => !occupied.has(cell))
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
    if (rear.members) {
      for (const s of rear.members) {
        s.power += (change * POINT) / rear.members.length
        s.hp += (3 * change * POINT) / rear.members.length
      }
    }
  }
  if (entries) admitQueues(enemies, occupied)
  if (!field.wall) return
  if (raid.step) return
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

/** Reserve one living carrier and one climber per ladder, even after casualties. */
function assignLadders(raid: Raid, enemies: Soldier[]) {
  for (const ladder of raid.ladders) {
    if (ladder.climbing && !enemies.some((s) => s.id === ladder.climbing)) {
      delete ladder.climber
      delete ladder.climbing
    }
    if (ladder.raised) continue
    if (ladder.bearer && enemies.some((s) => s.id === ladder.bearer)) continue
    const previous = raid.enemies.find((e) => e.id === ladder.carrier)
    const eligible = enemies.filter(
      (s) =>
        row(s.cell) < PARAPET &&
        !raid.ladders.some((l) => l.bearer === s.id || l.climbing === s.id),
    )
    const bearer = nearest(
      eligible,
      (s) => distance(s.cell, ladder.cell) - (previous?.members?.includes(s) ? 100 : 0),
    )
    ladder.bearer = bearer?.id
    ladder.carrier = raid.enemies.find((e) => bearer && e.members?.includes(bearer))?.id
    if (bearer) bearer.ladderTop = ladder.top
  }
  const available = raid.ladders.filter((l) => l.raised || l.bearer)
  for (const s of enemies) {
    if (row(s.cell) >= PARAPET || available.some((l) => l.bearer === s.id || l.climbing === s.id))
      continue
    const current = available.find((l) => l.top === s.ladderTop)
    if (current?.raised) continue
    const best = nearest(available, (l) => distance(s.cell, l.top - WIDTH) + (l.raised ? 0 : 2))
    if (!current || best?.raised) s.ladderTop = best?.top
  }
}

function approachWall(s: Soldier, raid: Raid, field: Battlefield, occupied: Map<number, Soldier>) {
  const ladder = raid.ladders.find((l) => l.top === s.ladderTop)
  if (!ladder) return
  const base = ladder.top - WIDTH
  const carrying = ladder.bearer === s.id
  if (
    carrying &&
    (s.cell !== ladder.cell || (ladder.droppedSlot !== undefined && s.slot !== ladder.droppedSlot))
  ) {
    const slot = ladder.droppedSlot
    const index =
      slot === undefined ? undefined : (Math.floor(slot / (WIDTH * 3)) % 3) * 3 + (slot % 3)
    walk(s, field, occupied, ladder.cell, { index, priority: true })
    return
  }
  if (s.slot !== slotAt(base, 7)) {
    walk(s, field, occupied, base, { index: 7, priority: carrying })
    if (carrying) {
      ladder.cell = s.cell
      ladder.droppedSlot = s.slot
    }
    return
  }
  if (carrying) {
    ladder.raised = true
    delete ladder.carrier
    delete ladder.bearer
    delete ladder.droppedSlot
    return
  }
  if (!ladder.raised || ladder.climbing) return
  ladder.climbing = s.id
  ladder.climber = raid.enemies.find((e) => e.members?.includes(s))?.id
}

function breach(attack: Attack, tile: Tile, power: number, defense: number) {
  const raid = attack.raid!
  // Accumulate fractions across the raid, never round a single man up to a full breach.
  const shares = (raid.breachShares ?? 0) + power
  const whole = Math.floor(shares / POINT)
  raid.breachShares = shares % POINT
  const blocked = Math.min(whole, Math.max(0, defense - raid.blocked))
  raid.blocked += blocked
  const damage = Math.min(tile.health, whole - blocked)
  tile.health -= damage
  attack.tileDamageDealt += damage
}

/** Simulation only. The clock and speculative forecasts both call this exact step. */
export function advanceRaidStep(attack: Attack, tile: Tile, units: Unit[], ctx: RaidContext) {
  const field = tile.field!
  const raid = attack.raid!
  const rules = raidRules(attack, tile, units, ctx)
  muster(raid, field, rules)
  const waiting = raid.step++ < raid.delay * STEPS_PER_TICK
  if (raid.step % STEPS_PER_TICK === 0) attack.elapsed++
  raid.shots = raid.shots.filter((shot) => raid.step - (shot.step ?? 0) < 5)
  const hits = new Map<string, number>()
  let stopped = 0
  const enemies = raid.enemies.flatMap((e) => (e.queued ? [] : raiders(e)))
  const defenders = units.flatMap((u) => guards(raid.defenders[u.id], u))
  const occupied = new Map<number, Soldier>()
  for (const s of [...enemies, ...defenders]) {
    occupied.set(s.slot, s)
    if (s.cooldown) s.cooldown--
  }
  const fresh = defenders.filter((s) => s.endurance > 0)
  for (const s of defenders) s.retreating = !s.endurance && fresh.length > 0
  if (field.wall) assignLadders(raid, enemies)
  else planRoutes(field, defenders, enemies)
  const costs = distances(field, field.objective)
  const contact = (s: Soldier, e: Soldier) =>
    touches(s, e) &&
    (!field.wall || row(e.cell) >= PARAPET || raid.ladders.some((l) => l.climbing === e.id))
  const damage = new Map<Soldier, number>()
  const strike = (target: Soldier, amount: number) =>
    damage.set(target, (damage.get(target) ?? 0) + amount)
  const owner = new Map<Soldier, string>()
  for (const unit of units) {
    const post = raid.defenders[unit.id]
    let strength = Math.max(0, unitStrength(unit, units, ctx) + rules.bonus)
    if (attack.rushed?.includes(unit.id)) strength = Math.ceil(strength * RUSH_STRENGTH_FACTOR)
    const passive = unit.def.passive
    const bonus =
      passive?.kind === 'attackReduction' && !enemyPassive(attack, 'ignoreUnitReduction')
        ? passive.amount
        : 0
    for (const s of post.members!) {
      owner.set(s, unit.id)
      if (s.retreating) {
        delete s.target
        const ally = nearest(fresh, (a) => gap(s, a))!
        const behind = field.wall
          ? Math.min(8, row(ally.cell) + 1) * WIDTH + (ally.cell % WIDTH)
          : field.objective
        if (field.wall || costs[s.cell] >= costs[ally.cell]) {
          march(s, () => walk(s, field, occupied, behind, { priority: true }), 1 / MELEE)
        }
        continue
      }
      if (s.ammo && s.cooldown) continue
      const target = nearest(enemies, (e) => {
        if (s.ammo) {
          if (!canShoot(field, s.cell, e.cell, unit.def)) return Infinity
          return gap(s, e) + ((damage.get(e) ?? 0) >= e.hp ? 100 : 0)
        }
        if (contact(s, e)) return gap(s, e) - 100
        return (field.wall ? 0 : costs[e.cell]) + gap(s, e)
      })
      s.target = target?.id
      if (target && (s.ammo || contact(s, target))) {
        if (s.cooldown) continue
        strike(target, ((strength + (s.ammo ? bonus : 0)) * POINT) / post.size!)
        s.cooldown = s.ammo ? STEPS_PER_TICK : MELEE
        if (s.ammo) {
          s.ammo--
          raid.shots.push({
            from: s.cell,
            to: target.cell,
            soldiers: 1,
            x: s.x,
            y: s.y,
            endX: target.x,
            endY: target.y,
            step: raid.step,
          })
        }
      } else if (!s.ammo) {
        const ladder = field.wall
          ? nearest(
              raid.ladders.filter((l) => enemies.some((e) => e.ladderTop === l.top)),
              (l) => distance(s.cell, l.top),
            )
          : undefined
        const goal = field.wall ? ladder?.top : target && intercept(field, s.cell, target)
        // Keep the same opponent while circling a line. On the wall only
        // pursue a climber or an enemy already at the assigned ladder top.
        const pursue = !field.wall || target?.cell === goal || target?.id === ladder?.climbing
        march(
          s,
          () =>
            walk(s, field, occupied, goal ?? post.home ?? post.cell, {
              index: field.wall ? 1 : undefined,
              opponent: pursue ? target : undefined,
            }),
          1 / MELEE,
        )
      }
    }
  }
  for (const group of raid.enemies) {
    if (group.queued) continue
    for (const e of group.members!) {
      const target = nearest(defenders, (s) => (contact(s, e) ? gap(s, e) : Infinity))
      e.target = target?.id
      if (target) {
        if (!e.cooldown) {
          const cost = (absorbCost(attack) * POINT) / group.size!
          strike(target, protectedByWall(field, target.cell) ? cost / 2 : cost)
          const id = owner.get(target)!
          hits.set(id, (hits.get(id) ?? 0) + 1 / group.size!)
          e.cooldown = MELEE
        }
        continue
      }
      if (waiting || (damage.get(e) ?? 0) >= e.hp) continue
      march(
        e,
        () => {
          if (field.wall && row(e.cell) < PARAPET) {
            const climbing = raid.ladders.find((l) => l.climbing === e.id)
            if (climbing) walk(e, field, occupied, climbing.top, { index: 1 })
            else approachWall(e, raid, field, occupied)
          } else if (field.wall || distance(e.cell, field.objective) <= 1) {
            breach(attack, tile, e.power, rules.defense)
            e.hp = 0
          } else if (e.route?.length) {
            // A full tile of allies can separate the rear rank from the fight.
            const [next, beyond] = e.route
            const opponent = nearest(defenders, (s) =>
              s.cell === next || s.cell === beyond || s.cell === e.cell || s.cell === e.routeCell
                ? gap(s, e)
                : Infinity,
            )
            walk(e, field, occupied, next, { opponent })
          }
        },
        1 / MELEE,
      )
    }
  }
  // Resolve simultaneous blows after both sides have selected their targets.
  for (const [s, amount] of damage) {
    const spent = Math.min(s.endurance, amount)
    s.endurance -= spent
    s.hp -= amount - spent
    if (s.hp <= 0) stopped += s.power / POINT
  }
  for (const unit of units) updateCard(raid.defenders[unit.id], unit)
  for (const group of raid.enemies) {
    if (!group.members) continue
    if (group.members.some((s) => s.hp <= 0)) group.members = group.members.filter((s) => s.hp > 0)
    group.soldiers = group.members.length
    group.cell = group.members[0]?.cell ?? group.cell
    group.ladderTop = group.members[0]?.ladderTop
    group.hp = Math.ceil(group.members.reduce((sum, s) => sum + s.hp, 0) / POINT)
  }
  if (raid.enemies.some((e) => e.hp <= 0)) raid.enemies = raid.enemies.filter((e) => e.hp > 0)
  if (field.entries) {
    const taken = new Set([...defenders, ...enemies].filter((s) => s.hp > 0).map((s) => s.cell))
    admitQueues(raid.enemies, taken)
  }
  return { hits, stopped }
}

/** Convenience for advancing a whole tick in tests and forecasts. */
export function advanceRaid(attack: Attack, tile: Tile, units: Unit[], ctx: RaidContext) {
  const hits = new Map<string, number>()
  let stopped = 0
  for (let i = 0; i < STEPS_PER_TICK && tile.health; i++) {
    const living = units.filter((u) => u.health > 0)
    const step = advanceRaidStep(attack, tile, living, {
      ...ctx,
      fallenUnits: ctx.fallenUnits + units.length - living.length,
    })
    stopped += step.stopped
    for (const [id, count] of step.hits) hits.set(id, (hits.get(id) ?? 0) + count)
    if (!attack.raid!.enemies.length) break
  }
  return { hits, stopped }
}
