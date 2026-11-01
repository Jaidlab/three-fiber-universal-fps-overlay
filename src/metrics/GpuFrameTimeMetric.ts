import type {FrameStats} from '../rollingFrameCounter.ts'

import {FrameTimeMetric} from './FrameTimeMetric.ts'

export class GpuFrameTimeMetric extends FrameTimeMetric {
  id = 'gpu' as const
  idleLabel = 'GPU'
  title = 'GPU frame time (ms of GPU work per rendered frame, WebGPU only)'
  formatLabel(stats: FrameStats) {
    return `${super.formatLabel(stats)} GPU`
  }
  getFpsEquivalent(stats: FrameStats) {
    if (stats.gpuFrameMs === undefined) {
      return stats.fps
    }
    return 1000 / Math.max(stats.gpuFrameMs, 0.001)
  }
  getValue(stats: FrameStats) {
    return stats.gpuFrameMs
  }
}
