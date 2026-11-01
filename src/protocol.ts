import type {FrameStats} from './rollingFrameCounter.ts'

const prefix = 'three-fiber-universal-fps-overlay'

// events between the MAIN world content script and the isolated bridge, details are JSON strings
export const helloEvent = `${prefix}:hello`
export const settingsEvent = `${prefix}:settings`
export const statsEvent = `${prefix}:stats`

export interface StatsMessage {
  dark?: boolean
  stats: FrameStats | null
  type: 'stats'
}

const finiteOrUndefined = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined

export const normalizeStats = (value: unknown): FrameStats | null => {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const input = value as Record<string, unknown>
  const fps = finiteOrUndefined(input.fps)
  if (fps === undefined) {
    return null
  }
  return {
    fps,
    fps95: finiteOrUndefined(input.fps95),
    frameWorkMs: finiteOrUndefined(input.frameWorkMs),
    gpuFrameMs: finiteOrUndefined(input.gpuFrameMs),
  }
}
