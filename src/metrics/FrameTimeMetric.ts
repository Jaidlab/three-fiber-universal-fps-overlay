import type {FrameStats} from '../rollingFrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class FrameTimeMetric extends Metric {
  id = 'ms' as const
  title = 'Frame time (ms of page work per rendered frame)'
  unit = 'ms'
  formatCompactValue(value: number) {
    return value < 10 ? value.toFixed(1) : String(Math.round(value))
  }
  formatValue(value: number) {
    return value < 100 ? value.toFixed(1) : String(Math.round(value))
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
