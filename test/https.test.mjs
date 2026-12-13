import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { X509Certificate } from 'node:crypto';
import { prepareHttps } from '../https.mjs';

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
