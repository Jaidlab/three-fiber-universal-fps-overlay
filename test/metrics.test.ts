import {expect, test} from 'bun:test'

import {getMetric} from '#src/metrics/index.ts'
import RollingFrameCounter from '#src/rollingFrameCounter.ts'
import RollingSum from '#src/rollingSum.ts'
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
  const intervals = Array.from({length: 40}, (_, index) => ([7, 23, 31].includes(index) ? 50 : 20))
  const end = record(counter, intervals)
  const stats = counter.stats(end)
  expect(stats.fps).toBe(41)
  expect(stats.frameWorkMs).toBe(undefined)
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
  const stats = {
    fps: 60,
    fps95: 47.6,
    frameWorkMs: 16.666,
  }
  expect(getMetric('fps').formatLabel(stats)).toBe('60 FPS')
  expect(getMetric('fps95').formatLabel(stats)).toBe('48 FPS95')
  expect(getMetric('ms').formatLabel(stats)).toBe('17 ms')
  expect(getMetric('ms').formatCompact(stats)).toBe('17')
  const ms = getMetric('ms')
  expect(ms.formatCompact({
    fps: 1,
    frameWorkMs: 9.94,
  })).toBe('9.9')
  expect(ms.formatCompact({
    fps: 1,
    frameWorkMs: 9.96,
  })).toBe('10')
  expect(ms.formatCompact({
    fps: 1,
    frameWorkMs: 999.4,
  })).toBe('999')
  expect(ms.formatCompact({
    fps: 1,
    frameWorkMs: 999.6,
  })).toBe('1s')
  expect(ms.formatCompact({
    fps: 1,
    frameWorkMs: 42_000,
  })).toBe('42s')
  expect(ms.formatCompact({
    fps: 1,
    frameWorkMs: 500_000,
  })).toBe('99s')
  expect(ms.formatLabel({
    fps: 1,
    frameWorkMs: 2500,
  })).toBe('3s')
  expect(ms.formatLabel({
    fps: 1,
    frameWorkMs: 120,
  })).toBe('120 ms')
  expect(getMetric('ms').formatCompact({
    fps: 240,
    frameWorkMs: 4.16,
  })).toBe('4.2')
  expect(getMetric('ms').getFpsEquivalent(stats)).toBeCloseTo(60, 0)
})
test('falls back to defaults for unknown settings', () => {
  expect(normalizeSettings()).toEqual(defaultSettings)
  expect(normalizeSettings({
    display: 'overlay',
    metric: 'nope',
  })).toEqual({
    display: 'overlay',
    metric: 'fps',
  })
  expect(normalizeSettings({
    display: 'badge',
    metric: 'ms',
  })).toEqual({
    display: 'badge',
    metric: 'ms',
  })
})
test('averages page work per rendered frame independently of the frame interval', () => {
  const counter = new RollingFrameCounter(1000)
  for (let index = 0; index < 60; index++) {
    counter.record(index * 16.67)
    counter.recordWork(index * 16.67, index % 2 === 0 ? 3 : 5)
  }
  const stats = counter.stats(59 * 16.67)
  expect(stats.fps).toBe(60)
  expect(stats.frameWorkMs).toBeCloseTo(4)
  expect(getMetric('ms').format(stats)).toBe('4.0')
})
test('has a short idle label per metric', () => {
  expect([getMetric('fps').idleLabel, getMetric('fps95').idleLabel, getMetric('ms').idleLabel]).toEqual(['FPS', 'F95', 'MS'])
  expect(getMetric('gpu').idleLabel).toBe('GPU')
})
test('formats GPU frame time and sums busy time in a rolling window', () => {
  const gpu = getMetric('gpu')
  expect(gpu.formatLabel({
    fps: 17,
    gpuFrameMs: 58.8,
  })).toBe('59 ms GPU')
  expect(gpu.formatCompact({
    fps: 17,
    gpuFrameMs: 58.8,
  })).toBe('59')
  expect(gpu.formatLabel({fps: 17})).toBe('– ms GPU')
  expect(gpu.getFpsEquivalent({
    fps: 17,
    gpuFrameMs: 50,
  })).toBe(20)
  const sum = new RollingSum(1000)
  expect(sum.sum(0)).toBe(undefined)
  sum.add(0, 10)
  sum.add(500, 20)
  expect(sum.sum(900)).toBe(30)
  expect(sum.sum(1200)).toBe(20)
})
