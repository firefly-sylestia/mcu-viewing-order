export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  const token = process.env.TMDB_READ_ACCESS_TOKEN;
  if (!token) return res.status(503).json({ success: false, error: 'TMDB is not configured' });
  const query = String(req.query.query || '').trim().slice(0, 100);
  const personId = String(req.query.personId || '').trim();
  const headers = { Authorization: `Bearer ${token}`, accept: 'application/json' };
  try {
    if (personId) {
      if (!/^\\d+$/.test(personId)) return res.status(400).json({ success: false, error: 'Invalid person id' });
      const response = await fetch(`https://api.themoviedb.org/3/person/${personId}/combined_credits?language=en-US`, { headers });
      if (!response.ok) return res.status(response.status).json({ success: false, error: 'Could not load performer credits' });
      const data = await response.json();
      const credits = (data.cast || []).filter(item => item.media_type === 'movie' || item.media_type === 'tv')
        .map(item => {
          const releaseDate = item.release_date || item.first_air_date || '';
          const mediaType = item.media_type;
          return {
            id: item.id,
            mediaType,
            title: item.title || item.name || 'Untitled',
            character: item.character || '',
            releaseDate,
            poster: item.poster_path ? `https://image.tmdb.org/t/p/w342${item.poster_path}` : null,
            backdrop: item.backdrop_path ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}` : null,
            overview: item.overview || '',
            key: `${mediaType}-${item.id}-${item.character || ''}`,
          };
        })
        .sort((a, b) => (a.releaseDate || '9999').localeCompare(b.releaseDate || '9999'));
      return res.status(200).json({ success: true, credits });
    }
    if (query.length < 2) return res.status(400).json({ success: false, error: 'Enter at least two characters' });
    const params = new URLSearchParams({ query, include_adult: 'false', language: 'en-US', page: '1' });
    const response = await fetch(`https://api.themoviedb.org/3/search/person?${params.toString()}`, { headers });
    if (!response.ok) return res.status(response.status).json({ success: false, error: 'Performer search failed' });
    const data = await response.json();
    const people = (data.results || []).slice(0, 8).map(person => ({
      id: person.id,
      name: person.name,
      profile: person.profile_path ? `https://image.tmdb.org/t/p/w185${person.profile_path}` : null,
      knownFor: (person.known_for || []).map(item => item.title || item.name).filter(Boolean).slice(0, 3),
    }));
    return res.status(200).json({ success: true, people });
  } catch (error) {
    console.error('[character-journey] TMDB request failed:', error);
    return res.status(500).json({ success: false, error: 'Character journey is temporarily unavailable' });
  }
}
