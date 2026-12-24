import type {FrameStats} from './FrameCounter.ts'

const prefix = 'three-fiber-universal-fps-overlay'
// Events between the page’s world and the isolated one, whose details are JSON because the worlds don’t share objects.
export const helloEvent = `${prefix}:hello`
export const settingsEvent = `${prefix}:settings`
export const statsEvent = `${prefix}:stats`

/** what the bridge tells the service worker */
export interface StatsMessage {
  isDark: boolean
  stats: FrameStats | null
}

/** The page can dispatch these events as well, so details can be anything. */
export const parseDetail = (event: Event): unknown => {
  try {
    return JSON.parse(String((event as CustomEvent<unknown>).detail))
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
