import {expect, test} from 'bun:test'

import {metrics} from '#src/metrics/index.ts'
import {drawPixelText} from '#src/pixelFont.ts'

const stats = {
  fps: 144,
  fps95: 47.6,
  frameWorkMs: 4.16,
  gpuFrameMs: 50,
}
test('labels distinguish FPS, low FPS, page work and GPU work', () => {
  expect(metrics.fps.formatLabel(stats)).toMatch(/^144\sFPS$/)
  expect(metrics.fps95.formatLabel(stats)).toMatch(/^48\sFPS95$/)
  expect(metrics.ms.formatLabel(stats)).toMatch(/^4\.2\sms$/)
  expect(metrics.gpu.formatLabel(stats)).toMatch(/^50\sms GPU$/)
})
test('the smallest toolbar icon can display every metric, including idle and missing values', () => {
  for (const metric of Object.values(metrics)) {
    for (const text of [metric.idleLabel, metric.format(stats), metric.format({fps: 0})]) {
      expect(drawPixelText(() => {}, text, 16)).toBeTrue()
    }
  }
})
const formatMs = (frameWorkMs: number) => metrics.ms.format({
  fps: 1,
  frameWorkMs,
})
test('frame times round across digit and unit boundaries without overflowing the icon', () => {
  expect(formatMs(9.96)).toBe('10')
  expect(formatMs(999.4)).toBe('999')
  expect(formatMs(999.6)).toBe('1s')
  expect(drawPixelText(() => {}, formatMs(500_000), 16)).toBeTrue()
})
test('frame time colors reflect throughput and fall back to FPS without a measurement', () => {
  expect(metrics.ms.getFpsEquivalent(stats)).toBeCloseTo(1000 / stats.frameWorkMs)
  expect(metrics.gpu.getFpsEquivalent(stats)).toBe(20)
  const missing = {fps: 17}
  for (const metric of [metrics.ms, metrics.gpu]) {
    expect(metric.format(missing)).toBe('–')
    expect(metric.getFpsEquivalent(missing)).toBe(missing.fps)
  }
})
