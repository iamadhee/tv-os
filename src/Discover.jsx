import Picker from './design/Picker.jsx';
import { Shelf, ServiceFilter, CinemaPanel } from './Cinema.jsx';
import { collections } from './recommend.js';
import Spotlight from './Spotlight.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Library,
  Bookmark,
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
    for (const source of [...directories, 'guide', 'streaming']) {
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
    movies: data.streaming || [],
    loadingMovies: !data.streaming && !errors.includes('streaming'),
    errors,
    retry: () => retry((n) => n + 1),
    loading: [...directories, 'guide', 'streaming'].some((k) => !data[k] && !errors.includes(k)),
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
        <span aria-hidden="true" className="station-name">
          {item.name}
        </span>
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
  searchControl,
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
  const [adding, setAdding] = useState(false);
  const addToggle = React.useRef();
  function cancelWebsite() {
    setAdding(false);
    setMessage('');
    addToggle.current?.focus();
  }
  React.useImperativeHandle(
    searchControl,
    () => ({
      clear() {
        if (adding) {
          cancelWebsite();
          return true;
        }
        if (!search) return false;
        setSearch('');
        return true;
      },
    }),
    [search, adding],
  );
  const [filters, setFilters] = useState({});
  const [count, setCount] = useState(32);
  const discover = React.useRef();
  const nextCard = React.useRef(null);
  function showMore(event) {
    // D-pad focus would otherwise jump past the new page or fall back to Home
    // when the last page removes the Show more button.
    if (!compact || event.detail === 0) nextCard.current = count + 1;
    setCount((n) => n + 32);
  }
  React.useLayoutEffect(() => {
    if (nextCard.current === null) return;
    const card = discover.current?.querySelector(
      '.media-grid > article:nth-child(' + nextCard.current + ') .media-open',
    );
    nextCard.current = null;
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: 'nearest' });
  }, [count]);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [history, setHistory] = useState([]);
  // Library writes return a full snapshot. Serialize them so a slow response
  // cannot overwrite a later favourite, and discard reads started before a write.
  const libraryWrites = React.useRef(Promise.resolve());
  const latestHistory = React.useRef([]);
  function applyHistory(rows) {
    latestHistory.current = rows;
    setHistory((old) => (JSON.stringify(old) === JSON.stringify(rows) ? old : rows));
  }
  function saveLibrary(change) {
    const write = libraryWrites.current.then(async () => {
      const rows = await request('library', change(latestHistory.current));
      applyHistory(rows);
    });
    libraryWrites.current = write.catch(() => {});
    return write;
  }
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2600);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    let active = true;
    async function refresh() {
      const writes = libraryWrites.current;
      await writes;
      if (!active || writes !== libraryWrites.current) return;
      try {
        const rows = await request('library');
        if (active && writes === libraryWrites.current) applyHistory(rows);
      } catch {
        if (active) setMessage('Library unavailable');
      }
    }
    refresh();
    const timer = setInterval(() => {
      if (!document.hidden && section !== 'Store') refresh();
    }, 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [request, section, revision]);
  useEffect(() => {
    setAdding(false);
    setFilters({});
    setPanel(null);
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
  const favourites = history
    .filter((h) => h.liked)
    .map((h) => byId.get(h.id))
    .filter(Boolean);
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
  const [panel, setPanel] = useState(null);
  const cinema = useMemo(
    () => collections(catalog.movies, history, query),
    [catalog.movies, history, query],
  );
  const update = (id) =>
    saveLibrary((rows) => ({
      id,
      liked: !rows.some((row) => row.id === id && row.liked),
    }));
  async function watch(item) {
    try {
      await saveLibrary(() => ({ id: item.id, progress: 0 }));
    } catch {
      setMessage('Could not update viewing history');
    }
    return open(item);
  }
  const shelf = (title, items) => <Shelf key={title} title={title} items={items} onSelect={setPanel} />;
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
    library || (home && !query)
      ? []
      : base.filter(
          (a) =>
            matches(a) && Object.entries(filters).every(([key, val]) => !val || valueOf(a, key) === val),
        );
  async function toggle(item) {
    try {
      await update(item.id);
    } catch {
      setMessage('Could not update favourites');
    }
  }
  const [installing, setInstalling] = useState(null);
  async function install(item, enabled) {
    if (installing) return;
    setInstalling(item.id);
    try {
      const result = await request('store', { id: item.id, install: enabled });
      changeApps(result.apps);
      setMessage(item.name + (enabled ? ' installed on TV Home' : ' removed from TV Home'));
    } catch {
      setMessage('Could not update TV Home');
    } finally {
      setInstalling(null);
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
                <button className="media-open" onClick={() => play(a, list, i)}>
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
                    onClick={async () => {
                      setMessage('');
                      if ((await queue(a)) !== false) setMessage(a.name + ' added to queue');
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
  const localMatches = library ? items.filter((a) => a.kind === 'Local' && matches(a)) : [];
  const libraryLists = library ? [favourites.filter(matches), recent.filter(matches), localMatches] : [];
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
    <div ref={discover} className={'discover ' + (compact ? 'compact' : '')}>
      {!home && <h1>{section}</h1>}
      <div className="filters">
        <label>
          <Search size="var(--icon-medium)" />
          <input
            type="search"
            placeholder={home ? 'Search everything' : 'Search ' + section}
            aria-label="Search catalogue"
            value={search}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing && search.trim()) {
                event.preventDefault();
                event.currentTarget
                  .closest('.discover')
                  .querySelector('.title-card,.app-logo,.media-open,.store-grid button')
                  ?.focus();
              }
            }}
            onChange={(e) => {
              setSearch(e.target.value);
              setCount(32);
            }}
          />
        </label>
        {home && catalog.movies.length > 0 && (
          <ServiceFilter selection={cinema} onClick={() => setPanel('services')} />
        )}
        {home && !catalog.loadingMovies && countries.length > 0 && (
          <Picker
            aria-label="TV and radio country"
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              localStorage.setItem('region', e.target.value);
            }}
          >
            <option value="">TV & radio</option>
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
      {home &&
        catalog.movies.length > 0 &&
        cinema.services.length > 0 &&
        !cinema.spotlight.length &&
        !query && (
          <p role="status">
            No titles from your services right now. Change My services to see other titles.
          </p>
        )}
      {home &&
        !query &&
        !compact &&
        (catalog.loadingMovies ? (
          <section
            className="spotlight cinema-hero pending-feature"
            aria-busy="true"
            aria-label="Loading featured titles"
          >
            <div className="scene" data-current="true" aria-hidden="true" />
            <span />
            <span />
            <span />
          </section>
        ) : (
          <Spotlight go={go} titles={cinema.spotlight} watch={watch} onSelect={setPanel} />
        ))}
      {panel && (
        <CinemaPanel
          panel={panel}
          close={() => setPanel(null)}
          selection={cinema}
          watch={watch}
          toggle={update}
        />
      )}
      {home && query && shelf('Movies and series', cinema.results)}
      {home && (installed.length > 0 || !query) && (
        <section className="shelf">
          <h2>Your apps</h2>
          {appRow}
        </section>
      )}
      {store ? (
        <>
          <div className="website-tools">
            <button
              ref={addToggle}
              className="primary-cta"
              aria-expanded={adding}
              onClick={() => (adding ? cancelWebsite() : setAdding(true))}
            >
              <Plus size="var(--icon-medium)" />
              {adding ? 'Cancel' : 'Add website'}
            </button>
            {adding ? (
              <form
                onSubmit={addWebsite}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') return;
                  event.preventDefault();
                  cancelWebsite();
                }}
              >
                <label>
                  Website address
                  <input
                    autoFocus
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
                </label>
                <label>
                  Website name
                  <input
                    name="title"
                    placeholder="Name (optional)"
                    aria-label="Website name"
                    maxLength={60}
                  />
                </label>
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
                    aria-busy={installing === a.id}
                    aria-disabled={!!installing}
                    aria-label={(found ? 'Remove ' : 'Install ') + a.name}
                    onClick={() => install(a, !found)}
                  >
                    {found ? <Check size="var(--icon-small)" /> : <Plus size="var(--icon-small)" />}
                    {installing === a.id ? 'Saving…' : found ? 'Remove' : 'Install'}
                  </button>
                </article>
              );
            })}
          </div>
        </>
      ) : home && !query ? (
        catalog.loadingMovies ? null : (
          <>
            {cinema.shelves.slice(0, 3).map(([title, list]) => shelf(title, list))}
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
            {cinema.shelves.slice(3).map(([title, list]) => shelf(title, list))}
          </>
        )
      ) : library ? (
        <>
          {shelf('My list', cinema.watchlist)}
          {shelf('Recently opened', cinema.recent)}
          {row('Favourites', libraryLists[0], false)}
          {row('Recently played', libraryLists[1], false)}
          {row('On this device', localMatches, false)}
          {libraryLists.some((list) => list.length > count) && (
            <button className="glass-btn" onClick={showMore}>
              Show more
            </button>
          )}
          {!libraryLists.some((list) => list.length) &&
            !cinema.watchlist.length &&
            !cinema.recent.length && (
              <section className="library-empty">
                <Bookmark size="var(--icon-display)" aria-hidden="true" />
                <h2>{query ? 'No matches in your library' : 'Save something for later'}</h2>
                <p>
                  {query
                    ? 'Try a different title or channel.'
                    : 'Choose My list on a movie or series, or tap the heart on a channel or track.'}
                </p>
                <button className="primary-cta" onClick={() => (query ? setSearch('') : go('Home'))}>
                  {query ? 'Clear search' : 'Explore Home'}
                </button>
              </section>
            )}
        </>
      ) : (
        row(filtered.length.toLocaleString() + ' results', filtered, false)
      )}
      {!store && loading && <p role="status">Updating directories…</p>}
      {!loading &&
        (!home || query) &&
        !filtered.length &&
        !library &&
        !(home && (installed.length || cinema.results.length)) && (
          <p>No matches. Try a different search or filter.</p>
        )}
      {!store && errors.length > 0 && (
        <button className="glass-btn" onClick={retry}>
          Retry unavailable sources · {errors.join(', ')}
        </button>
      )}
      {!store && !library && (!home || query) && filtered.length > count && (
        <button className="glass-btn" onClick={showMore}>
          Show more
        </button>
      )}
    </div>
  );
}

export const Discover = React.memo(DiscoverView);
