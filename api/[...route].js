// Single Vercel Function entrypoint for all legacy /api/* endpoints.
import kinocheckTrailer from '../server/api/kinocheck/trailer.js';
import omdbRating from '../server/api/omdb/rating.js';
import openviduToken from '../server/api/openvidu/token.js';
import tmdbCatalogue from '../server/api/tmdb/catalogue.js';
import tmdbCharacterJourney from '../server/api/tmdb/character-journey.js';
import tmdbDescription from '../server/api/tmdb/description.js';
import tmdbEpisodes from '../server/api/tmdb/episodes.js';
import tmdbPoster from '../server/api/tmdb/poster.js';
import tmdbSearch from '../server/api/tmdb/search.js';
import tmdbSeasons from '../server/api/tmdb/seasons.js';
import tmdbUpcoming from '../server/api/tmdb/upcoming.js';
import torrentSearch from '../server/api/torrent/search.js';
import watchRoomShare from '../server/api/watch-room-share.js';
import { withSharedMetadataCache } from '../server/api/shared-metadata-cache.js';

const metadataCache = {
  'omdb/rating': { fields: ['imdbId', 'title', 'year'], ttlSeconds: 86400 },
  'tmdb/description': { fields: ['tmdbId', 'imdbId', 'title', 'year', 'mediaType'], ttlSeconds: 2592000 },
  'tmdb/episodes': { fields: ['tmdbId', 'title', 'season'], ttlSeconds: 2592000 },
  'tmdb/seasons': { fields: ['tmdbId', 'title'], ttlSeconds: 2592000 },
  'tmdb/character-journey': { fields: ['personId', 'query'], ttlSeconds: 2592000 },
  'tmdb/poster': { fields: ['tmdbId', 'title', 'year', 'mediaType'], ttlSeconds: 2592000 },
};

const routes = {
  'kinocheck/trailer': kinocheckTrailer,
  'omdb/rating': omdbRating,
  'openvidu/token': openviduToken,
  'tmdb/catalogue': tmdbCatalogue,
  'tmdb/character-journey': tmdbCharacterJourney,
  'tmdb/description': tmdbDescription,
  'tmdb/episodes': tmdbEpisodes,
  'tmdb/poster': tmdbPoster,
  'tmdb/search': tmdbSearch,
  'tmdb/seasons': tmdbSeasons,
  'tmdb/upcoming': tmdbUpcoming,
  'torrent/search': torrentSearch,
  'watch-room-share': watchRoomShare,
};

export default async function handler(req, res) {
  // Vercel normally supplies the catch-all segments in req.query.route. Keep a
  // pathname fallback as well: some runtimes/adapters omit that field while
  // preserving the original URL, which otherwise makes valid API paths 404.
  const queryRoute = Array.isArray(req.query?.route)
    ? req.query.route.join('/')
    : String(req.query?.route || '');
  let pathRoute = '';
  try {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    pathRoute = pathname.startsWith('/api/')
      ? pathname.slice('/api/'.length).split('/').filter(Boolean).join('/')
      : pathname.split('/').filter(Boolean).join('/');
  } catch {}
  const route = routes[queryRoute] ? queryRoute : pathRoute;
  const endpoint = routes[route];
  if (!endpoint) return res.status(404).json({ success: false, error: 'API endpoint not found' });
  const cacheConfig = metadataCache[route];
  if (cacheConfig) return withSharedMetadataCache(req, res, route, cacheConfig, endpoint);
  return endpoint(req, res);
}
