// Capture the originals before the page or this extension wraps them.
export const now = performance.now.bind(performance)
export const requestFrame = requestAnimationFrame.bind(globalThis)
export const {apply} = Reflect
