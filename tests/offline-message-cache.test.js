const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const phoneAuthSource = fs.readFileSync(path.join(projectRoot, 'js/phone-auth.js'), 'utf8');
const messagesSource = fs.readFileSync(path.join(projectRoot, 'js/messages.js'), 'utf8');
const CACHE_USER_ID_KEY = 'carnet_message_cache_user_id';

function makePersistentIndexedDB() {
  let database = null;
  const stores = new Map();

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
        stores.set(name, { keyPath: options.keyPath, records: new Map() });
        return { createIndex() {} };
      },
      transaction(storeName) {
        const transaction = { error: null };
        transaction.objectStore = requestedStoreName => {
          const definition = stores.get(requestedStoreName || storeName);
          if (!definition) throw new Error(`Missing object store: ${requestedStoreName || storeName}`);
          const keyFor = value => JSON.stringify(Array.isArray(definition.keyPath)
            ? definition.keyPath.map(key => value[key])
            : value[definition.keyPath]);
          return {
            put(value) {
              definition.records.set(keyFor(value), structuredClone(value));
              setImmediate(() => transaction.oncomplete?.());
            },
            get(key) {
              return requestFor(() => {
                const value = definition.records.get(JSON.stringify(key));
                return value ? structuredClone(value) : undefined;
              });
            },
            index() {
              return {
                getAll(range) {
                  return requestFor(() => [...definition.records.values()]
                    .filter(record => record.userId === range.value[0]
                      && record.conversationId === range.value[1])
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
    hasMessage(userId, conversationId, messageId) {
      return stores.get('messages')?.records.has(
        JSON.stringify([userId, conversationId, String(messageId)])
      ) || false;
    }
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
  deferredMessages = null }) {
  const elements = new Map();
  const documentReadyCallbacks = [];
  const windowListeners = new Map();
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
    from(table) {
      fromCalls += 1;
      const query = {
        action: null,
        insertedRows: null,
        select() { return query; },
        eq() { return query; },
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
            : { id: `conversation-${userId}` };
          return Promise.resolve({ data, error: null });
        },
        insert(rows) { insertCalls += 1; query.action = 'insert'; query.insertedRows = rows; return query; },
        single() {
          if (deferredInsert) return deferredInsert.promise;
          return Promise.resolve({ data: {
            id: `sent-${insertCalls}`, ...query.insertedRows,
            created_at: query.insertedRows?.created_at || new Date().toISOString()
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
    IDBKeyRange: { only: value => ({ value }) },
    supabaseClient,
    normalizeMessage: message => ({
      sender: 'partner', type: 'text', status: 'sent', createdAt: Date.now(), ...message
    }),
    createMessagePayload: (text, type, attachment, replyTo) => ({
      id: `local-${Date.now()}`, text, type, attachment, replyTo, createdAt: Date.now()
    }),
    showToast() {},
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

test('les envois et requireSession sont refusés dans le mode cache hors ligne', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');

  const app = makeApp({ database, storage, online: false, getSessionError: new Error('network unavailable') });
  await app.window.MessageModule.initialize();
  const before = Array.from(app.window.MessageModule.getMessages(), message => message.id);

  assert.equal(await app.window.CarnetAuth.requireSession(), false);
  assert.equal(await app.window.MessageModule.sendTextMessage('must not send'), null);
  await app.window.MessageModule.importMessages([{ id: 'offline-import', text: 'must not import' }]);
  assert.equal(await app.window.MessageModule.updateMessage('message-user-a', { text: 'must not edit' }), null);
  assert.equal(await app.window.MessageModule.deleteMessage('message-user-a', true), null);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages(), message => message.id), before);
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
  app.setOnline(false);
  await app.emit('offline');
  deferredInsert.resolve({ data: {
    id: 'late-send', conversation_id: 'conversation-user-a', sender_id: 'user-a',
    content: 'envoi interrompu', message_type: 'text', created_at: new Date().toISOString()
  }, error: null });

  assert.equal(await sending, null);
  assert.deepEqual(Array.from(app.window.MessageModule.getMessages(), message => message.id), before);
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', 'late-send'), false);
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
  assert.equal(await app.window.MessageModule.sendTextMessage('must stay blocked'), null);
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
