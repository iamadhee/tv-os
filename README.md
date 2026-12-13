# TV OS

TV OS turns a Linux desktop with a TV attached into a big-screen launcher for websites. Your phone runs a paired remote in its browser. TV Home and the websites you open share a standalone fullscreen Chromium app window.

By default the remote targets that specific browser window. D-pad commands, live typing, and trackpad gestures can reach it while an unrelated desktop app has focus. TV OS does not need a desktop-wide keyboard or mouse injector, elevated privileges, or a separate desktop session.

For a single system cursor across TV OS and desktop apps, enable [desktop control](docs/desktop.md#one-system-cursor). The paired phone trackpad then works even with the TV window closed. Use **TV** or **Laptop** in the remote header or keyboard to choose where keys go.

Open **Store** on the TV or phone to install IMDb or another curated web app. Use **Add website** for your own HTTPS address. These shortcuts open in the fullscreen TV browser. The publisher controls playback, navigation, ads and sign-in.

The remote sends edits as you type. Focus a field, then tap **Keyboard**. Check the highlighted destination before typing. With the TV window closed, a paired desktop-enabled remote opens the keyboard in Laptop mode. TV Home starts a search when you type without selecting a field. The phone requests the field layout without reading its contents. For desktop hints, the host needs Python 3 with PyGObject and AT-SPI. Use the keyboard layout picker for fields that lack accessible metadata, including some embedded frames. Choose **Private** for sensitive entries.

## Sign in with Google or Spotify

For Spotify, choose **Log in** in the web player or use **Remote settings → Spotify sign-in**. In the separate browser, choose **Continue with Google** if [Google is linked to your Spotify account](https://support.spotify.com/us/article/google-login-help/). For YouTube, use **Remote settings → Google sign-in**. Both options are also available from the user icon on TV Home.

TV OS releases its fullscreen browser and opens a normal browser window using the dedicated TV profile. Complete any browser setup and sign in directly on the computer. TV Home returns automatically when the Spotify Web Player or Google Account window title appears and stays visible for a few seconds. Reopen your app from Home. If the browser stays open, press **Home** on the remote or close the sign-in window.

Automatic return requires Python 3, PyGObject and AT-SPI on Linux. The helper checks only the window titles of the temporary browser process. It does not read the page, credentials, URLs or cookies. Localized or changed titles may require the Home button.

[Google may reject software-controlled browsers](https://support.google.com/accounts/answer/7675428?hl=en). The sign-in window has no TV debugging connection. TV OS leaves account verification to Google. Use a local keyboard for passwords. Anyone with access to the shared TV profile may be able to use its signed-in services.

## Discover films and series

Browse Home on the TV or tap **Search** on the remote. Choose **All services** to filter the Home shelves. Clear the selection to show every service. Search covers the full loaded catalogue, including other services. Open **Details** to save a title to **My list**, or open the publisher's title page on the TV. Find saved and recently opened titles in **Library**.

The host reads public charts and collections from Netflix, Prime Video, Apple TV and SonyLIV. Regional charts default to India. The global shelves use Netflix's global English-language charts. Ranks belong to each provider and category. New releases depend on the labels in the published collections. Coverage varies by location and provider, and the catalogue is partial. Playback, accounts, subscriptions and availability are managed by each publisher.

**For you** uses the services, genres and formats of titles saved or opened on this TV. TV OS stores these choices locally and shares them with paired remotes. Opening a title records the launch without tracking playback on the provider's site.

## Watch and listen

Choose **Live TV**, **Radio**, or **Music** to browse free streams. Home search covers installed web apps, directory titles, artists and local media. Pick a featured country for your Home shelves. Save a favourite with the heart. Use the queue button to add an item during playback. The player can collapse while browsing. Opening a third-party web app leaves the built-in player.

The app store installs website shortcuts on TV Home. Manage custom websites in **Apps**. Streaming accounts and availability depend on the service.

| Source | Coverage |
| --- | --- |
| [IPTV-org](https://github.com/iptv-org/iptv) | Public directory of HTTPS HLS channels and feed languages |
| [Radio Browser](https://www.radio-browser.info/) | Popular HTTPS radio streams that passed the directory check |
| [Audius](https://audius.co/) | Up to 100 trending tracks marked streamable and ungated |
| Personal media | Browser-compatible files, local M3U lists and XMLTV programme data |

Directory entries change. Individual streams may be offline, region-restricted, or incompatible with browser playback. Now and next listings require a matching XMLTV guide. Favourites, history and playback positions use SQLite on the host. The browser retrieves streams and images directly from their publishers.

## Install

The host needs Linux, Node.js 22.13 or later, and an installed desktop Chromium-family browser. Chrome is the browser used for local verification. Streaming sites handle their own accounts, playback, regional availability, and DRM. Some sites and Chromium builds have different playback support.

For Debian and Ubuntu, build with `npm ci` and `npm run deb`. Install with `sudo apt install ./tv-os_2.3.3_all.deb` and open TV OS from the application menu. The menu launcher starts a LAN host if needed. Remove the package with `sudo apt remove tv-os`.

For a user installation from a checkout, run the following commands.

```sh
npm ci
npm pack
npm install --global ./tv-os-2.3.3.tgz
```

To update, install the new archive and restart the host. Use `npm uninstall --global tv-os` to remove the npm installation. Both uninstall methods preserve user data.

Run the host as your desktop user from the graphical session.

```sh
tv-os serve --lan
```

In a second terminal, run:

```sh
tv-os open
```

For encrypted phone control, [set up HTTPS](docs/https.md) before pairing. Choose **Phone remote** on TV Home. On the same Wi-Fi, scan the setup code for Android or iPhone instructions. Check the secure connection, then scan the pairing code. If using an HTTP-only host, there is one pairing code. The app list syncs from TV Home. You can also paste any HTTP or HTTPS link into the remote's **Apps** panel. Use **Home** to go back to the launcher.

For local-only operation, use `tv-os serve` without `--lan`. The host then listens on loopback. A phone cannot pair until you enable LAN listening. On a multi-interface host, set `TV_OS_REMOTE_URL` if the automatically selected IPv4 address is unreachable from your phone.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `TV_OS_HOST` | `127.0.0.1` | Listen address. `--lan` listens on all IPv4 interfaces. Keep loopback reachable for the TV browser and CLI. |
| `TV_OS_WINDOW_POSITION` | Unset | Initial browser coordinates such as `1920,0`. Some Wayland compositors assign the display themselves. |
| `TV_OS_MEDIA_DIR` | Unset | Folder of playable media to share with paired devices. |
| `TV_OS_M3U` | Unset | Path to a local extended M3U file with absolute HTTP or HTTPS stream URLs. |
| `TV_OS_XMLTV` | Unset | Path to an uncompressed XMLTV file. Match channel IDs to M3U tvg-id values. |
| `TV_OS_DISCOVERY` | `1` | Set to `0` to skip streaming chart requests and keep live directories enabled. |
| `TV_OS_OFFLINE` | `0` | Set to `1` to skip remote directory downloads. |
| `TV_OS_PORT` | `4173` | Host port. Use the same value for `tv-os serve` and `tv-os open`. |
| `TV_OS_HTTPS_PORT` | Unset | Enable a dedicated HTTPS phone port and block LAN control on the HTTP port. Requires OpenSSL. |
| `TV_OS_REMOTE_URL` | First available LAN IPv4 address and `/remote` | Override the address advertised in the pairing dialog. Include `/remote`. |
| `TV_OS_DATA_DIR` | `${XDG_STATE_HOME:-~/.local/state}/tv-os` | App list and dedicated streaming browser profile. |
| `TV_OS_BROWSER` | First installed Chrome, Chromium, or Brave | Absolute browser executable path or command name. |
| `TV_OS_REMOTE_KEY` | Random key in `${XDG_CONFIG_HOME:-~/.config}/tv-os/remote-key` | Override the shared remote key. Remove the generated file and restart the host to revoke existing pairings. |
| `TV_OS_BLUETOOTH_DEVICE` | Unset | Optional previously paired audio device address. Uses `bluetoothctl`. |
| `TV_OS_BLUETOOTH_NAME` | `Bluetooth audio` | Display name for that audio device. |
| `TV_OS_ENABLE_POWER` | `0` | Set to `1` to expose suspend, restart, and shutdown through the paired remote. Uses host `systemctl` permissions. |

Volume and mute use PipeWire's `wpctl` on the host. The browser profile persists across restarts and has its own streaming logins. For a pre-package installation, copy its `data/apps.json` to the configured data directory before launching. Desktop startup examples are in [docs/desktop.md](docs/desktop.md).

The plain HTTP remote is intended for a trusted local network. The pairing key is a shared bearer credential and is sent over that connection. Use a correctly configured HTTPS endpoint for encrypted transport. Do not forward the LAN port to the public Internet. A reverse proxy should keep the public Host and Origin information when forwarding requests.

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for the isolated sandbox and automated package checks.

```sh
npm ci
npm run build
npm test
npm start
node bin/tv-os.mjs open
```

React renders the TV and remote. The Node host serves the built frontend and handles pairing, the app list, display commands, and optional system integrations. A private Chrome DevTools Protocol pipe connects the host to the TV browser. It uses a single owned page target for navigation and for keyboard and pointer input. No browser debug network port is required.

See [docs/project-scope.md](docs/project-scope.md) for the product gap and the release criteria. Original code is licensed under [Apache-2.0](LICENSE). See [NOTICE](NOTICE) for third-party credits.
