import path from 'node:path'

const root = path.resolve(import.meta.dir, '..')
const dist = path.join(root, 'dist')
const readJson = async (file: string) => Bun.file(path.join(root, file)).json() as Promise<Record<string, unknown>>
await Bun.$`rm -rf ${dist}`
await Bun.build({
  entrypoints: ['background', 'bridge', 'content', 'options'].map(name => path.join(root, 'src', `${name}.ts`)),
  format: 'iife',
  outdir: dist,
  target: 'browser',
})
const {version} = await readJson('package.json')
const manifest = {
  ...await readJson('extension/manifest.json'),
  version,
}
await Bun.write(path.join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2))
await Bun.write(path.join(dist, 'options.html'), Bun.file(path.join(root, 'extension/options.html')))
