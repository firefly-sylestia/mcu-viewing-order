import { createHash } from 'node:crypto';

const TABLE = 'shared_metadata_cache';
const MAX_PAYLOAD_BYTES = 1_000_000;

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return url && serviceKey ? { url, serviceKey } : null;
}

function cacheKeyFor(namespace, fields, query = {}) {
  const values = Object.fromEntries(fields.map((field) => [field, String(query[field] || '').trim().toLowerCase()]));
  const digest = createHash('sha256').update(JSON.stringify([namespace, values])).digest('hex');
  return `${namespace}:${digest}`;
}

async function readSharedCache(config, cacheKey) {
  const params = new URLSearchParams({
    select: 'payload',
    cache_key: `eq.${cacheKey}`,
    expires_at: `gt.${new Date().toISOString()}`,
    limit: '1',
  });
  const response = await fetch(`${config.url}/rest/v1/${TABLE}?${params}`, {
    headers: { apikey: config.serviceKey, Authorization: `Bearer ${config.serviceKey}` },
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) return null;
  const rows = await response.json();
  return Array.isArray(rows) ? rows[0]?.payload || null : null;
}

async function writeSharedCache(config, cacheKey, payload, ttlSeconds) {
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, 'utf8') > MAX_PAYLOAD_BYTES) return { stored: false, reason: 'PAYLOAD_TOO_LARGE' };
  const response = await fetch(`${config.url}/rest/v1/${TABLE}?on_conflict=cache_key`, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({
      cache_key: cacheKey,
      payload,
      expires_at: new Date(Date.now() + ttlSeconds * 1000).toISOString(),
      updated_at: new Date().toISOString(),
    }),
    signal: AbortSignal.timeout(2500),
  });
  if (!response.ok) throw new Error('Metadata cache write failed');
  return { stored: true };
}

function sendJson(res, statusCode, payload) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    return res.status(statusCode).json(payload);
  }
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
  return undefined;
}

export async function withSharedMetadataCache(req, res, namespace, config, handler) {
  if (req.method !== 'GET') return handler(req, res);

  const { fields, ttlSeconds } = config;
  const cacheKey = cacheKeyFor(namespace, fields, req.query);
  const supabase = getSupabaseConfig();
  const edgeTtl = Math.min(ttlSeconds, 21_600);
  const responseHeaders = {
    'Cache-Control': `public, s-maxage=${edgeTtl}, stale-while-revalidate=86400`,
    'X-Metadata-Cache': supabase ? 'MISS' : 'DISABLED',
    'X-Metadata-Cache-Store': supabase ? 'PENDING' : 'MISSING_SERVER_CREDENTIALS',
  };

  if (supabase) {
    try {
      const cached = await readSharedCache(supabase, cacheKey);
      if (cached) {
        responseHeaders['X-Metadata-Cache'] = 'HIT';
        responseHeaders['X-Metadata-Cache-Store'] = 'READ';
        for (const [name, value] of Object.entries(responseHeaders)) res.setHeader(name, value);
        return sendJson(res, 200, cached);
      }
    } catch {
      // The upstream metadata endpoint remains available when Supabase is unavailable.
    }
    responseHeaders['X-Metadata-Cache'] = 'MISS';
  }

  const captured = { statusCode: 200, headers: {}, payload: undefined };
  const captureResponse = {
    setHeader(name, value) { captured.headers[name] = value; return this; },
    status(statusCode) { captured.statusCode = statusCode; return this; },
    json(payload) { captured.payload = payload; return this; },
    send(payload) { captured.payload = payload; return this; },
  };
  await handler(req, captureResponse);

  for (const [name, value] of Object.entries(captured.headers)) responseHeaders[name] = value;

  const payload = captured.payload;
  const dataCollection = ['episodes', 'seasons', 'credits', 'people'].find((field) => Array.isArray(payload?.[field]));
  const hasProviderData = !dataCollection || payload[dataCollection].length > 0;
  const cacheable = captured.statusCode === 200 && payload && typeof payload === 'object' && !payload.error && payload.success !== false && hasProviderData;
  if (cacheable) responseHeaders['Cache-Control'] = `public, s-maxage=${edgeTtl}, stale-while-revalidate=86400`;
  for (const [name, value] of Object.entries(responseHeaders)) res.setHeader(name, value);

  if (supabase && cacheable) {
    try {
      const writeResult = await writeSharedCache(supabase, cacheKey, payload, ttlSeconds);
      responseHeaders['X-Metadata-Cache-Store'] = writeResult?.stored ? 'STORED' : 'SKIPPED';
      if (!writeResult?.stored && writeResult?.reason === 'PAYLOAD_TOO_LARGE') {
        console.warn('[shared-metadata-cache] Supabase write skipped: payload exceeds MAX_PAYLOAD_BYTES');
      }
    } catch (error) {
      // Keep provider responses available, but make persistence failures visible
      // in Vercel function logs and response headers instead of silently hiding them.
      responseHeaders['X-Metadata-Cache-Store'] = 'FAILED';
      console.error('[shared-metadata-cache] Supabase write failed:', error?.message || error);
    }
  } else if (supabase) {
    responseHeaders['X-Metadata-Cache-Store'] = cacheable ? 'SKIPPED' : 'NOT_CACHEABLE';
  }

  for (const [name, value] of Object.entries(responseHeaders)) res.setHeader(name, value);
  return sendJson(res, captured.statusCode, payload ?? {});
}
