import {displayModes, metricTitles, normalizeSettings, readSettings} from './settings.ts'

const displaySelect = document.querySelector<HTMLSelectElement>('#display')!
const metricSelect = document.querySelector<HTMLSelectElement>('#metric')!
const fill = (select: HTMLSelectElement, titles: Record<string, string>, selected: string) => {
  select.replaceChildren(...Object.entries(titles).map(([value, title]) => new Option(title, value, false, value === selected)))
}
const load = async () => {
  const {display, metric} = await readSettings()
  fill(displaySelect, displayModes, display)
  fill(metricSelect, metricTitles, metric)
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
load().catch(console.error)
