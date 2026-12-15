import KeyTarget from './KeyTarget.jsx';
import LiveKeyboard from './LiveKeyboard.jsx';
import { Discover, useCatalog, sections, Art, SectionIcon } from './Discover.jsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppWindow,
  ChevronDown,
  ChevronUp,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Undo2,
  Move,
  Monitor,
  Shuffle,
  Repeat,
  Square,
  Bluetooth,
  Check,
  ChevronLeft,
  ChevronRight,
  Settings,
  UserRound,
  Expand,
  Home,
  Keyboard,
  Link,
  Maximize,
  Minus,
  Moon,
  Play,
  Plus,
  Power,
  RotateCw,
  Touchpad,
  Tv,
  VolumeX,
  X,
} from 'lucide-react';
import BrandIcon from './BrandIcon.jsx';
import Dialog from './Dialog.jsx';

const KEY_STORAGE = 'tv-os-remote-key';

function initialKey() {
  return (
    new URLSearchParams(location.hash.slice(1)).get('key') || localStorage.getItem(KEY_STORAGE) || ''
  );
}

function buzz() {
  navigator.vibrate?.(10);
}

export default function RemoteApp() {
  const [session, setSession] = useState(() => ({ id: 0, credential: initialKey() }));
  useEffect(() => {
    document.title = 'TV Remote';
    function consumePairLink() {
      const params = new URLSearchParams(location.hash.slice(1));
      const credential = params.get('key');
      const code = params.get('code');
      if (!credential && !code) return;
      history.replaceState(null, '', location.pathname + location.search);
      setSession((previous) => {
        if (/^\d{6}$/.test(code)) return { id: previous.id + 1, credential: '', code };
        if (!credential || previous.credential === credential) return previous;
        return { id: previous.id + 1, credential };
      });
    }
    consumePairLink();
    window.addEventListener('hashchange', consumePairLink);
    return () => window.removeEventListener('hashchange', consumePairLink);
  }, []);

  // Keep input buffers, UI state and in-flight responses within one pairing.
  function paired(credential) {
    setSession((previous) => (previous === session ? { id: previous.id + 1, credential } : previous));
  }
  return (
    <RemoteSession
      key={session.id}
      credential={session.credential}
      initialCode={session.code}
      paired={paired}
    />
  );
}

function RemoteSession({ credential: key, initialCode, paired }) {
  const pendingCode = useRef(initialCode);
  const submitting = useRef(false);
  const [pairBusy, setPairBusy] = useState(false);
  const [pairInput, setPairInput] = useState('');
  const [connection, setConnection] = useState(initialCode ? 'pair' : 'checking');
  const [pairError, setPairError] = useState('');
  const [apps, setApps] = useState([]);
  const [status, setStatus] = useState(null);
  const [panel, setPanel] = useState(null);
  const [desktop, setDesktop] = useState(false);
  const keyboard = useRef(null);
  const canDesktop = Boolean(status?.desktopEnabled && key);
  function closePanel() {
    if (keyboard.current) keyboard.current.finish(() => setPanel(null));
    else setPanel(null);
  }
  function selectTarget(target) {
    buzz();
    targetDesktop(target);
  }
  function targetDesktop(enabled) {
    gesture.current = null;
    movement.current = { jobs: [], sending: false };
    setPadActive(false);
    setDesktop(enabled);
  }
  const [mode, setMode] = useState('navigation');
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [padActive, setPadActive] = useState(false);
  const [pendingLaunch, setPendingLaunch] = useState(false);
  const noticeTimer = useRef(null);
  const gesture = useRef(null);
  const movement = useRef({ jobs: [], sending: false });
  const volumeQueue = useRef({ tail: Promise.resolve() });
  // Commands queued for a previous connection must not replay on reconnection.
  useEffect(() => {
    if (connection === 'online' && key) localStorage.setItem(KEY_STORAGE, key);
    return () => {
      volumeQueue.current = { tail: Promise.resolve() };
    };
  }, [connection, key]);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  const notify = useCallback((message) => {
    clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(''), 2800);
  }, []);

  const request = useCallback(
    async (path, body) => {
      const headers = key && path !== 'pair' ? { Authorization: `Bearer ${key}` } : {};
      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        path === 'status' || path === 'pair' || path.startsWith('input/') ? 4000 : 30000,
      );
      const options = { headers, cache: 'no-store', signal: controller.signal };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        Object.assign(options, { method: 'POST', body: JSON.stringify(body) });
      }
      try {
        const response = await fetch(`/api/${path}`, options);
        if (response.status === 401) setConnection('pair');
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'TV command failed');
        return data;
      } finally {
        clearTimeout(timeout);
      }
    },
    [key],
  );

  const pollId = useRef(0);
  const refreshStatus = useCallback(async () => {
    const id = ++pollId.current;
    try {
      const data = await request('status');
      if (id !== pollId.current) return;
      setStatus(data);
      if (!data.desktopEnabled) setDesktop(false);
      setConnection('online');
    } catch {
      if (id !== pollId.current) return;
      setConnection((value) => (value === 'pair' ? value : 'offline'));
    }
  }, [key, request]);

  const appsRevision = useRef(0);
  const changeApps = useCallback((apps) => {
    appsRevision.current++;
    setApps(apps);
  }, []);
  const refreshApps = useCallback(async () => {
    const revision = ++appsRevision.current;
    try {
      const data = await request('apps');
      if (revision === appsRevision.current) setApps(data.apps);
    } catch {
      // Keep the last app list while the host reconnects.
    }
  }, [request]);

  const needsPairing = connection === 'pair';
  useEffect(() => {
    if (needsPairing) return;
    let timer,
      stopped = false;
    const poll = async () => {
      if (document.hidden || stopped) return;
      await refreshStatus();
      if (!stopped) {
        clearTimeout(timer);
        timer = setTimeout(poll, 2000);
      }
    };
    function resume() {
      clearTimeout(timer);
      if (!document.hidden) {
        poll();
        refreshApps();
      }
    }
    function offline() {
      pollId.current++;
      setConnection((prev) => (prev === 'pair' ? prev : 'offline'));
    }
    resume();
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('offline', offline);
    const appsInterval = setInterval(() => {
      if (!document.hidden) refreshApps();
    }, 10000);
    return () => {
      stopped = true;
      pollId.current++;
      clearTimeout(timer);
      clearInterval(appsInterval);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('offline', offline);
    };
  }, [refreshStatus, refreshApps, needsPairing]);

  async function pair(code) {
    if (submitting.current || code.length !== 6) return;
    submitting.current = true;
    setPairBusy(true);
    setPairError('');
    try {
      const data = await request('pair', { code });
      paired(data.key);
    } catch (error) {
      setPairInput('');
      setPairError(error.name === 'Error' ? error.message : 'Check your Wi-Fi and try again.');
    } finally {
      submitting.current = false;
      setPairBusy(false);
    }
  }

  useEffect(() => {
    if (!pendingCode.current) return;
    const code = pendingCode.current;
    pendingCode.current = null;
    pair(code);
  }, []);

  async function command(path, body, { quiet = false } = {}) {
    if (!quiet) buzz();
    try {
      if (path.startsWith('input/') && desktop && body.key !== 'close') {
        return await request(path, { ...body, target: 'desktop' });
      }
      return await request(path, body);
    } catch (error) {
      if (!quiet || desktop || status?.desktopEnabled) notify(error.message || 'Could not reach TV');
      return null;
    }
  }

  const [section, setSection] = useState('Home');
  const [browsed, setBrowsed] = useState(false);
  useEffect(() => {
    if (panel === 'browse') setBrowsed(true);
  }, [panel]);
  const catalog = useCatalog(request, connection === 'online' && browsed);
  const player = desktop ? null : status?.player;
  async function media(action, value) {
    if (action === 'queue') setNotice('');
    const result = await command('player', { action, value });
    if (result) {
      if (action === 'play') setPanel(null);
      if (desktop && ['home', 'play'].includes(action)) targetDesktop(false);
      refreshStatus();
    }
    return Boolean(result);
  }
  function sendKey(value) {
    if (!desktop && value === 'back' && status?.currentApp === 'TV Home') return media('back');
    if (player) {
      const map = {
        play_pause: 'toggle',
        seek_back: 'previous',
        seek_fwd: 'next',
        fullscreen: 'expand',
      };
      if (map[value]) return media(map[value]);
    }
    return command('input/key', { key: value });
  }

  async function launch(body, label) {
    if (pendingLaunch) return;
    setPendingLaunch(true);
    const result = await command('launch', body);
    setPendingLaunch(false);
    if (result) {
      setPanel(null);
      setUrl('');
      if (desktop) targetDesktop(false);
      notify(label);
      refreshStatus();
    }
  }

  function audio(path, body) {
    buzz();
    const batch = volumeQueue.current;
    batch.tail = batch.tail.then(async () => {
      if (batch !== volumeQueue.current) return;
      const data = await command(path, body, { quiet: true });
      if (batch !== volumeQueue.current) return;
      if (!data) {
        volumeQueue.current = { tail: Promise.resolve() };
        notify('Could not change audio');
        return;
      }
      // An audio response can arrive after the TV has switched apps.
      const { volume, muted, bluetoothConnected } = data;
      setStatus((old) => ({ ...old, volume, muted, bluetoothConnected }));
    });
  }

  // Coalesce adjacent motion, but never move a click ahead of its drag.
  // A failed move invalidates queued clicks because the cursor may be elsewhere.
  async function pointer(path, body) {
    const buffer = movement.current;
    const tail = buffer.jobs.at(-1);
    if (path === 'move' && tail?.path === 'move') {
      tail.body.dx += body.dx;
      tail.body.dy += body.dy;
    } else buffer.jobs.push({ path, body });
    if (buffer.sending) return;
    buffer.sending = true;
    while (buffer.jobs.length && movement.current === buffer) {
      const job = buffer.jobs[0];
      let delta = job.body;
      if (job.path === 'move') {
        const dx = Math.max(-250, Math.min(250, Math.round(delta.dx)));
        const dy = Math.max(-250, Math.min(250, Math.round(delta.dy)));
        delta.dx -= dx;
        delta.dy -= dy;
        if (Math.abs(delta.dx) < 1 && Math.abs(delta.dy) < 1) buffer.jobs.shift();
        if (!dx && !dy) continue;
        delta = { dx, dy };
      } else buffer.jobs.shift();
      const result = await command('input/' + job.path, delta, { quiet: job.path !== 'click' });
      if (!result) buffer.jobs.length = 0;
    }
    buffer.sending = false;
  }

  function touchStart(event) {
    if (!gesture.current) {
      gesture.current = { started: Date.now(), moved: false, distance: 0, fingers: 1, scroll: 0 };
    }
    const sample = gesture.current;
    sample.fingers = Math.max(sample.fingers, event.touches.length);
    const [a, b] = event.touches;
    sample.x = a.clientX;
    sample.y = b ? (a.clientY + b.clientY) / 2 : a.clientY;
    setPadActive(true);
  }

  function touchMove(event) {
    const sample = gesture.current;
    if (!sample) return;
    const [a, b] = event.touches;
    if (sample.fingers > 1 && !b) return;
    const x = a.clientX;
    const y = b ? (a.clientY + b.clientY) / 2 : a.clientY;
    const dx = x - sample.x;
    const dy = y - sample.y;
    Object.assign(sample, { x, y, distance: sample.distance + Math.hypot(dx, dy) });
    if (sample.distance > 7) sample.moved = true;
    if (b) {
      sample.scroll += dy;
      if (Math.abs(sample.scroll) > 18) {
        pointer('scroll', { dy: Math.round(-sample.scroll / 18) });
        sample.scroll = 0;
      }
      return;
    }
    if (!sample.moved) return;
    const speed = Math.min(2.8, 1.5 + Math.hypot(dx, dy) * 0.05);
    pointer('move', { dx: dx * speed, dy: dy * speed });
  }

  function touchEnd(event) {
    if (event.touches.length) return;
    const sample = gesture.current;
    gesture.current = null;
    setPadActive(false);
    if (sample && !sample.moved && Date.now() - sample.started < 320) {
      pointer('click', { button: sample.fingers > 1 ? 'right' : 'left' });
    }
  }

  const connected = connection === 'online';
  const available = connected && (desktop || status?.tvOpen);
  const pointerAvailable = connected && (status?.desktopEnabled ? Boolean(key) : status?.tvOpen);
  useEffect(() => {
    function cancel() {
      gesture.current = null;
      movement.current = { jobs: [], sending: false };
      setPadActive(false);
    }
    if (!pointerAvailable || mode !== 'trackpad') cancel();
    document.addEventListener('visibilitychange', cancel);
    return () => {
      document.removeEventListener('visibilitychange', cancel);
      movement.current = { jobs: [], sending: false };
    };
  }, [pointerAvailable, mode, key]);
  const connectionText = {
    online: status?.signingIn
      ? 'Signing in'
      : desktop
        ? 'Laptop active'
        : status?.tvOpen
          ? 'Connected'
          : 'TV window closed',
    checking: 'Connecting…',
    offline: 'Reconnecting…',
  };

  if (needsPairing) {
    return (
      <main className="remote-stage">
        <form
          className="remote-pair"
          onSubmit={(event) => {
            event.preventDefault();
            pair(pairInput);
          }}
        >
          <div className="remote-mark">
            <Tv size="var(--icon-large)" />
          </div>
          <h1>Pair your remote</h1>
          <p>
            On TV Home, open <strong>Phone remote</strong>. Scan the QR code or enter the six digits
            shown on TV.
          </p>
          <label htmlFor="pair-code">Pairing code</label>
          <input
            id="pair-code"
            value={pairInput}
            onChange={(event) => {
              const code = event.target.value.replace(/\D/g, '').slice(0, 6);
              setPairInput(code);
              setPairError('');
              if (code.length === 6) pair(code);
            }}
            inputMode="numeric"
            pattern="[0-9]{6}"
            autoComplete="one-time-code"
            enterKeyHint="go"
            readOnly={pairBusy}
            placeholder="······"
            aria-invalid={!!pairError}
            required
          />
          {pairError && (
            <p role="alert" className="remote-error">
              {pairError}
            </p>
          )}
          {pairBusy && <p role="status">Pairing…</p>}
          {location.protocol === 'http:' && (
            <p className="pair-note">
              “Not secure” means HTTP is unencrypted. Use trusted Wi-Fi and avoid typing passwords.
            </p>
          )}
        </form>
      </main>
    );
  }

  return (
    <main className="remote-stage">
      <div
        className="remote-shell"
        onClickCapture={(event) => {
          if (event.target.closest('button:not(:disabled)')?.closest('.phone-sections,.remote-mode'))
            buzz();
        }}
      >
        <header className="remote-header">
          <span className="remote-mark">
            <img src="/tv-remote-icon.svg" alt="" />
          </span>
          <div className="remote-title">
            <h1>TV Remote</h1>
            <p className="remote-connection" data-connected={connection === 'online'}>
              <span aria-hidden="true" />
              {connectionText[connection]}
            </p>
          </div>
          {canDesktop && <KeyTarget desktop={desktop} onSelect={selectTarget} />}
          <button
            className="remote-icon settings"
            onClick={() => setPanel('power')}
            aria-label="Remote settings"
          >
            <Settings size="var(--icon-medium)" />
          </button>
        </header>

        {status?.signingIn ? (
          <section className="remote-now" role="status">
            <span>{status.signInProvider === 'spotify' ? 'Spotify' : 'Google'} sign-in</span>
            <strong>Tap Home when you’re done</strong>
          </section>
        ) : desktop ? (
          <section className="remote-now" aria-live="polite">
            <span>Laptop controls</span>
            <strong>Focused laptop window</strong>
            <Monitor className="now-tv" size="var(--icon-display)" />
          </section>
        ) : (
          <section className="remote-now" key={player?.name || status?.currentApp} aria-label="On TV">
            <span>{player ? player.kind + ' · ' + player.state : 'On TV'}</span>
            {player ? <Art item={player} /> : <Tv className="now-tv" size="var(--icon-display)" />}
            <strong>
              {player?.name ||
                status?.currentApp ||
                (status?.tvOpen ? 'Browser' : 'Open TV Home to start')}
            </strong>
          </section>
        )}

        {player && (
          <div className="remote-playing">
            {player.duration > 0 && (
              <input
                aria-label="Seek"
                disabled={!connected}
                type="range"
                min="0"
                max={player.duration}
                value={player.time}
                onChange={(e) => media('seek', Number(e.target.value))}
              />
            )}
            {player.kind === 'Music' && (
              <>
                <button
                  disabled={!connected}
                  aria-pressed={player.shuffle}
                  onClick={() => media('shuffle')}
                >
                  <Shuffle size="var(--icon-small)" />
                  Shuffle
                </button>
                <button
                  disabled={!connected}
                  aria-pressed={player.repeat}
                  onClick={() => media('repeat')}
                >
                  <Repeat size="var(--icon-small)" />
                  Repeat
                </button>
              </>
            )}
            {player.state === 'Unavailable' && (
              <button disabled={!connected} onClick={() => media('retry')}>
                Retry
              </button>
            )}
            <button disabled={!connected} onClick={() => media('stop')}>
              <Square size="var(--icon-small)" />
              Stop
            </button>
          </div>
        )}
        <SectionBar
          onSelect={(name) => {
            setSection(name);
            setPanel('browse');
          }}
        />
        <div className="remote-primary-row" aria-label="TV shortcuts">
          <button onClick={() => media('home')} disabled={pendingLaunch || connection !== 'online'}>
            <Home size="var(--icon-large)" /> Home
          </button>
          <button onClick={() => setPanel('apps')}>
            <AppWindow size="var(--icon-large)" /> Apps
          </button>
          <button
            onClick={() => {
              if (!status?.tvOpen && canDesktop) targetDesktop(true);
              setNotice('');
              setPanel('keyboard');
            }}
            disabled={!available && !(canDesktop && connection === 'online')}
          >
            <Keyboard size="var(--icon-large)" /> Keyboard
          </button>
        </div>

        <section className="remote-nav" aria-label="TV navigation">
          <div className="remote-mode" role="group" aria-label="Navigation mode">
            <button aria-pressed={mode === 'navigation'} onClick={() => setMode('navigation')}>
              <Move size="var(--icon-medium)" />
              D-pad
            </button>
            <button aria-pressed={mode === 'trackpad'} onClick={() => setMode('trackpad')}>
              <Touchpad size="var(--icon-medium)" />
              Trackpad
            </button>
          </div>
          {mode === 'navigation' ? (
            <div className="remote-dpad" role="group" aria-label="Directional controls">
              {[
                ['up', ChevronUp],
                ['left', ChevronLeft],
                ['enter', Check],
                ['right', ChevronRight],
                ['down', ChevronDown],
              ].map(([direction, Icon]) => (
                <PadKey
                  key={direction + desktop}
                  direction={direction}
                  disabled={!available}
                  send={sendKey}
                >
                  {direction === 'enter' ? <span>OK</span> : <Icon size="var(--icon-display)" />}
                </PadKey>
              ))}
            </div>
          ) : (
            <div className="remote-trackpad-wrap">
              <div
                className="remote-trackpad"
                data-active={padActive}
                onTouchStart={pointerAvailable ? touchStart : undefined}
                onTouchMove={pointerAvailable ? touchMove : undefined}
                onTouchEnd={touchEnd}
                onTouchCancel={() => {
                  gesture.current = null;
                  setPadActive(false);
                }}
                onPointerDown={(event) => {
                  if (!pointerAvailable || event.pointerType === 'touch' || event.button !== 0) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  gesture.current = { moved: false };
                  setPadActive(true);
                }}
                onPointerMove={(event) => {
                  if (
                    !pointerAvailable ||
                    event.pointerType === 'touch' ||
                    !gesture.current ||
                    !event.buttons
                  )
                    return;
                  gesture.current.moved ||= Boolean(event.movementX || event.movementY);
                  pointer('move', { dx: event.movementX * 2, dy: event.movementY * 2 });
                }}
                onPointerCancel={(event) => {
                  if (event.pointerType === 'touch') return;
                  gesture.current = null;
                  setPadActive(false);
                }}
                onPointerUp={(event) => {
                  if (event.pointerType === 'touch' || !gesture.current) return;
                  if (!gesture.current.moved) pointer('click', { button: 'left' });
                  gesture.current = null;
                  setPadActive(false);
                }}
              >
                <Touchpad size="var(--icon-display)" />
                <span>
                  {status?.desktopEnabled
                    ? 'System cursor · Tap to click'
                    : 'Drag to move · Tap to click'}
                </span>
                <small>Two fingers to scroll or right-click</small>
              </div>
            </div>
          )}
        </section>

        <section className="remote-media" aria-label="Playback and screen controls">
          <button onClick={() => sendKey('back')} disabled={!available} aria-label="Back">
            <Undo2 size="var(--icon-large)" />
          </button>
          <button onClick={() => sendKey('seek_back')} disabled={!available} aria-label="Skip back">
            <SkipBack size="var(--icon-large)" />
          </button>
          <button
            className="play"
            onClick={() => sendKey('play_pause')}
            disabled={!available}
            aria-label="Play or pause"
          >
            {player?.state === 'Playing' ? (
              <Pause size="var(--icon-large)" fill="currentColor" />
            ) : (
              <Play size="var(--icon-medium)" fill="currentColor" />
            )}
          </button>
          <button onClick={() => sendKey('seek_fwd')} disabled={!available} aria-label="Skip forward">
            <SkipForward size="var(--icon-large)" />
          </button>
          <button
            onClick={() => sendKey('fullscreen')}
            disabled={!available}
            aria-label={
              desktop
                ? 'Desktop fullscreen'
                : player
                  ? player.full
                    ? 'Minimize player'
                    : 'Expand player'
                  : 'TV fullscreen'
            }
            aria-pressed={desktop ? undefined : Boolean(player ? player.full : status?.tvFullscreen)}
          >
            <Maximize size="var(--icon-medium)" />
          </button>
        </section>

        <section className="remote-volume" aria-label="System audio">
          <button
            onClick={() => audio('volume', { delta: -5 })}
            disabled={!connected || status?.volume == null}
            aria-label="Volume down"
          >
            <Minus size="var(--icon-large)" />
          </button>
          <button
            onClick={() => audio('mute', {})}
            disabled={!connected || status?.volume == null}
            aria-label={
              status?.muted
                ? 'Volume, unmute'
                : (status?.volume == null ? '—' : status.volume + '%') + ' Volume, mute'
            }
            aria-pressed={Boolean(status?.muted)}
          >
            {status?.muted ? (
              <VolumeX size="var(--icon-medium)" />
            ) : (
              <strong>{status?.volume == null ? '—' : `${status.volume}%`}</strong>
            )}
            <small>
              <Volume2 size="var(--icon-small)" />
              Volume
            </small>
          </button>
          <button
            onClick={() => audio('volume', { delta: 5 })}
            disabled={!connected || status?.volume == null}
            aria-label="Volume up"
          >
            <Plus size="var(--icon-large)" />
          </button>
        </section>

        {notice && !panel && (
          <div className="remote-toast" role="status">
            {notice}
          </div>
        )}
      </div>

      {panel && (
        <Dialog className={'remote-sheet ' + panel} label="remote-panel-heading" onClose={closePanel}>
          {panel !== 'keyboard' && (
            <header>
              <h2 id="remote-panel-heading">
                {
                  {
                    browse: 'Browse on phone',
                    apps: 'Open on TV',
                    power: 'Remote settings',
                  }[panel]
                }
              </h2>
              <button className="remote-icon" aria-label="Close" onClick={() => setPanel(null)}>
                <X size="var(--icon-medium)" />
              </button>
            </header>
          )}
          {notice && panel !== 'keyboard' && (
            <p className="remote-panel-notice" role="status">
              {notice}
            </p>
          )}
          {panel === 'browse' && (
            <>
              <SectionBar current={section} onSelect={setSection} />
              <Discover
                compact
                catalog={catalog}
                section={section}
                go={setSection}
                apps={apps}
                request={request}
                changeApps={changeApps}
                play={(a, list, i) =>
                  media('play', { id: a.id, ids: list.slice(i, i + 50).map((b) => b.id) })
                }
                queue={(a) => media('queue', { id: a.id })}
                open={(a) => launch({ url: a.url }, a.name)}
              />
            </>
          )}
          {panel === 'apps' && (
            <>
              <form
                className="remote-link"
                onSubmit={(event) => {
                  event.preventDefault();
                  const target = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
                  launch({ url: target }, 'Link opened on TV');
                }}
              >
                <Link size="var(--icon-medium)" />
                <input
                  aria-label="Website address"
                  placeholder="Paste a website link"
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  inputMode="url"
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck="false"
                  required
                />
                <button className="remote-primary" disabled={pendingLaunch || connection !== 'online'}>
                  Open
                </button>
              </form>
              <div className="remote-app-list">
                {apps.map((app) => (
                  <button
                    key={app.id}
                    disabled={pendingLaunch || connection !== 'online'}
                    onClick={() => launch({ url: app.url }, app.name)}
                  >
                    <span>
                      <BrandIcon id={app.id} name={app.name} fallback={app.mark} />
                    </span>
                    {app.name}
                    <ChevronRight size="var(--icon-small)" />
                  </button>
                ))}
              </div>
            </>
          )}
          {panel === 'keyboard' && (
            <LiveKeyboard
              ref={keyboard}
              key={desktop ? 'laptop' : 'tv'}
              canDesktop={canDesktop}
              onTarget={selectTarget}
              close={closePanel}
              connected={connection === 'online'}
              home={!desktop && status?.currentApp === 'TV Home'}
              initialField={desktop ? null : status?.field}
              desktop={desktop}
              request={request}
              online={available}
            />
          )}
          {panel === 'power' && (
            <div className="remote-power">
              {document.fullscreenEnabled && (
                <button
                  className="expand-remote"
                  aria-label="Toggle remote fullscreen"
                  onClick={async () => {
                    try {
                      if (document.fullscreenElement) await document.exitFullscreen();
                      else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
                    } catch {
                      notify('Open from your Home Screen for fullscreen');
                    }
                  }}
                >
                  <Expand size="var(--icon-medium)" /> Toggle remote fullscreen
                </button>
              )}

              {['Google', 'Spotify'].map((name) => (
                <button
                  key={name}
                  disabled={!connected || status?.signingIn}
                  onClick={async () => {
                    if (await command('sign-in', { provider: name.toLowerCase() })) {
                      setPanel(null);
                      refreshStatus();
                    }
                  }}
                >
                  <UserRound size="var(--icon-medium)" />
                  {name} sign-in
                </button>
              ))}
              <button
                onClick={() => {
                  refreshStatus();
                  refreshApps();
                  notify('Checking connection…');
                }}
              >
                <RotateCw size="var(--icon-medium)" />
                Reconnect
              </button>
              {status?.tvOpen && (
                <button
                  disabled={!connected}
                  onClick={() => {
                    sendKey('close');
                    setPanel(null);
                  }}
                >
                  <X size="var(--icon-medium)" />
                  Close TV window
                </button>
              )}
              {status?.bluetoothName && (
                <button
                  className="remote-bluetooth"
                  disabled={!connected}
                  onClick={() =>
                    audio('bluetooth', {
                      action: status.bluetoothConnected ? 'disconnect' : 'connect',
                    })
                  }
                >
                  <Bluetooth size="var(--icon-medium)" /> {status.bluetoothName}
                  <span>{status.bluetoothConnected ? 'Connected' : 'Connect'}</span>
                </button>
              )}
              {status?.powerEnabled &&
                [
                  ['sleep', 'Sleep', Moon],
                  ['reboot', 'Restart', RotateCw],
                  ['shutdown', 'Shut down', Power],
                ].map(([action, label, Icon]) => (
                  <button
                    key={action}
                    disabled={!connected}
                    onClick={async () => {
                      if (!window.confirm(`${label} the TV host?`)) return;
                      if (await command('power', { action })) setPanel(null);
                    }}
                  >
                    <Icon size="var(--icon-medium)" /> {label}
                  </button>
                ))}
            </div>
          )}
        </Dialog>
      )}
    </main>
  );
}

function SectionBar({ current, onSelect }) {
  return (
    <nav className="phone-sections" aria-label="Browse">
      {sections.map((name) => (
        <button
          key={name}
          aria-label={name === 'Home' ? 'Search' : name}
          aria-pressed={current === undefined ? undefined : name === current}
          onClick={() => onSelect(name)}
        >
          <SectionIcon name={name} />
          <span>{name === 'Home' ? 'Search' : name}</span>
        </button>
      ))}
    </nav>
  );
}

// Repeat only directions. Never build up input when the connection is slow.
function PadKey({ direction, disabled, send, children }) {
  const held = useRef(null);
  const repeated = useRef(false);
  function stop() {
    clearTimeout(held.current?.timer);
    held.current = null;
  }
  useEffect(() => {
    if (disabled) stop();
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', stop);
      window.removeEventListener('blur', stop);
    };
  }, [disabled]);
  function start(event) {
    repeated.current = false;
    if (direction === 'enter' || event.button !== 0 || !event.isPrimary || disabled) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const press = {};
    held.current = press;
    async function repeat() {
      if (held.current !== press) return;
      repeated.current = true;
      const ok = await send(direction);
      if (ok && held.current === press) press.timer = setTimeout(repeat, 125);
    }
    press.timer = setTimeout(repeat, 390);
  }
  return (
    <button
      className={direction}
      aria-label={direction === 'enter' ? 'OK, select' : direction}
      disabled={disabled}
      onPointerDown={start}
      onPointerCancel={stop}
      onPointerUp={stop}
      onLostPointerCapture={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        if (!repeated.current || e.detail === 0) send(direction);
        repeated.current = false;
      }}
    >
      {children}
    </button>
  );
}
