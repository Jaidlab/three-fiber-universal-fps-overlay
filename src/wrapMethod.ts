export type Method = (this: unknown, ...args: Array<unknown>) => unknown

const wrappedMark = Symbol.for('three-fiber-universal-fps-overlay.wrapped')

/** replaces a method, unless it doesn’t exist or a previous injection into the same document has done it already */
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
