import type {FrameStats} from '../FrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class FrameTimeMetric extends Metric {
  idleLabel = 'MS'
  unit = 'ms'
  formatLabel(stats: FrameStats) {
    const text = this.format(stats)
    return text.endsWith('s') ? `${text.slice(0, -1)} s` : `${text} ${this.unit}`
  }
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
    const duration = this.getValue(stats)
    // Color reflects the frame rate this workload would allow, even under vsync.
    return duration === undefined ? stats.fps : 1000 / Math.max(duration, 0.001)
  }
  getValue(stats: FrameStats) {
    return stats.frameWorkMs
  }
}
