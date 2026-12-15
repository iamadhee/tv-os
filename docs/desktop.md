# Start TV OS with a Linux desktop

For a desktop with systemd user services, save the following in `~/.config/systemd/user/tv-os.service`. Replace `/path/to/tv-os` with the output of `command -v tv-os`. This example serves the [HTTP remote](../README.md#pair-a-phone) on your trusted private network. Remove `--lan` for a local-only host. To enable encryption, add `Environment=TV_OS_HTTPS_PORT=4174` under `[Service]` and follow the [HTTPS guide](https.md). The user service needs access to your graphical session environment.

```ini
[Unit]
Description=TV OS
After=graphical-session.target
PartOf=graphical-session.target

[Service]
ExecStart=/path/to/tv-os serve --lan
Restart=on-failure

[Install]
WantedBy=graphical-session.target
```

Run `systemctl --user daemon-reload` and `systemctl --user enable --now tv-os.service`. You can add configuration with `systemctl --user edit tv-os.service` using the `Environment=` directive under `[Service]`.

For an application menu shortcut, save this as `~/.local/share/applications/tv-os.desktop` and use the same executable path.

```ini
[Desktop Entry]
Type=Application
Name=TV Home
Comment=Open the fullscreen TV launcher
Exec=/path/to/tv-os open
Icon=video-display
Terminal=false
Categories=AudioVideo;Video;
```

TV OS uses the display chosen by your compositor. Move the TV window to your preferred display using the desktop window controls. The built-in player offers an audio output selector when the browser exposes multiple named devices. The phone volume control adjusts the system default sink.

Chromium is started as your desktop user. When using Node from a version manager, ensure the systemd service can find Node, or use an absolute Node path followed by the package's `bin/tv-os.mjs` path in `ExecStart`.

## One system cursor

On Linux hosts with ydotool 1.x, run ydotoold with access to the current graphical session and a private socket accessible by your user. Verify that `ydotool mousemove -- 0 0` succeeds. Set `TV_OS_ENABLE_DESKTOP=1` in the TV OS host environment and restart the service. For systemd, use a user service override.

```ini
[Service]
Environment=TV_OS_ENABLE_DESKTOP=1
```

Refresh the paired remote. **Trackpad** moves the same cursor as a physical mouse across TV OS and other apps. Tap to click, tap with two fingers for right-click and slide with two fingers to scroll. This also works when the TV window is closed.

Keyboard, D-pad and playback buttons initially control TV OS. Select **Laptop** above the D-pad or in **Keyboard** to send keys to the focused window and media controls to the system player. If TV Home is closed, opening **Keyboard** selects Laptop. Desktop typing supports printable characters on a US English layout. Select **TV** or open TV Home to return keys to TV OS. App launches and closing the TV window always use the TV browser.

Enable this only on a trusted network with trusted paired devices. Anyone with the pairing key can control your desktop, including typing into a focused terminal. Use [HTTPS](https.md) before pairing. Plain HTTP is unencrypted. Remove the setting and restart to restore TV-only input.
