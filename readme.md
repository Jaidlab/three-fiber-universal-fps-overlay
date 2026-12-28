# three-fiber-universal-fps-overlay

A browser extension that shows the actual render rate of WebGL and WebGPU canvases on any page, including Three.js and React Three Fiber scenes you do not control.

It does not use React, Three.js, R3F hooks, or page source access. The extension instruments browser rendering entry points at `document_start` and counts at most one render per canvas per browser animation frame.

## Install locally

```sh
bun install
bun run build
```

Then open `chrome://extensions`, enable **Developer mode**, choose **Load unpacked**, and select the generated `dist` directory. Reload pages that were already open. Requires Chromium 159 or later.

Because the extension deliberately matches `<all_urls>`, Chrome grants it site access on pages where content scripts are allowed. Chrome-internal pages such as `chrome://` cannot be instrumented by ordinary extensions.

## Display and metrics

By default the toolbar icon shows the number for the busiest canvas of the current tab (any frame), color-coded green (≥ 55 FPS), amber (≥ 30 FPS) or red. Hovering the icon lists all metrics. Clicking the icon opens the options, where you can choose:

- **Display:** toolbar icon (default), toolbar badge or the previous in-canvas overlay
- **Metric:**
  - `fps`: frames rendered in the last second
  - `fps95`: “5% low” FPS, derived from the 95th percentile frame time of the last second (95% of frames were at least this fast)
  - `ms`: average main-thread work per rendered frame over the last second, measured as the time spent inside the page’s `requestAnimationFrame` callbacks (game logic plus render command submission). Unlike the frame interval, it doesn’t snap to 16.7 ms under vsync. GPU execution time is not included, see `gpu`.
  - `gpu`: GPU frame time in milliseconds per rendered frame (WebGPU only). Every `GPUQueue.submit()` is timed until `onSubmittedWorkDone()` resolves, minus the time it waited behind earlier work on the same queue. It’s an approximation without timestamp queries, but it tracks a GPU-bound frame closely (e.g. 15 FPS ↔ 63 ms).

## What the number means

The FPS metric is a rolling one-second count of browser frames in which the canvas performed rendering work.

This is intentionally different from a generic `requestAnimationFrame` counter. For example, an R3F scene using `frameloop="demand"` falls to `0 FPS` when it is idle instead of continuing to report the monitor refresh rate.

Multiple WebGL draw calls from a single Three.js render are collapsed into one canvas frame. A scene doing 200 draw calls at 60 Hz therefore reports about `60 FPS`, not `12000 FPS`.

## Coverage

- WebGL 1 and WebGL 2
- Three.js / React Three Fiber `WebGLRenderer`
- WebGPU canvas presentation via `GPUCanvasContext.getCurrentTexture()`, including Three.js `WebGPURenderer` where that path is used
- ANGLE instanced drawing
- `WEBGL_multi_draw`
- Multiple canvases on one page
- Canvases inside open or closed shadow roots
- Matching cross-origin iframes and related `about:`, `data:`, `blob:`, and `filesystem:` frames where Chrome permits content-script injection

## Known limits

- WebGL/WebGPU work performed inside a Worker through `OffscreenCanvas` runs in a separate JavaScript realm and is not visible to this content script.
- The number measures render activity, not GPU completion time, presentation latency, or dropped compositor frames.
- A hostile page can deliberately replace browser prototypes after the extension patches them. Normal application code does not do this.
- Browser UI and restricted pages cannot be instrumented.

## Architecture

- `src/content.ts` runs in the page’s own world at `document_start`, because patches from an extension’s isolated world would not reach the page’s renderer. `src/instrumentPage.ts` patches the rendering APIs, `src/PageMonitor.ts` measures all canvases and shows or reports the results.
- `src/CanvasOverlay.ts` is the label on a canvas. It lives in a closed shadow root and ignores the pointer. Since it gets the canvas directly, canvases in closed shadow roots work as well.
- `src/bridge.ts` runs in the isolated world. It passes the settings from `chrome.storage.sync` to the page and stats to the service worker, four times per second.
- `src/background.ts` draws the toolbar icon pixel by pixel. Any use of `OffscreenCanvas` in there can block while the GPU process is busy, for example with the very game being measured.
- `src/metrics/` holds one class per metric.

The only permission is `storage`. There is no remote code and there are no network requests.

## Development

```sh
bun run check
```

That runs ESLint, TypeScript, tests, and the extension build.
