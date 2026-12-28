import type {FrameStats} from '../../FrameCounter.ts'

export abstract class Metric {
  // shown in the toolbar icon while there is no canvas to measure
  abstract readonly idleLabel: string
  abstract readonly unit: string
  format(stats: FrameStats) {
    const value = this.getValue(stats)
    return value === undefined ? '–' : this.formatValue(value)
  }
  formatLabel(stats: FrameStats) {
    return `${this.format(stats)} ${this.unit}`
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
