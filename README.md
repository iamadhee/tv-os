# TV OS

[![Linux checks](https://github.com/iamadhee/tv-os/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/iamadhee/tv-os/actions/workflows/test.yml)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)

**Turn a Linux computer connected to your TV into a fullscreen media hub. Use your phone as the remote.**

TV OS opens a dedicated Chromium window. By default, typing on the phone and moving its trackpad control that window, even when someone is using another app on the same computer. You can opt into a shared desktop cursor and laptop keyboard.

<p align="center">
  <img src="docs/images/home.jpg" width="77%" alt="TV Home with the Live TV feature, search and installed apps">
  <img src="docs/images/remote.png" width="20%" alt="Phone remote with optional laptop controls, D-pad, playback and volume">
</p>

[Install](#installation) · [Pair a phone](#pair-a-phone) · [Usage](docs/usage.md) · [Configuration](docs/configuration.md) · [Contribute](CONTRIBUTING.md)

## What you can do

- **Watch and listen.** Browse live TV, internet radio and music. Play local files or bring your own M3U playlist and XMLTV guide.
- **Find something to watch.** Browse streaming charts, save titles and open them on the provider’s site. Recommendations use the library on this computer.
- **Make Home yours.** Install web shortcuts from the Store or add an HTTPS website.
- **Control playback from the sofa.** Use a D-pad, trackpad and live keyboard in a mobile browser. The remote can also be added to your phone’s home screen.

TV OS runs on an existing Linux desktop. Streaming services may require an account, subscription or DRM support. Catalogues and playable streams vary by region. See [media sources and coverage](docs/usage.md#watch-and-listen).

## Installation

You need a **Linux graphical session**, **Node.js 22.13 or newer** with npm, Git and a desktop Chromium-family browser. Google Chrome is used for testing. Install OpenSSL for encrypted phone control.

### Try it from source

Run these commands as your desktop user. The first terminal runs the host on this computer only.

```sh
git clone https://github.com/iamadhee/tv-os.git
cd tv-os
npm ci
npm run build
npm start
```

In a second terminal, open the same checkout and launch the fullscreen window.

```sh
cd tv-os
node bin/tv-os.mjs open
```

You should see TV Home. Use the arrow keys and Enter to browse. You can also try the [remote on this computer](http://127.0.0.1:4173/remote). To switch to phone control, stop the first host with Ctrl+C before starting it again in LAN mode.

### Install the CLI for your user

From the checkout after `npm ci`, build and install the local package. The build runs automatically during `npm pack`.

```sh
archive=$(npm pack --silent)
npm install --global --prefix "$HOME/.local" "./$archive"
export PATH="$HOME/.local/bin:$PATH"
tv-os --help
```

Add the PATH line to your shell profile if needed. Use `tv-os serve` and `tv-os open` in separate terminals for local use. To set up automatic startup, see [Linux desktop integration](docs/desktop.md).

### Debian or Ubuntu

With `dpkg-deb` installed, run these commands from the checkout. The system package manager must be able to satisfy the Node.js dependency.

```sh
npm ci
npm run deb
version=$(node -p "require('./package.json').version")
sudo apt install "./tv-os_${version}_all.deb"
```

The **TV OS** menu entry opens Home and starts a LAN host if needed. For encrypted control, start an [HTTPS host](docs/https.md) first.

## Pair a phone

Connect both devices to the same trusted private network. If the desktop launcher has already started a LAN host, skip to step 1. For a source checkout, substitute `node bin/tv-os.mjs` for `tv-os` in both commands.

```sh
# Terminal 1
tv-os serve --lan
```

```sh
# Terminal 2
tv-os open
```

1. Open **Phone remote** on TV Home. Leave the pairing window open.
2. Scan the QR code with your phone camera. Alternatively, open the displayed address in your browser and type the six digits. The remote connects automatically.
3. Tap **Home**, then open **Apps** or choose **Trackpad**. For live typing, focus a text field and tap **Keyboard**.

The code works once and expires after five minutes or five wrong guesses. Choose **Pair another phone** for a second device. Bookmark the remote after pairing. The browser remembers this TV at that address.

Your browser may show [“Not secure”](https://support.google.com/chrome/answer/95617?hl=en) because the default LAN remote uses HTTP without certificate setup. Anyone able to intercept traffic could read commands, typing and the credential that controls your TV. Use trusted Wi-Fi only, keep the port private and type passwords on the computer. For encrypted control, follow the [optional HTTPS guide](docs/https.md). [Desktop control](docs/desktop.md#one-system-cursor) and host power controls are optional and disabled by default.

## Everyday controls

| I want to… | How |
| --- | --- |
| Search across apps and titles | Press `/` on TV Home or tap **Search** on the remote. |
| Add a website | Open **Store → Add website**, enter its address and choose **Add to TV Home**. |
| Play a file or playlist | [Configure local media](docs/usage.md#play-your-own-files) and open **Library** or **Live TV**. |
| Sign in to Spotify or Google | Open **Remote settings** and choose the provider. [Complete sign-in on the computer](docs/usage.md#sign-in-with-google-or-spotify). |
| Return from a website | Tap **Home** to return to the launcher or **Back** for browser history. |
| Type in a laptop app | Enable [desktop control](docs/desktop.md#one-system-cursor), focus the field, then choose **Keyboard → Laptop**. |

## Troubleshooting

- **Home does not open.** Check that the host is running in your graphical session. Set `TV_OS_BROWSER` to the installed browser executable if automatic detection fails.
- **The phone cannot connect.** Check that the host started with `--lan`, both devices can reach each other and the firewall allows the selected ports on your LAN. Reopen **Phone remote** and scan the current QR code if the address changed.
- **The remote asks to pair again.** Use a fresh six-digit code. Switching browser, address or protocol can require pairing again. A previous HTTPS shortcut will not reach an HTTP-only host.
- **Volume controls are unavailable.** Check the host’s default audio output with `wpctl get-volume @DEFAULT_AUDIO_SINK@`. Volume and mute use PipeWire and WirePlumber.
- **A stream fails.** Try another channel. Availability, browser codecs and cross-origin access vary by source.

For more details, see the [usage guide](docs/usage.md), [environment variables and storage](docs/configuration.md) and [security policy](SECURITY.md).

## Update or uninstall

Stop the host before updating. Run `git pull --ff-only`, then repeat your installation method and restart the host. For the user installation, run `npm ci` before packing the update.

Remove a user installation with `npm uninstall --global --prefix "$HOME/.local" tv-os`. For Debian packages, use `sudo apt remove tv-os`. Both keep your library, pairing configuration and browser profile. Remove any [user service](docs/desktop.md) you created and, if you enabled HTTPS, [remove the TV certificate](docs/https.md) from phones you no longer use with it.

## Contributing

Start with [CONTRIBUTING.md](CONTRIBUTING.md) for a private development sandbox, tests and the pull request workflow. Good starting points include [adding a provider](docs/providers.md), improving [TV navigation and phone layouts](docs/design-system.md) and reproducing [open issues](https://github.com/iamadhee/tv-os/issues).

Please [report vulnerabilities privately](https://github.com/iamadhee/tv-os/security/advisories/new). Never attach a pairing QR code, browser profile, credentials or private playlist to a public issue.

## License and credits

Original code is licensed under [Apache-2.0](LICENSE). TV OS is independent of the services it opens. Third-party marks, images and streams belong to their respective owners. See [NOTICE](NOTICE), [artwork sources](docs/app-artwork.md) and [project scope](docs/project-scope.md).
