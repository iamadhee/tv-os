import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, Play, Radio, AudioLines, SatelliteDish } from 'lucide-react';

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

export default function Spotlight({ go }) {
  const [index, select] = useState(0);
  const item = features[index];
  const Icon = item.icon;
  function move(step) {
    select((old) => (old + step + features.length) % features.length);
  }
  return (
    <section className="spotlight" aria-label="Featured">
      {features.map((f, i) => (
        <div
          className="scene"
          key={f.photo}
          aria-hidden="true"
          data-current={index === i}
          style={{ backgroundImage: 'url(/tv-' + f.photo + '.webp)' }}
        />
      ))}
      <div className="feature-copy" key={item.section} aria-live="polite">
        <span>
          <Icon size="var(--icon-large)" />
          {item.section}
        </span>
        <h1>{item.title}</h1>
        <p>{item.description}</p>
      </div>
      <button className="primary-cta" onClick={() => go(item.section)}>
        <Play size="var(--icon-medium)" fill="currentColor" />
        {item.label}
      </button>
      <div className="feature-picker">
        <button aria-label="Previous feature" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        {features.map((f, i) => (
          <button
            key={f.section}
            aria-label={'Feature ' + f.section}
            aria-pressed={index === i}
            onClick={() => select(i)}
          >
            <span />
          </button>
        ))}
        <button aria-label="Next feature" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}
