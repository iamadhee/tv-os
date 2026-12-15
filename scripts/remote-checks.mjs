import assert from 'node:assert/strict';

// Delayed replies are deliberate. No commands in these checks reach laptop hardware.
export async function checkRemote(browser, origin) {
  const phone = await browser.newPage({
    viewport: { width: 375, height: 667 },
    hasTouch: true,
    isMobile: true,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  try {
    phone.setDefaultTimeout(8000);
    const errors = [];
    phone.on('pageerror', (e) => errors.push(e.message));
    const stations = [1, 2].map((n) => ({ id: 'station-' + n, name: 'Station ' + n, kind: 'Radio' }));
    const status = { tvOpen: false, desktopEnabled: true, volume: 50, muted: false };
    const button = (name) => phone.getByRole('button', { name, exact: true }).last();
    const tap = (name) => button(name).tap();
    let history = [];
    let volumeCalls = 0;
    let releaseAudio;
    const delayedAudio = new Promise((resolve) => {
      releaseAudio = resolve;
    });
    await phone.route('**/api/**', async (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname.slice(5);
      const send = (json) => route.fulfill({ json });
      const auth = req.headers().authorization;
      if (path === 'pair' && req.postDataJSON().code === '012345') return send({ key: 'fixture' });
      if (!auth) return route.fulfill({ status: 401, json: { error: 'Pair remote' } });
      if (path === 'status') return send(status);
      if (path === 'input/field') return send({ id: 'text', mode: 'text', secret: false });
      if (path === 'input/type') return send({ ok: true });
      if (path === 'apps')
        return send({
          apps:
            auth === 'Bearer second' ? [{ id: 'new', name: 'New app', url: 'https://example.org' }] : [],
        });
      if (path === 'catalog/radio') return send(stations);
      if (path === 'library') {
        if (req.method() === 'POST') {
          const change = req.postDataJSON();
          history = [...history.filter((h) => h.id !== change.id), change];
          const snapshot = history;
          if (change.id === stations[0].id) await phone.waitForTimeout(460);
          return send(snapshot);
        }
        return send(history);
      }
      if (path === 'player')
        return route.fulfill({ status: 409, json: { error: 'Open TV Home first' } });
      if (path === 'volume') {
        volumeCalls++;
        if (volumeCalls === 1) await delayedAudio;
        return send({ ...status, volume: 55 });
      }
      return send([]);
    });
    await phone.goto(origin + '/remote');
    await phone.getByLabel('Pairing code').fill('012 345');
    await phone.getByText('TV window closed', { exact: true }).waitFor();
    await tap('Radio');
    await tap('Queue Station 1');
    await phone.getByText('Open TV Home first', { exact: true }).waitFor();
    assert.equal(await phone.getByText(/added to queue/i).count(), 0);
    await tap('Favourite Station 1');
    await tap('Favourite Station 2');
    await phone.waitForFunction(
      () => document.querySelectorAll('.favourite[aria-pressed=true]').length === 2,
    );
    assert.equal(history.filter((row) => row.liked).length, 2);
    await tap('Store');
    await tap('Add website');
    const address = phone.getByLabel('Website address');
    await address.fill('example.org');
    await tap('Radio');
    await tap('Store');
    await button('Add website').waitFor();
    assert.equal(await address.count(), 0);
    await tap('Close');

    const sent = phone.waitForRequest((req) => req.url().endsWith('/api/volume'));
    await tap('Volume up');
    await sent;
    await tap('Volume up');
    await tap('Volume up');
    await phone.evaluate(() => dispatchEvent(new Event('offline')));
    await phone.getByText('Reconnecting…', { exact: true }).waitFor();
    const result = phone.waitForResponse((r) => r.url().endsWith('/api/volume'));
    releaseAudio();
    await result;
    await phone.waitForTimeout(180);
    assert.equal(volumeCalls, 1);
    assert(await button('50% Volume, mute').isDisabled());
    await phone.evaluate(() => dispatchEvent(new Event('online')));
    await phone.getByText('TV window closed', { exact: true }).waitFor();
    await tap('Volume up');
    await button('55% Volume, mute').waitFor();
    assert.equal(volumeCalls, 2);
    await tap('Keyboard');
    const input = phone.getByLabel('Type on laptop');
    await input.fill('scratch');
    let releaseApps;
    const held = new Promise((resolve) => {
      releaseApps = resolve;
    });
    await phone.route(
      '**/api/apps',
      async (route) => {
        await held;
        await route.fulfill({
          json: { apps: [{ id: 'old', name: 'Old app', url: 'https://example.org/old' }] },
        });
      },
      { times: 1 },
    );
    const requested = phone.waitForRequest((req) => req.url().endsWith('/api/apps'));
    await phone.evaluate(() => dispatchEvent(new Event('online')));
    await requested;
    await phone.evaluate(() => {
      location.hash = 'key=second';
    });
    await phone.waitForFunction(() => localStorage.getItem('tv-os-remote-key') === 'second');
    assert.equal(await input.count(), 0);
    assert.equal(await button('TV').getAttribute('aria-pressed'), 'true');
    assert.equal(new URL(phone.url()).hash, '');
    await tap('Apps');
    await button('New app').waitFor();
    releaseApps();
    await phone.waitForTimeout(240);
    assert(await button('New app').isVisible());
    assert.equal(await button('Old app').count(), 0);
    console.log('Manual pairing, link replacement, keyboard reset and stale app response passed');
    assert.deepEqual(errors, []);
    console.log('Delayed favourites, queue error and interrupted volume controls passed');
  } finally {
    await phone.close();
  }
}
