import { applyCard } from './cards'
import type { Game } from './game'
import type { Card } from './types'

function endDraft({ state }: Game) {
  state.draft = []
  state.pendingCard = null
  state.day++
  state.tick = 0
  state.phase = 'battle'
}

export function pickCard(g: Game, card: Card) {
  const { state } = g
  if (state.phase !== 'draft') return
  if (card.target === null) {
    applyCard(state, card)
    endDraft(g)
  } else {
    state.pendingCard = state.pendingCard?.id === card.id ? null : card
  }
}

export function chooseCardTarget(g: Game, targetId: string) {
  const { state } = g
  if (!state.pendingCard) return
  if (applyCard(state, state.pendingCard, targetId)) endDraft(g)
}

export function skipDraft(g: Game) {
  if (g.state.phase === 'draft') endDraft(g)
}

export function cancelPendingCard({ state }: Game) {
  state.pendingCard = null
}
