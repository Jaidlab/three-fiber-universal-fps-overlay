import {expect, test} from 'bun:test'

import {FrameCounter} from '#src/FrameCounter.ts'

test('a steady stream counts exactly one second of frames and expires when idle', () => {
  const counter = new FrameCounter
  for (let at = 0; at <= 1000; at += 20) {
    counter.recordFrame(at)
  }
  expect(counter.stats(1000).fps).toBe(50)
  expect(counter.stats(2000)).toEqual({fps: 0})
})
test('FPS95 uses the nearest-rank interval rather than the average or worst frame', () => {
  const counter = new FrameCounter
  let at = 0
  counter.recordFrame(at)
  for (const interval of [...Array.from({length: 37}, () => 20), 40, 50, 90]) {
    at += interval
    counter.recordFrame(at)
  }
  expect(counter.stats(at).fps95).toBe(25)
})
test('page work expires with its frame and excludes only unmeasured frames from the average', () => {
  const counter = new FrameCounter
  counter.recordFrame(0)
  counter.recordWork(8)
  counter.recordFrame(300)
  counter.recordFrame(400)
  counter.recordWork(0)
  expect(counter.stats(500).frameWorkMs).toBe(4)
  expect(counter.stats(1000).frameWorkMs).toBe(0)
  expect(counter.stats(1400).frameWorkMs).toBeUndefined()
})
test('GPU work is shared across rendered frames but never reported for an idle canvas', () => {
  const counter = new FrameCounter
  counter.recordFrame(0)
  counter.recordFrame(10)
  expect(counter.stats(10, 12).gpuFrameMs).toBe(6)
  expect(counter.stats(1010, 12).gpuFrameMs).toBeUndefined()
})
