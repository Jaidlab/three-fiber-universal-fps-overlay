import type {FrameStats} from './FrameCounter.ts'
import type {Settings} from './settings.ts'

import {CanvasOverlay} from './CanvasOverlay.ts'
import {FrameCounter, sum} from './FrameCounter.ts'
import {getMetric} from './metrics/index.ts'
import {now, requestFrame} from './native.ts'
import {RollingWindow} from './RollingWindow.ts'
import {defaultSettings} from './settings.ts'

interface MonitoredCanvas {
  counter: FrameCounter
  /** the animation frame of its latest render */
  lastFrame?: number
  overlay?: CanvasOverlay
}
const reportInterval = 250

/** measures all canvases of a page, shows or reports the results and sleeps as long as nothing renders */
export class PageMonitor {
  readonly #canvases = new Map<HTMLCanvasElement, MonitoredCanvas>
  /** Animation frames are told apart by their timestamp, which all callbacks of a frame share. */
  #frame = Number.NaN
  /** WebGPU queues belong to the page rather than to a canvas, so their work is shared among all frames. */
  readonly #gpuWork = new RollingWindow<number>
  /** whether the latest report was about a canvas; pages that only render outside the document never have one */
  #hasReported = false
  #isInCallback = false
  #isTicking = false
  #lastReportAt = -Infinity
  /** canvases that rendered inside the callbacks of the current frame */
  readonly #rendered = new Set<MonitoredCanvas>
  readonly #report: (stats: FrameStats | null) => void
  #settings = defaultSettings
  readonly #tick = (timestamp: number) => {
    this.#enterFrame(timestamp)
    const removed = this.#canvases.entries().filter(([{isConnected}]) => !isConnected).toArray()
    for (const [element, {overlay}] of removed) {
      overlay?.remove()
      this.#canvases.delete(element)
    }
    if (!this.#canvases.size) {
      this.#isTicking = false
      if (this.#hasReported) {
        this.#hasReported = false
        this.#report(null)
      }
      return
    }
    if (this.#settings.display === 'overlay') {
      const metric = getMetric(this.#settings.metric)
      for (const [element, canvas] of this.#canvases) {
        canvas.overlay ??= new CanvasOverlay(element)
        canvas.overlay.show(metric.formatLabel(this.#statsOf(canvas, timestamp)))
      }
    } else if (timestamp - this.#lastReportAt >= reportInterval) {
      this.#lastReportAt = timestamp
      const [busiest] = Array.from(this.#canvases.values(), canvas => this.#statsOf(canvas, timestamp)).toSorted((a, b) => b.fps - a.fps)
      this.#hasReported = true
      this.#report(busiest)
    }
    requestFrame(this.#tick)
  }
  /** time spent in the page’s callbacks of the current frame */
  #work = 0
  /** @param report gets the busiest canvas a few times per second, and null once there is none left */
  constructor(report: (stats: FrameStats | null) => void) {
    this.#report = report
  }
  addGpuWork(at: number, duration: number) {
    this.#gpuWork.add(at, duration)
  }
  applySettings(settings: Settings) {
    this.#settings = settings
    this.#lastReportAt = -Infinity
    if (settings.display !== 'overlay') {
      for (const {overlay} of this.#canvases.values()) {
        overlay?.remove()
      }
    }
  }
  /** counts a frame, no matter how many draw calls it consists of */
  markRender(element: HTMLCanvasElement) {
    const canvas = this.#canvases.get(element) ?? this.#add(element)
    if (this.#isInCallback) {
      this.#rendered.add(canvas)
    }
    if (!Object.is(canvas.lastFrame, this.#frame)) {
      canvas.lastFrame = this.#frame
      canvas.counter.recordFrame(now())
    }
  }
  /** runs an animation frame callback of the page and measures it */
  runCallback(timestamp: number, callback: () => void) {
    this.#enterFrame(timestamp)
    const start = now()
    this.#isInCallback = true
    try {
      callback()
    } finally {
      this.#isInCallback = false
      this.#work += now() - start
    }
  }
  #add(element: HTMLCanvasElement) {
    const canvas: MonitoredCanvas = {counter: new FrameCounter}
    this.#canvases.set(element, canvas)
    if (!this.#isTicking) {
      this.#isTicking = true
      requestFrame(this.#tick)
    }
    return canvas
  }
  #enterFrame(timestamp: number) {
    if (timestamp === this.#frame) {
      return
    }
    for (const {counter} of this.#rendered) {
      counter.recordWork(now(), this.#work)
    }
    this.#rendered.clear()
    this.#work = 0
    this.#frame = timestamp
  }
  #statsOf({counter}: MonitoredCanvas, timestamp: number): FrameStats {
    const stats = counter.stats(timestamp)
    const gpuWork = this.#gpuWork.read(timestamp)
    return {
      ...stats,
      gpuFrameMs: gpuWork.length && stats.fps ? sum(gpuWork) / stats.fps : undefined,
    }
  }
}
