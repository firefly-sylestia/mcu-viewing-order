import handler from '../../server/api/tmdb/episodes.js';
import { withSharedMetadataCache } from '../../server/api/shared-metadata-cache.js';

const cacheConfig = {
  fields: ['tmdbId', 'title', 'season', 'expectedEpisodes'],
  ttlSeconds: 2592000,
};

export default function episodesRoute(req, res) {
  return withSharedMetadataCache(req, res, 'tmdb/episodes', cacheConfig, handler);
}
