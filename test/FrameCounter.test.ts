import {expect, test} from 'bun:test'

import {FrameCounter} from '#src/FrameCounter.ts'
import {RollingWindow} from '#src/RollingWindow.ts'

const countFrames = (intervals: ReadonlyArray<number>) => {
  const counter = new FrameCounter
  let at = 0
  counter.recordFrame(at)
  for (const interval of intervals) {
    at += interval
    counter.recordFrame(at)
  }
  return counter.stats(at)
}
test('a rolling window forgets old values, also while nobody reads it', () => {
  const window = new RollingWindow<string>(1000)
  window.add(0, 'a')
  window.add(500, 'b')
  expect(window.read(1000)).toEqual(['a', 'b'])
  expect(window.read(1001)).toEqual(['b'])
  window.add(5000, 'c')
  expect(window.read(0)).toEqual(['c'])
})
test('an idle canvas falls to 0 FPS', () => {
  const counter = new FrameCounter
  counter.recordFrame(5000)
  expect(counter.stats(5000).fps).toBe(1)
  expect(counter.stats(6001)).toEqual({fps: 0})
})
test('FPS95 shows the slow frames that the average hides', () => {
  const intervals = Array.from({length: 40}, (_, index) => ([7, 23, 31].includes(index) ? 50 : 20))
  expect(countFrames(intervals)).toEqual({
    fps: 41,
    fps95: 20,
  })
})
test('page work is averaged per frame, no matter how far frames are apart', () => {
  const counter = new FrameCounter
  counter.recordWork(0, 3)
  counter.recordWork(400, 5)
  expect(counter.stats(500).frameWorkMs).toBe(4)
})
