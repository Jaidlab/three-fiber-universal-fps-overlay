import {RollingWindow} from './RollingWindow.ts'

export interface FrameStats {
  fps: number
  fps95?: number
  frameWorkMs?: number
  gpuFrameMs?: number
}

interface RenderedFrame {
  at: number
  workMs?: number
}

export class FrameCounter {
  readonly #frames = new RollingWindow<RenderedFrame>
  #latest?: RenderedFrame
  fps(now: number) {
    return this.#frames.read(now).length
  }
  recordFrame(at: number) {
    this.#latest = {at}
    this.#frames.add(this.#latest)
  }
  // The total callback time is only known at the start of the next animation frame.
  recordWork(duration: number) {
    if (this.#latest) {
      this.#latest.workMs = duration
    }
  }
  stats(now: number, gpuWorkMs?: number): FrameStats {
    const frames = this.#frames.read(now)
    const intervals: Array<number> = []
    let totalWorkMs = 0
    let measuredFrames = 0
    for (const [index, {at, workMs}] of frames.entries()) {
      if (index > 0) {
        intervals.push(at - frames[index - 1].at)
      }
      if (workMs === undefined) {
        continue
      }
      totalWorkMs += workMs
      measuredFrames++
    }
    const slowInterval = intervals.toSorted((a, b) => a - b).at(Math.ceil(intervals.length * 0.95) - 1)
    return {
      fps: frames.length,
      fps95: slowInterval ? 1000 / slowInterval : undefined,
      frameWorkMs: measuredFrames ? totalWorkMs / measuredFrames : undefined,
      gpuFrameMs: gpuWorkMs !== undefined && frames.length ? gpuWorkMs / frames.length : undefined,
    }
  }
}
