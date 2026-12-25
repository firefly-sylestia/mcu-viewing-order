const base = 'https://api.themoviedb.org/3';

export function hasTmdbCredentials() {
  return Boolean(process.env.TMDB_API_KEY || process.env.TMDB_KEY || process.env.TMDB_READ_ACCESS_TOKEN);
}

/**
 * Try configured TMDB credentials in order, falling back to the next credential
 * only when TMDB rejects the current one as unauthorized/forbidden.
 */
export async function tmdbFetch(url, options = {}) {
  const candidates = [];
  const apiKeys = [process.env.TMDB_API_KEY, process.env.TMDB_KEY].filter(Boolean);
  const readToken = process.env.TMDB_READ_ACCESS_TOKEN;

  for (const value of [...new Set(apiKeys)]) candidates.push({ kind: 'key', value });
  if (readToken && !candidates.some(candidate => candidate.value === readToken)) candidates.push({ kind: 'token', value: readToken });

  if (!candidates.length) {
    const error = new Error('TMDB credentials are missing. Add TMDB_API_KEY or TMDB_READ_ACCESS_TOKEN in Vercel.');
    error.status = 503;
    throw error;
  }

  let response = null;
  for (const credential of candidates) {
    let target = url;
    const headers = { accept: 'application/json', ...(options.headers || {}) };
    if (credential.kind === 'key') {
      const parsed = new URL(target);
      parsed.searchParams.set('api_key', credential.value);
      target = parsed.toString();
    } else {
      headers.Authorization = `Bearer ${credential.value}`;
    }

    response = await fetch(target, { ...options, headers });
    if (response.status !== 401 && response.status !== 403) return response;
  }

  return response;
}
