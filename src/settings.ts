export const displayModes = {
  icon: 'Toolbar icon',
  badge: 'Toolbar badge',
  overlay: 'Canvas overlay',
} as const

export const metricTitles = {
  fps: 'FPS (frames in the last second)',
  fps95: 'FPS95 (5% low, from 95th percentile frame time)',
  ms: 'Frame time (ms of page work per rendered frame)',
  gpu: 'GPU frame time (ms of GPU work per rendered frame, WebGPU only)',
} as const

export interface Settings {
  display: keyof typeof displayModes
  metric: keyof typeof metricTitles
}

export const defaultSettings: Settings = {
  display: 'icon',
  metric: 'fps',
}

const isChoice = <T extends object>(choices: T, key: unknown): key is keyof T => typeof key === 'string' && Object.hasOwn(choices, key)

export const normalizeSettings = (value?: unknown): Settings => {
  const {display, metric} = (value ?? {}) as Partial<Record<keyof Settings, unknown>>
  return {
    display: isChoice(displayModes, display) ? display : defaultSettings.display,
    metric: isChoice(metricTitles, metric) ? metric : defaultSettings.metric,
  }
}

export const readSettings = async () => normalizeSettings(await chrome.storage.sync.get<Settings>(defaultSettings))
