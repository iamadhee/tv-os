# Adding a directory

The provider registry is the `catalog` switch in `media.mjs`. A provider runs on the host and returns plain records. Register its short source name in the `directories` list in `src/Discover.jsx`. For an online provider add its name to the offline exclusion list in `media.mjs` too.

```js
{
  id: 'example-station-42',
  kind: 'Radio',
  name: 'Example station',
  country: 'BR',
  language: 'pt',
  genre: 'Jazz',
  image: 'https://example.org/logo.png',
  url: 'https://example.org/stream.mp3',
  hls: false
}
```

Use a stable, namespaced ID up to 100 characters. Favourites and progress are keyed by ID. Supported kinds are **Live TV**, **Radio**, **Music** and **Local**. Use ISO country and language codes when available. Music can include an artist. A live channel can include a guide ID that matches the XMLTV channel attribute. Set `hls` for HLS manifests.

Use `cached(name, loader)` to combine concurrent requests, reuse a successful response for six hours and fall back to the last response on network failure. Keep credentials on the host. Return browser-playable URLs, respect regional restrictions, and document source terms and attribution. Never include a private subscription playlist or account key in a patch.

Test missing metadata, stale data, broken streams, duplicate entries and at least one playable item. Browser HLS playback requires compatible codecs and cross-origin access on the manifest and segments. Check the TV and phone against the same catalogue ID.

## Adding a streaming collection

Streaming titles open a publisher's title page. Keep these separate from the built-in player directories. Register a fixed public URL and parser in `discovery.mjs`. Read structured metadata without executing scripts, sending viewer cookies or embedding credentials. Check the source terms, regional coverage and artwork usage before contributing a feed.

Return a service ID, name, kind (`Movie` or `Series`), canonical HTTPS title URL and artwork URL. Register allowed title and image hosts in `origins`. Add the service name to `src/recommend.js` and reuse its app ID for BrandIcon. The normalizer hashes the canonical URL for library IDs. Drop tracking parameters before normalization. Only set a chart market, week, rank or new release flag if supported by the source.

Use small synthetic fixtures in `test/discovery.test.mjs`. Check duplicate chart appearances, expired entries, absent images and invalid URLs. Use `TV_OS_OFFLINE=0 npm run e2e` to run the network-dependent installation and UI tests. Avoid committing publisher pages, poster files or viewing history.
