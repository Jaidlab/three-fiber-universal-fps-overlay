export interface FrameStats {
  fps: number
  fps95?: number
  frameWorkMs?: number
  gpuFrameMs?: number
}

export default class RollingFrameCounter {
  #head = 0
  #samples: Array<number> = []
  readonly #windowMs: number
  #workHead = 0
  #workSamples: Array<{
    at: number
    ms: number
  }> = []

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

  // ms of page work (main thread JS) spent producing one rendered frame
  recordWork(timestamp: number, ms: number) {
    this.#workSamples.push({
      at: timestamp,
      ms,
    })
  }

  stats(timestamp: number): FrameStats {
    const fps = this.count(timestamp)
    const frameWorkMs = this.#averageWork(timestamp)
    const intervals: Array<number> = []
    for (let index = this.#head + 1; index < this.#samples.length; index++) {
      intervals.push(this.#samples[index] - this.#samples[index - 1])
    }
    if (intervals.length === 0) {
      return frameWorkMs === undefined ? {fps} : {
        fps,
        frameWorkMs,
      }
    }
    intervals.sort((a, b) => a - b)
    const p95Interval = intervals[Math.ceil(intervals.length * 0.95) - 1]
    return {
      fps,
      fps95: p95Interval > 0 ? 1000 / p95Interval : undefined,
      frameWorkMs,
    }
  }

  #averageWork(timestamp: number) {
    const cutoff = timestamp - this.#windowMs
    while (this.#workHead < this.#workSamples.length && this.#workSamples[this.#workHead].at < cutoff) {
      this.#workHead += 1
    }
    if (this.#workHead > 256 && this.#workHead > this.#workSamples.length / 2) {
      this.#workSamples = this.#workSamples.slice(this.#workHead)
      this.#workHead = 0
    }
    const count = this.#workSamples.length - this.#workHead
    if (count === 0) {
      return
    }
    let sum = 0
    for (let index = this.#workHead; index < this.#workSamples.length; index++) {
      sum += this.#workSamples[index].ms
    }
    return sum / count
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
