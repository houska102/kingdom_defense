import { createCity, isLastCity, mergeUnlocks, newCampaign } from './campaign'
import type { Game } from './game'
import { currentCity } from './queries'
import { createRng } from './rng'

/** Ends the current city: records the result, applies next-city unlocks, stops the battle. */
export function fallCity(g: Game, reason: string) {
  const { state } = g
  state.fallReason = reason
  state.cityResults.push({ name: currentCity(g).name, days: state.day - 1, fallReason: reason })
  Object.assign(state, mergeUnlocks(state, state.unlocks))
  state.attacks = []
  state.assignments = {}
  state.pendingEvents = []
  state.eventIndex = 0
  state.paused = false
  state.phase = isLastCity(state.cityIndex) ? 'campaignOver' : 'cityFallen'
}

export function nextCity(g: Game) {
  const { state } = g
  if (state.phase !== 'cityFallen') return
  const progress = {
    cityIndex: state.cityIndex + 1,
    cityResults: state.cityResults,
    tileUnlocks: state.tileUnlocks,
    unitUnlocks: state.unitUnlocks,
    gold: state.gold + state.escapedGold,
  }
  Object.assign(state, createCity(progress, state.nextId, g.rng))
}

export function restart(g: Game, seed = Date.now()) {
  g.rng = createRng(seed)
  Object.assign(g.state, newCampaign(g.rng))
}
