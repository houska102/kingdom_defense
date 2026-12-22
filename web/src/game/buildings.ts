import { createUnit, tilePassives } from './entities'
import { logLine, type Game } from './game'
import { attackOfUnit, defs, prepareRaid, tileById } from './queries'
import { cityTick } from './ticks'
import type { Attack, Tile, TilePassiveKind, TimedPassive, Unit, UnitDef } from './types'

/** Standing tiles with a passive of `kind`, paired with that passive. */
function standingPassives<K extends TilePassiveKind>({ state }: Game, kind: K) {
  return state.tiles
    .filter((t) => t.health > 0)
    .flatMap((tile) => tilePassives(tile, kind).map((passive) => ({ tile, passive })))
}

const triggersNow = ({ state }: Game, passive: TimedPassive) =>
  cityTick(state.day, state.tick) % passive.every === 0

/**
 * Field Hospitals, Trebuchets and Kennels act on their own timers.
 * `engaged` holds the units that were on an attack when the tick started.
 */
export function buildingTick(g: Game, engaged: Set<string>) {
  for (const { tile, passive } of standingPassives(g, 'fieldHeal')) {
    if (triggersNow(g, passive)) fieldHeal(g, tile, passive.amount, engaged)
  }
  for (const { tile, passive } of standingPassives(g, 'bombard')) {
    if (triggersNow(g, passive)) bombard(g, tile, passive.amount)
  }
  for (const { tile, passive } of standingPassives(g, 'summonUnit')) {
    const def = defs(g).summons[passive.unitDefId]
    if (def && triggersNow(g, passive)) summonUnit(g, tile, def, passive.max)
  }
}

/** Heals the most wounded unit that is on no attack and wasn't on one when the tick started. */
function fieldHeal(g: Game, tile: Tile, amount: number, engaged: Set<string>) {
  const missing = (u: Unit) => u.def.health - u.health
  const wounded = g.state.units.filter(
    (u) => !engaged.has(u.id) && !attackOfUnit(g, u.id) && missing(u) > 0,
  )
  if (wounded.length === 0) return
  const unit = wounded.reduce((most, u) => (missing(u) > missing(most) ? u : most))
  const healed = Math.min(amount, missing(unit))
  unit.health += healed
  logLine(g, `${tile.def.name} tended ${unit.def.name} (+${healed} HP).`)
}

/** Takes `amount` attack off the running fight with the highest effective attack. */
function bombard(g: Game, tile: Tile, amount: number) {
  const fighting = g.state.attacks.filter((a) => a.status === 'fighting')
  if (fighting.length === 0) return
  const effective = (a: Attack) => a.raid?.enemies.reduce((power, e) => power + e.power, 0) ?? 0
  const target = fighting.reduce((best, a) => (effective(a) > effective(best) ? a : best))
  target.shelled = (target.shelled ?? 0) + amount
  prepareRaid(g, target)
  const name = tileById(g, target.tileId)?.def.name ?? '?'
  logLine(g, `${tile.def.name} hit the attack on ${name} (-${amount} ATK).`)
}

function summonUnit(g: Game, tile: Tile, def: UnitDef, max: number) {
  const { state } = g
  if (state.units.filter((u) => u.def.id === def.id).length >= max) return
  state.units.push(createUnit(state, def))
  logLine(g, `${def.name} joined the garrison from the ${tile.def.name}.`)
}
