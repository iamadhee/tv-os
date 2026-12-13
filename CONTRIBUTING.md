# Contributing to TV OS

A Linux desktop with Node 22.13 or newer and Google Chrome is enough for the core tests. Install FFmpeg for the package test. To use another Chromium build, set `TV_OS_BROWSER` to its executable path.

## Run a private development instance

```sh
npm ci
npm run sandbox
```

The sandbox binds to loopback on port 44173. It keeps its profile, app list, pairing key and SQLite files under the ignored `.dev/` directory. From another terminal, run `TV_OS_PORT=44173 node bin/tv-os.mjs open`. Visit http://127.0.0.1:44173/remote in another browser to try the controller. Restart the sandbox after edits. Set `TV_OS_OFFLINE=1` to disable directory downloads.

## Pick a first change

Read the [design system](docs/design-system.md) before changing the TV or remote.

- Add a web app in the `STORE` array in `src/apps.js`. Give it a stable ID and a direct HTTPS address. Supply a square publisher icon and record its source in [app artwork](docs/app-artwork.md).
- Add a media provider following [the provider guide](docs/providers.md).
- Improve navigation in `src/navigation.js`. Test with the four arrows, Enter and Escape before submitting.
- Check layout at 1280×720 and 390×844. Verify that long titles, missing artwork, an empty library and a failed source still leave useful controls on screen.

## Verify a change

Run `npm run check` for syntax and browser isolation. Run `npm run e2e` to build and install a temporary package, pair a browser, exercise the store and local player, and uninstall it. The suite generates a test sound, uses temporary state and starts a muted Chrome instance. It needs port 44493. Set `TV_OS_OFFLINE=0` for the optional live network test. External providers may block individual regions.

For a pull request, describe the problem, how to reproduce it, and which checks you ran. Include TV and phone screenshots for visual changes. Exclude profile files, account data, pairing codes and private playlist URLs. Keep provider work independent of desktop input. A remote command should target only the owned TV page unless the user explicitly selected a host control.

For sign-in changes, run `node scripts/sign-in-desktop.mjs` in a Linux graphical session with Python 3, PyGObject and AT-SPI. The test opens Chrome using a temporary profile and local test pages. It checks that the browser stays open during a prompt and that each supported destination restores one fullscreen Home with the same profile. The package test also checks the phone’s Home button during sign-in.
