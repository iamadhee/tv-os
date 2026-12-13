# Project scope

The target user has a Linux computer connected to a TV and still uses that computer as a desktop. A phone on the sofa should be able to open a streaming site, type a title, and control playback without sending keystrokes or mouse movement to whatever the desktop user is doing.

Existing projects already cover substantial parts of this problem.

| Project | Documented overlap |
| --- | --- |
| [LinuxTV](https://github.com/guruswarupa/LinuxTV) | TV-first Linux launcher for apps and sites, with an Android phone remote. |
| [Lounge](https://github.com/JustMrKoala/IPTV-Client) | TV interface with fullscreen web apps, IPTV, and a browser phone remote. |
| [Sofamote](https://github.com/oudajosefu/Sofamote) | Paired browser remote for commercial streaming sites through the focused browser window. |
| [Home-Remote](https://github.com/LoLei/home-remote) | Linux phone remote for system volume and browser media playback through MPRIS. |
| [phone-deck](https://github.com/smit-shah-GG/phone-deck) | Hyprland control deck with shortcuts for the focused app and a desktop-wide virtual trackpad and keyboard. |
| [deckd](https://github.com/jonocodes/deckd) | Context-aware browser controls and trackpad for the focused desktop application. |

The differentiator to validate is a TV-specific browser window that stays independently controllable while the rest of the Linux desktop is in use. This comparison establishes overlap and a direction for testing.

## Acceptance checks

1. Start TV Home in its own fullscreen window and pair a phone using only the QR code.
2. Open TV apps and pasted links from the phone. Home returns to the launcher within the original window, and Back follows its navigation history.
3. Focus a separate browser window or text editor on the host. Send D-pad, text, trackpad, and playback commands from the phone. The TV page responds while the foreground app retains focus and its content stays intact.
4. Close the TV window. The remote reports that it is closed, and tapping Home opens the TV again without closing another window.
5. Repeat on a second Linux machine before making broad distribution or compositor compatibility claims.

Before publishing, review rights and attribution for bundled service marks, and choose a public package and repository name. The default streaming links require whatever accounts and browser support each service normally requires.

## Launcher artwork

The built-in ImageGen tool generated the artwork stored as `public/tv-fjord.webp` using this prompt.

```text
Use case: photorealistic-natural. Asset type: wide 3:2 cinematic TV launcher backdrop. Photoreal Nordic coastal mountains at blue hour, with a bright warm amber band at sunset on the horizon reflected in a still fjord. A prominent serrated ridge rises on the right half, dark foreground water and clean empty navy atmosphere on the left half for white UI copy. Understated premium cinema photography, high detail on the right, natural mist, deep ink blue shadows. No people, type, graphics, logos or watermarks.
```
