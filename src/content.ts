import type {FrameStats} from './rollingFrameCounter.ts'
import type {Settings} from './settings.ts'

import {getMetric} from './metrics/index.ts'
import {helloEvent, settingsEvent, statsEvent} from './protocol.ts'
import RollingFrameCounter from './rollingFrameCounter.ts'
import RollingSum from './rollingSum.ts'
import {defaultSettings, normalizeSettings} from './settings.ts'

const PATCHED = Symbol.for('three-fiber-universal-fps-overlay.patched.v1')
const WEBGPU_PATCHED = Symbol.for('three-fiber-universal-fps-overlay.webgpu-patched.v1')
const WINDOW_MS = 1000
const REPORT_INTERVAL_MS = 250
const nativeRequestAnimationFrame = globalThis.requestAnimationFrame.bind(globalThis)
const nativePerformanceNow = globalThis.performance.now.bind(globalThis.performance)
const nativeReflectApply = Reflect.apply
const nativeDefineProperty = Object.defineProperty
const nativeGetOwnPropertyDescriptor = Object.getOwnPropertyDescriptor
interface OverlayState {
  canvas: HTMLCanvasElement
  counter: RollingFrameCounter
  host: HTMLDivElement
  label: HTMLDivElement
  lastDisplayedLabel: string
}

type Callable = (this: unknown, ...args: Array<unknown>) => unknown

const states = new Map<HTMLCanvasElement, OverlayState>
const lastMarkedAnimationFrame = new WeakMap<HTMLCanvasElement, number>
const webgpuCanvasByContext = new WeakMap<object, HTMLCanvasElement>
let animationFrameSerial = 0
let tickerStarted = false
let settings: Settings = defaultSettings
let lastReportAt = Number.NEGATIVE_INFINITY
let lastReportWasEmpty = false
let workFrameTimestamp = Number.NaN
let workFrameMs = 0
let callbackDepth = 0
const renderedInWorkFrame = new Set<OverlayState>
// GPU busy time of all WebGPU queues on the page, attributed to canvases by their frame count
const gpuBusy = new RollingSum(WINDOW_MS)
const lastGpuDoneAt = new WeakMap<object, number>
function importantStyle(element: HTMLElement, property: string, value: string) {
  element.style.setProperty(property, value, 'important')
}
function makeOverlay() {
  const host = document.createElement('div')
  importantStyle(host, 'all', 'initial')
  importantStyle(host, 'display', 'block')
  importantStyle(host, 'position', 'fixed')
  importantStyle(host, 'left', '0')
  importantStyle(host, 'top', '0')
  importantStyle(host, 'width', 'max-content')
  importantStyle(host, 'height', 'auto')
  importantStyle(host, 'margin', '0')
  importantStyle(host, 'padding', '0')
  importantStyle(host, 'border', '0')
  importantStyle(host, 'pointer-events', 'none')
  importantStyle(host, 'z-index', '2147483647')
  importantStyle(host, 'contain', 'layout style paint')
  importantStyle(host, 'will-change', 'transform')
  const shadow = host.attachShadow({mode: 'closed'})
  const label = document.createElement('div')
  label.style.cssText = [
    'all: initial !important',
    'display: block !important',
    'box-sizing: border-box !important',
    'padding: 3px 6px !important',
    'border-radius: 0 0 4px 0 !important',
    'background: rgba(0, 0, 0, 0.72) !important',
    'color: #fff !important',
    'font: 600 12px/1.35 ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important',
    'font-variant-numeric: tabular-nums !important',
    'white-space: nowrap !important',
    'text-shadow: none !important',
    'box-shadow: none !important',
    'pointer-events: none !important',
    'user-select: none !important',
  ].join(';')
  shadow.append(label)
  return {
    host,
    label,
  }
}
function stateFor(canvas: HTMLCanvasElement) {
  const existing = states.get(canvas)
  if (existing) {
    return existing
  }
  const {host, label} = makeOverlay()
  const state: OverlayState = {
    canvas,
    counter: new RollingFrameCounter(WINDOW_MS),
    host,
    label,
    lastDisplayedLabel: '',
  }
  states.set(canvas, state)
  return state
}
function ensureHostAttached(state: OverlayState) {
  if (state.host.isConnected) {
    return
  }
  const root = document.documentElement as HTMLElement | null
  if (root) {
    root.append(state.host)
  }
}
function updateOverlay(state: OverlayState, stats: FrameStats) {
  const {canvas, host, label} = state
  if (settings.display !== 'overlay') {
    if (host.isConnected) {
      host.remove()
    }
    return
  }
  ensureHostAttached(state)
  const text = getMetric(settings.metric).formatLabel(stats)
  if (text !== state.lastDisplayedLabel) {
    label.textContent = text
    state.lastDisplayedLabel = text
  }
  const rect = canvas.getBoundingClientRect()
  const visible = rect.width > 0
    && rect.height > 0
    && rect.bottom > 0
    && rect.right > 0
    && rect.top < window.innerHeight
    && rect.left < window.innerWidth
  if (!visible) {
    importantStyle(host, 'display', 'none')
    return
  }
  importantStyle(host, 'display', 'block')
  importantStyle(host, 'transform', `translate3d(${Math.round(rect.left)}px, ${Math.round(rect.top)}px, 0)`)
}
function report(stats: FrameStats | null) {
  globalThis.dispatchEvent(new CustomEvent(statsEvent, {detail: JSON.stringify(stats)}))
}
function reportBest(timestamp: number, best: FrameStats | null) {
  if (settings.display === 'overlay' || timestamp - lastReportAt < REPORT_INTERVAL_MS) {
    return
  }
  if (!best && lastReportWasEmpty) {
    return
  }
  lastReportAt = timestamp
  lastReportWasEmpty = !best
  report(best)
}
function tick(timestamp: number) {
  animationFrameSerial += 1
  enterWorkFrame(timestamp)
  let best: FrameStats | null = null
  for (const state of states.values()) {
    if (!state.canvas.isConnected) {
      state.host.remove()
      states.delete(state.canvas)
      continue
    }
    const stats = state.counter.stats(timestamp)
    const gpuMs = gpuBusy.sum(timestamp)
    if (gpuMs !== undefined && stats.fps > 0) {
      stats.gpuFrameMs = gpuMs / stats.fps
    }
    if (!best || stats.fps > best.fps) {
      best = stats
    }
    updateOverlay(state, stats)
  }
  reportBest(timestamp, best)
  nativeRequestAnimationFrame(tick)
}
function applySettings(next: Settings) {
  const displayChanged = next.display !== settings.display
  settings = next
  for (const state of states.values()) {
    state.lastDisplayedLabel = ''
  }
  if (displayChanged) {
    lastReportAt = Number.NEGATIVE_INFINITY
    lastReportWasEmpty = false
  }
}
function listenForSettings() {
  globalThis.addEventListener(settingsEvent, event => {
    const detail: unknown = (event as CustomEvent).detail
    if (typeof detail !== 'string') {
      return
    }
    try {
      applySettings(normalizeSettings(JSON.parse(detail)))
    } catch {}
  })
  globalThis.dispatchEvent(new CustomEvent(helloEvent))
}
function ensureTicker() {
  if (tickerStarted) {
    return
  }
  tickerStarted = true
  nativeRequestAnimationFrame(tick)
}
function finishWorkFrame() {
  if (workFrameMs > 0) {
    const now = nativePerformanceNow()
    for (const state of renderedInWorkFrame) {
      state.counter.recordWork(now, workFrameMs)
    }
  }
  renderedInWorkFrame.clear()
  workFrameMs = 0
}
// all callbacks of one animation frame receive the same timestamp
function enterWorkFrame(timestamp: number) {
  if (timestamp !== workFrameTimestamp) {
    finishWorkFrame()
    workFrameTimestamp = timestamp
  }
}
function markCanvasRender(canvas: HTMLCanvasElement) {
  ensureTicker()
  const state = stateFor(canvas)
  if (callbackDepth > 0) {
    renderedInWorkFrame.add(state)
  }
  if (lastMarkedAnimationFrame.get(canvas) === animationFrameSerial) {
    return
  }
  lastMarkedAnimationFrame.set(canvas, animationFrameSerial)
  state.counter.record(nativePerformanceNow())
}
function markWebGLRender(context: unknown) {
  if (typeof context !== 'object' || context === null) {
    return
  }
  const canvas = (context as {canvas?: unknown}).canvas
  if (canvas instanceof HTMLCanvasElement) {
    markCanvasRender(canvas)
  }
}
function isPatched(callable: Callable, symbol = PATCHED) {
  return Reflect.get(callable, symbol) === true
}
function markPatched(callable: Callable, symbol = PATCHED) {
  nativeDefineProperty(callable, symbol, {value: true})
}
function replaceMethod(target: object, name: string, replacement: Callable) {
  const descriptor = nativeGetOwnPropertyDescriptor(target, name)
  try {
    nativeDefineProperty(target, name, descriptor ? {
      ...descriptor,
      value: replacement,
    } : {
      configurable: true,
      writable: true,
      value: replacement,
    })
    return true
  } catch {
    return false
  }
}
function wrapWebGLMethod(prototype: object, name: string) {
  const original: unknown = Reflect.get(prototype, name)
  if (typeof original !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const result = nativeReflectApply(callable, this, args)
    markWebGLRender(this)
    return result
  }
  markPatched(wrapped)
  replaceMethod(prototype, name, wrapped)
}
function wrapExtensionMethod(extension: unknown, name: string, webglContext: unknown) {
  if (typeof extension !== 'object' || extension === null) {
    return
  }
  const original: unknown = Reflect.get(extension, name)
  if (typeof original !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const result = nativeReflectApply(callable, this, args)
    markWebGLRender(webglContext)
    return result
  }
  markPatched(wrapped)
  replaceMethod(extension, name, wrapped)
}
function wrapGetExtension(prototype: object) {
  const original: unknown = Reflect.get(prototype, 'getExtension')
  if (typeof original !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const extension = nativeReflectApply(callable, this, args)
    const requestedName = args[0]
    if (typeof requestedName !== 'string') {
      return extension
    }
    const normalized = requestedName.toUpperCase()
    if (normalized === 'ANGLE_INSTANCED_ARRAYS') {
      wrapExtensionMethod(extension, 'drawArraysInstancedANGLE', this)
      wrapExtensionMethod(extension, 'drawElementsInstancedANGLE', this)
    } else if (normalized === 'WEBGL_MULTI_DRAW') {
      wrapExtensionMethod(extension, 'multiDrawArraysWEBGL', this)
      wrapExtensionMethod(extension, 'multiDrawElementsWEBGL', this)
      wrapExtensionMethod(extension, 'multiDrawArraysInstancedWEBGL', this)
      wrapExtensionMethod(extension, 'multiDrawElementsInstancedWEBGL', this)
    }
    return extension
  }
  markPatched(wrapped)
  replaceMethod(prototype, 'getExtension', wrapped)
}
function patchWebGPUContext(context: unknown, canvas: HTMLCanvasElement) {
  if (typeof context !== 'object' || context === null) {
    return
  }
  webgpuCanvasByContext.set(context, canvas)
  const prototype = Object.getPrototypeOf(context) as object | null
  if (!prototype) {
    return
  }
  const original: unknown = Reflect.get(prototype, 'getCurrentTexture')
  if (typeof original !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable, WEBGPU_PATCHED)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const texture = nativeReflectApply(callable, this, args)
    if (typeof this === 'object' && this !== null) {
      const owner = webgpuCanvasByContext.get(this)
      if (owner) {
        markCanvasRender(owner)
      }
    }
    return texture
  }
  markPatched(wrapped, WEBGPU_PATCHED)
  replaceMethod(prototype, 'getCurrentTexture', wrapped)
}
// times every submission until the GPU reports it done, minus the time it waited behind earlier work on the same queue
function wrapGpuQueueSubmit() {
  if (typeof GPUQueue === 'undefined') {
    return
  }
  const prototype = GPUQueue.prototype
  const original: unknown = Reflect.get(prototype, 'submit')
  const onSubmittedWorkDone: unknown = Reflect.get(prototype, 'onSubmittedWorkDone')
  if (typeof original !== 'function' || typeof onSubmittedWorkDone !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable, WEBGPU_PATCHED)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const submittedAt = nativePerformanceNow()
    const result = nativeReflectApply(callable, this, args)
    const queue = this
    if (typeof queue === 'object' && queue !== null) {
      const done = nativeReflectApply(onSubmittedWorkDone as Callable, queue, []) as Promise<void>
      done.then(() => {
        const doneAt = nativePerformanceNow()
        const startedAt = Math.max(submittedAt, lastGpuDoneAt.get(queue) ?? submittedAt)
        lastGpuDoneAt.set(queue, doneAt)
        gpuBusy.add(doneAt, Math.max(0, doneAt - startedAt))
      }, () => {})
    }
    return result
  }
  markPatched(wrapped, WEBGPU_PATCHED)
  replaceMethod(prototype, 'submit', wrapped)
}
function wrapRequestAnimationFrame() {
  const original: unknown = Reflect.get(globalThis, 'requestAnimationFrame')
  if (typeof original !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const callback = args[0]
    if (typeof callback !== 'function') {
      return nativeReflectApply(callable, this, args)
    }
    const timedCallback = function (this: unknown, ...callbackArgs: Array<unknown>) {
      const timestamp = callbackArgs[0]
      if (typeof timestamp === 'number') {
        enterWorkFrame(timestamp)
      }
      const start = nativePerformanceNow()
      callbackDepth += 1
      try {
        return nativeReflectApply(callback as Callable, this, callbackArgs)
      } finally {
        callbackDepth -= 1
        workFrameMs += nativePerformanceNow() - start
      }
    }
    return nativeReflectApply(callable, this, [timedCallback, ...args.slice(1)])
  }
  markPatched(wrapped)
  replaceMethod(globalThis, 'requestAnimationFrame', wrapped)
}
function wrapCanvasGetContext() {
  const prototype = HTMLCanvasElement.prototype
  const original: unknown = Reflect.get(prototype, 'getContext')
  if (typeof original !== 'function') {
    return
  }
  const callable = original as Callable
  if (isPatched(callable)) {
    return
  }
  function wrapped(this: unknown, ...args: Array<unknown>) {
    const context = nativeReflectApply(callable, this, args)
    const requestedType = args[0]
    if (this instanceof HTMLCanvasElement && typeof requestedType === 'string') {
      const normalized = requestedType.toLowerCase()
      if (normalized === 'webgl' || normalized === 'webgl2' || normalized === 'experimental-webgl') {
        ensureTicker()
      } else if (normalized === 'webgpu') {
        ensureTicker()
        patchWebGPUContext(context, this)
      }
    }
    return context
  }
  markPatched(wrapped)
  replaceMethod(prototype, 'getContext', wrapped)
}
const webgl1Methods = [
  'clear',
  'drawArrays',
  'drawElements',
]
const webgl2Methods = [
  'clear',
  'drawArrays',
  'drawElements',
  'drawArraysInstanced',
  'drawElementsInstanced',
  'drawRangeElements',
  'clearBufferfv',
  'clearBufferiv',
  'clearBufferuiv',
  'clearBufferfi',
  'blitFramebuffer',
]
listenForSettings()
wrapRequestAnimationFrame()
wrapCanvasGetContext()
wrapGpuQueueSubmit()
if (typeof WebGLRenderingContext !== 'undefined') {
  for (const name of webgl1Methods) {
    wrapWebGLMethod(WebGLRenderingContext.prototype, name)
  }
  wrapGetExtension(WebGLRenderingContext.prototype)
}
if (typeof WebGL2RenderingContext !== 'undefined') {
  for (const name of webgl2Methods) {
    wrapWebGLMethod(WebGL2RenderingContext.prototype, name)
  }
  wrapGetExtension(WebGL2RenderingContext.prototype)
}
