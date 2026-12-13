import Picker from './design/Picker.jsx';
import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  X,
  Shuffle,
  Repeat,
  ListMusic,
} from 'lucide-react';
import { Art, subtitle } from './Discover.jsx';

export default function Player({ session, setSession, request, refresh, control }) {
  const { list, index, full } = session;
  const item = list[index];
  const video = useRef();
  const playButton = useRef();
  React.useLayoutEffect(() => {
    if (full) playButton.current?.focus({ preventScroll: true });
  }, [full]);
  const [state, setState] = useState('Connecting');
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [retry, setRetry] = useState(0);
  const shuffle = Boolean(session.shuffle);
  const repeat = Boolean(session.repeat);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let timer;
    function reveal() {
      setHidden(false);
      clearTimeout(timer);
      if (full && state === 'Playing' && ['Live TV', 'Local'].includes(item.kind))
        timer = setTimeout(() => setHidden(true), 4200);
    }
    reveal();
    const events = ['pointermove', 'keydown', 'click'];
    events.forEach((key) => window.addEventListener(key, reveal));
    return () => {
      clearTimeout(timer);
      events.forEach((key) => window.removeEventListener(key, reveal));
    };
  }, [full, state, item.kind]);
  const [show, setShow] = useState(false);
  const [tracks, setTracks] = useState([]);
  const [outputs, setOutputs] = useState([]);
  const hls = useRef();
  const live = ['Live TV', 'Radio'].includes(item.kind);
  function step(n) {
    const next = shuffle
      ? Math.floor(Math.random() * list.length)
      : (index + n + list.length) % list.length;
    if (next === index) setRetry((v) => v + 1);
    setSession({ ...session, index: next });
  }
  function action(key, value) {
    const el = video.current;
    if (key === 'status')
      return {
        name: item.name,
        kind: item.kind,
        state,
        time,
        duration,
        image: item.image,
        subtitle: subtitle(item),
        full,
        repeat,
        shuffle,
      };
    if (key === 'next') step(1);
    else if (key === 'previous') step(-1);
    else if (key === 'toggle') el.paused ? el.play().catch(() => setState('Unavailable')) : el.pause();
    else if (key === 'retry') setRetry((v) => v + 1);
    else if (key === 'stop') setSession(null);
    else if (key === 'home') {
      setShow(false);
      if (full) setSession({ ...session, full: false });
    } else if (key === 'expand') setSession({ ...session, full: !full });
    else if (key === 'shuffle') setSession({ ...session, shuffle: !shuffle });
    else if (key === 'repeat') setSession({ ...session, repeat: !repeat });
    else if (key === 'seek' && !live && Number.isFinite(value))
      el.currentTime = Math.max(0, Math.min(duration, value));
    else if (key === 'back' && show) setShow(false);
    else if (key === 'back' && full) setSession({ ...session, full: false });
    else return false;
    return true;
  }
  useEffect(() => {
    control.current = action;
    return () => {
      control.current = null;
    };
  });
  useEffect(() => {
    const el = video.current;
    let cancelled = false;
    let timer;
    let attempts = 0;
    let failing = false;
    let lastSave = 0;
    setTime(0);
    setDuration(0);
    setTracks([]);
    function save(progress) {
      request('library', { id: item.id, progress })
        .then(refresh)
        .catch(() => {});
    }
    function fail() {
      if (cancelled || failing) return;
      failing = true;
      clearTimeout(timer);
      if (attempts++ === 0) {
        setState('Reconnecting');
        timer = setTimeout(start, 1000);
      } else {
        el.onerror = null;
        setState('Unavailable');
        hls.current?.destroy();
        el.removeAttribute('src');
        el.load();
      }
    }
    async function start() {
      if (cancelled) return;
      hls.current?.destroy();
      hls.current = null;
      failing = false;
      setState('Connecting');
      timer = setTimeout(fail, 16000);
      if (item.hls && !el.canPlayType('application/vnd.apple.mpegurl')) {
        const { default: Hls } = await import('hls.js');
        if (cancelled) return;
        const engine = new Hls({ maxBufferLength: 20 });
        hls.current = engine;
        engine.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) fail();
        });
        engine.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_, data) => setTracks(data.subtitleTracks));
        engine.loadSource(item.url);
        engine.attachMedia(el);
      } else {
        el.src = item.url;
      }
      el.play().catch((e) => {
        if (!cancelled && e.name === 'NotAllowedError') {
          clearTimeout(timer);
          setState('Paused');
        }
      });
    }
    el.onerror = fail;
    el.onplaying = () => {
      clearTimeout(timer);
      setState('Playing');
      save(live ? 0 : el.currentTime);
    };
    el.onpause = () => {
      if (el.readyState) {
        clearTimeout(timer);
        setState('Paused');
        if (!live && !el.ended && el.currentTime > 0) save(el.currentTime);
      }
    };
    el.onwaiting = () => {
      if (!el.paused) {
        clearTimeout(timer);
        timer = setTimeout(fail, 18000);
      }
    };
    el.ontimeupdate = () => {
      if (live) return;
      setTime(Math.floor(el.currentTime));
      if (Number.isFinite(el.duration)) setDuration(el.duration);
      if (Math.abs(el.currentTime - lastSave) > 12) {
        lastSave = el.currentTime;
        save(lastSave);
      }
    };
    if (!live)
      request('library')
        .then((rows) => {
          const position = rows.find((a) => a.id === item.id)?.progress;
          if (position && !cancelled) {
            const resume = () => {
              if (position < el.duration - 5) el.currentTime = position;
            };
            if (el.readyState) resume();
            else el.onloadedmetadata = resume;
          }
        })
        .catch(() => {});
    start();
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((devices) => setOutputs(devices.filter((d) => d.kind === 'audiooutput' && d.label)))
      .catch(() => setOutputs([]));
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (!live && el.currentTime > 0) save(el.ended ? 0 : el.currentTime);
      el.onerror =
        el.onplaying =
        el.onwaiting =
        el.onpause =
        el.ontimeupdate =
        el.onloadedmetadata =
          null;
      hls.current?.destroy();
      el.removeAttribute('src');
      el.load();
    };
  }, [item.id, retry]);
  return (
    <aside className={'player ' + (full ? 'expanded' : '')} aria-label="Now playing">
      <video
        aria-label={item.name}
        ref={video}
        playsInline
        onEnded={() => (repeat ? setRetry((v) => v + 1) : step(1))}
        onDoubleClick={() => action('expand')}
      />
      {full && ['Radio', 'Music'].includes(item.kind) && <Art item={item} />}
      <div className={hidden && !show ? 'transport idle' : 'transport'}>
        <div className="playing">
          <strong>{item.name}</strong>
          <small>
            {state} · {subtitle(item)}
          </small>
        </div>
        {state === 'Unavailable' && <button onClick={() => setRetry((v) => v + 1)}>Retry</button>}
        <button aria-label="Previous" onClick={() => step(-1)}>
          <SkipBack />
        </button>
        <button ref={playButton} aria-label="Play or pause" onClick={() => action('toggle')}>
          {state === 'Playing' ? <Pause /> : <Play />}
        </button>
        <button aria-label="Next" onClick={() => step(1)}>
          <SkipForward />
        </button>
        {!live && (
          <>
            <input
              type="range"
              aria-label="Seek"
              max={duration}
              value={time}
              onChange={(e) => action('seek', Number(e.target.value))}
            />
            <Picker
              aria-label="Speed"
              onChange={(e) => (video.current.playbackRate = Number(e.target.value))}
            >
              {[1, 1.25, 1.5, 2, 0.75].map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </Picker>
            <button aria-label="Shuffle" aria-pressed={shuffle} onClick={() => action('shuffle')}>
              <Shuffle />
            </button>
            <button aria-label="Repeat" aria-pressed={repeat} onClick={() => action('repeat')}>
              <Repeat />
            </button>
          </>
        )}
        {tracks.length > 0 && (
          <Picker
            aria-label="Subtitles"
            onChange={(e) => (hls.current.subtitleTrack = Number(e.target.value))}
          >
            <option value="-1">CC off</option>
            {tracks.map((t, i) => (
              <option key={i} value={i}>
                {t.name}
              </option>
            ))}
          </Picker>
        )}
        {outputs.length > 1 && (
          <Picker
            aria-label="Audio output"
            onChange={(e) =>
              video.current.setSinkId(e.target.value).catch(() => setState('Output unavailable'))
            }
          >
            {outputs.map((o) => (
              <option key={o.deviceId} value={o.deviceId}>
                {o.label}
              </option>
            ))}
          </Picker>
        )}
        <button aria-label="Queue" aria-expanded={show} onClick={() => setShow(!show)}>
          <ListMusic />
        </button>
        <button aria-label={full ? 'Minimize player' : 'Expand player'} onClick={() => action('expand')}>
          <Maximize />
        </button>
        <button aria-label="Stop" onClick={() => action('stop')}>
          <X />
        </button>
      </div>
      {show && (
        <div className="queue">
          {list.map((a, i) => (
            <button
              key={i}
              aria-pressed={index === i}
              onClick={() => {
                setSession({ ...session, index: i });
                setShow(false);
              }}
            >
              {a.name}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
