export const displayModes = {
  icon: 'Toolbar icon',
  badge: 'Toolbar badge',
  overlay: 'Canvas overlay',
} as const

export type DisplayMode = keyof typeof displayModes

export type MetricId = 'fps95' | 'fps' | 'gpu' | 'ms'

export interface Settings {
  display: DisplayMode
  metric: MetricId
}

export const defaultSettings: Settings = {
  display: 'icon',
  metric: 'fps',
}

const pick = <T extends string>(value: unknown, allowed: ReadonlyArray<T>, fallback: T) => allowed.find(item => item === value) ?? fallback
export const normalizeSettings = (value?: unknown): Settings => {
  const {display, metric} = (value ?? {}) as Partial<Record<keyof Settings, unknown>>
  return {
    display: pick(display, Object.keys(displayModes) as Array<DisplayMode>, defaultSettings.display),
    metric: pick(metric, ['fps', 'fps95', 'ms', 'gpu'], defaultSettings.metric),
  }
}

export const readSettings = async () => normalizeSettings(await chrome.storage.sync.get())
