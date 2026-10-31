import type {FrameStats} from '../rollingFrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class Fps95Metric extends Metric {
  id = 'fps95' as const
  idleLabel = 'F95'
  title = 'FPS95 (5% low, from 95th percentile frame time)'
  unit = 'FPS95'
  getValue(stats: FrameStats) {
    return stats.fps95
  }
}
