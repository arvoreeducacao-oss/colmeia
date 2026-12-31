import react from '@vitejs/plugin-react'
import { createLogger, defineConfig } from 'vite'

const server = 'http://localhost:3000'
const logger = createLogger()
const logError = logger.error
let toldNoServer = false

logger.error = (message, options) => {
  const cause = options?.error
  const refused = cause && 'code' in cause && cause.code === 'ECONNREFUSED'
  if (!refused || !message.includes('proxy error')) {
    logError(message, options)
    return
  }
  if (toldNoServer) return
  toldNoServer = true
  logger.info(`  No server at ${server}, so the screens show an invented company.`)
}

export default defineConfig({
  root: 'web',
  customLogger: logger,
  plugins: [react()],
  build: { outDir: '../dist/web', emptyOutDir: true },
  server: { proxy: { '/api': server, '/auth': server } },
})
