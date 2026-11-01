import type {FrameStats} from '../rollingFrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class FrameTimeMetric extends Metric {
  id: 'gpu' | 'ms' = 'ms'
  idleLabel = 'MS'
  title = 'Frame time (ms of page work per rendered frame)'
  unit = 'ms'
  formatLabel(stats: FrameStats) {
    const text = this.format(stats)
    return text.endsWith('s') ? text : `${text} ${this.unit}`
  }
  // d.d below 10 ms, integer ms up to 999, then whole seconds capped at 99s
  formatValue(value: number) {
    if (value < 9.95) {
      return value.toFixed(1)
    }
    if (Math.round(value) < 1000) {
      return String(Math.round(value))
    }
    return `${Math.min(99, Math.round(value / 1000))}s`
  }
  getFpsEquivalent(stats: FrameStats) {
    if (stats.frameWorkMs === undefined) {
      return stats.fps
    }
    // judged by headroom: work that would still allow this many frames per second
    return 1000 / Math.max(stats.frameWorkMs, 0.001)
  }
  getValue(stats: FrameStats) {
    return stats.frameWorkMs
  }
}
