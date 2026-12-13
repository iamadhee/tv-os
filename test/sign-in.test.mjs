import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrowser, loginDestination } from '../browser.mjs';
import { browserExecutable } from '../config.mjs';

test('Sign-in releases TV Chrome and restores the same profile after a manual window closes', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tv-sign-in-'));
  const executable = join(dir, 'chrome');
  writeFileSync(
    executable,
    `#!/bin/sh
case "$*" in
  *--new-window*) printf '%s\\n' "$@" > "${dir}/args"; sleep 0.5;;
  *) exec "${browserExecutable}" --headless=new --mute-audio "$@";;
esac
`,
    { mode: 0o700 },
  );
  const home = createServer((req, res) => {
    res.setHeader('Content-Type', 'text/html');
    res.end('<title>TV Home</title>');
  });
  home.listen(0, '127.0.0.1');
  await once(home, 'listening');
  t.after(() => home.close());
  const tv = createBrowser({
    executable,
    profileDir: join(dir, 'profile'),
    homeUrl: 'http://127.0.0.1:' + home.address().port,
  });
  t.after(async () => {
    await tv.key('close').catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  });
  await tv.launch();
  await tv.signIn();
  assert(tv.signingIn);
  await assert.rejects(tv.launch(), /Press Home/);
  let restored;
  for (let i = 0; i < 80; i++) {
    restored = await tv.status();
    if (!tv.signingIn && restored?.fullscreen && restored.title === 'TV Home') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.deepEqual(readFileSync(join(dir, 'args'), 'utf8').trim().split('\n'), [
    '--user-data-dir=' + join(dir, 'profile'),
    '--new-window',
    'https://accounts.google.com/',
  ]);
  assert(!tv.signingIn);
  assert.equal(restored?.title, 'TV Home');
  assert.equal(restored.fullscreen, true);
  // A missing player hint during navigation must not look like a closed TV.
  tv.media = async () => {
    throw new Error('Execution context replaced');
  };
  assert.equal((await tv.status())?.fullscreen, true);
});

test('Spotify login uses a fresh browser flow only on the correct service', () => {
  const spotify = 'https://open.spotify.com';
  const login = 'https://accounts.spotify.com/en/login?continue=example';
  assert.equal(loginDestination(spotify, login), 'spotify');
  assert.equal(loginDestination(spotify, 'https://accounts.spotify.com/login'), 'spotify');
  assert.equal(loginDestination(spotify, 'https://accounts.spotify.com.evil.example/en/login'), null);
  assert.equal(loginDestination('https://example.org', login), null);
  assert.equal(loginDestination(spotify, 'https://accounts.spotify.com/authorize'), null);
  assert.equal(
    loginDestination('https://www.youtube.com', 'https://accounts.google.com/v3/signin/identifier'),
    'google',
  );
});
