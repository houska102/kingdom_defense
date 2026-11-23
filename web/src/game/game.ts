import { newCampaign } from './campaign'
import { createRng, type Rng } from './rng'
import type { GameState } from './types'

/** A running game: its state and the random generator that continues with it. */
export interface Game {
  state: GameState
  rng: Rng
  /** Open holds that stop ticks, e.g. while a modal is open. Not saved. */
  tickHolds: number
}

/** A game seeded with `seed`, continuing `state` if given, otherwise a new campaign. */
export function createGame(seed = Date.now(), state?: GameState): Game {
  const rng = createRng(seed)
  return { state: state ?? newCampaign(rng), rng, tickHolds: 0 }
}

/** Adds a line to the current day's battle log entry. */
export function logLine({ state }: Game, line: string) {
  const report = state.reports[0]
  if (report?.day === state.day) report.lines.push(line)
  else state.reports.unshift({ day: state.day, lines: [line] })
}
