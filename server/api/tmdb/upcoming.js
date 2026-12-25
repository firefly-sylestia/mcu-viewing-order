import { tmdbFetch, tmdbImageUrl } from './auth.js';

async function getAniListEvents(now) {
  const ymd = Number(new Date(now * 1000).toISOString().slice(0, 10).replaceAll('-', ''));
  const query = `query {
    Page(page: 1, perPage: 50) {
      airingSchedules(airingAt_greater: ${now}, airingAt_lesser: ${now + 60 * 86400}, sort: TIME) {
        airingAt episode
        media { id format countryOfOrigin title { english romaji } coverImage { large } siteUrl popularity }
      }
      media(type: ANIME, status_in: [NOT_YET_RELEASED, RELEASING], startDate_greater: ${ymd}, sort: POPULARITY_DESC) {
        id format countryOfOrigin startDate { year month day }
        title { english romaji }
        coverImage { large }
        siteUrl popularity
      }
    }
  }`;
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query }),
  });
  if (!response.ok) throw new Error(`AniList returned ${response.status}`);
  const data = await response.json();
  if (data.errors?.length) throw new Error(data.errors.map(error => error.message).join('; '));
  const page = data?.data?.Page || {};
  const episodes = (page.airingSchedules || []).filter(row => row.media?.countryOfOrigin === 'JP').map(row => {
    const media = row.media || {};
    const date = new Date(row.airingAt * 1000).toISOString().slice(0, 10);
    return { id: `anilist-${media.id}-episode-${row.episode}`, source: 'anilist', kind: 'episode', category: 'anime', title: media.title?.english || media.title?.romaji || 'Untitled anime', date, timestamp: row.airingAt, poster: media.coverImage?.large || null, label: `Episode ${row.episode}`, url: media.siteUrl || null, popularity: media.popularity || 0 };
  });
  const premieres = (page.media || []).filter(media => media.countryOfOrigin === 'JP' && media.startDate?.year && media.startDate?.month && media.startDate?.day).map(media => {
    const {year,month,day}=media.startDate;
    const date = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
    return { id: `anilist-${media.id}-premiere`, source: 'anilist', kind: 'premiere', category: 'anime', title: media.title?.english || media.title?.romaji || 'Untitled anime', date, timestamp: Date.parse(`${date}T12:00:00Z`) / 1000, poster: media.coverImage?.large || null, label: `${media.format || 'Anime'} premiere`, url: media.siteUrl || null, popularity: media.popularity || 0 };
  });
  const unique = new Map();
  [...episodes, ...premieres].forEach(event => { if (event.timestamp >= now) unique.set(event.id,event); });
  return [...unique.values()];
}

async function getTmdbEvents(now, token, category) {
  if (!token) return [];
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const end = new Date((now + 540 * 86400) * 1000).toISOString().slice(0, 10);
  const headers = { Authorization: `Bearer ${token}`, accept: 'application/json' };
  const isAnime = category === 'anime';
  const common = {
    language: 'en-US', include_adult: 'false', sort_by: 'popularity.desc',
    with_original_language: isAnime ? 'ja' : 'en',
    with_origin_country: isAnime ? 'JP' : 'US|GB|CA|AU',
    ...(isAnime ? { with_genres: '16' } : { 'vote_count.gte': '8' }),
  };
  const requests = [];
  for (const type of ['movie','tv']) {
    for (const page of [1,2]) {
      const params = new URLSearchParams({ ...common, page: String(page) });
      if (type === 'movie') {
        params.set('primary_release_date.gte', today);
        params.set('primary_release_date.lte', end);
      } else {
        params.set('first_air_date.gte', today);
        params.set('first_air_date.lte', end);
        params.set('include_null_first_air_dates', 'false');
      }
      requests.push({type,url:`https://api.themoviedb.org/3/discover/${type}?${params}`});
    }
  }
  const settled = await Promise.allSettled(requests.map(async ({type,url}) => {
    const response = await fetch(url,{headers});
    if (!response.ok) throw new Error(`TMDB ${category} ${type} failed (${response.status})`);
    const data = await response.json();
    return Promise.all((data.results || []).filter(item => item.poster_path && item.original_language === (isAnime ? 'ja' : 'en')).map(async item => {
      const date = type === 'movie' ? item.release_date : item.first_air_date;
      return {
        id:`tmdb-${category}-${type}-${item.id}`, source:'tmdb', tmdbId:item.id, mediaType:type, kind:type === 'movie' ? 'movie' : 'series',
        category, title:type === 'movie' ? item.title : item.name, date, overview:item.overview||'', rating:item.vote_average||null,
        poster: await tmdbImageUrl(item.poster_path, 'w500'),
        label:type === 'movie' ? (isAnime ? 'Anime film release' : 'Theatrical release') : (isAnime ? 'Anime series premiere' : 'Series premiere'),
        url:type === 'movie' ? `https://www.themoviedb.org/movie/${item.id}` : `https://www.themoviedb.org/tv/${item.id}`,
        popularity:item.popularity || 0,
        genres:(item.genre_ids || []).map(id => ({12:'Adventure',14:'Fantasy',16:'Animation',18:'Drama',27:'Horror',28:'Action',35:'Comedy',36:'History',53:'Thriller',9648:'Mystery',10749:'Romance',878:'Sci-Fi'}[id])).filter(Boolean),
      };
    }));
  }));
  const events = [];
  settled.forEach((result,index) => {
    if (result.status === 'fulfilled') events.push(...result.value);
    else console.warn('[upcoming] partial TMDB request failed:', category, requests[index].type, result.reason?.message || result.reason);
  });
  return events;
}

async function getTvmazeScheduleEvents(now) {
  // One cached full-schedule request avoids fanning out 14 daily requests
  // whenever multiple users open the calendar at the same time.
  const response = await fetch('https://api.tvmaze.com/schedule/full');
  if (!response.ok) throw new Error(`TVmaze full schedule failed (${response.status})`);
  const rows = await response.json();
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const horizon = new Date((now + 90 * 86400) * 1000).toISOString().slice(0, 10);
  return (rows || []).filter(row =>
    row.airdate >= today &&
    row.airdate <= horizon &&
    row.show?.image?.medium &&
    (!row.show.language || row.show.language === 'English')
  ).map(row => {
    const show = row.show;
    const premiere = Number(row.season) === 1 && Number(row.number) === 1;
    return {
      id: `tvmaze-${show.id}-${row.id}`,
      source: 'tvmaze',
      category: 'hollywood',
      kind: premiere ? 'premiere' : 'episode',
      title: show.name,
      date: row.airdate,
      poster: show.image.medium,
      label: premiere ? 'Series premiere' : `New episode · S${row.season || '?'} E${row.number || '?'}`,
      url: row.url || show.url || null,
      popularity: Number(show.rating?.average || 0),
      overview: row.summary ? String(row.summary).replace(/<[^>]*>/g, '') : '',
      mediaType: 'tv',
    };
  });
}
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const now = Math.floor(Date.now() / 1000);
  try {
    const token = process.env.TMDB_READ_ACCESS_TOKEN;
    const [animeList, animeTmdb, hollywood, tvmaze] = await Promise.all([
      getAniListEvents(now).catch(error => { console.error('[upcoming] AniList failed:', error?.message || error); return []; }),
      getTmdbEvents(now, token, 'anime').catch(error => { console.error('[upcoming] TMDB anime failed:', error?.message || error); return []; }),
      getTmdbEvents(now, token, 'hollywood').catch(error => { console.error('[upcoming] TMDB Hollywood failed:', error?.message || error); return []; }),
      getTvmazeScheduleEvents(now).catch(error => { console.error('[upcoming] TVmaze fallback failed:', error?.message || error); return []; }),
    ]);
    const seen = new Set();
    const events = [...animeList, ...animeTmdb, ...hollywood, ...tvmaze].filter(event => {
      if (!event?.title || !event?.date || event.date < new Date(now * 1000).toISOString().slice(0,10)) return false;
      const key = [event.category,String(event.title).toLowerCase().replace(/[^a-z0-9]/g,''),event.date,event.kind].join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    events.sort((a,b) => (b.popularity || 0) - (a.popularity || 0) || String(a.date).localeCompare(String(b.date)));
    const sourceHealth = { anilist: animeList.length > 0, tmdbAnime: animeTmdb.length > 0, tmdbHollywood: hollywood.length > 0, tvmaze: tvmaze.length > 0 };
    if (!events.length && !Object.values(sourceHealth).some(Boolean)) {
      return res.status(503).json({ events: [], error: 'Release providers are temporarily unavailable.' });
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ events, updatedAt: new Date().toISOString(), sources: sourceHealth });
  } catch (error) {
    console.error('[upcoming] feed failed:', error?.message || error);
    return res.status(503).json({ events: [], error: 'Release schedule is temporarily unavailable.' });
  }
}