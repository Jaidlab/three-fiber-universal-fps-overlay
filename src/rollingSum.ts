export default class RollingSum {
  #head = 0
  #samples: Array<{
    at: number
    value: number
  }> = []
  readonly #windowMs: number

  constructor(windowMs = 1000) {
    this.#windowMs = windowMs
  }

  add(timestamp: number, value: number) {
    this.#samples.push({
      at: timestamp,
      value,
    })
  }

  // undefined while there are no samples in the window
  sum(timestamp: number) {
    const cutoff = timestamp - this.#windowMs
    while (this.#head < this.#samples.length && this.#samples[this.#head].at < cutoff) {
      this.#head += 1
    }
    if (this.#head > 256 && this.#head > this.#samples.length / 2) {
      this.#samples = this.#samples.slice(this.#head)
      this.#head = 0
    }
    if (this.#head === this.#samples.length) {
      return
    }
    let total = 0
    for (let index = this.#head; index < this.#samples.length; index++) {
      total += this.#samples[index].value
    }
    return total
  }
}
