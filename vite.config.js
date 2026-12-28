import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { withSharedMetadataCache } from './server/api/shared-metadata-cache.js'

const metadataCache = {
  '/api/omdb/rating': { fields: ['imdbId', 'title', 'year'], ttlSeconds: 86400 },
  '/api/tmdb/description': { fields: ['tmdbId', 'imdbId', 'title', 'year', 'mediaType'], ttlSeconds: 2592000 },
  '/api/tmdb/episodes': { fields: ['tmdbId', 'title', 'season'], ttlSeconds: 2592000 },
  '/api/tmdb/seasons': { fields: ['tmdbId', 'title'], ttlSeconds: 2592000 },
  '/api/tmdb/character-journey': { fields: ['personId', 'query'], ttlSeconds: 2592000 },
  '/api/tmdb/poster': { fields: ['tmdbId', 'title', 'year', 'mediaType'], ttlSeconds: 2592000 },
}

function tmdbDevRoutes() {
  const routes = {
    '/api/tmdb/search': () => import('./server/api/tmdb/search.js'),
    '/api/tmdb/description': () => import('./server/api/tmdb/description.js'),
    '/api/tmdb/episodes': () => import('./server/api/tmdb/episodes.js'),
    '/api/tmdb/seasons': () => import('./server/api/tmdb/seasons.js'),
    '/api/tmdb/character-journey': () => import('./server/api/tmdb/character-journey.js'),
    '/api/tmdb/poster': () => import('./server/api/tmdb/poster.js'),
    '/api/omdb/rating': () => import('./server/api/omdb/rating.js'),
  }

  return {
    name: 'tmdb-dev-routes',
    apply: 'serve',
    configureServer(server) {
      for (const [path, loadHandler] of Object.entries(routes)) {
        server.middlewares.use(path, async (req, res, next) => {
          try {
            const { default: handler } = await loadHandler()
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
            const cacheConfig = metadataCache[path]
            if (cacheConfig) await withSharedMetadataCache(req, response, path.slice('/api/'.length), cacheConfig, handler)
            else await handler(req, response)
          } catch (error) {
            next(error)
          }
        })
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''))
  return {
    plugins: [react(), tmdbDevRoutes()],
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
