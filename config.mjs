import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const env = process.env;
const stateRoot = env.XDG_STATE_HOME || path.join(os.homedir(), '.local', 'state');
const configRoot = env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
export const dataDir = path.resolve(env.TV_OS_DATA_DIR || path.join(stateRoot, 'tv-os'));
export const host = env.TV_OS_HOST || '127.0.0.1';
export const port = Number(env.TV_OS_PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error('TV_OS_PORT must be between 1 and 65535');
export const homeUrl = `http://127.0.0.1:${port}`;
export const remoteUrl = env.TV_OS_REMOTE_URL || '';
export const bluetoothDevice = env.TV_OS_BLUETOOTH_DEVICE || '';
export const bluetoothName = env.TV_OS_BLUETOOTH_NAME || 'Bluetooth audio';
export const powerEnabled = env.TV_OS_ENABLE_POWER === '1';
export const profileDir = path.join(dataDir, 'browser');

function findBrowser() {
  if (env.TV_OS_BROWSER) return env.TV_OS_BROWSER;
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'brave-browser']) {
    try {
      return execFileSync('which', [name], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim();
    } catch {
      // Try the next Chromium browser.
    }
  }
  return 'google-chrome';
}

export const browserExecutable = findBrowser();

export function getRemoteKey(secure = false) {
  if (env.TV_OS_REMOTE_KEY) return env.TV_OS_REMOTE_KEY;
  const dir = path.join(configRoot, 'tv-os');
  const file = path.join(dir, secure ? 'remote-key-https' : 'remote-key');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(file, randomBytes(18).toString('base64url') + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
  return fs.readFileSync(file, 'utf8').trim();
}
