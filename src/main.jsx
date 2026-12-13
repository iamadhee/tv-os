import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import RemoteApp from './RemoteApp.jsx';
import '@fontsource-variable/google-sans-flex';
import './design/tokens.css';
import './styles.css';
import './remote.css';
import './media.css';
import './surface.css';
import './design/picker.css';
import './design/interactions.css';
import './design/cinema.css';
import './design/keyboard.css';

const isRemote = window.location.pathname.startsWith('/remote');

if ('serviceWorker' in navigator && isRemote) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>{isRemote ? <RemoteApp /> : <App />}</React.StrictMode>,
);
