const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js/stickers.js'), 'utf8');

function makeCanvas(width = 1, height = 1) {
  const calls = [];
  const context = {
    globalCompositeOperation: 'source-over', fillStyle: '',
    drawImage(image) { calls.push({ name: 'drawImage', image, mode: this.globalCompositeOperation }); },
    beginPath() { calls.push({ name: 'beginPath', mode: this.globalCompositeOperation }); },
    arc(...args) { calls.push({ name: 'arc', args, mode: this.globalCompositeOperation }); },
    fill() { calls.push({ name: 'fill', mode: this.globalCompositeOperation }); },
    createImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4) }; },
    putImageData() {}, clearRect() {}, fillRect() {}, fillText() {},
    getImageData(w, h) { return { data: new Uint8ClampedArray(w * h * 4).fill(255) }; }
  };
  return {
    width, height, calls,
    getContext() { return context; },
    toBlob(callback, type) { callback(new Blob(['png'], { type })); }
  };
}

function makeIndexedDB() {
  const stores = new Map();
  let db;
  const makeRequest = operation => {
    const request = {};
    setImmediate(() => {
      try { request.result = operation(); request.onsuccess?.(); }
      catch (error) { request.error = error; request.onerror?.(); }
    });
    return request;
  };
  const keyOf = (definition, value) => JSON.stringify(Array.isArray(definition.keyPath)
    ? definition.keyPath.map(key => value[key]) : value[definition.keyPath]);
  const createDb = () => ({
    objectStoreNames: { contains: name => stores.has(name) },
    createObjectStore(name, options) {
      const definition = { keyPath: options.keyPath, records: new Map() }; stores.set(name, definition);
      return { createIndex() {} };
    },
    transaction(name) {
      const definition = stores.get(Array.isArray(name) ? name[0] : name);
      const transaction = {};
      let completionScheduled = false;
      const complete = () => {
        if (completionScheduled) return; completionScheduled = true;
        setImmediate(() => transaction.oncomplete?.());
      };
      transaction.objectStore = storeName => {
        const store = stores.get(storeName || (Array.isArray(name) ? name[0] : name));
        return {
          put(value) { store.records.set(keyOf(store, value), structuredClone(value)); complete(); },
          get(key) { return makeRequest(() => structuredClone(store.records.get(JSON.stringify(key)))); },
          getAll() { return makeRequest(() => [...store.records.values()].map(value => structuredClone(value))); },
          index() { return { getAll: value => makeRequest(() => [...store.records.values()]
            .filter(record => value === undefined || record.userId === value)
            .map(record => structuredClone(record))) }; }
        };
      };
      return transaction;
    },
    close() {}
  });
  return {
    stores,
    indexedDB: { open() {
      const request = {};
      setImmediate(() => {
        if (!db) { db = createDb(); request.result = db; request.onupgradeneeded?.(); }
        request.result = db; request.onsuccess?.();
      });
      return request;
    } }
  };
}

function loadStickerModule(idb = makeIndexedDB(), initialUserId = 'user-a') {
  let userId = initialUserId;
  const document = {
    getElementById() { return null; },
    querySelectorAll() { return []; },
    createElement(tag) { return tag === 'canvas' ? makeCanvas(1, 1) : {}; },
    addEventListener() {}
  };
  const window = {
    document, indexedDB: idb.indexedDB, navigator: { onLine: false },
    crypto: { randomUUID: () => 'test-uuid' },
    MessageModule: {
      getState: () => ({ userId, conversationId: 'conversation-a' }),
      async sendMediaFiles(files, type) { return { messages: [{ id: 'queued-sticker', type, file: files[0] }], errors: [] }; }
    },
    addEventListener() {},
    setUser(value) { userId = value; }
  };
  vm.runInNewContext(source, { window, Blob, URL, Uint8Array, Uint8ClampedArray, Math, Date, Promise, setImmediate, structuredClone });
  window.StickerModule.initialize();
  return { module: window.StickerModule, window, idb };
}

test('le compositing utilise le canal alpha du masque et ne peint pas un fond opaque', () => {
  const { module } = loadStickerModule();
  const sourceCanvas = makeCanvas(4, 4); const maskCanvas = makeCanvas(4, 4);
  const result = module.createMaskedPreview(sourceCanvas, maskCanvas);
  assert.deepEqual(result.calls.map(call => [call.name, call.mode]), [
    ['drawImage', 'source-over'], ['drawImage', 'destination-in']
  ]);
  assert.equal(result.getContext('2d').globalCompositeOperation, 'source-over');
});

test('les pinceaux Conserver et Effacer appliquent des opérations réversibles sur le masque alpha', () => {
  const { module } = loadStickerModule(); const mask = makeCanvas(10, 10);
  module.applyBrushToMask(mask, { x: 4, y: 6 }, 12, 'erase');
  assert.ok(mask.calls.some(call => call.name === 'arc' && call.args[0] === 4 && call.args[1] === 6));
  assert.ok(mask.calls.some(call => call.name === 'fill' && call.mode === 'destination-out'));
  assert.equal(mask.getContext('2d').globalCompositeOperation, 'source-over');
  const retained = makeCanvas(10, 10);
  module.applyBrushToMask(retained, { x: 1, y: 2 }, 5, 'keep');
  assert.ok(retained.calls.some(call => call.name === 'fill' && call.mode === 'source-over'));
});

test('l’export encode un PNG et la collection ainsi que les favoris restent isolés par utilisateur', async () => {
  const { module, window, idb } = loadStickerModule();
  const png = await module.canvasToPng(makeCanvas(3, 3));
  assert.equal(png.type, 'image/png');
  await module.saveSticker({ id: 'custom-1', title: 'Mon cœur', category: 'personal', blob: png });
  await module.loadLibrary();
  await module.toggleFavorite({ id: 'custom-1' });
  const personal = await module.getLibraryState();
  assert.equal(personal.items.length, 1);
  assert.equal(personal.favorites[0].id, 'custom-1');
  const reopened = loadStickerModule(idb, 'user-a');
  await reopened.module.loadLibrary();
  const afterRestart = await reopened.module.getLibraryState();
  assert.equal(afterRestart.items.length, 1);
  assert.equal(afterRestart.favorites[0].id, 'custom-1');
  window.setUser('user-b');
  const other = await module.getLibraryState();
  assert.equal(other.items.length, 0);
  assert.equal(other.favorites.length, 0);
});

test('l’envoi ajoute le PNG final à la file existante et mémorise le sticker dans les récents', async () => {
  const { module, window } = loadStickerModule();
  const png = new Blob(['transparent-png'], { type: 'image/png' });
  let sendArguments; let replyCleared = false;
  window.MessageModule.sendMediaFiles = async (...args) => {
    sendArguments = args;
    return { messages: [{ id: 'queued-sticker', type: args[1], file: args[0][0] }], errors: [] };
  };
  window.MessageReplyBridge = { getId: () => 'reply-message', clear() { replyCleared = true; } };
  const sent = await module.sendSticker({ id: 'catalog-heart', title: 'Je t’aime', category: 'romantique' }, png);
  assert.equal(sent.messages.length, 1);
  assert.equal(sent.messages[0].type, 'sticker');
  assert.equal(sent.messages[0].file.type, 'image/png');
  assert.equal(sent.messages[0].file.stickerId, 'catalog-heart');
  assert.equal(sendArguments[2], 'reply-message');
  assert.equal(replyCleared, true);
  const library = await module.getLibraryState();
  assert.equal(library.recent[0].id, 'catalog-heart');
});

test('un sticker reçu peut être copié dans la collection personnelle à partir du cache du message', async () => {
  const { module, window } = loadStickerModule();
  const png = new Blob(['received-final-png'], { type: 'image/png' });
  window.MessageModule.getMessage = id => id === 'remote-1' ? { id, type: 'sticker', metadata: { title: 'Bisou' } } : null;
  window.MessageModule.cacheRemoteMedia = async () => png;
  assert.equal(await module.saveReceivedSticker('remote-1'), true);
  const library = await module.getLibraryState();
  assert.equal(library.items.length, 1);
  assert.equal(library.items[0].id, 'received-remote-1');
  assert.equal(library.items[0].title, 'Bisou');
  assert.equal(library.items[0].blob.type, 'image/png');
});

test('le partage conserve le PNG final et utilise l’outbox existante, sans charger de modèle externe', () => {
  assert.match(source, /sendMediaFiles\(\[file\], 'sticker', replyId\)/);
  assert.match(source, /createObjectURL\(entry\.blob\)/);
  assert.match(source, /createImageBitmap\(file, \{ imageOrientation: 'from-image' \}\)/);
  assert.match(source, /function exportSticker\(\)/);
  assert.doesNotMatch(source, /fetch\(|\.wasm|\.tflite|mediapipe/i);
});
