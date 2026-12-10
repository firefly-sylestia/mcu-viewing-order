async function getAnimeEvents(now) {
  const today = new Date(now * 1000);
  const ymd = Number(today.toISOString().slice(0, 10).replaceAll('-', ''));
  const query = `query {
    Page(page: 1, perPage: 50) {
      airingSchedules(airingAt_greater: ${now}, airingAt_lesser: ${now + 21 * 86400}, sort: TIME) {
        airingAt episode
        media { id format countryOfOrigin title { english romaji } coverImage { large } siteUrl }
      }
      media(type: ANIME, status: NOT_YET_RELEASED, startDate_greater: ${ymd}, sort: START_DATE) {
        id format countryOfOrigin seasonYear startDate { year month day }
        title { english romaji }
        coverImage { large }
        siteUrl
      }
    }
  }`;
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query }),
  });
  if (!response.ok) return [];
  const data = await response.json();
  const page = data?.data?.Page || {};
  const episodes = (page.airingSchedules || []).filter(row => row.media?.countryOfOrigin === 'JP').map(row => {
    const media = row.media || {};
    const date = new Date(row.airingAt * 1000).toISOString().slice(0, 10);
    return { id: `anilist-${media.id}-episode-${row.episode}`, source: 'anilist', kind: 'episode', category: 'anime', title: media.title?.english || media.title?.romaji || 'Untitled anime', date, timestamp: row.airingAt, poster: media.coverImage?.large || null, label: `Episode ${row.episode}`, url: media.siteUrl || null };
  });
  const premieres = (page.media || []).filter(media => media.countryOfOrigin === 'JP' && media.startDate?.year && media.startDate?.month && media.startDate?.day).map(media => {
    const {year,month,day}=media.startDate;
    const date = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
    return { id: `anilist-${media.id}-premiere`, source: 'anilist', kind: 'premiere', category: 'anime', title: media.title?.english || media.title?.romaji || 'Untitled anime', date, timestamp: Date.parse(`${date}T12:00:00Z`) / 1000, poster: media.coverImage?.large || null, label: `${media.format || 'Anime'} premiere`, url: media.siteUrl || null };
  });
  const unique = new Map();
  [...episodes, ...premieres].forEach(event => { if (event.timestamp >= now) unique.set(event.id,event); });
  return [...unique.values()];
}

async function getHollywoodEvents(now, token) {
  if (!token) return [];
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const end = new Date((now + 365 * 86400) * 1000).toISOString().slice(0, 10);
  const base = 'https://api.themoviedb.org/3/discover';
  const headers = { Authorization: `Bearer ${token}`, accept: 'application/json' };
  const common = { language: 'en-US', include_adult: 'false', sort_by: 'primary_release_date.asc', with_original_language: 'en', with_origin_country: 'US|GB|CA|AU', page: '1' };
  const requests = [
    ['movie', `${base}/movie?${new URLSearchParams({...common, 'primary_release_date.gte':today, 'primary_release_date.lte':end})}`],
    ['tv', `${base}/tv?${new URLSearchParams({...common, 'first_air_date.gte':today, 'first_air_date.lte':end, sort_by:'first_air_date.asc'})}`],
  ];
  const batches = await Promise.all(requests.map(async ([type,url]) => {
    const response = await fetch(url,{headers});
    if (!response.ok) throw new Error(`TMDB upcoming ${type} request failed`);
    const data = await response.json();
    return (data.results || []).filter(item => item.poster_path && (item.original_language || '') === 'en').map(item => {
      const date = type === 'movie' ? item.release_date : item.first_air_date;
      return { id:`tmdb-${type}-${item.id}`, source:'tmdb', kind:type === 'movie' ? 'movie' : 'series', category:'hollywood', title:type === 'movie' ? item.title : item.name, date, poster:`https://image.tmdb.org/t/p/w500${item.poster_path}`, label:type === 'movie' ? 'Theatrical release' : 'Series premiere', url:type === 'movie' ? `https://www.themoviedb.org/movie/${item.id}` : `https://www.themoviedb.org/tv/${item.id}` };
    });
  }));
  return batches.flat();
}
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const now = Math.floor(Date.now() / 1000);
    const token = process.env.TMDB_READ_ACCESS_TOKEN;
    const [animeEvents, hollywoodEvents] = await Promise.all([
      getAnimeEvents(now).catch(error => {
        console.error('[upcoming] AniList feed failed:', error?.message || error);
        return [];
      }),
      getHollywoodEvents(now, token).catch(error => {
        console.error('[upcoming] TMDB feed failed:', error?.message || error);
        return [];
      }),
    ]);
    const events = [...animeEvents, ...hollywoodEvents];
    events.sort((a, b) => String(a.date || '9999').localeCompare(String(b.date || '9999')));
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    return res.status(200).json({ events, updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('[upcoming] feed failed:', error?.message || error);
    return res.status(200).json({ events: [], error: 'Release schedule is temporarily unavailable.' });
  }
}
