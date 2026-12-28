export type Method = (this: unknown, ...args: Array<unknown>) => unknown

const wrappedMark = Symbol.for('three-fiber-universal-fps-overlay.wrapped')

// Repeated getExtension() calls can return the same object.
export function wrapMethod(target: object, name: string, wrap: (original: Method) => Method) {
  const original: unknown = Reflect.get(target, name)
  if (typeof original !== 'function' || Object.hasOwn(original, wrappedMark)) {
    return
  }
  const value = wrap(original as Method)
  Object.defineProperty(value, wrappedMark, {value: true})
  // Unlike Object.defineProperty, this doesn’t throw into the page’s call if the object is frozen.
  Reflect.defineProperty(target, name, {
    configurable: true,
    enumerable: true,
    value,
    writable: true,
  })
}
