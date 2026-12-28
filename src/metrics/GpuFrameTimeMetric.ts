import type {FrameStats} from '../FrameCounter.ts'

import {FrameTimeMetric} from './FrameTimeMetric.ts'

export class GpuFrameTimeMetric extends FrameTimeMetric {
  idleLabel = 'GPU'
  formatLabel(stats: FrameStats) {
    return `${super.formatLabel(stats)} GPU`
  }
  getValue(stats: FrameStats) {
    return stats.gpuFrameMs
  }
}
