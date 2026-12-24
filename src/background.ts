import type {FrameStats} from './FrameCounter.ts'
import type {StatsMessage} from './protocol.ts'

import {getMetric, metrics} from './metrics/index.ts'
import {drawPixelText} from './pixelFont.ts'
import {defaultSettings, readSettings} from './settings.ts'

/** how long stats of a frame count without an update */
const lifetime = 1500
/** [on dark toolbars, on light toolbars] */
const palette = {
  good: ['#4ade80', '#15803d'],
  okay: ['#fbbf24', '#b45309'],
  bad: ['#f87171', '#b91c1c'],
  idle: ['#bdc1c6', '#5f6368'],
} as const
type Level = keyof typeof palette
interface Report {
  at: number
  stats: FrameStats
}
/** readable on both, for the time before any page has reported the theme */
const neutralGray = '#9aa0a6'
const {action, name} = chrome.runtime.getManifest() as chrome.runtime.ManifestV3
const defaultTitle = action?.default_title ?? name
/** the latest stats by tab and frame */
const reports = new Map<number, Map<number, Report>>
/** what each tab currently shows, so an unchanged icon isn’t set again */
const shown = new Map<number, string>
const expiryTimers = new Map<number, ReturnType<typeof setTimeout>>
const icons = new Map<string, Record<string, ImageData>>
let settings = defaultSettings
/** Service workers can’t query the color scheme, so pages report it. */
let isDark = true
const loadSettings = async () => {
  settings = await readSettings()
}
const ready = loadSettings()
const run = (work: Promise<unknown>) => {
  work.catch(console.error)
}
const levelOf = (fps: number): Level => {
  if (fps >= 55) {
    return 'good'
  }
  if (fps >= 30) {
    return 'okay'
  }
  return fps > 0 ? 'bad' : 'idle'
}
/** Writes straight into a pixel buffer. Any use of OffscreenCanvas in here can block while the GPU process is busy, for example with the very game being measured. */
function drawIcon(text: string, color: string, size: number) {
  const image = new ImageData(size, size)
  const pixel = [...Uint8Array.fromHex(color.slice(1)), 255]
  const fillRect = (left: number, top: number, width: number, height: number) => {
    for (let y = top; y < top + height; y++) {
      for (let x = left; x < left + width; x++) {
        image.data.set(pixel, (y * size + x) * 4)
      }
    }
  }
  if (!drawPixelText(fillRect, text, size)) {
    drawPixelText(fillRect, '–', size)
  }
  return image
}
function iconOf(text: string, color: string) {
  const key = `${text}|${color}`
  const icon = icons.get(key) ?? {
    16: drawIcon(text, color, 16),
    32: drawIcon(text, color, 32),
  }
  if (icons.size >= 512) {
    icons.clear()
  }
  icons.set(key, icon)
  return icon
}
/** the stats of the busiest frame in a tab */
function busiestStats(tabId: number) {
  const recent = [...reports.get(tabId)?.values() ?? []].filter(({at}) => Date.now() - at <= lifetime)
  return recent.toSorted((a, b) => b.stats.fps - a.stats.fps).at(0)?.stats
}
function appearanceOf(stats?: FrameStats) {
  const metric = getMetric(settings.metric)
  const level = stats ? levelOf(metric.getFpsEquivalent(stats) ?? 0) : 'idle'
  const isOnIcon = settings.display === 'icon'
  const [darkColor, lightColor] = palette[isOnIcon ? level : 'idle']
  return {
    badge: stats && !isOnIcon ? metric.format(stats) : '',
    badgeColor: palette[level][1],
    iconColor: isDark ? darkColor : lightColor,
    iconText: stats && isOnIcon ? metric.formatCompact(stats) : metric.idleLabel,
  }
}
async function render(tabId: number) {
  const stats = settings.display === 'overlay' ? undefined : busiestStats(tabId)
  const {badge, badgeColor, iconColor, iconText} = appearanceOf(stats)
  const key = [badge, badgeColor, iconColor, iconText].join('|')
  if (shown.get(tabId) === key) {
    return
  }
  shown.set(tabId, key)
  const labels = stats ? Object.values(metrics).map(metric => metric.formatLabel(stats)) : []
  try {
    await Promise.all([
      chrome.action.setIcon({
        tabId,
        imageData: iconOf(iconText, iconColor),
      }),
      chrome.action.setBadgeText({
        tabId,
        text: badge,
      }),
      chrome.action.setBadgeBackgroundColor({
        tabId,
        color: badgeColor,
      }),
      chrome.action.setBadgeTextColor({
        tabId,
        color: '#ffffff',
      }),
      chrome.action.setTitle({
        tabId,
        title: labels.length ? `${defaultTitle}\n${labels.join(' · ')}` : defaultTitle,
      }),
    ])
  } catch {
    // The tab is gone.
    shown.delete(tabId)
  }
}
async function handleStats(message: StatsMessage, {frameId = 0, tab}: chrome.runtime.MessageSender) {
  const tabId = tab?.id
  if (tabId === undefined) {
    return
  }
  await ready
  isDark = message.isDark
  const frames = reports.get(tabId) ?? new Map<number, Report>
  reports.set(tabId, frames)
  if (message.stats) {
    frames.set(frameId, {
      at: Date.now(),
      stats: message.stats,
    })
  } else {
    frames.delete(frameId)
  }
  clearTimeout(expiryTimers.get(tabId))
  expiryTimers.set(tabId, setTimeout(() => run(render(tabId)), lifetime + 50))
  await render(tabId)
}
async function showIdleIcon() {
  await ready
  await chrome.action.setIcon({imageData: iconOf(getMetric(settings.metric).idleLabel, neutralGray)})
}
async function applySettings() {
  await loadSettings()
  const tabIds = shown.keys().toArray()
  shown.clear()
  await showIdleIcon()
  await Promise.all(tabIds.map(render))
}
chrome.runtime.onStartup.addListener(() => run(showIdleIcon()))
chrome.runtime.onMessage.addListener((message: StatsMessage, sender) => run(handleStats(message, sender)))
chrome.action.onClicked.addListener(() => run(chrome.runtime.openOptionsPage()))
chrome.storage.sync.onChanged.addListener(() => run(applySettings()))
chrome.tabs.onRemoved.addListener(tabId => {
  reports.delete(tabId)
  shown.delete(tabId)
  clearTimeout(expiryTimers.get(tabId))
  expiryTimers.delete(tabId)
})
// eslint-disable-next-line unicorn/prefer-top-level-await -- not available in service workers
run(showIdleIcon())
