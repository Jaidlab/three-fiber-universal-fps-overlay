const hostStyle = {
  all: 'initial',
  border: '0',
  contain: 'layout style paint',
  height: 'auto',
  left: '0',
  margin: '0',
  padding: '0',
  'pointer-events': 'none',
  position: 'fixed',
  top: '0',
  width: 'max-content',
  'will-change': 'transform',
  'z-index': '2147483647',
}
// Unlike a style element, a constructed style sheet is not subject to the page’s content security policy.
const sheet = new CSSStyleSheet
sheet.replaceSync(`div {
  padding: 3px 6px;
  border-radius: 0 0 4px 0;
  background: rgb(0 0 0 / 0.72);
  color: #fff;
  font: 600 12px/1.35 ui-monospace, Consolas, monospace;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}`)
const setStyle = (element: HTMLElement, property: string, value: string) => element.style.setProperty(property, value, 'important')

/** a label in the upper left corner of a canvas, out of reach for the page’s styles and pointer events */
export class CanvasOverlay {
  readonly #canvas: HTMLCanvasElement
  readonly #host = document.createElement('div')
  readonly #label = document.createElement('div')
  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas
    for (const [property, value] of Object.entries(hostStyle)) {
      setStyle(this.#host, property, value)
    }
    const root = this.#host.attachShadow({mode: 'closed'})
    root.adoptedStyleSheets = [sheet]
    root.append(this.#label)
  }
  remove() {
    this.#host.remove()
  }
  show(text: string) {
    if (!this.#host.isConnected) {
      document.documentElement.append(this.#host)
    }
    if (this.#label.textContent !== text) {
      this.#label.textContent = text
    }
    const {bottom, height, left, right, top, width} = this.#canvas.getBoundingClientRect()
    const isVisible = width > 0 && height > 0 && bottom > 0 && right > 0 && top < innerHeight && left < innerWidth
    setStyle(this.#host, 'display', isVisible ? 'block' : 'none')
    setStyle(this.#host, 'transform', `translate(${Math.round(left)}px, ${Math.round(top)}px)`)
  }
}
