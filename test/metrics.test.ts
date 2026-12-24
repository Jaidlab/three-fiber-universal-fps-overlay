import {expect, test} from 'bun:test'

import {getMetric} from '#src/metrics/index.ts'
import {normalizeStats} from '#src/protocol.ts'
import {defaultSettings, normalizeSettings} from '#src/settings.ts'

test('every metric has a full and a compact form', () => {
  const stats = {
    fps: 60,
    fps95: 47.6,
    frameWorkMs: 16.666,
    gpuFrameMs: 58.8,
  }
  const forms = (['fps', 'fps95', 'ms', 'gpu'] as const).map(id => [getMetric(id).formatLabel(stats), getMetric(id).formatCompact(stats)])
  expect(forms).toEqual([['60 FPS', '60'], ['48 FPS95', '48'], ['17 ms', '17'], ['59 ms GPU', '59']])
})
test.each([
  [4.16, '4.2'],
  [9.94, '9.9'],
  [9.96, '10'],
  [999.4, '999'],
  [999.6, '1s'],
  [500_000, '99s'],
])('%p ms fit onto the icon as %s', (frameWorkMs, text) => {
  expect(getMetric('ms').formatCompact({
    fps: 1,
    frameWorkMs,
  })).toBe(text)
})
test('missing values are dashes and judged by the frame rate', () => {
  const stats = {fps: 17}
  expect(getMetric('ms').formatLabel(stats)).toBe('– ms')
  expect(getMetric('gpu').formatLabel(stats)).toBe('– ms GPU')
  expect(getMetric('gpu').getFpsEquivalent(stats)).toBe(17)
})
test('frame times are judged by the frame rate they would allow', () => {
  expect(getMetric('gpu').getFpsEquivalent({
    fps: 17,
    gpuFrameMs: 50,
  })).toBe(20)
})
test('unknown settings fall back to the defaults', () => {
  expect(normalizeSettings()).toEqual(defaultSettings)
  expect(normalizeSettings({
    display: 'overlay',
    metric: 'nope',
  })).toEqual({
    display: 'overlay',
    metric: defaultSettings.metric,
  })
})
test('stats forged by a page are reduced to plausible numbers', () => {
  expect(normalizeStats({
    fps: 60,
    fps95: 'fast',
    frameWorkMs: -1,
    other: 'SECRET',
  })).toEqual({fps: 60})
  for (const value of [undefined, null, 'text', {fps: Number.NaN}]) {
    expect(normalizeStats(value)).toBeNull()
  }
})
