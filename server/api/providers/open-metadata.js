const USER_AGENT = 'IncursionViewingOrder/2.0 (metadata enrichment; contact via project repository)';

const cleanTitle = value => String(value || '')
  .replace(/\\s+S\\d+(?:\\s+Eps?\\s+\\d+(?:[–-]\\d+)?)?.*$/i, '')
  .replace(/\\s+Season\\s+\\d+.*$/i, '')
  .replace(/\\s*\\(?(?:19|20)\\d{2}\\)?$/, '')
  .trim();
const norm = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

async function getJson(url, timeoutMs = 5500) {
  try {
    const response = await fetch(url, {
      headers: { accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    return response.json();
  } catch {
    return null;
  }
}

function claimValue(claims, property) {
  const value = claims?.[property]?.[0]?.mainsnak?.datavalue?.value;
  if (typeof value === 'string') return value;
  return value?.id || value?.text || null;
}

function wikidataYear(claims) {
  const raw = claimValue(claims, 'P577') || claimValue(claims, 'P580') || '';
  const match = String(raw).match(/[+-]?(\\d{4})/);
  return match?.[1] || '';
}

async function getWikidata(title, year, imdbId) {
  if (!title && !imdbId) return null;
  const query = cleanTitle(title);
  const search = await getJson(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(query)}&language=en&uselang=en&type=item&limit=6&format=json&origin=*`);
  const ids = (search?.search || []).map(item => item.id).filter(Boolean);
  if (!ids.length) return null;

  const entitiesData = await getJson(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=labels|descriptions|claims|sitelinks&languages=en&format=json&origin=*`);
  const entities = Object.values(entitiesData?.entities || {}).filter(entity => entity && !entity.missing);
  const normalized = norm(query);
  const targetYear = String(year || '').slice(0, 4);
  const ranked = entities.map(entity => {
    const label = entity.labels?.en?.value || '';
    const claims = entity.claims || {};
    const externalImdb = claimValue(claims, 'P345');
    const exact = norm(label) === normalized ? 1 : 0;
    const imdbMatch = imdbId && externalImdb === imdbId ? 1 : 0;
    const dateMatch = targetYear && wikidataYear(claims) === targetYear ? 1 : 0;
    return { entity, score: imdbMatch * 100 + exact * 10 + dateMatch * 3 };
  }).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best || best.score < 3) return null;

  const entity = best.entity;
  const claims = entity.claims || {};
  const qid = entity.id;
  const commonsFile = claimValue(claims, 'P18');
  return {
    id: qid,
    title: entity.labels?.en?.value || query,
    description: entity.descriptions?.en?.value || '',
    year: wikidataYear(claims),
    imdbId: claimValue(claims, 'P345'),
    imageFile: commonsFile,
    wikipediaUrl: entity.sitelinks?.enwiki?.url || `https://www.wikidata.org/wiki/${qid}`,
    wikidataUrl: `https://www.wikidata.org/wiki/${qid}`,
    source: 'wikidata',
  };
}

async function getCommonsFileInfo(fileName) {
  if (!fileName) return null;
  const title = fileName.startsWith('File:') ? fileName : `File:${fileName}`;
  const data = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json&origin=*`);
  const page = Object.values(data?.query?.pages || {})[0];
  const info = page?.imageinfo?.[0];
  if (!info?.thumburl && !info?.url) return null;
  const meta = info.extmetadata || {};
  const license = meta.LicenseShortName?.value || '';
  const licenseUrl = meta.LicenseUrl?.value || '';
  const allowed = /CC0|CC BY|Creative Commons|public domain|Public domain/i.test(license);
  if (!allowed) return null;
  return {
    url: info.thumburl || info.url,
    originalUrl: info.url,
    filePage: info.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    license,
    licenseUrl,
    artist: String(meta.Artist?.value || '').replace(/<[^>]*>/g, '').trim(),
    credit: String(meta.Credit?.value || '').replace(/<[^>]*>/g, '').trim(),
    attributionRequired: !/CC0|public domain/i.test(license),
    source: 'wikimedia-commons',
  };
}

async function searchCommonsImage(title) {
  if (!title) return null;
  const search = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(`intitle:${cleanTitle(title)}`)}&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json&origin=*`);
  const pages = Object.values(search?.query?.pages || {});
  const normalized = norm(cleanTitle(title));
  const ranked = pages.map(page => {
    const info = page.imageinfo?.[0];
    const meta = info?.extmetadata || {};
    const license = meta.LicenseShortName?.value || '';
    const allowed = /CC0|CC BY|Creative Commons|public domain|Public domain/i.test(license);
    const name = page.title.replace(/^File:/, '').replace(/\\.[^.]+$/, '');
    const exact = norm(name).includes(normalized) ? 1 : 0;
    return { page, info, meta, license, allowed, score: exact * 10 };
  }).filter(item => item.info?.thumburl && item.allowed).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best) return null;
  const info = best.info;
  const meta = best.meta;
  return {
    url: info.thumburl,
    originalUrl: info.url,
    filePage: info.descriptionurl,
    license: best.license,
    licenseUrl: meta.LicenseUrl?.value || '',
    artist: String(meta.Artist?.value || '').replace(/<[^>]*>/g, '').trim(),
    credit: String(meta.Credit?.value || '').replace(/<[^>]*>/g, '').trim(),
    attributionRequired: !/CC0|public domain/i.test(best.license),
    source: 'wikimedia-commons',
  };
}

async function getTvmazeShow(title, year) {
  if (!title) return null;
  const search = await getJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(cleanTitle(title))}`);
  const normalized = norm(cleanTitle(title));
  const targetYear = String(year || '').slice(0, 4);
  const ranked = (search || []).sort((a, b) => {
    const exactA = norm(a.show?.name) === normalized ? 1 : 0;
    const exactB = norm(b.show?.name) === normalized ? 1 : 0;
    const yearA = targetYear && String(a.show?.premiered || '').startsWith(targetYear) ? 1 : 0;
    const yearB = targetYear && String(b.show?.premiered || '').startsWith(targetYear) ? 1 : 0;
    return exactB - exactA || yearB - yearA || (b.score || 0) - (a.score || 0);
  });
  const candidate = ranked[0]?.show;
  if (!candidate) return null;
  const detail = await getJson(`https://api.tvmaze.com/shows/${candidate.id}?embed=cast`) || candidate;
  const cast = (detail?._embedded?.cast || []).slice(0, 24).map(entry => ({
    id: entry.person?.id || entry.character?.id || entry.person?.name,
    name: entry.person?.name || 'Unknown performer',
    character: entry.character?.name || '',
    profile: entry.person?.image?.medium || entry.person?.image?.original || null,
    source: 'tvmaze',
  }));
  return {
    id: detail.id,
    title: detail.name || candidate.name,
    overview: String(detail.summary || '').replace(/<[^>]*>/g, ' ').replace(/\\s+/g, ' ').trim(),
    poster: detail.image?.original || detail.image?.medium || null,
    year: String(detail.premiered || '').slice(0, 4),
    releaseDate: detail.premiered || null,
    rating: detail.rating?.average ? Number(detail.rating.average).toFixed(1) : null,
    runtime: detail.averageRuntime || detail.runtime || null,
    genres: detail.genres || [],
    status: detail.status || null,
    homepage: detail.officialSite || null,
    tvmazeUrl: detail.url || `https://www.tvmaze.com/shows/${detail.id}`,
    imdbId: detail.externals?.imdb || null,
    cast,
    source: 'tvmaze',
  };
}

export async function getOpenMetadata({ title, year, mediaType, imdbId }) {
  const [tvmaze, wikidata] = await Promise.all([
    mediaType === 'tv' ? getTvmazeShow(title, year) : Promise.resolve(null),
    getWikidata(title, year, imdbId),
  ]);
  let commons = null;
  if (wikidata?.imageFile) commons = await getCommonsFileInfo(wikidata.imageFile);
  if (!commons) commons = await searchCommonsImage(title);

  return {
    tvmaze,
    wikidata,
    commons,
    sources: [
      ...(tvmaze ? ['tvmaze'] : []),
      ...(wikidata ? ['wikidata'] : []),
      ...(commons ? ['wikimedia-commons'] : []),
    ],
  };
}
