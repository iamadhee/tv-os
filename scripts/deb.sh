#!/usr/bin/env bash
set -euo pipefail
version=$(node -p "require('./package.json').version")
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
npm pack --pack-destination "$stage" >/dev/null
root="$stage/deb"
install -d "$root/DEBIAN" "$root/usr/lib/tv-os" "$root/usr/bin" "$root/usr/share/applications" "$root/usr/share/icons/hicolor/192x192/apps"
tar -xzf "$stage/tv-os-$version.tgz" --strip-components=1 -C "$root/usr/lib/tv-os"
cp package-lock.json "$root/usr/lib/tv-os/"
npm ci --prefix "$root/usr/lib/tv-os" --omit=dev --ignore-scripts
install -d "$root/usr/share/doc/tv-os"
cat LICENSE NOTICE "$root/usr/lib/tv-os/dist/third-party.txt" > "$root/usr/share/doc/tv-os/copyright"
ln -s ../lib/tv-os/bin/tv-os.mjs "$root/usr/bin/tv-os"
install -m644 public/tv-os-192.png "$root/usr/share/icons/hicolor/192x192/apps/tv-os.png"
cat > "$root/DEBIAN/control" <<CONTROL
Package: tv-os
Version: $version
Architecture: all
Maintainer: TV OS contributors
Section: video
Priority: optional
Depends: nodejs (>= 22.13.0), google-chrome-stable | chromium | chromium-browser | brave-browser
Recommends: wireplumber, openssl, python3-gi, gir1.2-atspi-2.0
Description: Fullscreen streaming launcher with a paired phone remote
CONTROL
cat > "$root/usr/share/applications/tv-os.desktop" <<'DESKTOP'
[Desktop Entry]
Name=TV OS
Type=Application
Icon=tv-os
Exec=/usr/bin/tv-os desktop
Categories=AudioVideo;Video;
Terminal=false
DESKTOP
dpkg-deb --root-owner-group --build "$root" "tv-os_${version}_all.deb"
