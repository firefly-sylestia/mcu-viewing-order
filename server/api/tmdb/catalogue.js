const image = path => path ? `https://image.tmdb.org/t/p/w500${path}` : null;
const COMPANY_FILTERS = {
  marvel: { with_companies: '420|38679', label: 'Marvel' },
  dc: { with_companies: '128064|9993', label: 'DC' },
};

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed', results: [] });

  // Prefer TMDB_API_KEY when both variables are configured so a rotated v3
  // key is not silently shadowed by an older read-access token.
  const apiKey = process.env.TMDB_API_KEY || process.env.TMDB_KEY;
  const readToken = process.env.TMDB_READ_ACCESS_TOKEN;
  const credential = apiKey || readToken;
  if (!credential) return res.status(503).json({
    error: 'TMDB credentials are missing. Add TMDB_API_KEY (v3 key) or TMDB_READ_ACCESS_TOKEN (API Read Access Token) in Vercel.',
    code: 'TMDB_NOT_CONFIGURED',
    results: [],
  });

  const category = String(req.query.category || 'trending').toLowerCase();
  const page = Math.min(500, Math.max(1, Number(req.query.page) || 1));
  const useBearer = !apiKey && Boolean(readToken);
  const headers = { accept: 'application/json', ...(useBearer ? { Authorization: `Bearer ${credential}` } : {}) };
  const authQuery = useBearer ? '' : `&api_key=${encodeURIComponent(credential)}`;
  const base = 'https://api.themoviedb.org/3';
  const common = { language: 'en-US', page: String(page), include_adult: 'false' };
  const requests = [];

  if (category === 'trending') {
    requests.push(['mixed', `${base}/trending/all/week`]);
  } else if (category === 'movies' || category === 'tv') {
    requests.push([category === 'tv' ? 'tv' : 'movie', `${base}/${category === 'tv' ? 'tv' : 'movie'}/popular`]);
  } else if (category === 'now-playing' || category === 'upcoming') {
    requests.push(['movie', `${base}/movie/${category === 'now-playing' ? 'now_playing' : 'upcoming'}`]);
  } else if (category === 'on-air' || category === 'airing-today') {
    requests.push(['tv', `${base}/tv/${category === 'on-air' ? 'on_the_air' : 'airing_today'}`]);
  } else if (category === 'top-rated') {
    requests.push(['movie', `${base}/movie/top_rated`], ['tv', `${base}/tv/top_rated`]);
  } else if (category === 'marvel' || category === 'dc') {
    const company = COMPANY_FILTERS[category];
    requests.push(['movie', `${base}/discover/movie`, { ...common, with_companies: company.with_companies, sort_by: 'popularity.desc' }]);
    requests.push(['tv', `${base}/discover/tv`, { ...common, with_companies: company.with_companies, sort_by: 'popularity.desc' }]);
  } else {
    return res.status(400).json({ error: 'Unknown catalogue category', results: [] });
  }

  try {
    const batches = await Promise.all(requests.map(async ([type, endpoint, extra = common]) => {
      const params = new URLSearchParams(extra);
      const response = await fetch(`${endpoint}?${params}${authQuery}`, { headers });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        throw new Error(`TMDB ${type} catalogue request failed (${response.status}) ${detail.slice(0, 300)}`);
      }
      const data = await response.json();
      return (data.results || [])
        .filter(item => ['movie', 'tv'].includes(type === 'mixed' ? item.media_type : type))
        .map(item => {
          const mediaType = type === 'mixed' ? item.media_type : type;
          return {
            id: item.id,
            type: mediaType,
            title: mediaType === 'tv' ? item.name : item.title,
            year: String((mediaType === 'tv' ? item.first_air_date : item.release_date) || '').slice(0, 4),
            poster: image(item.poster_path),
            backdrop: image(item.backdrop_path),
            rating: item.vote_average ? Number(item.vote_average).toFixed(1) : null,
            overview: item.overview || '',
            voteCount: item.vote_count || 0,
            popularity: item.popularity || 0,
          };
        });
    }));

    // Keep titles even when TMDB has no poster; the UI can render its fallback art.
    const results = batches.flat().sort((a, b) =>
      category === 'top-rated'
        ? Number(b.rating || 0) - Number(a.rating || 0)
        : Number(b.popularity || 0) - Number(a.popularity || 0)
    );
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.status(200).json({ results, category, page });
  } catch (error) {
    console.error('[tmdb] catalogue error:', error?.message || error);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    return res.status(502).json({ error: error?.message || 'Could not load the catalogue', code: 'TMDB_CATALOGUE_FAILED', results: [] });
  }
}
