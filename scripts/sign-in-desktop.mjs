// Run on a Linux desktop with AT-SPI or under Xvfb with an accessibility bus.
// A local page stands in for the two providers. No real credentials or accounts.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createBrowser } from '../browser.mjs';
import { browserExecutable } from '../config.mjs';

let destination = '';
let homeLoads = 0;
let persisted = false;
let prompt = false;
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/restored') {
    persisted = true;
    return res.end();
  }
  if (req.url === '/') {
    homeLoads++;
    return res.end(
      '<title>TV Home</title><script>if(localStorage.marker===String(' +
        homeLoads +
        '))fetch("/restored")</script>',
    );
  }
  if (req.url === '/prompt') {
    prompt = true;
    return res.end(`<title>Sign in - Google Accounts</title><script>
      setInterval(async () => {
        const title = await (await fetch('/destination')).text();
        if(title) {
          localStorage.marker = '${homeLoads + 1}';
          document.title = title;
        }
      }, 250);
    </script>`);
  }
  res.end(req.url === '/destination' ? destination : '');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const homeUrl = 'http://127.0.0.1:' + server.address().port;
const dir = mkdtempSync(join(tmpdir(), 'tv-return-'));
const executable = join(dir, 'browser');
writeFileSync(
  executable,
  `#!/bin/sh
case "$*" in
  *--new-window*) exec "${browserExecutable}" --no-first-run --no-default-browser-check "$1" "$2" "${homeUrl}/prompt";;
  *) exec "${browserExecutable}" "$@";;
esac
`,
  { mode: 0o700 },
);
const tv = createBrowser({ executable, profileDir: join(dir, 'profile'), homeUrl });
async function until(fn, message) {
  for (let i = 0; i < 100; i++) {
    if (await fn()) return;
    await delay(150);
  }
  assert.fail(message);
}
try {
  await tv.launch();
  await until(() => homeLoads === 1, 'Home failed to load');
  for (const [provider, title] of [
    ['spotify', 'Spotify – Web Player: Music for everyone'],
    ['google', 'Google Account'],
  ]) {
    const before = homeLoads;
    destination = '';
    prompt = false;
    persisted = false;
    await tv.signIn(provider);
    await until(() => prompt, 'No sign-in window');
    await delay(4200);
    assert(tv.signingIn, 'Do not close a login prompt');
    destination = title;
    await until(() => persisted, 'Expected automatic return with the same profile. Check AT-SPI.');
    assert.equal(tv.signingIn, false);
    assert.equal(homeLoads, before + 1);
    assert((await tv.status()).fullscreen);
    console.log(provider, 'returned to one fullscreen Home with persisted state');
  }
} finally {
  if (tv.signingIn) await tv.launch(homeUrl, { finishSignIn: true });
  await tv.key('close').catch(() => {});
  server.close();
  rmSync(dir, { recursive: true, force: true });
}
