import { checkRemote } from './remote-checks.mjs';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { browserExecutable } from '../config.mjs';
const base = 'http://127.0.0.1:' + process.env.TV_OS_PORT + '/api/';
const api = async (route, body) => {
  const r = await fetch(
    base + route,
    body
      ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  );
  const data = await r.json();
  assert.equal(r.status, 200, JSON.stringify(data.error));
  return data;
};
const phone = 'http://127.0.0.2:' + process.env.TV_OS_PORT;
assert.equal((await fetch(phone + '/api/status')).status, 401);
const b = await chromium.launch({ executablePath: browserExecutable, args: ['--mute-audio'] });
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
p.setDefaultTimeout(22000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const button = (name) => p.getByRole('button', { name, exact: true }).last();
const click = (name) => button(name).click();
const playTitle = (name) =>
  p
    .locator('.media-open')
    .filter({ has: p.getByText(name, { exact: true }) })
    .first()
    .click();
const wait = async (fn) => {
  for (let i = 0; i < 40; i++) {
    const state = await api('status');
    if (fn(state)) return state;
    await new Promise((resolve) => setTimeout(resolve, 450));
  }
  throw Error(JSON.stringify(await api('status')));
};
try {
  await checkRemote(b, phone);
  await p.goto(phone + '/remote');
  const pairTv = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pairTv.goto(new URL('/', base).href);
  await pairTv.getByRole('button', { name: 'Pair a phone' }).click();
  const digits = pairTv.locator('.pair-digits');
  const code = (await digits.innerText()).replace(/\s/g, '');
  assert.match(code, /^\d{6}$/);
  assert.equal(await pairTv.locator('.trust-details').count(), 0);
  await pairTv.getByText(/Your browser may say/).waitFor();
  const post = (path, body, headers = {}) =>
    fetch(phone + '/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  assert.equal((await post('pairing', { action: 'start' })).status, 401);
  assert.equal((await post('pair', { code }, { Origin: 'https://example.org' })).status, 403);
  const pairField = p.getByLabel('Pairing code');
  assert.equal(await pairField.getAttribute('inputmode'), 'numeric');
  await pairField.fill(code === '000000' ? '111111' : '000000');
  await p.getByRole('alert').waitFor();
  await p.setViewportSize({ width: 568, height: 320 });
  assert(
    await p.evaluate(
      () =>
        document.documentElement.scrollHeight <= innerHeight &&
        document.querySelector('.remote-pair .pair-note').getBoundingClientRect().bottom <= innerHeight,
    ),
    'Retry pairing without scrolling in landscape',
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await pairField.fill(code);
  await p.locator('.remote-dpad').waitFor();
  await pairTv.getByText(/Phone paired/).waitFor();
  assert.equal((await post('pair', { code })).status, 410);
  await p.reload();
  await p.locator('.remote-dpad').waitFor();
  await pairTv.getByRole('button', { name: 'Pair another phone' }).click();
  const qrCode = (await digits.innerText()).replace(/\s/g, '');
  await p.evaluate(() => localStorage.clear());
  await p.goto(phone + '/remote#code=' + qrCode);
  await pairTv.getByText(/Phone paired/).waitFor();
  await p.waitForFunction(() => !location.hash && localStorage.getItem('tv-os-remote-key'));
  await pairTv.getByRole('button', { name: 'Pair another phone' }).click();
  const cancelled = (await digits.innerText()).replace(/\s/g, '');
  const closing = pairTv.waitForResponse(
    (response) =>
      response.url().endsWith('/api/pairing') && response.request().postDataJSON().action === 'close',
  );
  await pairTv.keyboard.press('Escape');
  await closing;
  assert.equal((await post('pair', { code: cancelled })).status, 410);
  await pairTv.close();
  console.log('TV and phone pairing, wrong code, one use, reconnect, QR link and cancellation passed');
  const unauthorized = await fetch(base + 'input/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ target: 'desktop', dx: 1 }),
  });
  assert.equal(unauthorized.status, 403);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    const padSize = await p.locator('.remote-dpad').boundingBox();
    assert(Math.abs(padSize.width - padSize.height) < 2, JSON.stringify(padSize));
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollHeight <= innerHeight &&
          [...document.querySelectorAll('.remote-shell button')].every((el) => {
            const r = el.getBoundingClientRect();
            return r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
          }),
      ),
      'All remote controls fit ' + width + 'x' + height,
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.context().setOffline(true);
  await p.getByText('Reconnecting…', { exact: true }).waitFor();
  assert(await button('Volume up').isDisabled());
  await click('Remote settings');
  assert(await button('Google sign-in').isDisabled());
  assert(await button('Reconnect').isEnabled());
  await click('Close');
  await p.context().setOffline(false);
  await p.getByText('TV window closed', { exact: true }).waitFor();
  await click('Trackpad');
  const pad = p.locator('.remote-trackpad');
  await pad.tap();
  await click('Keyboard');
  assert.equal(await button('Laptop').getAttribute('aria-pressed'), 'true');
  await click('Close');
  await click('D-pad');
  const right = await button('right').boundingBox();
  await p.mouse.move(right.x + right.width / 2, right.y + right.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(850);
  await p.mouse.up();
  await p.waitForTimeout(180);
  const repeats = () =>
    readFileSync(process.env.TV_OS_DESKTOP_LOG, 'utf8').split('key 106:1 106:0').length - 1;
  const count = repeats();
  assert(count >= 2);
  await p.waitForTimeout(250);
  assert.equal(repeats(), count);
  // Simulate the desktop changing focus while Tab's HTTP reply is still in flight.
  // The next characters belong to the new field, even if a field poll runs first.
  let field = { mode: 'numeric', id: 'number' };
  const hints = '**/api/input/field?desktop';
  await p.route(hints, (route) => route.fulfill({ json: field }));
  await click('Keyboard');
  await p.waitForFunction(() => document.activeElement?.inputMode === 'numeric');
  await p.route(
    '**/api/input/key',
    async (route) => {
      assert.equal(route.request().postDataJSON().key, 'tab');
      field = { mode: 'email', id: 'address' };
      await p.waitForTimeout(1250);
      await route.continue();
    },
    { times: 1 },
  );
  await click('Tab');
  const address = p.getByLabel('Type on laptop');
  assert.equal(await address.getAttribute('type'), 'password');
  await address.fill('me@example.org');
  await p.waitForFunction(() => document.activeElement?.inputMode === 'email');
  assert.equal(await address.inputValue(), 'me@example.org');
  await click('Close');
  await p.locator('dialog.keyboard').waitFor({ state: 'hidden' });
  assert(readFileSync(process.env.TV_OS_DESKTOP_LOG, 'utf8').includes('me@example.org'));
  await p.unroute(hints);
  // The laptop may focus a private field while the phone has no connection.
  let resumeHints;
  const freshHint = new Promise((resolve) => {
    resumeHints = resolve;
  });
  await p.route(hints, async (route) => {
    if (field.secret) await freshHint;
    await route.fulfill({ json: field });
  });
  await click('Keyboard');
  await p.getByText('Live typing', { exact: true }).waitFor();
  await address.fill('before');
  await p.getByText('Live typing', { exact: true }).waitFor();
  await p.context().setOffline(true);
  await p.waitForFunction(() => document.querySelector('.keyboard input').disabled);
  assert.equal(await address.inputValue(), '');
  field = { id: 'private', mode: 'numeric', secret: true };
  await p.context().setOffline(false);
  await p.waitForFunction(() => !document.querySelector('.keyboard input').disabled);
  assert.equal(await address.getAttribute('type'), 'password');
  resumeHints();
  await p.getByText('Private field', { exact: true }).waitFor();
  assert.equal(await address.getAttribute('inputmode'), 'numeric');
  await click('Close');
  await p.unroute(hints);
  console.log('Private field after reconnection and delayed layout detection passed');
  console.log('Landscape pairing, reconnect controls and delayed Tab typing passed');
  await click('Keyboard');
  // Account for the part of the screen taken up by the phone's software keyboard.
  for (const [width, height, room] of [
    [320, 568, 240],
    [568, 320, 145],
    [390, 844, 460],
  ]) {
    await p.setViewportSize({ width, height });
    await p.evaluate((room) => {
      Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => room });
      visualViewport.dispatchEvent(new Event('resize'));
    }, room);
    await p.waitForTimeout(450);
    assert(
      await p.locator('dialog.keyboard').evaluate((sheet, room) => {
        const bounds = sheet.getBoundingClientRect();
        return (
          sheet.scrollWidth <= sheet.clientWidth &&
          sheet.scrollHeight <= sheet.clientHeight &&
          bounds.top >= -1 &&
          bounds.bottom <= room + 1
        );
      }, room),
      'Keyboard controls fit at ' + width + '×' + height,
    );
  }
  await p.evaluate(() => {
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event('resize'));
  });
  const typed = [];
  const typeRoute = '**/api/input/type';
  await p.route(typeRoute, async (route) => {
    const body = route.request().postDataJSON();
    typed.push(body);
    await p.waitForTimeout(230);
    await route.continue();
  });
  await p.getByLabel('Type on laptop').pressSequentially('Quick Test 91!');
  await click('Close');
  await p.locator('dialog.keyboard').waitFor({ state: 'hidden' });
  assert.equal(typed.map((t) => t.text).join(''), 'Quick Test 91!');
  assert(typed.every((t) => t.target === 'desktop'));
  await p.unroute(typeRoute);
  const log = readFileSync(process.env.TV_OS_DESKTOP_LOG, 'utf8');
  assert.match(log, /click 0xC0/);
  assert.match(log, /key 106:1 106:0/);
  assert.match(log, /type -d/);
  assert.equal((await api('status')).tvOpen, false);
  console.log('paired desktop control with TV closed passed');
  await click('Home');
  await p.locator('.target-switch button:first-child[aria-pressed="true"]').waitFor();
  await wait((s) => s.tvFullscreen);
  await click('Keyboard');
  await click('Laptop');
  const laptop = p.getByLabel('Type on laptop');
  assert(await laptop.evaluate((el) => el === document.activeElement));
  await p.locator('.keyboard-hint .picker').click();
  await p.getByRole('option', { name: 'Numbers', exact: true }).click();
  await p.waitForFunction(() => document.activeElement?.inputMode === 'numeric');
  await p.route(
    typeRoute,
    (route) => route.fulfill({ status: 500, json: { error: 'Laptop unavailable' } }),
    { times: 1 },
  );
  await laptop.fill('1');
  await p.getByRole('alert').filter({ hasText: 'Laptop unavailable' }).waitFor();
  assert.equal(await laptop.inputValue(), '');
  await laptop.fill('42');
  await click('TV');
  const tvInput = p.getByLabel('Type on TV');
  assert.equal(await tvInput.inputValue(), '');
  const startLog = readFileSync(process.env.TV_OS_DESKTOP_LOG, 'utf8');
  assert(startLog.includes('42'));
  await tvInput.fill('news');
  await wait((s) => s.field?.mode === 'search');
  await click('Backspace');
  await click('Close');
  await p.locator('dialog.keyboard').waitFor({ state: 'hidden' });
  assert.equal(readFileSync(process.env.TV_OS_DESKTOP_LOG, 'utf8'), startLog);
  await click('Home');
  await wait((s) => !s.field);
  console.log('Typing queue, destination switch, keyboard layout, TV search and isolation passed');
  await click('Trackpad');
  await Promise.all([p.waitForResponse((r) => r.url().endsWith('/input/click') && r.ok()), pad.tap()]);
  assert.equal(readFileSync(process.env.TV_OS_DESKTOP_LOG, 'utf8').split('click 0xC0').length, 3);
  console.log('paired, fullscreen and same system pointer with TV open');
  // Delay the first movement so a tap arrives while more motion is queued.
  const cdp = await p.context().newCDPSession(p);
  const box = await pad.boundingBox();
  const touch = (event, ...points) =>
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touch' + event,
      touchPoints: points.map(([x, y], id) => ({ x: box.x + x, y: box.y + y, id })),
    });
  const gestures = [];
  const route = /\/api\/input\/(move|click|scroll)$/;
  let failMove = false;
  await p.route(route, async (r) => {
    const body = r.request().postDataJSON();
    if ('dx' in body) {
      await p.waitForTimeout(260);
      if (failMove) return r.fulfill({ status: 503, json: { error: 'Cursor unavailable' } });
    }
    gestures.push(body.button || ('dx' in body ? 'move' : 'scroll'));
    await r.fulfill({ json: { ok: true } });
  });
  async function moveThenTap() {
    await touch('Start', [30, 40]);
    await touch('Move', [50, 40]);
    await touch('Move', [90, 50]);
    await touch('End');
    await pad.tap();
  }
  const clickComplete = p.waitForResponse((r) => r.url().endsWith('/input/click'));
  await moveThenTap();
  await clickComplete;
  assert.equal(gestures.at(-1), 'left');
  assert(gestures.length >= 2 && gestures.slice(0, -1).every((value) => value === 'move'));
  gestures.length = 0;
  failMove = true;
  await moveThenTap();
  await p.getByText('Cursor unavailable', { exact: true }).waitFor();
  await touch('Start', [50, 60], [90, 60]);
  await touch('End');
  await touch('Start', [50, 60], [90, 60]);
  const scrollComplete = p.waitForResponse((r) => r.url().endsWith('/input/scroll'));
  await touch('Move', [50, 120], [90, 120]);
  await touch('End');
  await scrollComplete;
  await touch('Start', [40, 60]);
  await touch('Cancel');
  await p.waitForTimeout(150);
  assert.deepEqual(gestures, ['right', 'scroll']);
  await p.unroute(route);
  await cdp.detach();
  console.log('Trackpad order, failed movement, right-click, scrolling and cancellation passed');
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const tv = await b.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  tv.on('pageerror', (e) => errors.push(e.message));
  await tv.addInitScript(() => localStorage.setItem('tv-onboarded', '1'));
  await tv.goto(new URL(base).origin, { waitUntil: 'domcontentloaded' });
  if (process.env.TV_OS_OFFLINE === '1') {
    await tv.getByRole('button', { name: 'Next feature' }).click();
    await tv.getByText('Trending on Audius', { exact: true }).waitFor();
  } else {
    await tv.locator('.cinema-hero').waitFor();
    await tv.getByRole('button', { name: 'Details', exact: true }).click();
    const details = tv.locator('dialog.cinema-panel');
    const title = await details.locator('h2').innerText();
    await details.getByRole('button', { name: 'My list' }).click();
    await details.getByRole('button', { name: 'Saved' }).waitFor();
    await tv.keyboard.press('Escape');
    await tv.getByRole('heading', { name: 'For you' }).waitFor();
    await tv.getByRole('button', { name: 'Library', exact: true }).click();
    await tv.locator('.cinema-shelf').getByText(title, { exact: true }).first().waitFor();
    await tv.getByRole('button', { name: 'Home', exact: true }).click();
    await tv.locator('.service-filter').click();
    await tv.locator('.service-list').getByRole('button', { name: 'Netflix', exact: true }).click();
    await tv.locator('.service-list [aria-pressed=true]').waitFor();
    await tv.getByRole('button', { name: 'Done', exact: true }).click();
    const search = tv.getByLabel('Search catalogue');
    await search.fill(title);
    await tv.locator('.cinema-shelf .title-card').first().waitFor();
    await search.fill('');
    await tv.locator('.cinema-hero').waitFor();
    console.log('Streaming charts, saved titles, recommendations, services and search passed');
  }
  assert.equal(
    await tv
      .locator('.scene')
      .first()
      .evaluate((el) => getComputedStyle(el).transitionDuration),
    '0s',
  );
  const tiles = tv.locator('.app-rail .app-logo');
  await tiles.first().focus();
  await tv.keyboard.press('ArrowRight');
  assert(await tiles.nth(1).evaluate((el) => el === document.activeElement));
  const marks = tv.locator('.app-rail img');
  assert((await marks.count()) > 0);
  await marks.evaluateAll((images) => Promise.all(images.map((image) => image.decode())));
  assert(
    await marks.evaluateAll((images) =>
      images.every((i) => i.width === images[0].width && i.height === i.width),
    ),
  );
  assert(await tv.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.TV_OS_OFFLINE !== '1') {
    await tv.mouse.move(0, 710);
    await tv.emulateMedia({ reducedMotion: 'no-preference' });
    await tv.evaluate(() => window.scrollTo(0, 0));
    const feature = tv.locator('.cinema-hero h1');
    const first = await feature.textContent();
    const started = Date.now();
    await tv.waitForFunction(
      (name) => document.querySelector('.cinema-hero h1')?.textContent !== name,
      first,
      { timeout: 15500 },
    );
    assert(Date.now() - started >= 8000, 'A feature must stay still long enough to read');
    await tv.getByRole('button', { name: 'Pause slideshow' }).click();
    const paused = await feature.textContent();
    await tiles.first().focus();
    await tv.mouse.move(0, 710);
    await tv.waitForTimeout(9600);
    assert.equal(await feature.textContent(), paused);
    const matches = (await api('catalog/streaming')).filter((t) => t.name === paused);
    for (const { url } of matches) {
      await tv.route(url, (route) => route.fulfill({ contentType: 'text/html', body: 'Provider' }));
    }
    await tv.locator('.cinema-hero .primary-cta').click();
    await tv.waitForURL((url) => matches.some((t) => t.url === url.href));
    assert((await api('library')).some((h) => h.played && h.title?.name === paused));
    console.log('Slideshow rotation, pause, provider title link and recent history passed');
  }
  if (process.env.TV_OS_OFFLINE === '1') {
    // Hold the source until the first paint. A production CSS minifier once changed
    // the slideshow's time unit and caused titles to rotate several times a second.
    let release;
    const ready = new Promise((resolve) => {
      release = resolve;
    });
    await tv.route('**/api/catalog/streaming', async (route) => {
      await ready;
      await route.fulfill({
        json: ['First feature', 'Second feature'].map((name, i) => ({
          id: 'ott-fixture' + i,
          service: 'netflix',
          name,
          kind: 'Movie',
          charts: [],
          image: '/tv-fjord.webp',
          backdrop: '/tv-fjord.webp',
          url: 'https://www.netflix.com/title/' + i,
        })),
      });
    });
    await tv.emulateMedia({ reducedMotion: 'no-preference' });
    await tv.reload({ waitUntil: 'domcontentloaded' });
    await tv.locator('.pending-feature').waitFor();
    await tv.evaluate(() => document.fonts.ready);
    await tv.waitForTimeout(500);
    const position = () =>
      tv.evaluate(() => [
        document.querySelector('.filters').getBoundingClientRect().left,
        document.querySelector('.app-rail').getBoundingClientRect().top,
      ]);
    const initial = await position();
    release();
    await tv.locator('.cinema-hero h1').waitFor();
    await tv.mouse.move(0, 710);
    await tv.waitForTimeout(1200);
    assert.equal(await tv.locator('.cinema-hero h1').textContent(), 'First feature');
    assert.deepEqual(await position(), initial);
    console.log('Cold start keeps Home controls still with a delayed feed');
    await tv.getByRole('button', { name: 'Google sign-in', exact: true }).click();
    await tv.getByRole('button', { name: 'Open Google sign-in' }).click();
    await wait((s) => s.signInProvider === 'google' && !s.tvOpen);
    await wait((s) => !s.signingIn && s.tvFullscreen);
    await tv.keyboard.press('Escape');
  }
  const hold = process.env.TV_OS_DATA_DIR + '/wait-for-home';
  writeFileSync(hold, '');
  await click('Remote settings');
  await click('Spotify sign-in');
  await wait((s) => s.signInProvider === 'spotify' && !s.tvOpen);
  await p.getByText('Tap Home when you’re done').waitFor();
  await click('Home');
  await wait((s) => !s.signingIn && s.tvFullscreen && s.currentApp === 'TV Home');
  unlinkSync(hold);
  const manual = readFileSync(process.env.TV_OS_DATA_DIR + '/manual-window', 'utf8');
  assert.match(manual, /https:\/\/accounts\.spotify\.com\/en\/login/);
  assert.doesNotMatch(manual, /--remote-debugging|--app=/);
  if (process.env.TV_OS_OFFLINE !== '1') {
    await api('launch', { url: 'https://open.spotify.com/' });
    await wait((s) => s.currentApp === 'Spotify');
    await api('launch', { url: 'https://accounts.spotify.com/en/login' });
    await wait((s) => s.signInProvider === 'spotify' && !s.tvOpen);
    await wait((s) => !s.signingIn && s.tvFullscreen);
  }
  await p.getByText('Connected', { exact: true }).first().waitFor();
  console.log('Browser handoff, Spotify login and fullscreen return passed');
  await tv.close();
  console.log('phone and TV layout, artwork, directional focus and reduced motion passed');
  await click('Store');
  await click('Category');
  await p.getByRole('option', { name: 'Watch', exact: true }).click();
  await click('Category, Watch');
  await p.getByRole('option', { name: 'Category', exact: true }).click();

  await click('Install IMDb');
  assert((await api('apps')).apps.some((a) => a.id === 'imdb'));
  await click('Remove IMDb');
  await click('Add website');
  await p.getByLabel('Website address').fill('example.org/watch');
  await p.getByLabel('Website name').fill('Example TV');
  await click('Add to TV Home');
  await click('Remove Example TV');
  assert(!(await api('apps')).apps.some((a) => a.name === 'Example TV'));
  await click('Install Plex');
  assert((await api('apps')).apps.some((a) => a.id === 'plex'));
  await click('Remove Plex');
  assert(!(await api('apps')).apps.some((a) => a.id === 'plex'));
  console.log('install and remove passed');
  await click('Live TV');
  await p.getByText('Demo show', { exact: true }).waitFor();
  if (process.env.TV_OS_OFFLINE === '1') {
    await playTitle('Example');
    await wait((s) => s.player?.state === 'Unavailable');
    await click('Stop');
    await wait((s) => !s.player);
    console.log('broken stream error and recovery passed');
  }
  await click('Library');
  await click('Favourite Test');
  const local = (await api('catalog/local'))[0];
  await p.getByRole('button', { name: 'Favourite Test', exact: true, pressed: true }).first().waitFor();
  assert((await api('library')).some((a) => a.id === local.id && a.liked));
  const saved = await api('library', { id: local.id, liked: true, progress: 18 });
  assert(saved.some((a) => a.id === local.id && a.liked && a.progress === 18));
  await playTitle('Test');
  await wait((s) => s.player?.state === 'Playing' && s.player.time >= 18);
  await button('Minimize player').waitFor();
  await click('Minimize player');
  await wait((s) => s.player && !s.player.full);
  await click('Expand player');
  await wait((s) => s.player?.full);
  await click('Play or pause');
  await wait((s) => s.player?.state === 'Paused');
  await api('player', { action: 'seek', value: 30 });
  await wait((s) => s.player?.time >= 29);
  await click('Stop');
  await wait((s) => !s.player);
  assert((await api('library')).some((a) => a.liked));
  console.log('local audio, pause, seek, favourites, stop passed');

  const screen = await b.newPage({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
  screen.on('pageerror', (e) => errors.push(e.message));
  await screen.addInitScript(() => localStorage.setItem('tv-onboarded', '1'));
  let releaseApps;
  const holdApps = new Promise((resolve) => {
    releaseApps = resolve;
  });
  await screen.route(
    '**/api/apps',
    async (route) => {
      await holdApps;
      await route.fulfill({ json: { apps: [] } });
    },
    { times: 1 },
  );
  await screen.route('**/api/store', (route) =>
    route.fulfill({
      json: { apps: [{ id: 'imdb', name: 'IMDb', url: 'https://www.imdb.com/' }] },
    }),
  );
  await screen.route('**/api/catalog/radio', (route) =>
    route.fulfill({
      json: Array.from({ length: 67 }, (_, i) => ({
        id: 'radio-' + i,
        kind: 'Radio',
        name: 'Station ' + (i + 1),
      })),
    }),
  );
  await screen.goto(new URL(base).origin, { waitUntil: 'domcontentloaded' });
  const onScreen = (name) => screen.getByRole('button', { name, exact: true }).first();
  const tvCommand = (action, value) =>
    screen.evaluate(([a, v]) => window.tvAction(a, v), [action, value]);
  await onScreen('Store').click();
  await onScreen('Install IMDb').click();
  await onScreen('Remove IMDb').waitFor();
  const startup = screen.waitForResponse((r) => r.url().endsWith('/api/apps'));
  releaseApps();
  await startup;
  await screen.waitForTimeout(180);
  assert(await onScreen('Remove IMDb').isVisible());
  assert(
    await screen.evaluate(() =>
      JSON.parse(localStorage.getItem('tv_os_apps_v1')).some((a) => a.id === 'imdb'),
    ),
  );
  console.log('App installation survives a delayed startup response');
  const appSearch = screen.getByLabel('Search apps or YouTube');
  await onScreen('Apps').click();
  await appSearch.fill('spot');
  await onScreen('Edit apps').click();
  await tvCommand('back');
  await onScreen('Edit apps').waitFor();
  assert.equal(await appSearch.inputValue(), 'spot');
  await tvCommand('back');
  await screen.waitForFunction(() => document.querySelector('.search-pill input')?.value === '');
  await appSearch.fill('spot');
  await onScreen('Edit apps').click();
  await tvCommand('home');
  await onScreen('Apps').click();
  assert.equal(await appSearch.inputValue(), '');
  assert(await onScreen('Edit apps').isVisible());
  console.log('Apps exits removal mode and clears search on Home and Back');

  await onScreen('Radio').click();
  for (const next of [33, 65]) {
    await onScreen('Show more').focus();
    await screen.keyboard.press('Enter');
    await screen.waitForFunction(
      (n) => document.activeElement.querySelector('strong')?.textContent === 'Station ' + n,
      next,
    );
  }
  assert.equal(await onScreen('Show more').count(), 0);
  await onScreen('Store').click();
  await onScreen('Add website').click();
  const addressField = screen.getByLabel('Website address');
  assert(await addressField.evaluate((el) => el === document.activeElement));
  await tvCommand('back');
  await onScreen('Add website').waitFor();
  assert(await onScreen('Add website').evaluate((el) => el === document.activeElement));
  await screen.keyboard.press('Enter');
  await addressField.fill('example.org');
  await screen.keyboard.press('Escape');
  await onScreen('Add website').waitFor();
  console.log('D-pad pagination and Store focus, Back and Escape passed');
  await onScreen('Library').click();
  await screen
    .locator('.media-open')
    .filter({ has: screen.getByText('Test', { exact: true }) })
    .first()
    .click();
  await screen.waitForFunction(() => window.tvAction('status')?.state === 'Playing');
  assert(await onScreen('Play or pause').evaluate((el) => document.activeElement === el));
  assert(await screen.locator('#tv-content').evaluate((el) => el.inert));
  await tvCommand('queue', { id: local.id });
  const firstVideo = await screen.locator('video').elementHandle();
  await firstVideo.evaluate((el) => (el.currentTime = el.duration - 0.15));
  await screen.waitForFunction(
    (old) => !old.isConnected && window.tvAction('status')?.state === 'Playing',
    firstVideo,
  );
  await onScreen('Queue').click();
  await screen.locator('.queue').waitFor();
  await tvCommand('home');
  await screen.locator('.queue').waitFor({ state: 'hidden' });
  assert.equal((await tvCommand('status')).full, false);
  await tvCommand('next');
  await screen.waitForFunction(() => window.tvAction('status')?.state === 'Playing');
  assert.equal((await tvCommand('status')).full, false);
  assert(await onScreen('Expand player').isVisible());
  await tvCommand('stop');
  await screen.close();
  console.log('Player focus, remote expansion, repeated queue entries and minimized playback passed');
  if (process.env.TV_OS_OFFLINE !== '1')
    for (const [section, source] of [
      ['Live TV', 'tv'],
      ['Radio', 'radio'],
      ['Music', 'music'],
    ]) {
      const items = await api('catalog/' + source);
      console.log(section, items.length);
      await click(section);
      if (source === 'tv') await p.getByText('Demo show', { exact: true }).waitFor();
      await playTitle(items[0].name);
      const s = await wait((s) => s.player?.state === 'Playing' && s.player.kind === section);
      console.log('playing', s.player.name);
      if (source === 'tv') {
        await api('player', { action: 'next' });
        await wait((s) => s.player?.state === 'Playing' && s.player.name === items[1].name);
        console.log('channel switch passed', items[1].name);
      }
      await p.waitForTimeout(3100);
      await click('Stop');
    }
  await api('input/key', { key: 'close' });
  await wait((s) => !s.tvOpen);
  await click('Home');
  await wait((s) => s.tvOpen);
  await api('input/key', { key: 'close' });
  assert.deepEqual(errors, []);
  console.log('reopen passed');
} finally {
  await b.close();
}
