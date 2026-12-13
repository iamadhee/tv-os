import { fieldHint } from './field.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KEYS = {
  up: ['ArrowUp', 'ArrowUp', 38],
  down: ['ArrowDown', 'ArrowDown', 40],
  left: ['ArrowLeft', 'ArrowLeft', 37],
  right: ['ArrowRight', 'ArrowRight', 39],
  enter: ['Enter', 'Enter', 13],
  esc: ['Escape', 'Escape', 27],
  space: [' ', 'Space', 32],
  backspace: ['Backspace', 'Backspace', 8],
  tab: ['Tab', 'Tab', 9],
  f: ['f', 'KeyF', 70],
  j: ['j', 'KeyJ', 74],
  k: ['k', 'KeyK', 75],
  l: ['l', 'KeyL', 76],
};
export const supportedKeys = new Set([
  ...Object.keys(KEYS),
  'back',
  'forward',
  'fullscreen',
  'close',
  'closetab',
  'seek_back',
  'seek_fwd',
  'play_pause',
]);

const signInUrls = {
  google: 'https://accounts.google.com/',
  spotify: 'https://accounts.spotify.com/en/login?continue=https%3A%2F%2Fopen.spotify.com%2F',
};

// Only intercept a deliberate login from a known app. Start a fresh sign-in, never forward OAuth parameters.
export function loginDestination(previousOrigin, address) {
  const url = URL.parse(address);
  if (!url) return null;
  if (
    previousOrigin === 'https://open.spotify.com' &&
    url.origin === 'https://accounts.spotify.com' &&
    /^\/(?:[a-zA-Z-]+\/)?login\/?$/.test(url.pathname)
  )
    return 'spotify';
  if (
    ['https://www.youtube.com', 'https://music.youtube.com'].includes(previousOrigin) &&
    url.origin === 'https://accounts.google.com' &&
    /^\/(?:ServiceLogin|signin|v3\/signin)(?:\/|$)/.test(url.pathname)
  )
    return 'google';
  return null;
}

export function createBrowser({ executable, profileDir, homeUrl }) {
  let browser;
  let owned;
  let signingIn = null;
  let page;
  let queue = Promise.resolve();
  let cursor;

  function serial(task) {
    queue = queue.catch(() => {}).then(task);
    return queue;
  }

  function sendPage(method, args) {
    if (!browser || !page) throw new Error('Open TV Home first');
    return browser.send(method, args, page.sessionId);
  }

  async function currentTarget() {
    if (!browser || !page) return null;
    try {
      const { targetInfo } = await browser.send('Target.getTargetInfo', { targetId: page.targetId });
      return targetInfo;
    } catch {
      return null;
    }
  }

  async function start(initialUrl) {
    const position = process.env.TV_OS_WINDOW_POSITION;
    const child = spawn(
      executable,
      [
        '--disable-session-crashed-bubble',
        '--no-first-run',
        '--no-default-browser-check',
        `--user-data-dir=${profileDir}`,
        '--remote-debugging-pipe',
        ...(/^-?\d+,-?\d+$/.test(position) ? [`--window-position=${position}`] : []),
        '--start-fullscreen',
        `--app=${initialUrl}`,
      ],
      { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] },
    );

    const closed = new Promise((resolve) => {
      child.once('exit', resolve);
      child.once('error', resolve);
    });
    let lastOrigin = URL.parse(initialUrl)?.origin;
    let handingOff = false;
    function observeTarget(target) {
      if (browser !== connection || !page || signingIn || handingOff || target?.type !== 'page') return;
      const main = target.targetId === page.targetId;
      if (!main && target.openerId !== page.targetId) return;
      const provider = loginDestination(lastOrigin, target.url);
      if (provider) {
        handingOff = true;
        controller.signIn(provider).catch(() => {
          handingOff = false;
          console.error('Unable to start browser sign-in');
        });
      } else if (main && target.url.startsWith('https://')) lastOrigin = URL.parse(target.url)?.origin;
      else if (main && target.url.startsWith('http://')) lastOrigin = null;
    }
    let requestId = 0;
    let buffer = '';
    const pending = new Map();
    const connection = {
      async shutdown() {
        if (browser === connection) {
          // Chromium normally exits by itself when its only app window closes.
          await connection.send('Browser.close').catch(() => {});
        }
        if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
        const terminate = setTimeout(() => child.kill(), 2500);
        const force = setTimeout(() => child.kill('SIGKILL'), 5000);
        try {
          await closed;
        } finally {
          clearTimeout(terminate);
          clearTimeout(force);
        }
      },

      async send(method, params = {}, sessionId) {
        return new Promise((resolve, reject) => {
          const id = ++requestId;
          const timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error(`Browser did not respond to ${method}`));
          }, 8000);
          pending.set(id, { resolve, reject, timer });
          child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0', (error) => {
            if (!error) return;
            clearTimeout(timer);
            pending.delete(id);
            reject(error);
          });
        });
      },
    };

    function disconnect(error) {
      for (const { timer, reject } of pending.values()) {
        clearTimeout(timer);
        reject(error);
      }
      pending.clear();
      if (browser === connection) {
        browser = undefined;
        page = undefined;
      }
    }

    closed.then(() => {
      if (owned === connection) owned = undefined;
    });
    child.on('error', disconnect);
    child.once('exit', () => disconnect(new Error('TV browser closed')));
    child.stdio[3].on('error', disconnect);
    child.stdio[4].on('error', disconnect);
    child.stdio[4].setEncoding('utf8');
    child.stdio[4].on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\0')) !== -1) {
        const message = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (message.method === 'Target.targetInfoChanged' || message.method === 'Target.targetCreated')
          observeTarget(message.params.targetInfo);
        const request = pending.get(message.id);
        if (!request) continue;
        pending.delete(message.id);
        clearTimeout(request.timer);
        if (message.error) request.reject(new Error(message.error.message));
        else request.resolve(message.result);
      }
    });

    browser = connection;
    owned = connection;
    try {
      for (let attempt = 0; attempt < 40; attempt++) {
        const { targetInfos } = await connection.send('Target.getTargets');
        const target = targetInfos.find(({ type }) => type === 'page');
        if (target) {
          const { sessionId } = await connection.send('Target.attachToTarget', {
            targetId: target.targetId,
            flatten: true,
          });
          page = { ...target, sessionId };
          cursor = undefined;
          await connection.send('Target.setDiscoverTargets', {
            discover: true,
            filter: [{ type: 'page' }],
          });
          await show();
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new Error('TV browser did not open an app window');
    } catch (error) {
      disconnect(error);
      child.kill();
      throw error;
    }
  }

  async function show(focus = false) {
    if (focus) await browser.send('Target.activateTarget', { targetId: page.targetId });
    const { windowId, bounds } = await browser.send('Browser.getWindowForTarget', {
      targetId: page.targetId,
    });
    if (bounds.windowState !== 'fullscreen') {
      if (bounds.windowState !== 'normal') {
        await browser.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'normal' } });
      }
      await browser.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
    }
  }

  async function pointerPosition(dx = 0, dy = 0) {
    const {
      cssVisualViewport: { clientWidth, clientHeight },
    } = await sendPage('Page.getLayoutMetrics');
    cursor = {
      x: Math.max(0, Math.min(clientWidth - 1, (cursor?.x ?? clientWidth / 2) + dx)),
      y: Math.max(0, Math.min(clientHeight - 1, (cursor?.y ?? clientHeight / 2) + dy)),
    };
    return cursor;
  }

  async function drawCursor({ x, y }) {
    await sendPage('Runtime.evaluate', {
      expression: `(() => {
        const id = 'tv-os-remote-pointer';
        const cursor = document.getElementById(id) || document.createElement('span');
        cursor.id = id;
        cursor.setAttribute('aria-hidden', 'true');
        cursor.style.cssText = 'position:fixed; pointer-events:none; width:16px; height:16px; border-radius:50%; border:2px solid white; background:#78f0c4; box-shadow:0 0 0 2px #10161d; z-index:2147483647; transform:translate(-50%,-50%); left:${x}px; top:${y}px;';
        const parent = document.fullscreenElement || document.documentElement;
        if (cursor.parentElement !== parent) parent.append(cursor);
        clearTimeout(cursor.hideTimer);
        cursor.hideTimer = setTimeout(() => cursor.remove(), 900);
      })()`,
    });
  }

  // The watcher, a manual close and the phone can race. Only the owner of this
  // exact session can release the profile and create its replacement window.
  async function returnHome(session) {
    if (!session || signingIn !== session) return;
    const { child, closed, watcher } = session;
    watcher?.kill();
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      let timer;
      try {
        await Promise.race([
          closed,
          new Promise((_, reject) => {
            timer = setTimeout(
              () => reject(Error('Close the sign-in window to return to TV Home')),
              8000,
            );
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    signingIn = null;
    await start(homeUrl);
    await show(true);
  }

  const controller = {
    get signingIn() {
      return Boolean(signingIn);
    },
    get signInProvider() {
      return signingIn?.provider ?? null;
    },
    signIn(provider = 'google') {
      return serial(async () => {
        if (signingIn) return;
        if (!Object.hasOwn(signInUrls, provider)) throw Error('Unknown sign-in provider');
        const session = { provider };
        signingIn = session;
        try {
          // Release the profile lock before opening an ordinary user-controlled browser.
          if (owned) await owned.shutdown();
          const child = spawn(
            executable,
            [`--user-data-dir=${profileDir}`, '--new-window', signInUrls[provider]],
            { stdio: 'ignore' },
          );
          session.child = child;
          const resume = () =>
            serial(() => returnHome(session)).catch((error) =>
              console.error('Return to TV Home:', error.message),
            );
          session.closed = new Promise((resolve) =>
            child.once('exit', () => {
              resolve();
              resume();
            }),
          );
          await new Promise((resolve, reject) => {
            child.once('error', reject);
            child.once('spawn', resolve);
          });
          // Optional desktop accessibility support. Never attach a debugger to login.
          const script = fileURLToPath(new URL('./sign-in-window.py', import.meta.url));
          const watcher = spawn('/usr/bin/python3', [script, String(child.pid), provider], {
            stdio: 'ignore',
          });
          session.watcher = watcher;
          watcher.once('error', () => {}); // Home and manual close still work without AT-SPI.
          watcher.once('exit', (code) => {
            if (code === 0) resume();
          });
        } catch (error) {
          signingIn = null;
          throw error;
        }
      });
    },
    async media(action, value) {
      const response = await sendPage('Runtime.evaluate', {
        expression: `location.origin === ${JSON.stringify(homeUrl)} && window.tvAction?.(${JSON.stringify(action)}, ${JSON.stringify(value)})`,
        userGesture: true,
        returnByValue: true,
      });
      return response.result.value;
    },

    async field() {
      if (!page || !browser) return null;
      const response = await sendPage('Runtime.evaluate', {
        expression: '(' + fieldHint.toString() + ')()',
        returnByValue: true,
        timeout: 500,
      });
      return response.result.value ?? null;
    },

    async status() {
      const target = await currentTarget();
      if (!target) return null;
      try {
        const { bounds } = await browser.send('Browser.getWindowForTarget', {
          targetId: target.targetId,
        });
        // A navigation can replace the page context while the window remains open.
        // Failing to query playback must not switch the remote to laptop input.
        const origin = URL.parse(target.url)?.origin ?? null;
        const player = origin === homeUrl ? await this.media('status').catch(() => null) : null;
        return {
          origin,
          title: target.title,
          player,
          fullscreen: bounds.windowState === 'fullscreen',
        };
      } catch {
        return null;
      }
    },

    launch(url = homeUrl, { focus = false, finishSignIn = false } = {}) {
      return serial(async () => {
        if (signingIn && finishSignIn && url === homeUrl) return returnHome(signingIn);
        if (signingIn) throw Error('Press Home to return from sign-in first');
        const targetInfo = await currentTarget();
        if (!targetInfo) {
          if (owned) await owned.shutdown();
          await start(url);
          return;
        }
        const homeIsOpen = url === homeUrl && [homeUrl, homeUrl + '/'].includes(targetInfo.url);
        if (!homeIsOpen) {
          cursor = undefined;
          const result = await sendPage('Page.navigate', { url });
          if (result.errorText && result.errorText !== 'net::ERR_ABORTED')
            throw new Error(result.errorText);
        }
        await show(focus);
      });
    },

    key(action) {
      return serial(async () => {
        const target = await currentTarget();
        if (!target) throw new Error('Open TV Home first');
        if (action === 'close' || action === 'closetab') {
          await owned.shutdown();
          return;
        }
        if (action === 'fullscreen') {
          const { windowId, bounds } = await browser.send('Browser.getWindowForTarget', {
            targetId: page.targetId,
          });
          const windowState = bounds.windowState === 'fullscreen' ? 'normal' : 'fullscreen';
          await browser.send('Browser.setWindowBounds', { windowId, bounds: { windowState } });
          return;
        }
        if (action === 'back' || action === 'forward') {
          const { currentIndex, entries } = await sendPage('Page.getNavigationHistory');
          const entry = entries[currentIndex + (action === 'back' ? -1 : 1)];
          if (entry) await sendPage('Page.navigateToHistoryEntry', { entryId: entry.id });
          return;
        }
        const youtube = /(^|\.)youtube\.com$/.test(new URL(target.url).hostname);
        const shortcuts = {
          play_pause: youtube ? 'k' : 'space',
          seek_back: youtube ? 'j' : 'left',
          seek_fwd: youtube ? 'l' : 'right',
        };
        const [key, code, windowsVirtualKeyCode] = KEYS[shortcuts[action] || action];
        const params = { key, code, windowsVirtualKeyCode };
        const text = key.length === 1 ? key : undefined;
        await sendPage('Input.dispatchKeyEvent', {
          type: text ? 'keyDown' : 'rawKeyDown',
          text,
          ...params,
        });
        await sendPage('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
      });
    },

    type(text) {
      return serial(async () => {
        // On TV Home, a phone keyboard can start a search without a pointer click.
        await this.media('focus-search');
        return sendPage('Input.insertText', { text });
      });
    },

    move(dx, dy) {
      return serial(async () => {
        const position = await pointerPosition(dx, dy);
        await sendPage('Input.dispatchMouseEvent', { type: 'mouseMoved', ...position });
        await drawCursor(position);
      });
    },

    click(button) {
      return serial(async () => {
        const params = { ...(await pointerPosition()), button, clickCount: 1 };
        await sendPage('Input.dispatchMouseEvent', { type: 'mousePressed', ...params });
        await sendPage('Input.dispatchMouseEvent', { type: 'mouseReleased', ...params });
        await drawCursor(params);
      });
    },

    scroll(deltaX, deltaY) {
      return serial(async () => {
        await sendPage('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          ...(await pointerPosition()),
          deltaX,
          deltaY,
        });
      });
    },
  };
  return controller;
}
