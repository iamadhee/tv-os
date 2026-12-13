// Read the public chart metadata. Never evaluate publisher scripts or use viewer cookies.
import { createHash } from 'node:crypto';

const sources = {
  indiaFilms: ['https://www.netflix.com/tudum/top10/india/films', (page) => netflix(page, 'India')],
  indiaSeries: ['https://www.netflix.com/tudum/top10/india/tv', (page) => netflix(page, 'India')],
  worldFilms: ['https://www.netflix.com/tudum/top10/films', (page) => netflix(page, 'Global')],
  worldSeries: ['https://www.netflix.com/tudum/top10/tv', (page) => netflix(page, 'Global')],
  prime: ['https://www.primevideo.com/', prime],
  apple: ['https://tv.apple.com/in', apple],
  sony: ['https://www.sonyliv.com/', sony],
};
export const feeds = Object.keys(sources);
const origins = {
  netflix: ['www.netflix.com', 'dnm.nflximg.net'],
  primevideo: ['www.primevideo.com', 'm.media-amazon.com'],
  appletv: ['tv.apple.com', 'mzstatic.com'],
  sonyliv: ['www.sonyliv.com', 'sonyliv.com', 'slivcdn.com'],
};
function scripts(page) {
  return [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1].trim());
}
function netflix(page, market) {
  const marker = "netflix.reactContext.models.graphql = JSON.parse('";
  const raw = page.split(marker)[1]?.split("');")[0];
  if (!raw) return [];
  const data = JSON.parse(raw.replace(/\\'/g, "'").replace(/\\\\/g, '\\')).data;
  return Object.values(data)
    .filter((t) => t?.top10?.weeklyRank && t.top10Video)
    .map((t) => {
      const video = t.top10Video;
      const id = t.displayVideo?.video?.parentShow?.videoId || video.videoId;
      const art = (key) => Object.values(t.artwork?.[key] || {}).find(Array.isArray)?.[0]?.url;
      return {
        service: 'netflix',
        market,
        rank: t.top10.weeklyRank,
        week: t.top10.weekEndDate,
        name: video.parentShow?.title || video.title,
        kind: t.top10.category.includes('MOVIES') ? 'Movie' : 'Series',
        year: video.releaseYear,
        description: video.shortSynopsis,
        url: 'https://www.netflix.com/title/' + id,
        image: art('sdpArt') || art('storyArt'),
        backdrop: art('storyArt'),
      };
    });
}
function prime(page) {
  const data = JSON.parse(scripts(page).find((s) => s.startsWith('{"init":')));
  return data.init.preparations.body.containers.flatMap((c) => {
    const label = String(c.title?.text || c.title || '');
    return (c.entities || []).flatMap((item, i) => {
      const link = item.link?.url?.match(/^\/detail\/[A-Z0-9]+(?=\?|$)/)?.[0];
      if (!link || !['Movie', 'TV Show'].includes(item.entityType)) return [];
      return [
        {
          service: 'primevideo',
          name: item.displayTitle || item.title,
          year: item.releaseYear,
          kind: item.entityType === 'Movie' ? 'Movie' : 'Series',
          description: item.synopsis,
          url: 'https://www.primevideo.com' + link,
          image: item.images?.cover?.url || item.images?.hero?.url,
          backdrop: item.images?.hero?.url,
          rank: /^Top 10 with Prime/i.test(label) ? i + 1 : 0,
          fresh: /^(Latest|New )/i.test(label),
        },
      ];
    });
  });
}
function apple(page) {
  const data = JSON.parse(
    scripts(page).find((s) => s.startsWith('{"data":[') && s.includes('"shelves"')),
  );
  return data.data
    .find((d) => d.data?.shelves)
    .data.shelves.flatMap((shelf) => {
      const title = (shelf.title || shelf.titleText || shelf.header?.title || '').replace(/\s/g, ' ');
      if (!/^(Top 10|New Releases|Must-See Hits|Browse All Apple)/.test(title)) return [];
      return shelf.items.map((t) => ({
        service: 'appletv',
        name: t.title,
        kind: t.type === 'Movie' ? 'Movie' : 'Series',
        market: 'India',
        genre: t.caption,
        rank: Number(t.ordinal),
        fresh: title === 'New Releases',
        url: t.contextAction?.url?.split('?')[0],
        poster: true,
        image: t.artwork?.template?.replace('{w}', '500').replace('{h}', '750').replace('{f}', 'jpg'),
      }));
    });
}
function sony(page) {
  const links = new Map(
    [...page.matchAll(/href="(\/(movies|shows)\/[\w-]*?-(\d+))"/g)].map((m) => [m[3], m[1]]),
  );
  const data = JSON.parse(page.split('window.INITIAL_STATE = ')[1].split('\n')[0]);
  return data.landingpagedata.resultObj.containers.flatMap((c) =>
    (c.assets?.containers || []).flatMap(({ metadata: m }) => {
      const link = links.get(String(m?.contentId));
      if (!link) return [];
      const art = m.emfAttributes || {};
      return [
        {
          service: 'sonyliv',
          name: m.title,
          year: m.year,
          genre: m.genres?.[0],
          kind: link.startsWith('/movies/') ? 'Movie' : 'Series',
          description: m.shortDescription,
          url: 'https://www.sonyliv.com' + link,
          image: art.landscape_thumb || art.tv_background_image,
          backdrop: art.tv_background_image,
        },
      ];
    }),
  );
}
function safeUrl(input, hosts) {
  try {
    const url = new URL(input);
    if (
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      hosts.some((host) => url.hostname === host || url.hostname.endsWith('.' + host))
    )
      return url.href;
  } catch {}
  return '';
}
const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
export function normalize(rows) {
  const items = new Map();
  for (const row of rows) {
    if (!row || !Object.hasOwn(origins, row.service)) continue;
    const [site, ...cdn] = origins[row.service];
    const url = safeUrl(row.url, [site]),
      image = safeUrl(row.image, cdn),
      name = text(row.name, 160);
    if (!url || !image || !name || !['Movie', 'Series'].includes(row.kind)) continue;
    const id = 'ott-' + createHash('sha256').update(url).digest('hex').slice(0, 20);
    const old = items.get(id);
    const item = old || {
      id,
      url,
      image,
      name,
      service: row.service,
      kind: row.kind,
      poster: !!row.poster,
      charts: [],
      year: /^\d{4}$/.test(row.year) ? String(row.year) : '',
      genre: text(row.genre, 36),
      description: text(row.description, 380),
      backdrop: safeUrl(row.backdrop, cdn),
    };
    if (row.fresh) item.fresh = true;
    if (
      row.rank > 0 &&
      row.rank <= 10 &&
      Number.isInteger(row.rank) &&
      !item.charts.some((c) => c.market === row.market)
    ) {
      item.charts.push({ market: row.market, rank: row.rank, week: text(row.week, 10) });
    }
    if (row.genre && !item.genre) item.genre = text(row.genre, 36);
    if (old && row.service === 'primevideo' && row.rank) item.image = image;
    items.set(id, item);
  }
  return [...items.values()];
}
export function parseFeed(feed, page) {
  return normalize(sources[feed][1](page));
}
export async function loadFeed(feed) {
  const response = await fetch(sources[feed][0], {
    signal: AbortSignal.timeout(8500),
    headers: { 'Accept-Language': 'en-IN,en;q=0.8' },
  });
  if (!response.ok) throw new Error('Source unavailable');
  return parseFeed(feed, await response.text());
}
export function combine(rows) {
  const result = new Map();
  for (const row of rows) {
    if (!result.has(row.id)) result.set(row.id, { ...row, charts: [...row.charts] });
    else result.get(row.id).charts.push(...row.charts);
  }
  return [...result.values()];
}
