import {metrics} from './metrics/index.ts'
import {displayModes, normalizeSettings, readSettings} from './settings.ts'

const displaySelect = document.querySelector<HTMLSelectElement>('#display')!
const metricSelect = document.querySelector<HTMLSelectElement>('#metric')!
const fill = (select: HTMLSelectElement, titles: Record<string, string>, selected: string) => {
  select.replaceChildren(...Object.entries(titles).map(([value, title]) => new Option(title, value, false, value === selected)))
}
const load = async () => {
  const {display, metric} = await readSettings()
  fill(displaySelect, displayModes, display)
  fill(metricSelect, Object.fromEntries(Object.values(metrics).map(({id, title}) => [id, title])), metric)
}
const save = () => {
  const settings = normalizeSettings({
    display: displaySelect.value,
    metric: metricSelect.value,
  })
  chrome.storage.sync.set(settings).catch(console.error)
}
displaySelect.addEventListener('change', save)
metricSelect.addEventListener('change', save)
// eslint-disable-next-line unicorn/prefer-top-level-await -- not available in classic scripts
load().catch(console.error)
