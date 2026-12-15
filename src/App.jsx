import { Discover, useCatalog, sections } from './Discover.jsx';
import Player from './Player.jsx';
import { navigate } from './navigation.js';
async function request(path, body) {
  const res = await fetch(
    '/api/' + path,
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  );
  if (!res.ok) throw Error('Request failed');
  return res.json();
}
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  UserRound,
  ArrowUpRight,
  Check,
  Edit3,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Smartphone,
  Tv,
  X,
} from 'lucide-react';
import { ACCENT_PRESETS, DEFAULT_APPS, QUICK_ADD_CATALOG } from './apps.js';
import BrandIcon from './BrandIcon.jsx';
import SystemMonitor from './SystemMonitor.jsx';
import Dialog from './Dialog.jsx';
import QRCode from 'qrcode';

const STORAGE_KEY = 'tv_os_apps_v1';

function loadApps() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_APPS;
  } catch {
    return DEFAULT_APPS;
  }
}

function getColumns() {
  if (typeof window === 'undefined') return 5;
  if (window.innerWidth >= 1320) return 7;
  if (window.innerWidth >= 1180) return 5;
  if (window.innerWidth >= 940) return 4;
  if (window.innerWidth >= 760) return 3;
  return 2;
}

export default function App() {
  const [apps, setApps] = useState(loadApps);
  const [saveError, setSaveError] = useState('');
  const [welcome, setWelcome] = useState(() => !localStorage.getItem('tv-onboarded'));
  function dismiss() {
    localStorage.setItem('tv-onboarded', '1');
    setWelcome(false);
  }
  const [signIn, setSignIn] = useState(false);
  const [signInError, setSignInError] = useState('');
  const [showPair, setShowPair] = useState(false);
  const [pairing, setPairing] = useState(null);
  const [pairAttempt, setPairAttempt] = useState(0);
  const [pairError, setPairError] = useState('');

  const saveQueue = useRef(Promise.resolve());
  const appsRevision = useRef(0);
  const changeApps = useCallback((next) => {
    appsRevision.current++;
    const snapshot = JSON.stringify(next);
    setApps((old) => (JSON.stringify(old) === snapshot ? old : next));
    try {
      if (localStorage.getItem(STORAGE_KEY) !== snapshot) localStorage.setItem(STORAGE_KEY, snapshot);
    } catch {
      // The server can still sync the library if local storage is unavailable.
    }
  }, []);
  const [focusIdx, setFocusIdx] = useState(0);
  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [view, setView] = useState('Home');
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    // A tile must never still be a remove button on returning to Apps.
    if (view !== 'apps') {
      setEditMode(false);
      setQuery('');
      setFocusIdx(0);
    }
  }, [view]);
  const catalog = useCatalog(request);
  const [session, setSession] = useState(null);
  const [revision, refresh] = useState(0);
  const control = useRef();
  function play(item, list, index) {
    setSession({
      full: ['Live TV', 'Local'].includes(item.kind),
      list: list.slice(index, index + 60).concat(list.slice(0, Math.min(index, 10))),
      index: 0,
    });
  }
  function queue(item) {
    if (!session) play(item, [item], 0);
    else {
      const list = session.list.slice();
      const insertAt =
        session.queuedUntil >= session.index ? session.queuedUntil + 1 : session.index + 1;
      list.splice(insertAt, 0, item);
      setSession({ ...session, list, queuedUntil: insertAt });
    }
  }
  useEffect(() => {
    window.tvAction = (action, value) => {
      if (action === 'focus-search') {
        if (
          !document.querySelector('dialog[open],.player.expanded') &&
          !document.activeElement?.matches('input,textarea,[contenteditable]')
        ) {
          document.querySelector('.filters input,.search-pill input')?.focus();
        }
        return true;
      }
      if (action === 'status') return control.current?.('status') || null;
      if (action === 'home') {
        catalogueSearch.current?.clear();
        dismiss();
        setSignIn(false);
        document
          .querySelectorAll('dialog[open]')
          .forEach((d) => d.dispatchEvent(new Event('cancel', { cancelable: true })));
        document.activeElement?.blur();
        window.scrollTo(0, 0);
        setView('Home');
        setShowAdd(false);
        setShowPair(false);
        control.current?.('home');
        return true;
      }
      if (action === 'back') {
        if (signIn) {
          setSignIn(false);
          return true;
        }
        const picker = document.querySelector('dialog.picker-sheet[open],dialog.cinema-panel[open]');
        if (picker) {
          picker.dispatchEvent(new Event('cancel', { cancelable: true }));
          return true;
        }
        if (welcome) dismiss();
        else if (showAdd || showPair) {
          setShowAdd(false);
          setShowPair(false);
        } else if (!control.current?.('back')) {
          if (view === 'apps' && editMode) setEditMode(false);
          else if (view === 'apps' && query) setQuery('');
          else if (!catalogueSearch.current?.clear()) setView('Home');
        }
        return true;
      }
      if (action === 'play' || action === 'queue') {
        dismiss();
        setShowPair(false);
        setShowAdd(false);
        const item = catalog.items.find((a) => a.id === value?.id);
        if (!item) return false;
        const list =
          value.ids
            ?.slice(0, 60)
            .map((id) => catalog.items.find((a) => a.id === id))
            .filter(Boolean) || [];
        if (action === 'queue') queue(item);
        else play(item, [item, ...list.filter((a) => a !== item)], 0);
        return true;
      }
      return control.current?.(action, value) || false;
    };
    return () => {
      delete window.tvAction;
    };
  });
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  const [cols, setCols] = useState(getColumns);

  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [newTagline, setNewTagline] = useState('');
  const [presetIdx, setPresetIdx] = useState(0);
  const [appError, setAppError] = useState('');

  const searchRef = useRef(null);
  const catalogueSearch = useRef(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!showPair) return;
    let closed = false;
    let timer;
    let id;
    setPairError('');
    setPairing(null);
    function cancel() {
      if (!id) return;
      fetch('/api/pairing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'close', id }),
        keepalive: true,
      }).catch(() => {});
      id = null;
    }
    function fail() {
      if (closed) return;
      cancel();
      setPairing(null);
      setPairError('Could not reach TV OS. Try again on TV Home.');
    }
    async function check() {
      try {
        const { state } = await request('pairing', { action: 'check', id });
        if (closed) return;
        if (state === 'waiting') timer = setTimeout(check, 1500);
        else setPairing((data) => ({ ...data, code: null, qr: null, state }));
      } catch {
        fail();
      }
    }
    async function loadPairing() {
      try {
        const data = await request('pairing', { action: 'start' });
        id = data.id;
        if (closed) return cancel();
        const qr =
          data.url &&
          (await QRCode.toDataURL(data.url + '#code=' + data.code, {
            margin: 3,
            width: 240,
          }));
        const setupQr =
          data.setup && (await QRCode.toDataURL(data.setup.guide, { margin: 2, width: 240 }));
        if (closed) return;
        setPairing({ ...data, qr, setupQr });
        if (id) timer = setTimeout(check, 1500);
      } catch {
        fail();
      }
    }
    loadPairing();
    window.addEventListener('pagehide', cancel);
    return () => {
      closed = true;
      clearTimeout(timer);
      window.removeEventListener('pagehide', cancel);
      cancel();
    };
  }, [showPair, pairAttempt]);

  useEffect(() => {
    const onResize = () => setCols(getColumns());
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener('resize', onResize);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      window.removeEventListener('resize', onResize);
      document.removeEventListener('fullscreenchange', onFsChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function refresh() {
      const revision = appsRevision.current;
      try {
        await saveQueue.current;
        if (controller.signal.aborted) return;
        const response = await fetch('/api/apps', { cache: 'no-store', signal: controller.signal });
        const data = response.ok ? await response.json() : null;
        if (Array.isArray(data?.apps) && revision === appsRevision.current && !controller.signal.aborted)
          changeApps(data.apps);
      } catch {
        // Keep the last known apps during a connection interruption.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 4000);
      }
    }
    refresh();
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [changeApps]);

  function updateApps(next) {
    changeApps(next);
    saveQueue.current = saveQueue.current.then(async () => {
      setSaveError('');
      try {
        const response = await fetch('/api/apps', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ apps: next }),
        });
        if (!response.ok) throw new Error();
      } catch {
        setSaveError('Saved in this browser. The TV server could not sync your apps.');
      }
    });
  }

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        (a.badge || '').toLowerCase().includes(q) ||
        (a.tagline || '').toLowerCase().includes(q),
    );
  }, [apps, query]);

  const safeIdx = Math.min(focusIdx, Math.max(0, filteredApps.length - 1));
  const activeApp = filteredApps[safeIdx];

  const openApp = useCallback((app) => {
    if (!app?.url) return;
    try {
      const url = new URL(app.url);
      if (['http:', 'https:'].includes(url.protocol)) window.location.assign(url.href);
    } catch {
      setSaveError('This app has an invalid address. Remove it and add it again.');
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (
        e.key.startsWith('Arrow') &&
        (!e.target.matches('select,input[type=range]') ||
          (['ArrowLeft', 'ArrowRight'].includes(e.key) && e.target.matches('select')) ||
          (['ArrowUp', 'ArrowDown'].includes(e.key) && e.target.matches('input[type=range]'))) &&
        (!e.target.matches('input') || ['ArrowUp', 'ArrowDown'].includes(e.key))
      ) {
        navigate(e);
        return;
      }
      if (
        document.querySelector('dialog[open]') ||
        showAdd ||
        showPair ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.defaultPrevented
      )
        return;
      if (document.activeElement === searchRef.current) {
        if (e.key === 'Escape') {
          setQuery('');
          searchRef.current.blur();
        } else if (e.key === 'Enter' && query.trim()) {
          if (filteredApps.length > 0) {
            openApp(filteredApps[0]);
          } else {
            openApp({
              url: `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`,
            });
          }
        }
        return;
      }

      if (
        e.target instanceof HTMLElement &&
        e.target.matches('input, textarea, select, [contenteditable]')
      )
        return;
      if (e.key === 'Escape' && !editMode) {
        window.tvAction('back');
        return;
      }
      if (e.key === '/' && view !== 'apps') {
        e.preventDefault();
        document.querySelector('.filters input')?.focus();
        return;
      }
      if (e.key === 'Enter' && document.activeElement === document.body && view === 'Home') {
        e.preventDefault();
        document.querySelector('.spotlight button')?.click();
        return;
      }
      if (e.key === '/' && view === 'apps') {
        e.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setView((v) => (v === 'apps' ? 'monitor' : 'apps'));
        return;
      }
      if (e.key === 'Escape' && editMode) {
        setEditMode(false);
        return;
      }
      if (view !== 'apps' || filteredApps.length === 0) return;

      if (e.key === 'Enter' && document.activeElement === document.body && !editMode) {
        e.preventDefault();
        openApp(filteredApps[safeIdx]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cols, editMode, filteredApps, query, safeIdx, showAdd, showPair, view, toggleFullscreen, openApp]);

  const removeApp = (id) => {
    updateApps(apps.filter((app) => app.id !== id));
    setFocusIdx(0);
  };

  const resetApps = () => {
    updateApps(DEFAULT_APPS);
    setFocusIdx(0);
    setEditMode(false);
  };

  const addQuickApp = (item) => {
    if (apps.some((app) => app.id === item.id || app.url === item.url)) return;
    updateApps([...apps, item]);
  };

  const handleAddCustom = (e) => {
    e.preventDefault();
    const name = newName.trim();
    let url = newUrl.trim();
    if (!name || !url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
        throw new Error();
      url = parsed.href;
    } catch {
      setAppError('Enter a valid website address.');
      return;
    }
    if (apps.some((app) => app.url.replace(/\/$/, '') === url.replace(/\/$/, ''))) {
      setAppError('That website is already in your apps.');
      return;
    }
    const preset = ACCENT_PRESETS[presetIdx];
    const mark = name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    updateApps([
      ...apps,
      {
        id: `custom-${Date.now()}`,
        name,
        tagline: newTagline.trim() || url.replace(/^https?:\/\//, ''),
        url,
        badge: 'Custom',
        mark: mark || 'TV',
        ...preset,
      },
    ]);
    setAppError('');
    setNewName('');
    setNewUrl('');
    setNewTagline('');
    setShowAdd(false);
  };

  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  const availableQuick = QUICK_ADD_CATALOG.filter(
    (item) => !apps.some((a) => a.id === item.id || a.url === item.url),
  );

  const background = session?.full ? { inert: '' } : {};
  return (
    <div className="tv-shell">
      <a {...background} className="skip-link" href="#tv-content">
        Skip to content
      </a>
      <header {...background} className="top-bar">
        <div className="brand-block">
          <div className="brand-pill">
            <img src="/tv-os-icon.svg" alt="" />
            <span>TV OS</span>
          </div>

          <div className="view-switcher" role="group" aria-label="TV views">
            {sections.map((name) => (
              <button
                key={name}
                className={'switch-tab ' + (view === name ? 'active' : '')}
                aria-pressed={view === name}
                onClick={() => setView(name)}
              >
                {name}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={view === 'apps'}
              className={`switch-tab ${view === 'apps' ? 'active' : ''}`}
              onClick={() => setView('apps')}
            >
              <LayoutGrid size="var(--icon-small)" />
              <span>Apps</span>
            </button>
            <button
              type="button"
              aria-pressed={view === 'monitor'}
              className={`switch-tab ${view === 'monitor' ? 'active' : ''}`}
              onClick={() => setView('monitor')}
            >
              <Activity size="var(--icon-small)" />
              <span>Monitor</span>
            </button>
          </div>
        </div>

        <div className="top-actions">
          {view === 'apps' && (
            <>
              <div className="search-pill">
                <Search size="var(--icon-medium)" className="search-icon" />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setFocusIdx(0);
                  }}
                  placeholder="Search apps (/)"
                  aria-label="Search apps or YouTube"
                />
                {query && (
                  <button
                    type="button"
                    className="icon-btn-tiny"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    <X size="var(--icon-small)" />
                  </button>
                )}
              </div>

              <button
                type="button"
                className={`glass-btn icon-only ${editMode ? 'active' : ''}`}
                onClick={() => setEditMode((v) => !v)}
                title={editMode ? 'Done editing' : 'Edit apps'}
                aria-label={editMode ? 'Done editing' : 'Edit apps'}
              >
                {editMode ? <Check size="var(--icon-medium)" /> : <Edit3 size="var(--icon-medium)" />}
              </button>

              <button
                type="button"
                className="glass-btn icon-only"
                onClick={() => setShowAdd(true)}
                title="Add app"
                aria-label="Add app"
              >
                <Plus size="var(--icon-medium)" />
              </button>
            </>
          )}

          <button
            className="glass-btn icon-only"
            aria-label="Google sign-in"
            title="Google and Spotify sign-in"
            onClick={() => setSignIn(true)}
          >
            <UserRound size="var(--icon-medium)" />
          </button>
          <button
            type="button"
            className="glass-btn pair-button"
            aria-label="Phone remote"
            onClick={() => setShowPair(true)}
          >
            <Smartphone size="var(--icon-medium)" />
            <span>Phone remote</span>
          </button>

          <button
            type="button"
            className={`glass-btn icon-only ${isFullscreen ? 'active' : ''}`}
            onClick={toggleFullscreen}
            title="Toggle fullscreen (F)"
            aria-label="Toggle fullscreen"
          >
            {isFullscreen ? (
              <Minimize2 size="var(--icon-medium)" />
            ) : (
              <Maximize2 size="var(--icon-medium)" />
            )}
          </button>

          <div className="clock-block">
            <div className="clock-time">{timeStr}</div>
            <div className="clock-date">{dateStr}</div>
          </div>
        </div>
      </header>

      <main {...background} id="tv-content" tabIndex={-1} className="main-stage" key={view}>
        {sections.includes(view) ? (
          <Discover
            searchControl={catalogueSearch}
            key={view}
            section={view}
            go={setView}
            catalog={catalog}
            apps={apps}
            request={request}
            changeApps={changeApps}
            play={play}
            queue={queue}
            open={openApp}
            revision={revision}
          />
        ) : view === 'monitor' ? (
          <SystemMonitor />
        ) : (
          <>
            {!query && (
              <section className="hero-spotlight" aria-label="Selected app">
                <div className="hero-meta">
                  {activeApp ? (
                    <>
                      <span className="hero-chip">{activeApp.badge || 'App'}</span>
                      <h1 className="hero-title">{activeApp.name}</h1>
                      <p className="hero-tagline">{activeApp.tagline}</p>
                      <button type="button" className="primary-cta" onClick={() => openApp(activeApp)}>
                        <Play size="var(--icon-medium)" fill="currentColor" />
                        <span>Open {activeApp.name}</span>
                        <ArrowUpRight size="var(--icon-medium)" />
                      </button>
                    </>
                  ) : (
                    <>
                      <h1 className="hero-title">Your TV apps</h1>
                      <button type="button" className="primary-cta" onClick={() => setShowAdd(true)}>
                        <Plus size="var(--icon-medium)" /> Add an app
                      </button>
                    </>
                  )}
                </div>
              </section>
            )}

            <section className="tile-section" aria-labelledby="apps-heading">
              <div className="tile-section-heading">
                <h2 id="apps-heading">{query ? 'Search results' : 'Your apps'}</h2>
                {editMode && (
                  <button type="button" className="reset-link" onClick={resetApps}>
                    <RotateCcw size="var(--icon-small)" /> Reset defaults
                  </button>
                )}
              </div>
              {saveError && (
                <p role="status" className="form-error">
                  {saveError}
                </p>
              )}
              <div
                className="tile-grid"
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
              >
                {filteredApps.map((app, idx) => (
                  <div key={app.id} className="tile-item">
                    <button
                      type="button"

                      className={`app-tile ${idx === safeIdx ? 'focused' : ''}`}
                      aria-label={editMode ? `Remove ${app.name}` : app.name}
                      style={{ '--tile-accent': app.accent }}
                      onPointerEnter={() => setFocusIdx(idx)}
                      onFocus={() => setFocusIdx(idx)}
                      onClick={() => (editMode ? removeApp(app.id) : openApp(app))}
                    >
                      <span className="tile-icon-wrap">
                        <BrandIcon id={app.id} name={app.name} url={app.url} fallback={app.mark} />
                      </span>
                      <span className="tile-name">{app.name}</span>
                      {editMode && (
                        <span className="delete-chip">
                          <Trash2 size="var(--icon-medium)" />
                        </span>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              {filteredApps.length === 0 && query.trim() && (
                <div className="empty-search">
                  <p>No app matches &ldquo;{query}&rdquo;</p>
                  <button
                    type="button"
                    className="primary-cta"
                    onClick={() =>
                      openApp({
                        url: `https://www.youtube.com/results?search_query=${encodeURIComponent(
                          query.trim(),
                        )}`,
                      })
                    }
                  >
                    <Search size="var(--icon-medium)" />
                    <span>Search YouTube for &ldquo;{query.trim()}&rdquo;</span>
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {session && (
        <Player
          key={session.index + ':' + session.list[session.index].id}
          session={session}
          setSession={setSession}
          request={request}
          refresh={() => refresh((v) => v + 1)}
          control={control}
        />
      )}
      {welcome && (
        <Dialog className="modal-card welcome" label="welcome-title" onClose={dismiss}>
          <h2 id="welcome-title">Welcome to TV OS</h2>
          <p>Use the arrow keys and Enter to browse, or pair a phone to control this screen.</p>
          <div className="modal-footer">
            <button
              className="glass-btn"
              onClick={() => {
                dismiss();
                setShowPair(true);
              }}
            >
              <Smartphone size="var(--icon-medium)" />
              Pair a phone
            </button>
            <button className="primary-cta" onClick={dismiss}>
              Explore TV
            </button>
          </div>
        </Dialog>
      )}
      {showAdd && (
        <Dialog className="modal-card" label="add-heading" onClose={() => setShowAdd(false)}>
          <div className="modal-header">
            <h2 id="add-heading">Add an app</h2>
            <button
              type="button"
              className="icon-btn-tiny"
              aria-label="Close"
              onClick={() => setShowAdd(false)}
            >
              <X size="var(--icon-medium)" />
            </button>
          </div>

          {availableQuick.length > 0 && (
            <div className="quick-add-block">
              <span className="field-label">Quick add</span>
              <div className="quick-chips">
                {availableQuick.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="quick-chip"
                    onClick={() => addQuickApp(item)}
                  >
                    <Plus size="var(--icon-small)" />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form className="modal-form" onSubmit={handleAddCustom}>
            <label className="field">
              <span className="field-label">App name</span>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Crunchyroll"
                maxLength={60}
                required
              />
            </label>

            <label className="field">
              <span className="field-label">URL</span>
              <input
                type="text"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="e.g. https://www.crunchyroll.com"
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Subtitle (optional)</span>
              <input
                type="text"
                value={newTagline}
                onChange={(e) => setNewTagline(e.target.value)}
                placeholder="Shown on TV Home"
              />
            </label>

            <div className="field">
              <span className="field-label">Tile color</span>
              <div className="swatch-row">
                {ACCENT_PRESETS.map((p, i) => (
                  <button
                    key={p.accent}
                    type="button"
                    className={`swatch ${presetIdx === i ? 'selected' : ''}`}
                    style={{ background: p.accent }}
                    onClick={() => setPresetIdx(i)}
                    aria-label={`Select color ${i + 1}`}
                  />
                ))}
              </div>
            </div>

            {appError && (
              <p className="form-error" role="alert">
                {appError}
              </p>
            )}
            <div className="modal-footer">
              <button type="button" className="glass-btn" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-cta">
                <Plus size="var(--icon-medium)" />
                <span>Add to TV Home</span>
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {signIn && (
        <Dialog className="modal-card" label="account-heading" onClose={() => setSignIn(false)}>
          <div className="modal-header">
            <h2 id="account-heading">Sign in on this TV</h2>
            <button aria-label="Close" className="icon-btn-tiny" onClick={() => setSignIn(false)}>
              <X size="var(--icon-medium)" />
            </button>
          </div>
          <p>
            Choose the service you want to use. Finish signing in with a local keyboard in the separate
            browser window. If Home doesn’t reopen automatically, press Home on your remote or close that
            window.
          </p>
          <div className="cinema-actions">
            {['Google', 'Spotify'].map((name) => (
              <button
                key={name}
                className="primary-cta"
                onClick={() =>
                  request('sign-in', { provider: name.toLowerCase() }).catch(() =>
                    setSignInError('Could not open the browser. Try again.'),
                  )
                }
              >
                Open {name} sign-in
              </button>
            ))}
          </div>
          <p>For Spotify, choose Continue with Google in the Spotify window.</p>
          {signInError && <p role="alert">{signInError}</p>}
        </Dialog>
      )}
      {showPair && (
        <Dialog className="modal-card pair-card" label="pair-heading" onClose={() => setShowPair(false)}>
          <div className="modal-header">
            <h2 id="pair-heading">Pair your phone</h2>
            <button
              type="button"
              className="icon-btn-tiny"
              aria-label="Close"
              onClick={() => setShowPair(false)}
            >
              <X size="var(--icon-medium)" />
            </button>
          </div>
          {pairError && (
            <p className="form-error" role="alert">
              {pairError}
            </p>
          )}
          {!pairError && !pairing && <p role="status">Loading pairing details…</p>}
          {pairing?.state && (
            <p role="status">
              {pairing.state === 'paired'
                ? 'Phone paired. You can close this window.'
                : pairing.state === 'locked'
                  ? 'Too many incorrect attempts. Get a new code.'
                  : 'This code has expired.'}
            </p>
          )}
          {(pairError || pairing?.state) && (
            <button className="glass-btn" onClick={() => setPairAttempt((value) => value + 1)}>
              {pairing?.state === 'paired' ? 'Pair another phone' : 'Get new code'}
            </button>
          )}
          {pairing &&
            !pairing.state &&
            (pairing.url ? (
              <>
                {pairing.setup && (
                  <div className="pair-details trust-details">
                    <img
                      src={pairing.setupQr}
                      alt="Scan for Android and iPhone setup instructions"
                      width="160"
                      height="160"
                    />
                    <div>
                      <strong>1 · Set up Android or iPhone</strong>
                      <p>
                        Scan on the same Wi-Fi for installation steps. Compare the file’s SHA-256
                        fingerprint here before trusting it. Stop if it doesn’t match.
                      </p>
                      <code>{pairing.setup.fingerprint}</code>
                    </div>
                  </div>
                )}
                <div className="pair-details">
                  <img src={pairing.qr} alt="Scan to pair your phone remote" width="224" height="224" />
                  <div>
                    <strong>
                      {pairing.setup ? '2 · Scan after setup to pair' : 'Scan on the same network'}
                    </strong>
                    <p>
                      Or open <strong>{pairing.setup?.alternate || pairing.url}</strong> and enter
                    </p>
                    <code className="pair-digits">
                      {pairing.code.slice(0, 3)} {pairing.code.slice(3)}
                    </code>
                    <p>One use · Valid for 5 minutes</p>
                  </div>
                </div>
                {pairing.url.startsWith('http:') && (
                  <p className="pair-note">
                    Your browser may say “Not secure”. HTTP leaves typing and controls unencrypted. Only
                    pair on trusted Wi-Fi.
                  </p>
                )}
              </>
            ) : (
              <p>
                The remote is local to this machine. Start TV OS with <code>tv-os serve --lan</code> to
                pair a phone.
              </p>
            ))}
        </Dialog>
      )}
    </div>
  );
}
