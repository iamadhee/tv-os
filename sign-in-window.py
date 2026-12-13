"""Recognize the destination of our temporary Chrome window, without accessing a page."""
import re
import sys
import time

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi, GLib

# Match only known destination titles. Sign-in prompts, account choosers and
# verification challenges must stay open until the user finishes or presses Home.
DESTINATIONS = {
    "spotify": re.compile(r"Spotify [-–—] Web Player(?:: .+)?|Account overview [-–—] Spotify", re.I),
    "google": re.compile(r"(?:Home [-–—] )?Google Account", re.I),
}
BROWSER = re.compile(r" [-–—] (?:Google Chrome|Chromium|Brave)$")


def landed(pid, provider):
    root = Atspi.get_desktop(0)
    for i in range(root.get_child_count()):
        app = root.get_child_at_index(i)
        if not app or app.get_process_id() != pid:
            continue
        for j in range(app.get_child_count()):
            window = app.get_child_at_index(j)
            if window and window.get_role() == Atspi.Role.FRAME:
                title = BROWSER.sub("", window.get_name() or "")
                if DESTINATIONS[provider].fullmatch(title):
                    return True
    return False


def watch(pid, provider):
    Atspi.set_timeout(150, 150)
    loop = GLib.MainLoop()
    since = None

    def poll():
        nonlocal since
        try:
            ready = landed(pid, provider)
        except GLib.Error:
            ready = False
        if not ready:
            since = None
        elif since is None:
            since = time.monotonic()
        elif time.monotonic() - since >= 2.5:
            loop.quit()
            return False
        return True

    GLib.timeout_add(750, poll)
    loop.run()


if __name__ == "__main__":
    watch(int(sys.argv[1]), sys.argv[2])
