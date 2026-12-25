const image = (path, size) => path ? `https://image.tmdb.org/t/p/${size}${path}` : null;

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed', results: [] });

  // Prefer the explicitly named v3 API key when both credentials exist.
  // This prevents a stale TMDB_READ_ACCESS_TOKEN from shadowing a newly
  // rotated TMDB_API_KEY in Vercel.
  const apiKey = process.env.TMDB_API_KEY || process.env.TMDB_KEY;
  const readToken = process.env.TMDB_READ_ACCESS_TOKEN;
  const credential = apiKey || readToken;
  if (!credential) return res.status(503).json({
    error: 'TMDB credentials are missing. Add TMDB_API_KEY (v3 key) or TMDB_READ_ACCESS_TOKEN (API Read Access Token) in Vercel.',
    code: 'TMDB_NOT_CONFIGURED',
    results: [],
  });

  const query = String(req.query.q || '').trim();
  if (query.length < 2) return res.status(400).json({ error: 'Query too short', results: [] });

  const useBearer = !apiKey && Boolean(readToken);
  const headers = { accept: 'application/json', ...(useBearer ? { Authorization: `Bearer ${credential}` } : {}) };
  const authQuery = useBearer ? '' : `&api_key=${encodeURIComponent(credential)}`;

  try {
    const params = new URLSearchParams({ query, include_adult: 'false', language: 'en-US', page: '1' });
    const response = await fetch(`https://api.themoviedb.org/3/search/multi?${params}${authQuery}`, { headers });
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
    const matches = (data.results || [])
      .filter(item => ['movie', 'tv'].includes(item.media_type))
      .slice(0, 10);

    const results = await Promise.all(matches.map(async item => {
      let detail = item;
      try {
        const detailParams = new URLSearchParams({ language: 'en-US' });
        const detailResponse = await fetch(
          `https://api.themoviedb.org/3/${item.media_type}/${item.id}?${detailParams}${authQuery}`,
          { headers }
        );
        if (detailResponse.ok) detail = { ...item, ...(await detailResponse.json()) };
      } catch (error) {
        console.warn('[tmdb] detail enrichment failed:', item.id, error?.message || error);
      }

      const date = item.media_type === 'tv'
        ? (item.first_air_date || detail.first_air_date || '')
        : (item.release_date || detail.release_date || '');
      const runtime = item.media_type === 'tv'
        ? detail.episode_run_time?.[0]
        : detail.runtime;

      return {
        id: item.id,
        title: item.media_type === 'tv' ? item.name : item.title,
        type: item.media_type,
        poster: image(item.poster_path || detail.poster_path, 'w342'),
        backdrop: image(item.backdrop_path || detail.backdrop_path, 'w780'),
        year: String(date).slice(0, 4),
        rating: item.vote_average ? Number(item.vote_average).toFixed(1) : null,
        voteCount: item.vote_count || 0,
        overview: item.overview || detail.overview || null,
        runtime: runtime || null,
        genres: (detail.genres || []).map(genre => genre.name),
        numberOfSeasons: detail.number_of_seasons || null,
        numberOfEpisodes: detail.number_of_episodes || null,
      };
    }));

    // Do not let Vercel's CDN keep an empty/unauthorized response after key rotation.
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.status(200).json({ results, page: data.page || 1, totalPages: data.total_pages || 1, totalResults: data.total_results || results.length });
  } catch (error) {
    console.error('[tmdb] search error:', error?.message || error);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.status(502).json({ error: error?.message || 'TMDB search request failed.', code: 'TMDB_SEARCH_FAILED', results: [] });
  }
}
