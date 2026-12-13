# Contributing to TV OS

Start with a small change that someone can test on a TV or phone. A clear reproduction, a documentation correction or a keyboard navigation fix is a useful first contribution.

## Set up a checkout

Use a Linux desktop with Git, Node.js 22.13 or newer, npm, OpenSSL and Google Chrome. Set `TV_OS_BROWSER` to the path of another Chromium-family executable if needed. The end-to-end suite uses FFmpeg to generate a test audio file. The Debian build needs `dpkg-deb`.

1. [Fork the repository](https://github.com/iamadhee/tv-os/fork).
2. Replace `YOUR-USERNAME` below with your GitHub username.

```sh
git clone https://github.com/YOUR-USERNAME/tv-os.git
cd tv-os
git remote add upstream https://github.com/iamadhee/tv-os.git
git switch -c fix/remote-focus
npm ci
```

## Run an isolated instance

```sh
npm run sandbox
```

From a second terminal in the same checkout, launch the TV.

```sh
TV_OS_PORT=44173 node bin/tv-os.mjs open
```

Open [the browser remote](http://127.0.0.1:44173/remote) in another browser window. The sandbox uses loopback and stores test data in the ignored `.dev/` directory. Restart it after editing the code. Use `TV_OS_OFFLINE=1 npm run sandbox` to skip external catalogue requests. For a real phone, follow [the HTTPS setup guide](docs/https.md) using a separate test profile.

## Find the right files

| Area | Start here |
| --- | --- |
| Home, focus and directional navigation | [App.jsx](src/App.jsx), [navigation.js](src/navigation.js) |
| Phone controls and typing | [RemoteApp.jsx](src/RemoteApp.jsx), [LiveKeyboard.jsx](src/LiveKeyboard.jsx) |
| Web app catalogue and artwork | [apps.js](src/apps.js), [artwork sources](docs/app-artwork.md) |
| Live directories, local playback and streaming discovery | [Provider guide](docs/providers.md), [Player.jsx](src/Player.jsx) |
| API, browser isolation and pairing | [server.mjs](server.mjs), [browser.mjs](browser.mjs), [https.mjs](https.mjs) |
| Shared styles and interaction patterns | [Design system](docs/design-system.md), [design tokens](src/design/tokens.css) |

For a web app, add a stable ID and direct HTTPS URL to `STORE`. Include the publisher source and permission information for new artwork. Use synthetic test records for providers. Keep desktop-wide input opt-in and preserve the default isolation between TV commands and unrelated desktop windows.

## Check your work

| Command | What it checks |
| --- | --- |
| `npm run check` | Host syntax, automated tests, browser isolation and shared design rules |
| `npm run build` | Production frontend and bundled library notices |
| `npm run e2e` | A fresh package install, phone pairing, keyboard, navigation, playback, recovery and uninstall |
| `npm run deb` | Debian package assembly |
| `TV_OS_OFFLINE=0 npm run e2e` | Optional live provider checks that depend on network and region |

The end-to-end test needs port 44493 and starts a temporary LAN host with a muted headless browser. It captures desktop input in a test log. Use a trusted test network. For sign-in changes, run `node scripts/sign-in-desktop.mjs` in a graphical Linux session with Python 3, PyGObject and AT-SPI. It uses temporary browser profiles and local pages.

For interface work, try a 1280×720 TV and a 390×844 phone, then rotate the phone. Check arrow keys, Enter, Escape, touch, focus return, reduced motion, a failed source and reconnection. Include a regression test for a bug when possible. Use the repository’s Prettier settings for files you change.

## Open a pull request

Commit only the files you intend to share. Check the staged diff for private URLs, pairing codes, screenshots of accounts and generated files.

```sh
git diff --cached
git commit -m "Restore focus after closing the remote keyboard"
git push -u origin HEAD
```

[Open a pull request](https://github.com/iamadhee/tv-os/compare) against `main`. Describe the problem, how to reproduce it and what changed. List the checks you ran and any untested hardware. For visual changes, include screenshots from a demo profile. Keep unrelated improvements in separate pull requests.

For a security issue, follow [SECURITY.md](SECURITY.md) before opening a public issue or pull request.
