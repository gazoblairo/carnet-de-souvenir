const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const projectRoot = path.resolve(__dirname, '..');
const phoneAuthSource = fs.readFileSync(path.join(projectRoot, 'js/phone-auth.js'), 'utf8');
const messagesSource = fs.readFileSync(path.join(projectRoot, 'js/messages.js'), 'utf8');
const CACHE_USER_ID_KEY = 'carnet_message_cache_user_id';

function makePersistentIndexedDB() {
  let database = null;
  const stores = new Map();
  let failWrites = 0;

  function requestFor(operation) {
    const request = {};
    setImmediate(() => {
      try {
        request.result = operation();
        request.onsuccess?.();
      } catch (error) {
        request.error = error;
        request.onerror?.();
      }
    });
    return request;
  }

  function createDatabase() {
    const db = {
      objectStoreNames: { contains: name => stores.has(name) },
      createObjectStore(name, options) {
        const definition = { keyPath: options.keyPath, records: new Map(), indexes: new Set() };
        stores.set(name, definition);
        return { createIndex(indexName) { definition.indexes.add(indexName); } };
      },
      transaction(storeNames) {
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        const pending = [];
        let completionScheduled = false;
        let aborted = false;
        const transaction = {
          error: null,
          abort() {
            if (aborted) return;
            aborted = true;
            setImmediate(() => transaction.onabort?.());
          }
        };
        const complete = () => {
          if (completionScheduled) return;
          completionScheduled = true;
          setImmediate(() => {
            if (aborted) return;
            pending.forEach(({ definition, type, value, key }) => {
              if (type === 'put') definition.records.set(key, structuredClone(value));
              else definition.records.delete(key);
            });
            transaction.oncomplete?.();
          });
        };
        transaction.objectStore = requestedStoreName => {
          const name = requestedStoreName || names[0];
          const definition = stores.get(name);
          if (!definition) throw new Error(`Missing object store: ${name}`);
          const keyFor = value => JSON.stringify(Array.isArray(definition.keyPath)
            ? definition.keyPath.map(key => value[key])
            : value[definition.keyPath]);
          return {
            put(value) {
              if (aborted) return;
              if (failWrites > 0) {
                failWrites -= 1;
                transaction.error = new Error('Simulated IndexedDB write failure');
                transaction.abort();
                return;
              }
              pending.push({ definition, type: 'put', value, key: keyFor(value) });
              complete();
            },
            delete(key) {
              pending.push({ definition, type: 'delete', key: JSON.stringify(key) });
              complete();
            },
            get(key) {
              const request = {};
              setImmediate(() => {
                try {
                  const serializedKey = JSON.stringify(key);
                  const staged = [...pending].reverse().find(item => item.definition === definition && item.key === serializedKey);
                  request.result = staged
                    ? staged.type === 'delete' ? undefined : structuredClone(staged.value)
                    : structuredClone(definition.records.get(serializedKey));
                  request.onsuccess?.();
                  complete();
                } catch (error) {
                  request.error = error;
                  request.onerror?.();
                  complete();
                }
              });
              return request;
            },
            getAll(range) {
              return requestFor(() => [...definition.records.values()]
                .filter(record => !range || JSON.stringify([record.userId, record.conversationId]) === JSON.stringify(range.value))
                .map(record => structuredClone(record)));
            },
            index() {
              return {
                getAll(range) {
                  return requestFor(() => [...definition.records.values()]
                    .filter(record => !range || JSON.stringify([record.userId, record.conversationId]) === JSON.stringify(range.value))
                    .map(record => structuredClone(record)));
                }
              };
            }
          };
        };
        return transaction;
      },
      close() {}
    };
    return db;
  }

  return {
    indexedDB: {
      open() {
        const request = {};
        setImmediate(() => {
          if (!database) {
            database = createDatabase();
            request.result = database;
            request.onupgradeneeded?.();
          }
          request.result = database;
          request.onsuccess?.();
        });
        return request;
      }
    },
    seedMessage(userId, conversationId, message) {
      const store = stores.get('messages');
      assert.ok(store, 'the message object store must be initialized first');
      store.records.set(JSON.stringify([userId, conversationId, String(message.id)]), {
        userId,
        conversationId,
        messageId: String(message.id),
        message: structuredClone(message)
      });
    },
    seedContext(userId, conversationId) {
      const store = stores.get('contexts');
      assert.ok(store, 'the contexts object store must be initialized first');
      store.records.set(JSON.stringify(userId), {
        userId, coupleId: null, conversationId, updatedAt: Date.now()
      });
    },
    seedLocalDeletion(userId, conversationId, messageId) {
      const store = stores.get('local_deletions');
      assert.ok(store, 'the local deletion object store must be initialized first');
      store.records.set(JSON.stringify([userId, conversationId, String(messageId)]), {
        userId, conversationId, messageId: String(messageId), deletedAt: Date.now()
      });
    },
    hasMessage(userId, conversationId, messageId) {
      return stores.get('messages')?.records.has(
        JSON.stringify([userId, conversationId, String(messageId)])
      ) || false;
    },
    listOutbox(userId, conversationId) {
      return [...(stores.get('outbox')?.records.values() || [])]
        .filter(record => record.userId === userId && record.conversationId === conversationId)
        .map(record => structuredClone(record));
    },
    hasOutbox(userId, conversationId, messageId) {
      return stores.get('outbox')?.records.has(JSON.stringify([userId, conversationId, messageId])) || false;
    },
    setOutboxMessageType(userId, conversationId, messageId, messageType) {
      const store = stores.get('outbox');
      const key = JSON.stringify([userId, conversationId, messageId]);
      const record = store?.records.get(key);
      assert.ok(record, 'the outbox entry must exist');
      record.row.message_type = messageType;
      store.records.set(key, record);
    },
    failNextWrite() { failWrites += 1; }
  };
}

function makeStorage(seed = new Map()) {
  return {
    values: seed,
    getItem(key) { return seed.has(key) ? seed.get(key) : null; },
    setItem(key, value) { seed.set(key, String(value)); },
    removeItem(key) { seed.delete(key); }
  };
}

function makeSession(userId) {
  return { user: { id: userId }, access_token: `token-${userId}`, refresh_token: `refresh-${userId}` };
}

function makeDeferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function makeApp({ database, storage = new Map(), online, session, getSessionError = null, getUserError = null,
  messagesError = null, messagesByUser = {}, deferredInsert = null, deferredUpdate = null,
  deferredMessages = null, insertHandler = null, conversationIds = {}, remoteRowsById = new Map(),
  storageUploadHandler = null, storageDownloadHandler = null }) {
  const elements = new Map();
  const documentReadyCallbacks = [];
  const windowListeners = new Map();
  const pendingWindowTimers = new Map();
  let nextWindowTimerId = 0;
  let authStateCallback = null;
  let currentSession = session;
  let activeGetSessionError = getSessionError;
  let fromCalls = 0;
  let subscribeCalls = 0;
  let unsubscribeCalls = 0;
  let getUserCalls = 0;
  let insertCalls = 0;
  let updateCalls = 0;
  let realtimeCallback = null;
  let firstDeferredMessages = deferredMessages;
  let firstDeferredInsert = deferredInsert;
  const insertedRows = [];
  const storedMedia = new Map();
  const storageUploads = [];
  const signedMediaUrls = [];

  const getElement = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        hidden: false,
        value: '',
        textContent: '',
        disabled: false,
        classList: { toggle() {} },
        addEventListener() {},
        setAttribute() {},
        focus() {},
        reset() {}
      });
    }
    return elements.get(id);
  };

  const document = {
    getElementById: getElement,
    querySelector: getElement,
    addEventListener(event, callback) {
      if (event === 'DOMContentLoaded') documentReadyCallbacks.push(callback);
    }
  };
  const navigator = { onLine: online };
  const auth = {
    async getSession() {
      if (activeGetSessionError) throw activeGetSessionError;
      return { data: { session: currentSession }, error: null };
    },
    async getUser(token) {
      getUserCalls += 1;
      if (getUserError) return { data: { user: null }, error: getUserError };
      if (!currentSession || currentSession.access_token !== token) {
        return { data: { user: null }, error: new Error('Invalid access token') };
      }
      return { data: { user: currentSession.user }, error: null };
    },
    onAuthStateChange(callback) {
      authStateCallback = callback;
      return { data: { subscription: { unsubscribe() {} } } };
    }
  };
  const supabaseClient = {
    auth,
    storage: {
      from(bucket) {
        return {
          async upload(path, blob, options) {
            const upload = { bucket, path, blob, options };
            storageUploads.push(upload);
            if (storageUploadHandler) {
              return storageUploadHandler(upload, storedMedia, storageUploads.length);
            }
            const key = `${bucket}/${path}`;
            if (storedMedia.has(key)) return { data: null, error: { statusCode: '409', message: 'The resource already exists' } };
            storedMedia.set(key, blob);
            return { data: { path }, error: null };
          },
          async download(path) {
            if (storageDownloadHandler) return storageDownloadHandler({ bucket, path }, storedMedia);
            const blob = storedMedia.get(`${bucket}/${path}`);
            return blob
              ? { data: blob, error: null }
              : { data: null, error: { statusCode: '404', message: 'Object not found' } };
          },
          async createSignedUrl(path, expiresIn) {
            signedMediaUrls.push({ bucket, path, expiresIn });
            return { data: { signedUrl: `https://signed.invalid/${bucket}/${encodeURIComponent(path)}` }, error: null };
          }
        };
      }
    },
    from(table) {
      fromCalls += 1;
      const query = {
        action: null,
        insertedRows: null,
        filters: {},
        select() { return query; },
        eq(column, value) { query.filters[column] = value; return query; },
        order() {
          if (firstDeferredMessages) {
            const pending = firstDeferredMessages;
            firstDeferredMessages = null;
            return pending.promise;
          }
          if (messagesError) return Promise.resolve({ data: null, error: messagesError });
          return Promise.resolve({ data: messagesByUser[currentSession?.user?.id] || [], error: null });
        },
        maybeSingle() {
          const userId = currentSession?.user?.id;
          const data = table === 'couple_members'
            ? { couple_id: `couple-${userId}` }
            : table === 'conversations'
              ? { id: conversationIds[userId] || `conversation-${userId}` }
              : table === 'messages'
                ? remoteRowsById.get(query.filters.id) || null
                : null;
          return Promise.resolve({ data, error: null });
        },
        insert(rows) { insertCalls += 1; query.action = 'insert'; query.insertedRows = rows; insertedRows.push(structuredClone(rows)); return query; },
        single() {
          if (firstDeferredInsert) {
            const pending = firstDeferredInsert;
            firstDeferredInsert = null;
            return pending.promise;
          }
          if (insertHandler) return Promise.resolve().then(() => insertHandler(structuredClone(query.insertedRows), insertCalls, remoteRowsById));
          const inserted = query.insertedRows || {};
          const row = {
            ...inserted,
            id: inserted.id || `sent-${insertCalls}`,
            created_at: inserted.created_at || new Date().toISOString()
          };
          remoteRowsById.set(row.id, row);
          return Promise.resolve({ data: {
            ...row
          }, error: null });
        },
        update() { updateCalls += 1; query.action = 'update'; return query; },
        then(resolve, reject) {
          const result = deferredUpdate ? deferredUpdate.promise : Promise.resolve({ data: null, error: null });
          return result.then(resolve, reject);
        }
      };
      return query;
    }
  };

  const window = {
    navigator,
    localStorage: makeStorage(storage),
    sessionStorage: makeStorage(),
    indexedDB: database.indexedDB,
    crypto: webcrypto,
    IDBKeyRange: { only: value => ({ value }) },
    supabaseClient,
    normalizeMessage: message => ({
      sender: 'partner', type: 'text', status: 'sent', createdAt: Date.now(), ...message
    }),
    createMessagePayload: (text, type, metadata, replyTo) => ({
      id: `local-${Date.now()}`, text, type, metadata, replyTo, createdAt: Date.now()
    }),
    showToast() {},
    setTimeout(callback) {
      const id = ++nextWindowTimerId;
      pendingWindowTimers.set(id, callback);
      return id;
    },
    clearTimeout(id) { pendingWindowTimers.delete(id); },
    addEventListener(event, callback) {
      const listeners = windowListeners.get(event) || [];
      listeners.push(callback);
      windowListeners.set(event, listeners);
    },
    dispatchEvent(event) {
      for (const callback of windowListeners.get(event.type) || []) callback(event);
    },
    RealtimeModule: {
      async unsubscribe() { unsubscribeCalls += 1; },
      async subscribeToConversation(conversationId, callback) {
        subscribeCalls += 1;
        realtimeCallback = callback;
        window.lastRealtimeConversationId = conversationId;
      },
      fire(payload) { return realtimeCallback?.(payload); }
    }
  };
  window.window = window;

  const context = vm.createContext({
    window,
    document,
    navigator,
    console: { log() {}, warn() {}, error() {} },
    CustomEvent: class CustomEvent { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
    TextEncoder,
    Response,
    setTimeout,
    clearTimeout,
    setImmediate
  });
  vm.runInContext(phoneAuthSource, context, { filename: 'js/phone-auth.js' });
  vm.runInContext(messagesSource, context, { filename: 'js/messages.js' });

  return {
    window,
    domReady() { documentReadyCallbacks.forEach(callback => callback()); },
    setSession(value) { currentSession = value; },
    setGetSessionError(error) { activeGetSessionError = error; },
    setOnline(value) { navigator.onLine = value; },
    async emit(event) {
      await Promise.all((windowListeners.get(event) || []).map(callback => callback()));
    },
    fireAuthState(event, value) { authStateCallback?.(event, value); },
    counters: () => ({ fromCalls, subscribeCalls, unsubscribeCalls, getUserCalls, insertCalls, updateCalls }),
    pendingTimers: () => pendingWindowTimers.size,
    insertedRows,
    remoteRowsById,
    storedMedia,
    storageUploads,
    signedMediaUrls,
    realtime(payload) { return window.RealtimeModule.fire(payload); },
    elements
  };
}

async function settle() {
  await new Promise(resolve => setTimeout(resolve, 25));
}

async function seedAccount(database, storage, userId) {
  const app = makeApp({
    database,
    storage,
    online: true,
    session: makeSession(userId),
    messagesByUser: {
      [userId]: [{
        id: `message-${userId}`,
        conversation_id: `conversation-${userId}`,
        sender_id: userId,
        content: `hello-${userId}`,
        message_type: 'text',
        created_at: '2026-01-01T00:00:00.000Z'
      }]
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();
  assert.equal(app.window.localStorage.getItem(CACHE_USER_ID_KEY), userId);
  return app;
}

test('démarrage hors ligne après erreur réseau restaure le cache en lecture seule', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');

  const app = makeApp({ database, storage, online: false, getSessionError: new Error('network unavailable') });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  const state = app.window.MessageModule.getState();
  assert.equal(state.userId, 'user-a');
  assert.equal(state.conversationId, 'conversation-user-a');
  assert.deepEqual(Array.from(state.messages, message => message.id), ['message-user-a']);
  assert.equal(state.offlineReadOnly, true);
  assert.equal(app.elements.get('phoneAuthScreen').hidden, true);
  assert.equal(app.window.localStorage.getItem(CACHE_USER_ID_KEY), 'user-a');
  assert.equal(app.counters().fromCalls, 0);
  assert.equal(app.counters().subscribeCalls, 0);
});

test('une session absente confirmée efface le pointeur et ne restaure aucun ancien message', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');

  const app = makeApp({ database, storage, online: false, session: null });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  assert.equal(app.window.localStorage.getItem(CACHE_USER_ID_KEY), null);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages()), []);
  assert.equal(app.window.MessageModule.getState().offlineReadOnly, false);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', 'message-user-a'), true);
});

test('SIGNED_OUT efface le pointeur mais conserve les données IndexedDB', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  const app = await seedAccount(database, storage, 'user-a');

  app.fireAuthState('SIGNED_OUT', null);
  await settle();

  assert.equal(app.window.localStorage.getItem(CACHE_USER_ID_KEY), null);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages()), []);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', 'message-user-a'), true);

  const offlineApp = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offlineApp.window.MessageModule.initialize();
  assert.deepEqual(Array.from(offlineApp.window.MessageModule.getMessages()), []);
});

test('un changement de compte remplace le pointeur et isole aussi les conversations', async () => {
  const database = makePersistentIndexedDB();
  const storageA = new Map();
  const appA = await seedAccount(database, storageA, 'user-a');
  await seedAccount(database, new Map(), 'user-b');

  database.seedMessage('user-b', 'old-conversation-b', {
    id: 'old-message-b',
    sender: 'partner',
    text: 'old-b',
    createdAt: 1000
  });

  const sessionB = makeSession('user-b');
  appA.setSession(sessionB);
  appA.fireAuthState('SIGNED_IN', sessionB);
  await settle();

  assert.equal(appA.window.localStorage.getItem(CACHE_USER_ID_KEY), 'user-b');
  assert.equal(appA.window.MessageModule.getState().userId, 'user-b');
  assert.deepEqual(Array.from(appA.window.MessageModule.getMessages(), message => message.id), ['message-user-b']);

  const offlineApp = makeApp({ database, storage: storageA, online: false, getSessionError: new Error('offline') });
  await offlineApp.window.MessageModule.initialize();
  assert.equal(offlineApp.window.MessageModule.getState().conversationId, 'conversation-user-b');
  assert.deepEqual(Array.from(offlineApp.window.MessageModule.getMessages(), message => message.id), ['message-user-b']);
});

test('les écritures distantes restent refusées mais un message texte est mis en file hors ligne', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');

  const app = makeApp({ database, storage, online: false, getSessionError: new Error('network unavailable') });
  await app.window.MessageModule.initialize();
  const before = Array.from(app.window.MessageModule.getMessages(), message => message.id);

  assert.equal(await app.window.CarnetAuth.requireSession(), false);
  const queued = await app.window.MessageModule.sendTextMessage('must be queued');
  assert.equal(queued.status, 'queued');
  assert.equal(queued.saved, true);
  assert.match(queued.message.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(queued.message.deliveryState, 'queued');
  assert.equal(app.window.MessageModule.getState().offlineReadOnly, true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), true);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', queued.message.id), true);
  await app.window.MessageModule.importMessages([{ id: 'offline-import', text: 'must not import' }]);
  assert.equal(await app.window.MessageModule.updateMessage('message-user-a', { text: 'must not edit' }), null);
  assert.equal(await app.window.MessageModule.deleteMessage('message-user-a', true), null);
  const visibleIds = Array.from(app.window.MessageModule.getMessages(), message => message.id);
  assert.equal(visibleIds.length, before.length + 1);
  assert.ok(before.every(id => visibleIds.includes(id)));
  assert.ok(visibleIds.includes(queued.message.id));
  assert.equal(app.counters().fromCalls, 0);
  assert.equal(app.counters().insertCalls, 0);
  assert.equal(app.counters().updateCalls, 0);
});

test('le retour du réseau quitte le mode cache et rétablit le chargement normal', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');

  const app = makeApp({
    database,
    storage,
    online: false,
    session: makeSession('user-a'),
    getSessionError: new Error('offline')
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  assert.equal(app.window.MessageModule.getState().offlineReadOnly, true);

  app.setOnline(true);
  app.setGetSessionError(null);
  await app.emit('online');
  await settle();

  assert.equal(app.window.MessageModule.getState().offlineReadOnly, false);
  assert.ok(app.counters().fromCalls > 0);
  assert.ok(app.counters().subscribeCalls > 0);
});

test('une perte de connexion pendant un envoi ignore la réponse tardive', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const deferredInsert = makeDeferred();
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredInsert });
  await app.window.MessageModule.initialize();
  const before = Array.from(app.window.MessageModule.getMessages(), message => message.id);

  const sending = app.window.MessageModule.sendTextMessage('envoi interrompu');
  await settle();
  assert.equal(app.counters().insertCalls, 1);
  const queuedId = app.insertedRows[0][0]?.id || app.insertedRows[0].id;
  assert.ok(queuedId);
  app.setOnline(false);
  await app.emit('offline');
  deferredInsert.resolve({ data: {
    id: queuedId, conversation_id: 'conversation-user-a', sender_id: 'user-a',
    content: 'envoi interrompu', message_type: 'text', created_at: new Date().toISOString()
  }, error: null });

  const result = await sending;
  assert.equal(result.status, 'queued');
  assert.equal(result.saved, true);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages(), message => message.id).filter(id => id !== queuedId), before);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', queuedId), true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queuedId), true);
});

test('le passage en lecture seule pendant une modification ignore sa réponse tardive', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const deferredUpdate = makeDeferred();
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredUpdate });
  await app.window.MessageModule.initialize();
  const before = Array.from(app.window.MessageModule.getMessages(), message => ({ ...message }));
  const updating = app.window.MessageModule.updateMessage('message-user-a', { text: 'changement tardif' });
  await settle();
  assert.equal(app.counters().updateCalls, 1);

  app.setOnline(false);
  await app.emit('offline');
  deferredUpdate.resolve({ data: null, error: null });

  assert.equal(await updating, null);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages()), before);
});

test('un callback Realtime déjà engagé ne persiste pas après le passage en lecture seule', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await app.window.MessageModule.initialize();
  const callback = app.realtime({ new: {
    id: 'realtime-late', conversation_id: 'conversation-user-a', sender_id: 'partner-a',
    content: 'realtime', message_type: 'text', created_at: new Date().toISOString()
  } });
  app.setOnline(false);
  await app.emit('offline');
  await callback;
  await app.realtime({ new: {
    id: 'realtime-offline', conversation_id: 'conversation-user-a', sender_id: 'partner-a',
    content: 'must be ignored', message_type: 'text', created_at: new Date().toISOString()
  } });

  assert.equal(app.window.MessageModule.getState().offlineReadOnly, true);
  assert.equal(app.window.MessageModule.getMessages().some(message => message.id === 'realtime-offline'), false);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', 'realtime-late'), false);
});

test('un changement de compte pendant le chargement ignore la réponse de la requête précédente', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  await seedAccount(database, new Map(), 'user-b');
  const deferredMessages = makeDeferred();
  const app = makeApp({
    database, storage, online: true, session: makeSession('user-a'), deferredMessages,
    messagesByUser: {
      'user-a': [{ id: 'remote-a', sender_id: 'user-a', content: 'a', created_at: '2026-01-02T00:00:00Z' }],
      'user-b': [{ id: 'remote-b', sender_id: 'user-b', content: 'b', created_at: '2026-01-03T00:00:00Z' }]
    }
  });
  app.domReady();
  const loadingA = app.window.MessageModule.initialize();
  await settle();
  app.setSession(makeSession('user-b'));
  app.fireAuthState('SIGNED_IN', makeSession('user-b'));
  await settle();
  deferredMessages.resolve({ data: [{
    id: 'late-a', conversation_id: 'conversation-user-a', sender_id: 'user-a',
    content: 'late A', message_type: 'text', created_at: '2026-01-04T00:00:00Z'
  }], error: null });
  await loadingA;
  await settle();

  assert.equal(app.window.MessageModule.getState().userId, 'user-b');
  assert.equal(app.window.MessageModule.getState().conversationId, 'conversation-user-b');
  assert.equal(app.window.MessageModule.getMessages().some(message => message.id === 'late-a'), false);
  assert.equal(database.hasMessage('user-b', 'conversation-user-b', 'late-a'), false);
});

test('deux comptes partageant un conversation_id restaurent des messages isolés', async () => {
  const database = makePersistentIndexedDB();
  const storageA = new Map([[CACHE_USER_ID_KEY, 'user-a']]);
  const storageB = new Map([[CACHE_USER_ID_KEY, 'user-b']]);
  const seed = makeApp({ database, storage: new Map([[CACHE_USER_ID_KEY, 'user-a']]), online: false,
    getSessionError: new Error('offline') });
  await seed.window.MessageModule.initialize();
  database.seedMessage('user-a', 'shared-conversation', { id: 'only-a', sender: 'partner', text: 'A', createdAt: 10 });
  database.seedMessage('user-b', 'shared-conversation', { id: 'only-b', sender: 'partner', text: 'B', createdAt: 20 });
  // A context is stored per user and both users intentionally share the same conversation id.
  const initCache = async (storage, userId, messageId) => {
    const app = makeApp({ database, storage, online: true, session: makeSession(userId) });
    await app.window.MessageModule.initialize();
    database.seedContext(userId, 'shared-conversation');
    const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
    await offline.window.MessageModule.initialize();
    assert.deepEqual(Array.from(offline.window.MessageModule.getMessages(), item => item.id), [messageId]);
  };
  await initCache(storageA, 'user-a', 'only-a');
  await initCache(storageB, 'user-b', 'only-b');
});

test('le réseau revenu mais Supabase inaccessible conserve la lecture seule et le cache', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const app = makeApp({
    database, storage, online: false, session: makeSession('user-a'),
    getSessionError: new Error('offline')
  });
  await app.window.MessageModule.initialize();
  app.setOnline(true);
  app.setGetSessionError(null);
  const inaccessible = new Error('Supabase unreachable');
  // Simulate the authenticated membership query failing after the session check succeeds.
  app.window.supabaseClient.from = table => {
    if (table === 'couple_members') return {
      select() { return this; }, eq() { return this; },
      maybeSingle: async () => ({ data: null, error: inaccessible })
    };
    throw new Error('Unexpected query after membership failure');
  };
  await app.emit('online');
  await settle();
  assert.equal(app.window.MessageModule.getState().offlineReadOnly, true);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages(), message => message.id), ['message-user-a']);
  const queued = await app.window.MessageModule.sendTextMessage('must stay local');
  assert.equal(queued.status, 'queued');
  assert.equal(queued.saved, true);
  assert.equal(app.counters().insertCalls, 0);
});

test('un échec de getUser ne crée aucun nouveau pointeur d’identité', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  const app = makeApp({
    database, storage, online: true, session: makeSession('user-a'), getUserError: new Error('verification failed')
  });
  app.domReady();
  app.fireAuthState('INITIAL_SESSION', makeSession('user-a'));
  await app.window.MessageModule.initialize();
  await settle();
  assert.equal(app.window.localStorage.getItem(CACHE_USER_ID_KEY), null);
});

test('un message en attente est restauré après fermeture et redémarrage hors ligne', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const first = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await first.window.MessageModule.initialize();
  const queued = await first.window.MessageModule.sendTextMessage('à envoyer plus tard');
  assert.equal(queued.status, 'queued');

  const reopened = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await reopened.window.MessageModule.initialize();
  const restored = reopened.window.MessageModule.getMessages().find(message => message.id === queued.message.id);
  assert.equal(restored?.deliveryState, 'queued');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), true);
  assert.equal(reopened.counters().insertCalls, 0);
});

test('une note vocale hors ligne garde son audio dans le cache et rejoint la file existante', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({
    database, storage, online: false, session: makeSession('user-a'), getSessionError: new Error('offline')
  });
  await offline.window.MessageModule.initialize();

  const src = 'data:audio/webm;base64,AAECAwQ=';
  const queued = await offline.window.MessageModule.sendVoiceMessage(src, 'audio/webm', 4);
  assert.equal(queued.status, 'queued');
  assert.equal(queued.saved, true);
  assert.equal(queued.message.type, 'voice');
  assert.equal(queued.message.metadata.src, src);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), true);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a')[0].row.message_type, 'audio');

  const reopened = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await reopened.window.MessageModule.initialize();
  const restored = reopened.window.MessageModule.getMessage(queued.message.id);
  assert.equal(restored?.type, 'voice');
  assert.equal(restored?.metadata?.src, src);
  assert.equal(reopened.counters().insertCalls, 0);

  offline.setGetSessionError(null);
  offline.setOnline(true);
  await offline.emit('online');
  await settle();
  assert.equal(offline.counters().insertCalls, 1);
  assert.equal(offline.insertedRows[0].id, queued.message.id);
  assert.equal(offline.insertedRows[0].message_type, 'audio');
  assert.equal(offline.insertedRows[0].content, src);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);

  await offline.emit('online');
  await settle();
  assert.equal(offline.counters().insertCalls, 1);
});

test('un vocal en attente supprimé est retiré de l’outbox et ne part pas à la reconnexion', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AAECAwQ=', 'audio/webm', 3);
  const unrelated = await offline.window.MessageModule.sendTextMessage('message qui doit rester en attente');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', unrelated.message.id), true);

  assert.equal((await offline.window.MessageModule.deleteMessage(queued.message.id, false)).deletedForMe, true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', unrelated.message.id), true);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 1);

  offline.setOnline(true);
  offline.setGetSessionError(null);
  offline.setSession(makeSession('user-a'));
  await offline.emit('online');
  await settle();
  assert.equal(offline.counters().insertCalls, 1);
  assert.equal(offline.insertedRows[0].id, unrelated.message.id);
  assert.equal(offline.insertedRows[0].message_type, 'text');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', unrelated.message.id), false);
});

test('un vocal supprimé reste absent de l’outbox après fermeture et réouverture', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const first = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await first.window.MessageModule.initialize();
  const queued = await first.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 'audio/webm', 2);
  await first.window.MessageModule.deleteMessage(queued.message.id, false);

  const reopenedOffline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await reopenedOffline.window.MessageModule.initialize();
  assert.equal(reopenedOffline.window.MessageModule.getMessage(queued.message.id).deletedForMe, true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);

  const reopenedOnline = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await reopenedOnline.window.MessageModule.initialize();
  await settle();
  assert.equal(reopenedOnline.counters().insertCalls, 0);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 0);
});

test('la synchronisation nettoie une entrée d’outbox déjà marquée supprimée localement', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 'audio/webm', 2);
  database.seedLocalDeletion('user-a', 'conversation-user-a', queued.message.id);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), true);

  const reopened = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await reopened.window.MessageModule.initialize();
  await settle();
  assert.equal(reopened.counters().insertCalls, 0);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);
});

test('une suppression pendant un INSERT en cours n’annule pas la requête mais bloque toute reprise après échec', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 'audio/webm', 2);

  const deferredInsert = makeDeferred();
  const online = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredInsert });
  await online.window.MessageModule.initialize();
  await settle();
  assert.equal(online.insertedRows.length, 1, 'l’INSERT doit être parti avant la suppression');
  await online.window.MessageModule.deleteMessage(queued.message.id, false);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);

  deferredInsert.resolve({ data: null, error: { status: 503, message: 'échec temporaire après départ' } });
  await settle();
  assert.equal(online.window.MessageModule.getMessage(queued.message.id).deletedForMe, true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);

  await online.emit('online');
  await settle();
  assert.equal(online.counters().insertCalls, 1, 'aucune nouvelle tentative ne doit partir');
});

test('la suppression locale d’un vocal déjà envoyé ne modifie pas Supabase', async () => {
  const app = await seedAccount(makePersistentIndexedDB(), new Map(), 'user-a');
  const sent = await app.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 'audio/webm', 2);
  await settle();
  assert.equal(app.window.MessageModule.getMessage(sent.message.id).deliveryState, 'sent');
  assert.ok(['queued', 'sent'].includes(sent.status));
  const updatesBeforeDelete = app.counters().updateCalls;
  const deleted = await app.window.MessageModule.deleteMessage(sent.message.id, false);
  assert.equal(deleted.deletedForMe, true);
  assert.equal(app.counters().updateCalls, updatesBeforeDelete);
});

test('supprimer pour tout le monde conserve la mise à jour distante existante', async () => {
  const app = await seedAccount(makePersistentIndexedDB(), new Map(), 'user-a');
  const messageId = 'message-user-a';
  const deleted = await app.window.MessageModule.deleteMessage(messageId, true);
  assert.equal(app.counters().updateCalls, 1);
  assert.equal(deleted.deletedForEveryone, true);
});

test('un vocal reçu depuis Supabase est restauré en lecteur audio', async () => {
  const database = makePersistentIndexedDB();
  const src = 'data:audio/webm;base64,AQIDBA==';
  const app = makeApp({
    database,
    online: true,
    session: makeSession('user-a'),
    messagesByUser: {
      'user-a': [
        {
          id: 'audio-from-partner', conversation_id: 'conversation-user-a', sender_id: 'partner-user',
          content: src, message_type: 'audio', created_at: '2026-01-01T00:00:00.000Z'
        },
        {
          id: 'legacy-voice-from-partner', conversation_id: 'conversation-user-a', sender_id: 'partner-user',
          content: src, message_type: 'voice', created_at: '2026-01-02T00:00:00.000Z'
        }
      ]
    }
  });
  await app.window.MessageModule.initialize();
  for (const id of ['audio-from-partner', 'legacy-voice-from-partner']) {
    const voice = app.window.MessageModule.getMessage(id);
    assert.equal(voice?.sender, 'partner');
    assert.equal(voice?.type, 'voice');
    assert.equal(voice?.text, 'Note vocale');
    assert.equal(voice?.metadata?.src, src);
  }
});

test('une ancienne entrée vocale de l’outbox est envoyée en audio et confirmée sans doublon', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 'audio/webm', 2);
  database.setOutboxMessageType('user-a', 'conversation-user-a', queued.message.id, 'voice');

  const online = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await online.window.MessageModule.initialize();
  await settle();

  assert.equal(online.counters().insertCalls, 1);
  assert.equal(online.insertedRows[0].message_type, 'audio');
  assert.equal(online.window.MessageModule.getMessage(queued.message.id).type, 'voice');
  assert.equal(online.window.MessageModule.getMessage(queued.message.id).deliveryState, 'sent');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);
});

test('supprimer pour vous masque localement un message envoyé et reçu, persiste et ne modifie jamais Supabase', async () => {
  for (const [senderId, messageId] of [['user-a', 'sent-local-delete'], ['partner-user', 'received-local-delete']]) {
    const database = makePersistentIndexedDB();
    const storage = new Map();
    const row = {
      id: messageId, conversation_id: 'conversation-user-a', sender_id: senderId,
      content: 'message conservé chez le partenaire', message_type: 'text',
      created_at: '2026-01-01T00:00:00.000Z'
    };
    const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), messagesByUser: { 'user-a': [row] } });
    await app.window.MessageModule.initialize();
    assert.equal(app.window.MessageModule.getMessage(messageId).deletedForMe, false);

    const deleted = await app.window.MessageModule.deleteMessage(messageId, false);
    assert.equal(deleted.deletedForMe, true);
    assert.equal(app.counters().updateCalls, 0);

    const reopened = makeApp({ database, storage, online: true, session: makeSession('user-a'), messagesByUser: { 'user-a': [row] } });
    await reopened.window.MessageModule.initialize();
    assert.equal(reopened.window.MessageModule.getMessage(messageId).deletedForMe, true);
    assert.equal(reopened.counters().updateCalls, 0);

    const partner = makeApp({ database: makePersistentIndexedDB(), online: true, session: makeSession('partner-user'), messagesByUser: { 'partner-user': [row] } });
    await partner.window.MessageModule.initialize();
    assert.equal(partner.window.MessageModule.getMessage(messageId).deletedForMe, false);
    assert.equal(partner.counters().updateCalls, 0);
  }
});

test('la suppression locale reste appliquée au rechargement et aux événements Realtime', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  const row = {
    id: 'realtime-local-delete', conversation_id: 'conversation-user-a', sender_id: 'partner-user',
    content: 'toujours présent à distance', message_type: 'text', created_at: '2026-01-01T00:00:00.000Z'
  };
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), messagesByUser: { 'user-a': [row] } });
  await app.window.MessageModule.initialize();
  await app.window.MessageModule.deleteMessage(row.id, false);
  await app.realtime({ new: row });
  assert.equal(app.window.MessageModule.getMessage(row.id).deletedForMe, true);
  assert.equal(app.counters().updateCalls, 0);

  const reopened = makeApp({ database, storage, online: true, session: makeSession('user-a'), messagesByUser: { 'user-a': [row] } });
  await reopened.window.MessageModule.initialize();
  assert.equal(reopened.window.MessageModule.getMessage(row.id).deletedForMe, true);
  assert.equal(reopened.counters().updateCalls, 0);
});

test('un message en ligne utilise son UUID dans l’INSERT et sort de la file après confirmation', async () => {
  const database = makePersistentIndexedDB();
  const app = await seedAccount(database, new Map(), 'user-a');
  const result = await app.window.MessageModule.sendTextMessage('envoyé en ligne');
  assert.ok(['queued', 'sent'].includes(result.status));
  assert.equal(result.saved, true);
  await settle();
  const inserted = app.insertedRows[0];
  assert.ok(inserted);
  assert.match(inserted.id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.equal(result.message.id, inserted.id);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', inserted.id), false);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', inserted.id), true);
  assert.equal(app.window.MessageModule.getMessage(inserted.id).deliveryState, 'sent');
});

test('un envoi en ligne rend la main après sauvegarde et reste en attente jusqu’à confirmation', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const deferredInsert = makeDeferred();
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredInsert });
  await app.window.MessageModule.initialize();

  let sendResolved = false;
  const sending = app.window.MessageModule.sendTextMessage('envoi sans bloquer le compositeur')
    .then(result => { sendResolved = true; return result; });
  await settle();

  assert.equal(sendResolved, true, 'la sauvegarde locale ne doit pas attendre la réponse réseau');
  const result = await sending;
  assert.equal(result.status, 'queued');
  assert.equal(app.window.MessageModule.getMessage(result.message.id).deliveryState, 'queued');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', result.message.id), true);

  deferredInsert.resolve({ data: { ...database.listOutbox('user-a', 'conversation-user-a')[0].row, created_at: new Date().toISOString() }, error: null });
  await settle();
  assert.equal(app.window.MessageModule.getMessage(result.message.id).deliveryState, 'sent');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', result.message.id), false);
});

test('un vocal en ligne est persisté sans attendre la fin de son INSERT', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const deferredInsert = makeDeferred();
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredInsert });
  await app.window.MessageModule.initialize();

  let sendResolved = false;
  const sending = app.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 'audio/webm', 2)
    .then(result => { sendResolved = true; return result; });
  await settle();
  assert.equal(sendResolved, true);
  const result = await sending;
  assert.equal(result.status, 'queued');
  assert.equal(app.window.MessageModule.getMessage(result.message.id).deliveryState, 'queued');
  assert.equal(database.listOutbox('user-a', 'conversation-user-a')[0].row.message_type, 'audio');

  deferredInsert.resolve({ data: { ...database.listOutbox('user-a', 'conversation-user-a')[0].row, created_at: new Date().toISOString() }, error: null });
  await settle();
  assert.equal(app.window.MessageModule.getMessage(result.message.id).deliveryState, 'sent');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', result.message.id), false);
});

test('la reprise envoie la file après validation distante de session et conversation', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({
    database, storage, online: false, session: makeSession('user-a'), getSessionError: new Error('offline')
  });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendTextMessage('reprise sûre');
  assert.equal(queued.status, 'queued');

  offline.setOnline(true);
  offline.setGetSessionError(null);
  await offline.emit('online');
  await settle();

  const insert = offline.insertedRows[0];
  assert.equal(offline.counters().getUserCalls > 0, true);
  assert.equal(insert.id, queued.message.id);
  assert.equal(insert.conversation_id, 'conversation-user-a');
  assert.equal(insert.sender_id, 'user-a');
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), false);
  assert.equal(offline.window.MessageModule.getMessage(queued.message.id).deliveryState, 'sent');
});

test('une réponse réseau perdue est réconciliée par le même UUID sans doublon', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendTextMessage('réponse perdue');
  const id = queued.message.id;
  let attempts = 0;
  const online = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    insertHandler(row, call, remoteRows) {
      attempts += 1;
      if (attempts === 1) {
        remoteRows.set(row.id, { ...row, created_at: new Date().toISOString() });
        throw new TypeError('Connection lost after server commit');
      }
      return { data: null, error: { code: '23505', status: 409, message: 'duplicate primary key' } };
    }
  });
  await online.window.MessageModule.initialize();
  await settle();
  assert.equal(online.insertedRows[0].id, id);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), true);
  assert.equal(online.window.MessageModule.getMessage(id).deliveryState, 'failed');

  await online.window.MessageModule.retryQueuedMessage(id);
  await settle();
  assert.equal(attempts, 2);
  assert.equal(online.insertedRows[1].id, id);
  assert.equal(online.remoteRowsById.size, 1);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), false);
  assert.equal(online.window.MessageModule.getMessage(id).deliveryState, 'sent');
});

test('un INSERT Realtime reçu avant sa réponse confirme le même élément de file une seule fois', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const deferredInsert = makeDeferred();
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredInsert });
  await app.window.MessageModule.initialize();
  const sending = app.window.MessageModule.sendTextMessage('écho précoce');
  await settle();
  const queued = database.listOutbox('user-a', 'conversation-user-a')[0];
  assert.ok(queued);

  await app.realtime({ new: {
    ...queued.row,
    created_at: new Date().toISOString()
  } });
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.clientMessageId), false);
  deferredInsert.resolve({ data: { ...queued.row, created_at: new Date().toISOString() }, error: null });
  const result = await sending;

  assert.equal(result.status, 'queued');
  assert.equal(app.window.MessageModule.getMessage(queued.clientMessageId).deliveryState, 'sent');
  assert.equal(app.window.MessageModule.getMessages().filter(message => message.id === queued.clientMessageId).length, 1);
});

test('un changement de compte pendant le flush laisse la file dans le compte d’origine', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const deferredInsert = makeDeferred();
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a'), deferredInsert });
  app.domReady();
  await app.window.MessageModule.initialize();
  const sending = app.window.MessageModule.sendTextMessage('envoi du compte A');
  await settle();
  const queued = database.listOutbox('user-a', 'conversation-user-a')[0];
  assert.ok(queued);

  app.setSession(makeSession('user-b'));
  app.fireAuthState('SIGNED_IN', makeSession('user-b'));
  await settle();
  deferredInsert.resolve({ data: { ...queued.row, created_at: new Date().toISOString() }, error: null });
  await sending;
  await settle();

  assert.equal(app.window.MessageModule.getState().userId, 'user-b');
  assert.equal(app.window.MessageModule.getMessages().some(message => message.id === queued.clientMessageId), false);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.clientMessageId), true);
  assert.equal(database.hasOutbox('user-b', 'conversation-user-b', queued.clientMessageId), false);
});

test('une conversation distante différente bloque le flush et conserve la file', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendTextMessage('conversation vérifiée');
  const online = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    conversationIds: { 'user-a': 'different-conversation' }
  });
  await online.window.MessageModule.initialize();
  await settle();

  assert.equal(online.counters().insertCalls, 0);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', queued.message.id), true);
  assert.equal(online.window.MessageModule.getState().conversationId, 'different-conversation');
});

test('deux comptes partageant une conversation identique ne partagent pas leur file', async () => {
  const database = makePersistentIndexedDB();
  const storageA = new Map([[CACHE_USER_ID_KEY, 'user-a']]);
  const storageB = new Map([[CACHE_USER_ID_KEY, 'user-b']]);
  const bootstrap = makeApp({ database, storage: storageA, online: false, getSessionError: new Error('offline') });
  await bootstrap.window.MessageModule.initialize();
  database.seedContext('user-a', 'shared-conversation');
  database.seedContext('user-b', 'shared-conversation');

  const accountA = makeApp({ database, storage: storageA, online: false, getSessionError: new Error('offline') });
  await accountA.window.MessageModule.initialize();
  const queuedA = await accountA.window.MessageModule.sendTextMessage('privé au compte A');
  const accountB = makeApp({
    database, storage: storageB, online: true, session: makeSession('user-b'),
    conversationIds: { 'user-b': 'shared-conversation' }
  });
  await accountB.window.MessageModule.initialize();
  await settle();

  assert.equal(accountB.window.MessageModule.getState().conversationId, 'shared-conversation');
  assert.equal(accountB.window.MessageModule.getMessages().some(message => message.id === queuedA.message.id), false);
  assert.equal(accountB.counters().insertCalls, 0);
  assert.equal(database.hasOutbox('user-a', 'shared-conversation', queuedA.message.id), true);
  assert.equal(database.hasOutbox('user-b', 'shared-conversation', queuedA.message.id), false);
});

test('deux demandes concurrentes sont envoyées séquentiellement', async () => {
  const database = makePersistentIndexedDB();
  await seedAccount(database, new Map(), 'user-a');
  const firstInsert = makeDeferred();
  let active = 0;
  let maximumActive = 0;
  let insertNumber = 0;
  const app = makeApp({
    database, online: true, session: makeSession('user-a'),
    insertHandler: async row => {
      insertNumber += 1;
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      if (insertNumber === 1) await firstInsert.promise;
      active -= 1;
      return { data: { ...row, created_at: new Date().toISOString() }, error: null };
    }
  });
  await app.window.MessageModule.initialize();
  const sendOne = app.window.MessageModule.sendTextMessage('un');
  await settle();
  const sendTwo = app.window.MessageModule.sendTextMessage('deux');
  await settle();
  assert.equal(insertNumber, 1);
  firstInsert.resolve();
  const [first, second] = await Promise.all([sendOne, sendTwo]);
  await settle();

  assert.equal(first.saved, true);
  assert.equal(second.saved, true);
  assert.equal(insertNumber, 2, JSON.stringify(app.insertedRows));
  assert.equal(maximumActive, 1);
  await settle();
  assert.ok(app.insertedRows.every(rows => app.window.MessageModule.getMessage(rows.id)?.deliveryState === 'sent'));
});

test('la confirmation d’un message ne supprime pas la reprise planifiée d’un autre', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const first = await offline.window.MessageModule.sendTextMessage('échec transitoire');
  const second = await offline.window.MessageModule.sendTextMessage('envoi confirmé');

  let calls = 0;
  const online = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    insertHandler(row) {
      calls += 1;
      return calls === 1
        ? { data: null, error: { status: 503, message: 'service unavailable' } }
        : { data: { ...row, created_at: new Date().toISOString() }, error: null };
    }
  });
  await online.window.MessageModule.initialize();
  await settle();

  assert.equal(calls, 2);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', first.message.id), true);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', second.message.id), false);
  assert.equal(online.pendingTimers(), 1);
});

test('une écriture IndexedDB atomique échouée ne montre ni ne met en file le message', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  database.failNextWrite();
  const result = await offline.window.MessageModule.sendTextMessage('non sauvegardé');

  assert.equal(result.saved, false);
  assert.equal(offline.window.MessageModule.getMessages().some(message => message.text === 'non sauvegardé'), false);
  assert.equal(offline.counters().insertCalls, 0);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 0);
});

function namedBlob(content, type, name) {
  const blob = new Blob([content], { type });
  Object.defineProperty(blob, 'name', { value: name });
  return blob;
}

test('plusieurs photos hors ligne sont persistées et envoyées une seule fois après réouverture', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const photos = [namedBlob('photo-1', 'image/jpeg', 'un.jpg'), namedBlob('photo-2', 'image/png', 'deux.png')];
  const queued = await offline.window.MessageModule.sendMediaFiles(photos, 'image');
  assert.equal(queued.messages.length, 2);
  assert.equal(queued.errors.length, 0);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 2);
  assert.equal(offline.counters().insertCalls, 0);
  assert.equal(offline.storageUploads.length, 0);

  const reopened = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await reopened.window.MessageModule.initialize();
  await settle();
  assert.equal(reopened.storageUploads.length, 2);
  assert.equal(reopened.counters().insertCalls, 2);
  assert.equal(reopened.storageUploads.every(item => item.bucket === 'couple-photos' && item.options.upsert === false), true);
  assert.equal(reopened.insertedRows.every(rows => rows.message_type === 'image' && rows.metadata.kind === 'image'), true);
  assert.equal(new Set(reopened.insertedRows.map(rows => rows.id)).size, 2);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 0);
  await reopened.emit('online');
  await settle();
  assert.equal(reopened.counters().insertCalls, 2, 'une reconnexion répétée ne doit pas créer de doublon');
});

test('la musique utilise audio avec metadata, tandis que les anciens audios restent des vocaux', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const musicBlob = namedBlob('music bytes', 'audio/mpeg', 'chanson.mp3');
  const app = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await app.window.MessageModule.initialize();
  const result = await app.window.MessageModule.sendMediaFiles([musicBlob], 'music');
  await settle();
  const id = result.messages[0].id;
  assert.equal(app.storedMedia.has(`couple-music/${app.remoteRowsById.get(id).metadata.path}`), true);
  assert.equal(app.remoteRowsById.get(id).message_type, 'audio');
  assert.equal(app.remoteRowsById.get(id).metadata.kind, 'music');
  assert.equal(app.window.MessageModule.getMessage(id).type, 'music');

  const incoming = makeApp({
    database: makePersistentIndexedDB(), online: true, session: makeSession('user-a'),
    messagesByUser: { 'user-a': [
      { id: 'music-received', conversation_id: 'conversation-user-a', sender_id: 'partner-user', content: '🎵 piste.mp3', message_type: 'audio', metadata: { kind: 'music', bucket: 'couple-music', path: 'couple-user-a/partner-user/piste.mp3', name: 'piste.mp3', mimeType: 'audio/mpeg', size: 8 }, created_at: '2026-01-01T00:00:00Z' },
      { id: 'old-voice', conversation_id: 'conversation-user-a', sender_id: 'partner-user', content: 'data:audio/webm;base64,AQID', message_type: 'audio', created_at: '2026-01-01T00:00:01Z' }
    ] }
  });
  await incoming.window.MessageModule.initialize();
  assert.equal(incoming.window.MessageModule.getMessage('music-received').type, 'music');
  assert.equal(incoming.window.MessageModule.getMessage('old-voice').type, 'voice');
});

test('une erreur après upload reprend le même chemin sans upsert ni doublon', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendMediaFiles([namedBlob('content', 'image/jpeg', 'image.jpg')], 'image');
  const id = queued.messages[0].id;
  let first = true;
  const online = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    storageUploadHandler(upload, stored) {
      const key = `${upload.bucket}/${upload.path}`;
      if (first) { first = false; stored.set(key, upload.blob); return { data: null, error: { statusCode: '503', message: 'response lost' } }; }
      if (stored.has(key)) return { data: null, error: { statusCode: '409', message: 'already exists' } };
      stored.set(key, upload.blob);
      return { data: { path: upload.path }, error: null };
    }
  });
  await online.window.MessageModule.initialize();
  await settle();
  assert.equal(online.counters().insertCalls, 0);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), true);
  assert.equal(online.window.MessageModule.getMessage(id).deliveryState, 'failed');
  await online.window.MessageModule.retryQueuedMessage(id);
  await settle();
  assert.equal(online.storageUploads.length, 2);
  assert.equal(online.storageUploads.every(item => item.options.upsert === false), true);
  assert.equal(online.counters().insertCalls, 1);
  assert.equal(online.insertedRows[0].id, id);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), false);
});

test('la suppression locale d’une photo envoyée ne modifie pas le message distant ni le fichier', async () => {
  const app = await seedAccount(makePersistentIndexedDB(), new Map(), 'user-a');
  const result = await app.window.MessageModule.sendMediaFiles([namedBlob('photo', 'image/jpeg', 'photo.jpg')], 'image');
  await settle();
  const id = result.messages[0].id;
  const row = app.remoteRowsById.get(id);
  const objectKey = `couple-photos/${row.metadata.path}`;
  assert.equal(app.storedMedia.has(objectKey), true);
  const updates = app.counters().updateCalls;
  assert.equal((await app.window.MessageModule.deleteMessage(id, false)).deletedForMe, true);
  assert.equal(app.counters().updateCalls, updates);
  assert.equal(app.storedMedia.has(objectKey), true);
});

test('un sticker envoyé hors ligne reprend la même entrée UUID au redémarrage et charge le PNG une fois', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const png = namedBlob('png-bytes', 'image/png', 'bonjour.png');
  png.stickerId = 'catalog-love-heart'; png.category = 'romantique'; png.title = 'Je t’aime';
  const queued = await offline.window.MessageModule.sendMediaFiles([png], 'sticker');
  assert.equal(queued.messages.length, 1);
  const id = queued.messages[0].id;
  assert.match(id, /^[0-9a-f-]{36}$/i);
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 1);
  assert.equal(offline.storageUploads.length, 0);

  const reopened = makeApp({ database, storage, online: true, session: makeSession('user-a') });
  await reopened.window.MessageModule.initialize();
  await settle();
  const row = reopened.remoteRowsById.get(id);
  assert.equal(reopened.storageUploads.length, 1);
  assert.equal(reopened.storageUploads[0].bucket, 'couple-photos');
  assert.equal(reopened.storageUploads[0].options.upsert, false);
  assert.equal(reopened.storageUploads[0].path, `couple-user-a/user-a/${id}.png`);
  assert.equal(row.message_type, 'sticker');
  assert.equal(row.metadata.kind, 'sticker');
  assert.equal(row.metadata.stickerId, 'catalog-love-heart');
  assert.equal(row.metadata.category, 'romantique');
  assert.equal(database.listOutbox('user-a', 'conversation-user-a').length, 0);
  await reopened.emit('online'); await settle();
  assert.equal(reopened.counters().insertCalls, 1);
  assert.equal(reopened.storageUploads.length, 1);
});

test('un sticker reçu via Realtime est normalisé, signé temporairement, mis en cache et supprimé localement sans toucher au distant', async () => {
  const database = makePersistentIndexedDB();
  const blob = namedBlob('received-png', 'image/png', 'received.png');
  const path = 'couple-user-a/partner-user/received.png';
  const app = await seedAccount(database, new Map(), 'user-a');
  const row = {
    id: 'sticker-realtime', conversation_id: 'conversation-user-a', sender_id: 'partner-user',
    content: 'Sticker · Bisou', message_type: 'sticker',
    metadata: { kind: 'sticker', bucket: 'couple-photos', path, name: 'bisou.png', title: 'Bisou', stickerId: 'custom-1', category: 'personal', mimeType: 'image/png', size: blob.size },
    created_at: '2026-01-01T00:00:00Z'
  };
  app.storedMedia.set(`couple-photos/${path}`, blob);
  app.remoteRowsById.set(row.id, row);
  assert.equal(app.counters().subscribeCalls, 1);
  await app.realtime({ new: row }); await settle();
  const message = app.window.MessageModule.getMessage(row.id);
  assert.equal(message?.type, 'sticker');
  assert.equal(message.metadata.title, 'Bisou');
  const signed = await app.window.MessageModule.createSignedMediaUrl('couple-photos', path);
  assert.match(signed, /^https:\/\/signed\.invalid\//);
  assert.equal(message.metadata.signedUrl, undefined);
  const cached = await app.window.MessageModule.cacheRemoteMedia(row.id);
  assert.equal(cached.type, 'image/png');
  assert.equal(app.window.MessageModule.getMessage(row.id).metadata.localBlob.size, blob.size);

  const updates = app.counters().updateCalls;
  await app.window.MessageModule.deleteMessage(row.id, false);
  assert.equal(app.counters().updateCalls, updates);
  assert.equal(app.storedMedia.has(`couple-photos/${path}`), true);
  assert.deepEqual(app.remoteRowsById.get(row.id), row, 'la suppression locale ne modifie pas la ligne distante');
});

test('un échec de réponse Storage reprend le sticker au même chemin sans écraser ni créer de doublon', async () => {
  const database = makePersistentIndexedDB(); const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const png = namedBlob('final-png', 'image/png', 'sticker.png');
  png.stickerId = 'my-sticker';
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const queued = await offline.window.MessageModule.sendMediaFiles([png], 'sticker');
  const id = queued.messages[0].id;
  let first = true;
  const online = makeApp({ database, storage, online: true, session: makeSession('user-a'),
    storageUploadHandler(upload, stored) {
      const key = `${upload.bucket}/${upload.path}`;
      if (first) { first = false; stored.set(key, upload.blob); return { data: null, error: { statusCode: '503', message: 'response lost' } }; }
      if (stored.has(key)) return { data: null, error: { statusCode: '409', message: 'already exists' } };
      stored.set(key, upload.blob); return { data: { path: upload.path }, error: null };
    }
  });
  await online.window.MessageModule.initialize(); await settle();
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), true);
  assert.equal(online.counters().insertCalls, 0);
  await online.window.MessageModule.retryQueuedMessage(id); await settle();
  assert.equal(online.storageUploads.length, 2);
  assert.equal(online.storageUploads[0].path, online.storageUploads[1].path);
  assert.ok(online.storageUploads.every(item => item.options.upsert === false));
  assert.equal(online.counters().insertCalls, 1);
  assert.equal(online.insertedRows[0].id, id);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), false);
});

test('un média reçu utilise une URL signée au rendu et conserve seulement le fichier en cache', async () => {
  const database = makePersistentIndexedDB();
  const path = 'couple-user-a/partner-user/received.mp3';
  const audio = namedBlob('partner music', 'audio/mpeg', 'received.mp3');
  const app = makeApp({
    database, online: true, session: makeSession('user-a'),
    messagesByUser: { 'user-a': [{
      id: 'received-music', conversation_id: 'conversation-user-a', sender_id: 'partner-user',
      content: '🎵 received.mp3', message_type: 'audio',
      metadata: { kind: 'music', bucket: 'couple-music', path, name: 'received.mp3', mimeType: 'audio/mpeg', size: audio.size },
      created_at: '2026-01-01T00:00:00Z'
    }] }
  });
  await app.window.MessageModule.initialize();
  const message = app.window.MessageModule.getMessage('received-music');
  assert.equal(message.type, 'music');
  app.storedMedia.set(`couple-music/${path}`, audio);

  const signedUrl = await app.window.MessageModule.createSignedMediaUrl('couple-music', path);
  assert.match(signedUrl, /^https:\/\/signed\.invalid\//);
  assert.deepEqual(app.signedMediaUrls[0], { bucket: 'couple-music', path, expiresIn: 3600 });
  assert.equal(message.metadata.signedUrl, undefined);
  const cachedBlob = await app.window.MessageModule.cacheRemoteMedia('received-music');
  assert.equal(cachedBlob.size, audio.size);
  assert.equal(cachedBlob.type, audio.type);
  assert.equal(app.window.MessageModule.getMessage('received-music').metadata.localBlob.size, audio.size);
  assert.equal(app.window.MessageModule.getMessage('received-music').metadata.signedUrl, undefined);
  assert.equal(app.signedMediaUrls.length, 1, 'la mise en cache du fichier ne recrée ni ne persiste l’URL signée');
});
