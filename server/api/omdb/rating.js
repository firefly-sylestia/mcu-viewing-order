// Returns null for 'not found', a data object on success, or a string error code.
async function omdbLookup(params) {
  const r = await fetch(`https://www.omdbapi.com/?${params.toString()}`);
  if (!r.ok) return 'http_error';
  const data = await r.json();
  if (data.Response === 'False') {
    const error = (data.Error || '').toLowerCase();
    if (error.includes('request limit')) return 'rate_limited';
    if (error.includes('invalid api key')) return 'invalid_key';
    return null;
  }
  return data;
}

function extractRating(data) {
  const tomato = (data?.Ratings || []).find(r => r.Source === 'Rotten Tomatoes');
  const meta = (data?.Ratings || []).find(r => r.Source === 'Metacritic');
  return {
    rating: data?.imdbRating && data.imdbRating !== 'N/A' ? data.imdbRating : '',
    tomatoRating: tomato?.Value && tomato.Value !== 'N/A' ? tomato.Value : '',
    metaRating: meta?.Value && meta.Value !== 'N/A' ? meta.Value : '',
    released: data?.Released && data.Released !== 'N/A' ? data.Released : '',
    source: 'omdb',
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  // Keep both credentials server-side. The second key is used if the first
  // is exhausted or rejected; no key is exposed to the browser.
  const keys = [...new Set([
    process.env.OMDB_API_KEY,
    process.env.OMDB_API_KEY_2,
  ].map(value => (value || '').trim()).filter(Boolean))];

  const title = (req.query.title || '').toString().trim();
  const year = (req.query.year || '').toString().trim();
  const imdbId = (req.query.imdbId || '').toString().trim();
  if (!title && !imdbId) return res.status(400).json({ error: 'Missing title or imdbId' });
  if (!keys.length) {
    return res.status(503).json({ error: 'OMDb API keys are not configured' });
  }

  // Only rotate credentials for key-specific failures. A genuine title miss
  // should not consume the second account's daily quota.
  const tryLookup = async (baseParams) => {
    for (const key of keys) {
      const params = new URLSearchParams(baseParams);
      params.set('apikey', key);
      const result = await omdbLookup(params);
      if (result && typeof result === 'object') return result;
      if (result === 'rate_limited' || result === 'invalid_key') continue;
      return null;
    }
    return 'all_keys_exhausted';
  };

  const respondWithLookup = async (params) => {
    const result = await tryLookup(params);
    if (result === 'all_keys_exhausted') {
      res.status(429).json({ error: 'All configured OMDb keys are rate-limited or invalid' });
      return true;
    }
    if (result) {
      res.status(200).json(extractRating(result));
      return true;
    }
    return false;
  };

  // 1. IMDb ID lookup (most reliable)
  if (imdbId) {
    if (await respondWithLookup(new URLSearchParams({ i: imdbId }))) return;
  }

  // 2. Full title + year
  const fullParams = new URLSearchParams({ t: title });
  if (year) fullParams.set('y', year);
  if (await respondWithLookup(fullParams)) return;

  // 3. Fallback for truncated titles, e.g. "I Am Groot S1".
  const words = title.split(/\s+/);
  const shortened = words.length > 3 ? words.slice(0, 3).join(' ') : words.length > 2 ? words.slice(0, 2).join(' ') : null;
  if (shortened && shortened !== title) {
    const fallbackParams = new URLSearchParams({ t: shortened });
    if (year) fallbackParams.set('y', year);
    if (await respondWithLookup(fallbackParams)) return;
  }

  return res.status(200).json({ rating: '', tomatoRating: '', metaRating: '', released: '', source: 'omdb' });
}
