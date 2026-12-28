import type {FrameStats} from '../FrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class FpsMetric extends Metric {
  idleLabel = 'FPS'
  unit = 'FPS'
  getValue(stats: FrameStats) {
    return stats.fps
  }
}
