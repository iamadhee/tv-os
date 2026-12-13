import { execFile } from 'node:child_process';

// Linux input event codes. Window management and launching stay in browser.mjs.
const keys = new Map(
  Object.entries({
    up: 103,
    down: 108,
    left: 105,
    right: 106,
    enter: 28,
    tab: 15,
    esc: 1,
    backspace: 14,
    space: 57,
    back: 158,
    forward: 159,
    fullscreen: 87,
    play_pause: 164,
    seek_back: 165,
    seek_fwd: 163,
  }),
);

function run(args, input = '') {
  return new Promise((resolve, reject) => {
    const child = execFile('ydotool', args, { timeout: 10000 }, (error) => {
      if (error) reject(new Error('Desktop input unavailable. Check ydotoold.'));
      else resolve();
    });
    child.stdin.on('error', reject);
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

export function createDesktop(send = run) {
  return {
    move: (dx, dy) => send(['mousemove', '--', String(dx), String(dy)]),
    click: (button) => send(['click', button === 'right' ? '0xC1' : '0xC0']),
    scroll: (dy) => send(['mousemove', '--wheel', '--', '0', String(-dy)]),
    key(name) {
      const code = keys.get(name);
      if (!code) throw new Error('Unsupported desktop key');
      return send(['key', code + ':1', code + ':0']);
    },
    type(text) {
      if (!/^[ -~]{1,500}$/.test(text))
        throw new Error('Desktop keyboard supports printable US English characters only');
      return send(['type', '-d', '3', '-H', '3', '-e', '0', '-f', '-'], text);
    },
  };
}
