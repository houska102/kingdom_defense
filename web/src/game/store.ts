/**
 * The app's single game, made reactive for the UI. Game rules live in the domain modules
 * (queries, setup, battle, orders, draft, campaignFlow), which take the game as their first argument.
 */
import { computed, markRaw, reactive, toRaw, watch } from 'vue'
import * as battle from './battle'
import * as flow from './campaignFlow'
import * as draft from './draft'
import { createGame, type Game } from './game'
import * as orders from './orders'
import * as q from './queries'
import { createRng } from './rng'
import { createSaver, loadSave, writeSave } from './save'
import * as setup from './setup'
import type { Attack, Tile } from './types'
import * as upgrades from './upgrades'

export type { EscapeStatus, EventImpact } from './queries'
export { escapeFails } from './queries'

const game = reactive(createGame()) as Game

export const state = game.state

/** Binds a domain function to the app's game. */
const bind =
  <A extends unknown[], R>(fn: (g: Game, ...args: A) => R) =>
  (...args: A): R =>
    fn(game, ...args)

/** Loads the saved game and keeps saving it. Call once before mounting the app. */
export function initStore() {
  const saved = loadSave()
  if (saved) {
    game.rng = createRng(saved.seed)
    Object.assign(state, saved.state)
  }
  if (state.phase === 'battle') state.paused = true

  const saver = createSaver(() => writeSave(state, game.rng.seed()))
  watch(state, saver.schedule, { deep: true })
  watch([() => state.phase, () => state.paused], saver.flush)
  window.addEventListener('pagehide', saver.flush)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saver.flush()
  })
}

// Queries

export const currentCity = bind(q.currentCity)
export const tileDef = bind(q.tileDef)
export const garrisonPool = bind(q.garrisonPool)
export const battleModifier = bind(q.battleModifier)
export const garrisonPicks = bind(q.garrisonPicks)
export const pickedCount = bind(q.pickedCount)
export const pickedCopies = bind(q.pickedCopies)
export const canPickUnit = bind(q.canPickUnit)
export const canStartCity = bind(q.canStartCity)
export const totalDays = bind(q.totalDays)
export const currentBattleEvent = bind(q.currentBattleEvent)
export const canPreventBattleEvent = bind(q.canPreventBattleEvent)
export const tileAt = bind(q.tileAt)
export const tileById = bind(q.tileById)
export const unitById = bind(q.unitById)
export const attackOnTile = bind(q.attackOnTile)
export const incomingAttacks = bind(q.incomingAttacks)
export const attackOfUnit = bind(q.attackOfUnit)
export const isUnitLocked = bind(q.isUnitLocked)
export const isRushed = bind(q.isRushed)
export const unitsOnAttack = bind(q.unitsOnAttack)
export const cityReduction = bind(q.cityReduction)
export const warningTicks = bind(q.warningTicks)
export const nextTrigger = bind(q.nextTrigger)
export const exposedSidesOf = bind(q.exposedSidesOf)
export const mercenaryCost = bind(q.mercenaryCost)
export const goldIncome = bind(q.goldIncome)
export const caravanGold = bind(q.caravanGold)
export const canHireMercenary = bind(q.canHireMercenary)
export const enemyBonus = bind(q.enemyBonus)
export const currentEvent = bind(q.currentEvent)
export const currentNotice = bind(q.currentNotice)
export const eventImpact = bind(q.eventImpact)
export const canTick = bind(q.canTick)
export const awaitingOrders = bind(q.awaitingOrders)
export const isLockedElsewhere = bind(q.isLockedElsewhere)
export const unitsAvailableFor = bind(q.unitsAvailableFor)
export const canEscape = bind(q.canEscape)

/** While running, resimulate only on city ticks or changes to the orders or fronts. */
function forecast<T>(attack: Attack, query: (g: Game, attack: Attack) => T) {
  const revision = computed(() => ({
    running: canTick(),
    tick: state.tick,
    fallen: state.fallenUnits,
    tiles: state.tiles.length,
    orders: state.assignments[attack.id]?.slice(),
  }))
  return computed<{ key: typeof revision.value; result: T }>((previous) => {
    const key = revision.value
    if (!key.running) return { key, result: query(game, attack) }
    // Nested arrays can still contain proxies after filtering. Ignore movement invalidations.
    if (previous?.key === key) return previous
    return { key, result: query(toRaw(game), toRaw(attack)) }
  })
}

const previews = computed(
  () =>
    new Map(
      state.attacks.map((attack) => [
        attack.id,
        {
          combat: forecast(attack, q.remainingPreview),
          escape: forecast(attack, (g, a) => q.escapeStatus(g, q.tileById(g, a.tileId)!)),
        },
      ]),
    ),
)

export const remainingPreview = (attack: Attack) =>
  previews.value.get(attack.id)?.combat.value.result ?? q.remainingPreview(game, attack)

export function escapeStatus(tile: Tile): q.EscapeStatus {
  const attack = attackOnTile(tile.id)
  if (!attack || attack.tileDamageDealt > 0) return q.escapeStatus(game, tile)
  return previews.value.get(attack.id)!.escape.value.result
}

export const previewAttack = remainingPreview

// Setup

export const acknowledgeBattleEvent = bind(setup.acknowledgeBattleEvent)
export const preventBattleEvent = bind(setup.preventBattleEvent)
export const selectTileDef = bind(setup.selectTileDef)
export const placeTile = bind(setup.placeTile)
export const removeTile = bind(setup.removeTile)
export const toggleUnit = bind(setup.toggleUnit)
export const pickUnit = bind(setup.pickUnit)
export const unpickUnit = bind(setup.unpickUnit)
export const startCity = bind(setup.startCity)

// Battle

export const holdTicks = bind(battle.holdTicks)
export const ticksHeld = () => game.tickHolds > 0
export const pause = bind(battle.pause)
export const resume = bind(battle.resume)
export const togglePause = bind(battle.togglePause)
export const setSpeed = bind(battle.setSpeed)
// The map samples the roster on raid.step. Avoid tracking every coordinate
// through Vue and the deep save watcher, including on unwatched fronts.
export function step() {
  battle.step(game)
  for (const attack of state.attacks) {
    const raid = toRaw(attack.raid)
    if (!raid) continue
    for (const squad of [...raid.enemies, ...Object.values(raid.defenders)]) {
      if (squad.members) markRaw(toRaw(squad.members))
    }
  }
}
export function tick() {
  do {
    step()
  } while (state.substep !== 0 && canTick())
}
export const unassignUnit = bind(orders.unassignUnit)
export const assignUnit = bind(orders.assignUnit)
export const toggleDefend = bind(orders.toggleDefend)
export const acknowledgeEvent = bind(orders.acknowledgeEvent)
export const acknowledgeNotice = bind(orders.acknowledgeNotice)
export const hireMercenary = bind(orders.hireMercenary)
export const escapeTile = bind(orders.escapeTile)

// Draft

export const pickCard = bind(draft.pickCard)
export const chooseCardTarget = bind(draft.chooseCardTarget)
export const skipDraft = bind(draft.skipDraft)
export const cancelPendingCard = bind(draft.cancelPendingCard)

// Campaign

export const nextCity = bind(flow.nextCity)
export const shopOffers = bind(upgrades.shopOffers)
export const shopPrice = bind(upgrades.shopPrice)
export const isInCart = bind(upgrades.isInCart)
export const goldAfterCart = bind(upgrades.goldAfterCart)
export const canAddToCart = bind(upgrades.canAddToCart)
export const toggleCartUpgrade = bind(upgrades.toggleCartUpgrade)
/** Takes no arguments so it can be used as a click handler. */
export const restart = () => flow.restart(game)
