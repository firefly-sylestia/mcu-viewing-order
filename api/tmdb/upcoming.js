const image = (path, size = 'w500') => path ? `https://image.tmdb.org/t/p/${size}${path}` : null;
const headers = token => ({ Authorization: `Bearer ${token}`, accept: 'application/json' });
const dateOnly = value => value ? String(value).slice(0, 10) : null;

async function tmdb(path, token) {
  const response = await fetch(`https://api.themoviedb.org/3/${path}`, { headers: headers(token) });
  if (!response.ok) return {};
  return response.json();
}

async function getTmdbEvents(token) {
  if (!token) return [];
  const today = new Date().toISOString().slice(0, 10);
  const [movies, airing, onAir, premieres] = await Promise.all([
    tmdb('movie/upcoming?language=en-US&page=1&region=IN', token),
    tmdb('tv/airing_today?language=en-US&page=1', token),
    tmdb('tv/on_the_air?language=en-US&page=1', token),
    tmdb(`discover/tv?language=en-US&sort_by=first_air_date.asc&first_air_date.gte=${today}&page=1`, token),
  ]);
  const events = [];
  for (const item of movies.results || []) {
    const date = dateOnly(item.release_date);
    if (!date || date < new Date().toISOString().slice(0, 10)) continue;
    events.push({ id: `tmdb-movie-${item.id}`, source: 'tmdb', kind: 'movie', category: 'movie', tmdbId: item.id, title: item.title, date, timestamp: Date.parse(`${date}T23:59:59Z`) / 1000, poster: image(item.poster_path), backdrop: image(item.backdrop_path, 'w780'), overview: item.overview || '', year: date.slice(0, 4), label: 'Movie release' });
  }
  const shows = new Map();
  [...(airing.results || []), ...(onAir.results || []), ...(premieres.results || [])].forEach(show => { if (show?.id) shows.set(show.id, show); });
  for (const show of shows.values()) {
    const next = show.next_episode_to_air;
    const firstDate = dateOnly(show.first_air_date);
    const nextDate = dateOnly(next?.air_date);
    const date = nextDate && nextDate >= new Date().toISOString().slice(0, 10) ? nextDate : (firstDate && firstDate >= new Date().toISOString().slice(0, 10) ? firstDate : null);
    if (!date) continue;
    const isEpisode = Boolean(nextDate && nextDate === date);
    events.push({ id: `tmdb-tv-${show.id}-${isEpisode ? `${next.season_number}-${next.episode_number}` : 'premiere'}`, source: 'tmdb', kind: isEpisode ? 'episode' : 'series', category: 'series', tmdbId: show.id, mediaType: 'tv', title: show.name, date, timestamp: Date.parse(`${date}T23:59:59Z`) / 1000, poster: image(show.poster_path), backdrop: image(show.backdrop_path, 'w780'), overview: next?.overview || show.overview || '', year: date.slice(0, 4), season: next?.season_number || null, episode: next?.episode_number || null, label: isEpisode ? `Season ${next.season_number} · Episode ${next.episode_number}` : 'Series premiere' });
  }
  return events;
}

async function getAnimeEvents(now) {
  const query = `query { Page(page: 1, perPage: 50) { airingSchedules(airingAt_greater: ${now}, airingAt_lesser: ${now + 14 * 86400}, sort: TIME) { airingAt episode media { id format status seasonYear title { english romaji } coverImage { large } bannerImage genres siteUrl } } } }`;
  const response = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query }) });
  if (!response.ok) return [];
  const data = await response.json();
  return (data?.data?.Page?.airingSchedules || []).map(row => {
    const media = row.media || {};
    const date = new Date(row.airingAt * 1000).toISOString().slice(0, 10);
    return { id: `anilist-${media.id}-${row.episode}`, source: 'anilist', kind: 'episode', category: 'anime', animeId: media.id, title: media.title?.english || media.title?.romaji || 'Untitled anime', date, timestamp: row.airingAt, poster: media.coverImage?.large || null, backdrop: media.bannerImage || null, overview: '', year: media.seasonYear ? String(media.seasonYear) : date.slice(0, 4), episode: row.episode, label: `Episode ${row.episode}`, genres: media.genres || [], url: media.siteUrl || null };
  });
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const now = Math.floor(Date.now() / 1000);
    const [tmdbEvents, animeEvents] = await Promise.all([getTmdbEvents(process.env.TMDB_READ_ACCESS_TOKEN), getAnimeEvents(now).catch(() => [])]);
    const events = [...tmdbEvents, ...animeEvents].filter(event => event.timestamp >= now).sort((a, b) => a.timestamp - b.timestamp);
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    return res.status(200).json({ events, updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('[upcoming] feed failed:', error?.message || error);
    return res.status(200).json({ events: [], error: 'Upcoming releases are temporarily unavailable.' });
  }
}
