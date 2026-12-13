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
  CornerDownLeft,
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
  const [key, setKey] = useState(initialKey);
  const [pairInput, setPairInput] = useState('');
  const [connection, setConnection] = useState('checking');
  const [pairError, setPairError] = useState('');
  const [apps, setApps] = useState([]);
  const [status, setStatus] = useState(null);
  const [panel, setPanel] = useState(null);
  const [desktop, setDesktop] = useState(false);
  function targetDesktop(enabled) {
    gesture.current = null;
    movement.current = { dx: 0, dy: 0, sending: false };
    setPadActive(false);
    setDesktop(enabled);
  }
  const [mode, setMode] = useState('navigation');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [padActive, setPadActive] = useState(false);
  const [pendingLaunch, setPendingLaunch] = useState(false);
  const noticeTimer = useRef(null);
  const gesture = useRef(null);
  const movement = useRef({ dx: 0, dy: 0, sending: false });
  const liveText = useRef('');
  const liveQueue = useRef(Promise.resolve());
  const composing = useRef(false);
  const volumeQueue = useRef(Promise.resolve());

  useEffect(() => {
    document.title = 'TV Remote';
    function consumePairLink() {
      const credential = new URLSearchParams(location.hash.slice(1)).get('key');
      if (!credential) return;
      setKey(credential);
      history.replaceState(null, '', location.pathname + location.search);
    }
    consumePairLink();
    window.addEventListener('hashchange', consumePairLink);
    return () => {
      window.removeEventListener('hashchange', consumePairLink);
      clearTimeout(noticeTimer.current);
    };
  }, []);

  const notify = useCallback((message) => {
    clearTimeout(noticeTimer.current);
    setNotice(message);
    noticeTimer.current = setTimeout(() => setNotice(''), 2800);
  }, []);

  const request = useCallback(
    async (path, body, credential = key) => {
      const headers = credential ? { Authorization: `Bearer ${credential}` } : {};
      const options = { headers, cache: 'no-store' };
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        Object.assign(options, { method: 'POST', body: JSON.stringify(body) });
      }
      const response = await fetch(`/api/${path}`, options);
      if (response.status === 401) setConnection('pair');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'TV command failed');
      return data;
    },
    [key],
  );

  const refreshStatus = useCallback(async () => {
    try {
      const data = await request('status');
      setStatus(data);
      setConnection('online');
      if (key) localStorage.setItem(KEY_STORAGE, key);
    } catch {
      setConnection((value) => (value === 'pair' ? value : 'offline'));
    }
  }, [key, request]);

  const refreshApps = useCallback(async () => {
    try {
      const data = await request('apps');
      setApps(data.apps);
    } catch {
      // Keep the last app list while the host reconnects.
    }
  }, [request]);

  useEffect(() => {
    refreshStatus();
    refreshApps();
    const statusInterval = setInterval(refreshStatus, 2500);
    const appsInterval = setInterval(refreshApps, 10000);
    return () => {
      clearInterval(statusInterval);
      clearInterval(appsInterval);
    };
  }, [refreshStatus, refreshApps]);

  async function pair(event) {
    event.preventDefault();
    setPairError('');
    const credential = pairInput.trim();
    try {
      const data = await request('status', undefined, credential);
      localStorage.setItem(KEY_STORAGE, credential);
      setKey(credential);
      setStatus(data);
      setConnection('online');
      setPairInput('');
    } catch {
      setPairError('Pairing failed. Check the key and your network connection.');
    }
  }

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
    const result = await command('player', { action, value });
    if (result) {
      if (action === 'play') setPanel(null);
      if (desktop && ['home', 'play'].includes(action)) targetDesktop(false);
      if (action === 'queue') notify('Added to queue');
      refreshStatus();
    }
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
    volumeQueue.current = volumeQueue.current.then(async () => {
      const data = await command(path, body, { quiet: true });
      if (data) setStatus(data);
      else notify('Could not change audio');
    });
  }

  async function flushMove() {
    const buffer = movement.current;
    if (buffer.sending || Math.hypot(buffer.dx, buffer.dy) < 1) return;
    const dx = Math.max(-250, Math.min(250, Math.round(buffer.dx)));
    const dy = Math.max(-250, Math.min(250, Math.round(buffer.dy)));
    buffer.dx -= dx;
    buffer.dy -= dy;
    buffer.sending = true;
    await command('input/move', { dx, dy }, { quiet: true });
    if (movement.current !== buffer) return;
    buffer.sending = false;
    if (Math.abs(buffer.dx) >= 1 || Math.abs(buffer.dy) >= 1) flushMove();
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
        command('input/scroll', { dy: Math.round(-sample.scroll / 18) }, { quiet: true });
        sample.scroll = 0;
      }
      return;
    }
    if (!sample.moved) return;
    const speed = Math.min(2.8, 1.5 + Math.hypot(dx, dy) * 0.05);
    movement.current.dx += dx * speed;
    movement.current.dy += dy * speed;
    flushMove();
  }

  function touchEnd(event) {
    if (event.touches.length) return;
    const sample = gesture.current;
    gesture.current = null;
    setPadActive(false);
    if (sample && !sample.moved && Date.now() - sample.started < 320) {
      command('input/click', { button: sample.fingers > 1 ? 'right' : 'left' });
    }
  }

  function queueLive(path, body) {
    liveQueue.current = liveQueue.current.then(async () => {
      if (!(await command(path, body, { quiet: true })) && !desktop)
        notify('Keyboard command could not reach the TV');
    });
  }

  function sendLiveText(value) {
    const before = Array.from(liveText.current);
    const after = Array.from(value);
    let prefix = 0;
    while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix++;
    for (let index = prefix; index < before.length; index++)
      queueLive('input/key', { key: 'backspace' });
    if (prefix < after.length) queueLive('input/type', { text: after.slice(prefix).join('') });
    liveText.current = value;
  }

  function submitText(event) {
    event.preventDefault();
    if (composing.current) return;
    queueLive('input/key', { key: 'enter' });
    liveText.current = '';
    setText('');
    notify('Enter sent');
  }

  const available = connection === 'online' && (desktop || status?.tvOpen);
  const pointerAvailable =
    connection === 'online' && (status?.desktopEnabled ? Boolean(key) : status?.tvOpen);
  const connectionText = {
    online: desktop ? 'Desktop keys' : status?.tvOpen ? 'Connected' : 'TV window closed',
    checking: 'Connecting…',
    offline: 'Reconnecting…',
  };

  if (connection === 'pair') {
    return (
      <main className="remote-stage">
        <form className="remote-pair" onSubmit={pair}>
          <div className="remote-mark">
            <Tv size="var(--icon-large)" />
          </div>
          <h1>Pair your TV remote</h1>
          <p>
            Open Phone remote on TV Home and enter the pairing key, or scan the QR code with your camera.
          </p>
          <label htmlFor="pair-key">Pairing key</label>
          <input
            id="pair-key"
            value={pairInput}
            onChange={(event) => setPairInput(event.target.value)}
            type="password"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck="false"
            required
          />
          {pairError && (
            <p role="alert" className="remote-error">
              {pairError}
            </p>
          )}
          <button type="submit" className="remote-primary">
            Pair remote <ChevronRight size="var(--icon-medium)" />
          </button>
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
            <Tv size="var(--icon-medium)" />
          </span>
          <div>
            <h1>TV Remote</h1>
            <p className="remote-connection" data-connected={connection === 'online'}>
              <span aria-hidden="true" />
              {connectionText[connection]}
            </p>
          </div>
          {status?.desktopEnabled && key && (
            <button
              className="target-switch"
              aria-pressed={desktop}
              onClick={() => {
                buzz();
                targetDesktop(!desktop);
              }}
            >
              <Monitor size="var(--icon-small)" /> PC keys
            </button>
          )}
          {status?.powerEnabled && (
            <button
              className="remote-icon power"
              onClick={() => setPanel('power')}
              aria-label="Power options"
            >
              <Power size="var(--icon-medium)" />
            </button>
          )}
        </header>

        {desktop ? (
          <section className="remote-now" aria-live="polite">
            <span>Keyboard and D-pad</span>
            <strong>Keys follow focus</strong>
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
                type="range"
                min="0"
                max={player.duration}
                value={player.time}
                onChange={(e) => media('seek', Number(e.target.value))}
              />
            )}
            {player.kind === 'Music' && (
              <>
                <button aria-pressed={player.shuffle} onClick={() => media('shuffle')}>
                  <Shuffle size="var(--icon-small)" />
                  Shuffle
                </button>
                <button aria-pressed={player.repeat} onClick={() => media('repeat')}>
                  <Repeat size="var(--icon-small)" />
                  Repeat
                </button>
              </>
            )}
            {player.state === 'Unavailable' && <button onClick={() => media('retry')}>Retry</button>}
            <button onClick={() => media('stop')}>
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
              liveText.current = '';
              setText('');
              setPanel('keyboard');
            }}
            disabled={!available}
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
                <button
                  key={direction}
                  className={direction}
                  aria-label={direction === 'enter' ? 'Select' : direction}
                  disabled={!available}
                  onClick={() => sendKey(direction)}
                >
                  {direction !== 'enter' && <Icon size="var(--icon-display)" />}
                  {direction === 'enter' && <span>OK</span>}
                </button>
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
                  movement.current.dx += event.movementX * 2;
                  movement.current.dy += event.movementY * 2;
                  flushMove();
                }}
                onPointerUp={(event) => {
                  if (event.pointerType === 'touch' || !gesture.current) return;
                  if (!gesture.current.moved) command('input/click', { button: 'left' });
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
            aria-label={desktop ? 'Desktop fullscreen' : 'TV fullscreen'}
            aria-pressed={desktop ? undefined : Boolean(status?.tvFullscreen)}
          >
            <Maximize size="var(--icon-medium)" />
          </button>
        </section>

        <section className="remote-volume" aria-label="System audio">
          <button
            onClick={() => audio('volume', { delta: -5 })}
            disabled={status?.volume == null}
            aria-label="Volume down"
          >
            <Minus size="var(--icon-large)" />
          </button>
          <button
            onClick={() => audio('mute', {})}
            disabled={status?.volume == null}
            aria-label={status?.muted ? 'Unmute' : 'Mute'}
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
            disabled={status?.volume == null}
            aria-label="Volume up"
          >
            <Plus size="var(--icon-large)" />
          </button>
        </section>

        {status?.bluetoothName && (
          <button
            className="remote-bluetooth"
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
        {notice && !panel && (
          <div className="remote-toast" role="status">
            {notice}
          </div>
        )}
      </div>

      {panel && (
        <Dialog
          className={'remote-sheet ' + (panel === 'browse' ? 'browse' : '')}
          label="remote-panel-heading"
          onClose={() => setPanel(null)}
        >
          <header>
            <h2 id="remote-panel-heading">
              {
                {
                  browse: 'Browse on phone',
                  apps: 'Open on TV',
                  keyboard: desktop ? 'Desktop keyboard' : 'TV keyboard',
                  power: 'Power options',
                }[panel]
              }
            </h2>
            <button className="remote-icon" aria-label="Close" onClick={() => setPanel(null)}>
              <X size="var(--icon-medium)" />
            </button>
          </header>
          {notice && (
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
                changeApps={setApps}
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
            <>
              <p>
                {desktop
                  ? 'Type into the focused desktop window using the US keyboard layout.'
                  : 'Choose a text field on the TV, then type here.'}
              </p>
              <form className="remote-link" onSubmit={submitText}>
                <input
                  aria-label={desktop ? 'Type on desktop' : 'Type on TV'}
                  placeholder={desktop ? 'Type on desktop…' : 'Type on TV…'}
                  value={text}
                  maxLength={500}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  enterKeyHint="go"
                  onChange={(event) => {
                    const value = event.target.value;
                    setText(value);
                    if (!composing.current) sendLiveText(value);
                  }}
                  onCompositionStart={() => {
                    composing.current = true;
                  }}
                  onCompositionEnd={(event) => {
                    composing.current = false;
                    sendLiveText(event.currentTarget.value);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Backspace' && !text && !composing.current) {
                      event.preventDefault();
                      queueLive('input/key', { key: 'backspace' });
                    }
                  }}
                />
                <button className="remote-primary" aria-label="Send Enter">
                  <CornerDownLeft size="var(--icon-medium)" />
                </button>
              </form>
              <div className="remote-key-tools">
                {[
                  ['tab', 'Tab'],
                  ['esc', 'Escape'],
                  ['backspace', 'Delete'],
                  ['close', 'Close TV window'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    onClick={() => {
                      sendKey(value);
                      if (value === 'close') setPanel(null);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
          {panel === 'power' && (
            <div className="remote-power">
              {[
                ['sleep', 'Sleep', Moon],
                ['reboot', 'Restart', RotateCw],
                ['shutdown', 'Shut down', Power],
              ].map(([action, label, Icon]) => (
                <button
                  key={action}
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
          aria-pressed={current === undefined ? undefined : name === current}
          onClick={() => onSelect(name)}
        >
          <SectionIcon name={name} />
          {name === 'Home' ? 'Search' : name}
        </button>
      ))}
    </nav>
  );
}
