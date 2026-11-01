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

const metricIds = new Set<unknown>(['fps', 'fps95', 'ms', 'gpu'] satisfies Array<MetricId>)

export const normalizeSettings = (value?: unknown): Settings => {
  const input = typeof value === 'object' && value !== null ? value as Partial<Record<keyof Settings, unknown>> : {}
  return {
    display: typeof input.display === 'string' && Object.hasOwn(displayModes, input.display) ? input.display as DisplayMode : defaultSettings.display,
    metric: metricIds.has(input.metric) ? input.metric as MetricId : defaultSettings.metric,
  }
}

export const readSettings = async () => normalizeSettings(await chrome.storage.sync.get(Object.keys(defaultSettings)))
