import { Service } from './Cinema.jsx';
import { providers } from './recommend.js';
import React, { useState, useRef, useEffect } from 'react';
import {
  Info,
  Pause,
  ChevronLeft,
  ChevronRight,
  Play,
  Radio,
  AudioLines,
  SatelliteDish,
} from 'lucide-react';

const features = [
  {
    section: 'Live TV',
    title: 'Live around the world',
    photo: 'fjord',
    icon: SatelliteDish,
    description: 'Explore global news, sports and entertainment.',
    label: 'Browse live TV',
  },
  {
    section: 'Music',
    title: 'Trending on Audius',
    photo: 'concert',
    icon: AudioLines,
    description: 'Discover new releases from independent artists.',
    label: 'Explore music',
  },
  {
    section: 'Radio',
    title: 'On the air',
    photo: 'radio',
    icon: Radio,
    description: 'Tune in to stations from around the world.',
    label: 'Find a station',
  },
];

export default function Spotlight({ go, titles, onSelect, watch }) {
  const [index, select] = useState(0);
  const [paused, pause] = useState(false);
  const [reduced, reduce] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [hover, hovering] = useState(false);
  const [focused, focusing] = useState(false);
  const root = useRef(null);
  const cinema = !!titles.length;
  const list = cinema ? titles : features;
  const pos = index % list.length;
  const item = list[pos];
  const Icon = item.icon;
  const change = (i) => {
    pause(true);
    select((i + list.length) % list.length);
  };
  useEffect(() => {
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => reduce(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const moving = cinema && !paused && !hover && !focused && !reduced && list.length > 1;
  useEffect(() => {
    if (!moving) return;
    const interval = Number(getComputedStyle(root.current).getPropertyValue('--cinema-interval-ms'));
    if (!Number.isFinite(interval) || interval < 5000) return;
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        !document.querySelector('dialog[open], .player') &&
        root.current?.getBoundingClientRect().top >= 0
      )
        select((i) => (i + 1) % list.length);
    }, interval);
    return () => clearInterval(timer);
  }, [moving, list.length]);
  return (
    <section
      ref={root}
      className={'spotlight' + (cinema ? ' cinema-hero' : '')}
      aria-label="Featured"
      aria-roledescription="carousel"
      onMouseEnter={() => hovering(true)}
      onMouseLeave={() => hovering(false)}
      onFocus={() => focusing(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) focusing(false);
      }}
    >
      {list.map((t, i) => (
        <div className="scene" key={t.id || t.photo} aria-hidden="true" data-current={i === pos}>
          {(i === pos ||
            i === (pos + 1) % list.length ||
            i === (pos + list.length - 1) % list.length) && (
            <img
              className={t.poster ? 'poster-scene' : ''}
              src={cinema ? t.backdrop || t.image : '/tv-' + t.photo + '.webp'}
              alt=""
              referrerPolicy="no-referrer"
              fetchpriority={i === pos ? 'high' : 'low'}
              onError={(e) => {
                e.currentTarget.hidden = true;
              }}
            />
          )}
        </div>
      ))}
      <div className="feature-copy" key={item.id || item.section} aria-live={moving ? 'off' : 'polite'}>
        {cinema ? (
          <span>
            <Service id={item.service} />
            {[item.kind, item.year, item.genre].filter(Boolean).join(' · ')}
          </span>
        ) : (
          <span>
            <Icon size="var(--icon-large)" />
            {item.section}
          </span>
        )}
        <h1 className={item.name?.length > 18 ? 'long-title' : undefined}>{item.name || item.title}</h1>
        <p>
          {item.description ||
            [item.fresh ? 'New release' : 'Featured', providers[item.service]].join(' on ')}
        </p>
      </div>
      <div className="cinema-actions">
        <button className="primary-cta" onClick={() => (cinema ? watch(item) : go(item.section))}>
          <Play size="var(--icon-medium)" fill="currentColor" />
          {cinema ? 'Open in ' + providers[item.service] : item.label}
        </button>
        {cinema && (
          <button className="details" onClick={() => onSelect(item)}>
            <Info size="var(--icon-medium)" />
            Details
          </button>
        )}
      </div>
      {list.length > 1 && (
        <div className="feature-picker">
          {cinema && !reduced && (
            <button
              aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play size="var(--icon-small)" /> : <Pause size="var(--icon-small)" />}
            </button>
          )}
          <button aria-label="Previous feature" onClick={() => change(pos - 1)}>
            <ChevronLeft />
          </button>
          {list.map((t, i) => (
            <button
              key={t.id || t.section}
              aria-label={'Feature ' + (t.name || t.section)}
              aria-pressed={pos === i}
              onClick={() => change(i)}
            >
              <span />
            </button>
          ))}
          <button aria-label="Next feature" onClick={() => change(pos + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  );
}
