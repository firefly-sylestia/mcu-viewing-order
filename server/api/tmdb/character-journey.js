import { hasTmdbCredentials, tmdbFetch, tmdbImageUrl } from './auth.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!hasTmdbCredentials()) return res.status(503).json({ success: false, error: 'TMDB is not configured' });
  const query = String(req.query.query || '').trim().slice(0, 100);
  const personId = String(req.query.personId || '').trim();
  try {
    if (personId) {
      if (!/^\d+$/.test(personId)) return res.status(400).json({ success: false, error: 'Invalid person id' });
      const response = await tmdbFetch(`https://api.themoviedb.org/3/person/${personId}/combined_credits?language=en-US`);
      if (!response.ok) return res.status(response.status).json({ success: false, error: 'Could not load performer credits' });
      const data = await response.json();
      const credits = await Promise.all((data.cast || []).filter(item => item.media_type === 'movie' || item.media_type === 'tv')
        .map(async item => {
          const releaseDate = item.release_date || item.first_air_date || '';
          const mediaType = item.media_type;
          return {
            id: item.id,
            mediaType,
            title: item.title || item.name || 'Untitled',
            character: item.character || '',
            releaseDate,
            poster: await tmdbImageUrl(item.poster_path, 'w342'),
            backdrop: await tmdbImageUrl(item.backdrop_path, 'w780', 'backdrop'),
            overview: item.overview || '',
            key: `${mediaType}-${item.id}-${item.character || ''}`,
          };
        }));
      credits.sort((a, b) => (a.releaseDate || '9999').localeCompare(b.releaseDate || '9999'));
      return res.status(200).json({ success: true, credits });
    }
    if (query.length < 2) return res.status(400).json({ success: false, error: 'Enter at least two characters' });
    const params = new URLSearchParams({ query, include_adult: 'false', language: 'en-US', page: '1' });
    const response = await tmdbFetch(`https://api.themoviedb.org/3/search/person?${params.toString()}`);
    if (!response.ok) return res.status(response.status).json({ success: false, error: 'Performer search failed' });
    const data = await response.json();
    const people = await Promise.all((data.results || []).slice(0, 8).map(async person => ({
      id: person.id,
      name: person.name,
      profile: await tmdbImageUrl(person.profile_path, 'w185', 'profile'),
      knownFor: (person.known_for || []).map(item => item.title || item.name).filter(Boolean).slice(0, 3),
    })));
    return res.status(200).json({ success: true, people });
  } catch (error) {
    console.error('[character-journey] TMDB request failed:', error);
    return res.status(500).json({ success: false, error: 'Character journey is temporarily unavailable' });
  }
}
