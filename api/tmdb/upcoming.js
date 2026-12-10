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
    return {
      id: `anilist-${media.id}-episode-${row.episode}`,
      source: 'anilist', kind: 'episode', category: 'anime',
      animeId: media.id,
      title: media.title?.english || media.title?.romaji || 'Untitled anime',
      date, timestamp: row.airingAt, poster: media.coverImage?.large || null,
      episode: row.episode, label: `Episode ${row.episode}`, url: media.siteUrl || null,
    };
  });
  const premieres = (page.media || []).filter(media => media.countryOfOrigin === 'JP' && media.startDate?.year && media.startDate?.month && media.startDate?.day).map(media => {
    const {year,month,day}=media.startDate;
    const date = [year,String(month).padStart(2,'0'),String(day).padStart(2,'0')].join('-');
    return {
      id: `anilist-${media.id}-premiere`,
      source: 'anilist', kind: 'premiere', category: 'anime', animeId: media.id,
      title: media.title?.english || media.title?.romaji || 'Untitled anime',
      date, timestamp: Date.parse(`${date}T12:00:00Z`) / 1000,
      poster: media.coverImage?.large || null, label: `${media.format || 'Anime'} premiere`,
      url: media.siteUrl || null,
    };
  });
  const unique = new Map();
  [...episodes, ...premieres].forEach(event => { if (event.timestamp >= now) unique.set(event.id,event); });
  return [...unique.values()];
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const now = Math.floor(Date.now() / 1000);
    const events = await getAnimeEvents(now).catch(error => {
      console.error('[upcoming] AniList feed failed:', error?.message || error);
      return [];
    });
    events.sort((a,b)=>a.timestamp-b.timestamp);
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    return res.status(200).json({ events, updatedAt: new Date().toISOString() });
  } catch (error) {
    console.error('[upcoming] feed failed:', error?.message || error);
    return res.status(200).json({ events: [], error: 'Anime release schedule is temporarily unavailable.' });
  }
}
