export interface FrameStats {
  fps: number
  fps95?: number
  frameTimeMs?: number
}

export default class RollingFrameCounter {
  #head = 0
  #samples: Array<number> = []
  readonly #windowMs: number

  constructor(windowMs = 1000) {
    this.#windowMs = windowMs
  }

  count(timestamp: number) {
    this.#prune(timestamp)
    return this.#samples.length - this.#head
  }

  record(timestamp: number) {
    this.#samples.push(timestamp)
  }

  stats(timestamp: number): FrameStats {
    const fps = this.count(timestamp)
    const intervals: Array<number> = []
    for (let index = this.#head + 1; index < this.#samples.length; index++) {
      intervals.push(this.#samples[index] - this.#samples[index - 1])
    }
    if (intervals.length === 0) {
      return {fps}
    }
    const frameTimeMs = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length
    intervals.sort((a, b) => a - b)
    const p95Interval = intervals[Math.ceil(intervals.length * 0.95) - 1]
    return {
      fps,
      fps95: p95Interval > 0 ? 1000 / p95Interval : undefined,
      frameTimeMs,
    }
  }

  #prune(timestamp: number) {
    const cutoff = timestamp - this.#windowMs
    while (this.#head < this.#samples.length && this.#samples[this.#head] < cutoff) {
      this.#head += 1
    }
    if (this.#head > 256 && this.#head > this.#samples.length / 2) {
      this.#samples = this.#samples.slice(this.#head)
      this.#head = 0
    }
  }
}
