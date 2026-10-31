import type {StatsMessage} from './protocol.ts'
import type {Settings} from './settings.ts'

import {helloEvent, normalizeStats, settingsEvent, statsEvent} from './protocol.ts'
import {defaultSettings, readSettings} from './settings.ts'

let settings: Settings = defaultSettings
const darkScheme = matchMedia('(prefers-color-scheme: dark)')
function postSettings() {
  globalThis.dispatchEvent(new CustomEvent(settingsEvent, {detail: JSON.stringify(settings)}))
}
async function loadSettings() {
  settings = await readSettings()
  postSettings()
}
function forwardStats(event: Event) {
  const detail: unknown = (event as CustomEvent).detail
  if (typeof detail !== 'string') {
    return
  }
  let stats: unknown
  try {
    stats = JSON.parse(detail)
  } catch {
    return
  }
  const message: StatsMessage = {
    type: 'stats',
    dark: darkScheme.matches,
    stats: normalizeStats(stats),
  }
  try {
    chrome.runtime.sendMessage(message).catch(() => {})
  } catch {
    // the extension got reloaded and this script is orphaned
  }
}
globalThis.addEventListener(helloEvent, postSettings)
globalThis.addEventListener(statsEvent, forwardStats)
chrome.storage.onChanged.addListener((_changes, area) => {
  if (area === 'sync') {
    void loadSettings()
  }
})
void loadSettings()
