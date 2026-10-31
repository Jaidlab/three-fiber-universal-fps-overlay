import type {FrameStats} from '../rollingFrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class FpsMetric extends Metric {
  id = 'fps' as const
  idleLabel = 'FPS'
  title = 'FPS (frames in the last second)'
  unit = 'FPS'
  getValue(stats: FrameStats) {
    return stats.fps
  }
}
