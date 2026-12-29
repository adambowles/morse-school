import { readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { APP_VERSION } from '../version.mjs'

if (process.argv[2] === '--version') console.log(APP_VERSION)
else {
  for (const dir of ['server', 'shared', 'scripts', 'src', 'tests']) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.mjs'))) {
      execFileSync(process.execPath, ['--check', dir + '/' + file], { stdio: 'inherit' })
    }
  }
  console.log('Morse School', APP_VERSION)
}
