import { getOpenMetadata } from '../providers/open-metadata.js';
import { tmdbImageUrl } from './auth.js';


const headersFor = token => ({ Authorization: `Bearer ${token}`, accept: 'application/json' });
const cleanTitle = value => String(value || '').replace(/\\s+S\\d+(?:\\s+Eps?\\s+\\d+(?:[–-]\\d+)?)?.*$/i, '').replace(/\\s+Season\\s+\\d+.*$/i, '').trim();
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

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const title = String(req.query.title || '').trim();
  const year = String(req.query.year || '').trim();
  const tmdbId = String(req.query.tmdbId || '').trim();
  const imdbId = String(req.query.imdbId || '').trim();
  const requestedMediaType = String(req.query.mediaType || '').trim() === 'tv' ? 'tv' : 'movie';
  if (!title && !tmdbId && !imdbId) return res.status(400).json({ error: 'Missing title, tmdbId or imdbId' });

  const apiKey = process.env.TMDB_API_KEY || process.env.TMDB_KEY || '';
  const readToken = process.env.TMDB_READ_ACCESS_TOKEN || '';
  const credential = apiKey || readToken;
  const useBearer = !apiKey && Boolean(readToken);
  const headers = useBearer ? headersFor(credential) : { accept: 'application/json' };
  const authKey = useBearer ? '' : credential;
  const requestTmdb = url => tmdbJson(url, headers, authKey);

  try {
    let best = null;
    if (credential) {
      if (tmdbId && /^\\d+$/.test(tmdbId)) {
        best = await requestTmdb(`https://api.themoviedb.org/3/${requestedMediaType}/${tmdbId}?language=en-US&append_to_response=credits,external_ids`);
        if (best) best = { ...best, media_type: requestedMediaType };
      }
      // A stale/wrong ID must not permanently hide cast. Retry with a title/year match.
      if ((!best || !(best.credits?.cast || []).length) && title) {
        const match = await findTmdbMatch(title, year, requestedMediaType, headers, authKey);
        if (match) {
          const full = await requestTmdb(`https://api.themoviedb.org/3/${requestedMediaType}/${match.id}?language=en-US&append_to_response=credits,external_ids`);
          if (full) best = { ...match, ...full, media_type: requestedMediaType };
        }
      }
    }

    const resolvedTitle = title || best?.title || best?.name || '';
    const openMetadata = await getOpenMetadata({
      title: resolvedTitle,
      year: year || String(best?.release_date || best?.first_air_date || '').slice(0, 4),
      mediaType: requestedMediaType,
      imdbId: imdbId || best?.imdb_id || best?.external_ids?.imdb_id || '',
    });
    const tvmaze = openMetadata.tvmaze;
    const wikidata = openMetadata.wikidata;
    const commons = openMetadata.commons;

    // Keep TMDB as the primary source, then enrich/fill gaps with keyless providers.
    if (!best && (tvmaze || wikidata)) {
      best = {
        id: null, // These provider IDs are not TMDB IDs; never expose them as tmdbId.
        title: tvmaze?.title || wikidata?.title || resolvedTitle,
        name: tvmaze?.title || wikidata?.title || resolvedTitle,
        overview: tvmaze?.overview || wikidata?.description || '',
        poster_path: null,
        release_date: tvmaze?.releaseDate || (wikidata?.year ? `${wikidata.year}-01-01` : null),
        first_air_date: tvmaze?.releaseDate || (wikidata?.year ? `${wikidata.year}-01-01` : null),
        vote_average: null,
        vote_count: 0,
        runtime: tvmaze?.runtime || null,
        genres: (tvmaze?.genres || []).map(name => ({ id: name, name })),
        status: tvmaze?.status || null,
        homepage: tvmaze?.homepage || null,
        credits: { cast: tvmaze?.cast || [], crew: [] },
        external_ids: { imdb_id: tvmaze?.imdbId || wikidata?.imdbId || imdbId || null },
        media_type: requestedMediaType,
      };
    }

    if (!best) {
      res.setHeader('Cache-Control', 'public, s-maxage=43200, stale-while-revalidate=604800');
      return res.status(404).json({ error: 'No matching title found in configured metadata providers', providers: openMetadata.sources });
    }

    let tmdbCast = best.credits?.cast || [];
    if (credential && !tmdbCast.length && best.id && best.media_type !== 'tvmaze') {
      const credits = await requestTmdb(`https://api.themoviedb.org/3/${requestedMediaType}/${best.id}/credits?language=en-US`);
      tmdbCast = credits?.cast || [];
    }
    let cast = await Promise.all(tmdbCast.slice(0, 24).map(async person => ({
      id: person.id,
      name: person.name,
      character: person.character || '',
      profile: await tmdbImageUrl(person.profile_path, 'w185', 'profile'),
      source: 'tmdb',
    })));
    if (!cast.length && tvmaze?.cast?.length) cast = tvmaze.cast;

    const poster = await tmdbImageUrl(best.poster_path || best.still_path, 'w500') || tvmaze?.poster || commons?.url || null;
    const backdrop = await tmdbImageUrl(best.backdrop_path, 'w780', 'backdrop') || null;
    const mediaType = best.media_type === 'tv' || requestedMediaType === 'tv' ? 'tv' : 'movie';
    const runtime = mediaType === 'movie' ? best.runtime || null : best.episode_run_time?.[0] || tvmaze?.runtime || null;
    const resolvedImdbId = best.imdb_id || best.external_ids?.imdb_id || tvmaze?.imdbId || wikidata?.imdbId || imdbId || null;
    const castSource = cast[0]?.source || (tmdbCast.length ? 'tmdb' : null);
    const payload = {
      success: true,
      poster,
      backdrop,
      title: best.title || best.name || resolvedTitle,
      overview: best.overview || tvmaze?.overview || wikidata?.description || null,
      rating: best.vote_average ? Number(best.vote_average).toFixed(1) : tvmaze?.rating || null,
      voteCount: best.vote_count || 0,
      popularity: best.popularity || 0,
      releaseDate: best.release_date || best.first_air_date || tvmaze?.releaseDate || (wikidata?.year ? `${wikidata.year}-01-01` : null),
      mediaType,
      tmdbId: credential && best.id && best.media_type !== 'tvmaze' ? best.id : null,
      imdbId: resolvedImdbId,
      runtime,
      genres: best.genres || (tvmaze?.genres || []).map(name => ({ id: name, name })),
      originalLanguage: best.original_language || null,
      status: best.status || tvmaze?.status || null,
      homepage: best.homepage || tvmaze?.homepage || null,
      tmdbUrl: credential && best.id && best.media_type !== 'tvmaze' ? `https://www.themoviedb.org/${mediaType}/${best.id}` : null,
      imdbUrl: resolvedImdbId ? `https://www.imdb.com/title/${resolvedImdbId}/` : null,
      tvmazeUrl: tvmaze?.tvmazeUrl || null,
      wikidataUrl: wikidata?.wikidataUrl || null,
      wikipediaUrl: wikidata?.wikipediaUrl || null,
      cast,
      castSource,
      crew: (best.credits?.crew || []).filter(person => ['Director','Writer','Screenplay','Creator'].includes(person.job)).slice(0, 12).map(person => ({ id: person.id, name: person.name, role: person.job })),
      numberOfSeasons: best.number_of_seasons || null,
      numberOfEpisodes: best.number_of_episodes || null,
      metadataSources: [...new Set([...(credential && best.id && best.media_type !== 'tvmaze' ? ['tmdb'] : []), ...openMetadata.sources])],
      imageAttribution: commons ? {
        source: 'Wikimedia Commons',
        filePage: commons.filePage,
        license: commons.license,
        licenseUrl: commons.licenseUrl,
        artist: commons.artist,
        credit: commons.credit,
        attributionRequired: commons.attributionRequired,
      } : null,
      attribution: {
        tvmaze: Boolean(tvmaze),
        wikidata: Boolean(wikidata),
        wikimediaCommons: Boolean(commons),
      },
    };
    res.setHeader('Cache-Control', 'public, s-maxage=43200, stale-while-revalidate=604800');
    return res.status(200).json(payload);
  } catch (error) {
    console.error('[metadata] description error:', error);
    return res.status(502).json({ error: 'Could not load title details from metadata providers' });
  }
}
