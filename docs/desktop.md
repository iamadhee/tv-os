# Start TV OS with a Linux desktop

For a desktop with systemd user services, save the following in `~/.config/systemd/user/tv-os.service`. Replace `/path/to/tv-os` with the output of `command -v tv-os`. Include `--lan` if you want to pair a phone. The user service needs access to your graphical session environment.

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
