const MI_BUILD = '72';
const MI_CACHE_NAME = `mi-cache-${MI_BUILD}`;
const asset = (name) => new URL(name, self.registration.scope).href;
const versioned = (name) => asset(name + '?v=' + MI_BUILD);
const manifest = asset('manifest.json');
const fields = new Set(
  Array.from({ length: 16 }, (_, i) => 2011 + i)
    .filter((year) => year !== 2020)
    .map((year) => versioned('data/csvs/mi_' + year + '_official.csv'))
);
const shell = [
  asset('index.html'),
  asset('detail.html'),
  asset('scorecard.html'),
  asset('matchup.html'),
  asset('about.html'),
  versioned('assets/about.css'),
  manifest,
  ...[
    'bookmark.js',
    'entry.js',
    'monitor.js',
    'branding.js',
    'format.js',
    'history.js',
    'leaders.js',
    'scorecard.js',
    'scorecard.css',
    'theme.js',
    'upset.js',
    'results.css',
    'results.js',
    'tips.css',
    'tips.js',
    'impact.css',
    'impact.js',
    'impact-ui.js',
    'home.css',
    'home.js',
    'fields.json',
    'compact.css',
    'touch.css',
    'compact.js',
    'style.css',
    'night-game.css',
    'controls.css',
    'matchup.css',
    'field.js',
    'model.js',
    'language.js',
    'display.js',
    'app.js',
  ].map((name) => versioned('courtside/' + name)),
  ...['Inter_400Regular', 'Inter_700Bold', 'BarlowCondensed_700Bold', 'BarlowCondensed_700Bold_Italic'].map(
    (name) => asset('courtside/' + name + '.woff2')
  ),
  ...[
    'madness_index.js',
    'copy.json',
    'data/branding/team_branding.json',
    'data/metadata/seed_displacement_benchmarks.json',
  ].map(versioned),
  versioned('assets/img/logos/mi.svg'),
  asset('courtside/inter-LICENSE.txt'),
  asset('courtside/barlow-condensed-LICENSE.txt'),
  ...[
    'favicon.svg',
    'madness-index-home-logo.png',
    'mi-app-icon-192.png?rev=fbe7d00e412b',
    'mi-app-icon-512.png?rev=fc94f0b27c99',
  ].map((name) => asset('assets/img/logos/' + name)),
];

// The published school index doubles as the list of available future seasons.
// Never request or cache an unannounced season during installation.
function expandedFields(archive) {
  return Object.keys(archive)
    .filter((y) => /^\d{4}$/.test(y) && Number(y) >= 2027)
    .map((y) => versioned('data/csvs/mi_' + y + '_official.csv'));
}
function isOfficialField(url) {
  const year = /\/mi_(\d{4})_official\.csv\?/.exec(url)?.[1];
  return (
    fields.has(url) || (Number(year) >= 2027 && url === versioned('data/csvs/mi_' + year + '_official.csv'))
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(MI_CACHE_NAME);
      // Activate only after every required response has arrived.
      await cache.addAll([...shell, ...fields].map((url) => new Request(url, { cache: 'reload' })));
      const index = await caches.match(versioned('courtside/fields.json'), { cacheName: MI_CACHE_NAME });
      const expanded = expandedFields(await index.json());
      if (expanded.length) {
        await cache.addAll(expanded.map((url) => new Request(url, { cache: 'reload' })));
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => /^mi-cache-\d+$/.test(name) && name !== MI_CACHE_NAME)
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

// A reachable server can still be unavailable. Only recover transient failures
// for known pages and official fields. Keep permanent errors such as a missing field visible.
async function networkFirst(req, cache, page) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let response;
  try {
    response = await fetch(req, {
      cache: page ? 'no-cache' : 'no-store',
      signal: controller.signal,
    });
    if (response.status < 500 && ![408, 429].includes(response.status)) return response;
  } catch {
    // A network failure or timeout uses the same cache path as an outage.
  } finally {
    clearTimeout(timer);
  }
  const saved = await cache.match(page ? asset(page) : req);
  if (!saved) return response || Response.error();
  if (page) return saved;
  return new Response(saved.body, {
    headers: { 'Content-Type': 'text/csv', 'X-MI-Offline': '1' },
  });
}

async function serve(req) {
  const cache = await caches.open(MI_CACHE_NAME);
  if (req.mode === 'navigate') {
    const page =
      new URL(req.url).pathname.slice(new URL(self.registration.scope).pathname.length) || 'index.html';
    if (
      ![
        'index.html',
        'matchup.html',
        'scorecard.html',
        'detail.html',
        'about.html',
        'courtside/inter-LICENSE.txt',
        'courtside/barlow-condensed-LICENSE.txt',
      ].includes(page)
    )
      return fetch(req);
    return networkFirst(req, cache, page);
  }
  // The field loader only refreshes this cache after successful validation.
  if (isOfficialField(req.url)) return networkFirst(req, cache);
  // Older installations can request manifest.json?v=<build>. Only the
  // manifest has a stable cache key. Keep icon revision queries distinct.
  const hit = await cache.match(req.url.split('?')[0] === manifest ? manifest : req);
  if (hit) return hit;
  const response = await fetch(req);
  if (response.ok && response.type === 'basic' && req.destination === 'image') {
    await cache.put(req, response.clone()).catch(() => {});
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method === 'GET' && req.url.startsWith(self.registration.scope)) {
    event.respondWith(serve(req));
  }
});
