const base = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE_FALLBACK = 'https://image.tmdb.org/t/p/';
const TMDB_CONFIG_TTL = 24 * 60 * 60 * 1000;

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

// TMDB's configuration endpoint supplies the canonical HTTPS image base URL
// and the currently supported image sizes. Cache it for a day per warm server.
export async function getTmdbConfiguration() {
  const now = Date.now();
  const cached = globalThis.__incursionTmdbImageConfig;
  if (cached?.data && now - cached.savedAt < TMDB_CONFIG_TTL) return cached.data;
  if (cached?.promise) return cached.promise;

  const promise = (async () => {
    const response = await tmdbFetch(`${base}/configuration`);
    if (!response.ok) throw new Error(`TMDB configuration request failed (HTTP ${response.status})`);
    const data = await response.json();
    if (!data?.images?.secure_base_url || !Array.isArray(data.images.poster_sizes)) {
      throw new Error('TMDB returned an incomplete image configuration.');
    }
    globalThis.__incursionTmdbImageConfig = { data, savedAt: Date.now() };
    return data;
  })();

  globalThis.__incursionTmdbImageConfig = { promise };
  try {
    return await promise;
  } catch (error) {
    globalThis.__incursionTmdbImageConfig = null;
    throw error;
  }
}

/**
 * Build a TMDB image URL using the live configuration. If configuration is
 * temporarily unavailable, use TMDB's documented HTTPS image host and a
 * known-valid size so poster rendering does not fail with metadata requests.
 */
export async function tmdbImageUrl(path, preferredSize = 'w500', imageType = 'poster') {
  if (!path) return null;
  try {
    const config = await getTmdbConfiguration();
    const sizes = config.images?.[`${imageType}_sizes`] || [];
    const size = sizes.includes(preferredSize)
      ? preferredSize
      : (sizes.includes('w500') ? 'w500' : (sizes.find(value => value !== 'original') || 'original'));
    return `${config.images.secure_base_url}${size}${path}`;
  } catch {
    return `${TMDB_IMAGE_BASE_FALLBACK}${preferredSize}${path}`;
  }
}
