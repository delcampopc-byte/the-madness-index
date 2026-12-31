// Replay the actual offline installation against loopback only. This models
// application bytes and concurrent downloads, independent of any CDN or provider.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const { once } = require('node:events');
const { gzipSync } = require('node:zlib');
const vm = require('node:vm');

const clients = 24;
const scope = 'http://127.0.0.1/';
const worker = fs.readFileSync('service-worker.js', 'utf8');
const urls = vm.runInNewContext(worker + '\n[...shell, ...fields, ...expandedFields(archive)]', {
  self: { registration: { scope }, addEventListener() {} },
  URL,
  archive: JSON.parse(fs.readFileSync('courtside/fields.json', 'utf8')),
});
const files = new Map();
let raw = 0,
  compressed = 0;
for (const url of urls) {
  const { origin, pathname, search } = new URL(url);
  assert.equal(origin + '/', scope);
  const body = fs.readFileSync('.' + pathname);
  const gzip = /\.(html|js|css|txt|json|csv|svg)$/.test(pathname);
  const bytes = gzip ? gzipSync(body, { level: 6 }) : body;
  raw += body.length;
  compressed += bytes.length;
  files.set(pathname + search, { bytes, gzip });
}
assert.equal(files.size, urls.length, 'Duplicate offline asset');
console.log('Offline files', files.size, 'raw bytes', raw, 'estimated gzip bytes', compressed);
// Reserve a second shell for the initial navigation and uncached comparisons.
// Excludes headers, third-party logos, later visits and unrelated traffic.
for (const visits of [10000, 50000]) {
  console.log(
    visits,
    'cold visits, estimated GB',
    ((2 * visits * compressed) / 1e9).toFixed(2),
    'uncompressed GB',
    ((2 * visits * raw) / 1e9).toFixed(2)
  );
}

async function replay() {
  const server = http.createServer((req, res) => {
    const file = files.get(req.url);
    if (!file) return res.writeHead(404).end();
    if (file.gzip) res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', file.bytes.length);
    res.end(file.bytes);
  });
  const agent = new http.Agent({ keepAlive: true, maxSockets: clients });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const port = server.address().port;
    const times = await Promise.all(
      Array.from({ length: clients }, async () => {
        const start = performance.now();
        for (const [path, file] of files) {
          const response = await new Promise((resolve, reject) => {
            http
              .get({ hostname: '127.0.0.1', port, path, agent, timeout: 10000 }, resolve)
              .on('timeout', function () {
                this.destroy(new Error('Local timeout'));
              })
              .on('error', reject);
          });
          assert.equal(response.statusCode, 200, path);
          const payload = [];
          for await (const chunk of response) payload.push(chunk);
          assert.ok(Buffer.concat(payload).equals(file.bytes), path);
        }
        return performance.now() - start;
      })
    );
    times.sort((a, b) => a - b);
    console.log(
      clients,
      'simultaneous loopback installs,',
      files.size * clients,
      'responses verified, p95 ms',
      Math.round(times[Math.ceil(times.length * 0.95) - 1])
    );
  } finally {
    agent.destroy();
    server.close();
  }
}
replay().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
