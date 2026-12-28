import type {FrameStats} from './FrameCounter.ts'
import type {StatsMessage} from './protocol.ts'

import {metrics} from './metrics/index.ts'
import {drawPixelText} from './pixelFont.ts'
import {defaultSettings, readSettings} from './settings.ts'

const reportLifetime = 1500
/** [dark toolbar, light toolbar] */
const palette = {
  good: ['#4ade80', '#15803d'],
  okay: ['#fbbf24', '#b45309'],
  bad: ['#f87171', '#b91c1c'],
  idle: ['#bdc1c6', '#5f6368'],
} as const
type Level = keyof typeof palette
interface Report {
  expiry: ReturnType<typeof setTimeout>
  stats: FrameStats
}
interface TabState {
  frames: Map<number, Report>
  shown?: ReturnType<typeof appearanceOf>
}
/** readable on both themes before any page has reported the color scheme */
const neutralGray = '#9aa0a6'
const {action, name} = chrome.runtime.getManifest() as chrome.runtime.ManifestV3
const defaultTitle = action?.default_title ?? name
const tabs = new Map<number, TabState>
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
// OffscreenCanvas can block the worker when the page we’re measuring saturates the GPU.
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
  return icons.getOrInsertComputed(`${text}|${color}`, () => {
    if (icons.size >= 512) {
      icons.clear()
    }
    return {
      16: drawIcon(text, color, 16),
      32: drawIcon(text, color, 32),
    }
  })
}
function busiestStats(frames: Map<number, Report>) {
  let busiest: FrameStats | undefined
  for (const {stats} of frames.values()) {
    if (!busiest || stats.fps > busiest.fps) {
      busiest = stats
    }
  }
  return busiest
}
function appearanceOf(stats?: FrameStats) {
  const metric = metrics[settings.metric]
  const level = stats ? levelOf(metric.getFpsEquivalent(stats) ?? 0) : 'idle'
  const isOnIcon = settings.display === 'icon'
  const [darkColor, lightColor] = palette[isOnIcon ? level : 'idle']
  const labels = stats && Object.values(metrics).map(item => item.formatLabel(stats)).join(' · ')
  return {
    badge: stats && !isOnIcon ? metric.format(stats) : '',
    badgeColor: palette[level][1],
    iconColor: isDark ? darkColor : lightColor,
    iconText: stats && isOnIcon ? metric.format(stats) : metric.idleLabel,
    title: labels ? `${defaultTitle}\n${labels}` : defaultTitle,
  }
}
async function render(tabId: number, tab: TabState) {
  const stats = settings.display === 'overlay' ? undefined : busiestStats(tab.frames)
  const previous = tab.shown
  tab.shown = appearanceOf(stats)
  const {badge, badgeColor, iconColor, iconText, title} = tab.shown
  try {
    await Promise.all([
      (previous?.iconColor !== iconColor || previous.iconText !== iconText) && chrome.action.setIcon({
        tabId,
        imageData: iconOf(iconText, iconColor),
      }),
      previous?.badge !== badge && chrome.action.setBadgeText({
        tabId,
        text: badge,
      }),
      previous?.badgeColor !== badgeColor && chrome.action.setBadgeBackgroundColor({
        tabId,
        color: badgeColor,
      }),
      !previous && chrome.action.setBadgeTextColor({
        tabId,
        color: '#ffffff',
      }),
      previous?.title !== title && chrome.action.setTitle({
        tabId,
        title,
      }),
    ])
  } catch {
    // The tab may have closed while Chrome was updating its toolbar.
    tab.shown = undefined
  }
}
async function handleStats(message: StatsMessage, {frameId = 0, tab}: chrome.runtime.MessageSender) {
  const tabId = tab?.id
  if (tabId === undefined) {
    return
  }
  await ready
  isDark = message.isDark
  const state = tabs.getOrInsertComputed(tabId, () => ({frames: new Map<number, Report>}))
  const {frames} = state
  clearTimeout(frames.get(frameId)?.expiry)
  if (message.stats) {
    // An iframe can disappear without sending a final report, even while other frames keep rendering.
    const expiry = setTimeout(() => {
      frames.delete(frameId)
      run(render(tabId, state))
    }, reportLifetime)
    frames.set(frameId, {
      expiry,
      stats: message.stats,
    })
  } else {
    frames.delete(frameId)
  }
  await render(tabId, state)
}
async function showIdleIcon() {
  await ready
  await chrome.action.setIcon({imageData: iconOf(metrics[settings.metric].idleLabel, neutralGray)})
}
async function applySettings() {
  await loadSettings()
  await showIdleIcon()
  await Promise.all(tabs.entries().map(([tabId, tab]) => render(tabId, tab)))
}
chrome.runtime.onStartup.addListener(() => run(showIdleIcon()))
chrome.runtime.onMessage.addListener((message: StatsMessage, sender) => run(handleStats(message, sender)))
chrome.action.onClicked.addListener(() => run(chrome.runtime.openOptionsPage()))
chrome.storage.sync.onChanged.addListener(() => run(applySettings()))
chrome.tabs.onRemoved.addListener(tabId => {
  for (const {expiry} of tabs.get(tabId)?.frames.values() ?? []) {
    clearTimeout(expiry)
  }
  tabs.delete(tabId)
})
run(showIdleIcon())
