import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

function tmdbSearchDevRoute() {
  return {
    name: 'tmdb-search-dev-route',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/tmdb/search', async (req, res, next) => {
        try {
          const { default: handler } = await import('./server/api/tmdb/search.js')
          const requestUrl = new URL(req.url || '/', 'http://localhost')
          req.query = Object.fromEntries(requestUrl.searchParams.entries())
          const response = {
            setHeader: (name, value) => res.setHeader(name, value),
            status(statusCode) {
              res.statusCode = statusCode
              return this
            },
            json(payload) {
              res.setHeader('Content-Type', 'application/json; charset=utf-8')
              res.end(JSON.stringify(payload))
              return this
            },
          }
          await handler(req, response)
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), tmdbSearchDevRoute()],
    base: './',
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    build: {
      sourcemap: false,
      target: 'es2020',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/')) return 'react';
            if (id.includes('/node_modules/lucide-react/')) return 'icons';
            if (id.includes('/src/data/')) return 'catalogue-data';
          },
        },
      },
    },
    server: {
      allowedHosts: true,
    },
  }
})
