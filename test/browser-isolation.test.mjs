import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBrowser } from '../browser.mjs';
import { browserExecutable } from '../config.mjs';

test('TV remote input stays in its own Chromium app', { timeout: 30000 }, async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'tv-os-browser-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const executable = join(dir, 'headless-chromium');
  await writeFile(executable, '#!/bin/sh\nexec "$TV_OS_TEST_BROWSER" --headless=new "$@"\n', {
    mode: 0o700,
  });
  process.env.TV_OS_TEST_BROWSER = browserExecutable;

  const observed = new Set();
  const fixture = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const sample = url.searchParams.get('sample');
    if (sample !== null) {
      observed.add(sample);
      response.end('ok');
      return;
    }
    const name = url.pathname === '/tv' ? 'tv' : 'other';
    response.setHeader('Content-Type', 'text/html');
    response.end(`<title>${name}</title>
      <style>input{position:absolute;inset:20%;width:60%;height:60%}</style>
      <input autofocus>
      <input type="number" style="display:none">
      <input type="password" style="display:none">
      <input type="range" style="display:none">
      <input readonly style="display:none">
      <input autocomplete="section-login one-time-code" style="display:none">
      <script>document.addEventListener("keydown", event=>{
        const next=event.key==='Tab' && event.target.nextElementSibling;
        if(next?.tagName==='INPUT'){event.preventDefault();next.style.display='block';next.focus()}
      })</script>
      <script>
        const send = value => fetch('/log?sample=' + encodeURIComponent('${name}:' + value));
        document.querySelector('input').addEventListener('input', (event) => send(event.target.value));
        addEventListener('keydown', (event) => send(event.key));
        addEventListener('click', () => send('click'));
        send('ready');
      </script>`);
  });
  fixture.listen(0, '127.0.0.1');
  await once(fixture, 'listening');

  const base = `http://127.0.0.1:${fixture.address().port}`;
  const tv = createBrowser({ executable, profileDir: join(dir, 'tv'), homeUrl: base + '/tv' });
  const other = createBrowser({ executable, profileDir: join(dir, 'other'), homeUrl: base + '/other' });
  async function waitFor(sample) {
    for (let attempt = 0; attempt < 30; attempt++) {
      if (observed.has(sample)) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.fail(`Missing event "${sample}". Received ${[...observed].join(', ')}`);
  }

  try {
    await tv.launch();
    await waitFor('tv:ready');
    await other.launch(undefined, { focus: true });
    await waitFor('other:ready');

    assert.equal((await tv.field()).mode, 'text');
    await tv.move(0, 1);
    await tv.click('left');
    await tv.type('remote text');
    await tv.key('left');
    await waitFor('tv:click');
    await waitFor('tv:remote text');
    await waitFor('tv:ArrowLeft');
    await tv.key('tab');
    assert.equal((await tv.field()).mode, 'numeric');
    await tv.key('tab');
    assert.equal((await tv.field()).secret, true);
    assert.deepEqual(Object.keys(await tv.field()).sort(), ['id', 'mode', 'secret']);
    await tv.key('tab');
    assert.equal(await tv.field(), null, 'A seek slider is not a text field');
    await tv.key('tab');
    assert.equal(await tv.field(), null, 'A read-only input cannot accept typing');
    await tv.key('tab');
    assert.equal((await tv.field()).secret, true, 'Mask grouped verification codes');
    assert.deepEqual(
      [...observed].filter((event) => event.startsWith('other:')),
      ['other:ready'],
    );

    await tv.key('close');
    assert.equal(await tv.status(), null);
    assert.equal((await other.status()).title, 'other');

    await tv.launch();
    assert.equal((await tv.status()).fullscreen, true);
  } finally {
    await Promise.allSettled([tv.key('close'), other.key('close')]);
    fixture.close();
  }
});
