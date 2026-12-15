// Public, script-free setup. Never put pairing secrets or user-supplied markup here.
import { readFileSync } from 'node:fs';

const style = ['tokens', 'setup']
  .map((name) => readFileSync(new URL('./src/design/' + name + '.css', import.meta.url), 'utf8'))
  .join('\n');
const pages = [
  '/setup',
  '/setup/android',
  '/setup/iphone',
  '/setup/android/install',
  '/setup/iphone/install',
  '/setup/ready',
];
const button = (url, text, primary = false) =>
  `<a class="button${primary ? ' primary' : ''}" href="${url}">${text}</a>`;

function instructions(iphone, name) {
  if (iphone)
    return `<ol>
    <li>Open <b>Settings → Profile Downloaded</b>. If missing, look in <b>General → VPN &amp; Device Management</b>. Download again in Safari if eight minutes have passed.</li>
    <li>Review the certificate under <b>More Details</b>. Check its SHA-256 fingerprint against the TV. Stop if it differs or the profile includes anything else.</li>
    <li>Tap <b>Install</b>, enter your iPhone passcode in Settings and confirm.</li>
    <li>Go to <b>Settings → General → About → Certificate Trust Settings</b>. Enable full trust only for <b>${name}</b>. Return here.</li>
  </ol>`;
  return `<ol>
    <li>Open <b>Settings</b> and search for <b>Install a certificate</b>. On many phones it’s under <b>Security &amp; privacy → More security settings → Encryption &amp; credentials</b>.</li>
    <li>Choose <b>CA certificate</b>. Select <b>Install anyway</b> only if you verified the file or copied it directly from your TV computer.</li>
    <li>Unlock your phone in Settings. Open <b>Downloads</b> and select <b>tv-os.crt</b>. Return here after installation.</li>
  </ol>`;
}

export function setupPage(tls, path, agent, encrypted) {
  if (!pages.includes(path)) return null;
  const iphone =
    path.includes('/iphone') ||
    (!path.includes('/android') && /iphone|ipad|ipod|macintosh/i.test(agent));
  const device = iphone ? 'iphone' : 'android';
  const base = '/setup/' + device;
  const install = path.endsWith('/install');
  const ready = path === '/setup/ready' && encrypted;
  const name = 'TV OS Local ' + new URL(tls.url).hostname;
  const check = new URL('/setup/ready', tls.url).href;
  const backup = tls.setup.alternate;
  const file = iphone ? 'tv-os.cer' : 'tv-os.crt';
  const title = ready
    ? 'Pair with your TV'
    : install
      ? iphone
        ? 'Install and enable trust'
        : 'Install the certificate'
      : 'Set up your remote';
  const content = ready
    ? `
    <p class="success">HTTPS connected</p>
    <p>If you saw a browser security warning, stop and check the certificate. Otherwise, scan <b>code 2</b> on the TV with your camera.</p>
    <p>Or open the remote and enter the six-digit code on your TV.</p>
    ${button('/remote', 'Open remote', true)}
    <details><summary>Keep the remote on your Home Screen</summary><p>After pairing, use Safari’s Share menu on iPhone or the Chrome menu on Android. Choose <b>Add to Home Screen</b>. You may need to pair again.</p></details>`
    : `<nav aria-label="Your phone">
      <a href="/setup/android" ${!iphone ? 'aria-current="page"' : ''}>Android</a>
      <a href="/setup/iphone" ${iphone ? 'aria-current="page"' : ''}>iPhone &amp; iPad</a>
    </nav>
    ${
      install
        ? `
      ${instructions(iphone, name)}
      ${button(check, 'Check secure connection', true)}
      ${button(base, 'Back to download')}
    `
        : `
      <p>Keep your phone on the TV’s Wi-Fi. This one-time setup lets your phone recognise the TV over HTTPS.</p>
      <section><b>Check before trusting</b>
      <p>A root certificate changes trust across your device. This download uses HTTP. Compare the file’s SHA-256 fingerprint with the one on your TV before installing.</p>
      <details><summary>How to check the file</summary>
      <p>${iphone ? 'In Settings, open the downloaded profile and look for More Details and the certificate fingerprint.' : 'In your file manager, look for a SHA-256 checksum in the downloaded file’s details.'} Check every digit against the TV. Ignore spaces and separators.</p>
      <p>If the fingerprint is unavailable, skip this download. Open <b>http://127.0.0.1:${new URL(tls.setup.guide).port || 80}/tv-os.crt</b> on the TV computer. Transfer that file directly by USB or another trusted method. A mismatch means you should stop.</p></details></section>
      <p>${iphone ? 'Open this page in Safari. Tap Download, then Allow and Close.' : 'Save the file to Downloads. Android may tell you to finish in Settings.'} Then tap <b>Next</b>.</p>
      ${button('/' + file, 'Download ' + file, true)}
      ${button(base + '/install', 'Next · Installation steps')}
      <a class="skip" href="${check}">Already installed? Check connection</a>
    `
    }
    <details><summary>Can’t connect?</summary>
      <p>Keep both devices on the same private network. Guest Wi-Fi may block devices from reaching each other. If your phone is managed, your administrator may restrict certificates.</p>
      <p>For a certificate warning, go back. Check the certificate name <b>${name}</b>${iphone ? ' and enable full trust in Settings' : ' under Trusted credentials → User'}. Never continue past a warning.</p>
      ${backup ? button(new URL('/setup/ready', backup).href, 'Try the TV’s local IP address') : ''}
    </details>
    <details><summary>Remove trust later</summary><p>${iphone ? 'Settings → General → VPN &amp; Device Management. Select the TV profile and tap Remove Profile.' : 'Search Settings for Trusted credentials. In User, select the TV certificate and choose Remove.'} Remove only <b>${name}</b>.</p></details>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${title} · TV OS</title><style>${style}</style></head>
  <body><main><header><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="3" width="20" height="15" rx="3"/><path d="m10 7 5 3.5-5 3.5zM8 21h8"/></svg> TV OS <span>Step ${ready ? 3 : install ? 2 : 1} of 3</span></header><h1>${title}</h1>${content}</main></body></html>`;
}

export function serveSetup(req, res, tls, route) {
  if (!tls || req.method !== 'GET') return false;
  if (['/tv-os.crt', '/tv-os.cer'].includes(route)) {
    res.writeHead(200, {
      'Content-Type': 'application/x-x509-ca-cert',
      'Content-Disposition':
        (route.endsWith('.cer') ? 'inline' : 'attachment') + '; filename="' + route.slice(1) + '"',
      'Cache-Control': 'no-store',
    });
    res.end(tls.certificate);
    return true;
  }
  const page = setupPage(tls, route, req.headers['user-agent'] || '', !!req.socket.encrypted);
  if (!page) return false;
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    'Cache-Control': 'no-store',
  });
  res.end(page);
  return true;
}
