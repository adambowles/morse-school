import { APP_VERSION } from './version.mjs'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

// Include public icons and hashed chunks and fonts from the actual production build.
const offline = {
  name: 'morse-school-offline',
  apply: 'build',
  writeBundle({ dir }) {
    const worker = readFileSync('src/worker.mjs', 'utf8')
    const hash = createHash('sha256').update(worker)
    const files = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
    const urls = files.map((file) => {
      const url = '/' + relative(dir, file).replaceAll('\\', '/')
      hash.update(url).update(readFileSync(file))
      return url
    })
    const build = { assets: urls, id: hash.digest('hex').slice(0, 16) }
    writeFileSync(join(dir, 'sw.js'), 'const build = ' + JSON.stringify(build) + '\n' + worker)
  }
}
export default {
  plugins: [offline],
  define: { __VERSION__: JSON.stringify(APP_VERSION) },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } }
}
