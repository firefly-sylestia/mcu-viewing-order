const image = (path, size = 'w185') => path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
const headersFor = token => ({ Authorization: `Bearer ${token}`, accept: 'application/json' });
const cleanTitle = value => String(value || '').replace(/\s+S\d+(?:\s+Eps?\s+\d+(?:[–-]\d+)?)?.*$/i, '').replace(/\s+Season\s+\d+.*$/i, '').trim();
const norm = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

async function tmdbJson(url, headers, apiKey = '') {
  const separator = url.includes('?') ? '&' : '?';
  const target = apiKey ? `${url}${separator}api_key=${encodeURIComponent(apiKey)}` : url;
  const response = await fetch(target, { headers });
  if (!response.ok) {
    console.warn('[tmdb description] provider request failed:', response.status, url.split('?')[0]);
    return null;
  }
  return response.json();
}
async function findTmdbMatch(title, year, mediaType, headers, apiKey = '') {
  if (!title) return null;
  const endpoint = mediaType === 'tv' ? 'tv' : 'movie';
  const params = new URLSearchParams({ query: cleanTitle(title), include_adult: 'false', language: 'en-US', page: '1' });
  if (year) params.set(mediaType === 'tv' ? 'first_air_date_year' : 'year', String(year).slice(0, 4));
  const data = await tmdbJson(`https://api.themoviedb.org/3/search/${endpoint}?${params}`, headers, apiKey);
  const results = data?.results || [];
  const exact = results.filter(row => norm(row.name || row.title) === norm(cleanTitle(title)));
  const candidates = exact.length ? exact : results;
  return candidates.sort((a,b) => {
    const dateA = String(a.first_air_date || a.release_date || '');
    const dateB = String(b.first_air_date || b.release_date || '');
    const yearA = year && dateA.startsWith(String(year).slice(0,4)) ? 1 : 0;
    const yearB = year && dateB.startsWith(String(year).slice(0,4)) ? 1 : 0;
    return yearB - yearA || (b.popularity || 0) - (a.popularity || 0);
  })[0] || null;
}
async function getTvmazeCast(title, year) {
  try {
    const response = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(cleanTitle(title))}`);
    if (!response.ok) return [];
    const matches = await response.json();
    const normalized = norm(cleanTitle(title));
    const ranked = (matches || []).sort((a,b) => {
      const exactA = norm(a.show?.name) === normalized ? 1 : 0;
      const exactB = norm(b.show?.name) === normalized ? 1 : 0;
      const y = String(year || '');
      const yearA = y && String(a.show?.premiered || '').startsWith(y) ? 1 : 0;
      const yearB = y && String(b.show?.premiered || '').startsWith(y) ? 1 : 0;
      return exactB - exactA || yearB - yearA;
    });
    const showId = ranked[0]?.show?.id;
    if (!showId) return [];
    const detailResponse = await fetch(`https://api.tvmaze.com/shows/${showId}?embed=cast`);
    if (!detailResponse.ok) return [];
    const detail = await detailResponse.json();
    return (detail?._embedded?.cast || []).slice(0, 24).map(entry => ({
      id: entry.person?.id || entry.character?.id || entry.person?.name,
      name: entry.person?.name || 'Unknown performer',
      character: entry.character?.name || '',
      profile: entry.person?.image?.medium || entry.person?.image?.original || null,
      source: 'tvmaze',
    }));
  } catch (error) {
    console.warn('[tmdb description] TVmaze fallback failed:', error?.message || error);
    return [];
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const token = process.env.TMDB_READ_ACCESS_TOKEN || process.env.TMDB_API_KEY || process.env.TMDB_KEY;
  if (!token) return res.status(503).json({ error: 'TMDB credentials are missing. Add TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY in Vercel environment variables.', code: 'TMDB_NOT_CONFIGURED' });

  const title = String(req.query.title || '').trim();
  const year = String(req.query.year || '').trim();
  const tmdbId = String(req.query.tmdbId || '').trim();
  const requestedMediaType = String(req.query.mediaType || '').trim() === 'tv' ? 'tv' : 'movie';
  if (!title && !tmdbId) return res.status(400).json({ error: 'Missing title or tmdbId' });

  const isReadToken = String(token).length > 100 || String(token).includes('.');
  const headers = isReadToken ? headersFor(token) : { accept: 'application/json' };
  const apiKey = isReadToken ? '' : token;
  const requestTmdb = (url) => tmdbJson(url, headers, apiKey);
  try {
    let best = null;
    if (tmdbId && /^\d+$/.test(tmdbId)) {
      best = await requestTmdb(`https://api.themoviedb.org/3/${requestedMediaType}/${tmdbId}?language=en-US&append_to_response=credits,external_ids`);
      if (best) best = { ...best, media_type: requestedMediaType };
    }
    // A stale/wrong ID must not permanently hide cast. Retry with a title/year match.
    if ((!best || !(best.credits?.cast || []).length) && title) {
      const match = await findTmdbMatch(title, year, requestedMediaType, headers, apiKey);
      if (match) {
        const full = await requestTmdb(`https://api.themoviedb.org/3/${requestedMediaType}/${match.id}?language=en-US&append_to_response=credits,external_ids`);
        if (full) best = { ...match, ...full, media_type: requestedMediaType };
      }
    }
    if (!best) return res.status(404).json({ error: 'No matching title found' });

    let tmdbCast = best.credits?.cast || [];
    if (!tmdbCast.length) {
      const credits = await requestTmdb(`https://api.themoviedb.org/3/${requestedMediaType}/${best.id}/credits?language=en-US`);
      tmdbCast = credits?.cast || [];
    }
    let cast = tmdbCast.slice(0, 24).map(person => ({
      id: person.id,
      name: person.name,
      character: person.character || '',
      profile: image(person.profile_path),
      source: 'tmdb',
    }));
    if (requestedMediaType === 'tv' && (!cast.length || !cast.some(person => person.character))) {
      const tvmazeCast = await getTvmazeCast(title || best.name, year || String(best.first_air_date || '').slice(0,4));
      if (tvmazeCast.length && (!cast.length || tvmazeCast.some(person => person.character))) cast = tvmazeCast;
    }

    const poster = image(best.poster_path || best.still_path, 'w500');
    const backdrop = image(best.backdrop_path, 'w780');
    const mediaType = best.media_type === 'tv' ? 'tv' : 'movie';
    const runtime = mediaType === 'movie' ? best.runtime || null : best.episode_run_time?.[0] || null;
    const imdbId = best.imdb_id || best.external_ids?.imdb_id || null;
    const castSource = cast[0]?.source || (tmdbCast.length ? 'tmdb' : null);
    const payload = {
      success: true,
      poster,
      backdrop,
      title: best.title || best.name || title,
      overview: best.overview || null,
      rating: best.vote_average ? Number(best.vote_average).toFixed(1) : null,
      voteCount: best.vote_count || 0,
      popularity: best.popularity || 0,
      releaseDate: best.release_date || best.first_air_date || null,
      mediaType,
      tmdbId: best.id,
      imdbId,
      runtime,
      genres: best.genres || [],
      originalLanguage: best.original_language || null,
      status: best.status || null,
      homepage: best.homepage || null,
      tmdbUrl: `https://www.themoviedb.org/${mediaType}/${best.id}`,
      imdbUrl: imdbId ? `https://www.imdb.com/title/${imdbId}/` : null,
      cast,
      castSource,
      crew: (best.credits?.crew || []).filter(person => ['Director','Writer','Screenplay','Creator'].includes(person.job)).slice(0, 12).map(person => ({ id: person.id, name: person.name, role: person.job })),
      numberOfSeasons: best.number_of_seasons || null,
      numberOfEpisodes: best.number_of_episodes || null,
    };
    res.setHeader('Cache-Control', 'public, s-maxage=604800, stale-while-revalidate=2592000');
    return res.status(200).json(payload);
  } catch (error) {
    console.error('[tmdb] description error:', error);
    return res.status(502).json({ error: 'Could not load title details' });
  }
}