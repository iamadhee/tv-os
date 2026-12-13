import React from 'react';
import { STORE } from './apps.js';

export default function BrandIcon({ id, url, fallback = 'TV' }) {
  const app = STORE.find((entry) => entry.id === id || entry.url === url);
  if (app)
    return (
      <img
        className="brand-icon"
        src={'/apps/' + app.id + (app.id === 'archive' ? '.png' : '.jpg')}
        alt=""
        draggable={false}
      />
    );
  return (
    <span className="tile-mark-fallback" aria-hidden="true">
      {fallback}
    </span>
  );
}
