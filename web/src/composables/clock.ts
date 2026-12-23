export interface ClockOptions {
  /** Real milliseconds per tick. A change applies from the next `wake()` or timer step on. */
  interval: () => number
  /** Whether time runs. A pause freezes fractional progress until the next wake. */
  running: () => boolean
  tick: () => void
  now?: () => number
  /** Most ticks run at once after the timer was late, the rest of the backlog is dropped. */
  maxCatchUp?: number
}

export interface Clock {
  start(): void
  stop(): void
  /** Runs the ticks that are due and reschedules. Call it when the speed or `running` changes. */
  wake(): void
}

/**
 * Tick loop that measures real elapsed time instead of trusting the timer, so a late timer
 * (busy main thread, throttled tab) still runs the ticks it owes, up to `maxCatchUp`.
 */
export function createClock({
  interval,
  running,
  tick,
  now = () => performance.now(),
  maxCatchUp = 4,
}: ClockOptions): Clock {
  let last = 0
  /** Interval in effect since `last`. */
  let ms = 0
  let fraction = 0
  let wasRunning = false
  let started = false
  let advancing = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function wake() {
    // A tick can synchronously change the speed or pause the game.
    if (!started || advancing) return
    clearTimeout(timer)
    advancing = true
    try {
      const t = now()
      if (wasRunning) fraction += (t - last) / ms
      last = t
      // Avoid losing a step when fractional intervals sum to just under an integer.
      const due = Math.floor(fraction + 1e-9)
      fraction = Math.max(0, fraction - due)
      for (let i = 0; i < Math.min(due, maxCatchUp) && started && running(); i++) tick()

      wasRunning = started && running()
      if (!wasRunning) return
      ms = interval()
      const delay = (1 - fraction) * ms - (now() - last)
      timer = setTimeout(wake, Math.max(1, delay))
    } finally {
      advancing = false
    }
  }

  return {
    start() {
      started = true
      fraction = 0
      wasRunning = false
      wake()
    },
    stop() {
      started = false
      clearTimeout(timer)
    },
    wake,
  }
}
