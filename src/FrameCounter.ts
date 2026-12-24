import {RollingWindow} from './RollingWindow.ts'

export interface FrameStats {
  fps: number
  fps95?: number
  frameWorkMs?: number
  gpuFrameMs?: number
}

export const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0)

/** the frames one canvas rendered in the last second and the work the page did for them */
export class FrameCounter {
  readonly #frames = new RollingWindow<number>
  readonly #work = new RollingWindow<number>
  recordFrame(at: number) {
    this.#frames.add(at, at)
  }
  recordWork(at: number, duration: number) {
    this.#work.add(at, duration)
  }
  stats(now: number): FrameStats {
    const frames = this.#frames.read(now)
    const work = this.#work.read(now)
    const intervals = frames.slice(1).map((at, index) => at - frames[index]).toSorted((a, b) => a - b)
    const slowInterval = intervals.at(Math.ceil(intervals.length * 0.95) - 1)
    return {
      fps: frames.length,
      fps95: slowInterval ? 1000 / slowInterval : undefined,
      frameWorkMs: work.length ? sum(work) / work.length : undefined,
    }
  }
}
