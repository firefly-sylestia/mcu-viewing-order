import { tmdbImageUrl } from './auth.js';

const headers = token => token ? { Authorization: `Bearer ${token}`, accept: 'application/json' } : { accept: 'application/json' };
const clean = value => String(value || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const cleanSeriesTitle = value => String(value || '').replace(/\s+S\d+(?:\s+Eps?\s+\d+(?:[–-]\d+)?)?.*$/i, '').replace(/\s+Season\s+\d+.*$/i, '').trim();

async function searchTmdbId(title, token) {
  const searchTitle = cleanSeriesTitle(title);
  if (!searchTitle || !token) return '';
  const response = await fetch(`https://api.themoviedb.org/3/search/tv?query=${encodeURIComponent(searchTitle)}&include_adult=false&language=en-US&page=1`, { headers: headers(token) });
  if (!response.ok) return '';
  const data = await response.json();
  const wanted = clean(searchTitle);
  const ranked = (data.results || []).map(show => {
    const name = clean(show.name);
    return { id: show.id, score: name === wanted ? 3 : name.includes(wanted) || wanted.includes(name) ? 2 : 0, popularity: Number(show.popularity) || 0 };
  }).filter(show => show.score > 0).sort((a,b)=>b.score-a.score||b.popularity-a.popularity);
  return ranked[0]?.id ? String(ranked[0].id) : '';
}

async function fromTmdb(tmdbId, season, token) {
  if (!tmdbId || !token) return [];
  const response = await fetch(`https://api.themoviedb.org/3/tv/${encodeURIComponent(tmdbId)}/season/${encodeURIComponent(season)}?language=en-US`, { headers: headers(token) });
  if (!response.ok) return [];
  const data = await response.json();
  return Promise.all((data.episodes || []).filter(ep => Number.isInteger(Number(ep.episode_number)) && Number(ep.episode_number) > 0).map(async ep => ({
    episode_number: Number(ep.episode_number), episode: Number(ep.episode_number),
    name: ep.name || `Episode ${ep.episode_number}`, title: ep.name || `Episode ${ep.episode_number}`,
    overview: ep.overview || '', still: await tmdbImageUrl(ep.still_path, 'w300', 'still'),
    air_date: ep.air_date || null, runtime: ep.runtime || null, source: 'tmdb'
  })));
}

async function fromTvMaze(title, season) {
  const searchTitle = cleanSeriesTitle(title);
  if (!searchTitle) return [];
  const search = await fetch(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(searchTitle)}`);
  if (!search.ok) return [];
  const results = await search.json();
  const wanted = clean(searchTitle);
  const ranked = (results || []).map(row => ({ show: row.show, score: clean(row.show?.name) === wanted ? 2 : clean(row.show?.name).includes(wanted) || wanted.includes(clean(row.show?.name)) ? 1 : 0 })).sort((a,b)=>b.score-a.score);
  const match = ranked.find(row => row.score > 0)?.show || (ranked.length === 1 ? ranked[0].show : null);
  if (!match?.id) return [];
  const response = await fetch(`https://api.tvmaze.com/shows/${match.id}/episodes?specials=1`);
  if (!response.ok) return [];
  const rows = await response.json();
  return (rows || []).filter(ep => Number(ep.season) === Number(season) && Number(ep.number) > 0).map(ep => ({
    episode_number: Number(ep.number), episode: Number(ep.number),
    name: ep.name || `Episode ${ep.number}`, title: ep.name || `Episode ${ep.number}`,
    overview: String(ep.summary || '').replace(/<[^>]*>/g, '').trim(),
    still: ep.image?.medium || ep.image?.original || null,
    air_date: ep.airdate || null, runtime: ep.runtime || null, source: 'tvmaze'
  }));
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const tmdbId = String(req.query.tmdbId || '').trim();
  const season = String(req.query.season ?? '1').trim();
  const title = String(req.query.title || '').trim();
  const expectedRaw = String(req.query.expectedEpisodes || '').trim();
  const expectedEpisodes = expectedRaw ? Number(expectedRaw) : null;
  if ((!/^\d+$/.test(tmdbId) && !title) || !/^\d+$/.test(season)) return res.status(400).json({ error: 'A TMDB ID or series title and a valid season are required.' });
  if (expectedRaw && (!/^\d+$/.test(expectedRaw) || expectedEpisodes < 1 || expectedEpisodes > 500)) return res.status(400).json({ error: 'Expected episode count must be between 1 and 500.' });
  try {
    let episodes = [];
    let source = '';
    const token = process.env.TMDB_READ_ACCESS_TOKEN;
    const needsMoreEpisodes = () => expectedEpisodes && episodes.length < expectedEpisodes;
    try { episodes = await fromTmdb(tmdbId, season, token); if (episodes.length) source = 'tmdb'; } catch {}
    if (title && token && (!episodes.length || needsMoreEpisodes())) {
      try {
        const searchedId = await searchTmdbId(title, token);
        if (searchedId && searchedId !== tmdbId) {
          const searchedEpisodes = await fromTmdb(searchedId, season, token);
          if (searchedEpisodes.length > episodes.length || (expectedEpisodes && searchedEpisodes.length >= expectedEpisodes)) {
            episodes = searchedEpisodes;
            source = 'tmdb-search';
          }
        }
      } catch {}
    }
    if (title && (!episodes.length || needsMoreEpisodes())) {
      try {
        const tvmazeEpisodes = await fromTvMaze(title, season);
        if (tvmazeEpisodes.length > episodes.length) {
          episodes = tvmazeEpisodes;
          source = 'tvmaze';
        }
      } catch {}
    }
    // Cache only real episode data. A transient provider failure must not
    // become a cached empty season for every visitor.
    res.setHeader('Cache-Control', episodes.length ? 'public, s-maxage=21600, stale-while-revalidate=86400' : 'no-store');
    return res.status(200).json({ success: true, tmdbId: tmdbId || null, title: title || null, season: Number(season), source: source || null, episodes });
  } catch { return res.status(500).json({ error: 'Failed to fetch season episodes.', episodes: [] }); }
}
