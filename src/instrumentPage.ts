import type {PageMonitor} from './PageMonitor.ts'
import type {Method} from './wrapMethod.ts'

import {apply, now} from './native.ts'
import {wrapMethod} from './wrapMethod.ts'

const webglMethods = [
  'blitFramebuffer',
  'clear',
  'clearBufferfi',
  'clearBufferfv',
  'clearBufferiv',
  'clearBufferuiv',
  'drawArrays',
  'drawArraysInstanced',
  'drawElements',
  'drawElementsInstanced',
  'drawRangeElements',
]
const extensionMethods = [
  'drawArraysInstancedANGLE',
  'drawElementsInstancedANGLE',
  'multiDrawArraysInstancedWEBGL',
  'multiDrawArraysWEBGL',
  'multiDrawElementsInstancedWEBGL',
  'multiDrawElementsWEBGL',
]
const observe = (after: (owner: unknown, result: unknown) => void) => (original: Method): Method => function (...args) {
  const result = apply(original, this, args)
  after(this, result)
  return result
}

export function instrumentPage(monitor: PageMonitor) {
  const markContext = (context: unknown) => {
    const {canvas} = context as {canvas: unknown}
    if (canvas instanceof HTMLCanvasElement) {
      monitor.markRender(canvas)
    }
  }
  for (const {prototype} of [WebGLRenderingContext, WebGL2RenderingContext]) {
    for (const name of webglMethods) {
      wrapMethod(prototype, name, observe(markContext))
    }
    wrapMethod(prototype, 'getExtension', observe((context, extension) => {
      if (typeof extension === 'object' && extension !== null) {
        for (const name of extensionMethods) {
          wrapMethod(extension, name, observe(() => markContext(context)))
        }
      }
    }))
  }
  wrapMethod(globalThis, 'requestAnimationFrame', original => function (...args) {
    const [callback] = args
    if (typeof callback !== 'function') {
      return apply(original, this, args)
    }
    const measured = (timestamp: number) => monitor.runCallback(timestamp, () => {
      apply(callback as Method, undefined, [timestamp])
    })
    return apply(original, this, [measured])
  })
  // WebGPU is only exposed in secure contexts.
  if (typeof GPUCanvasContext === 'undefined') {
    return
  }
  // A queue submission need not target a canvas, so count texture acquisition instead.
  wrapMethod(GPUCanvasContext.prototype, 'getCurrentTexture', observe(markContext))
  const lastDoneAt = new WeakMap<GPUQueue, number>
  wrapMethod(GPUQueue.prototype, 'submit', original => function (...args) {
    const submittedAt = now()
    const result = apply(original, this, args)
    const queue = this as GPUQueue
    const measure = () => {
      const doneAt = now()
      // Overlapping waits on the same queue must not count earlier work twice.
      const startedAt = Math.max(submittedAt, lastDoneAt.get(queue) ?? submittedAt)
      lastDoneAt.set(queue, doneAt)
      monitor.addGpuWork(doneAt, doneAt - startedAt)
    }
    // Device loss rejects the completion promise.
    queue.onSubmittedWorkDone().then(measure).catch(() => {})
    return result
  })
}
