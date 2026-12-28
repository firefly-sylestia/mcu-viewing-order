import handler from '../../server/api/tmdb/seasons.js';
import { withSharedMetadataCache } from '../../server/api/shared-metadata-cache.js';

const cacheConfig = {
  fields: ['tmdbId', 'title'],
  ttlSeconds: 2592000,
};

export default function seasonsRoute(req, res) {
  return withSharedMetadataCache(req, res, 'tmdb/seasons', cacheConfig, handler);
}
