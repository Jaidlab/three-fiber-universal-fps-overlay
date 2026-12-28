import type {FrameStats} from './FrameCounter.ts'

const prefix = 'three-fiber-universal-fps-overlay'
// Event details travel as JSON because the page and the isolated world don’t share objects.
export const helloEvent = `${prefix}:hello`
export const settingsEvent = `${prefix}:settings`
export const statsEvent = `${prefix}:stats`

export interface StatsMessage {
  isDark: boolean
  stats: FrameStats | null
}

/** The page can dispatch these events as well, so details can be anything. */
export const parseDetail = (event: Event): unknown => {
  const {detail} = event as CustomEvent<unknown>
  if (typeof detail !== 'string') {
    return
  }
  try {
    return JSON.parse(detail)
  } catch {}
}
const measurement = (value: unknown) => {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}
export const normalizeStats = (value: unknown): FrameStats | null => {
  const input = (value ?? {}) as Partial<Record<keyof FrameStats, unknown>>
  const fps = measurement(input.fps)
  return fps === undefined ? null : {
    fps,
    fps95: measurement(input.fps95),
    frameWorkMs: measurement(input.frameWorkMs),
    gpuFrameMs: measurement(input.gpuFrameMs),
  }
}
