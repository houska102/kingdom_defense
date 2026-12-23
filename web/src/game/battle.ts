import { hasRowCover, spawnAttack } from './attacks'
import { buildingTick } from './buildings'
import { payUpkeep } from './campaign'
import { fallCity } from './campaignFlow'
import { draftSize, rollDraft } from './cards'
import { fillHoards } from './caravan'
import {
  ATTACK_CHARGE_THRESHOLD,
  DAY_TICKS,
  ENDURANCE_REGEN_TICKS,
  EVENT_CHANCE,
  FIGHT_ENDURANCE_REGEN,
  RAIDERS_NAME,
} from './data'
import { enemyPassive, rollEnemy } from './enemies'
import {
  escapes,
  hasPassive,
  isAdjacent,
  maxEndurance,
  nextId,
  passiveTotal,
  tileDefense,
} from './entities'
import { attackGoodChance, goodEventChance, rollEvents } from './events'
import { logLine, type Game } from './game'
import { departTile, removeUnits } from './orders'
import {
  attackOnTile,
  battleModifier,
  canTick,
  combatContext,
  currentCity,
  goldIncome,
  incomingAttacks,
  isUnitLocked,
  prepareRaid,
  tileById,
  unitsOnAttack,
} from './queries'
import { advanceRaidStep, STEPS_PER_TICK } from './raid'
import { cityTick, rollAttackCharge } from './ticks'
import type { Attack, Tile } from './types'

// Time

/** Stops ticks until the returned release is called, e.g. while a modal is open. */
export function holdTicks(g: Game): () => void {
  g.tickHolds++
  let released = false
  return () => {
    if (released) return
    released = true
    g.tickHolds--
  }
}

export function pause({ state }: Game) {
  if (state.phase !== 'battle') return
  state.paused = true
  const lastNotice = state.notices.at(-1)
  if (lastNotice) lastNotice.keepPaused = true
}

/** Starts every incoming fight with its current defenders and lets time run again. */
export function resume(g: Game) {
  if (g.state.phase !== 'battle') return
  startFights(g)
  g.state.paused = false
}

export function togglePause(g: Game) {
  if (g.state.paused) resume(g)
  else pause(g)
}

export function setSpeed({ state }: Game, speed: number) {
  state.speed = speed
}

/** Manually advance to the next city boundary, unless play is interrupted first. */
export function tick(g: Game) {
  do {
    step(g)
  } while (g.state.substep !== 0 && canTick(g))
}

/** Every step resolves combat; only a full interval advances the city. */
export function step(g: Game) {
  const { state } = g
  if (!canTick(g)) return
  state.substep = (state.substep + 1) % STEPS_PER_TICK
  if (state.substep === 0) state.tick++
  fightStep(g)
  if (state.phase !== 'battle' || state.substep !== 0) return
  rallyTick(g)
  regenTick(g)
  buildingTick(g, new Set(state.engaged))
  state.engaged = []
  if (state.tick >= DAY_TICKS) endDay(g)
  else spawnTick(g)
}

// Fights

function startFights(g: Game) {
  const { state, rng } = g
  const incoming = incomingAttacks(g)
  if (incoming.length === 0) return
  for (const attack of incoming) {
    prepareRaid(g, attack)
    attack.status = 'fighting'
  }
  const defended = incoming.filter((a) => (state.assignments[a.id]?.length ?? 0) > 0)
  const baseChance = goodEventChance(state.tiles) + battleModifier(g, 'goodEventChance')
  const goodChance = (attack: Attack) =>
    attackGoodChance(baseChance, attack, unitsOnAttack(g, attack.id))
  const triggered = rollEvents(defended, rng, EVENT_CHANCE, goodChance)
  for (const t of triggered) {
    const attack = state.attacks.find((a) => a.id === t.attackId)
    if (attack) {
      attack.event = t.event
      prepareRaid(g, attack)
    }
  }
  state.pendingEvents.push(...triggered)
}

/** Advance every active front, independently of what the player is looking at. */
function fightStep(g: Game) {
  const { state } = g
  const fighting = state.attacks.filter((a) => a.status === 'fighting')
  for (const attack of fighting) {
    const tile = tileById(g, attack.tileId)
    if (!tile) continue
    if (!attack.raid) prepareRaid(g, attack)
    const units = unitsOnAttack(g, attack.id)
    // A defender freed before the boundary still spent part of this interval fighting.
    for (const unit of units) {
      if (!state.engaged.includes(unit.id)) state.engaged.push(unit.id)
    }
    advanceRaidStep(attack, tile, units, combatContext(g, tile, attack))
  }
  removeFallenUnits(g)
  for (const attack of fighting) {
    // Hellfire from a fight ended earlier in this loop can already have ended this one.
    if (!state.attacks.some((a) => a.id === attack.id)) continue
    const tile = tileById(g, attack.tileId)
    if (!tile || tile.health === 0 || !attack.raid?.enemies.length) endFight(g, attack)
  }
  checkCityFall(g)
}

function removeFallenUnits(g: Game) {
  const { state } = g
  const fallen = state.units.filter((u) => u.health <= 0)
  if (fallen.length === 0) return
  for (const unit of fallen) logLine(g, `${unit.def.name} fell in battle.`)
  state.fallenUnits += fallen.length
  removeUnits(g, new Set(fallen.map((u) => u.id)))
}

/**
 * Frees the defenders with their after-fight endurance, applies the enemy's end-of-fight passive
 * and settles an escape order. Also ends incoming attacks whose tile burned down.
 */
function endFight(g: Game, attack: Attack) {
  const { state } = g
  const tile = tileById(g, attack.tileId)
  if (attack.status === 'fighting' && !enemyPassive(attack, 'torment')) {
    const cityRegen = passiveTotal(state.tiles, 'garrisonRegen')
    for (const unit of unitsOnAttack(g, attack.id)) {
      const unitRegen = unit.def.passive?.kind === 'enduranceRegen' ? unit.def.passive.amount : 0
      unit.endurance = Math.min(
        maxEndurance(unit, state.fallenUnits),
        unit.endurance + FIGHT_ENDURANCE_REGEN + unitRegen + cityRegen,
      )
    }
  }
  state.attacks = state.attacks.filter((a) => a.id !== attack.id)
  delete state.assignments[attack.id]
  if (!tile) return

  const prefix = attack.event ? `[${attack.event.title}] ` : ''
  if (tile.health === 0) {
    logLine(g, `${prefix}${tile.def.name} was destroyed!`)
  } else {
    const outcome =
      attack.tileDamageDealt > 0 ? `took ${attack.tileDamageDealt} damage` : 'the tile held'
    logLine(g, `${prefix}Attack on ${tile.def.name} ended, ${outcome}.`)
  }
  if (attack.tileDamageDealt > 0) applyEnemyAftermath(g, attack, tile)
  if (!tile.escaping) return
  const away = escapes(tile, { tileDamage: attack.tileDamageDealt })
  delete tile.escaping
  if (away) departTile(g, tile)
  else logLine(g, `${tile.def.name} could not break away.`)
}

/** Plunder, Undermine and Hellfire, applied when a fight that damaged its tile ends. */
function applyEnemyAftermath(g: Game, attack: Attack, tile: Tile) {
  const { state } = g
  const enemy = attack.enemy
  if (!enemy) return
  const passive = enemy.passive
  switch (passive.kind) {
    case 'plunder': {
      const stolen = Math.min(state.gold, passive.amount)
      if (stolen === 0) return
      state.gold -= stolen
      logLine(g, `${enemy.name} stole ${stolen} gold (${state.gold} left).`)
      return
    }
    case 'undermine': {
      const lost = tile.health > 0 ? Math.min(passive.amount, tileDefense(tile)) : 0
      if (lost === 0) return
      tile.bonusDefense -= lost
      logLine(g, `${enemy.name} undermined ${tile.def.name}, -${lost} defense for good.`)
      return
    }
    case 'hellfire':
      spreadHellfire(g, tile, passive.amount, enemy.name)
      return
  }
}

/** Damages every standing tile next to `tile`. Attacks on tiles that burn down end at once. */
function spreadHellfire(g: Game, tile: Tile, amount: number, source: string) {
  const { state } = g
  const neighbors = state.tiles.filter(
    (t) => t.health > 0 && isAdjacent(t.cell, tile.cell, state.gridSize),
  )
  if (neighbors.length === 0) return
  logLine(
    g,
    `${source} set fire to ${neighbors.map((t) => t.def.name).join(', ')} (-${amount} HP).`,
  )
  for (const neighbor of neighbors) {
    const damage = Math.min(neighbor.health, amount)
    neighbor.health -= damage
    const attack = attackOnTile(g, neighbor.id)
    if (attack) attack.tileDamageDealt += damage
    if (neighbor.health > 0) continue
    if (attack) endFight(g, attack)
    else logLine(g, `${neighbor.def.name} burned down!`)
  }
}

function checkCityFall(g: Game) {
  const { state } = g
  const keepLost = state.tiles.some((t) => t.def.essential && t.health === 0)
  const allLost = state.tiles.every((t) => t.health === 0)
  if (!keepLost && !allLost) return
  fallCity(g, keepLost ? 'The Keep was destroyed.' : 'Every tile was destroyed.')
}

// Upkeep of the day

/** A `finalRally` tile that lost its cover restores every unit's endurance, once per city. */
function rallyTick(g: Game) {
  const { state } = g
  const standing = state.tiles.filter((t) => t.health > 0)
  for (const tile of standing) {
    if (tile.rallied || !hasPassive(tile, 'finalRally')) continue
    if (
      hasRowCover(tile, standing, state.attackDirection, state.gridSize) &&
      !attackOnTile(g, tile.id)
    )
      continue
    tile.rallied = true
    for (const unit of state.units) unit.endurance = maxEndurance(unit, state.fallenUnits)
    logLine(g, `${tile.def.name} stands exposed, the garrison rallies to full endurance.`)
    state.notices.push({
      title: 'Final Rally',
      text: `The ${tile.def.name} is exposed. The whole garrison rallies and regains full endurance.`,
    })
  }
}

function regenTick(g: Game) {
  const { state } = g
  if (cityTick(state.day, state.tick) % ENDURANCE_REGEN_TICKS !== 0) return
  for (const unit of state.units) {
    if (isUnitLocked(g, unit.id)) continue
    unit.endurance = Math.min(maxEndurance(unit, state.fallenUnits), unit.endurance + 1)
  }
}

/**
 * Charges the next attack, which hits once the charge reaches `ATTACK_CHARGE_THRESHOLD`.
 * New attacks pause the game so defenders can be sent before the fight starts.
 */
function spawnTick(g: Game) {
  const { state, rng } = g
  state.attackCharge += rollAttackCharge(
    state.day,
    state.gridSize,
    battleModifier(g, 'extraAttacks'),
    rng,
  )
  while (state.attackCharge >= ATTACK_CHARGE_THRESHOLD) {
    state.attackCharge -= ATTACK_CHARGE_THRESHOLD
    const strengthBefore = new Map(state.attacks.map((a) => [a.id, a.strength]))
    const spawned = spawnAttack({
      day: state.day,
      tiles: state.tiles,
      attacks: state.attacks,
      rng,
      makeId: () => nextId(state, 'attack'),
      direction: state.attackDirection,
      gridSize: state.gridSize,
      bonus: currentCity(g).attackBonus + battleModifier(g, 'attackBonus'),
      rollEnemy: () => rollEnemy(state.enemyFaction, state.cityIndex, rng),
    })
    if (!spawned) continue
    const { attack, isNew } = spawned
    const tile = tileById(g, attack.tileId)
    const name = tile?.def.name ?? '?'
    if (isNew) {
      state.attacks.push(attack)
      state.assignments[attack.id] = []
      if (tile && hasPassive(tile, 'finalRally')) rallyTick(g)
      const enemy = attack.enemy?.name ?? RAIDERS_NAME
      const half = attack.deep ? ', half strength' : ''
      logLine(g, `The enemy attacks ${name} (${enemy}, ATK ${attack.strength}${half}).`)
    } else {
      logLine(g, `More enemies join the attack on ${name} (ATK ${attack.strength}).`)
      state.notices.push({
        title: 'Reinforcements arrive',
        text:
          `Every tile is already under attack. More enemies join the attack on ${name}: ` +
          `ATK ${strengthBefore.get(attack.id) ?? '?'} -> ${attack.strength}.`,
      })
    }
    prepareRaid(g, attack)
    state.paused = true
  }
}

/** Income, upkeep, healing and hoards, then the card draft. Running fights carry over. */
function endDay(g: Game) {
  const { state, rng } = g
  const income = goldIncome(g)
  if (income > 0) {
    state.gold += income
    logLine(g, `The treasury gains ${income} gold (${state.gold} total).`)
  }
  const freeUpkeep = state.tiles.some((t) => t.health > 0 && hasPassive(t, 'freeUpkeep'))
  if (!freeUpkeep) {
    const goldBeforeUpkeep = state.gold
    const upkeep = payUpkeep(state.units, state.gold)
    state.gold = upkeep.gold
    if (state.gold < goldBeforeUpkeep) {
      logLine(g, `Paid ${goldBeforeUpkeep - state.gold} gold upkeep (${state.gold} left).`)
    }
    for (const unit of upkeep.dismissed) logLine(g, `${unit.def.name} left, the pay ran out.`)
    removeUnits(g, new Set(upkeep.dismissed.map((u) => u.id)))
  }

  const cityHeal = passiveTotal(state.tiles, 'garrisonHeal')
  const cityRest = passiveTotal(state.tiles, 'garrisonRest')
  for (const unit of state.units) {
    unit.health = Math.min(unit.def.health, unit.health + cityHeal)
    unit.endurance = Math.min(maxEndurance(unit, state.fallenUnits), unit.endurance + cityRest)
  }
  fillHoards(state.tiles)

  state.draft = rollDraft(
    state,
    rng,
    draftSize(state.tiles) + battleModifier(g, 'draftSize'),
    passiveTotal(state.tiles, 'recruitBonus'),
  )
  state.pendingCard = null
  state.phase = 'draft'
}
