#!/bin/bash
set -eu
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
version=$(node -p "require('./package.json').version")
# Capture desktop events without sending clicks or keystrokes to the developer's session.
export TV_OS_ENABLE_DESKTOP=1 TV_OS_DESKTOP_LOG="$stage/input.log"
cat > "$stage/ydotool" <<'SH'
#!/bin/sh
echo "$*" >> "$TV_OS_DESKTOP_LOG"
if [ "$1" = type ]; then cat >> "$TV_OS_DESKTOP_LOG"; fi
SH
chmod +x "$stage/ydotool"
export PATH="$stage:$PATH"
npm pack --pack-destination "$stage" >/dev/null
npm install --prefix "$stage" --omit=dev "$stage/tv-os-$version.tgz"
export TV_OS_TEST_BROWSER=$(command -v "${TV_OS_BROWSER:-google-chrome}")
export TV_OS_OFFLINE="${TV_OS_OFFLINE:-1}"
export TV_OS_DATA_DIR="$stage/state" XDG_CONFIG_HOME="$stage/config" TV_OS_PORT=44493 TV_OS_BROWSER="$stage/headless" TV_OS_MEDIA_DIR="$stage/media" TV_OS_M3U="$stage/tv.m3u" TV_OS_XMLTV="$stage/tv.xml"
mkdir "$stage/media"
ffmpeg -loglevel error -f lavfi -i sine=frequency=220:duration=75 "$stage/media/Test.wav"
cat > "$stage/headless" <<'SH'
#!/bin/sh
# The test window only records the public destination. A user completes login in a real browser.
case "$*" in
  *--new-window*)
    printf '%s\n' "$@" > "$TV_OS_DATA_DIR/manual-window"
    if [ -e "$TV_OS_DATA_DIR/wait-for-home" ]; then exec sleep 45; fi
    exec sleep 2;;
esac
exec "${TV_OS_TEST_BROWSER:-google-chrome}" --headless=new --mute-audio "$@"
SH
chmod +x "$stage/headless"
echo '#EXTM3U
#EXTINF:-1 tvg-id="sample",Example
http://127.0.0.1:44493/missing.mp4' > "$TV_OS_M3U"
echo '<tv><programme channel="sample" start="20240101000000 +0000" stop="20500101000000 +0000"><title>Demo show</title></programme></tv>' > "$TV_OS_XMLTV"
"$stage/node_modules/.bin/tv-os" serve --lan &
pid=$!
trap 'kill "$pid" || true; rm -rf "$stage"' EXIT
curl -fsS --retry 5 --retry-delay 1 --retry-connrefused "http://127.0.0.1:$TV_OS_PORT/" >/dev/null
kill -0 "$pid"
TV_OS_BROWSER="$TV_OS_TEST_BROWSER" node scripts/e2e.mjs
kill "$pid"
wait "$pid" || true
trap 'rm -rf "$stage"' EXIT
npm uninstall --prefix "$stage" tv-os
test ! -e "$stage/node_modules/.bin/tv-os"
test -f "$stage/state/library.sqlite"
