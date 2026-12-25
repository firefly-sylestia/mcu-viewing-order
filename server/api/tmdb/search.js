import { hasTmdbCredentials, tmdbFetch } from './auth.js';

const image = (path, size) => path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
const SEARCH_CACHE = globalThis.__incursionTmdbSearchCache || (globalThis.__incursionTmdbSearchCache = new Map());
const SEARCH_CACHE_TTL = 5 * 60 * 1000;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed', results: [] });

  if (!hasTmdbCredentials()) return res.status(503).json({
    error: 'TMDB credentials are missing. Add TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN in Vercel.',
    code: 'TMDB_NOT_CONFIGURED',
    results: [],
  });

  const query = String(req.query.q || '').trim();
  if (query.length < 2) return res.status(400).json({ error: 'Query too short', results: [] });
  const cacheKey = query.toLocaleLowerCase();
  const cached = SEARCH_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < SEARCH_CACHE_TTL) {
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(cached.payload);
  }


  try {
    const params = new URLSearchParams({ query, include_adult: 'false', language: 'en-US', page: '1' });
    const response = await tmdbFetch(`https://api.themoviedb.org/3/search/multi?${params}`);
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      console.error('[tmdb] search upstream error:', response.status, detail.slice(0, 500));
      return res.status(response.status).json({
        error: `TMDB search failed (HTTP ${response.status}).`,
        detail: detail.slice(0, 300),
        code: response.status === 401 ? 'TMDB_AUTH_FAILED' : 'TMDB_SEARCH_FAILED',
        results: [],
      });
    }

    const data = await response.json();
    const results = (data.results || []).filter(item => ['movie', 'tv'].includes(item.media_type)).slice(0, 20).map(item => ({
      id: item.id, title: item.media_type === 'tv' ? item.name : item.title, type: item.media_type,
      poster: image(item.poster_path, 'w342'), backdrop: image(item.backdrop_path, 'w780'),
      year: String((item.media_type === 'tv' ? item.first_air_date : item.release_date) || '').slice(0, 4),
      rating: item.vote_average ? Number(item.vote_average).toFixed(1) : null,
      voteCount: item.vote_count || 0, overview: item.overview || '', runtime: null, genres: [],
      numberOfSeasons: null, numberOfEpisodes: null,
    }));
    const payload = { results, page: data.page || 1, totalPages: data.total_pages || 1, totalResults: data.total_results || results.length };
    SEARCH_CACHE.set(cacheKey, { savedAt: Date.now(), payload });
    if (SEARCH_CACHE.size > 250) SEARCH_CACHE.delete(SEARCH_CACHE.keys().next().value);

    // Do not let Vercel's CDN keep an empty/unauthorized response after key rotation.
    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json(payload);
  } catch (error) {
    console.error('[tmdb] search error:', error?.message || error);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.status(error?.status || 502).json({ error: error?.message || 'TMDB search request failed.', code: error?.status === 503 ? 'TMDB_NOT_CONFIGURED' : 'TMDB_SEARCH_FAILED', results: [] });
  }
}
