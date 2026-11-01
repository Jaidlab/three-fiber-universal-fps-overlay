import type {MetricId} from '../settings.ts'
import type {Metric} from './base/Metric.ts'

import {Fps95Metric} from './Fps95Metric.ts'
import {FpsMetric} from './FpsMetric.ts'
import {FrameTimeMetric} from './FrameTimeMetric.ts'
import {GpuFrameTimeMetric} from './GpuFrameTimeMetric.ts'

export const metrics: Record<MetricId, Metric> = {
  fps: new FpsMetric,
  fps95: new Fps95Metric,
  ms: new FrameTimeMetric,
  gpu: new GpuFrameTimeMetric,
}

export const getMetric = (id: MetricId) => metrics[id]

export type {Metric} from './base/Metric.ts'
