import type {Settings} from './settings.ts'

import {metrics} from './metrics/index.ts'
import {displayModes, normalizeSettings, readSettings} from './settings.ts'

const fill = (select: HTMLSelectElement, entries: Array<[string, string]>, selected: string) => {
  select.replaceChildren(...entries.map(([value, title]) => new Option(title, value, false, value === selected)))
}
const displaySelect = document.querySelector<HTMLSelectElement>('#display')!
const metricSelect = document.querySelector<HTMLSelectElement>('#metric')!
const load = async () => {
  const settings = await readSettings()
  fill(displaySelect, Object.entries(displayModes), settings.display)
  fill(metricSelect, Object.values(metrics).map(metric => [metric.id, metric.title]), settings.metric)
}
const save = async () => {
  const next: Settings = normalizeSettings({
    display: displaySelect.value,
    metric: metricSelect.value,
  })
  await chrome.storage.sync.set(next)
}
displaySelect.addEventListener('change', () => void save())
metricSelect.addEventListener('change', () => void save())
void load()
