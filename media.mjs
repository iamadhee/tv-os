import fs from 'node:fs';
import { feeds, loadFeed, combine } from './discovery.mjs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';
import { dataDir } from './config.mjs';

fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(path.join(dataDir, 'library.sqlite'));
db.exec(`CREATE TABLE IF NOT EXISTS cache (id TEXT PRIMARY KEY, updated INTEGER, data TEXT);
  CREATE TABLE IF NOT EXISTS saved_titles (id TEXT PRIMARY KEY, data TEXT);
  CREATE TABLE IF NOT EXISTS library (id TEXT PRIMARY KEY, liked INTEGER DEFAULT 0, played INTEGER DEFAULT 0, progress REAL DEFAULT 0)`);
const streamingItems = new Map();
const pending = new Map();
const env = process.env;
const hash = (value) => createHash('sha256').update(value).digest('hex').slice(0, 24);

async function download(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(18000),
    headers: { 'User-Agent': 'TV-OS/2.0' },
  });
  if (!response.ok) throw new Error('Directory returned ' + response.status);
  return response.text();
}

async function cached(id, load) {
  if (pending.has(id)) return pending.get(id);
  const old = db.prepare('SELECT * FROM cache WHERE id=?').get(id);
  if (old && Date.now() - old.updated < 6 * 3600000) return JSON.parse(old.data);
  const job = load()
    .then((items) => {
      if (!items.length) throw new Error('Empty directory');
      db.prepare('INSERT OR REPLACE INTO cache VALUES (?,?,?)').run(
        id,
        Date.now(),
        JSON.stringify(items),
      );
      return items;
    })
    .catch((error) => {
      if (old) return JSON.parse(old.data);
      throw error;
    })
    .finally(() => pending.delete(id));
  pending.set(id, job);
  return job;
}

function playlist(text, languages = new Map()) {
  const result = [];
  let meta;
  for (const line of text.split(/\r?\n/).map((s) => s.trim())) {
    if (line.startsWith('#EXTINF:')) {
      const attr = (key) => line.match(new RegExp(key + '="([^"]*)"'))?.[1] || '';
      const guide = attr('tvg-id');
      meta = {
        guide,
        name: line.replace(/^#EXTINF:(?:[^",]|"[^"]*")*,/, '').replace(/ \(\d+p\)/g, ''),
        image: attr('tvg-logo'),
        genre: attr('group-title').split(';')[0],
        country: attr('tvg-country') || guide.match(/\.([a-z]{2})(?:@|$)/i)?.[1].toUpperCase(),
        language: attr('tvg-language') || languages.get(guide),
      };
    } else if (meta && /^https?:\/\//i.test(line)) {
      if (!/xxx|adult|porn/i.test(meta.genre) && !line.includes('|')) {
        result.push({ ...meta, id: hash(line), url: line, kind: 'Live TV', hls: /\.m3u8/i.test(line) });
      }
      meta = null;
    }
  }
  return result;
}

function siteIcon(website) {
  try {
    const url = new URL(website);
    if (!['https:', 'http:'].includes(url.protocol)) return '';
    return 'https://' + url.host + '/favicon.ico';
  } catch {
    return '';
  }
}

async function television() {
  const [m3u, feeds, logos, channels] = await Promise.all([
    download('https://iptv-org.github.io/iptv/index.m3u'),
    ...['feeds', 'logos', 'channels'].map(async (name) => {
      try {
        return JSON.parse(await download('https://iptv-org.github.io/api/' + name + '.json'));
      } catch {
        return [];
      }
    }),
  ]);
  const languages = new Map(feeds.map((f) => [f.channel + '@' + f.id, f.languages?.[0]]));
  const sites = new Map(channels.map((c) => [c.id, siteIcon(c.website)]));
  const alternatives = new Map();
  const quality = (logo) => (logo.format === 'SVG' ? Infinity : Math.max(logo.width, logo.height));
  for (const logo of logos.sort((a, b) => quality(b) - quality(a))) {
    if (!logo.url?.startsWith('https://')) continue;
    const key = logo.channel + (logo.feed ? '@' + logo.feed : '');
    if (!alternatives.has(key)) alternatives.set(key, []);
    alternatives.get(key).push(logo.url);
  }
  const priority = ['Al Jazeera English', 'DW English', 'ABC News Live 1', 'DD News', 'NHK World-Japan'];
  const rank = (a) => (priority.includes(a.name) ? priority.indexOf(a.name) : 10);
  return playlist(m3u, languages)
    .filter((a) => a.hls && a.url.startsWith('https:'))
    .map((item) => {
      const channel = item.guide.split('@')[0];
      const candidates = [...(alternatives.get(item.guide) || []), ...(alternatives.get(channel) || [])];
      const images = [
        ...new Set(
          [...candidates, item.image, sites.get(channel)].filter((url) => url?.startsWith('https://')),
        ),
      ];
      return { ...item, image: images[0] || '', alternates: images.slice(1, 5) };
    })
    .sort((a, b) => rank(a) - rank(b));
}

async function radio() {
  for (const node of ['de1', 'de2', 'at1']) {
    try {
      const rows = JSON.parse(
        await download('https://' + node + '.api.radio-browser.info/json/stations/topclick/3500'),
      );
      return rows
        .filter((r) => r.lastcheckok && r.url_resolved.startsWith('https:'))
        .map((r) => ({
          id: r.stationuuid,
          kind: 'Radio',
          name: r.name.trim(),
          country: r.countrycode,
          language: r.languagecodes?.split(',')[0],
          genre: r.tags.split(',')[0],
          image: r.favicon?.replace(/^http:/, 'https:') || siteIcon(r.homepage),
          alternates: [siteIcon(r.homepage)].filter(Boolean),
          url: r.url_resolved,
          hls: Boolean(r.hls),
        }));
    } catch {
      /* Try the next directory mirror. */
    }
  }
  throw new Error('Radio directory unavailable');
}

async function music() {
  const { data } = JSON.parse(await download('https://api.audius.co/v1/tracks/trending?limit=100'));
  return data
    .filter((t) => t.is_streamable && !t.is_stream_gated)
    .map((t) => ({
      id: 'audius-' + t.id,
      name: t.title,
      kind: 'Music',
      genre: t.genre,
      artist: t.user.name,
      image: t.artwork?.['480x480'] || t.artwork?.['150x150'],
      url: 'https://api.audius.co/v1/tracks/' + t.id + '/stream',
    }));
}

const files = new Map();
function localFiles() {
  if (!env.TV_OS_MEDIA_DIR) return [];
  const root = fs.realpathSync(env.TV_OS_MEDIA_DIR);
  const items = [];
  for (const entry of fs.readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(mp4|webm|mp3|ogg|wav|m4a|flac)$/i.test(entry.name)) continue;
    const file = path.join(entry.parentPath, entry.name);
    const id = hash(file);
    files.set(id, file);
    items.push({ id, kind: 'Local', name: path.parse(entry.name).name, url: '/api/file/' + id });
  }
  return items;
}

export function serveMedia(req, res, id) {
  const file = files.get(id);
  if (!file || fs.realpathSync(file) !== file) return res.writeHead(404).end();
  const size = fs.statSync(file).size;
  const range = req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
  const start = Number(range?.[1] || 0);
  const end = Math.min(size - 1, Number(range?.[2] || size - 1));
  if (start > end) return res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
  const types = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    ogg: 'audio/ogg',
    wav: 'audio/wav',
    flac: 'audio/flac',
  };
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
  res.writeHead(range ? 206 : 200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Content-Type': types[path.extname(file).slice(1).toLowerCase()],
  });
  const stream = fs.createReadStream(file, { start, end });
  res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy()).pipe(res);
}

function xmlTime(value) {
  const m = value?.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\s*([+-]\d{4})?/);
  return m && Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${m[7] || 'Z'}`);
}

function programs() {
  if (!env.TV_OS_XMLTV) return [];
  const parser = new XMLParser({
    ignoreAttributes: false,
    processEntities: false,
    isArray: (key) => key === 'programme',
  });
  const xml = parser.parse(fs.readFileSync(env.TV_OS_XMLTV, 'utf8'));
  return (xml.tv?.programme || [])
    .map((p) => ({
      guide: p['@_channel'],
      start: xmlTime(p['@_start']),
      stop: xmlTime(p['@_stop']),
      title: String(p.title?.['#text'] || p.title || ''),
    }))
    .filter((p) => p.stop > Date.now() && p.start < Date.now() + 86400000);
}

export async function catalog(source) {
  if (env.TV_OS_OFFLINE === '1' && ['tv', 'radio', 'music'].includes(source)) return [];
  switch (source) {
    case 'streaming': {
      if (env.TV_OS_OFFLINE === '1' || env.TV_OS_DISCOVERY === '0') return [];
      const results = await Promise.allSettled(
        feeds.map((key) => cached('charts-' + key, () => loadFeed(key))),
      );
      const rows = combine(
        results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
      );
      if (!rows.length) throw Error('Streaming charts are unavailable');
      streamingItems.clear();
      for (const row of rows) streamingItems.set(row.id, row);
      return rows;
    }
    case 'tv':
      return cached('tv-art', television);
    case 'radio':
      return cached('radio-art', radio);
    case 'music':
      return cached('music-art', music);
    case 'guide':
      return programs();
    case 'local':
      return localFiles();
    case 'playlist':
      return env.TV_OS_M3U ? playlist(fs.readFileSync(env.TV_OS_M3U, 'utf8')) : [];
    default:
      return [];
  }
}

export function library(change) {
  if (change && typeof change.id === 'string' && change.id.length <= 100) {
    const snapshot = streamingItems.get(change.id);
    if (snapshot && (change.liked || Number.isFinite(change.progress))) {
      db.prepare('INSERT OR REPLACE INTO saved_titles VALUES (?,?)').run(
        change.id,
        JSON.stringify({ ...snapshot, charts: [], fresh: false }),
      );
    }
    if (typeof change.liked === 'boolean') {
      db.prepare(
        'INSERT INTO library(id,liked) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET liked=excluded.liked',
      ).run(change.id, Number(change.liked));
    } else if (Number.isFinite(change.progress)) {
      db.prepare(
        'INSERT INTO library(id,played,progress) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET played=excluded.played,progress=excluded.progress',
      ).run(change.id, Date.now(), change.progress);
    }
  }
  return db
    .prepare(
      'SELECT library.*,saved_titles.data FROM library LEFT JOIN saved_titles USING(id) WHERE liked OR played ORDER BY played DESC',
    )
    .all()
    .map(({ data, ...row }) => (data ? { ...row, title: JSON.parse(data) } : row));
}
