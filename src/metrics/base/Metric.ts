import type {FrameStats} from '../../rollingFrameCounter.ts'
import type {MetricId} from '../../settings.ts'

export abstract class Metric {
  abstract readonly id: MetricId
  // shown in the toolbar icon while there is no canvas to measure
  abstract readonly idleLabel: string
  abstract readonly title: string
  abstract readonly unit: string
  format(stats: FrameStats) {
    const value = this.getValue(stats)
    return value === undefined ? '–' : this.formatValue(value)
  }
  formatCompact(stats: FrameStats) {
    const value = this.getValue(stats)
    return value === undefined ? '–' : this.formatCompactValue(value)
  }
  // used where space is very tight, like the 16 px toolbar icon
  formatCompactValue(value: number) {
    return this.formatValue(value)
  }
  formatLabel(stats: FrameStats) {
    return `${this.format(stats)} ${this.unit}`
  }
  formatValue(value: number) {
    return String(Math.round(value))
  }
  // used for color coding, so every metric can be judged on the same scale
  getFpsEquivalent(stats: FrameStats) {
    return this.getValue(stats)
  }
  abstract getValue(stats: FrameStats): number | undefined
}
