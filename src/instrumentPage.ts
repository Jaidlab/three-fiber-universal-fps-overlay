import type {PageMonitor} from './PageMonitor.ts'
import type {Method} from './wrapMethod.ts'

import {apply, now} from './native.ts'
import {wrapMethod} from './wrapMethod.ts'

/** everything that renders, in WebGL 1 or 2 */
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
/** the same for ANGLE_instanced_arrays and WEBGL_multi_draw */
const extensionMethods = [
  'drawArraysInstancedANGLE',
  'drawElementsInstancedANGLE',
  'multiDrawArraysInstancedWEBGL',
  'multiDrawArraysWEBGL',
  'multiDrawElementsInstancedWEBGL',
  'multiDrawElementsWEBGL',
]
/** makes a wrapper that calls the original and passes its owner and result on */
const observe = (after: (owner: unknown, result: unknown) => void) => (original: Method): Method => function (...args) {
  const result = apply(original, this, args)
  after(this, result)
  return result
}

/** hooks into the browser’s rendering APIs, which any renderer has to go through */
export function instrumentPage(monitor: PageMonitor) {
  const markContext = (context: unknown) => {
    const {canvas} = context as {canvas: unknown}
    // Canvases without an element have no place on the page.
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
  // WebGPU is missing on insecure pages.
  if (typeof GPUCanvasContext === 'undefined') {
    return
  }
  // Every frame of a WebGPU canvas starts with asking for the texture to render to.
  wrapMethod(GPUCanvasContext.prototype, 'getCurrentTexture', observe(markContext))
  const lastDoneAt = new WeakMap<GPUQueue, number>
  wrapMethod(GPUQueue.prototype, 'submit', original => function (...args) {
    const submittedAt = now()
    const result = apply(original, this, args)
    const queue = this as GPUQueue
    const measure = () => {
      const doneAt = now()
      // Work waits for everything submitted to its queue before.
      const startedAt = Math.max(submittedAt, lastDoneAt.get(queue) ?? submittedAt)
      lastDoneAt.set(queue, doneAt)
      monitor.addGpuWork(doneAt, doneAt - startedAt)
    }
    // A lost device rejects.
    queue.onSubmittedWorkDone().then(measure).catch(() => {})
    return result
  })
}
