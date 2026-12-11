const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const projectRoot = path.resolve(__dirname, '..');
const phoneAuthSource = fs.readFileSync(path.join(projectRoot, 'js/phone-auth.js'), 'utf8');
const messagesSource = fs.readFileSync(path.join(projectRoot, 'js/messages.js'), 'utf8');
const appScriptSource = fs.readFileSync(path.join(projectRoot, 'js/script.js'), 'utf8');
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
    getMessageRecord(userId, conversationId, messageId) {
      const record = stores.get('messages')?.records.get(
        JSON.stringify([userId, conversationId, String(messageId)])
      );
      return record ? structuredClone(record.message) : null;
    },
    listOutbox(userId, conversationId) {
      return [...(stores.get('outbox')?.records.values() || [])]
        .filter(record => record.userId === userId && record.conversationId === conversationId)
        .map(record => structuredClone(record));
    },
    listStore(name) {
      return [...(stores.get(name)?.records.values() || [])].map(record => structuredClone(record));
    },
    setStorageCleanupNextAttemptAt(messageId, timestamp) {
      const store = stores.get('storage_cleanup');
      if (!store) return false;
      const record = store.records.get(JSON.stringify(['user-a', 'conversation-user-a', String(messageId)]));
      if (!record) return false;
      record.nextAttemptAt = timestamp;
      store.records.set(JSON.stringify(['user-a', 'conversation-user-a', String(messageId)]), record);
      return true;
    },
    updateOutbox(userId, conversationId, messageId, patch) {
      const store = stores.get('outbox');
      const key = JSON.stringify([userId, conversationId, String(messageId)]);
      const record = store?.records.get(key);
      if (!record) return false;
      Object.assign(record, structuredClone(patch));
      store.records.set(key, record);
      return true;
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
  storageUploadHandler = null, storageDownloadHandler = null, storageRemoveHandler = null, tusUploadHandler = null,
  receiptRows = [], receiptSelectError = null, receiptRpcHandler = null, deletionRpcHandler = null,
  conversationDeletionRows = [] }) {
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
  let receiptRealtimeCallback = null;
  let firstDeferredMessages = deferredMessages;
  let firstDeferredInsert = deferredInsert;
  const insertedRows = [];
  const messageReceiptRows = structuredClone(receiptRows);
  const conversationDeletionRequests = structuredClone(conversationDeletionRows);
  const receiptRpcCalls = [];
  const storedMedia = new Map();
  const storageUploads = [];
  const signedMediaUrls = [];
  const storageRemovals = [];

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
    querySelectorAll() { return []; },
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
    async rpc(name, args) {
      receiptRpcCalls.push({ name, args: structuredClone(args) });
      if (receiptRpcHandler) return receiptRpcHandler(name, args, messageReceiptRows, currentSession, messagesByUser);
      if (deletionRpcHandler && ['get_messages_deletable_for_everyone', 'delete_message_for_everyone'].includes(name)) {
        return deletionRpcHandler(name, args, remoteRowsById, currentSession);
      }
      if (deletionRpcHandler && ['request_conversation_deletion', 'respond_to_conversation_deletion'].includes(name)) {
        return deletionRpcHandler(name, args, conversationDeletionRequests, currentSession);
      }
      if (name === 'get_messages_deletable_for_everyone') {
        return { data: args.p_message_ids, error: null };
      }
      if (name === 'delete_message_for_everyone') {
        const row = remoteRowsById.get(args.p_message_id);
        if (!row || row.conversation_id !== args.p_conversation_id || row.sender_id !== currentSession?.user?.id) {
          return { data: false, error: null };
        }
        row.deleted_at = new Date().toISOString();
        return { data: true, error: null };
      }
      if (name !== 'record_message_receipts') return { data: null, error: { code: 'PGRST202', message: `function ${name} does not exist` } };
      const readerId = currentSession?.user?.id;
      const messageRows = [
        ...(messagesByUser[readerId] || []),
        ...remoteRowsById.values()
      ];
      const now = new Date().toISOString();
      args.p_message_ids.forEach(messageId => {
        const message = messageRows.find(row => String(row.id) === String(messageId));
        if (!message || message.conversation_id !== args.p_conversation_id || message.sender_id === readerId) {
          return;
        }
        const existing = messageReceiptRows.find(row =>
          String(row.message_id) === String(messageId) && row.reader_id === readerId);
        if (existing) {
          existing.opened_at ||= now;
          if (args.p_level === 'seen') existing.seen_at ||= now;
        } else {
          messageReceiptRows.push({
            message_id: String(messageId),
            conversation_id: args.p_conversation_id,
            reader_id: readerId,
            opened_at: now,
            seen_at: args.p_level === 'seen' ? now : null
          });
        }
      });
      return { data: null, error: null };
    },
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
          async list(folder, options = {}) {
            const prefix = `${bucket}/${folder}/`;
            const data = [...storedMedia.entries()]
              .filter(([key]) => key.startsWith(prefix))
              .map(([key, blob]) => ({
                name: key.slice(prefix.length),
                metadata: { size: blob.size, mimetype: blob.type }
              }))
              .filter(item => !options.search || item.name.includes(options.search))
              .slice(0, options.limit || 100);
            return { data, error: null };
          },
          async remove(paths) {
            storageRemovals.push({ bucket, paths: [...paths] });
            if (storageRemoveHandler) return storageRemoveHandler({ bucket, paths: [...paths] }, storedMedia, storageRemovals.length);
            paths.forEach(path => storedMedia.delete(`${bucket}/${path}`));
            return { data: paths.map(name => ({ name })), error: null };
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
        updatePatch: null,
        insertedRows: null,
        filters: {},
        select() { return query; },
        eq(column, value) { query.filters[column] = value; return query; },
        neq(column, value) { query.filters[`!${column}`] = value; return query; },
        is(column, value) { query.filters[`is:${column}`] = value; return query; },
        limit(value) { query.limit = value; return query; },
        order() {
          if (table === 'conversation_deletion_requests') return query;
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
        then(resolve, reject) {
          if (table === 'conversation_deletion_requests') {
            const rows = conversationDeletionRequests.filter(row =>
              Object.entries(query.filters).every(([key, value]) => row[key] === value));
            return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
          }
          if (table === 'message_receipts') {
            const result = receiptSelectError
              ? { data: null, error: receiptSelectError }
              : {
                data: messageReceiptRows.filter(row => row.conversation_id === query.filters.conversation_id),
                error: null
              };
            return Promise.resolve(result).then(resolve, reject);
          }
          if (query.action === 'update') {
            const performUpdate = () => {
              const row = remoteRowsById.get(query.filters.id);
              if (row && (!query.filters.conversation_id || row.conversation_id === query.filters.conversation_id)) {
                Object.assign(row, query.updatePatch || {});
              }
              return { data: row || null, error: null };
            };
            return (deferredUpdate ? deferredUpdate.promise : Promise.resolve().then(performUpdate)).then(resolve, reject);
          }
          const filteredRows = [...remoteRowsById.values()].filter(row => Object.entries(query.filters).every(([key, value]) => {
            if (key.startsWith('!')) return row[key.slice(1)] !== value;
            if (key.startsWith('is:')) return (row[key.slice(3)] ?? null) === value;
            if (key === 'metadata->>bucket') return row.metadata?.bucket === value;
            if (key === 'metadata->>path') return row.metadata?.path === value;
            return row[key] === value;
          }));
          const rows = query.limit ? filteredRows.slice(0, query.limit) : filteredRows;
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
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
        update(patch) { updateCalls += 1; query.action = 'update'; query.updatePatch = patch; return query; }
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
    carnetSupabaseConfig: { url: 'https://project.supabase.co' },
    tus: tusUploadHandler ? {
      Upload: class {
        constructor(blob, options) { this.blob = blob; this.options = options; }
        start() {
          void Promise.resolve().then(() => tusUploadHandler({
            blob: this.blob, options: this.options, storedMedia
          })).catch(error => { void this.options.onError?.(error); });
        }
      }
    } : undefined,
    IDBKeyRange: { only: value => ({ value }) },
    supabaseClient,
    normalizeMessage: message => ({
      sender: 'partner', type: 'text', status: 'sent', createdAt: Date.now(), ...message,
      text: message.text || message.content || message.title || ''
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
      async subscribeToMessageReceipts(conversationId, callback) {
        receiptRealtimeCallback = callback;
        window.lastReceiptRealtimeConversationId = conversationId;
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
    URL,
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
    counters: () => ({ fromCalls, subscribeCalls, unsubscribeCalls, getUserCalls, insertCalls, updateCalls, receiptRpcCalls: receiptRpcCalls.length }),
    pendingTimers: () => pendingWindowTimers.size,
    insertedRows,
    remoteRowsById,
    storedMedia,
    storageUploads,
    signedMediaUrls,
    storageRemovals,
    messageReceiptRows,
    conversationDeletionRequests,
    receiptRpcCalls,
    realtime(payload) { return window.RealtimeModule.fire(payload); },
    receiptRealtime(payload) { return receiptRealtimeCallback?.(payload); },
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

function deletionRequestFixture(overrides = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    conversation_id: 'conversation-user-a',
    couple_id: 'couple-user-a',
    requester_id: 'user-a',
    recipient_id: 'user-b',
    status: 'pending',
    created_at: '2026-12-10T12:00:00.000Z',
    expires_at: '2026-12-11T12:00:00.000Z',
    responded_at: null,
    completed_at: null,
    ...overrides
  };
}

test('une demande de suppression valide est envoyée et reste en attente', async () => {
  const request = deletionRequestFixture();
  let requestCalls = 0;
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-a'),
    conversationIds: { 'user-a': request.conversation_id },
    deletionRpcHandler(name, args, rows, session) {
      if (name !== 'request_conversation_deletion') throw new Error(`RPC inattendue: ${name}`);
      requestCalls += 1;
      assert.equal(args.p_conversation_id, request.conversation_id);
      assert.equal(session.user.id, request.requester_id);
      rows.push({ ...request });
      return { data: { ...request }, error: null };
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  const sent = await app.window.MessageModule.requestConversationDeletion();
  assert.equal(requestCalls, 1);
  assert.equal(sent.status, 'pending');
  assert.equal(app.window.MessageModule.getState().deletionRequests[0].id, request.id);
  assert.equal(app.window.MessageModule.getState().conversationPurging, false);
});

test('une erreur RPC ou une réponse invalide ne crée aucune demande locale', async () => {
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-a'),
    deletionRpcHandler(name) {
      if (name === 'request_conversation_deletion') {
        return { data: null, error: { code: '42501', message: 'Conversation unavailable' } };
      }
      throw new Error(`RPC inattendue: ${name}`);
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  await assert.rejects(
    () => app.window.MessageModule.requestConversationDeletion(),
    error => error?.message === 'Conversation unavailable'
  );
  assert.deepEqual(app.window.MessageModule.getState().deletionRequests, []);
});

test('une demande concurrente est refusée par le serveur sans modifier les contenus', async () => {
  const request = deletionRequestFixture();
  let requestCalls = 0;
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-a'),
    conversationIds: { 'user-a': request.conversation_id },
    messagesByUser: {
      'user-a': [{
        id: 'message-kept',
        conversation_id: request.conversation_id,
        sender_id: 'user-a',
        content: 'conservé',
        message_type: 'text',
        created_at: '2026-12-10T11:00:00.000Z'
      }]
    },
    deletionRpcHandler(name, args, rows) {
      if (name !== 'request_conversation_deletion') throw new Error(`RPC inattendue: ${name}`);
      requestCalls += 1;
      if (rows.some(row => row.status === 'pending')) {
        return { data: null, error: { code: '23505', message: 'A deletion request is already pending' } };
      }
      rows.push({ ...request });
      return { data: { ...request }, error: null };
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  await app.window.MessageModule.requestConversationDeletion();
  await assert.rejects(
    () => app.window.MessageModule.requestConversationDeletion(),
    error => error?.message === 'A deletion request is already pending'
  );
  assert.equal(requestCalls, 2);
  assert.equal(app.window.MessageModule.getMessages().length, 1);
  assert.equal(app.window.MessageModule.getMessage('message-kept').deletedForEveryone, false);
});

test('le partenaire reçoit une demande et peut accepter ou refuser sans supprimer avant l’accord', async () => {
  const request = deletionRequestFixture({ couple_id: 'couple-user-b' });
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-b'),
    conversationIds: { 'user-b': request.conversation_id },
    conversationDeletionRows: [request],
    deletionRpcHandler(name, args, rows, session) {
      const current = rows.find(row => row.id === args.p_request_id);
      if (!current || current.recipient_id !== session.user.id) {
        return { data: null, error: { code: '42501', message: 'Only the recipient can respond' } };
      }
      current.status = args.p_accept ? 'accepted' : 'rejected';
      current.responded_at = '2026-12-10T12:10:00.000Z';
      return { data: { ...current }, error: null };
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  assert.equal(app.window.MessageModule.getState().deletionRequests[0].status, 'pending');
  assert.equal(app.window.MessageModule.getState().conversationPurging, false);
  const refused = await app.window.MessageModule.respondToConversationDeletion(request.id, false);
  assert.equal(refused.status, 'rejected');
  assert.equal(app.window.MessageModule.getState().deletionRequests[0].status, 'rejected');
  assert.equal(app.window.MessageModule.getState().conversationPurging, false);
});

test('un partenaire non autorisé ne peut pas répondre à une demande', async () => {
  const request = deletionRequestFixture({ couple_id: 'couple-user-a', recipient_id: 'user-b' });
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-a'),
    conversationIds: { 'user-a': request.conversation_id },
    conversationDeletionRows: [request],
    deletionRpcHandler(name, args, rows, session) {
      const current = rows.find(row => row.id === args.p_request_id);
      if (!current || current.recipient_id !== session.user.id) {
        return { data: null, error: { code: '42501', message: 'Only the recipient can respond' } };
      }
      return { data: current, error: null };
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  await assert.rejects(
    () => app.window.MessageModule.respondToConversationDeletion(request.id, true),
    error => error?.message === 'Only the recipient can respond'
  );
  assert.equal(app.window.MessageModule.getState().deletionRequests[0].status, 'pending');
});

test('l’acceptation conserve les contenus jusqu’à une purge serveur séparée', async () => {
  const request = deletionRequestFixture({ couple_id: 'couple-user-b' });
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-b'),
    conversationIds: { 'user-b': request.conversation_id },
    conversationDeletionRows: [request],
    messagesByUser: {
      'user-b': [{
        id: 'message-kept-after-acceptance',
        conversation_id: request.conversation_id,
        sender_id: 'user-a',
        content: 'toujours présent',
        message_type: 'text',
        created_at: '2026-12-10T11:00:00.000Z'
      }]
    },
    deletionRpcHandler(name, args, rows, session) {
      const current = rows.find(row => row.id === args.p_request_id);
      if (!current || current.recipient_id !== session.user.id || current.status !== 'pending') {
        return { data: null, error: { code: 'P0001', message: 'Deletion request is no longer pending' } };
      }
      current.status = 'accepted';
      current.responded_at = '2026-12-10T12:10:00.000Z';
      return { data: { ...current }, error: null };
    }
  });
  app.domReady();
  await app.window.MessageModule.initialize();
  await settle();

  const accepted = await app.window.MessageModule.respondToConversationDeletion(request.id, true);
  assert.equal(accepted.status, 'accepted');
  assert.equal(app.window.MessageModule.getState().conversationPurging, false);
  assert.equal(app.window.MessageModule.getMessages().length, 1);
  assert.equal(app.window.MessageModule.getMessage('message-kept-after-acceptance').deletedForEveryone, false);
});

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

test('un ancien message en cache avec le champ content conserve son texte après réouverture', async () => {
  assert.match(appScriptSource, /text: message\.text \|\| message\.content \|\| message\.title/);
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  database.seedMessage('user-a', 'conversation-user-a', {
    id: 'legacy-content-message', sender: 'partner', type: 'text',
    content: 'Texte historique conservé', createdAt: '2025-04-12T10:00:00.000Z'
  });

  const reopened = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  reopened.domReady();
  await reopened.window.MessageModule.initialize();

  assert.equal(reopened.window.MessageModule.getState().offlineReadOnly, true);
  assert.ok(reopened.window.MessageModule.getMessages().some(message => message.id === 'legacy-content-message'));
  const restored = reopened.window.MessageModule.getMessage('legacy-content-message');
  assert.equal(restored?.text, 'Texte historique conservé');
  assert.equal(restored?.id, 'legacy-content-message');
  assert.equal(database.hasMessage('user-a', 'conversation-user-a', 'legacy-content-message'), true);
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
  assert.deepEqual(
    JSON.parse(JSON.stringify(Array.from(app.window.MessageModule.getMessages()))),
    JSON.parse(JSON.stringify(before))
  );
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
  app.remoteRowsById.set(messageId, {
    id: messageId,
    conversation_id: 'conversation-user-a',
    sender_id: 'user-a',
    content: 'hello-user-a',
    message_type: 'text',
    created_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null
  });
  const deleted = await app.window.MessageModule.deleteMessage(messageId, true);
  assert.equal(app.counters().updateCalls, 0);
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

async function queueOfflineVideo(database = makePersistentIndexedDB(), storage = new Map()) {
  await seedAccount(database, storage, 'user-a');
  const offline = makeApp({ database, storage, online: false, getSessionError: new Error('offline') });
  await offline.window.MessageModule.initialize();
  const file = namedBlob('video bytes', 'video/mp4', 'clip.mp4');
  const result = await offline.window.MessageModule.sendMediaFiles([file], 'video', null, [12]);
  assert.equal(result.messages.length, 1);
  return { database, storage, offline, id: result.messages[0].id, file };
}

async function completeTusUpload({ blob, options, storedMedia }) {
  storedMedia.set(`${options.metadata.bucketName}/${options.metadata.objectName}`, blob);
  await options.onSuccess();
}

test('une vidéo en attente conserve son Blob dans le message et l’outbox', async () => {
  const { database, offline, id } = await queueOfflineVideo();
  const cached = database.getMessageRecord('user-a', 'conversation-user-a', id);
  const queued = database.listOutbox('user-a', 'conversation-user-a')[0];
  assert.equal(offline.window.MessageModule.getMessage(id).deliveryState, 'queued');
  assert.equal(cached.metadata.localBlob.size > 0, true);
  assert.equal(queued.message.metadata.localBlob.size, cached.metadata.localBlob.size);
});

test('une vidéo en cours de transfert conserve son Blob jusqu’à la confirmation', async () => {
  const { database, storage, id } = await queueOfflineVideo();
  const progress = makeDeferred();
  const hold = makeDeferred();
  let uploadOptions;
  const uploading = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: async ({ blob, options }) => {
      uploadOptions = options;
      options.onProgress(Math.max(1, Math.floor(blob.size / 2)), blob.size);
      progress.resolve();
      await hold.promise;
    }
  });
  await uploading.window.MessageModule.initialize();
  await progress.promise;
  await settle();
  assert.equal(uploading.window.MessageModule.getMessage(id).deliveryState, 'sending');
  assert.ok(database.getMessageRecord('user-a', 'conversation-user-a', id).metadata.localBlob);
  assert.ok(database.listOutbox('user-a', 'conversation-user-a')[0].message.metadata.localBlob);
  await uploadOptions.onError(new Error('simulated interrupted upload'));
  hold.resolve();
  await settle();
  assert.ok(database.getMessageRecord('user-a', 'conversation-user-a', id).metadata.localBlob);
});

test('une vidéo dont le téléversement échoue conserve son Blob pour la reprise', async () => {
  const { database, storage, id } = await queueOfflineVideo();
  const failed = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: async ({ options }) => { await options.onError(new Error('simulated upload failure')); }
  });
  await failed.window.MessageModule.initialize();
  await settle();
  assert.equal(failed.window.MessageModule.getMessage(id).deliveryState, 'failed');
  assert.ok(database.getMessageRecord('user-a', 'conversation-user-a', id).metadata.localBlob);
  assert.ok(database.listOutbox('user-a', 'conversation-user-a')[0].message.metadata.localBlob);
});

test('une vidéo confirmée dans Storage et par UUID distant libère son Blob local', async () => {
  const { database, storage, id } = await queueOfflineVideo();
  const sent = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: completeTusUpload
  });
  await sent.window.MessageModule.initialize();
  await settle();
  const row = sent.remoteRowsById.get(id);
  assert.equal(row.id, id);
  assert.equal(row.sender_id, 'user-a');
  assert.equal(row.conversation_id, 'conversation-user-a');
  assert.equal(sent.window.MessageModule.getMessage(id).deliveryState, 'sent');
  const delivered = sent.window.MessageModule.getMessage(id);
  const cached = database.getMessageRecord('user-a', 'conversation-user-a', id);
  assert.equal(Object.hasOwn(delivered.metadata, 'localBlob'), false);
  assert.equal(Object.hasOwn(cached.metadata, 'localBlob'), false);
  assert.equal(Object.hasOwn(delivered, 'videoUploadUrl'), false);
  assert.equal(Object.hasOwn(delivered, 'deliveryProgress'), false);
  assert.equal(Object.hasOwn(cached, 'videoUploadUrl'), false);
  assert.equal(Object.hasOwn(cached, 'deliveryProgress'), false);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), false);
});

test('une confirmation distante incertaine ne supprime pas le Blob vidéo', async () => {
  const { database, storage, id } = await queueOfflineVideo();
  const uncertain = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: completeTusUpload,
    insertHandler(rows, call, remoteRows) {
      remoteRows.set(rows.id, { ...rows, id: rows.id, created_at: rows.created_at });
      return { data: null, error: { status: 503, message: 'response lost after commit' } };
    }
  });
  await uncertain.window.MessageModule.initialize();
  await settle();
  assert.equal(uncertain.remoteRowsById.has(id), true, 'la réponse perdue rend la confirmation ambiguë');
  assert.ok(database.getMessageRecord('user-a', 'conversation-user-a', id).metadata.localBlob);
  const queued = database.listOutbox('user-a', 'conversation-user-a')[0];
  assert.ok(queued.message.metadata.localBlob);
  assert.match(queued.videoStorageConfirmedFor, /couple-videos/);
});

test('une reprise de cache ne retire que les vidéos anciennes dont la ligne et l’objet Storage sont confirmés', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  const file = namedBlob('old video', 'video/mp4', 'old.mp4');
  const id = 'old-confirmed-video';
  const metadata = {
    kind: 'video', bucket: 'couple-videos', path: `couple-user-a/user-a/${id}.mp4`,
    name: file.name, mimeType: file.type, size: file.size, duration: 8
  };
  database.seedMessage('user-a', 'conversation-user-a', {
    id, type: 'video', sender: 'me', text: 'old video', metadata: { ...metadata, localBlob: file },
    createdAt: Date.now(), deliveryState: 'sent'
  });
  const app = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    messagesByUser: { 'user-a': [{
      id, conversation_id: 'conversation-user-a', sender_id: 'user-a', content: 'old video',
      message_type: 'video', metadata, created_at: new Date().toISOString()
    }] }
  });
  app.storedMedia.set(`couple-videos/${metadata.path}`, file);
  await app.window.MessageModule.initialize();
  await settle();
  assert.equal(Object.hasOwn(database.getMessageRecord('user-a', 'conversation-user-a', id).metadata, 'localBlob'), false);
  assert.equal(Object.hasOwn(app.window.MessageModule.getMessage(id).metadata, 'localBlob'), false);
});

test('les blobs de photos, musique et stickers sont conservés par l’accusé de réception vidéo', async () => {
  const app = await seedAccount(makePersistentIndexedDB(), new Map(), 'user-a');
  const cases = [
    { type: 'image', file: namedBlob('photo', 'image/jpeg', 'photo.jpg') },
    { type: 'music', file: namedBlob('music', 'audio/mpeg', 'music.mp3') },
    { type: 'sticker', file: namedBlob('sticker', 'image/png', 'sticker.png') }
  ];
  for (const item of cases) {
    const sent = await app.window.MessageModule.sendMediaFiles([item.file], item.type);
    await settle();
    const message = app.window.MessageModule.getMessage(sent.messages[0].id);
    assert.equal(message.type, item.type);
    assert.equal(message.metadata.localBlob.size, item.file.size);
  }
  const voice = await app.window.MessageModule.sendVoiceMessage('data:audio/webm;base64,AQID', 1);
  await settle();
  assert.equal(app.window.MessageModule.getMessage(voice.message.id).type, 'voice');
});

test('un échec de nettoyage IndexedDB conserve ensemble le Blob et l’outbox vidéo', async () => {
  const database = makePersistentIndexedDB();
  const { storage, id } = await queueOfflineVideo(database);
  const cleanupFailure = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: completeTusUpload,
    insertHandler(rows, call, remoteRows) {
      const confirmed = { ...rows, id: rows.id, created_at: rows.created_at };
      remoteRows.set(confirmed.id, confirmed);
      database.failNextWrite();
      return { data: confirmed, error: null };
    }
  });
  await cleanupFailure.window.MessageModule.initialize();
  await settle();
  assert.ok(database.getMessageRecord('user-a', 'conversation-user-a', id).metadata.localBlob);
  assert.ok(database.listOutbox('user-a', 'conversation-user-a')[0].message.metadata.localBlob);
  assert.equal(database.hasOutbox('user-a', 'conversation-user-a', id), true);
  assert.equal(cleanupFailure.remoteRowsById.has(id), true, 'la ligne distante est confirmée malgré l’échec local');
});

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

const CLEANUP_MESSAGE_UUID = '11111111-1111-4111-8111-111111111111';

function storageMessageFixture(kind, overrides = {}) {
  const bucket = ({ image: 'couple-photos', sticker: 'couple-photos', music: 'couple-music', video: 'couple-videos' })[kind];
  const extension = ({ image: 'jpg', sticker: 'png', music: 'mp3', video: 'mp4' })[kind];
  const metadata = {
    kind, bucket, path: `couple-user-a/user-a/${CLEANUP_MESSAGE_UUID}.${extension}`,
    name: `item.${extension}`, mimeType: kind === 'image' ? 'image/jpeg' : kind === 'sticker' ? 'image/png' : kind === 'music' ? 'audio/mpeg' : 'video/mp4',
    size: 123, ...(kind === 'video' ? { duration: 4 } : {}), ...(kind === 'sticker' ? { stickerId: 'sticker-1', category: 'love', title: 'Love' } : {}),
    ...overrides
  };
  return {
    id: CLEANUP_MESSAGE_UUID, conversation_id: 'conversation-user-a', sender_id: 'user-a',
    content: 'media', message_type: kind === 'music' ? 'audio' : kind, metadata,
    deleted_at: null, created_at: '2026-01-01T00:00:00Z'
  };
}

async function initializedStorageMessage(kind, options = {}) {
  const database = options.database || makePersistentIndexedDB();
  const row = storageMessageFixture(kind, options.metadataOverrides);
  const app = makeApp({
    database, storage: new Map(), online: true, session: makeSession('user-a'),
    messagesByUser: { 'user-a': [row, ...(options.extraRows || [])] },
    remoteRowsById: new Map([[row.id, row], ...(options.extraRows || []).map(extra => [extra.id, extra])]),
    deferredUpdate: options.deferredUpdate || null,
    deletionRpcHandler: options.deletionRpcHandler || null,
    storageRemoveHandler: options.storageRemoveHandler || null
  });
  await app.window.MessageModule.initialize();
  await settle();
  return { app, database, row };
}

for (const kind of ['image', 'music', 'sticker', 'video']) {
  test(`la suppression globale d’un ${kind} nettoie son objet dans le bucket correspondant`, async () => {
    const { app, database, row } = await initializedStorageMessage(kind);
    const deleted = await app.window.MessageModule.deleteMessage(row.id, true);
    assert.equal(deleted?.deletedForEveryone, true);
    assert.deepEqual(app.storageRemovals, [{ bucket: row.metadata.bucket, paths: [row.metadata.path] }]);
    assert.equal(database.listStore('storage_cleanup').length, 0);
    assert.ok(app.remoteRowsById.get(row.id).deleted_at);
  });
}

test('un échec Storage garde une tâche durable et une nouvelle tentative après redémarrage réussit', async () => {
  let removeAttempts = 0;
  const removeHandler = async () => {
    removeAttempts += 1;
    return removeAttempts === 1
      ? { data: null, error: { message: 'temporary failure' } }
      : { data: [], error: null };
  };
  const first = await initializedStorageMessage('image', { storageRemoveHandler: removeHandler });
  assert.ok((await first.app.window.MessageModule.deleteMessage(first.row.id, true))?.deletedForEveryone);
  assert.equal(first.database.listStore('storage_cleanup').length, 1);
  first.database.setStorageCleanupNextAttemptAt(first.row.id, 0);

  const reopened = makeApp({
    database: first.database, storage: new Map(), online: true, session: makeSession('user-a'),
    messagesByUser: { 'user-a': [first.app.remoteRowsById.get(first.row.id)] },
    remoteRowsById: first.app.remoteRowsById,
    storageRemoveHandler: removeHandler
  });
  await reopened.window.MessageModule.initialize();
  await settle();
  assert.equal(removeAttempts, 2);
  assert.equal(first.database.listStore('storage_cleanup').length, 0);
});

test('un objet encore référencé par un autre message n’est pas supprimé', async () => {
  const row = storageMessageFixture('image');
  const other = { ...row, id: '22222222-2222-4222-8222-222222222222', content: 'référence partagée', deleted_at: null };
  const { app, database } = await initializedStorageMessage('image', { extraRows: [other] });
  assert.ok(await app.window.MessageModule.deleteMessage(row.id, true));
  assert.equal(app.storageRemovals.length, 0);
  assert.equal(database.listStore('storage_cleanup').length, 0);
  assert.equal(app.remoteRowsById.get(other.id).deleted_at, null);
});

test('un chemin associé à un autre utilisateur ou couple bloque suppression globale et nettoyage', async () => {
  for (const path of [
    `couple-user-a/user-b/${CLEANUP_MESSAGE_UUID}.jpg`,
    `couple-other/user-a/${CLEANUP_MESSAGE_UUID}.jpg`
  ]) {
    const { app, database, row } = await initializedStorageMessage('image', { metadataOverrides: { path } });
    assert.equal(await app.window.MessageModule.deleteMessage(row.id, true), null);
    assert.equal(app.remoteRowsById.get(row.id).deleted_at, null);
    assert.equal(app.window.MessageModule.getMessage(row.id).deletedForEveryone, false);
    assert.equal(app.storageRemovals.length, 0);
    assert.equal(database.listStore('storage_cleanup').length, 0);
  }
});

test('une suppression refusée par les permissions distantes restaure le message local', async () => {
  const row = {
    id: 'permission-denied-delete',
    conversation_id: 'conversation-user-a',
    sender_id: 'user-a',
    content: 'message conservé chez le partenaire',
    message_type: 'text',
    created_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null
  };
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-a'),
    messagesByUser: { 'user-a': [row] },
    remoteRowsById: new Map([[row.id, { ...row }]]),
    deletionRpcHandler: name => name === 'get_messages_deletable_for_everyone'
      ? { data: [row.id], error: null }
      : { data: false, error: null }
  });
  await app.window.MessageModule.initialize();
  await settle();

  assert.equal(await app.window.MessageModule.deleteMessage(row.id, true), null);
  assert.equal(app.counters().updateCalls, 0);
  assert.equal(app.remoteRowsById.get(row.id).deleted_at, null);
  assert.equal(app.window.MessageModule.getMessage(row.id).deletedForEveryone, false);
});

test('un refus distant pour un média retire sa tâche préparée et restaure le message', async () => {
  const { app, database, row } = await initializedStorageMessage('image', {
    deletionRpcHandler: (name, args) => name === 'get_messages_deletable_for_everyone'
      ? { data: args.p_message_ids, error: null }
      : { data: false, error: null }
  });

  assert.equal(await app.window.MessageModule.deleteMessage(row.id, true), null);
  assert.equal(app.remoteRowsById.get(row.id).deleted_at, null);
  assert.equal(app.window.MessageModule.getMessage(row.id).deletedForEveryone, false);
  assert.equal(database.listStore('storage_cleanup').length, 0);
  assert.equal(app.storageRemovals.length, 0);
});

test('supprimer pour vous reste local et ne crée aucune tâche ni suppression Storage', async () => {
  const { app, database, row } = await initializedStorageMessage('video');
  assert.equal((await app.window.MessageModule.deleteMessage(row.id, false)).deletedForMe, true);
  assert.equal(app.remoteRowsById.get(row.id).deleted_at, null);
  assert.equal(app.storageRemovals.length, 0);
  assert.equal(database.listStore('storage_cleanup').length, 0);
});

test('un échec de suppression distante conserve le message et retire la tâche préparée', async () => {
  const { app, database, row } = await initializedStorageMessage('music', {
    deletionRpcHandler: (name, args) => name === 'get_messages_deletable_for_everyone'
      ? { data: args.p_message_ids, error: null }
      : { data: false, error: { message: 'remote delete failed' } }
  });
  assert.equal(await app.window.MessageModule.deleteMessage(row.id, true), null);
  assert.equal(app.remoteRowsById.get(row.id).deleted_at, null);
  assert.equal(app.window.MessageModule.getMessage(row.id).deletedForEveryone, false);
  assert.equal(app.storageRemovals.length, 0);
  assert.equal(database.listStore('storage_cleanup').length, 0);
});

function makeTusHttpError(status, method = 'PATCH') {
  const error = new Error(`TUS HTTP ${status}`);
  error.originalResponse = { getStatus: () => status };
  error.originalRequest = { getMethod: () => method };
  return error;
}

async function failQueuedVideo(error, { uploadUrl = null, tusUploadHandler = null } = {}) {
  const queued = await queueOfflineVideo();
  const { database, storage, id } = queued;
  if (uploadUrl) database.updateOutbox('user-a', 'conversation-user-a', id, { videoUploadUrl: uploadUrl });
  let attempts = 0;
  let observedUploadUrl = undefined;
  const app = makeApp({
    database, storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: tusUploadHandler || (async ({ options }) => {
      attempts += 1;
      observedUploadUrl = options.uploadUrl;
      await options.onError(error);
    })
  });
  await app.window.MessageModule.initialize();
  await settle();
  return { ...queued, app, attempts: () => attempts, observedUploadUrl, entry: database.listOutbox('user-a', 'conversation-user-a')[0] };
}

test('TUS HTTP 400 devient un échec permanent sans reprise automatique', async () => {
  const failed = await failQueuedVideo(makeTusHttpError(400));
  assert.equal(failed.attempts(), 1);
  assert.equal(failed.entry.videoErrorStatus, 400);
  assert.equal(failed.entry.videoErrorCategory, 'request_rejected');
  assert.equal(failed.entry.videoRetryBlocked, true);
  assert.equal(failed.app.pendingTimers(), 0);
  assert.ok(failed.database.getMessageRecord('user-a', 'conversation-user-a', failed.id).metadata.localBlob);
});

test('TUS HTTP 401 demande une reconnexion et 403 reste un refus manuel', async () => {
  const unauthorized = await failQueuedVideo(makeTusHttpError(401), { uploadUrl: 'https://tus.invalid/session-401' });
  assert.equal(unauthorized.entry.videoErrorCategory, 'auth_required');
  assert.equal(unauthorized.entry.videoRetryBlocked, true);
  assert.equal(unauthorized.entry.videoUploadUrl, 'https://tus.invalid/session-401');
  assert.equal(unauthorized.app.pendingTimers(), 0);

  const forbidden = await failQueuedVideo(makeTusHttpError(403));
  assert.equal(forbidden.entry.videoErrorCategory, 'permission_denied');
  assert.equal(forbidden.entry.videoRetryBlocked, true);
  assert.equal(forbidden.app.pendingTimers(), 0);
});

test('TUS HTTP 408 autorise une reprise temporisée', async () => {
  const failed = await failQueuedVideo(makeTusHttpError(408));
  assert.equal(failed.entry.videoErrorCategory, 'request_timeout');
  assert.equal(failed.entry.videoRetryBlocked, false);
  assert.ok(failed.entry.nextAttemptAt > Date.now());
  assert.equal(failed.app.pendingTimers(), 1);
});

test('TUS HTTP 413 et 415 sont permanents et gardent le Blob', async () => {
  for (const [status, category] of [[413, 'file_too_large'], [415, 'unsupported_media']]) {
    const failed = await failQueuedVideo(makeTusHttpError(status));
    assert.equal(failed.entry.videoErrorStatus, status);
    assert.equal(failed.entry.videoErrorCategory, category);
    assert.equal(failed.entry.videoRetryBlocked, true);
    assert.equal(failed.app.pendingTimers(), 0);
    assert.ok(failed.database.getMessageRecord('user-a', 'conversation-user-a', failed.id).metadata.localBlob);
  }
});

test('TUS HTTP 429 et 5xx autorisent des reprises différées avec statut conservé', async () => {
  for (const [status, category] of [[429, 'rate_limited'], [503, 'server_temporary']]) {
    const failed = await failQueuedVideo(makeTusHttpError(status));
    assert.equal(failed.entry.videoErrorStatus, status);
    assert.equal(failed.entry.videoErrorCategory, category);
    assert.equal(failed.entry.videoRetryBlocked, false);
    assert.ok(failed.entry.nextAttemptAt > Date.now());
    assert.equal(failed.app.pendingTimers(), 1);
  }
});

test('une erreur réseau TUS sans statut reste temporaire et conserve l’URL de reprise', async () => {
  const failed = await failQueuedVideo(new TypeError('Network connection lost'), { uploadUrl: 'https://tus.invalid/session-network' });
  assert.equal(failed.entry.videoErrorCategory, 'network_temporary');
  assert.equal(failed.entry.videoErrorStatus, null);
  assert.equal(failed.entry.videoRetryBlocked, false);
  assert.equal(failed.entry.videoUploadUrl, 'https://tus.invalid/session-network');
  assert.ok(failed.entry.nextAttemptAt > Date.now());
});

test('une URL TUS est invalidée uniquement après un 404 ou 410 sur une reprise explicite', async () => {
  for (const status of [404, 410]) {
    const expired = await failQueuedVideo(makeTusHttpError(status, 'PATCH'), { uploadUrl: `https://tus.invalid/expired-${status}` });
    assert.equal(expired.observedUploadUrl, `https://tus.invalid/expired-${status}`);
    assert.equal(expired.entry.videoErrorCategory, 'resume_resource_expired');
    assert.equal(expired.entry.videoUploadUrl, null);
    assert.equal(expired.entry.videoRetryBlocked, false);
  }

  const endpointError = await failQueuedVideo(makeTusHttpError(404, 'POST'));
  assert.equal(endpointError.entry.videoErrorCategory, 'request_rejected');
  assert.equal(endpointError.entry.videoRetryBlocked, true);
});

test('les reprises automatiques vidéo sont plafonnées et le compteur persiste après redémarrage', async () => {
  const queued = await queueOfflineVideo();
  let attempts = 0;
  const makeFailingApp = () => makeApp({
    database: queued.database, storage: queued.storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: async ({ options }) => { attempts += 1; await options.onError(makeTusHttpError(500)); }
  });
  const app = makeFailingApp();
  await app.window.MessageModule.initialize(); await settle();
  const retryDelays = [queued.database.listOutbox('user-a', 'conversation-user-a')[0].nextAttemptAt - Date.now()];
  for (let i = 2; i <= 6; i += 1) {
    queued.database.updateOutbox('user-a', 'conversation-user-a', queued.id, { nextAttemptAt: 0 });
    await app.emit('online'); await settle();
    retryDelays.push(queued.database.listOutbox('user-a', 'conversation-user-a')[0].nextAttemptAt - Date.now());
  }
  let entry = queued.database.listOutbox('user-a', 'conversation-user-a')[0];
  assert.equal(attempts, 6, 'un envoi initial, puis au maximum cinq reprises automatiques');
  assert.equal(entry.videoAutomaticAttempts, 6);
  assert.equal(entry.videoRetryBlocked, true);
  assert.ok(retryDelays.slice(1, 5).every((delay, index) => delay > retryDelays[index]), 'le délai de reprise augmente à chaque reprise autorisée');
  assert.ok(retryDelays[5] <= 0, 'aucun nouveau délai automatique après épuisement du plafond');
  assert.ok(queued.database.getMessageRecord('user-a', 'conversation-user-a', queued.id).metadata.localBlob);

  queued.database.updateOutbox('user-a', 'conversation-user-a', queued.id, { nextAttemptAt: 0 });
  const reopened = makeFailingApp();
  await reopened.window.MessageModule.initialize(); await settle();
  entry = queued.database.listOutbox('user-a', 'conversation-user-a')[0];
  assert.equal(attempts, 6, 'l’ouverture ne redémarre pas automatiquement une file épuisée');
  assert.equal(entry.videoAutomaticAttempts, 6);
  assert.ok(queued.database.getMessageRecord('user-a', 'conversation-user-a', queued.id).metadata.localBlob);
});

test('une nouvelle tentative manuelle réinitialise le plafond et peut envoyer la vidéo', async () => {
  const queued = await queueOfflineVideo();
  let attempts = 0;
  const app = makeApp({
    database: queued.database, storage: queued.storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: async ({ blob, options, storedMedia }) => {
      attempts += 1;
      if (attempts === 1) await options.onError(makeTusHttpError(413));
      else await completeTusUpload({ blob, options, storedMedia });
    }
  });
  await app.window.MessageModule.initialize(); await settle();
  const retry = await app.window.MessageModule.retryQueuedMessage(queued.id);
  await settle();
  assert.equal(retry.status, 'queued');
  assert.equal(attempts, 2);
  assert.equal(queued.database.hasOutbox('user-a', 'conversation-user-a', queued.id), false);
  assert.equal(app.window.MessageModule.getMessage(queued.id).deliveryState, 'sent');
});

test('l’échec vidéo conserve l’outbox et le Blob au redémarrage, sans altérer la reprise des images', async () => {
  const failed = await failQueuedVideo(makeTusHttpError(415));
  const reopened = makeApp({
    database: failed.database, storage: failed.storage, online: true, session: makeSession('user-a'),
    tusUploadHandler: async () => { throw new Error('une vidéo bloquée ne doit pas être relancée'); }
  });
  await reopened.window.MessageModule.initialize(); await settle();
  assert.equal(failed.database.hasOutbox('user-a', 'conversation-user-a', failed.id), true);
  assert.ok(failed.database.getMessageRecord('user-a', 'conversation-user-a', failed.id).metadata.localBlob);
  assert.equal(failed.database.listOutbox('user-a', 'conversation-user-a')[0].videoErrorStatus, 415);

  const image = await queueOfflineVideo();
  const imageId = (await image.offline.window.MessageModule.sendMediaFiles([namedBlob('photo', 'image/jpeg', 'photo.jpg')], 'image')).messages[0].id;
  const imageFailure = makeApp({
    database: image.database, storage: image.storage, online: true, session: makeSession('user-a'),
    storageUploadHandler: async () => ({ data: null, error: { statusCode: 400, message: 'invalid image request' } })
  });
  await imageFailure.window.MessageModule.initialize(); await settle();
  const imageEntry = image.database.listOutbox('user-a', 'conversation-user-a').find(item => item.clientMessageId === imageId);
  assert.ok(imageEntry);
  assert.equal(Object.hasOwn(imageEntry, 'videoRetryBlocked'), false);
  assert.equal(image.database.getMessageRecord('user-a', 'conversation-user-a', imageId).metadata.localBlob.size > 0, true);
});

test('les reçus sont créés seulement à l’ouverture puis à la visibilité, sans doublons', async () => {
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-b'),
    messagesByUser: {
      'user-b': [
        {
          id: 'incoming-old',
          conversation_id: 'conversation-user-b',
          sender_id: 'user-a',
          content: 'ancien message',
          message_type: 'text',
          created_at: '2025-01-01T00:00:00.000Z'
        },
        {
          id: 'incoming-new',
          conversation_id: 'conversation-user-b',
          sender_id: 'user-a',
          content: 'nouveau message',
          message_type: 'text',
          created_at: '2026-01-01T00:00:00.000Z'
        }
      ]
    }
  });

  await app.window.MessageModule.initialize();
  await settle();
  assert.equal(app.receiptRpcCalls.length, 0);

  await app.window.MessageModule.setConversationActive(true);
  await settle();
  assert.ok(app.receiptRpcCalls.some(call => call.args.p_level === 'opened'
    && call.args.p_message_ids.includes('incoming-old')
    && call.args.p_message_ids.includes('incoming-new')));
  assert.ok(app.messageReceiptRows.every(row => row.opened_at && !row.seen_at));

  await app.window.MessageModule.markMessagesSeen(['incoming-new']);
  await settle();
  assert.ok(app.receiptRpcCalls.some(call => call.args.p_level === 'seen'
    && call.args.p_message_ids.includes('incoming-new')));
  const seenCallCount = app.receiptRpcCalls.filter(call => call.args.p_level === 'seen').length;
  await app.window.MessageModule.markMessagesSeen(['incoming-new']);
  await settle();
  assert.equal(app.receiptRpcCalls.filter(call => call.args.p_level === 'seen').length, seenCallCount);
  assert.ok(app.messageReceiptRows.find(row => row.message_id === 'incoming-new').seen_at);

  await app.window.MessageModule.setConversationActive(false);
  const callsBeforeInactiveMark = app.receiptRpcCalls.length;
  await app.window.MessageModule.markMessagesSeen(['incoming-old']);
  await settle();
  assert.equal(app.receiptRpcCalls.length, callsBeforeInactiveMark);
});

test('les reçus serveur survivent au chargement et ne régressent pas sur un événement Realtime ancien', async () => {
  const app = makeApp({
    database: makePersistentIndexedDB(),
    online: true,
    session: makeSession('user-a'),
    messagesByUser: {
      'user-a': [{
        id: 'outgoing-receipt',
        conversation_id: 'conversation-user-a',
        sender_id: 'user-a',
        content: 'message confirmé',
        message_type: 'text',
        created_at: '2026-01-01T00:00:00.000Z'
      }]
    },
    receiptRows: [{
      message_id: 'outgoing-receipt',
      conversation_id: 'conversation-user-a',
      reader_id: 'user-b',
      opened_at: '2026-01-02T00:00:00.000Z',
      seen_at: '2026-01-03T00:00:00.000Z'
    }]
  });

  await app.window.MessageModule.initialize();
  await settle();
  assert.equal(app.window.MessageModule.getMessage('outgoing-receipt').status, 'read');
  assert.equal(app.window.MessageModule.getMessage('outgoing-receipt').deliveryState, 'sent');

  await app.receiptRealtime({
    table: 'message_receipts',
    new: {
      message_id: 'outgoing-receipt',
      conversation_id: 'conversation-user-a',
      reader_id: 'user-b',
      opened_at: '2026-01-02T00:00:00.000Z',
      seen_at: null
    }
  });
  await settle();
  assert.equal(app.window.MessageModule.getMessage('outgoing-receipt').status, 'read');
  assert.ok(app.window.MessageModule.getMessage('outgoing-receipt').seenAt);
});

test('les reçus capturés hors ligne restent dans IndexedDB et sont envoyés à la reconnexion', async () => {
  const database = makePersistentIndexedDB();
  const app = makeApp({
    database,
    online: true,
    session: makeSession('user-b'),
    messagesByUser: {
      'user-b': [{
        id: 'offline-incoming',
        conversation_id: 'conversation-user-b',
        sender_id: 'user-a',
        content: 'message vu hors ligne',
        message_type: 'text',
        created_at: '2026-01-01T00:00:00.000Z'
      }]
    }
  });

  await app.window.MessageModule.initialize();
  await settle();
  app.setOnline(false);
  await app.emit('offline');
  await app.window.MessageModule.setConversationActive(true);
  await settle();
  assert.equal(app.receiptRpcCalls.length, 0);
  assert.equal(database.listStore('message_receipts_outbox').some(item =>
    item.messageId === 'offline-incoming' && item.level === 'opened'), true);

  app.setOnline(true);
  await app.emit('online');
  await settle();
  assert.ok(app.receiptRpcCalls.some(call => call.args.p_message_ids.includes('offline-incoming')));
  assert.equal(database.listStore('message_receipts_outbox').some(item =>
    item.messageId === 'offline-incoming'), false);
});

test('un ancien état local « Lu » sans accusé serveur ne devient pas une confirmation', async () => {
  const database = makePersistentIndexedDB();
  const storage = new Map();
  await seedAccount(database, storage, 'user-a');
  database.seedMessage('user-a', 'conversation-user-a', {
    id: 'legacy-false-read',
    sender: 'me',
    text: 'message ancien',
    type: 'text',
    status: 'read',
    createdAt: '2025-01-02T00:00:00.000Z'
  });

  const reopened = makeApp({
    database,
    storage,
    online: false,
    getSessionError: new Error('offline')
  });
  await reopened.window.MessageModule.initialize();

  const restored = reopened.window.MessageModule.getMessage('legacy-false-read');
  assert.equal(restored.status, 'pending');
  assert.ok(!restored.deliveryState);
});
