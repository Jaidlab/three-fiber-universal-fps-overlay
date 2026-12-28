import {expect, test} from 'bun:test'

import {normalizeStats, parseDetail, statsEvent} from '#src/protocol.ts'
import {defaultSettings, normalizeSettings} from '#src/settings.ts'

test('settings accept only known choices and fall back independently', () => {
  expect(normalizeSettings()).toEqual(defaultSettings)
  expect(normalizeSettings({
    display: 'overlay',
    metric: 'toString',
  })).toEqual({
    display: 'overlay',
    metric: defaultSettings.metric,
  })
  expect(normalizeSettings({
    display: '__proto__',
    metric: 'gpu',
  })).toEqual({
    display: defaultSettings.display,
    metric: 'gpu',
  })
})
const parse = (detail: unknown) => parseDetail(new CustomEvent(statsEvent, {detail}))
test('only JSON strings cross the page bridge', () => {
  const report = {fps: 60}
  expect(parse(JSON.stringify(report))).toEqual(report)
  expect(parse('not JSON')).toBeUndefined()
  expect(parse({toString: () => JSON.stringify(report)})).toBeUndefined()
})
test('page reports need a valid FPS and retain only finite, nonnegative measurements', () => {
  expect(normalizeStats({
    fps: 60,
    fps95: 'fast',
    frameWorkMs: -1,
    gpuFrameMs: 0,
    other: 'ignored',
  })).toEqual({
    fps: 60,
    gpuFrameMs: 0,
  })
  for (const fps of [undefined, '60', -1, Number.NaN, Infinity]) {
    expect(normalizeStats({fps})).toBeNull()
  }
  expect(normalizeStats(null)).toBeNull()
})
