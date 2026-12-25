import { col, row } from '@/game/battlefield'
import type { Defender, Ladder, Raid, Raider } from '@/game/types'

interface Point {
  x: number
  y: number
}

interface Figure extends Point {
  id: string
  image: string
  defender: boolean
  carrying: boolean
}

export interface BattleFrame {
  attack: string
  step: number
  figures: Figure[]
  shots: Raid['shots']
}

interface Flight extends Point {
  dx: number
  dy: number
  age: number
}

export const FLIGHT_STEPS = 5
const LAUNCH_SPREAD = 3 // 0–150 ms at 1×, measured on the same clock as flight.

// The assigned squad may still be on its way to a dropped ladder.
export function carryingLadder(ladder: Ladder, enemy: Raider) {
  if (ladder.raised || ladder.carrier !== enemy.id || enemy.queued) return false
  if (ladder.bearer !== undefined)
    return enemy.members?.some((m) => m.id === ladder.bearer && m.hp > 0 && m.cell === ladder.cell)
  return enemy.cell === ladder.cell
}

/** Copy coordinates now: simulation updates may mutate the same members in place. */
export function squadFigures(
  id: string,
  squad: Raider | Defender,
  image: string,
  ladder?: Ladder,
): Figure[] {
  if ('queued' in squad && squad.queued) return []
  const defender = !('id' in squad)
  const figures: Figure[] = []
  if (squad.members) {
    for (const member of squad.members) {
      if (member.hp <= 0) continue
      const { id, x, y } = member
      const carrying = !!ladder && (ladder.bearer ? ladder.bearer === id : !figures.length)
      figures.push({ id, x, y, image, defender, carrying })
    }
  } else {
    for (let i = 0; i < squad.soldiers; i++) {
      const x = col(squad.cell) + ((i % 3) + 0.5) / 3
      const y = row(squad.cell) + (Math.floor(i / 3) + 0.5) / 3
      figures.push({ id: `${id}:${i}`, x, y, image, defender, carrying: !!ladder && !i })
    }
  }
  return figures
}

/** Local to one visible map. Time is measured in fractional simulation steps. */
export class BattleMotion {
  figures: Figure[] = []
  flights: Flight[] = []
  private moves: { figure: Figure; to: Point; dx: number; dy: number }[] = []
  private progress = 1
  private attack?: string
  private step = 0
  private last = 0
  private duration = 0

  get moving() {
    return this.moves.length > 0 || this.flights.length > 0
  }

  update(frame: BattleFrame | undefined, animate: boolean) {
    const next = frame && animate && frame.attack === this.attack && frame.step > this.step
    this.moves.length = 0
    this.progress = 0
    if (next) {
      const previous = new Map(this.figures.map((f) => [f.id, f]))
      this.figures = frame.figures.map((to) => {
        const from = previous.get(to.id)
        if (!from || (from.x === to.x && from.y === to.y)) return to
        const figure = { ...to, x: from.x, y: from.y }
        this.moves.push({ figure, to, dx: to.x - from.x, dy: to.y - from.y })
        return figure
      })
      for (const shot of frame.shots) {
        const launch = shot.step ?? frame.step
        // Retained shots already in view keep flying; never replay them on entry.
        if (launch <= this.step || frame.step - launch >= FLIGHT_STEPS) continue
        const x = shot.x ?? col(shot.from) + 0.5
        const y = shot.y ?? row(shot.from) + 0.5
        const dx = (shot.endX ?? col(shot.to) + 0.5) - x
        const dy = (shot.endY ?? row(shot.to) + 0.5) - y
        // Roll once on the visible map, never in the campaign or forecast RNG.
        const delay = Math.random() * LAUNCH_SPREAD
        this.flights.push({ x, y, dx, dy, age: frame.step - launch - delay })
      }
    } else {
      this.figures = frame?.figures ?? []
      this.flights.length = 0
    }
    this.attack = frame?.attack
    this.step = frame?.step ?? 0
  }

  /** Settle elapsed time at the old speed. A zero duration freezes the view. */
  advance(now: number, duration = this.duration) {
    const steps = this.duration ? (now - this.last) / this.duration : 0
    this.last = now
    this.duration = duration
    if (!steps || !this.moving) return
    this.progress = Math.min(1, this.progress + steps)
    for (const { figure, to, dx, dy } of this.moves) {
      figure.x = to.x - (1 - this.progress) * dx
      figure.y = to.y - (1 - this.progress) * dy
    }
    if (this.progress === 1) this.moves.length = 0
    for (const flight of this.flights) flight.age += steps
    if (this.flights.some((f) => f.age >= FLIGHT_STEPS))
      this.flights = this.flights.filter((f) => f.age < FLIGHT_STEPS)
  }
}
