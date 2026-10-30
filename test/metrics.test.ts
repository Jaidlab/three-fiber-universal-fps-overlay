import {expect, test} from 'bun:test'

import {getMetric} from '#src/metrics/index.ts'
import RollingFrameCounter from '#src/rollingFrameCounter.ts'
import {defaultSettings, normalizeSettings} from '#src/settings.ts'

const record = (counter: RollingFrameCounter, intervals: Array<number>) => {
  let timestamp = 0
  counter.record(timestamp)
  for (const interval of intervals) {
    timestamp += interval
    counter.record(timestamp)
  }
  return timestamp
}

test('derives average frame time and 5% low FPS from frame intervals', () => {
  const counter = new RollingFrameCounter(1000)
  const intervals = Array.from({length: 40}, (_, index) => [7, 23, 31].includes(index) ? 50 : 20)
  const end = record(counter, intervals)
  const stats = counter.stats(end)
  expect(stats.fps).toBe(41)
  expect(stats.frameTimeMs).toBeCloseTo((37 * 20 + 3 * 50) / 40)
  expect(stats.fps95).toBe(20)
})
test('has no interval metrics with fewer than two frames', () => {
  const counter = new RollingFrameCounter(1000)
  counter.record(0)
  expect(counter.stats(0)).toEqual({fps: 1})
  expect(getMetric('ms').formatLabel(counter.stats(0))).toBe('– ms')
  expect(getMetric('fps95').formatLabel(counter.stats(0))).toBe('– FPS95')
})
test('formats every metric', () => {
  const stats = {fps: 60, fps95: 47.6, frameTimeMs: 16.666}
  expect(getMetric('fps').formatLabel(stats)).toBe('60 FPS')
  expect(getMetric('fps95').formatLabel(stats)).toBe('48 FPS95')
  expect(getMetric('ms').formatLabel(stats)).toBe('16.7 ms')
  expect(getMetric('ms').formatCompact(stats)).toBe('17')
  expect(getMetric('ms').formatCompact({fps: 240, frameTimeMs: 4.16})).toBe('4.2')
  expect(getMetric('ms').getFpsEquivalent(stats)).toBeCloseTo(60, 0)
})
test('falls back to defaults for unknown settings', () => {
  expect(normalizeSettings(undefined)).toEqual(defaultSettings)
  expect(normalizeSettings({display: 'overlay', metric: 'nope'})).toEqual({display: 'overlay', metric: 'fps'})
  expect(normalizeSettings({display: 'badge', metric: 'ms'})).toEqual({display: 'badge', metric: 'ms'})
})
