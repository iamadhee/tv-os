import Picker from './design/Picker.jsx';
import Spotlight from './Spotlight.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Library,
  Store,
  Heart,
  Plus,
  Check,
  Radio,
  Tv,
  Music,
  Film,
  Search,
  ListPlus,
} from 'lucide-react';
import { STORE } from './apps.js';
import BrandIcon from './BrandIcon.jsx';

export const sections = ['Home', 'Live TV', 'Radio', 'Music', 'Library', 'Store'];
const directories = ['playlist', 'local', 'music', 'radio', 'tv'];
const regions = new Intl.DisplayNames(['en'], { type: 'region' });
const languages = new Intl.DisplayNames(['en'], { type: 'language' });
const labels = new Map();
function label(value, format) {
  if (!value) return '';
  const key = (format === regions ? 'c' : 'l') + value;
  if (!labels.has(key)) {
    try {
      labels.set(key, format.of(value));
    } catch {
      labels.set(key, value);
    }
  }
  return labels.get(key);
}
const country = (item) => label(item.country, regions);
const language = (item) => label(item.language, languages);
export const subtitle = (item) =>
  [item.artist || country(item), item.genre || item.kind].filter(Boolean).join(' · ');

export function useCatalog(request, enabled = true) {
  const [data, setData] = useState({});
  const [errors, setErrors] = useState([]);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setErrors([]);
    for (const source of [...directories, 'guide']) {
      request('catalog/' + source)
        .then((rows) => {
          if (active) setData((old) => ({ ...old, [source]: rows }));
        })
        .catch(() => {
          if (active) setErrors((old) => [...old, source]);
        });
    }
    return () => {
      active = false;
    };
  }, [enabled, request, attempt]);
  const items = useMemo(() => {
    const unique = new Map();
    for (const key of directories) {
      for (const row of data[key] || []) unique.set(row.id, row);
    }
    return [...unique.values()];
  }, [data]);
  return {
    items,
    guide: data.guide || [],
    errors,
    retry: () => retry((n) => n + 1),
    loading: Object.keys(data).length + errors.length < directories.length + 1,
  };
}

export function Art({ item }) {
  const [failed, setFailed] = useState({});
  const image = [item.image, ...(item.alternates || [])].find(
    (url) => url?.startsWith('https://') && !failed[url],
  );
  const broadcast = item.kind === 'Radio' || item.kind === 'Live TV';
  const Icon = item.kind === 'Music' ? Music : Film;
  return (
    <span className="art" data-kind={item.kind}>
      {image ? (
        <img
          key={image}
          loading="lazy"
          src={image}
          draggable={false}
          referrerPolicy="no-referrer"
          alt=""
          onLoad={(e) => {
            if (e.target.naturalWidth < 12 || e.target.naturalHeight < 12)
              setFailed((old) => ({ ...old, [image]: true }));
          }}
          onError={() => setFailed((old) => ({ ...old, [image]: true }))}
        />
      ) : broadcast ? (
        <span className="station-name">{item.name}</span>
      ) : (
        <Icon />
      )}
    </span>
  );
}

export function SectionIcon({ name }) {
  const Icon = { 'Live TV': Tv, Radio, Music, Library, Store }[name] || Search;
  return <Icon size="var(--icon-medium)" aria-hidden="true" />;
}

function DiscoverView({
  catalog,
  apps,
  request,
  changeApps,
  section,
  go,
  play,
  open,
  queue,
  compact = false,
  revision = 0,
}) {
  const { items, guide, errors, retry, loading } = catalog;
  const [region, setRegion] = useState(() => localStorage.getItem('region') || '');
  const featured = useMemo(
    () =>
      region
        ? [...items.filter((a) => a.country === region), ...items.filter((a) => a.country !== region)]
        : items,
    [region, items],
  );

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({});
  const [count, setCount] = useState(32);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [history, setHistory] = useState([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2600);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    request('library')
      .then(setHistory)
      .catch(() => setMessage('Library unavailable'));
  }, [request, section, revision]);
  useEffect(() => {
    setFilters({});
    setSearch('');
    setCount(32);
    setMessage('');
  }, [section]);
  const saved = new Set(history.filter((a) => a.liked).map((a) => a.id));
  const byId = useMemo(() => new Map(items.map((a) => [a.id, a])), [items]);
  const recent = history
    .filter((a) => a.played)
    .map((a) => byId.get(a.id))
    .filter(Boolean);
  const resume = history
    .filter((a) => a.progress > 5)
    .map((a) => byId.get(a.id))
    .filter(Boolean);
  const favourites = items.filter((a) => saved.has(a.id));
  const [adding, setAdding] = useState(false);
  async function addWebsite(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const raw = String(data.get('website')).trim();
    try {
      const url = new URL(raw.includes('://') ? raw : 'https://' + raw);
      if (
        !raw ||
        !url.hostname.includes('.') ||
        url.protocol !== 'https:' ||
        url.username ||
        url.password
      )
        throw Error();
      const result = await request('store', {
        install: true,
        website: url.href,
        name: data.get('title'),
      });
      changeApps(result.apps);
      setAdding(false);
      setSearch('');
      setFilters({});
      setMessage(url.hostname + ' is on TV Home');
    } catch {
      setMessage('Check the website address and connection. Use HTTPS without login details.');
    }
  }
  const store = section === 'Store';
  const home = section === 'Home';
  const library = section === 'Library';
  const query = search.trim().toLowerCase();
  const base = useMemo(
    () =>
      store
        ? [
            ...apps.filter(
              (a) =>
                !STORE.some(
                  (b) => a.id === b.id || a.url.replace(/\/$/, '') === b.url.replace(/\/$/, ''),
                ),
            ),
            ...STORE,
          ]
        : home || library
          ? items
          : items.filter((a) => a.kind === section),
    [section, items, apps],
  );
  const fields = store
    ? { badge: 'Category' }
    : section === 'Music'
      ? { genre: 'Genre' }
      : { country: 'Country', language: 'Language', genre: 'Genre' };
  const valueOf = (item, key) =>
    key === 'country' ? country(item) : key === 'language' ? language(item) : item[key];
  const choices = useMemo(
    () =>
      home || library
        ? {}
        : Object.fromEntries(
            Object.keys(fields).map((key) => [
              key,
              [...new Set(base.map((a) => valueOf(a, key)).filter(Boolean))].sort(),
            ]),
          ),
    [base, section],
  );
  const matches = (a) =>
    !query ||
    [a.name, store ? a.url : null, a.artist, a.genre, a.badge, a.country, country(a), language(a)]
      .join(' ')
      .toLowerCase()
      .includes(query);
  const filtered =
    home && !query
      ? []
      : base.filter(
          (a) =>
            matches(a) && Object.entries(filters).every(([key, val]) => !val || valueOf(a, key) === val),
        );
  async function toggle(item) {
    try {
      setHistory(await request('library', { id: item.id, liked: !saved.has(item.id) }));
    } catch {
      setMessage('Could not update favourites');
    }
  }
  async function install(item, enabled) {
    try {
      const result = await request('store', { id: item.id, install: enabled });
      changeApps(result.apps);
      setMessage(item.name + (enabled ? ' installed on TV Home' : ' removed from TV Home'));
    } catch {
      setMessage('Could not update TV Home');
    }
  }
  function row(title, list, rail = true) {
    if (!list.length) return null;
    return (
      <section className="shelf" key={title}>
        <h2>
          {rail && sections.includes(title) ? (
            <button className="shelf-link" onClick={() => go(title)}>
              {title}
              <ChevronRight />
            </button>
          ) : (
            title
          )}
        </h2>
        <div className={rail ? 'rail' : 'media-grid'}>
          {list.slice(0, rail ? 12 : count).map((a, i) => {
            const program =
              a.guide && guide.find((p) => p.guide === a.guide && p.start <= now && p.stop > now);
            const next = program && guide.find((p) => p.guide === a.guide && p.start === program.stop);
            return (
              <article className="media-card" key={a.id}>
                <button
                  className="media-open"
                  onClick={() => play(a, list, i)}
                  aria-label={'Play ' + a.name}
                >
                  <Art item={a} />
                  <strong>{a.name}</strong>
                  <small>{program?.title || subtitle(a)}</small>
                  {next && <small>Next · {next.title}</small>}
                </button>
                <button
                  className="favourite"
                  aria-label={'Favourite ' + a.name}
                  aria-pressed={saved.has(a.id)}
                  onClick={() => toggle(a)}
                >
                  <Heart size="var(--icon-medium)" fill={saved.has(a.id) ? 'currentColor' : 'none'} />
                </button>
                {queue && (
                  <button
                    className="enqueue"
                    aria-label={'Queue ' + a.name}
                    onClick={() => {
                      queue(a);
                      setMessage(a.name + ' added to queue');
                    }}
                  >
                    <ListPlus size="var(--icon-medium)" />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>
    );
  }
  const installed = apps.filter(matches);
  const countries = useMemo(
    () =>
      [...new Set(items.map((a) => a.country).filter((a) => /^[A-Z]{2}$/.test(a)))].sort((a, b) =>
        label(a, regions).localeCompare(label(b, regions)),
      ),
    [items],
  );
  const appRow = (
    <div className="rail app-rail">
      {installed.map((a) => (
        <button className="app-logo" key={a.id} onClick={() => open(a)}>
          <span className="orb">
            <BrandIcon {...a} fallback={a.mark} />
          </span>
          <strong>{a.name}</strong>
        </button>
      ))}
      {!query && (
        <button className="app-logo" onClick={() => go('Store')}>
          <span className="orb">
            <Plus />
          </span>
          Install apps
        </button>
      )}
    </div>
  );
  return (
    <div className={'discover ' + (compact ? 'compact' : '')}>
      {!home && <h1>{section}</h1>}
      <div className="filters">
        <label>
          <Search size="var(--icon-medium)" />
          <input
            type="search"
            placeholder={home ? 'Search everything' : 'Search ' + section}
            aria-label="Search catalogue"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCount(32);
            }}
          />
        </label>
        {home && countries.length > 0 && (
          <Picker
            aria-label="Featured country"
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              localStorage.setItem('region', e.target.value);
            }}
          >
            <option value="">Worldwide</option>
            {countries.map((code) => (
              <option value={code} key={code}>
                {label(code, regions)}
              </option>
            ))}
          </Picker>
        )}
        {!home &&
          !library &&
          Object.entries(fields).map(
            ([k, name]) =>
              choices[k]?.length > 0 && (
                <Picker
                  aria-label={name}
                  key={k}
                  value={filters[k] || ''}
                  onChange={(e) => {
                    setFilters({ ...filters, [k]: e.target.value });
                    setCount(32);
                  }}
                >
                  <option value="">{name}</option>
                  {choices[k].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </Picker>
              ),
          )}
      </div>
      {message && (
        <p role="status" className="catalog-feedback">
          {message}
        </p>
      )}
      {home && !query && !compact && <Spotlight go={go} />}
      {home && (installed.length > 0 || !query) && (
        <section className="shelf">
          <h2>Your apps</h2>
          {appRow}
        </section>
      )}
      {store ? (
        <>
          <div className="website-tools">
            <button className="primary-cta" aria-expanded={adding} onClick={() => setAdding(!adding)}>
              <Plus size="var(--icon-medium)" />
              {adding ? 'Cancel' : 'Add website'}
            </button>
            {adding ? (
              <form onSubmit={addWebsite}>
                <input
                  name="website"
                  type="text"
                  inputMode="url"
                  placeholder="example.com"
                  aria-label="Website address"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  maxLength={2048}
                />
                <input
                  name="title"
                  placeholder="Name (optional)"
                  aria-label="Website name"
                  maxLength={60}
                />
                <button className="primary-cta">Add to TV Home</button>
              </form>
            ) : (
              <span>Save any HTTPS site to TV Home.</span>
            )}
          </div>
          <div className="store-grid">
            {filtered.map((a) => {
              const found = apps.some(
                (b) => b.id === a.id || b.url.replace(/\/$/, '') === a.url.replace(/\/$/, ''),
              );
              return (
                <article key={a.id}>
                  <span>
                    <BrandIcon {...a} fallback={a.mark} />
                  </span>
                  <div>
                    <strong>{a.name}</strong>
                    <small>{new URL(a.url).hostname}</small>
                  </div>
                  <button
                    aria-label={(found ? 'Remove ' : 'Install ') + a.name}
                    onClick={() => install(a, !found)}
                  >
                    {found ? <Check size="var(--icon-small)" /> : <Plus size="var(--icon-small)" />}
                    {found ? 'Remove' : 'Install'}
                  </button>
                </article>
              );
            })}
          </div>
        </>
      ) : home && !query ? (
        <>
          {row('Continue playing', resume)}
          {row(
            'Recently played',
            recent.filter((item) => !resume.includes(item)),
          )}
          {row('Favourites', favourites)}
          {['Live TV', 'Radio', 'Music', 'Local'].map((kind) =>
            row(
              kind,
              featured.filter((a) => a.kind === kind),
            ),
          )}
        </>
      ) : library ? (
        <>
          {row('Favourites', favourites.filter(matches), false)}
          {row('Recently played', recent.filter(matches), false)}
          {row(
            'On this device',
            items.filter((a) => a.kind === 'Local' && matches(a)),
            false,
          )}
          {!recent.length && !favourites.length && (
            <p>Tap the heart on a channel or track to save it here.</p>
          )}
        </>
      ) : (
        row(filtered.length.toLocaleString() + ' results', filtered, false)
      )}
      {!store && loading && <p role="status">Updating directories…</p>}
      {!loading && (!home || query) && !filtered.length && !(home && installed.length) && (
        <p>No matches. Try a different search or filter.</p>
      )}
      {!store && errors.length > 0 && (
        <button className="glass-btn" onClick={retry}>
          Retry unavailable sources · {errors.join(', ')}
        </button>
      )}
      {!store && (!home || query) && filtered.length > count && (
        <button className="glass-btn" onClick={() => setCount((n) => n + 32)}>
          Show more
        </button>
      )}
    </div>
  );
}

export const Discover = React.memo(DiscoverView);
