import type {FrameStats} from '../rollingFrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class FrameTimeMetric extends Metric {
  id = 'ms' as const
  title = 'Frame time (average ms per frame)'
  unit = 'ms'
  formatCompactValue(value: number) {
    return value < 10 ? value.toFixed(1) : String(Math.round(value))
  }
  formatValue(value: number) {
    return value < 100 ? value.toFixed(1) : String(Math.round(value))
  }
  getFpsEquivalent(stats: FrameStats) {
    if (stats.frameTimeMs === undefined) {
      return stats.fps
    }
    return 1000 / stats.frameTimeMs
  }
  getValue(stats: FrameStats) {
    return stats.frameTimeMs
  }
}
