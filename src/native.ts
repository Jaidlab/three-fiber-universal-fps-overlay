// These are captured before the page can replace them, and stay free of this extension’s own wrappers.
export const now = performance.now.bind(performance)
export const requestFrame = requestAnimationFrame.bind(globalThis)
export const {apply} = Reflect
