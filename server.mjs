import { serveSetup } from './setup.mjs';
import http from 'node:http';
import https from 'node:https';
import { createPairing } from './pairing.mjs';
import { prepareHttps } from './https.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

import { catalog, library, serveMedia } from './media.mjs';
import { DEFAULT_APPS, STORE } from './src/apps.js';
import { createDesktop } from './desktop.mjs';
import { createBrowser, supportedKeys } from './browser.mjs';
import {
  dataDir,
  host,
  port,
  homeUrl,
  remoteUrl,
  bluetoothDevice,
  bluetoothName,
  powerEnabled,
  profileDir,
  browserExecutable,
  getRemoteKey,
} from './config.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const APPS_FILE = path.join(dataDir, 'apps.json');
const tls = process.env.TV_OS_HTTPS_PORT
  ? prepareHttps(dataDir, getLocalIp().ip, port, Number(process.env.TV_OS_HTTPS_PORT))
  : null;
const pairing = createPairing();
const remoteKey = Buffer.from(getRemoteKey(Boolean(tls)));
const browser = createBrowser({ executable: browserExecutable, profileDir, homeUrl });
const desktop = process.env.TV_OS_ENABLE_DESKTOP === '1' ? createDesktop() : null;
const LOCAL_HOSTS = new Set([`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]);

function isLocal(req) {
  return (
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    LOCAL_HOSTS.has(req.headers.host) &&
    !req.headers.forwarded &&
    !req.headers['x-forwarded-for']
  );
}

function isPaired(req) {
  const match = req.headers.authorization?.match(/^Bearer (.+)$/);
  if (!match) return false;
  const supplied = Buffer.from(match[1]);
  return supplied.length === remoteKey.length && timingSafeEqual(supplied, remoteKey);
}

function webUrl(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {
    // Invalid URL.
  }
  return null;
}

function readSavedApps() {
  try {
    const parsed = JSON.parse(fs.readFileSync(APPS_FILE, 'utf8'));
    return Array.isArray(parsed) ? parsed : DEFAULT_APPS;
  } catch {
    return DEFAULT_APPS;
  }
}

function writeSavedApps(apps) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const temporary = APPS_FILE + '.tmp';
  fs.writeFileSync(temporary, JSON.stringify(apps, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temporary, APPS_FILE);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let prevCpu = readCpuTimes();
let prevNet = readNetBytes();
let prevNetAt = Date.now();

function readCpuTimes() {
  try {
    const line = fs.readFileSync('/proc/stat', 'utf8').split('\n')[0];
    const parts = line.trim().split(/\s+/).slice(1).map(Number);
    const idle = (parts[3] || 0) + (parts[4] || 0);
    const total = parts.reduce((a, b) => a + b, 0);
    return { idle, total };
  } catch {
    return { idle: 0, total: 1 };
  }
}

function getCpuPercent() {
  const cur = readCpuTimes();
  const dIdle = cur.idle - prevCpu.idle;
  const dTotal = cur.total - prevCpu.total;
  prevCpu = cur;
  if (dTotal <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - dIdle / dTotal) * 100)));
}

function readNetBytes() {
  try {
    const lines = fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2);
    let rx = 0;
    let tx = 0;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('lo:')) continue;
      const [ifacePart, statsPart] = line.split(':');
      if (!statsPart) continue;
      const stats = statsPart.trim().split(/\s+/).map(Number);
      if (
        ifacePart.trim().startsWith('wl') ||
        ifacePart.trim().startsWith('en') ||
        ifacePart.trim().startsWith('eth')
      ) {
        rx += stats[0] || 0;
        tx += stats[8] || 0;
      }
    }
    return { rx, tx };
  } catch {
    return { rx: 0, tx: 0 };
  }
}

function getNetSpeed() {
  const now = Date.now();
  const cur = readNetBytes();
  const dt = Math.max(0.2, (now - prevNetAt) / 1000);
  const rxBps = Math.max(0, Math.round((cur.rx - prevNet.rx) / dt));
  const txBps = Math.max(0, Math.round((cur.tx - prevNet.tx) / dt));
  prevNet = cur;
  prevNetAt = now;
  return { rxBps, txBps };
}

function getCpuTempC() {
  let maxTemp = null;
  try {
    const zones = fs.readdirSync('/sys/class/thermal').filter((n) => n.startsWith('thermal_zone'));
    for (const z of zones) {
      const typePath = path.join('/sys/class/thermal', z, 'type');
      const tempPath = path.join('/sys/class/thermal', z, 'temp');
      if (!fs.existsSync(tempPath)) continue;
      const t = parseInt(fs.readFileSync(tempPath, 'utf8').trim(), 10);
      if (Number.isNaN(t) || t <= 0 || t > 130000) continue;
      const type = fs.existsSync(typePath) ? fs.readFileSync(typePath, 'utf8').trim() : '';
      const c = t / 1000;
      if (type.includes('x86_pkg_temp') || type.includes('acpitz') || type.includes('TCPU')) {
        if (maxTemp === null || c > maxTemp) maxTemp = c;
      }
    }
    if (maxTemp === null) {
      for (const z of zones) {
        const tempPath = path.join('/sys/class/thermal', z, 'temp');
        const t = parseInt(fs.readFileSync(tempPath, 'utf8').trim(), 10);
        if (!Number.isNaN(t) && t > 0 && t < 130000) {
          const c = t / 1000;
          if (maxTemp === null || c > maxTemp) maxTemp = c;
        }
      }
    }
  } catch {
    // ignore
  }
  return maxTemp !== null ? Math.round(maxTemp) : null;
}

function getLocalIp() {
  // Prefer the Wi-Fi or Ethernet link over container bridges and VPN adapters.
  const interfaces = Object.entries(os.networkInterfaces());
  const physical = (name) => /^(wl|en|eth)/.test(name);
  interfaces.sort(([a], [b]) => Number(physical(b)) - Number(physical(a)));
  for (const [name, addresses] of interfaces) {
    if (/^(docker|veth|br-[a-f0-9]{12}$)/.test(name)) continue;
    const address = addresses?.find((addr) => addr.family === 'IPv4' && !addr.internal);
    if (address) return { ip: address.address, iface: name };
  }
  return { ip: 'Offline', iface: '-' };
}

function getBattery() {
  const powerSupply = '/sys/class/power_supply';
  try {
    for (const entry of fs.readdirSync(powerSupply)) {
      const read = (file) => {
        try {
          return fs.readFileSync(path.join(powerSupply, entry, file), 'utf8').trim();
        } catch {
          return '';
        }
      };
      if (read('type') !== 'Battery') continue;
      const capacity = parseInt(read('capacity'), 10);
      if (!Number.isFinite(capacity)) continue;
      return {
        battery: capacity,
        batteryStatus: read('status') || 'Unknown',
        batteryThreshold: parseInt(read('charge_control_end_threshold'), 10) || null,
      };
    }
  } catch {
    // Some hosts have no power supply telemetry.
  }
  return { battery: null, batteryStatus: 'Unknown', batteryThreshold: null };
}

async function getDiskRoot() {
  try {
    const { stdout } = await execFileAsync('df', ['-B1', '/']);
    const line = stdout.trim().split('\n')[1];
    if (!line) return null;
    const parts = line.trim().split(/\s+/);
    const total = Number(parts[1]) || 0;
    const used = Number(parts[2]) || 0;
    const avail = Number(parts[3]) || 0;
    const percent = total > 0 ? Math.round((used / total) * 100) : 0;
    return { totalBytes: total, usedBytes: used, availBytes: avail, percent };
  } catch {
    return null;
  }
}

async function getTopProcesses() {
  try {
    const { stdout } = await execFileAsync('ps', [
      '-eo',
      'pid,comm,%cpu,%mem',
      '--sort=-%cpu',
      '--no-headers',
    ]);
    return stdout
      .trim()
      .split('\n')
      .slice(0, 6)
      .map((line) => {
        const parts = line.trim().split(/\s+/);
        return {
          pid: Number(parts[0]),
          name: parts[1] || 'proc',
          cpu: parseFloat(parts[2]) || 0,
          mem: parseFloat(parts[3]) || 0,
        };
      });
  } catch {
    return [];
  }
}

async function getStatus() {
  let volume = null;
  let muted = false;
  let bluetoothConnected = false;

  try {
    const { stdout } = await execFileAsync('wpctl', ['get-volume', '@DEFAULT_AUDIO_SINK@']);
    const m = stdout.match(/Volume:\s*([0-9.]+)/);
    if (m) volume = Math.round(parseFloat(m[1]) * 100);
    muted = stdout.includes('[MUTED]');
  } catch {
    // ignore
  }

  if (bluetoothDevice) {
    try {
      const { stdout } = await execFileAsync('bluetoothctl', ['info', bluetoothDevice], {
        timeout: 1800,
      });
      bluetoothConnected = /Connected:\s*yes/i.test(stdout);
    } catch {
      // Bluetooth device is unavailable.
    }
  }

  const current = await browser.status();
  const currentApp =
    current &&
    (current.origin === homeUrl
      ? 'TV Home'
      : readSavedApps().find((app) => webUrl(app.url)?.origin === current.origin)?.name ||
        current.title);

  return {
    volume,
    muted,
    bluetoothConnected,
    bluetoothName: bluetoothDevice ? bluetoothName : null,
    powerEnabled,
    desktopEnabled: Boolean(desktop),
    field: current ? await browser.field().catch(() => null) : null,
    player: current?.player || null,
    signingIn: browser.signingIn,
    signInProvider: browser.signInProvider,
    tvOpen: Boolean(current),
    tvFullscreen: current?.fullscreen ?? false,
    currentApp: currentApp || null,
    ...getBattery(),
  };
}

async function getVitals() {
  const memTotal = os.totalmem();
  const memFree = os.freemem();
  const memUsed = Math.max(0, memTotal - memFree);
  const memPercent = Math.round((memUsed / memTotal) * 100);

  const [disk, processes, status] = await Promise.all([getDiskRoot(), getTopProcesses(), getStatus()]);

  return {
    hostname: os.hostname(),
    uptimeSec: Math.round(os.uptime()),
    cores: os.cpus().length,
    loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
    cpuPercent: getCpuPercent(),
    cpuTempC: getCpuTempC(),
    ram: {
      totalBytes: memTotal,
      usedBytes: memUsed,
      percent: memPercent,
    },
    disk,
    net: {
      ...getNetSpeed(),
      ...getLocalIp(),
    },
    processes,
    status,
    timestamp: Date.now(),
  };
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (body.length > 64 * 1024) return;
      body += chunk;
      if (body.length > 64 * 1024) reject(new Error('Body too large'));
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  const cleanPath = ['/', '/remote', '/remote/'].includes(reqPath) ? '/index.html' : reqPath;
  const filePath = path.join(DIST_DIR, path.normalize(cleanPath).replace(/^(\.\.(\/|\\|$))+/, ''));

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return sendJson(res, 404, { error: 'Page not found' });
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  if (cleanPath === '/index.html' && !reqPath.startsWith('/remote')) {
    return res.end(
      fs
        .readFileSync(filePath, 'utf8')
        .replace(/<link rel="manifest"[^>]*>/, '')
        .replaceAll('/icon-192.png', '/tv-os-192.png')
        .replace('/icon-512.png', '/tv-os-512.png')
        .replace('/tv-remote-icon.svg', '/tv-os-icon.svg'),
    );
  }
  fs.createReadStream(filePath).pipe(res);
}

async function handle(req, res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; worker-src 'self' blob:; connect-src 'self' https: http:; media-src 'self' blob: https: http:; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  );
  const route = (req.url || '/').split('?')[0];
  const local = !req.socket.encrypted && isLocal(req);
  if (serveSetup(req, res, tls, route)) return;
  if (tls && !local && !req.socket.encrypted) {
    if (req.method === 'GET' && ['/', '/remote', '/remote/'].includes(route)) {
      res.writeHead(302, { Location: '/setup#start', 'Cache-Control': 'no-store' });
      return res.end();
    }
    return sendJson(res, 403, { error: 'Use the HTTPS remote and pair again' });
  }

  try {
    if (route.startsWith('/api/')) {
      if (req.method === 'POST') {
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
          return sendJson(res, 415, { error: 'Expected JSON' });
        }
        if (
          req.headers.origin &&
          !['http://', 'https://'].some((scheme) => req.headers.origin === scheme + req.headers.host)
        ) {
          return sendJson(res, 403, { error: 'Origin does not match this TV' });
        }
      }
      if (route === '/api/pair' && req.method === 'POST') {
        const result = pairing.redeem((await readBody(req))?.code);
        if (result === 'paired') return sendJson(res, 200, { key: remoteKey.toString() });
        if (result === 'invalid')
          return sendJson(res, 400, { error: 'Check the six digits on your TV.' });
        return sendJson(res, result === 'locked' ? 429 : 410, {
          error: 'Open Phone remote on TV Home for a new code.',
        });
      }
      if (!local && !isPaired(req)) return sendJson(res, 401, { error: 'Pair your remote first' });
    }

    if (route === '/api/pairing' && req.method === 'POST') {
      if (!local || req.headers['sec-fetch-site'] === 'cross-site') {
        return sendJson(res, 403, { error: 'Open TV Home on the host' });
      }
      const { action, id } = (await readBody(req)) ?? {};
      if (action === 'close') pairing.close(id);
      if (action === 'check' || action === 'close')
        return sendJson(res, 200, { state: pairing.check(id) });
      if (action !== 'start') return sendJson(res, 400, { error: 'Invalid pairing request' });
      const ip = getLocalIp().ip;
      const url =
        (tls && host !== '127.0.0.1' ? tls.url : remoteUrl) ||
        (host === '127.0.0.1' || ip === 'Offline' ? '' : `http://${ip}:${port}/remote`);
      return sendJson(res, 200, { url, ...(url && pairing.start()), setup: tls?.setup });
    }
    if (route.startsWith('/api/catalog/') && req.method === 'GET') {
      return sendJson(res, 200, await catalog(route.split('/').pop()));
    }
    if (route.startsWith('/api/file/') && req.method === 'GET') {
      return serveMedia(req, res, route.split('/').pop());
    }
    if (route === '/api/library') {
      return sendJson(res, 200, library(req.method === 'POST' ? await readBody(req) : null));
    }
    if (route === '/api/store' && req.method === 'POST') {
      const { id, install, website, name } = await readBody(req);
      const apps = [...readSavedApps()];
      if (website && install === true && typeof website === 'string') {
        const url = webUrl(website);
        if (!url || url.protocol !== 'https:' || url.username || url.password || url.href.length > 2048)
          return sendJson(res, 400, { error: 'Use an HTTPS website without login details.' });
        const hostName = url.hostname.replace(/^www\./, '');
        const title =
          String(name || '')
            .trim()
            .slice(0, 60) || hostName;
        const known = STORE.find((a) => new URL(a.url).href === url.href);
        const entry = known || {
          id: 'site-' + randomUUID(),
          name: title,
          url: url.href,
          badge: 'Web',
          tagline: hostName,
          mark: title.slice(0, 2).toUpperCase(),
          accent: 'var(--accent-blue)',
        };
        if (!apps.some((a) => a.id === entry.id || webUrl(a.url)?.href === url.href)) {
          apps.push(entry);
          writeSavedApps(apps);
        }
        return sendJson(res, 200, { apps });
      }
      const app =
        STORE.find((item) => item.id === id) || (!install && apps.find((item) => item.id === id));
      if (!app || typeof install !== 'boolean') return sendJson(res, 400, { error: 'Unknown app' });
      const others = apps.filter(
        (a) => a.id !== id && a.url.replace(/\/$/, '') !== app.url.replace(/\/$/, ''),
      );
      if (install && apps.length === others.length) apps.push(app);
      const next = install ? apps : others;
      writeSavedApps(next);
      return sendJson(res, 200, { apps: next });
    }
    if (route === '/api/player' && req.method === 'POST') {
      const { action, value } = await readBody(req);
      if (
        ![
          'home',
          'back',
          'play',
          'queue',
          'toggle',
          'stop',
          'previous',
          'next',
          'seek',
          'expand',
          'repeat',
          'shuffle',
          'retry',
        ].includes(action)
      )
        return sendJson(res, 400, { error: 'Unknown player command' });
      if (['play', 'queue'].includes(action) && (!value?.id || (value.ids && !Array.isArray(value.ids))))
        return sendJson(res, 400, { error: 'Invalid media selection' });
      if (action === 'play' || action === 'home')
        await browser.launch(homeUrl, { finishSignIn: action === 'home' });
      for (let attempt = 0; attempt < 40; attempt++) {
        if (await browser.media(action, value)) return sendJson(res, 200, { ok: true });
        if (action !== 'play' && action !== 'home') break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      return sendJson(res, 409, { error: 'Open TV Home or refresh the catalogue and try again' });
    }
    if (route === '/api/input/field' && req.method === 'GET') {
      if (browser.signingIn) return sendJson(res, 200, null);
      if (req.url.endsWith('?desktop')) {
        if (!desktop || !isPaired(req))
          return sendJson(res, 403, { error: 'Pair with this desktop first' });
        try {
          const { stdout } = await execFileAsync(
            '/usr/bin/python3',
            [path.join(__dirname, 'desktop-field.py')],
            { timeout: 750 },
          );
          return sendJson(res, 200, JSON.parse(stdout || 'null'));
        } catch {
          return sendJson(res, 200, null);
        }
      }
      return sendJson(res, 200, await browser.field().catch(() => null));
    }
    if (route === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, await getStatus());
    }

    if (route === '/api/vitals' && req.method === 'GET') {
      return sendJson(res, 200, await getVitals());
    }

    if (route === '/api/apps' && req.method === 'GET') {
      return sendJson(res, 200, { apps: readSavedApps() });
    }

    if (route === '/api/apps' && req.method === 'POST') {
      const body = await readBody(req);
      if (
        !Array.isArray(body.apps) ||
        body.apps.length > 100 ||
        body.apps.some(
          (app) =>
            !app || typeof app.id !== 'string' || typeof app.name !== 'string' || !webUrl(app.url),
        )
      ) {
        return sendJson(res, 400, { error: 'Invalid apps array' });
      }
      writeSavedApps(body.apps);
      return sendJson(res, 200, { apps: body.apps });
    }

    if (route === '/api/power' && req.method === 'POST') {
      const body = await readBody(req);
      if (!powerEnabled) return sendJson(res, 403, { error: 'Power controls are disabled' });
      const action = String(body.action || '');
      const commands = new Map([
        ['sleep', 'suspend'],
        ['reboot', 'reboot'],
        ['shutdown', 'poweroff'],
      ]);
      const command = commands.get(action);
      if (!command) return sendJson(res, 400, { error: 'Invalid power action' });
      await execFileAsync('systemctl', ['--no-block', command], { timeout: 5000 });
      return sendJson(res, 200, { ok: true, action });
    }

    if (route === '/api/volume' && req.method === 'POST') {
      const body = await readBody(req);
      const delta = Number(body.delta);
      const val = Number.isFinite(delta)
        ? `${Math.min(20, Math.abs(Math.round(delta)))}%${delta < 0 ? '-' : '+'}`
        : `${Math.max(0, Math.min(150, Math.round(Number(body.volume) || 0)))}%`;
      await execFileAsync('wpctl', ['set-volume', '-l', '1.5', '@DEFAULT_AUDIO_SINK@', val]);
      return sendJson(res, 200, await getStatus());
    }

    if (route === '/api/mute' && req.method === 'POST') {
      await execFileAsync('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', 'toggle']);
      return sendJson(res, 200, await getStatus());
    }

    if (route === '/api/bluetooth' && req.method === 'POST') {
      const body = await readBody(req);
      const action = body.action === 'disconnect' ? 'disconnect' : 'connect';
      if (!bluetoothDevice) return sendJson(res, 409, { error: 'No Bluetooth device configured' });
      await execFileAsync('bluetoothctl', [action, bluetoothDevice], { timeout: 8000 });
      return sendJson(res, 200, await getStatus());
    }

    if (route === '/api/sign-in' && req.method === 'POST') {
      const { provider = 'google' } = await readBody(req);
      if (!['google', 'spotify'].includes(provider))
        return sendJson(res, 400, { error: 'Unknown sign-in provider' });
      await browser.signIn(provider);
      return sendJson(res, 200, { ok: true });
    }
    if (route === '/api/launch' && req.method === 'POST') {
      const body = await readBody(req);
      const target = body.home === true ? new URL(homeUrl) : webUrl(body.url);
      if (!target) return sendJson(res, 400, { error: 'Enter a valid HTTP or HTTPS URL' });
      await browser.launch(body.home === true ? homeUrl : target.href, {
        focus: local && body.focus === true,
        finishSignIn: body.home === true,
      });
      return sendJson(res, 200, { launched: target.href });
    }

    let input = browser;
    let body;
    if (route.startsWith('/api/input/') && req.method === 'POST') {
      body = await readBody(req);
      const pointer = ['/api/input/move', '/api/input/click', '/api/input/scroll'].includes(route);
      if ((desktop && pointer) || body.target === 'desktop') {
        if (!desktop || !isPaired(req))
          return sendJson(res, 403, { error: 'Pair with a desktop-enabled host first' });
        input = desktop;
      } else if (body.target !== undefined && body.target !== 'tv') {
        return sendJson(res, 400, { error: 'Unknown input target' });
      }
    }

    if (route === '/api/input/move' && req.method === 'POST') {
      const dx = Math.max(-250, Math.min(250, Math.round(Number(body.dx) || 0)));
      const dy = Math.max(-250, Math.min(250, Math.round(Number(body.dy) || 0)));
      if (dx === 0 && dy === 0) return sendJson(res, 200, { ok: true });
      await input.move(dx, dy);
      return sendJson(res, 200, { ok: true });
    }

    if (route === '/api/input/click' && req.method === 'POST') {
      await input.click(body.button === 'right' ? 'right' : 'left');
      return sendJson(res, 200, { ok: true });
    }

    if (route === '/api/input/scroll' && req.method === 'POST') {
      const dy = Math.max(-10, Math.min(10, Math.round(Number(body.dy) || 0)));
      if (dy) await (input === browser ? browser.scroll(0, dy * 65) : input.scroll(dy));
      return sendJson(res, 200, { ok: true });
    }

    if (route === '/api/input/key' && req.method === 'POST') {
      const key = String(body.key || '');
      if (!supportedKeys.has(key)) return sendJson(res, 400, { error: 'Unknown key' });
      await input.key(key);
      return sendJson(res, 200, { ok: true });
    }

    if (route === '/api/input/type' && req.method === 'POST') {
      const text = typeof body.text === 'string' ? body.text : '';
      if (text) {
        await input.type(text);
      }
      return sendJson(res, 200, { ok: true });
    }

    if (req.method !== 'GET' || route.startsWith('/api/'))
      return sendJson(res, 404, { error: 'Page not found' });
    return serveStatic(route, res);
  } catch (err) {
    return sendJson(res, 500, { error: String(err?.message || err) });
  }
}
if (tls)
  https
    .createServer(tls.options, handle)
    .listen(tls.port, host, () => console.log('TV Remote at ' + tls.url));
http.createServer(handle).listen(port, host, () => {
  console.log(`TV OS listening on http://${host}:${port}`);
});
