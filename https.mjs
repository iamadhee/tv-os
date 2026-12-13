import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';

// Keep the signing key only in a private temporary directory during initial setup.
export function prepareHttps(dataDir, ip, httpPort, port) {
  if (!Number.isInteger(port) || port < 1 || port > 65535 || port === httpPort)
    throw Error('Use a separate HTTPS port');
  const dir = path.join(dataDir, 'https');
  const domain = os.hostname().split('.')[0] + '.local';
  if (!/^[a-z0-9-]+\.local$/i.test(domain)) throw Error('Use a valid LAN hostname');
  const addresses = ['127.0.0.1', ip].filter((addr) => /^\d+(\.\d+){3}$/.test(addr));
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    const stage = fs.mkdtempSync(path.join(dataDir, '.https-'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-os-sign-'));
    const signer = path.join(tmp, 'issuer.key');
    const openssl = (...args) => execFileSync('openssl', args, { cwd: stage, stdio: 'pipe' });
    try {
      openssl(
        'req',
        '-x509',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:P-256',
        '-nodes',
        '-keyout',
        signer,
        '-out',
        'tv-os.crt',
        '-days',
        '3650',
        '-sha256',
        '-subj',
        '/CN=TV OS Local ' + domain,
        '-addext',
        'basicConstraints=critical,CA:TRUE,pathlen:0',
        '-addext',
        'keyUsage=critical,keyCertSign,cRLSign',
      );
      openssl(
        'req',
        '-new',
        '-newkey',
        'ec',
        '-pkeyopt',
        'ec_paramgen_curve:P-256',
        '-nodes',
        '-keyout',
        'remote.key',
        '-out',
        'remote.csr',
        '-subj',
        '/CN=' + domain,
      );
      fs.writeFileSync(
        path.join(tmp, 'ext'),
        [
          'basicConstraints=critical,CA:FALSE',
          'keyUsage=critical,digitalSignature',
          'extendedKeyUsage=serverAuth',
          'subjectAltName=DNS:' +
            domain +
            ',DNS:localhost,' +
            addresses.map((addr) => 'IP:' + addr).join(','),
        ].join('\n'),
      );
      openssl(
        'x509',
        '-req',
        '-in',
        'remote.csr',
        '-CA',
        'tv-os.crt',
        '-CAkey',
        signer,
        '-CAcreateserial',
        '-out',
        'remote.crt',
        '-days',
        '365',
        '-sha256',
        '-extfile',
        path.join(tmp, 'ext'),
      );
      fs.unlinkSync(path.join(stage, 'remote.csr'));
      fs.renameSync(stage, dir);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
      fs.rmSync(stage, { recursive: true, force: true });
    }
  }
  const read = (file) => fs.readFileSync(path.join(dir, file));
  const ca = new X509Certificate(read('tv-os.crt'));
  const cert = read('remote.crt');
  const leaf = new X509Certificate(cert);
  if (!leaf.checkHost(domain) || Date.parse(leaf.validTo) <= Date.now())
    throw Error('Renew TV OS local HTTPS certificates for this host');
  return {
    options: { key: read('remote.key'), cert, minVersion: 'TLSv1.2' },
    port,
    url: 'https://' + domain + ':' + port + '/remote',
    setup: {
      url: 'http://' + (ip === 'Offline' ? domain : ip) + ':' + httpPort + '/tv-os.crt',
      guide: 'http://' + (ip === 'Offline' ? domain : ip) + ':' + httpPort + '/setup',
      alternate: ip !== 'Offline' && leaf.checkIP(ip) ? 'https://' + ip + ':' + port + '/remote' : null,
      fingerprint: ca.fingerprint256,
    },
    certificate: ca.raw,
  };
}
