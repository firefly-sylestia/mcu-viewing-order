import { hasTmdbCredentials, tmdbFetch, tmdbImageUrl } from './auth.js';

const POSTER_CACHE = globalThis.__incursionTmdbPosterCache || (globalThis.__incursionTmdbPosterCache = new Map());
const POSTER_CACHE_TTL = 12 * 60 * 60 * 1000;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!hasTmdbCredentials()) return res.status(503).json({ error: 'TMDB is not configured' });

  const title = (req.query.title || '').toString().trim();
  const year = (req.query.year || '').toString().trim();
  const tmdbId = (req.query.tmdbId || '').toString().trim();
  const requestedMediaType = (req.query.mediaType || '').toString().trim() === 'tv' ? 'tv' : 'movie';
  const cacheKey = tmdbId ? `${requestedMediaType}:${tmdbId}:${req.query.details === '1' ? 'details' : 'poster'}` : `${requestedMediaType}:${title.toLowerCase()}:${year}:${req.query.details === '1' ? 'details' : 'poster'}`;
  const cached = POSTER_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < POSTER_CACHE_TTL) {
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=43200, stale-while-revalidate=86400');
    return res.status(200).json(cached.payload);
  }
  if (!title && !tmdbId) return res.status(400).json({ error: 'Missing title or tmdbId' });

  let best = null;
  if (tmdbId) {
    const detailRes = await tmdbFetch(`https://api.themoviedb.org/3/${requestedMediaType}/${tmdbId}?language=en-US`);
    if (!detailRes.ok) return res.status(detailRes.status).json({ error: 'TMDB id lookup failed' });
    const detail = await detailRes.json();
    best = { ...detail, id: detail.id, media_type: requestedMediaType };
  } else {
    const params = new URLSearchParams({ query: title, include_adult: 'false', language: 'en-US', page: '1' });
    if (year) params.set('year', year);

    const r = await tmdbFetch(`https://api.themoviedb.org/3/search/multi?${params.toString()}`);
    if (!r.ok) return res.status(r.status).json({ error: 'TMDB request failed' });
    const data = await r.json();
    const results = (data.results || []).filter(i => i.poster_path);
    // Prefer exact year match, then media_type match, then first result
    if (year) {
      const yearMatches = results.filter(i => {
        const date = i.release_date || i.first_air_date || '';
        return date.startsWith(year);
      });
      if (yearMatches.length > 0) {
        const exactType = yearMatches.find(i => i.media_type === requestedMediaType);
        best = exactType || yearMatches.find(i => i.media_type !== 'person') || yearMatches[0];
      } else {
        best = results.find(i => i.media_type === requestedMediaType) || results.find(i => i.media_type !== 'person') || results[0];
      }
    } else {
      best = results.find(i => i.media_type === requestedMediaType) || results.find(i => i.media_type !== 'person') || results[0];
    }
  }
  if (!best?.poster_path) return res.status(404).json({ poster: null });

  let actors = 'N/A';
  if (req.query.details === '1') {
    try {
      const mediaType = best.media_type === 'tv' ? 'tv' : 'movie';
      const creditsRes = await tmdbFetch(`https://api.themoviedb.org/3/${mediaType}/${best.id}/credits?language=en-US`);
      if (creditsRes.ok) {
        const credits = await creditsRes.json();
        actors = (credits?.cast || []).slice(0, 5).map(c => c?.name).filter(Boolean).join(', ') || 'N/A';
      }
    } catch {}
  }

  const details = req.query.details === '1' ? {
    Plot: best.overview || 'N/A',
    Year: (best.release_date || best.first_air_date || '').slice(0,4) || 'N/A',
    Released: best.release_date || best.first_air_date || '',
    imdbRating: best.vote_average ? Number(best.vote_average).toFixed(1) : 'N/A',
    Actors: actors,
  } : null;

  const payload = {
    poster: await tmdbImageUrl(best.poster_path, 'w500'),
    backdrop: await tmdbImageUrl(best.backdrop_path, 'w780', 'backdrop'),
    source: 'tmdb',
    tmdbId: best.id,
    mediaType: best.media_type || requestedMediaType,
    rating: best.vote_average ? Number(best.vote_average).toFixed(1) : null,
    releaseDate: best.release_date || best.first_air_date || null,
    overview: best.overview || null,
    details,
  };
  POSTER_CACHE.set(cacheKey, { savedAt: Date.now(), payload });
  if (POSTER_CACHE.size > 500) POSTER_CACHE.delete(POSTER_CACHE.keys().next().value);
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=43200, stale-while-revalidate=86400');
  return res.status(200).json(payload);
}
