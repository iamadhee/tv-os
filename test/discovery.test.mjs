import test from 'node:test';
import assert from 'node:assert/strict';
import { combine, normalize, parseFeed } from '../discovery.mjs';
import { collections } from '../src/recommend.js';

const movie = {
  service: 'netflix',
  name: 'Dawn',
  kind: 'Movie',
  url: 'https://www.netflix.com/title/12345678',
  image: 'https://dnm.nflximg.net/picture.jpg',
  year: 2024,
  market: 'India',
  rank: 1,
};
const show = {
  service: 'appletv',
  name: 'Light',
  kind: 'Series',
  url: 'https://tv.apple.com/in/show/light/id',
  image: 'https://a.mzstatic.com/image.jpg',
  fresh: true,
};
test('chart cards accept only publisher art and HTTPS links and retain separate ranks', () => {
  const [item] = combine(
    normalize([
      movie,
      movie,
      { ...show, url: 'https://tv.apple.com.example.org/other' },
      { ...show, image: 'http://a.mzstatic.com/image.jpg' },
    ]).concat(normalize([{ ...movie, market: 'Global', rank: 4 }])),
  );
  assert.deepEqual(
    item.charts.map((c) => [c.market, c.rank]),
    [
      ['India', 1],
      ['Global', 4],
    ],
  );
  assert.equal(
    normalize([
      { ...show, url: 'http://tv.apple.com/' },
      { ...movie, url: 'https://test@www.netflix.com/' },
    ]).length,
    0,
  );
});
test('service filters leave universal search and saved titles intact across chart changes', () => {
  const [a, b, c] = normalize([movie, show, { ...movie, name: 'After', url: movie.url + '1' }]);
  const prefs = [
    { id: 'provider-netflix', liked: true },
    { id: a.id, liked: true, title: a },
  ];
  const result = collections([b, c], prefs, '');
  assert.deepEqual(
    result.spotlight.map((t) => t.id),
    [c.id],
  );
  assert.equal(result.shelves[0][0], 'For you');
  assert.equal(result.shelves[0][1][0].id, c.id);
  assert.equal(result.watchlist[0].id, a.id);
  assert.equal(collections([b, c], prefs, 'light').results[0].id, b.id);
});
test('Netflix show entries use the series page and never run page script', () => {
  const value = {
    data: {
      sample: {
        top10: { weeklyRank: 1, category: 'SERIES' },
        top10Video: { title: 'Dawn', videoId: 100 },
        artwork: { storyArt: { urls: [{ url: movie.image }] } },
        displayVideo: { video: { parentShow: { videoId: 12345678 } } },
      },
    },
  };
  const html =
    "netflix.reactContext.models.graphql = JSON.parse('" + JSON.stringify(value) + "'); throw Error()";
  assert.equal(parseFeed('indiaSeries', html)[0].url, movie.url);
});
test('Prime links retain their publisher path without tracking parameters', () => {
  const entity = {
    entityType: 'Movie',
    title: 'Sunrise',
    link: { url: '/detail/ABC123?ref=campaign' },
    images: { cover: { url: 'https://m.media-amazon.com/s.jpg' } },
  };
  const page = {
    init: { preparations: { body: { containers: [{ title: 'Latest TV', entities: [entity] }] } } },
  };
  const [card] = parseFeed('prime', '<script>' + JSON.stringify(page) + '</script>');
  assert.equal(card.url, 'https://www.primevideo.com/detail/ABC123');
  assert.equal(card.fresh, true);
});
test('Apple TV titles use canonical links, poster templates and source rankings', () => {
  const item = {
    title: show.name,
    type: 'Show',
    ordinal: '2',
    contextAction: { url: show.url + '?campaign=123' },
    artwork: { template: 'https://a.mzstatic.com/cover/{w}x{h}.{f}' },
  };
  const page = { data: [{ data: { shelves: [{ title: 'Top 10 Shows', items: [item] }] } }] };
  const [card] = parseFeed('apple', '<script>' + JSON.stringify(page) + '</script>');
  assert.equal(card.url, show.url);
  assert.equal(card.image, 'https://a.mzstatic.com/cover/500x750.jpg');
  assert.equal(card.charts[0].rank, 2);
});
test('SonyLIV requires a matching public title link for each record', () => {
  const metadata = {
    contentId: 101,
    title: 'Morning',
    emfAttributes: { landscape_thumb: 'https://img.slivcdn.com/cover.jpg' },
  };
  const assets = { containers: [{ metadata }, { metadata: { ...metadata, contentId: 102 } }] };
  const page = { landingpagedata: { resultObj: { containers: [{ assets }] } } };
  const cards = parseFeed(
    'sony',
    '<a href="/movies/morning-101">Morning</a>\nwindow.INITIAL_STATE = ' + JSON.stringify(page) + '\n',
  );
  assert.deepEqual(
    cards.map((t) => t.url),
    ['https://www.sonyliv.com/movies/morning-101'],
  );
});
