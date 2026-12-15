import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { X509Certificate } from 'node:crypto';
import { prepareHttps } from '../https.mjs';
import { setupPage, serveSetup } from '../setup.mjs';

test('Local HTTPS identity is stable, valid and covers the advertised LAN address', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tv-https-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = prepareHttps(dir, '192.168.1.2', 4173, 4174);
  const ca = new X509Certificate(config.certificate);
  const cert = new X509Certificate(config.options.cert);
  assert(cert.verify(ca.publicKey));
  assert.equal(ca.fingerprint256, config.setup.fingerprint);
  assert(cert.checkHost(new URL(config.url).hostname));
  assert(cert.checkIP('192.168.1.2'));
  assert.equal(prepareHttps(dir, '192.168.1.2', 4173, 4174).setup.fingerprint, config.setup.fingerprint);
});

test('Phone setup gives device-specific instructions and keeps control off HTTP', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'tv-guide-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const config = prepareHttps(dir, '192.168.1.2', 4173, 4174);
  assert.equal(config.setup.guide, 'http://192.168.1.2:4173/setup');
  const page = (path, agent = 'Android', encrypted = false) => setupPage(config, path, agent, encrypted);
  assert.match(page('/setup'), /Download tv-os.crt/);
  assert.match(page('/setup', 'iPhone'), /Download tv-os.cer/);
  assert.match(page('/setup/iphone/install'), /Certificate Trust Settings/);
  assert.match(page('/setup/android/install'), /CA certificate/);
  assert.match(page('/setup'), /127\.0\.0\.1:4173\/tv-os\.crt/);
  assert.doesNotMatch(page('/setup/ready'), /HTTPS connected|<script|<input|#key=/);
  assert.match(page('/setup/ready', 'iPad', true), /HTTPS connected/);
  assert.equal(page('/api/status'), null);
  for (const route of ['/tv-os.cer', '/tv-os.crt']) {
    let downloaded;
    const served = serveSetup(
      { method: 'GET' },
      {
        writeHead() {},
        end(data) {
          downloaded = data;
        },
      },
      config,
      route,
    );
    assert(served);
    assert.equal(new X509Certificate(downloaded).fingerprint256, config.setup.fingerprint);
  }
  const moved = prepareHttps(dir, '192.168.1.3', 4173, 4174);
  assert.equal(moved.setup.alternate, null);
});
