# Using TV OS

Start with the [installation guide](../README.md#installation). The TV window and a paired remote share the same app list and library.

## Control the TV

| Action | On the TV | On the phone |
| --- | --- | --- |
| Move and select | Arrow keys and Enter | D-pad and OK |
| Move the pointer | Mouse | Drag on Trackpad, tap to click, tap with two fingers for right-click, slide with two fingers to scroll |
| Search | Press `/` on Home or Apps | Tap Search to browse on the phone, or Keyboard to type on the TV |
| Leave a panel | Escape | Back on the control screen, or Close on a phone panel |
| Return to the launcher | Select Home in the launcher or run `tv-os open` | Tap Home, even if the TV window is closed |

**Store → Add website** saves an HTTPS shortcut. To open a link once, paste it into **Apps** on the remote. Use **Apps → Edit apps** on the TV to remove a shortcut. Installing a web app adds a launcher entry. Its publisher handles accounts, playback and regional availability.

## Type from the phone

Select the target field, open **Keyboard** and start typing. Edits are sent immediately. The return button sends Enter. On TV Home, typing starts a search when no other text field is active. Choose a layout manually if the site cannot expose a field hint. Private mode masks the phone display. Type passwords directly on the computer.

If you enable [desktop control](desktop.md#one-system-cursor), check the **TV** or **Laptop** selector first. Laptop mode sends keys to the focused desktop window. When the TV window is closed, opening Keyboard selects Laptop automatically. Home restores TV controls. Laptop typing currently supports printable US English characters. The trackpad controls the system cursor in either mode when desktop control is enabled.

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

## Play your own files

Start the host with a directory you want to share. All paired phones can access the supported media in this folder and its subfolders.

```sh
TV_OS_MEDIA_DIR="$HOME/Videos" TV_OS_HTTPS_PORT=4174 tv-os serve --lan
```

Open **Library → On this device**. The scanner recognizes MP4, WebM, MP3, Ogg, WAV, M4A and FLAC. Playback depends on browser codec support.

For a local channel list and programme guide, use paths to your own files. M3U stream URLs must be absolute HTTP or HTTPS URLs. Match each `tvg-id` to the XMLTV channel identifier.

```sh
TV_OS_M3U="$HOME/TV/channels.m3u" TV_OS_XMLTV="$HOME/TV/guide.xml" tv-os serve
```

See [configuration](configuration.md) for all host options and [desktop startup](desktop.md) for automatic launch.
