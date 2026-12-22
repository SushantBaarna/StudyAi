import { readFile, readdir, mkdir, writeFile, copyFile } from 'node:fs/promises'
const assets = {}
for (const file of await readdir('public')) assets[file] = (await readFile('public/' + file)).toString('base64')
// The Sites runtime accepts a self-contained module. Embed assets without a CDN or a build dependency.
let source = ''
for (const name of ['public/models.js', 'src/vision.js', 'src/api.js', 'src/router.js']) {
  const chunk = (await readFile(name, 'utf8')).replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '').replace(/^export\s+/gm, '')
  if (/^\s*(import|export)\s/m.test(chunk)) throw new Error('Unexpected module syntax left in ' + name)
  source += chunk + '\n'
}
source += 'const assets=' + JSON.stringify(assets) + '\n' +
`export default {
  fetch(request, env) {
    return handle(request, env, name => Object.hasOwn(assets, name) ? Uint8Array.from(atob(assets[name]), c => c.charCodeAt(0)) : null)
  }
}
`
await mkdir('dist/server', { recursive: true })
await mkdir('dist/.openai', { recursive: true })
await writeFile('dist/server/index.js', source)
await copyFile('.openai/hosting.json', 'dist/.openai/hosting.json')
const worker = await import('../dist/server/index.js')
const result = await worker.default.fetch(new Request('https://localhost/'), {})
if (!result.ok || !(await result.text()).includes('<title>SnapSolve</title>')) throw Error('Invalid app shell')
console.log('Built and validated private Worker with ' + Object.keys(assets).length + ' assets.')
