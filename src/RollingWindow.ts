/** Samples must arrive in time order. Prune on writes too, since a page can submit GPU work without rendering a canvas. */
export class RollingWindow<T extends {at: number}> {
  readonly #samples: Array<T> = []
  add(sample: T) {
    this.#prune(sample.at)
    this.#samples.push(sample)
  }
  /** live view, not a snapshot */
  read(now: number): ReadonlyArray<T> {
    this.#prune(now)
    return this.#samples
  }
  #prune(now: number) {
    const cutoff = now - 1000
    let expired = 0
    while (expired < this.#samples.length && this.#samples[expired].at <= cutoff) {
      expired++
    }
    if (expired) {
      this.#samples.splice(0, expired)
    }
  }
}
