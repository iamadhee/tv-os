import React, { useState, useEffect } from 'react';
import { Check, ChevronRight, Plus, X, Play, SlidersHorizontal } from 'lucide-react';
import { providers } from './recommend.js';
import Dialog from './Dialog.jsx';
import BrandIcon from './BrandIcon.jsx';

export function Service({ id }) {
  return (
    <span className="service">
      <BrandIcon id={id} />
      {providers[id]}
    </span>
  );
}

export function Artwork({ item, large = false }) {
  const [failed, setFailed] = useState(false);
  const src = (large && item.backdrop) || item.image;
  return (
    <span className={'cinema-art' + (item.poster ? ' portrait-art' : '')}>
      {failed ? (
        <strong aria-hidden="true">{item.name}</strong>
      ) : (
        <img
          src={src}
          loading={large ? 'eager' : 'lazy'}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}

export function Shelf({ title, items, onSelect }) {
  const [count, setCount] = useState(12);
  if (!items.length) return null;
  const market =
    title === 'Trending in India' ? 'India' : title === 'Trending globally' ? 'Global' : null;
  return (
    <section className="shelf cinema-shelf" aria-label={title}>
      <h2>{title}</h2>
      <div className="rail">
        {items.slice(0, count).map((item) => {
          const chart = item.charts.find((c) => c.market === market);
          return (
            <button
              key={item.id}
              className="title-card"
              onClick={() => onSelect(item)}
              aria-haspopup="dialog"
            >
              <Artwork item={item} />
              <span className="title-label">{item.name}</span>
              <span className="title-meta">
                <BrandIcon id={item.service} />
                {providers[item.service]}
                {chart ? ' · #' + chart.rank : ' · ' + item.kind}
              </span>
            </button>
          );
        })}
        {items.length > count && (
          <button
            className="title-card load-titles"
            onClick={(e) => {
              const button = e.currentTarget;
              const rail = button.parentElement;
              setCount(count + 12);
              requestAnimationFrame(() => rail.children[count]?.focus());
            }}
          >
            More {title.toLowerCase()} <ChevronRight size="var(--icon-medium)" />
          </button>
        )}
      </div>
    </section>
  );
}

export function CinemaPanel({ panel, close, selection, toggle, watch }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const services = panel === 'services';
  const saved = selection.saved.has(panel.id);
  async function run(fn) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch {
      setError('Could not update the TV. Check the connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const button = document.querySelector('.cinema-panel .primary-cta');
    button?.focus({ preventScroll: true });
  }, []);
  return (
    <Dialog className="cinema-panel" label="cinema-heading" onClose={close}>
      <button aria-label="Close" className="remote-icon cinema-close" onClick={close}>
        <X size="var(--icon-medium)" />
      </button>
      {!services && <Artwork item={panel} large />}
      <div className="cinema-info">
        {services ? (
          <>
            <h2 id="cinema-heading">Your services</h2>
            <p>
              Choose which services appear on Home. Leave all unchecked to show every service. Search
              always includes all titles.
            </p>
            <div className="service-list">
              {Object.keys(providers).map((id) => {
                const pressed = selection.services.includes(id);
                return (
                  <button
                    key={id}
                    aria-pressed={pressed}
                    aria-disabled={busy}
                    onClick={() => run(() => toggle('provider-' + id))}
                  >
                    <Service id={id} />
                    {pressed ? <Check size="var(--icon-medium)" /> : <Plus size="var(--icon-medium)" />}
                  </button>
                );
              })}
            </div>
            <button className="primary-cta" onClick={close}>
              Done
            </button>
          </>
        ) : (
          <>
            <Service id={panel.service} />
            <h2 id="cinema-heading">{panel.name}</h2>
            <p>
              {[
                panel.kind,
                panel.year,
                panel.genre,
                ...panel.charts.map((c) =>
                  [c.market, '#' + c.rank, c.week && 'week ending ' + c.week].filter(Boolean).join(' '),
                ),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            {panel.description && <p>{panel.description}</p>}
            <div className="cinema-actions">
              <button
                aria-disabled={busy}
                className="primary-cta"
                onClick={() => run(() => watch(panel))}
              >
                <Play size="var(--icon-medium)" fill="currentColor" />
                Open in {providers[panel.service]}
              </button>
              <button
                className="save-title"
                aria-pressed={saved}
                aria-disabled={busy}
                onClick={() => run(() => toggle(panel.id))}
              >
                {saved ? <Check size="var(--icon-medium)" /> : <Plus size="var(--icon-medium)" />}
                {saved ? 'Saved' : 'My list'}
              </button>
            </div>
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}

export function ServiceFilter({ selection, onClick }) {
  return (
    <button
      className="picker service-filter"
      aria-haspopup="dialog"
      title="Your services"
      onClick={onClick}
    >
      <SlidersHorizontal size="var(--icon-small)" />
      {selection.services.length ? 'My services (' + selection.services.length + ')' : 'All services'}
    </button>
  );
}
