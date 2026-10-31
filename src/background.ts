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
const settingsLoaded = loadSettings()
async function loadSettings() {
  settings = await readSettings()
}
function colorFor(metric: Metric, stats: FrameStats) {
  const fps = metric.getFpsEquivalent(stats) ?? 0
  if (fps >= 55) {
    return '#15803d'
  }
  if (fps >= 30) {
    return '#b45309'
  }
  if (fps > 0) {
    return '#b91c1c'
  }
  return '#3f3f46'
}
function drawIcon(text: string, background: string, size: number) {
  const canvas = new OffscreenCanvas(size, size)
  const context = canvas.getContext('2d')!
  context.fillStyle = background
  context.beginPath()
  context.roundRect(0, 0, size, size, size * 0.18)
  context.fill()
  context.fillStyle = '#fff'
  if (size < 24 && drawPixelText(context, text, size)) {
    return context.getImageData(0, 0, size, size)
  }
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
  context.fillStyle = '#fff'
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.fillText(text, size / 2, (size + glyphHeight) / 2 - measured.actualBoundingBoxDescent)
  return context.getImageData(0, 0, size, size)
}
function drawIconSet(text: string, background: string) {
  return Object.fromEntries(ICON_SIZES.map(size => [size, drawIcon(text, background, size)]))
}
const idleIcon = drawIconSet('FPS', '#3f3f46')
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
  let key = 'idle'
  let text = ''
  let color = ''
  let metric: Metric | undefined
  if (stats) {
    metric = getMetric(settings.metric)
    text = settings.display === 'icon' ? metric.formatCompact(stats) : metric.format(stats)
    color = colorFor(metric, stats)
    key = `${settings.display}|${text}|${color}`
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
          imageData: idleIcon,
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
          imageData: drawIconSet(text, color),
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
        imageData: idleIcon,
      }),
      chrome.action.setBadgeText({
        tabId,
        text,
      }),
      chrome.action.setBadgeBackgroundColor({
        tabId,
        color,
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
const setIdleIcon = () => {
  chrome.action.setIcon({imageData: idleIcon}).catch(() => {})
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
    await Promise.all([...tabIds].map(tabId => render(tabId)))
  })
})
