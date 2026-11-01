import type {Metric} from './metrics/index.ts'
import type {StatsMessage} from './protocol.ts'
import type {FrameStats} from './rollingFrameCounter.ts'
import type {Settings} from './settings.ts'

import {getMetric, metrics} from './metrics/index.ts'
import {drawPixelText} from './pixelFont.ts'
import {normalizeStats} from './protocol.ts'
import {defaultSettings, readSettings} from './settings.ts'

interface FrameEntry {
  at: number
  stats: FrameStats
}
const STALE_MS = 1500
const ICON_SIZES = [16, 32] as const
const defaultTitle = chrome.runtime.getManifest().action?.default_title ?? chrome.runtime.getManifest().name
const frameEntries = new Map<number, Map<number, FrameEntry>>
const renderedKeys = new Map<number, string>
const resetTimers = new Map<number, ReturnType<typeof setTimeout>>
let settings: Settings = defaultSettings
// the service worker cannot query prefers-color-scheme itself, so the bridge reports it
let darkTheme = true
const settingsLoaded = loadSettings()
async function loadSettings() {
  settings = await readSettings()
}
// [on dark toolbar, on light toolbar]
const palette = {
  good: ['#4ade80', '#15803d'],
  okay: ['#fbbf24', '#b45309'],
  bad: ['#f87171', '#b91c1c'],
  idle: ['#bdc1c6', '#5f6368'],
} as const
function levelFor(metric: Metric, stats: FrameStats) {
  const fps = metric.getFpsEquivalent(stats) ?? 0
  if (fps >= 55) {
    return 'good'
  }
  if (fps >= 30) {
    return 'okay'
  }
  if (fps > 0) {
    return 'bad'
  }
  return 'idle'
}
const textColor = (level: keyof typeof palette) => palette[level][darkTheme ? 0 : 1]
// pixel glyphs are written straight into the buffer, a canvas round trip can block on a busy GPU process
function drawPixelIcon(text: string, color: string, size: number) {
  const image = new ImageData(size, size)
  const rgb = [1, 3, 5].map(offset => Number.parseInt(color.slice(offset, offset + 2), 16))
  const fillRect = (left: number, top: number, width: number, height: number) => {
    for (let y = top; y < top + height; y++) {
      for (let x = left; x < left + width; x++) {
        image.data.set([...rgb, 255], (y * size + x) * 4)
      }
    }
  }
  return drawPixelText(fillRect, text, size) ? image : undefined
}
function drawIcon(text: string, color: string, size: number) {
  if (size < 24) {
    const pixelIcon = drawPixelIcon(text, color, size)
    if (pixelIcon) {
      return pixelIcon
    }
  }
  const canvas = new OffscreenCanvas(size, size)
  // willReadFrequently keeps the canvas in software, so getImageData never waits for the GPU
  const context = canvas.getContext('2d', {willReadFrequently: true})!
  context.fillStyle = color
  const family = '"Bahnschrift SemiCondensed", Bahnschrift, "Arial Narrow", system-ui, sans-serif'
  const maxWidth = size * 0.96
  let fontSize = size * 0.8
  context.font = `700 ${fontSize}px ${family}`
  while (fontSize > 4 && context.measureText(text).width > maxWidth) {
    fontSize -= 0.5
    context.font = `700 ${fontSize}px ${family}`
  }
  const measured = context.measureText(text)
  const glyphHeight = measured.actualBoundingBoxAscent + measured.actualBoundingBoxDescent
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.fillText(text, size / 2, (size + glyphHeight) / 2 - measured.actualBoundingBoxDescent)
  return context.getImageData(0, 0, size, size)
}
const iconCache = new Map<string, Record<string, ImageData>>
function drawIconSet(text: string, color: string) {
  const key = `${text}|${color}`
  const cached = iconCache.get(key)
  if (cached) {
    return cached
  }
  const iconSet = Object.fromEntries(ICON_SIZES.map(size => [size, drawIcon(text, color, size)]))
  if (iconCache.size >= 512) {
    iconCache.clear()
  }
  iconCache.set(key, iconSet)
  return iconSet
}
// readable on both toolbar themes, used before any page reported the theme
const neutralGray = '#9aa0a6'
const idleIconFor = (color = neutralGray) => drawIconSet(getMetric(settings.metric).idleLabel, color)
function describe(stats: FrameStats) {
  return Object.values(metrics).map(metric => metric.formatLabel(stats)).join(' · ')
}
function bestStats(tabId: number) {
  const frames = frameEntries.get(tabId)
  if (!frames) {
    return
  }
  const now = Date.now()
  let best: FrameStats | undefined
  for (const [frameId, entry] of frames) {
    if (now - entry.at > STALE_MS) {
      frames.delete(frameId)
      continue
    }
    if (!best || entry.stats.fps > best.fps) {
      best = entry.stats
    }
  }
  if (frames.size === 0) {
    frameEntries.delete(tabId)
  }
  return best
}
async function render(tabId: number) {
  const stats = settings.display === 'overlay' ? undefined : bestStats(tabId)
  let key = `idle|${settings.metric}|${darkTheme}`
  let text = ''
  let level: keyof typeof palette = 'idle'
  let metric: Metric | undefined
  if (stats) {
    metric = getMetric(settings.metric)
    text = settings.display === 'icon' ? metric.formatCompact(stats) : metric.format(stats)
    level = levelFor(metric, stats)
    key = `${settings.display}|${text}|${level}|${darkTheme}`
  }
  if (renderedKeys.get(tabId) === key) {
    return
  }
  renderedKeys.set(tabId, key)
  try {
    if (!stats || !metric) {
      await Promise.all([
        chrome.action.setIcon({
          tabId,
          imageData: idleIconFor(textColor('idle')),
        }),
        chrome.action.setBadgeText({
          tabId,
          text: '',
        }),
        chrome.action.setTitle({
          tabId,
          title: defaultTitle,
        }),
      ])
      return
    }
    const title = `${defaultTitle}\n${describe(stats)}`
    if (settings.display === 'icon') {
      await Promise.all([
        chrome.action.setIcon({
          tabId,
          imageData: drawIconSet(text, textColor(level)),
        }),
        chrome.action.setBadgeText({
          tabId,
          text: '',
        }),
        chrome.action.setTitle({
          tabId,
          title,
        }),
      ])
      return
    }
    await Promise.all([
      chrome.action.setIcon({
        tabId,
        imageData: idleIconFor(textColor('idle')),
      }),
      chrome.action.setBadgeText({
        tabId,
        text,
      }),
      chrome.action.setBadgeBackgroundColor({
        tabId,
        color: palette[level][1],
      }),
      chrome.action.setBadgeTextColor({
        tabId,
        color: '#fff',
      }),
      chrome.action.setTitle({
        tabId,
        title,
      }),
    ])
  } catch {
    // the tab is gone
    renderedKeys.delete(tabId)
  }
}
function scheduleReset(tabId: number) {
  clearTimeout(resetTimers.get(tabId))
  resetTimers.set(tabId, setTimeout(() => {
    resetTimers.delete(tabId)
    void render(tabId)
  }, STALE_MS + 50))
}
async function handleStats(message: StatsMessage, sender: chrome.runtime.MessageSender) {
  const tabId = sender.tab?.id
  if (tabId === undefined) {
    return
  }
  await settingsLoaded
  if (typeof message.dark === 'boolean') {
    darkTheme = message.dark
  }
  const frameId = sender.frameId ?? 0
  const stats = normalizeStats(message.stats)
  let frames = frameEntries.get(tabId)
  if (stats) {
    if (!frames) {
      frames = new Map
      frameEntries.set(tabId, frames)
    }
    frames.set(frameId, {
      at: Date.now(),
      stats,
    })
  } else {
    frames?.delete(frameId)
  }
  await render(tabId)
  scheduleReset(tabId)
}
const setIdleIcon = async () => {
  await settingsLoaded
  await chrome.action.setIcon({imageData: idleIconFor()}).catch(() => {})
}
setIdleIcon()
chrome.runtime.onStartup.addListener(setIdleIcon)
chrome.runtime.onMessage.addListener((message: unknown, sender) => {
  if (typeof message === 'object' && message !== null && (message as {type?: unknown}).type === 'stats') {
    void handleStats(message as StatsMessage, sender)
  }
})
chrome.action.onClicked.addListener(() => {
  void chrome.runtime.openOptionsPage()
})
chrome.tabs.onRemoved.addListener(tabId => {
  frameEntries.delete(tabId)
  renderedKeys.delete(tabId)
  clearTimeout(resetTimers.get(tabId))
  resetTimers.delete(tabId)
})
chrome.storage.onChanged.addListener((_changes, area) => {
  if (area !== 'sync') {
    return
  }
  void loadSettings().then(async () => {
    const tabIds = new Set([...renderedKeys.keys(), ...frameEntries.keys()])
    renderedKeys.clear()
    await setIdleIcon()
    await Promise.all([...tabIds].map(tabId => render(tabId)))
  })
})
