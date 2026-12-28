# three-fiber-universal-fps-overlay

A Chromium extension that shows the actual render rate of WebGL and WebGPU canvases on any page, including Three.js and React Three Fiber scenes you don’t control.

It instruments browser rendering APIs at `document_start`. It doesn’t need React, Three.js, R3F hooks or access to the page’s source code.

## Install locally

Requires Chromium 159 or later.

```sh
bun install --frozen-lockfile
bun run build
```

Open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked** and select `dist`. Reload any pages that were already open. After rebuilding, reload the extension before refreshing the page.

The extension matches `<all_urls>` so it can instrument any page where Chrome allows content scripts. It requests only the `storage` permission, loads no remote code and makes no network requests.

## Display and metrics

Click the toolbar icon to choose a display and metric. The toolbar icon (default) and badge show the canvas with the highest FPS across all frames of the tab. Hover over the icon to see all four metrics. In overlay mode, each canvas gets its own label instead.

- `fps`: number of browser frames in the last second in which the canvas rendered. Multiple WebGL draw calls in a single frame count once. A scene doing 200 draw calls at 60 Hz reports about 60 FPS, not 12 000 FPS. An R3F scene using `frameloop="demand"` falls to 0 FPS when idle.
- `fps95`: “5% low” FPS, derived from the 95th percentile of the intervals between renders in the last second. This highlights stutters that the frame count can hide.
- `ms`: average time spent in the page’s `requestAnimationFrame` callbacks on frames where the canvas rendered inside a callback. This includes game logic and render command submission, not GPU execution. Unlike the frame interval, it doesn’t snap to 16.7 ms under vsync.
- `gpu`: estimated WebGPU work per rendered frame in milliseconds. Each `GPUQueue.submit()` is timed until `onSubmittedWorkDone()` resolves, excluding time spent waiting for earlier submissions on the same queue. This doesn’t require timestamp queries.

Toolbar colors indicate throughput: green at ≥ 55 FPS, amber at ≥ 30 FPS, red below that and gray when idle. For time metrics, the color reflects the frame rate the measured workload would allow. A dash means the measurement is unavailable.

## Coverage and limits

- WebGL 1 and 2, including Three.js `WebGLRenderer`, ANGLE instanced drawing and `WEBGL_multi_draw`
- WebGPU rendering via `GPUCanvasContext.getCurrentTexture()`, including Three.js `WebGPURenderer` when it uses that path
- Multiple canvases, including canvases in open or closed shadow roots
- Matching cross-origin iframes and related `about:`, `data:`, `blob:` and `filesystem:` frames where Chrome permits injection

FPS measures rendering activity, not presentation latency or dropped compositor frames. CPU and GPU timings are shared within a document: callbacks and WebGPU queues aren’t tied to individual canvases. In particular, unrelated GPU work can affect the estimate.

Work performed inside a worker through `OffscreenCanvas` runs in a separate JavaScript realm and isn’t visible to the content script. Chrome’s own UI and restricted pages can’t be instrumented. A page can also replace the patched browser methods.

## Architecture

- `src/content.ts` runs in the page’s own world because patches from an extension’s isolated world wouldn’t reach the renderer. `src/instrumentPage.ts` wraps the rendering APIs and `src/PageMonitor.ts` tracks canvases.
- `src/CanvasOverlay.ts` draws a label in a closed shadow root that ignores pointer events. It gets the canvas directly, so it doesn’t need to search the DOM.
- `src/bridge.ts` runs in the isolated world. It passes settings from `chrome.storage.sync` to the page and forwards toolbar reports to the service worker up to four times per second.
- `src/background.ts` selects the busiest frame, expires stale reports and draws the toolbar icon pixel by pixel. Using `OffscreenCanvas` here can block the service worker when the page saturates the GPU.
- `src/metrics/` holds one class per metric. `src/settings.ts` defines the options and their defaults.

## Development

```sh
bun run check
```

This runs ESLint, TypeScript, tests and the extension build.
