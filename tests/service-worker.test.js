const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(projectRoot, 'service-worker.js'), 'utf8');

function loadWorker({ cachedResponses = new Map(), fetchImpl } = {}) {
  let fetchHandler = null;
  const putCalls = [];

  const cache = {
    async match(request) {
      const key = typeof request === 'string' ? request : request.url;
      return cachedResponses.has(key) ? cachedResponses.get(key).clone() : null;
    },
    async put(request, response) {
      const key = typeof request === 'string' ? request : request.url;
      putCalls.push({ key, response });
    }
  };

  const context = {
    Response,
    Request,
    URL,
    console,
    caches: {
      async open(name) {
        assert.equal(name, 'carnet-v178');
        return cache;
      },
      async keys() { return []; },
      async delete() { return true; }
    },
    fetch: fetchImpl || (async () => new Response('network', { status: 200 })),
    self: {
      location: { origin: 'https://notrecarnet.example' },
      addEventListener(type, handler) {
        if (type === 'fetch') fetchHandler = handler;
      },
      skipWaiting() {},
      clients: { claim() {} }
    }
  };

  vm.runInNewContext(source, context, { filename: 'service-worker.js' });
  assert.equal(typeof fetchHandler, 'function');

  return { fetchHandler, putCalls };
}

async function runFetch(fetchHandler, { url, mode = 'cors', method = 'GET' }) {
  const request = mode === 'navigate'
    ? { url, mode, method }
    : new Request(url, { method, mode });
  let responsePromise = null;
  const waitUntilPromises = [];

  fetchHandler({
    request,
    respondWith(promise) { responsePromise = promise; },
    waitUntil(promise) { waitUntilPromises.push(promise); }
  });

  assert.equal(typeof responsePromise?.then, 'function');
  const response = await responsePromise;
  await Promise.all(waitUntilPromises);
  return response;
}

test('a cached resource is returned as a Response', async () => {
  const cachedUrl = 'https://notrecarnet.example/css/style.css?v=20261213j';
  const { fetchHandler } = loadWorker({
    cachedResponses: new Map([[cachedUrl, new Response('cached-css', { status: 200 })]]),
    fetchImpl: async () => new Response('fresh-css', { status: 200 })
  });

  const response = await runFetch(fetchHandler, { url: cachedUrl });
  assert.ok(response instanceof Response);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'cached-css');
});

test('the current offline shell precaches the login fix and the no-zoom stylesheet', () => {
  assert.match(source, /CACHE_NAME = 'carnet-v178'/);
  assert.match(source, /'\/index\.html'/);
  assert.match(source, /'\/css\/style\.css\?v=20261213j'/);
  assert.match(source, /'\/js\/personal-media-floating\.js\?v=20261213a'/);
  assert.match(source, /'\/js\/script\.js\?v=20261213a'/);
  assert.match(source, /'\/js\/personal-media\.js\?v=20261213i'/);
  assert.match(source, /'\/js\/phone-auth\.js\?v=20261211a'/);
  assert.match(source, /'\/js\/sounds\.js\?v=20261211a'/);
  assert.match(source, /'\/js\/call-audio\.js\?v=20261211b'/);
  assert.match(source, /'\/assets\/sounds\/carnet-incoming-soft\.wav'/);
  assert.match(source, /addEventListener\('push'/);
});

test('an uncached resource is fetched and cached as a versioned Response', async () => {
  const scriptUrl = 'https://notrecarnet.example/js/script.js?v=20261213a';
  let requestedUrl = null;
  const { fetchHandler, putCalls } = loadWorker({
    fetchImpl: async (request) => {
      requestedUrl = request.url;
      return new Response('camera-script', { status: 200 });
    }
  });

  const response = await runFetch(fetchHandler, { url: scriptUrl });
  assert.ok(response instanceof Response);
  assert.equal(requestedUrl, scriptUrl);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'camera-script');
  assert.equal(putCalls.length, 1);
  assert.equal(putCalls[0].key, scriptUrl);
  assert.ok(putCalls[0].response instanceof Response);
});

test('an uncached resource returns a 503 Response when the network fails', async () => {
  const assetUrl = 'https://notrecarnet.example/assets/missing.png';
  const { fetchHandler } = loadWorker({
    fetchImpl: async () => {
      throw new Error('network offline');
    }
  });

  const response = await runFetch(fetchHandler, { url: assetUrl });
  assert.ok(response instanceof Response);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'Application resource unavailable.');
});

test('an invalid fetch return value is converted to a 503 Response', async () => {
  const assetUrl = 'https://notrecarnet.example/assets/invalid-response.png';
  const { fetchHandler } = loadWorker({
    fetchImpl: async () => undefined
  });

  const response = await runFetch(fetchHandler, { url: assetUrl });
  assert.ok(response instanceof Response);
  assert.equal(response.status, 503);
  assert.equal(await response.text(), 'Application resource unavailable.');
});

test('a navigation failure falls back to the cached index page', async () => {
  const indexUrl = 'https://notrecarnet.example/index.html';
  const { fetchHandler } = loadWorker({
    cachedResponses: new Map([[ '/index.html', new Response('<html>offline</html>', { status: 200 })]]),
    fetchImpl: async () => {
      throw new Error('network offline');
    }
  });

  const response = await runFetch(fetchHandler, { url: indexUrl, mode: 'navigate' });
  assert.ok(response instanceof Response);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '<html>offline</html>');
});








