import { openStore } from './store.mjs'
import { app } from './app.mjs'
import { APP_VERSION } from '../version.mjs'

const store = openStore(process.env.DB_PATH || './data/school.sqlite', process.env.SCHOOL_TIMEZONE)
const server = app(store)
server.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1', () => {
  console.log(`Morse School ${APP_VERSION} ready on port ${server.address().port}`)
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    server.close(() => store.close())
    // Browsers open spare connections that may never send a request, and Node
    // waits for those forever. Give real requests a moment, then hang up.
    setTimeout(() => server.closeAllConnections(), 2000).unref()
  })
}
