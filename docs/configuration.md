# Configuration

Set these variables in the environment that starts the host. Restart the host after a change. If you change the HTTP port, set the same value when running `tv-os open`.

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
| `TV_OS_REMOTE_URL` | Preferred LAN IPv4 address and `/remote` | Override the advertised HTTP address. Include `/remote`. The built-in HTTPS LAN service uses the hostname on its certificate. |
| `TV_OS_DATA_DIR` | `${XDG_STATE_HOME:-~/.local/state}/tv-os` | App list and dedicated streaming browser profile. |
| `TV_OS_BROWSER` | First installed Chrome, Chromium, or Brave | Absolute browser executable path or command name. |
| `TV_OS_REMOTE_KEY` | Generated per transport | Override the saved control credential. Keep it long and random. TV OS generates the six-digit codes separately. See [Revoking access](#revoking-access). |
| `TV_OS_ENABLE_DESKTOP` | `0` | Set to `1` to enable the [system cursor and laptop keyboard](desktop.md#one-system-cursor) with ydotool. |
| `TV_OS_BLUETOOTH_DEVICE` | Unset | Optional previously paired audio device address. Uses `bluetoothctl`. |
| `TV_OS_BLUETOOTH_NAME` | `Bluetooth audio` | Display name for that audio device. |
| `TV_OS_ENABLE_POWER` | `0` | Set to `1` to expose suspend, restart, and shutdown through the paired remote. Uses host `systemctl` permissions. |

Volume and mute use PipeWire's `wpctl` on the host. The browser profile persists across restarts and has its own streaming logins. For a pre-package installation, copy its `data/apps.json` to the configured data directory before launching. See [Linux desktop integration](desktop.md) for startup examples.

Open **Phone remote** on the host to issue a one-time code. Scanning the QR link or entering the six digits exchanges that code for a saved credential. Closing the pairing dialog cancels a pending code. Successful pairings persist after the dialog closes.

The plain HTTP remote is intended for a trusted local network. The pairing key is a shared bearer credential and is sent over that connection. Use a correctly configured HTTPS endpoint for encrypted transport. Do not forward the LAN port to the public Internet. A reverse proxy should keep the public Host and Origin information when forwarding requests.

## Revoking access

TV OS uses one shared key per transport. Rotating it disconnects all paired phones. Stop the host first. If you supply `TV_OS_REMOTE_KEY`, replace it with a new random value in the host environment. Otherwise move the generated key for your transport out of the configuration folder.

```sh
# For the HTTPS remote
config_dir="${XDG_CONFIG_HOME:-$HOME/.config}/tv-os"
mv "$config_dir/remote-key-https" "$config_dir/remote-key-https.old-$(date +%s)"
```

For a plain HTTP host, use `remote-key` in place of `remote-key-https` in both paths. Restart the service and pair the phones you still trust. Keep the previous keys private and never reuse them.

## State and backups

The state directory holds `apps.json`, `library.sqlite`, the `browser/` profile and, when enabled, `https/`. Stop the host before backing it up. Treat the profile and TLS material as private. A backup can include active streaming logins. Keep it outside the source checkout.
