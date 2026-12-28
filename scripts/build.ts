import path from 'node:path'

import manifest from '../extension/manifest.json' with {type: 'json'}
import pkg from '../package.json' with {type: 'json'}

const root = path.resolve(import.meta.dir, '..')
const dist = path.join(root, 'dist')
await Bun.$`rm -rf ${dist}`
await Bun.build({
  entrypoints: ['background', 'bridge', 'content', 'options'].map(name => path.join(root, 'src', `${name}.ts`)),
  format: 'iife',
  outdir: dist,
  target: 'browser',
})
await Bun.write(path.join(dist, 'manifest.json'), JSON.stringify({
  ...manifest,
  version: pkg.version,
}, null, 2))
await Bun.write(path.join(dist, 'options.html'), Bun.file(path.join(root, 'extension/options.html')))
