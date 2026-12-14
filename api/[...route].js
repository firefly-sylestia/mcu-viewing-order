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
  const normalize = value => {
    const parts = Array.isArray(value) ? value : String(value || '').split('/');
    return parts.map(part => String(part || '').trim()).filter(Boolean).join('/').replace(/^api\//, '');
  };
  const candidates = [
    normalize(req.query?.route),
    normalize(req.query?.path),
    normalize(req.query?.slug),
  ];
  for (const header of ['x-invoke-path', 'x-original-url']) {
    if (req.headers?.[header]) candidates.push(normalize(new URL(req.headers[header], 'http://localhost').pathname));
  }
  for (const raw of [req.url, req.originalUrl]) {
    if (!raw) continue;
    try { candidates.push(normalize(new URL(raw, 'http://localhost').pathname)); } catch {}
  }
  const route = candidates.map(value => value.replace(/^api\//, '')).find(value => routes[value]);
  if (!route) {
    console.error('[api router] unresolved route', {
      url: req.url,
      originalUrl: req.originalUrl,
      query: req.query,
      candidates,
    });
    return res.status(404).json({
      success: false,
      error: 'API endpoint not found',
      code: 'API_ROUTE_NOT_FOUND',
      requestedPath: req.url || req.originalUrl || null,
    });
  }
  return routes[route](req, res);
}
