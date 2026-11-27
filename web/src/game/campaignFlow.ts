import { createCity, isLastCity, mergeUnlocks, newCampaign } from './campaign'
import type { Game } from './game'
import { currentCity } from './queries'
import { createRng } from './rng'
import { buyCart, rollShop } from './upgrades'

/**
 * Ends the current city: records the result, applies next-city unlocks, stops the battle.
 * Escaped gold joins the treasury at once, so it can be spent in the shop.
 */
export function fallCity(g: Game, reason: string) {
  const { state } = g
  state.fallReason = reason
  state.cityResults.push({ name: currentCity(g).name, days: state.day - 1, fallReason: reason })
  Object.assign(state, mergeUnlocks(state, state.unlocks))
  state.gold += state.escapedGold
  state.attacks = []
  state.assignments = {}
  state.pendingEvents = []
  state.eventIndex = 0
  state.paused = false
  const last = isLastCity(state.cityIndex)
  state.shop = last ? [] : rollShop(state, g.rng)
  state.phase = last ? 'campaignOver' : 'cityFallen'
}

export function nextCity(g: Game) {
  const { state } = g
  if (state.phase !== 'cityFallen') return
  buyCart(g)
  const progress = {
    cityIndex: state.cityIndex + 1,
    cityResults: state.cityResults,
    tileUnlocks: state.tileUnlocks,
    unitUnlocks: state.unitUnlocks,
    gold: state.gold,
    upgrades: state.upgrades,
  }
  Object.assign(state, createCity(progress, state.nextId, g.rng))
}

export function restart(g: Game, seed = Date.now()) {
  g.rng = createRng(seed)
  Object.assign(g.state, newCampaign(g.rng))
}
