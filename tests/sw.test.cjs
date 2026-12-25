// Run with Node.js: node --test tests/sw.test.cjs
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { runInNewContext } = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

const source = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
const currentName = 'daily-github-trending-web-v4';
const request = { url: 'https://example.test/report.md' };

function worker(cacheNames, network) {
  const entries = new Set(cacheNames);
  const listeners = new Map();
  const puts = [], opened = [];
  const fallback = { status: 200, source: 'cached' };
  let claimed = false;
  let skipped = false;
  runInNewContext(source, {
    self: {
      addEventListener: (type, fn) => listeners.set(type, fn),
      clients: { claim: async () => { claimed = true; } },
      skipWaiting: () => { skipped = true; },
    },
    caches: {
      keys: async () => [...entries],
      delete: async name => entries.delete(name),
      open: async name => {
        entries.add(name);
        opened.push(name);
        return {
          addAll: async urls => { assert.ok(urls.includes('./index.html')); },
          put: async (req, response) => { puts.push({ req, response }); },
        };
      },
      match: async req => { assert.equal(req, request); return fallback; },
    },
    fetch: network,
  });
  function run(type) {
    let pending;
    const capture = p => { pending = p; };
    listeners.get(type)({ request, waitUntil: capture, respondWith: capture });
    return pending;
  }
  return { entries, run, puts, opened, fallback,
    claimed: () => claimed, skipped: () => skipped };
}

test('activation deletes only obsolete owned caches', async () => {
  const peers = [
    'ai-papers-v1', 'math21-%2Fmath%2F-123-v1', 'dsa21-%2Fdsa%2F-123-v1',
    'docsify-pwa-v99', 'daily-github-trending-web-v-other', 'unrelated-cache',
  ];
  const w = worker([currentName, 'daily-github-trending-web-v0',
    'docsify-pwa-v1', 'docsify-pwa-v2', 'docsify-pwa-v3', ...peers]);
  await w.run('activate');
  assert.deepEqual([...w.entries], [currentName, ...peers]);
  assert.equal(w.claimed(), true);
});

test('install precaches the new project cache', async () => {
  const w = worker([]);
  await w.run('install');
  assert.deepEqual(w.opened, [currentName]);
  assert.equal(w.skipped(), true);
});

test('online fetch prefers network and writes successful responses to new cache', async () => {
  const cloned = { status: 200 };
  const response = { status: 200, clone: () => cloned };
  const w = worker([], async req => { assert.equal(req, request); return response; });
  assert.equal(await w.run('fetch'), response);
  assert.deepEqual(w.opened, [currentName]);
  assert.deepEqual(w.puts, [{ req: request, response: cloned }]);
});

test('offline fetch falls back to existing cached response', async () => {
  const w = worker([currentName], async () => { throw Error('offline'); });
  assert.equal(await w.run('fetch'), w.fallback);
  assert.deepEqual(w.puts, []);
});
