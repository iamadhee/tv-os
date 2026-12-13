import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrowser } from '../browser.mjs';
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
  const tv = createBrowser({
    executable,
    profileDir: join(dir, 'profile'),
    homeUrl: 'http://127.0.0.1:1',
  });
  t.after(async () => {
    await tv.key('close').catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  });
  await tv.launch();
  await tv.signIn();
  assert(tv.signingIn);
  await assert.rejects(tv.launch(), /Close the sign-in/);
  for (let i = 0; i < 80 && (tv.signingIn || !(await tv.status())); i++)
    await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(readFileSync(join(dir, 'args'), 'utf8').trim().split('\n'), [
    '--user-data-dir=' + join(dir, 'profile'),
    '--new-window',
    'https://accounts.google.com/',
  ]);
  assert(!tv.signingIn);
  assert((await tv.status()).fullscreen);
});
