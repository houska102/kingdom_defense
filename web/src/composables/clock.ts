export interface ClockOptions {
  /** Real milliseconds per tick. A change applies from the next `wake()` or timer step on. */
  interval: () => number
  /** Whether time runs. Time spent stopped is never caught up. */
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
  /** Ticks owed, the fraction is progress towards the next one. */
  let owed = 0
  let wasRunning = false
  let timer: ReturnType<typeof setTimeout> | undefined

  function advance() {
    const t = now()
    owed = running() && wasRunning ? owed + (t - last) / ms : 0
    last = t
    ms = interval()
    for (let ran = 0; running() && owed >= 1; ran++) {
      if (ran === maxCatchUp) {
        owed = 0
        break
      }
      owed -= 1
      tick()
    }
    wasRunning = running()
    if (!wasRunning) owed = 0
  }

  function loop() {
    advance()
    timer = setTimeout(loop, (1 - owed) * ms)
  }

  function stop() {
    clearTimeout(timer)
    timer = undefined
  }

  return {
    start() {
      stop()
      wasRunning = false
      loop()
    },
    stop,
    wake() {
      if (timer === undefined) return
      stop()
      loop()
    },
  }
}
