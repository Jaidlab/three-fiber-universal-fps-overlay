import type {FrameStats} from './FrameCounter.ts'
import type {Settings} from './settings.ts'

import {CanvasOverlay} from './CanvasOverlay.ts'
import {FrameCounter} from './FrameCounter.ts'
import {metrics} from './metrics/index.ts'
import {now, requestFrame} from './native.ts'
import {RollingWindow} from './RollingWindow.ts'
import {defaultSettings} from './settings.ts'

interface MonitoredCanvas {
  counter: FrameCounter
  lastFrame?: number
  overlay?: CanvasOverlay
}
const reportInterval = 250

export class PageMonitor {
  readonly #canvases = new Map<HTMLCanvasElement, MonitoredCanvas>
  readonly #createCanvas = (): MonitoredCanvas => {
    if (!this.#canvases.size) {
      requestFrame(this.#tick)
    }
    return {counter: new FrameCounter}
  }
  /** All callbacks of an animation frame share a timestamp, which can predate the actual draw calls. */
  #frame = -1
  /** WebGPU queues belong to the page rather than to a canvas. */
  readonly #gpuWork = new RollingWindow<{
    at: number
    duration: number
  }>
  #hasReported = false
  #isInCallback = false
  #lastReportAt = -Infinity
  readonly #rendered = new Set<FrameCounter>
  readonly #report: (stats: FrameStats | null) => void
  #settings = defaultSettings
  readonly #tick = (timestamp: number) => {
    this.#enterFrame(timestamp)
    for (const [element, {overlay}] of this.#canvases) {
      if (element.isConnected) {
        continue
      }
      overlay?.remove()
      this.#canvases.delete(element)
    }
    if (!this.#canvases.size) {
      if (this.#hasReported) {
        this.#hasReported = false
        this.#report(null)
      }
      return
    }
    const at = now()
    if (this.#settings.display === 'overlay') {
      const metric = metrics[this.#settings.metric]
      const gpuWorkMs = this.#gpuWorkMs(at)
      for (const [element, canvas] of this.#canvases) {
        canvas.overlay ??= new CanvasOverlay(element)
        canvas.overlay.show(metric.formatLabel(canvas.counter.stats(at, gpuWorkMs)))
      }
    } else if (at - this.#lastReportAt >= reportInterval) {
      this.#lastReportAt = at
      const busiest = this.#canvases.values().reduce((a, b) => (a.counter.fps(at) >= b.counter.fps(at) ? a : b))
      this.#hasReported = true
      this.#report(busiest.counter.stats(at, this.#gpuWorkMs(at)))
    }
    requestFrame(this.#tick)
  }
  #work = 0
  constructor(report: (stats: FrameStats | null) => void) {
    this.#report = report
  }
  addGpuWork(at: number, duration: number) {
    this.#gpuWork.add({
      at,
      duration,
    })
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
  markRender(element: HTMLCanvasElement) {
    const canvas = this.#canvases.getOrInsertComputed(element, this.#createCanvas)
    if (this.#isInCallback) {
      this.#rendered.add(canvas.counter)
    }
    if (canvas.lastFrame !== this.#frame) {
      canvas.lastFrame = this.#frame
      canvas.counter.recordFrame(now())
    }
  }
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
  #enterFrame(timestamp: number) {
    if (timestamp === this.#frame) {
      return
    }
    for (const counter of this.#rendered) {
      counter.recordWork(this.#work)
    }
    this.#rendered.clear()
    this.#work = 0
    this.#frame = timestamp
  }
  #gpuWorkMs(at: number) {
    const samples = this.#gpuWork.read(at)
    return samples.length ? samples.reduce((total, {duration}) => total + duration, 0) : undefined
  }
}
