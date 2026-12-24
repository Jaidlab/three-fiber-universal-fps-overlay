import type {StatsMessage} from './protocol.ts'

import {helloEvent, normalizeStats, parseDetail, settingsEvent, statsEvent} from './protocol.ts'
import {readSettings} from './settings.ts'

const darkScheme = matchMedia('(prefers-color-scheme: dark)')
const postSettings = () => {
  readSettings().then(settings => {
    dispatchEvent(new CustomEvent(settingsEvent, {detail: JSON.stringify(settings)}))
  }).catch(console.error)
}
const forwardStats = async (event: Event) => {
  const message: StatsMessage = {
    isDark: darkScheme.matches,
    stats: normalizeStats(parseDetail(event)),
  }
  await chrome.runtime.sendMessage(message)
}
addEventListener(helloEvent, postSettings)
addEventListener(statsEvent, event => {
  // This script stays behind without a connection when the extension gets reloaded.
  forwardStats(event).catch(() => {})
})
chrome.storage.sync.onChanged.addListener(postSettings)
postSettings()
