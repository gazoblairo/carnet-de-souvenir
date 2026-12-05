(function(window) {
  const state = {
    coupleId: null,
    conversationId: null,
    userId: null,
    messages: [],
    ready: false,
    offlineReadOnly: false,
    listeners: []
  };
  let initializationPromise = null;
  let initializationUserId = null;
  let initializedUserId = null;
  let initializationGeneration = 0;
  let operationVersion = 0;
  let onlineRefreshPromise = null;
  const activeCacheTransactions = new Set();
  const MESSAGE_CACHE_DB = 'carnet-message-cache-db';
  const MESSAGE_CACHE_VERSION = 3;
  const MESSAGE_CACHE_BLOCKED_TIMEOUT_MS = 3000;
  const OUTBOX_LEASE_MS = 30000;
  const OUTBOX_RETRY_BASE_MS = 1000;
  const OUTBOX_RETRY_MAX_MS = 60000;
  const MEDIA_BUCKETS = Object.freeze({
    image: { bucket: 'couple-photos', maxBytes: 50 * 1024 * 1024 },
    music: { bucket: 'couple-music', maxBytes: 100 * 1024 * 1024 },
    sticker: { bucket: 'couple-photos', maxBytes: 50 * 1024 * 1024 }
  });
  let messageCacheDbPromise = null;
  let outboxRetryTimer = null;
  let outboxRetryDelay = OUTBOX_RETRY_BASE_MS;
  const outboxFlushPromises = new Map();

  function captureOperationContext() {
    return {
      userId: state.userId,
      conversationId: state.conversationId,
      generation: initializationGeneration,
      operationVersion
    };
  }

  function isCurrentOperation(context, { allowReadOnly = false } = {}) {
    return !!context
      && context.userId === state.userId
      && context.conversationId === state.conversationId
      && context.generation === initializationGeneration
      && context.operationVersion === operationVersion
      && (allowReadOnly || !state.offlineReadOnly)
      && window.navigator?.onLine !== false;
  }

  function enterOfflineReadOnly(forceInvalidate = false) {
    if (state.offlineReadOnly && !forceInvalidate) return initializationGeneration;
    state.offlineReadOnly = true;
    operationVersion += 1;
    initializationGeneration += 1;
    initializationPromise = null;
    initializationUserId = null;
    initializedUserId = null;
    clearOutboxRetryTimer();
    activeCacheTransactions.forEach(transaction => {
      try { transaction.abort(); } catch { /* A completed transaction cannot be aborted. */ }
    });
    try {
      Promise.resolve(window.RealtimeModule?.unsubscribe?.()).catch(error => {
        console.warn('Could not stop Realtime after entering read-only mode:', error);
      });
    } catch (error) {
      console.warn('Could not stop Realtime after entering read-only mode:', error);
    }
    notifyListeners();
    return initializationGeneration;
  }

  function openMessageCache() {
    if (!window.indexedDB) return Promise.resolve(null);
    if (messageCacheDbPromise) return messageCacheDbPromise;

    let openPromise;
    let clearPromiseAfterAssignment = false;
    openPromise = new Promise(resolve => {
      let request;
      let settled = false;
      let blockedTimeout = null;
      const finish = db => {
        if (settled) {
          if (db) db.close();
          return;
        }
        settled = true;
        if (blockedTimeout !== null) window.clearTimeout(blockedTimeout);
        if (!db) {
          if (openPromise) {
            if (messageCacheDbPromise === openPromise) messageCacheDbPromise = null;
          } else {
            clearPromiseAfterAssignment = true;
          }
        }
        resolve(db);
      };

      try {
        request = window.indexedDB.open(MESSAGE_CACHE_DB, MESSAGE_CACHE_VERSION);
      } catch (error) {
        console.warn('Message cache is unavailable:', error);
        finish(null);
        return;
      }

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('messages')) {
          const store = db.createObjectStore('messages', {
            keyPath: ['userId', 'conversationId', 'messageId']
          });
          store.createIndex('by_user_conversation', ['userId', 'conversationId'], { unique: false });
        }
        if (!db.objectStoreNames.contains('contexts')) {
          db.createObjectStore('contexts', { keyPath: 'userId' });
        }
        if (!db.objectStoreNames.contains('local_deletions')) {
          db.createObjectStore('local_deletions', { keyPath: ['userId', 'conversationId', 'messageId'] });
        }
        if (!db.objectStoreNames.contains('outbox')) {
          const outbox = db.createObjectStore('outbox', {
            keyPath: ['userId', 'conversationId', 'clientMessageId']
          });
          outbox.createIndex('by_user_conversation', ['userId', 'conversationId'], { unique: false });
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        finish(db);
      };
      request.onerror = () => {
        console.warn('Could not open the local message cache:', request.error);
        finish(null);
      };
      request.onblocked = () => {
        if (settled || blockedTimeout !== null) return;
        console.warn(`Opening the local message cache is blocked; continuing without cache in ${MESSAGE_CACHE_BLOCKED_TIMEOUT_MS} ms.`);
        blockedTimeout = window.setTimeout(() => {
          console.warn('Local message cache remained blocked; continuing without cache.');
          finish(null);
        }, MESSAGE_CACHE_BLOCKED_TIMEOUT_MS);
      };
    });

    messageCacheDbPromise = openPromise;
    if (clearPromiseAfterAssignment && messageCacheDbPromise === openPromise) messageCacheDbPromise = null;
    return openPromise;
  }

  function readCachedConversation(userId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db) return resolve(null);
      try {
        const request = db.transaction('contexts', 'readonly').objectStore('contexts').get(userId);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => {
          console.warn('Could not read the cached conversation context:', request.error);
          resolve(null);
        };
      } catch (error) {
        console.warn('Could not read the cached conversation context:', error);
        resolve(null);
      }
    }));
  }

  function readCachedMessages(userId, conversationId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !window.IDBKeyRange) return resolve(null);
      try {
        const store = db.transaction('messages', 'readonly').objectStore('messages');
        const request = store.index('by_user_conversation').getAll(
          window.IDBKeyRange.only([userId, conversationId])
        );
        request.onsuccess = () => resolve((request.result || []).map(record => record.message));
        request.onerror = () => {
          console.warn('Could not read cached messages:', request.error);
          resolve(null);
        };
      } catch (error) {
        console.warn('Could not read cached messages:', error);
        resolve(null);
      }
    }));
  }

  function readLocalDeletions(userId, conversationId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db) return resolve(null);
      try {
        const request = db.transaction('local_deletions', 'readonly').objectStore('local_deletions').getAll();
        request.onsuccess = () => resolve((request.result || [])
          .filter(record => record.userId === userId && record.conversationId === conversationId)
          .map(record => String(record.messageId)));
        request.onerror = () => resolve(null);
      } catch (error) {
        console.warn('Could not read local message deletions:', error);
        resolve(null);
      }
    }));
  }

  function isLocallyDeleted(userId, conversationId, messageId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db) return resolve(null);
      try {
        const request = db.transaction('local_deletions', 'readonly').objectStore('local_deletions')
          .get([userId, conversationId, String(messageId)]);
        request.onsuccess = () => resolve(!!request.result);
        request.onerror = () => resolve(null);
      } catch (error) {
        console.warn('Could not check a local message deletion:', error);
        resolve(null);
      }
    }));
  }

  function applyLocalDeletions(messages, deletedIds) {
    if (!deletedIds?.length) return messages;
    const ids = new Set(deletedIds.map(String));
    return messages.map(message => ids.has(String(message.id)) ? { ...message, deletedForMe: true } : message);
  }

  async function persistLocalDeletion(context, messageId) {
    const db = await openMessageCache();
    if (!db || context.userId !== state.userId || context.conversationId !== state.conversationId
      || context.generation !== initializationGeneration || context.operationVersion !== operationVersion) return false;
    try {
      const transaction = db.transaction(['local_deletions', 'messages', 'outbox'], 'readwrite');
      const deletedId = String(messageId);
      const messageStore = transaction.objectStore('messages');
      const outboxStore = transaction.objectStore('outbox');
      const deletionStore = transaction.objectStore('local_deletions');
      const messageRequest = messageStore.get([context.userId, context.conversationId, deletedId]);
      const outboxRequest = outboxStore.get([context.userId, context.conversationId, deletedId]);
      let messageLoaded = false;
      let outboxLoaded = false;
      let cachedRecord = null;
      const persistDeletedCache = () => {
        if (!messageLoaded || !outboxLoaded) return;
        deletionStore.put({
          userId: context.userId, conversationId: context.conversationId, messageId: deletedId, deletedAt: Date.now()
        });
        const message = cachedRecord?.message || state.messages.find(item => String(item.id) === deletedId);
        if (message) {
          messageStore.put({
            userId: context.userId, conversationId: context.conversationId,
            messageId: deletedId, message: { ...message, deletedForMe: true }
          });
        }
        if (outboxRequest.result) outboxStore.delete([context.userId, context.conversationId, deletedId]);
      };
      messageRequest.onsuccess = () => { cachedRecord = messageRequest.result || null; messageLoaded = true; persistDeletedCache(); };
      outboxRequest.onsuccess = () => { outboxLoaded = true; persistDeletedCache(); };
      messageRequest.onerror = outboxRequest.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      await transactionResult(transaction);
      return context.userId === state.userId && context.conversationId === state.conversationId
        && context.generation === initializationGeneration && context.operationVersion === operationVersion;
    } catch (error) {
      console.warn('Could not persist the local message deletion:', error);
      return false;
    }
  }

  function isCurrentQueueContext(context) {
    return !!context
      && context.userId === state.userId
      && context.conversationId === state.conversationId
      && context.generation === initializationGeneration
      && context.operationVersion === operationVersion;
  }

  function createMessageUuid() {
    const crypto = window.crypto;
    if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
    if (typeof crypto?.getRandomValues !== 'function') throw new Error('A secure UUID generator is unavailable.');
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map(value => value.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function transactionResult(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error || new Error('IndexedDB transaction failed.'));
      transaction.onabort = () => reject(transaction.error || new Error('IndexedDB transaction was aborted.'));
    });
  }

  function readOutbox(userId, conversationId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !window.IDBKeyRange) return resolve(null);
      try {
        const store = db.transaction('outbox', 'readonly').objectStore('outbox');
        const request = store.index('by_user_conversation').getAll(
          window.IDBKeyRange.only([userId, conversationId])
        );
        request.onsuccess = () => resolve((request.result || []).map(normalizeOutboxEntry));
        request.onerror = () => {
          console.warn('Could not read the outgoing message queue:', request.error);
          resolve(null);
        };
      } catch (error) {
        console.warn('Could not read the outgoing message queue:', error);
        resolve(null);
      }
    }));
  }

  function toDatabaseMessageType(type) {
    return type === 'voice' || type === 'music' ? 'audio' : (type || 'text');
  }

  function toLocalMessageType(type, metadata = null) {
    if (type === 'audio' && metadata?.kind === 'music') return 'music';
    return type === 'audio' || type === 'voice' ? 'voice' : type;
  }

  function normalizeStorageMetadata(metadata) {
    if (!metadata || typeof metadata !== 'object') return null;
    const { kind, bucket, path, name, mimeType, size } = metadata;
    if (!['image', 'music', 'sticker'].includes(kind) || !bucket || !path) return null;
    const normalized = {
      kind, bucket, path,
      name: typeof name === 'string' ? name : '',
      mimeType: typeof mimeType === 'string' ? mimeType : 'application/octet-stream',
      size: Number.isFinite(Number(size)) ? Number(size) : null
    };
    if (kind === 'sticker') {
      normalized.stickerId = typeof metadata.stickerId === 'string' ? metadata.stickerId : '';
      normalized.category = typeof metadata.category === 'string' ? metadata.category : '';
      normalized.title = typeof metadata.title === 'string' ? metadata.title : normalized.name;
    }
    return normalized;
  }

  function getSerializableMediaMetadata(message) {
    if (!['image', 'music', 'sticker'].includes(message?.type)) return null;
    return normalizeStorageMetadata(message.metadata);
  }

  function stableJson(value) {
    if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
    if (value && typeof value === 'object') {
      return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value);
  }

  function isDuplicateStorageError(error) {
    return Number(error?.statusCode || error?.status) === 409
      || /already exists|duplicate/i.test(String(error?.message || ''));
  }

  async function uploadQueuedMedia(context, entry) {
    const metadata = normalizeStorageMetadata(entry.row?.metadata);
    const bucketConfig = metadata && MEDIA_BUCKETS[metadata.kind];
    const blob = entry.message?.metadata?.localBlob;
    if (!metadata || !bucketConfig || metadata.bucket !== bucketConfig.bucket
      || !blob || typeof blob.size !== 'number' || blob.size !== metadata.size) {
      const error = new Error('Le fichier local de ce message n’est plus disponible.');
      error.status = 422;
      throw error;
    }
    const expectedPrefix = `${state.coupleId}/${context.userId}/`;
    if (!state.coupleId || !metadata.path.startsWith(expectedPrefix)
      || metadata.path.includes('..') || metadata.path.includes('\\')) {
      const error = new Error('Le chemin du média ne correspond pas au compte actif.');
      error.status = 403;
      throw error;
    }
    if (!await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) {
      const error = new Error('La session ou l’appartenance au couple n’a pas pu être vérifiée.');
      error.status = 503;
      throw error;
    }

    const storage = window.supabaseClient?.storage?.from?.(metadata.bucket);
    if (!storage?.upload) {
      const error = new Error('Le stockage privé des médias est indisponible.');
      error.status = 503;
      throw error;
    }
    const uploaded = await storage.upload(metadata.path, blob, {
      contentType: metadata.mimeType,
      upsert: false
    });
    if (!isCurrentOperation(context)) throw new Error('Le compte a changé pendant l’envoi du média.');
    if (!uploaded.error) return true;
    if (!isDuplicateStorageError(uploaded.error)) throw uploaded.error;

    // A previous request may have stored the object but lost its response. Never overwrite it.
    if (!storage.download) throw uploaded.error;
    const existing = await storage.download(metadata.path);
    if (!isCurrentOperation(context)) throw new Error('Le compte a changé pendant la vérification du média.');
    if (existing.error || !existing.data
      || existing.data.size !== blob.size
      || (existing.data.type && existing.data.type !== metadata.mimeType)) {
      const error = new Error('Un objet existe déjà à ce chemin, mais son contenu ne peut pas être confirmé.');
      error.status = 409;
      throw error;
    }
    return true;
  }

  async function createSignedMediaUrl(bucket, path) {
    const config = Object.values(MEDIA_BUCKETS).find(item => item.bucket === bucket);
    const context = captureOperationContext();
    if (!config || !path || !isCurrentOperation(context) || !state.coupleId
      || !path.startsWith(`${state.coupleId}/`)
      || path.split('/').length !== 3
      || path.split('/').some(segment => !segment || segment === '.' || segment === '..' || segment.includes('\\'))
      || !await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) return null;
    const storage = window.supabaseClient?.storage?.from?.(bucket);
    if (!storage?.createSignedUrl) return null;
    try {
      const { data, error } = await storage.createSignedUrl(path, 60 * 60);
      if (error || !isCurrentOperation(context)) return null;
      return typeof data?.signedUrl === 'string' ? data.signedUrl : null;
    } catch (error) {
      console.warn('Could not create a temporary media URL:', error);
      return null;
    }
  }

  async function cacheMediaBlob(messageId, blob) {
    const context = captureOperationContext();
    if (!messageId || !blob || !isCurrentOperation(context)) return false;
    const db = await openMessageCache();
    if (!db || !isCurrentOperation(context)) return false;
    try {
      const transaction = db.transaction('messages', 'readwrite');
      const store = transaction.objectStore('messages');
      const request = store.get([context.userId, context.conversationId, String(messageId)]);
      request.onsuccess = () => {
        if (!isCurrentOperation(context) || !request.result?.message) return;
        const message = request.result.message;
        store.put({ ...request.result, message: {
          ...message,
          metadata: { ...(message.metadata || {}), localBlob: blob }
        } });
      };
      request.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      await transactionResult(transaction);
      if (!isCurrentOperation(context)) return false;
      state.messages = state.messages.map(message => String(message.id) === String(messageId)
        ? { ...message, metadata: { ...(message.metadata || {}), localBlob: blob } } : message);
      return true;
    } catch (error) {
      console.warn('Could not cache a message attachment locally:', error);
      return false;
    }
  }

  async function cacheRemoteMedia(messageId) {
    const context = captureOperationContext();
    if (!isCurrentOperation(context) || !await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) return null;
    const message = state.messages.find(item => String(item.id) === String(messageId));
    const metadata = normalizeStorageMetadata(message?.metadata);
    if (!metadata) return null;
    if (message.metadata.localBlob) return message.metadata.localBlob;
    const result = await window.supabaseClient.storage.from(metadata.bucket).download(metadata.path);
    if (!isCurrentOperation(context) || result.error || !result.data
      || (metadata.size !== null && result.data.size !== metadata.size)) return null;
    if (!await cacheMediaBlob(messageId, result.data)) return null;
    return result.data;
  }

  function normalizeOutboxEntry(entry) {
    if (!entry?.row || entry.row.message_type !== 'voice') return entry;
    return { ...entry, row: { ...entry.row, message_type: 'audio' } };
  }

  async function persistQueuedMessage(context, message) {
    if (!isCurrentQueueContext(context) || !context.userId || !context.conversationId || !message?.id) return false;
    const db = await openMessageCache();
    if (!db || !isCurrentQueueContext(context)) return false;

    const row = { id: message.id, ...buildDbMessage(message, context) };
    const outboxEntry = {
      userId: context.userId,
      conversationId: context.conversationId,
      clientMessageId: message.id,
      row,
      message,
      createdAt: message.createdAt,
      attempts: 0,
      nextAttemptAt: 0,
      leaseOwner: null,
      leaseUntil: 0
    };
    let transaction;
    try {
      transaction = db.transaction(['messages', 'outbox'], 'readwrite');
      transaction.objectStore('messages').put({
        userId: context.userId,
        conversationId: context.conversationId,
        messageId: String(message.id),
        message
      });
      transaction.objectStore('outbox').put(outboxEntry);
      await transactionResult(transaction);
      return true;
    } catch (error) {
      console.error('Could not persist the outgoing message locally:', error);
      return false;
    }
  }

  function claimOutboxEntry(context, entry, leaseOwner) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !isCurrentOperation(context)) return resolve(false);
      let claimed = false;
      try {
        const transaction = db.transaction(['outbox', 'local_deletions', 'messages'], 'readwrite');
        const store = transaction.objectStore('outbox');
        const request = store.get([context.userId, context.conversationId, entry.clientMessageId]);
        const deletionRequest = transaction.objectStore('local_deletions')
          .get([context.userId, context.conversationId, String(entry.clientMessageId)]);
        let outboxLoaded = false;
        let deletionLoaded = false;
        const considerClaim = () => {
          if (!outboxLoaded || !deletionLoaded) return;
          if (!isCurrentOperation(context)) {
            try { transaction.abort(); } catch { /* Transaction may already have completed. */ }
            return;
          }
          const current = request.result;
          if (deletionRequest.result) {
            if (current) {
              store.delete([context.userId, context.conversationId, entry.clientMessageId]);
              transaction.objectStore('messages').put({
                userId: context.userId, conversationId: context.conversationId,
                messageId: String(entry.clientMessageId), message: { ...current.message, deletedForMe: true }
              });
            }
            return;
          }
          if (!current || (current.leaseUntil > Date.now() && current.leaseOwner !== leaseOwner)) return;
          current.leaseOwner = leaseOwner;
          current.leaseUntil = Date.now() + OUTBOX_LEASE_MS;
          store.put(current);
          claimed = true;
        };
        request.onsuccess = () => { outboxLoaded = true; considerClaim(); };
        deletionRequest.onsuccess = () => { deletionLoaded = true; considerClaim(); };
        request.onerror = deletionRequest.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
        transaction.oncomplete = () => resolve(claimed);
        transaction.onerror = transaction.onabort = () => resolve(false);
      } catch (error) {
        console.warn('Could not claim an outgoing message:', error);
        resolve(false);
      }
    }));
  }

  async function verifyQueueDeliveryContext(context) {
    if (!isCurrentOperation(context) || !window.supabaseClient?.auth) return false;
    const client = window.supabaseClient;
    try {
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (!isCurrentOperation(context) || sessionError) return false;
      const session = sessionData?.session;
      if (session?.user?.id !== context.userId || !session?.access_token || !client.auth.getUser) return false;

      const { data: verifiedData, error: verifiedError } = await client.auth.getUser(session.access_token);
      if (!isCurrentOperation(context) || verifiedError || verifiedData?.user?.id !== context.userId) return false;

      const { data: membership, error: membershipError } = await client
        .from('couple_members')
        .select('couple_id')
        .eq('user_id', context.userId)
        .maybeSingle();
      if (!isCurrentOperation(context) || membershipError || !membership?.couple_id) return false;

      const { data: conversation, error: conversationError } = await client
        .from('conversations')
        .select('id')
        .eq('couple_id', membership.couple_id)
        .maybeSingle();
      return isCurrentOperation(context) && !conversationError
        && conversation?.id === context.conversationId;
    } catch (error) {
      console.warn('Outgoing queue remains local; Supabase identity or conversation could not be verified:', error);
      return false;
    }
  }

  async function cacheConversation(userId, coupleId, conversationId, context = captureOperationContext()) {
    if (!isCurrentOperation(context)) return;
    const db = await openMessageCache();
    if (!isCurrentOperation(context) || !db || !userId || !conversationId) return;
    let transaction;
    try {
      transaction = db.transaction('contexts', 'readwrite');
      activeCacheTransactions.add(transaction);
      transaction.objectStore('contexts').put({
        userId,
        coupleId: coupleId || null,
        conversationId,
        updatedAt: Date.now()
      });
      await new Promise((resolve, reject) => {
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = () => reject(transaction.error || new Error('Conversation cache write failed.'));
        transaction.onabort = () => reject(transaction.error || new Error('Conversation cache write was aborted.'));
      });
    } catch (error) {
      console.warn('Could not cache the conversation context:', error);
    } finally {
      if (transaction) activeCacheTransactions.delete(transaction);
    }
  }

  async function cacheMessages(userId, conversationId, messages, context = captureOperationContext()) {
    if (!isCurrentOperation(context)) return;
    const db = await openMessageCache();
    if (!isCurrentOperation(context) || !db || !userId || !conversationId
      || !Array.isArray(messages) || messages.length === 0) return;
    let transaction;
    try {
      transaction = db.transaction('messages', 'readwrite');
      activeCacheTransactions.add(transaction);
      const store = transaction.objectStore('messages');
      messages.forEach(message => {
        if (!message?.id) return;
        store.put({
          userId,
          conversationId,
          messageId: String(message.id),
          message
        });
      });
      await new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error('Message cache write failed.'));
        transaction.onabort = () => reject(transaction.error || new Error('Message cache write was aborted.'));
      });
    } catch (error) {
      console.warn('Could not update the local message cache:', error);
    } finally {
      if (transaction) activeCacheTransactions.delete(transaction);
    }
  }

  function mergeMessages(existing, incoming) {
    const byId = new Map();
    [...(existing || []), ...(incoming || [])].forEach(message => {
      if (!message?.id) return;
      const normalized = window.normalizeMessage(message);
      const previous = byId.get(String(normalized.id));
      if (!previous) {
        byId.set(String(normalized.id), normalized);
        return;
      }

      // These fields are not represented in the current messages table.
      byId.set(String(normalized.id), {
        ...previous,
        ...normalized,
        reactions: normalized.reactions && Object.keys(normalized.reactions).length
          ? normalized.reactions
          : previous.reactions,
        pinned: normalized.pinned || previous.pinned,
        favorite: normalized.favorite || previous.favorite,
        deletedForMe: normalized.deletedForMe || previous.deletedForMe,
        metadata: normalized.metadata
          ? { ...previous.metadata, ...normalized.metadata, localBlob: normalized.metadata.localBlob || previous.metadata?.localBlob }
          : previous.metadata
      });
    });
    return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  async function requireOnlineSession() {
    if (window.navigator?.onLine === false && !state.offlineReadOnly) enterOfflineReadOnly();
    if (state.offlineReadOnly || window.navigator?.onLine === false) {
      window.showToast?.('Messages consultés depuis le cache local : reconnectez-vous pour effectuer cette action.');
      return false;
    }
    if (!window.CarnetAuth?.requireSession) return false;
    return window.CarnetAuth.requireSession('Connectez-vous pour accéder à la messagerie en ligne. Vos données locales restent disponibles.');
  }

  async function restoreOfflineCache(generation = initializationGeneration, knownUserId = null) {
    if (!state.offlineReadOnly) return false;
    const userId = knownUserId || window.CarnetAuth?.getOfflineMessageCacheUserId?.();
    if (!userId || generation !== initializationGeneration) return false;

    try {
      // A previous live channel must not keep mutating a cache-only view.
      try { await window.RealtimeModule?.unsubscribe?.(); } catch (error) {
        console.warn('Could not stop the previous Realtime channel during offline cache restore:', error);
      }
      if (generation !== initializationGeneration) return false;
      initializedUserId = null;

      const context = await readCachedConversation(userId);
      if (generation !== initializationGeneration || !context?.conversationId) return false;
      const cachedMessages = await readCachedMessages(userId, context.conversationId);
      if (cachedMessages === null || generation !== initializationGeneration
        || (knownUserId === null && window.CarnetAuth?.getOfflineMessageCacheUserId?.() !== userId)) return false;

      const sameCacheScope = state.userId === userId && state.conversationId === context.conversationId;
      state.userId = userId;
      state.coupleId = context.coupleId || null;
      state.conversationId = context.conversationId;
      const deletedIds = await readLocalDeletions(userId, context.conversationId);
      if (generation !== initializationGeneration) return false;
      state.messages = mergeMessages(sameCacheScope ? state.messages : [], applyLocalDeletions(cachedMessages, deletedIds));
      state.offlineReadOnly = true;
      state.ready = true;
      notifyListeners();
      return true;
    } catch (error) {
      console.warn('Could not restore the offline message cache:', error);
      return false;
    }
  }

  function notifyListeners() {
    const snapshot = state.messages.slice();
    state.listeners.forEach(cb => {
      try { cb(snapshot); } catch (error) { console.warn('MessageModule listener error', error); }
    });
  }

  function mapDbRowToMessage(row = {}) {
    const senderId = row.sender_id || null;
    const createdAt = row.created_at ? new Date(row.created_at).getTime() : Date.now();
    const deleted = !!row.deleted_at;
    const mediaMetadata = normalizeStorageMetadata(row.metadata);
    const type = toLocalMessageType(row.message_type || 'text', mediaMetadata);
    const voiceSrc = type === 'voice' && /^data:audio\//i.test(row.content || '') ? row.content : null;
    return window.normalizeMessage({
      id: row.id || `${createdAt}-${Math.random().toString(36).slice(2, 8)}`,
      sender: senderId === state.userId ? 'me' : 'partner',
      text: voiceSrc ? 'Note vocale' : row.content || (mediaMetadata?.name ? `${type === 'music' ? '🎵' : '📷'} ${mediaMetadata.name}` : ''),
      type,
      createdAt,
      time: new Date(createdAt).toLocaleTimeString(window.I18n?.getLocale() || 'fr-FR', { hour: '2-digit', minute: '2-digit' }),
      status: senderId === state.userId ? 'sent' : 'delivered',
      deliveryState: senderId === state.userId ? 'sent' : null,
      edited: !!row.edited_at,
      replyTo: row.reply_to || null,
      metadata: voiceSrc
        ? { src: voiceSrc, mimeType: voiceSrc.slice(5, voiceSrc.indexOf(';')), name: 'Note vocale' }
        : mediaMetadata,
      deletedForMe: false,
      deletedForEveryone: deleted,
      author: senderId === state.userId ? 'Vous' : 'Votre moitié'
    });
  }

  function buildDbMessage(message, context = captureOperationContext()) {
    const mediaMetadata = getSerializableMediaMetadata(message);
    const row = {
      conversation_id: context.conversationId,
      sender_id: context.userId,
      content: message.type === 'voice' ? (message.metadata?.src || message.text || '') : (message.text || ''),
      message_type: toDatabaseMessageType(message.type),
      ...(mediaMetadata ? { metadata: mediaMetadata } : {}),
      reply_to: message.replyTo || null,
      created_at: new Date(message.createdAt || Date.now()).toISOString()
    };
    Object.keys(row).forEach(key => {
      if (row[key] === null || row[key] === undefined) delete row[key];
    });
    return row;
  }

  function readOutboxEntry(context, messageId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db) return resolve(null);
      try {
        const request = db.transaction('outbox', 'readonly').objectStore('outbox')
          .get([context.userId, context.conversationId, messageId]);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => resolve(null);
      } catch (error) {
        console.warn('Could not read an outgoing message record:', error);
        resolve(null);
      }
    }));
  }

  function serverRowMatchesOutbox(row, entry, context) {
    return !!row && String(row.id) === String(entry.clientMessageId)
      && row.conversation_id === context.conversationId
      && row.sender_id === context.userId
      && String(row.content || '') === String(entry.row.content || '')
      && toDatabaseMessageType(row.message_type || 'text') === toDatabaseMessageType(entry.row.message_type || 'text')
      && stableJson(normalizeStorageMetadata(row.metadata)) === stableJson(normalizeStorageMetadata(entry.row.metadata))
      && String(row.reply_to || '') === String(entry.row.reply_to || '');
  }

  async function acknowledgeOutboxEntry(context, entry, row) {
    if (!isCurrentOperation(context) || !serverRowMatchesOutbox(row, entry, context)) return false;
    const db = await openMessageCache();
    if (!db || !isCurrentOperation(context)) return false;
    let transaction;
    try {
      transaction = db.transaction(['messages', 'outbox'], 'readwrite');
      const outbox = transaction.objectStore('outbox');
      const request = outbox.get([context.userId, context.conversationId, entry.clientMessageId]);
      request.onsuccess = () => {
        if (!isCurrentOperation(context)) {
          try { transaction.abort(); } catch { /* Already inactive. */ }
          return;
        }
        const stored = request.result;
        if (!stored || !serverRowMatchesOutbox(row, stored, context)) return;
        const delivered = mapDbRowToMessage(row);
        delivered.deliveryState = 'sent';
        delivered.status = 'sent';
        transaction.objectStore('messages').put({
          userId: context.userId,
          conversationId: context.conversationId,
          messageId: String(delivered.id),
          message: mergeMessages([stored.message], [delivered])[0]
        });
        outbox.delete([context.userId, context.conversationId, entry.clientMessageId]);
      };
      request.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      await transactionResult(transaction);
      if (!isCurrentOperation(context)) return false;
      outboxRetryDelay = OUTBOX_RETRY_BASE_MS;
      const delivered = mapDbRowToMessage(row);
      delivered.deliveryState = 'sent';
      delivered.status = 'sent';
      state.messages = mergeMessages(state.messages, [delivered]);
      notifyListeners();
      return true;
    } catch (error) {
      console.warn('Message is confirmed remotely but local queue cleanup failed; it will be reconciled later:', error);
      if (isCurrentOperation(context)) {
        const delivered = mapDbRowToMessage(row);
        delivered.deliveryState = 'sent';
        delivered.status = 'sent';
        state.messages = mergeMessages(state.messages, [delivered]);
        notifyListeners();
        scheduleOutboxRetry();
      }
      return false;
    }
  }

  async function reconcileOutboxWithServerRows(context, rows) {
    if (!isCurrentOperation(context) || !Array.isArray(rows) || !rows.length) return;
    const entries = await readOutbox(context.userId, context.conversationId);
    if (!isCurrentOperation(context) || !entries?.length) return;
    const byId = new Map(rows.map(row => [String(row.id), row]));
    for (const entry of entries) {
      if (!isCurrentOperation(context)) return;
      const row = byId.get(String(entry.clientMessageId));
      if (row && serverRowMatchesOutbox(row, entry, context)) {
        await acknowledgeOutboxEntry(context, entry, row);
      }
    }
  }

  function isRetryableInsertError(error) {
    if (error?.code === '23505') return false;
    const status = Number(error?.status || error?.statusCode || 0);
    if (status >= 400 && status < 500) return false;
    if (status >= 500) return true;
    if (error?.code) return false;
    return true;
  }

  async function setOutboxFailure(context, entry, leaseOwner, error, retryable) {
    if (!isCurrentOperation(context)) return false;
    const db = await openMessageCache();
    if (!db || !isCurrentOperation(context)) return false;
    let transaction;
    let failedMessage = null;
    try {
      transaction = db.transaction(['messages', 'outbox'], 'readwrite');
      const outbox = transaction.objectStore('outbox');
      const request = outbox.get([context.userId, context.conversationId, entry.clientMessageId]);
      request.onsuccess = () => {
        if (!isCurrentOperation(context)) {
          try { transaction.abort(); } catch { /* Already inactive. */ }
          return;
        }
        const stored = request.result;
        if (!stored || stored.leaseOwner !== leaseOwner) return;
        stored.attempts = (stored.attempts || 0) + 1;
        stored.leaseOwner = null;
        stored.leaseUntil = 0;
        stored.lastError = String(error?.message || error || 'Message delivery failed').slice(0, 240);
        stored.nextAttemptAt = retryable
          ? Date.now() + Math.min(OUTBOX_RETRY_BASE_MS * (2 ** Math.min(stored.attempts - 1, 6)), OUTBOX_RETRY_MAX_MS)
          : 0;
        failedMessage = { ...stored.message, deliveryState: 'failed' };
        stored.message = failedMessage;
        outbox.put(stored);
        transaction.objectStore('messages').put({
          userId: context.userId,
          conversationId: context.conversationId,
          messageId: String(failedMessage.id),
          message: failedMessage
        });
      };
      request.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      await transactionResult(transaction);
      if (!isCurrentOperation(context)) return false;
      if (failedMessage) {
        state.messages = mergeMessages(state.messages, [failedMessage]);
        notifyListeners();
      }
      return !!failedMessage;
    } catch (failure) {
      console.warn('Could not mark the outgoing message as failed; its queue record is retained:', failure);
      return false;
    }
  }

  function clearOutboxRetryTimer() {
    if (outboxRetryTimer !== null) window.clearTimeout(outboxRetryTimer);
    outboxRetryTimer = null;
  }

  function scheduleOutboxRetry(delay = outboxRetryDelay) {
    if (outboxRetryTimer !== null) return;
    outboxRetryTimer = window.setTimeout(() => {
      outboxRetryTimer = null;
      if (window.navigator?.onLine === false) return;
      void handleNetworkRestored();
    }, delay);
    outboxRetryDelay = Math.min(Math.max(OUTBOX_RETRY_BASE_MS, delay * 2), OUTBOX_RETRY_MAX_MS);
  }

  async function flushOutgoingQueue(context = captureOperationContext()) {
    const scopeKey = JSON.stringify([context?.userId, context?.conversationId]);
    if (!isCurrentOperation(context) || !context.userId || !context.conversationId) return false;
    const active = outboxFlushPromises.get(scopeKey);
    if (active) {
      active.followupContext = context;
      if (!active.followupPromise) {
        active.followupPromise = active.promise.then(() => (
          isCurrentOperation(active.followupContext)
            ? flushOutgoingQueue(active.followupContext)
            : false
        ));
      }
      return active.followupPromise;
    }

    const task = { promise: null, followupContext: null, followupPromise: null };
    const runPass = async () => {
      const entries = await readOutbox(context.userId, context.conversationId);
      if (!isCurrentOperation(context) || entries === null) return false;
      if (!entries.length) return true;
      if (!await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) {
        if (isCurrentOperation(context)) scheduleOutboxRetry();
        return false;
      }
      const leaseOwner = createMessageUuid();
      for (const entry of entries.sort((a, b) => a.createdAt - b.createdAt)) {
        if (!isCurrentOperation(context)) return false;
        if (entry.nextAttemptAt > Date.now()) {
          scheduleOutboxRetry(entry.nextAttemptAt - Date.now());
          continue;
        }
        if (!await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) {
          if (isCurrentOperation(context)) scheduleOutboxRetry();
          return false;
        }
        if (!await claimOutboxEntry(context, entry, leaseOwner) || !isCurrentOperation(context)) {
          if (isCurrentOperation(context) && entry.leaseUntil > Date.now()) {
            scheduleOutboxRetry(entry.leaseUntil - Date.now());
          }
          continue;
        }

        const locallyDeleted = await isLocallyDeleted(context.userId, context.conversationId, entry.clientMessageId);
        if (!isCurrentOperation(context)) return false;
        if (locallyDeleted !== false) {
          if (locallyDeleted === true) await persistLocalDeletion(context, entry.clientMessageId);
          else scheduleOutboxRetry(OUTBOX_LEASE_MS);
          continue;
        }

        try {
          if (['image', 'music', 'sticker'].includes(entry.message?.type)) {
            await uploadQueuedMedia(context, entry);
            if (!isCurrentOperation(context)) return false;
            const deletedAfterUpload = await isLocallyDeleted(context.userId, context.conversationId, entry.clientMessageId);
            if (!isCurrentOperation(context)) return false;
            if (deletedAfterUpload !== false) {
              if (deletedAfterUpload === true) await persistLocalDeletion(context, entry.clientMessageId);
              else scheduleOutboxRetry(OUTBOX_LEASE_MS);
              continue;
            }
            if (!await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) {
              scheduleOutboxRetry();
              continue;
            }
          }
          const result = await window.supabaseClient.from('messages')
            .insert(entry.row)
            .select('id, conversation_id, sender_id, content, message_type, metadata, reply_to, edited_at, deleted_at, created_at')
            .single();
          if (!isCurrentOperation(context)) return false;
          if (!result.error && serverRowMatchesOutbox(result.data, entry, context)) {
            const confirmed = await acknowledgeOutboxEntry(context, entry, result.data);
            if (confirmed) outboxRetryDelay = OUTBOX_RETRY_BASE_MS;
            continue;
          }

          let error = result.error || Object.assign(
            new Error('Supabase returned a message that did not match the queued item.'),
            { status: 409, code: 'QUEUE_ROW_MISMATCH' }
          );
          if (result.error?.code === '23505') {
            const existing = await window.supabaseClient.from('messages')
              .select('id, conversation_id, sender_id, content, message_type, metadata, reply_to, edited_at, deleted_at, created_at')
              .eq('id', entry.clientMessageId)
              .eq('conversation_id', context.conversationId)
              .maybeSingle();
            if (!isCurrentOperation(context)) return false;
            if (!existing.error && serverRowMatchesOutbox(existing.data, entry, context)) {
              await acknowledgeOutboxEntry(context, entry, existing.data);
              continue;
            }
            error = existing.error || Object.assign(
              new Error('The queued UUID exists remotely but its row does not match this message.'),
              { status: 409, code: 'QUEUE_UUID_CONFLICT' }
            );
          }

          const retryable = isRetryableInsertError(error);
          const retained = await setOutboxFailure(context, entry, leaseOwner, error, retryable);
          if (retryable && retained) scheduleOutboxRetry();
        } catch (error) {
          if (!isCurrentOperation(context)) return false;
          const retryable = isRetryableInsertError(error);
          const retained = await setOutboxFailure(context, entry, leaseOwner, error, retryable);
          if (retryable && retained) scheduleOutboxRetry();
        }
      }
      return true;
    };
    task.promise = runPass();
    outboxFlushPromises.set(scopeKey, task);
    try {
      return await task.promise;
    } finally {
      if (outboxFlushPromises.get(scopeKey) === task) outboxFlushPromises.delete(scopeKey);
    }
  }

  async function retryQueuedMessage(messageId) {
    const context = captureOperationContext();
    if (!isCurrentQueueContext(context) || !messageId) return null;
    const entry = await readOutboxEntry(context, messageId);
    if (!isCurrentQueueContext(context) || !entry) return null;
    const message = { ...entry.message, deliveryState: 'queued' };
    entry.message = message;
    entry.nextAttemptAt = 0;
    entry.lastError = null;
    entry.leaseOwner = null;
    entry.leaseUntil = 0;
    const db = await openMessageCache();
    if (!db || !isCurrentQueueContext(context)) return null;
    try {
      const transaction = db.transaction(['messages', 'outbox'], 'readwrite');
      transaction.objectStore('messages').put({
        userId: context.userId, conversationId: context.conversationId,
        messageId: String(message.id), message
      });
      transaction.objectStore('outbox').put(entry);
      await transactionResult(transaction);
    } catch (error) {
      console.warn('Could not retry the queued message:', error);
      return null;
    }
    if (!isCurrentQueueContext(context)) return { status: 'queued', saved: true, message };
    state.messages = mergeMessages(state.messages, [message]);
    notifyListeners();
    if (isCurrentOperation(context)) void flushOutgoingQueue(context);
    else if (window.navigator?.onLine !== false && state.offlineReadOnly) void handleNetworkRestored();
    return { status: 'queued', saved: true, message };
  }

  async function queueMessageFromUser(payload, replyId, context) {
    const createdAt = Date.now();
    const message = window.createMessagePayload(payload.text || '', payload.type || 'text', payload.metadata || null, replyId);
    message.id = createMessageUuid();
    message.createdAt = createdAt;
    message.status = 'pending';
    message.deliveryState = 'queued';
    if (['image', 'music', 'sticker'].includes(message.type)) {
      const config = MEDIA_BUCKETS[message.type];
      const file = message.metadata?.localBlob;
      const extension = String(message.metadata?.name || '').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
      if (!config || !state.coupleId || !file || typeof file.size !== 'number') {
        throw new Error('Le fichier ou le contexte du couple est indisponible pour la mise en attente.');
      }
      message.metadata = {
        ...message.metadata,
        kind: message.type,
        bucket: config.bucket,
        path: `${state.coupleId}/${context.userId}/${message.id}.${extension}`,
        size: file.size
      };
    }

    const saved = await persistQueuedMessage(context, message);
    if (!saved) return { status: 'failed', saved: false, message: null };
    if (isCurrentQueueContext(context)) {
      state.messages = mergeMessages(state.messages, [message]);
      state.ready = true;
      notifyListeners();
    }

    if (isCurrentOperation(context)) {
      // The IndexedDB transaction above is the durable acceptance point. Do not
      // keep the composer waiting on a network request; the queue listener will
      // publish the sent state only after Supabase confirms this exact UUID.
      void flushOutgoingQueue(context).catch(error => {
        console.warn('Queued message remains stored after a background sync error:', error);
        if (isCurrentOperation(context)) scheduleOutboxRetry();
      });
    } else if (window.navigator?.onLine !== false && state.offlineReadOnly) {
      // Local persistence is complete; session recovery still gates all remote work.
      void handleNetworkRestored();
    }
    const current = isCurrentQueueContext(context)
      ? state.messages.find(item => String(item.id) === String(message.id))
      : null;
    const status = current?.deliveryState === 'sent' ? 'sent'
      : current?.deliveryState === 'failed' ? 'failed' : 'queued';
    return {
      status,
      saved: true,
      message: current || message,
      userId: context.userId,
      conversationId: context.conversationId
    };
  }

  async function loadMessages(generation = initializationGeneration, { allowReadOnlyRecovery = false } = {}) {
    if (window.navigator?.onLine === false) {
      enterOfflineReadOnly(true);
      return false;
    }
    if (state.offlineReadOnly && !allowReadOnlyRecovery) return false;
    const conversationId = state.conversationId;
    const userId = state.userId;
    const context = captureOperationContext();
    if (generation !== initializationGeneration || !isCurrentOperation(context, { allowReadOnly: allowReadOnlyRecovery })) return false;
    if (!window.supabaseClient || !conversationId || !userId) {
      throw new Error('Supabase client or conversation identity is missing.');
    }

    const { data, error } = await window.supabaseClient
      .from('messages')
      .select('id, conversation_id, sender_id, content, message_type, metadata, reply_to, edited_at, deleted_at, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (window.navigator?.onLine === false) {
      enterOfflineReadOnly(true);
      return false;
    }
    if (generation !== initializationGeneration || !isCurrentOperation(context, { allowReadOnly: allowReadOnlyRecovery })) return false;
    if (error) {
      console.error('❌ Supabase load messages error:', error.message);
      throw error;
    }

    // A successful authenticated message read is the only point that exits cache-only mode.
    if (allowReadOnlyRecovery && state.offlineReadOnly) state.offlineReadOnly = false;
    const deletedIds = await readLocalDeletions(userId, conversationId);
    if (!isCurrentOperation(context, { allowReadOnly: allowReadOnlyRecovery })) return false;
    const remoteMessages = applyLocalDeletions((data || []).map(mapDbRowToMessage), deletedIds);
    state.messages = mergeMessages(state.messages, remoteMessages);
    state.ready = true;
    notifyListeners();
    await reconcileOutboxWithServerRows(context, data || []);
    if (!isCurrentOperation(context)) return false;
    await cacheMessages(userId, conversationId, state.messages, context);
    if (!isCurrentOperation(context)) return true;
    await markPartnerMessagesRead(generation, context);
    return true;
  }

  async function handleRealtimeEvent(payload) {
    return handleRealtimeMessage(payload, captureOperationContext());
  }

  async function handleRealtimeMessage(payload, context) {
    if (!isCurrentOperation(context)) return;
    const row = payload?.new;
    if (!row || row.conversation_id !== context.conversationId) return;
    if (row.id) {
      const queued = await readOutboxEntry(context, String(row.id));
      if (!isCurrentOperation(context)) return;
      if (queued) {
        if (!serverRowMatchesOutbox(row, queued, context)) {
          console.error('Realtime message id matched a queued UUID but the row contents did not match; queue retained.');
          return;
        }
        await acknowledgeOutboxEntry(context, queued, row);
        return;
      }
    }
    const deletedIds = await readLocalDeletions(context.userId, context.conversationId);
    if (!isCurrentOperation(context) || deletedIds === null) return;
    const message = applyLocalDeletions([mapDbRowToMessage(row)], deletedIds)[0];
    state.messages = mergeMessages(state.messages, [message]);
    notifyListeners();
    await cacheMessages(context.userId, context.conversationId, state.messages, context);
    if (!isCurrentOperation(context)) return;
    await markPartnerMessagesRead(context.generation, context);
  }

  async function subscribeRealtime() {
    if (!window.RealtimeModule || !state.conversationId) {
      throw new Error('RealtimeModule or conversation id is missing.');
    }
    const context = captureOperationContext();
    if (!isCurrentOperation(context)) return false;
    await window.RealtimeModule.subscribeToConversation(
      context.conversationId,
      payload => handleRealtimeMessage(payload, context)
    );
    if (!isCurrentOperation(context)) {
      await window.RealtimeModule.unsubscribe?.();
      return false;
    }
    return true;
  }

  // The confirmed messages schema has no status column; read receipts stay session-local.
  async function markPartnerMessagesRead(generation = initializationGeneration, context = captureOperationContext()) {
    if (!context?.userId || !isCurrentOperation(context) || generation !== initializationGeneration) return;
    if (!await window.CarnetAuth?.hasSession?.() || !isCurrentOperation(context)
      || generation !== initializationGeneration) return;
    state.messages = state.messages.map(message => message.sender === 'partner'
      ? { ...message, status: 'read' }
      : message);
    notifyListeners();
    await cacheMessages(context.userId, context.conversationId, state.messages, context);
  }

  async function reset() {
    initializationGeneration += 1;
    operationVersion += 1;
    initializationPromise = null;
    initializationUserId = null;
    initializedUserId = null;
    clearOutboxRetryTimer();
    state.coupleId = state.conversationId = state.userId = null;
    state.messages = [];
    state.ready = true;
    state.offlineReadOnly = false;
    notifyListeners();
    await window.RealtimeModule?.unsubscribe?.();
  }

  async function sendMessage(payload, replyId = null) {
    const context = captureOperationContext();
    if (!isCurrentQueueContext(context) || !payload?.text || !context.conversationId || !context.userId) {
      throw new Error('MessageModule is not ready or missing conversation.');
    }
    return queueMessageFromUser(payload, replyId, context);
  }

  async function sendTextMessage(text, replyId = null) {
    return sendMessage({ text, type: 'text' }, replyId);
  }

  async function sendVoiceMessage(dataUrl, mimeType = 'audio/webm', duration = 0, replyId = null) {
    if (!/^data:audio\//i.test(dataUrl || '')) throw new Error('The voice note is not available.');
    const extension = /ogg/i.test(mimeType) ? 'ogg' : /mp4|aac/i.test(mimeType) ? 'm4a' : 'webm';
    return sendMessage({
      text: 'Note vocale',
      type: 'voice',
      metadata: { src: dataUrl, mimeType, name: `Note vocale.${extension}`, duration }
    }, replyId);
  }

  async function sendMediaFiles(files, type, replyId = null) {
    const config = MEDIA_BUCKETS[type];
    if (!config) throw new Error('Ce type de pièce jointe n’est pas pris en charge.');
    const context = captureOperationContext();
    if (!isCurrentQueueContext(context) || !context.userId || !context.conversationId || !state.coupleId) {
      throw new Error('La conversation doit être chargée avant de préparer des pièces jointes.');
    }
    const selected = Array.from(files || []);
    if (!selected.length) return { saved: true, messages: [], errors: [] };
    const messages = [];
    const errors = [];
    for (const file of selected) {
      const mimeType = String(file?.type || '').toLowerCase();
      const extension = String(file?.name || '').split('.').pop().toLowerCase();
      const validType = type === 'sticker'
        ? mimeType === 'image/png' && extension === 'png'
        : type === 'image'
        ? ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'].includes(mimeType)
          || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'].includes(extension)
        : mimeType.startsWith('audio/')
          || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(extension);
      if (!file || !validType) {
        errors.push({ name: file?.name || '', error: 'Format de fichier non pris en charge.' });
        continue;
      }
      if (!file.size || file.size > config.maxBytes) {
        errors.push({ name: file.name || '', error: `Le fichier dépasse la limite de ${type === 'music' ? '100' : '50'} Mio ou est vide.` });
        continue;
      }
      const inferredMime = type === 'sticker' ? 'image/png' : type === 'image'
        ? ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' }[extension] || mimeType)
        : ({ mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg' }[extension] || mimeType);
      const localBlob = file.slice(0, file.size, inferredMime);
      const payload = {
        text: type === 'sticker' ? `Sticker · ${file.name}` : type === 'image' ? `📷 ${file.name}` : `🎵 ${file.name}`,
        type,
        metadata: {
          name: file.name, mimeType: inferredMime, size: file.size, localBlob,
          ...(type === 'sticker' ? {
            stickerId: typeof file.stickerId === 'string' ? file.stickerId : '',
            category: typeof file.category === 'string' ? file.category : '',
            title: typeof file.title === 'string' ? file.title : file.name
          } : {})
        }
      };
      try {
        const result = await queueMessageFromUser(payload, replyId, context);
        if (!result.saved) errors.push({ name: file.name, error: 'Impossible d’enregistrer ce fichier dans la file locale.' });
        else messages.push(result.message);
      } catch (error) {
        errors.push({ name: file.name, error: String(error?.message || error) });
      }
      if (!isCurrentQueueContext(context)) break;
    }
    return { saved: messages.length > 0 || errors.length === 0, messages, errors };
  }

  async function updateMessage(messageId, updates) {
    const context = captureOperationContext();
    if (!isCurrentOperation(context)) return null;
    if (!await requireOnlineSession() || !messageId || !window.supabaseClient) return null;
    if (!isCurrentOperation(context)) return null;
    const message = state.messages.find(item => item.id === messageId);
    if (!message) return null;

    const next = { ...message, ...updates };
    const patch = {};
    if (Object.prototype.hasOwnProperty.call(updates, 'text')) patch.content = next.text || '';
    if (Object.prototype.hasOwnProperty.call(updates, 'replyTo')) patch.reply_to = next.replyTo || null;
    if (Object.prototype.hasOwnProperty.call(updates, 'edited')) patch.edited_at = next.edited ? new Date().toISOString() : null;
    if (Object.prototype.hasOwnProperty.call(updates, 'deletedForEveryone')) {
      patch.deleted_at = next.deletedForEveryone ? new Date().toISOString() : null;
    }

    // Reactions, favorites, pins, per-user deletion, and read status have no columns in this schema.
    if (Object.keys(patch).length) {
      const { error } = await window.supabaseClient
        .from('messages')
        .update(patch)
        .eq('id', messageId)
        .eq('conversation_id', context.conversationId);
      if (!isCurrentOperation(context)) return null;
      if (error) {
        console.warn('Supabase update message error', error.message);
        return null;
      }
    }

    state.messages = state.messages.map(item => item.id === messageId ? next : item);
    state.messages = mergeMessages([], state.messages);
    notifyListeners();
    await cacheMessages(context.userId, context.conversationId, state.messages, context);
    if (!isCurrentOperation(context)) return null;
    return next;
  }

  async function addReaction(messageId, reaction) {
    if (!await requireOnlineSession()) return null;
    const message = state.messages.find(item => item.id === messageId);
    if (!message) return null;
    const reactions = { ...(message.reactions || {}) };
    reactions[reaction] = (reactions[reaction] || 0) + 1;
    return updateMessage(messageId, { reactions });
  }

  async function deleteMessage(messageId, forEveryone = false) {
    if (forEveryone) {
      if (!await requireOnlineSession() || !messageId) return null;
      return updateMessage(messageId, { deletedForEveryone: true });
    }
    const context = captureOperationContext();
    if (!messageId || !context.userId || !context.conversationId || !state.ready) return null;
    const message = state.messages.find(item => String(item.id) === String(messageId));
    if (!message) return null;
    if (!await persistLocalDeletion(context, messageId)) return null;
    state.messages = state.messages.map(item => String(item.id) === String(messageId)
      ? { ...item, deletedForMe: true } : item);
    notifyListeners();
    if (window.navigator?.onLine !== false && isCurrentOperation(context)) {
      await cacheMessages(context.userId, context.conversationId, state.messages, context);
    }
    return state.messages.find(item => String(item.id) === String(messageId));
  }

  async function importMessages(messages) {
    const context = captureOperationContext();
    if (!isCurrentOperation(context)) return;
    if (!await requireOnlineSession() || !Array.isArray(messages) || !window.supabaseClient || !state.conversationId || !state.userId) return;
    if (!isCurrentOperation(context)) return;
    const validMessages = messages.map(message => window.normalizeMessage({
      ...message,
      sender: message.sender || (message.author === 'Vous' ? 'me' : 'partner'),
      createdAt: message.createdAt || message.date || Date.now()
    }));
    const rows = validMessages.map(message => buildDbMessage({ ...message, sender: 'me' }, context));
    const { error } = await window.supabaseClient.from('messages').insert(rows);
    if (!isCurrentOperation(context)) return;
    if (error) {
      console.warn('Supabase import messages error', error.message);
      return;
    }
    try {
      await loadMessages(context.generation);
    } catch (error) {
      console.warn('Supabase message reload after import failed:', error);
    }
  }

  function getMessages() { return state.messages.slice(); }
  function getMessage(messageId) { return state.messages.find(item => item.id === messageId) || null; }
  function onMessagesUpdated(callback) {
    if (typeof callback === 'function') state.listeners.push(callback);
  }

  async function initialize() {
    if (window.navigator?.onLine === false && !state.offlineReadOnly) enterOfflineReadOnly();
    const requestGeneration = initializationGeneration;
    const wasReadOnly = state.offlineReadOnly;
    const client = window.supabaseClient;
    if (!client?.auth) {
      const generation = enterOfflineReadOnly();
      await restoreOfflineCache(generation);
      return;
    }

    let userId = null;
    let session = null;
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data || !Object.prototype.hasOwnProperty.call(data, 'session')) {
        throw new Error('Supabase returned an invalid session response.');
      }
      session = data.session;
      if (session !== null) {
        userId = session?.user?.id || null;
        if (!userId || !session?.access_token) throw new Error('The active Supabase session is incomplete.');
      }
    } catch (error) {
      console.error('❌ MessageModule could not read the active session:', error);
      const generation = enterOfflineReadOnly();
      await restoreOfflineCache(generation);
      return;
    }

    // A reset or newer account transition during getSession invalidates this preflight.
    if (requestGeneration !== initializationGeneration) {
      if (userId && initializationPromise && initializationUserId === userId) return initializationPromise;
      if (userId && initializedUserId === userId && state.ready) return state;
      return;
    }

    if (!userId) {
      await reset();
      return;
    }

    const accountChanged = state.userId !== userId;
    if (accountChanged) {
      operationVersion += 1;
      state.coupleId = state.conversationId = null;
      state.messages = [];
      state.ready = false;
      notifyListeners();
    }
    state.userId = userId;

    if (initializationPromise && initializationUserId === userId) return initializationPromise;
    if (!wasReadOnly && initializedUserId === userId && state.ready) return state;

    if (window.navigator?.onLine === false) {
      const generation = ++initializationGeneration;
      initializationUserId = null;
      initializedUserId = null;
      await restoreOfflineCache(generation, userId);
      return;
    }

    const generation = ++initializationGeneration;
    initializationUserId = userId;
    initializedUserId = null;

    const run = (async () => {
      let messagesLoaded = false;
      try {
        if (wasReadOnly) {
          if (!client.auth.getUser) throw new Error('Supabase cannot verify the session for offline recovery.');
          const { data: verified, error: verificationError } = await client.auth.getUser(session.access_token);
          if (generation !== initializationGeneration) return;
          if (verificationError || verified?.user?.id !== userId) {
            throw verificationError || new Error('Supabase verified a different session identity.');
          }
          if (window.navigator?.onLine === false) {
            enterOfflineReadOnly(true);
            await restoreOfflineCache(initializationGeneration, userId);
            return;
          }
        }

        // Restore the last known conversation and its messages before any REST query.
        const cachedContext = await readCachedConversation(userId);
        if (generation !== initializationGeneration) return;
        const cachedConversationId = cachedContext?.conversationId || state.conversationId;
        if (cachedConversationId) {
          if (state.conversationId && state.conversationId !== cachedConversationId) {
            state.messages = [];
            state.ready = false;
          }
          state.conversationId = cachedConversationId;
          state.coupleId = cachedContext?.coupleId || state.coupleId;
          const cachedMessages = await readCachedMessages(userId, cachedConversationId);
          if (generation !== initializationGeneration) return;
          if (cachedMessages !== null) {
            state.messages = mergeMessages(cachedMessages, state.messages);
            state.ready = true;
          }
          if (cachedMessages !== null || state.messages.length > 0) notifyListeners();
        }

        await window.RealtimeModule?.unsubscribe?.();
        if (generation !== initializationGeneration) return;

        const { data: membership, error: membershipError } = await client
          .from('couple_members')
          .select('couple_id')
          .eq('user_id', userId)
          .maybeSingle();
        if (generation !== initializationGeneration) return;
        if (membershipError) throw membershipError;
        if (!membership?.couple_id) {
          state.coupleId = null;
          state.conversationId = null;
          state.messages = [];
          state.ready = !wasReadOnly;
          if (!wasReadOnly) initializedUserId = userId;
          notifyListeners();
          return;
        }

        const { data: conversation, error: conversationError } = await client
          .from('conversations')
          .select('id')
          .eq('couple_id', membership.couple_id)
          .maybeSingle();
        if (generation !== initializationGeneration) return;
        if (conversationError) throw conversationError;

        state.coupleId = membership.couple_id;
        const resolvedConversationId = conversation?.id || null;
        if (!resolvedConversationId) {
          console.warn('No existing conversation found for this couple; no conversation was created.');
          state.conversationId = null;
          if (!wasReadOnly) {
            state.messages = [];
            state.ready = true;
            initializedUserId = userId;
          }
          notifyListeners();
          return;
        }

        if (state.conversationId !== resolvedConversationId) {
          operationVersion += 1;
          state.conversationId = resolvedConversationId;
          state.messages = [];
          state.ready = false;
          const conversationCache = await readCachedMessages(userId, resolvedConversationId);
          if (generation !== initializationGeneration) return;
          if (conversationCache !== null) {
            state.messages = mergeMessages([], conversationCache);
            state.ready = true;
          }
          notifyListeners();
        }
        if (!state.offlineReadOnly) {
          await cacheConversation(userId, state.coupleId, resolvedConversationId, captureOperationContext());
          if (generation !== initializationGeneration) return;
        }

        const loaded = await loadMessages(generation, { allowReadOnlyRecovery: wasReadOnly });
        if (generation !== initializationGeneration) return;
        if (!loaded) throw new Error('Message loading was cancelled before completion.');
        messagesLoaded = true;
        const subscribed = await subscribeRealtime();
        if (generation !== initializationGeneration) return;
        if (!subscribed) throw new Error('Realtime subscription was cancelled before completion.');
        initializedUserId = userId;
        void flushOutgoingQueue(captureOperationContext());
      } catch (error) {
        if (generation !== initializationGeneration) return;
        console.error('❌ MessageModule initialization failed:', error);
        initializedUserId = null;
        if (!messagesLoaded) {
          const knownUserId = state.userId;
          const offlineGeneration = enterOfflineReadOnly();
          state.ready = state.ready || state.messages.length > 0;
          await restoreOfflineCache(offlineGeneration, knownUserId);
          if (window.navigator?.onLine !== false) scheduleOutboxRetry();
        } else {
          void flushOutgoingQueue(captureOperationContext());
        }
        notifyListeners();
      }
    })();

    initializationPromise = run;
    try {
      return await run;
    } finally {
      if (initializationPromise === run) {
        initializationPromise = null;
        initializationUserId = null;
      }
    }
  }

  function handleNetworkRestored() {
    if (onlineRefreshPromise) return onlineRefreshPromise;
    initializedUserId = null;
    const refresh = Promise.resolve(initialize()).then(result => {
      if (state.offlineReadOnly && window.navigator?.onLine !== false) scheduleOutboxRetry();
      return result;
    });
    const trackedRefresh = refresh.finally(() => {
      if (onlineRefreshPromise === trackedRefresh) onlineRefreshPromise = null;
    });
    onlineRefreshPromise = trackedRefresh;
    return trackedRefresh;
  }

  function handleNetworkLost() {
    // Mark the view read-only synchronously, then let initialize() distinguish
    // a confirmed sign-out from a temporarily unavailable session check.
    enterOfflineReadOnly(true);
    void initialize();
  }

  window.addEventListener('online', handleNetworkRestored);
  window.addEventListener('offline', handleNetworkLost);

  window.MessageModule = {
    initialize,
    reset,
    sendTextMessage,
    sendVoiceMessage,
    sendMediaFiles,
    createSignedMediaUrl,
    cacheRemoteMedia,
    retryQueuedMessage,
    updateMessage,
    addReaction,
    deleteMessage,
    getMessages,
    getMessage,
    onMessagesUpdated,
    importMessages,
    getState: () => ({ ...state })
  };
})(window);
