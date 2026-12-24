/** values of the last moments, forgotten once they are older than the window */
export class RollingWindow<T> {
  readonly #duration: number
  readonly #samples: Array<{
    at: number
    value: T
  }> = []
  constructor(duration = 1000) {
    this.#duration = duration
  }
  add(at: number, value: T) {
    this.#samples.push({
      at,
      value,
    })
    this.#prune(at)
  }
  read(now: number) {
    this.#prune(now)
    return this.#samples.map(({value}) => value)
  }
  #prune(now: number) {
    const outdated = this.#samples.findIndex(({at}) => at >= now - this.#duration)
    this.#samples.splice(0, outdated === -1 ? this.#samples.length : outdated)
  }
}
