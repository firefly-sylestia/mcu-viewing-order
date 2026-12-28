import handler from '../../server/api/tmdb/description.js';
import { withSharedMetadataCache } from '../../server/api/shared-metadata-cache.js';

const cacheConfig = {
  fields: ['tmdbId', 'imdbId', 'title', 'year', 'mediaType'],
  ttlSeconds: 2592000,
};

export default function descriptionRoute(req, res) {
  return withSharedMetadataCache(req, res, 'tmdb/description', cacheConfig, handler);
}
