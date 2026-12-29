import { APP_VERSION } from './version.mjs'
export default {
  define: { __VERSION__: JSON.stringify(APP_VERSION) },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } }
}
