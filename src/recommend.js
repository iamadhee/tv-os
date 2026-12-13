export const providers = {
  netflix: 'Netflix',
  primevideo: 'Prime Video',
  appletv: 'Apple TV',
  sonyliv: 'SonyLIV',
};
const matches = (item, query) =>
  [item.name, item.kind, item.year, item.genre, providers[item.service]]
    .join(' ')
    .toLocaleLowerCase()
    .includes(query);
const byRank = (market, items) =>
  items
    .filter((t) => t.charts.some((c) => c.market === market))
    .sort(
      (a, b) =>
        a.charts.find((c) => c.market === market).rank - b.charts.find((c) => c.market === market).rank,
    );

// Interleave services so the largest source cannot occupy the whole shelf.
function mix(items) {
  const groups = Object.keys(providers).map((service) => items.filter((t) => t.service === service));
  const rows = [];
  for (let i = 0; i < Math.max(...groups.map((g) => g.length)); i++)
    for (const group of groups) if (group[i]) rows.push(group[i]);
  return rows;
}

export function collections(items, history, query) {
  const saved = new Set(history.filter((h) => h.liked).map((h) => h.id));
  const services = Object.keys(providers).filter((s) => saved.has('provider-' + s));
  const available = items.filter((t) => !services.length || services.includes(t.service));
  const lookup = new Map(items.map((t) => [t.id, t]));
  for (const h of history) if (h.title && !lookup.has(h.id)) lookup.set(h.id, h.title);
  const signals = history.filter((h) => lookup.has(h.id) && (h.liked || h.played));
  const scores = new Map();
  const attributes = (t) => [t.service, t.kind, t.genre].filter(Boolean);
  for (const h of signals.slice(0, 30)) {
    for (const attr of attributes(lookup.get(h.id)))
      scores.set(attr, (scores.get(attr) || 0) + (h.liked ? 3 : 1));
  }
  const excluded = new Set(signals.map((h) => h.id));
  const score = (item) => attributes(item).reduce((sum, attr) => sum + (scores.get(attr) || 0), 0);
  const recommendations = mix(available)
    .filter((t) => !excluded.has(t.id) && score(t) > 0)
    .sort((a, b) => score(b) - score(a));
  const india = byRank('India', available);
  const global = byRank('Global', available);
  const fresh = mix(available.filter((t) => t.fresh));
  const spotlight = mix(available.filter((t) => t.backdrop)).slice(0, 5);
  if (!spotlight.length) spotlight.push(...available.slice(0, 5));
  const shelves = [
    ['For you', recommendations],
    ['Trending in India', india],
    ['New releases', fresh],
    ['Trending globally', global],
    ...Object.entries(providers).map(([id, name]) => [name, available.filter((t) => t.service === id)]),
  ].filter(([, list]) => list.length);
  return {
    spotlight,
    shelves,
    services,
    saved,
    results: query ? mix(items.filter((t) => matches(t, query))) : [],
    watchlist: [...lookup.values()].filter((t) => saved.has(t.id) && matches(t, query)),
    recent: signals
      .filter((h) => h.played)
      .map((h) => lookup.get(h.id))
      .filter((t) => matches(t, query)),
  };
}
