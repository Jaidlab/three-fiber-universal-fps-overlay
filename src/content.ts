import {instrumentPage} from './instrumentPage.ts'
import {PageMonitor} from './PageMonitor.ts'
import {helloEvent, parseDetail, settingsEvent, statsEvent} from './protocol.ts'
import {normalizeSettings} from './settings.ts'

const monitor = new PageMonitor(stats => {
  dispatchEvent(new CustomEvent(statsEvent, {detail: JSON.stringify(stats)}))
})
addEventListener(settingsEvent, event => monitor.applySettings(normalizeSettings(parseDetail(event))))
dispatchEvent(new CustomEvent(helloEvent))
instrumentPage(monitor)
