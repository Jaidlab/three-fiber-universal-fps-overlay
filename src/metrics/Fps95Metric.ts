import type {FrameStats} from '../FrameCounter.ts'

import {Metric} from './base/Metric.ts'

export class Fps95Metric extends Metric {
  idleLabel = 'F95'
  unit = 'FPS95'
  getValue(stats: FrameStats) {
    return stats.fps95
  }
}
