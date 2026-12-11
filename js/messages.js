(function(window) {
  const state = {
    coupleId: null,
    conversationId: null,
    userId: null,
    messages: [],
    ready: false,
    offlineReadOnly: false,
    conversationActive: false,
    conversationPurging: false,
    deletionRequests: [],
    lastCompletedDeletionId: null,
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
  const MESSAGE_CACHE_VERSION = 5;
  const MESSAGE_CACHE_BLOCKED_TIMEOUT_MS = 3000;
  const OUTBOX_LEASE_MS = 30000;
  const OUTBOX_RETRY_BASE_MS = 1000;
  const OUTBOX_RETRY_MAX_MS = 60000;
  const VIDEO_AUTOMATIC_RETRY_LIMIT = 5;
  const STORAGE_CLEANUP_RETRY_BASE_MS = 5000;
  const STORAGE_CLEANUP_RETRY_MAX_MS = 5 * 60 * 1000;
  const MESSAGE_RECEIPT_BATCH_SIZE = 100;
  const MESSAGE_RECEIPT_RETRY_BASE_MS = 1000;
  const MESSAGE_RECEIPT_RETRY_MAX_MS = 60000;
  const MEDIA_BUCKETS = Object.freeze({
    image: { bucket: 'couple-photos', maxBytes: 50 * 1024 * 1024 },
    music: { bucket: 'couple-music', maxBytes: 100 * 1024 * 1024 },
    sticker: { bucket: 'couple-photos', maxBytes: 50 * 1024 * 1024 },
    video: { bucket: 'couple-videos', maxBytes: 25 * 1024 * 1024 }
  });
  let messageCacheDbPromise = null;
  let outboxRetryTimer = null;
  let outboxRetryDelay = OUTBOX_RETRY_BASE_MS;
  let storageCleanupRetryTimer = null;
  let messageReceiptRetryTimer = null;
  let messageReceiptRetryDelay = MESSAGE_RECEIPT_RETRY_BASE_MS;
  let messageReceiptFlushPromise = null;
  let messageReceiptSchemaAvailable = false;
  let messageReceiptSchemaUnavailable = false;
  let messageReceiptSchemaWarningLogged = false;
  const storageCleanupFlushPromises = new Map();
  const outboxFlushPromises = new Map();
  const incomingReceiptStates = new Map();
  const deletionRequestListeners = new Set();
  let deletionRequestSchemaUnavailable = false;
  let deletionRequestSchemaWarningLogged = false;
  let purgeRetryTimer = null;
  let purgeRetryDelay = 10000;
  const purgeStartPromises = new Map();

  function captureOperationContext() {
    return {
      userId: state.userId,
      conversationId: state.conversationId,
      coupleId: state.coupleId,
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
        if (!db.objectStoreNames.contains('storage_cleanup')) {
          db.createObjectStore('storage_cleanup', {
            keyPath: ['userId', 'conversationId', 'messageId']
          });
        }
        if (!db.objectStoreNames.contains('message_receipts_outbox')) {
          const receipts = db.createObjectStore('message_receipts_outbox', {
            keyPath: ['userId', 'conversationId', 'messageId']
          });
          receipts.createIndex('by_user_conversation', ['userId', 'conversationId'], { unique: false });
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

  function validateVideoBatch(files) {
    const selected = Array.from(files || []);
    const errors = [];
    const videoText = (key, fallback) => window.I18n?.t(`chat.${key}`) || fallback;
    if (selected.length > 3) errors.push({ error: videoText('videoBatchCount', 'Vous pouvez envoyer au maximum 3 vidéos à la fois.') });
    if (selected.reduce((total, file) => total + Number(file?.size || 0), 0) > 50 * 1024 * 1024) {
      errors.push({ error: videoText('videoBatchSize', 'La sélection dépasse la limite totale de 50 Mio.') });
    }
    selected.forEach(file => {
      const extension = String(file?.name || '').split('.').pop().toLowerCase();
      const mimeType = String(file?.type || '').toLowerCase().split(';')[0];
      const compatiblePair = (mimeType === 'video/mp4' && extension === 'mp4')
        || (mimeType === 'video/webm' && extension === 'webm');
      if (!compatiblePair) errors.push({ name: file?.name || '', error: videoText('videoUnsupported', 'Utilisez une vidéo MP4 ou WebM lisible par ce navigateur.') });
      if (!Number(file?.size) || Number(file.size) > 25 * 1024 * 1024) {
        errors.push({ name: file?.name || '', error: videoText('videoTooLarge', 'Chaque vidéo doit peser au maximum 25 Mio.') });
      }
    });
    return { valid: errors.length === 0, errors };
  }

  function normalizeStorageMetadata(metadata) {
    if (!metadata || typeof metadata !== 'object') return null;
    const { kind, bucket, path, name, mimeType, size } = metadata;
    if (!MEDIA_BUCKETS[kind] || bucket !== MEDIA_BUCKETS[kind].bucket || !path) return null;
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
    if (kind === 'video') normalized.duration = Number.isFinite(Number(metadata.duration)) ? Number(metadata.duration) : null;
    return normalized;
  }

  function validateStorageCleanupTarget(context, messageId, metadata) {
    const normalized = normalizeStorageMetadata(metadata);
    if (!normalized || !context?.userId || !context?.conversationId || !state.coupleId) return null;
    const parts = normalized.path.split('/');
    const filename = parts[2] || '';
    const extension = filename.split('.').pop().toLowerCase();
    const filenameId = filename.slice(0, -(extension.length + 1));
    const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (parts.length !== 3 || parts[0] !== state.coupleId || parts[1] !== context.userId
      || !uuidPattern.test(String(messageId)) || filenameId.toLowerCase() !== String(messageId).toLowerCase()
      || !/^[a-z0-9]{1,10}$/.test(extension) || parts.some(part => !part || part === '.' || part === '..')) return null;
    return normalized;
  }

  function persistStorageCleanup(context, messageId, metadata) {
    const target = validateStorageCleanupTarget(context, messageId, metadata);
    if (!target) return Promise.resolve(false);
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !isCurrentOperation(context)) return resolve(false);
      try {
        const transaction = db.transaction('storage_cleanup', 'readwrite');
        transaction.objectStore('storage_cleanup').put({
          userId: context.userId, conversationId: context.conversationId, messageId: String(messageId),
          coupleId: state.coupleId, bucket: target.bucket, path: target.path, kind: target.kind,
          metadata: target, createdAt: Date.now(), attempts: 0, nextAttemptAt: 0, leaseUntil: 0
        });
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = transaction.onabort = () => resolve(false);
      } catch (error) {
        console.warn('Could not persist Storage cleanup task:', error);
        resolve(false);
      }
    }));
  }

  function removeStorageCleanupTask(context, messageId) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db) return resolve(false);
      try {
        const transaction = db.transaction('storage_cleanup', 'readwrite');
        transaction.objectStore('storage_cleanup').delete([context.userId, context.conversationId, String(messageId)]);
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = transaction.onabort = () => resolve(false);
      } catch { resolve(false); }
    }));
  }

  function listStorageCleanupTasks(context) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db) return resolve([]);
      try {
        const request = db.transaction('storage_cleanup', 'readonly').objectStore('storage_cleanup').getAll();
        request.onsuccess = () => resolve((request.result || []).filter(item => item.userId === context.userId));
        request.onerror = () => resolve([]);
      } catch { resolve([]); }
    }));
  }

  function scheduleStorageCleanupRetry(context, delay) {
    if (storageCleanupRetryTimer !== null) window.clearTimeout(storageCleanupRetryTimer);
    storageCleanupRetryTimer = window.setTimeout(() => {
      storageCleanupRetryTimer = null;
      void flushStorageCleanupQueue(context);
    }, Math.max(1000, delay));
  }

  async function flushStorageCleanupQueue(context = captureOperationContext()) {
    const flushKey = `${context.userId}:${context.conversationId}`;
    if (storageCleanupFlushPromises.has(flushKey)) return storageCleanupFlushPromises.get(flushKey);
    if (!isCurrentOperation(context)) return false;
    const run = (async () => {
      const tasks = await listStorageCleanupTasks(context);
      for (const task of tasks) {
        if (!isCurrentOperation(context)) return false;
        if (task.nextAttemptAt > Date.now() || task.leaseUntil > Date.now()) {
          scheduleStorageCleanupRetry(context, Math.max(1000, task.nextAttemptAt - Date.now(), task.leaseUntil - Date.now()));
          continue;
        }
        const valid = validateStorageCleanupTarget(context, task.messageId, task.metadata);
        if (!valid || task.coupleId !== state.coupleId || task.bucket !== valid.bucket || task.path !== valid.path
          || !window.supabaseClient?.from || !window.supabaseClient?.storage?.from) continue;
        try {
          const leaseUntil = Date.now() + OUTBOX_LEASE_MS;
          const db = await openMessageCache();
          if (!db) return false;
          const claim = await new Promise(resolve => {
            const transaction = db.transaction('storage_cleanup', 'readwrite');
            const store = transaction.objectStore('storage_cleanup');
            const request = store.get([context.userId, context.conversationId, task.messageId]);
            let claimed = false;
            request.onsuccess = () => {
              const current = request.result;
              if (current && current.leaseUntil <= Date.now()) {
                current.leaseUntil = leaseUntil;
                store.put(current);
                claimed = true;
              }
            };
            transaction.oncomplete = () => resolve(claimed);
            transaction.onerror = transaction.onabort = () => resolve(false);
          });
          if (!claim) continue;

          const client = window.supabaseClient;
          const { data: sessionData, error: sessionError } = await client.auth.getSession();
          if (!isCurrentOperation(context) || sessionError || sessionData?.session?.user?.id !== context.userId) continue;
          const { data: row, error: rowError } = await client.from('messages').select('id, conversation_id, sender_id, metadata, deleted_at')
            .eq('id', task.messageId).eq('conversation_id', context.conversationId).maybeSingle();
          if (!isCurrentOperation(context)) continue;
          if (rowError || !row || !row.deleted_at) {
            await releaseStorageCleanupTask(context, task, false);
            continue;
          }
          if (String(row.id) !== task.messageId || row.conversation_id !== context.conversationId
            || row.sender_id !== context.userId
            || stableJson(normalizeStorageMetadata(row.metadata)) !== stableJson(valid)) {
            await releaseStorageCleanupTask(context, task, true);
            continue;
          }
          const references = await client.from('messages').select('id, deleted_at')
            .eq('metadata->>bucket', valid.bucket).eq('metadata->>path', valid.path)
            .neq('id', task.messageId).is('deleted_at', null).limit(1);
          if (!isCurrentOperation(context) || references.error) {
            await releaseStorageCleanupTask(context, task, false);
            continue;
          }
          const shared = (references.data || []).length > 0;
          if (shared) {
            await removeStorageCleanupTask(context, task.messageId);
            continue;
          }
          const { error: removeError } = await client.storage.from(valid.bucket).remove([valid.path]);
          if (!isCurrentOperation(context)) return false;
          if (removeError) await releaseStorageCleanupTask(context, task, false);
          else await removeStorageCleanupTask(context, task.messageId);
        } catch (error) {
          console.warn('Storage cleanup task will be retried:', error);
          await releaseStorageCleanupTask(context, task, false);
        }
      }
      return true;
    })();
    const tracked = run.finally(() => {
      if (storageCleanupFlushPromises.get(flushKey) === tracked) storageCleanupFlushPromises.delete(flushKey);
    });
    storageCleanupFlushPromises.set(flushKey, tracked);
    return tracked;
  }

  async function releaseStorageCleanupTask(context, task, permanent) {
    const db = await openMessageCache();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const transaction = db.transaction('storage_cleanup', 'readwrite');
        const store = transaction.objectStore('storage_cleanup');
        const request = store.get([context.userId, context.conversationId, task.messageId]);
        request.onsuccess = () => {
          const current = request.result;
          if (!current) return;
          if (permanent) store.delete([context.userId, context.conversationId, task.messageId]);
          else {
            current.attempts = Number(current.attempts || 0) + 1;
            current.nextAttemptAt = Date.now() + Math.min(STORAGE_CLEANUP_RETRY_BASE_MS * (2 ** Math.min(current.attempts - 1, 6)), STORAGE_CLEANUP_RETRY_MAX_MS);
            current.leaseUntil = 0;
            store.put(current);
            scheduleStorageCleanupRetry(context, current.nextAttemptAt - Date.now());
          }
        };
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = transaction.onabort = () => resolve(false);
      } catch { resolve(false); }
    });
  }

  function getSerializableMediaMetadata(message) {
    if (!['image', 'music', 'sticker', 'video'].includes(message?.type)) return null;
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
    if (metadata.kind === 'video') {
      const uploaded = await uploadQueuedVideo(context, entry, metadata, blob, storage);
      if (!uploaded || !isCurrentOperation(context)) return false;
      if (!await persistVideoStorageConfirmation(context, entry.clientMessageId, metadata)) {
        throw new Error('Could not persist the confirmed video upload state.');
      }
      entry.videoStorageConfirmed = true;
      return true;
    }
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

  function persistVideoUploadState(context, messageId, patch) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !isCurrentQueueContext(context)) return resolve(false);
      let transaction;
      try {
        transaction = db.transaction(['outbox', 'messages'], 'readwrite');
        const outbox = transaction.objectStore('outbox');
        const request = outbox.get([context.userId, context.conversationId, messageId]);
        request.onsuccess = () => {
          if (!request.result || !isCurrentQueueContext(context)) return;
          Object.assign(request.result, patch);
          outbox.put(request.result);
          const messageStore = transaction.objectStore('messages');
          const cached = messageStore.get([context.userId, context.conversationId, String(messageId)]);
          cached.onsuccess = () => {
            if (!cached.result || !isCurrentQueueContext(context)) return;
            const message = { ...cached.result.message, ...patch };
            messageStore.put({ ...cached.result, message });
          };
        };
        request.onerror = () => { try { transaction.abort(); } catch { /* Transaction already ended. */ } };
        transaction.oncomplete = () => resolve(true);
        transaction.onerror = transaction.onabort = () => resolve(false);
      } catch (error) {
        console.warn('Could not persist video upload progress:', error);
        resolve(false);
      }
    }));
  }

  function persistVideoStorageConfirmation(context, messageId, expectedMetadata) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !isCurrentQueueContext(context)) return resolve(false);
      let transaction;
      let saved = false;
      try {
        transaction = db.transaction('outbox', 'readwrite');
        const store = transaction.objectStore('outbox');
        const request = store.get([context.userId, context.conversationId, messageId]);
        request.onsuccess = () => {
          if (!isCurrentQueueContext(context)) {
            try { transaction.abort(); } catch { /* The transaction may already be inactive. */ }
            return;
          }
          const entry = request.result;
          const metadata = normalizeStorageMetadata(entry?.row?.metadata);
          if (!entry || String(entry.clientMessageId) !== String(messageId)
            || String(entry.row?.id) !== String(messageId)
            || entry.userId !== context.userId || entry.conversationId !== context.conversationId
            || entry.row?.sender_id !== context.userId || entry.row?.conversation_id !== context.conversationId
            || entry.message?.type !== 'video' || entry.row?.message_type !== 'video'
            || metadata?.kind !== 'video'
            || stableJson(metadata) !== stableJson(expectedMetadata)) return;
          entry.videoStorageConfirmedFor = stableJson(metadata);
          store.put(entry);
          saved = true;
        };
        request.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
        transaction.oncomplete = () => resolve(saved);
        transaction.onerror = transaction.onabort = () => resolve(false);
      } catch (error) {
        console.warn('Could not persist video upload confirmation:', error);
        resolve(false);
      }
    }));
  }

  function stripLocalVideoData(message) {
    if (message?.type !== 'video') return message;
    const { videoUploadUrl, videoStorageConfirmedFor, deliveryProgress, ...cleanMessage } = message;
    if (!message.metadata || !Object.prototype.hasOwnProperty.call(message.metadata, 'localBlob')) return cleanMessage;
    const { localBlob, ...metadata } = message.metadata;
    return { ...cleanMessage, metadata };
  }

  function removeCachedConfirmedVideoBlob(context, messageId, expectedMetadata) {
    return openMessageCache().then(db => new Promise(resolve => {
      if (!db || !isCurrentOperation(context)) return resolve(false);
      let transaction;
      let messageLoaded = false;
      let outboxLoaded = false;
      let removed = false;
      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      try {
        transaction = db.transaction(['messages', 'outbox'], 'readwrite');
        const messageStore = transaction.objectStore('messages');
        const messageRequest = messageStore.get([context.userId, context.conversationId, String(messageId)]);
        const outboxRequest = transaction.objectStore('outbox')
          .get([context.userId, context.conversationId, String(messageId)]);
        const removeIfSafe = () => {
          if (!messageLoaded || !outboxLoaded) return;
          if (!isCurrentOperation(context)) {
            try { transaction.abort(); } catch { /* The transaction may already be inactive. */ }
            return;
          }
          const record = messageRequest.result;
          const message = record?.message;
          if (outboxRequest.result || message?.type !== 'video' || !message.metadata?.localBlob
            || stableJson(normalizeStorageMetadata(message.metadata)) !== stableJson(expectedMetadata)) return;
          messageStore.put({ ...record, message: stripLocalVideoData(message) });
          removed = true;
        };
        messageRequest.onsuccess = () => { messageLoaded = true; removeIfSafe(); };
        outboxRequest.onsuccess = () => { outboxLoaded = true; removeIfSafe(); };
        messageRequest.onerror = outboxRequest.onerror = () => {
          try { transaction.abort(); } catch { /* Already inactive. */ }
        };
        transaction.oncomplete = () => {
          if (removed && isCurrentOperation(context)) {
            state.messages = state.messages.map(message => String(message.id) === String(messageId)
              && stableJson(normalizeStorageMetadata(message.metadata)) === stableJson(expectedMetadata)
              ? stripLocalVideoData(message) : message);
            notifyListeners();
          }
          finish(removed);
        };
        transaction.onerror = transaction.onabort = () => finish(false);
      } catch (error) {
        console.warn('Could not remove a confirmed local video copy:', error);
        finish(false);
      }
    }));
  }

  async function cleanupConfirmedCachedVideos(context, rows) {
    if (!isCurrentOperation(context) || !Array.isArray(rows) || !state.coupleId) return;
    for (const row of rows) {
      if (!isCurrentOperation(context)) return;
      if (!row?.id || row.sender_id !== context.userId || row.conversation_id !== context.conversationId) continue;
      const metadata = normalizeStorageMetadata(row.metadata);
      if (metadata?.kind !== 'video') continue;
      const pathParts = metadata.path.split('/');
      if (pathParts.length !== 3 || pathParts[0] !== state.coupleId || pathParts[1] !== context.userId) continue;
      const cached = state.messages.find(message => String(message.id) === String(row.id));
      if (cached?.type !== 'video' || !cached.metadata?.localBlob
        || stableJson(normalizeStorageMetadata(cached.metadata)) !== stableJson(metadata)) continue;
      try {
        const storage = window.supabaseClient?.storage?.from?.(metadata.bucket);
        if (!await verifyStoredVideo(storage, metadata) || !isCurrentOperation(context)) continue;
        await removeCachedConfirmedVideoBlob(context, row.id, metadata);
      } catch (error) {
        console.warn('Could not verify a cached sent video for local cleanup:', error);
      }
    }
  }

  async function verifyStoredVideo(storage, metadata) {
    if (!storage?.list) return false;
    const parts = metadata.path.split('/');
    const fileName = parts.pop();
    const folder = parts.join('/');
    const { data, error } = await storage.list(folder, { search: fileName, limit: 100 });
    if (error || !Array.isArray(data)) return false;
    const object = data.find(item => item.name === fileName);
    const storedSize = Number(object?.metadata?.size ?? object?.metadata?.contentLength ?? NaN);
    const storedType = object?.metadata?.mimetype || object?.metadata?.contentType || '';
    return !!object && storedSize === metadata.size && (!storedType || storedType === metadata.mimeType);
  }

  async function uploadQueuedVideo(context, entry, metadata, blob, storage) {
    const TusUpload = window.tus?.Upload;
    const config = window.carnetSupabaseConfig;
    if (!TusUpload || !storage?.list || !config?.url || !window.supabaseClient?.auth?.getSession) {
      throw new Error(window.I18n?.t('chat.videoUploadUnavailable') || 'Le téléversement vidéo reprenable est indisponible.');
    }
    if (await verifyStoredVideo(storage, metadata)) return true;
    const sessionResult = await window.supabaseClient.auth.getSession();
    const accessToken = sessionResult?.data?.session?.access_token;
    if (sessionResult?.error || !accessToken) {
      const error = new Error(window.I18n?.t('chat.videoSessionExpired') || 'La session a expiré. Reconnectez-vous pour reprendre la vidéo.');
      error.status = 401;
      error.category = 'auth_required';
      throw error;
    }
    const projectUrl = new URL(config.url);
    const endpointHost = projectUrl.hostname.endsWith('.supabase.co')
      ? projectUrl.hostname.replace(/\.supabase\.co$/, '.storage.supabase.co')
      : projectUrl.host;
    const endpoint = `${projectUrl.protocol}//${endpointHost}/storage/v1/upload/resumable`;
    let lastPersistedAt = 0;
    const saveCheckpoint = async (patch, force = false) => {
      if (!force && Date.now() - lastPersistedAt < 750) return;
      lastPersistedAt = Date.now();
      await persistVideoUploadState(context, entry.clientMessageId, patch);
    };
    const setVisibleProgress = (deliveryState, percent) => {
      state.messages = state.messages.map(message => String(message.id) === String(entry.clientMessageId)
        ? { ...message, deliveryState, deliveryProgress: percent } : message);
      const bubble = Array.from(document.querySelectorAll('#modernMessagesList .message-bubble'))
        .find(element => element.dataset.messageId === String(entry.clientMessageId));
      const status = bubble?.querySelector('.message-delivery-status');
      if (status) {
        const rounded = Math.max(0, Math.min(99, Number(percent) || 0));
        status.textContent = deliveryState === 'preparing'
          ? (window.I18n?.t('chat.videoPreparing') || 'Préparation')
          : (window.I18n?.t('chat.videoSending', { percent: rounded }) || `Envoi ${rounded}%`);
        status.setAttribute('aria-label', status.textContent);
      }
    };
    setVisibleProgress('preparing', Number(entry.deliveryProgress || 0));
    await saveCheckpoint({ deliveryState: 'preparing' }, true);
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = async error => {
        if (settled) return;
        settled = true;
        if (!error) {
          setVisibleProgress('sending', 100);
          await saveCheckpoint({ deliveryState: 'sending', deliveryProgress: 100 }, true);
          resolve(true);
          return;
        }
        const status = Number(error?.originalResponse?.getStatus?.() || error?.status || error?.statusCode || 0);
        const requestMethod = String(error?.originalRequest?.getMethod?.() || '').toUpperCase();
        const expiredResumeUrl = !!entry.videoUploadUrl && (status === 404 || status === 410)
          && ['HEAD', 'PATCH'].includes(requestMethod);
        const failure = classifyVideoUploadError(error, { status, expiredResumeUrl });
        if (expiredResumeUrl) {
          await saveCheckpoint({ videoUploadUrl: null, deliveryProgress: 0 }, true);
        }
        const reported = new Error(failure.userMessage);
        reported.status = failure.status;
        reported.code = error?.code || error?.name || undefined;
        reported.category = failure.category;
        reported.retryable = failure.retryable;
        reported.invalidateTusUrl = expiredResumeUrl;
        reject(reported);
      };
      const upload = new TusUpload(blob, {
        endpoint,
        uploadUrl: typeof entry.videoUploadUrl === 'string' ? entry.videoUploadUrl : undefined,
        chunkSize: 6 * 1024 * 1024,
        retryDelays: [0, 1500, 4000, 9000, 20000],
        storeFingerprintForResuming: false,
        removeFingerprintOnSuccess: false,
        fingerprint: async () => `notre-carnet:${context.userId}:${context.conversationId}:${entry.clientMessageId}`,
        headers: { authorization: `Bearer ${accessToken}` },
        metadata: {
          bucketName: metadata.bucket,
          objectName: metadata.path,
          contentType: metadata.mimeType,
          cacheControl: '3600'
        },
        onAfterResponse: async (request, response) => {
          const location = response.getHeader('Location');
          if (location && request.getMethod() === 'POST') {
            entry.videoUploadUrl = new URL(location, endpoint).href;
            await saveCheckpoint({ videoUploadUrl: entry.videoUploadUrl }, true);
          }
        },
        onProgress: (sent, total) => {
          const percent = Math.min(99, Math.floor((sent / Math.max(total, 1)) * 100));
          setVisibleProgress('sending', percent);
          void saveCheckpoint({ deliveryState: 'sending', deliveryProgress: percent });
        },
        onSuccess: async () => {
          try {
            if (!await verifyStoredVideo(storage, metadata)) throw new Error(window.I18n?.t('chat.videoUploadUnconfirmed') || 'Supabase n’a pas confirmé le fichier vidéo complet.');
            await finish();
          } catch (error) { await finish(error); }
        },
        onError: async error => {
          try {
            if (await verifyStoredVideo(storage, metadata)) await finish();
            else await finish(error);
          } catch (verifyError) { await finish(verifyError || error); }
        }
      });
      setVisibleProgress('sending', Number(entry.deliveryProgress || 0));
      upload.start();
    });
  }

  async function createSignedMediaUrl(bucket, path, options = {}) {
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
      const signedOptions = typeof options.download === 'string' && options.download
        ? { download: options.download }
        : undefined;
      const { data, error } = await storage.createSignedUrl(path, 60 * 60, signedOptions);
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
    if (!metadata || metadata.kind === 'video') return null;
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
        lastCompletedDeletionId: state.lastCompletedDeletionId,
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

  async function clearLocalConversationContent(context, requestId) {
    if (!context?.userId || !context.conversationId || context.userId !== state.userId
      || context.conversationId !== state.conversationId || context.generation !== initializationGeneration) {
      return false;
    }

    state.conversationPurging = true;
    operationVersion += 1;
    clearOutboxRetryTimer();
    const currentContext = captureOperationContext();
    const db = await openMessageCache();
    if (!db) {
      state.conversationPurging = false;
      throw new Error('The local message cache could not be opened for conversation deletion.');
    }

    let transaction;
    try {
      const stores = ['messages', 'local_deletions', 'outbox', 'storage_cleanup', 'message_receipts_outbox', 'contexts'];
      transaction = db.transaction(stores, 'readwrite');
      activeCacheTransactions.add(transaction);
      for (const storeName of stores.slice(0, -1)) {
        const request = transaction.objectStore(storeName).openCursor();
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          const record = cursor.value;
          if (record?.userId === currentContext.userId
            && record?.conversationId === currentContext.conversationId) cursor.delete();
          cursor.continue();
        };
        request.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      }

      const contextStore = transaction.objectStore('contexts');
      const contextRequest = contextStore.get(currentContext.userId);
      contextRequest.onsuccess = () => {
        const previous = contextRequest.result || {};
        contextStore.put({
          ...previous,
          userId: currentContext.userId,
          coupleId: state.coupleId || previous.coupleId || null,
          conversationId: currentContext.conversationId,
          lastCompletedDeletionId: String(requestId),
          updatedAt: Date.now()
        });
      };
      contextRequest.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      await transactionResult(transaction);
      if (!isCurrentOperation(currentContext)) return false;

      state.messages = [];
      state.lastCompletedDeletionId = String(requestId);
      state.conversationId = null;
      state.conversationActive = false;
      state.deletionRequests = state.deletionRequests.map(request => String(request.id) === String(requestId)
        ? { ...request, status: 'completed' } : request);
      state.conversationPurging = false;
      incomingReceiptStates.clear();
      notifyListeners();
      notifyDeletionRequestListeners(state.deletionRequests);
      return true;
    } catch (error) {
      state.conversationPurging = false;
      console.error('Local conversation cache cleanup failed after server deletion:', error);
      throw error;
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
        byId.set(String(normalized.id), normalizeReceiptMessageState(normalized));
        return;
      }

      // These fields are not represented in the current messages table.
      const merged = {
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
          : previous.metadata,
        openedAt: earliestReceiptTimestamp(previous.openedAt, normalized.openedAt),
        seenAt: earliestReceiptTimestamp(previous.seenAt, normalized.seenAt)
      };
      byId.set(String(normalized.id), normalizeReceiptMessageState(merged));
    });
    return [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  function earliestReceiptTimestamp(...values) {
    const timestamps = values
      .filter(Boolean)
      .map(value => new Date(value).getTime())
      .filter(Number.isFinite);
    return timestamps.length ? new Date(Math.min(...timestamps)).toISOString() : null;
  }

  function normalizeReceiptMessageState(message) {
    if (message.sender !== 'me') return message;
    if (message.deliveryState === 'sent') {
      return { ...message, status: message.seenAt ? 'read' : message.openedAt ? 'opened' : 'sent' };
    }
    return { ...message, status: message.deliveryState === 'failed' ? 'failed' : 'pending' };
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
      text: voiceSrc ? 'Note vocale' : row.content || (mediaMetadata?.name ? `${type === 'music' ? '🎵' : type === 'video' ? '🎞️' : '📷'} ${mediaMetadata.name}` : ''),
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
      reply_to: message.replyTo || null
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
    const isVideo = entry.message?.type === 'video' || entry.row?.message_type === 'video';
    const entryVideoMetadata = normalizeStorageMetadata(entry.row?.metadata);
    const entryVideoConfirmation = entry.videoStorageConfirmedFor;
    const storageWasConfirmed = isVideo && entryVideoMetadata?.kind === 'video'
      && entryVideoConfirmation === stableJson(entryVideoMetadata);
    if (isVideo && !storageWasConfirmed) {
      const metadata = normalizeStorageMetadata(entry.row?.metadata);
      const storage = metadata?.kind === 'video'
        ? window.supabaseClient?.storage?.from?.(metadata.bucket)
        : null;
      if (!metadata || !await verifyStoredVideo(storage, metadata) || !isCurrentOperation(context)) return false;
      if (!await persistVideoStorageConfirmation(context, entry.clientMessageId, metadata) || !isCurrentOperation(context)) return false;
      entry.videoStorageConfirmedFor = stableJson(metadata);
    }
    const db = await openMessageCache();
    if (!db || !isCurrentOperation(context)) return false;
    let transaction;
    let acknowledged = false;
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
        const storedVideo = stored.message?.type === 'video' || stored.row?.message_type === 'video';
        const storedVideoMetadata = normalizeStorageMetadata(stored.row?.metadata);
        if (storedVideo && (storedVideoMetadata?.kind !== 'video'
          || stored.videoStorageConfirmedFor !== stableJson(storedVideoMetadata))) return;
        const delivered = mapDbRowToMessage(row);
        delivered.deliveryState = 'sent';
        delivered.status = 'sent';
        const merged = mergeMessages([stored.message], [delivered])[0];
        transaction.objectStore('messages').put({
          userId: context.userId,
          conversationId: context.conversationId,
          messageId: String(delivered.id),
          message: storedVideo ? stripLocalVideoData(merged) : merged
        });
        outbox.delete([context.userId, context.conversationId, entry.clientMessageId]);
        acknowledged = true;
      };
      request.onerror = () => { try { transaction.abort(); } catch { /* Already inactive. */ } };
      await transactionResult(transaction);
      if (!isCurrentOperation(context)) return false;
      if (!acknowledged) {
        scheduleOutboxRetry();
        return false;
      }
      if (isVideo) entry.message = stripLocalVideoData(entry.message);
      outboxRetryDelay = OUTBOX_RETRY_BASE_MS;
      const delivered = mapDbRowToMessage(row);
      delivered.deliveryState = 'sent';
      delivered.status = 'sent';
      state.messages = mergeMessages(state.messages, [delivered]);
      if (isVideo) {
        state.messages = state.messages.map(message => String(message.id) === String(entry.clientMessageId)
          ? stripLocalVideoData(message) : message);
      }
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

  function classifyVideoUploadError(error, { status: suppliedStatus = 0, expiredResumeUrl = false } = {}) {
    const status = Number(suppliedStatus || error?.status || error?.statusCode || 0) || null;
    if (error?.category && typeof error?.retryable === 'boolean') {
      return { status, category: error.category, retryable: error.retryable, userMessage: String(error.message || '') };
    }
    let category = 'network_temporary';
    let retryable = true;
    let userMessage = window.I18n?.t('chat.videoTransferInterrupted') || 'Le transfert vidéo a été interrompu. Il sera repris dès que possible.';
    if (expiredResumeUrl) {
      category = 'resume_resource_expired';
      retryable = true;
      userMessage = window.I18n?.t('chat.videoResumeFailed') || 'La reprise du transfert a échoué. Réessayez l’envoi de la vidéo.';
    } else if (status === 401 || error?.category === 'auth_required') {
      category = 'auth_required';
      retryable = false;
      userMessage = window.I18n?.t('chat.videoSessionExpired') || 'La session a expiré. Reconnectez-vous pour reprendre la vidéo.';
    } else if (status === 403) {
      category = 'permission_denied';
      retryable = false;
      userMessage = window.I18n?.t('chat.videoFailed') || 'Échec de l’envoi vidéo.';
    } else if (status === 413) {
      category = 'file_too_large';
      retryable = false;
      userMessage = window.I18n?.t('chat.videoTooLarge') || 'La vidéo dépasse la taille autorisée.';
    } else if (status === 415) {
      category = 'unsupported_media';
      retryable = false;
      userMessage = window.I18n?.t('chat.videoUnsupported') || 'Le format vidéo n’est pas accepté.';
    } else if (status === 400 || status === 404 || status === 410 || (status >= 400 && status < 500 && status !== 408 && status !== 429)) {
      category = status === 422 ? 'validation_failed' : 'request_rejected';
      retryable = false;
      userMessage = window.I18n?.t('chat.videoFailed') || 'Échec de l’envoi vidéo.';
    } else if (status === 408 || status === 429 || status >= 500) {
      category = status === 408 ? 'request_timeout' : status === 429 ? 'rate_limited' : 'server_temporary';
    } else if (error?.retryable === false) {
      category = error?.category || 'validation_failed';
      retryable = false;
    }
    return { status, category, retryable, userMessage };
  }

  async function setOutboxFailure(context, entry, leaseOwner, error, retryable, videoFailure = null) {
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
        if (videoFailure) {
          stored.videoAutomaticAttempts = (stored.videoAutomaticAttempts || 0) + 1;
          videoFailure.scheduleAutomatic = videoFailure.retryable
            && stored.videoAutomaticAttempts <= VIDEO_AUTOMATIC_RETRY_LIMIT;
          stored.videoRetryBlocked = !videoFailure.scheduleAutomatic;
          stored.videoErrorStatus = videoFailure.status;
          stored.videoErrorCategory = videoFailure.category;
        }
        stored.leaseOwner = null;
        stored.leaseUntil = 0;
        stored.lastError = String(error?.message || error || 'Message delivery failed').slice(0, 240);
        const shouldRetry = videoFailure ? videoFailure.scheduleAutomatic : retryable;
        const retryAttempt = videoFailure ? stored.videoAutomaticAttempts : stored.attempts;
        stored.nextAttemptAt = shouldRetry
          ? Date.now() + Math.min(OUTBOX_RETRY_BASE_MS * (2 ** Math.min(retryAttempt - 1, 6)), OUTBOX_RETRY_MAX_MS)
          : 0;
        failedMessage = {
          ...stored.message,
          deliveryState: 'failed',
          ...(videoFailure ? { deliveryErrorCategory: videoFailure.category, deliveryErrorStatus: videoFailure.status } : {})
        };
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
    if (!isCurrentOperation(context) || !context.userId || !context.conversationId || state.conversationPurging) return false;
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
      if (state.conversationPurging) return false;
      const entries = await readOutbox(context.userId, context.conversationId);
      if (!isCurrentOperation(context) || state.conversationPurging || entries === null) return false;
      if (!entries.length) return true;
      if (!await verifyQueueDeliveryContext(context) || !isCurrentOperation(context)) {
        if (isCurrentOperation(context)) scheduleOutboxRetry();
        return false;
      }
      const leaseOwner = createMessageUuid();
      for (const entry of entries.sort((a, b) => a.createdAt - b.createdAt)) {
        if (!isCurrentOperation(context) || state.conversationPurging) return false;
          if (entry.message?.type === 'video' && entry.videoRetryBlocked) continue;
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
          if (['image', 'music', 'sticker', 'video'].includes(entry.message?.type)) {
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

          const videoFailure = entry.message?.type === 'video' ? classifyVideoUploadError(error) : null;
          const retryable = videoFailure ? videoFailure.retryable : isRetryableInsertError(error);
          const retained = await setOutboxFailure(context, entry, leaseOwner, error, retryable, videoFailure);
          if ((videoFailure ? videoFailure.scheduleAutomatic : retryable) && retained) scheduleOutboxRetry();
        } catch (error) {
          if (!isCurrentOperation(context)) return false;
          const videoFailure = entry.message?.type === 'video' ? classifyVideoUploadError(error) : null;
          const retryable = videoFailure ? videoFailure.retryable : isRetryableInsertError(error);
          const retained = await setOutboxFailure(context, entry, leaseOwner, error, retryable, videoFailure);
          if ((videoFailure ? videoFailure.scheduleAutomatic : retryable) && retained) scheduleOutboxRetry();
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
    if (entry.message?.type === 'video') {
      entry.videoAutomaticAttempts = 0;
      entry.videoRetryBlocked = false;
      entry.videoErrorStatus = null;
      entry.videoErrorCategory = null;
      delete message.deliveryErrorCategory;
      delete message.deliveryErrorStatus;
    }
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
    if (state.conversationPurging) throw new Error('Les envois sont temporairement suspendus pendant la suppression de la conversation.');
    const createdAt = Date.now();
    const message = window.createMessagePayload(payload.text || '', payload.type || 'text', payload.metadata || null, replyId);
    message.id = createMessageUuid();
    message.createdAt = createdAt;
    message.status = 'pending';
    message.deliveryState = 'queued';
    if (['image', 'music', 'sticker', 'video'].includes(message.type)) {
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
    void cleanupConfirmedCachedVideos(context, data || []).catch(error => {
      console.warn('Confirmed cached video cleanup was deferred:', error);
    });
    await loadMessageReceipts(context);
    if (!isCurrentOperation(context)) return false;
    void flushPendingMessageReceipts(context);
    return true;
  }

  async function handleRealtimeEvent(payload) {
    return handleRealtimeMessage(payload, captureOperationContext());
  }

  function notifyDeletionRequestListeners(requests) {
    const snapshot = requests.map(request => ({ ...request }));
    deletionRequestListeners.forEach(listener => {
      try { listener(snapshot); } catch (error) {
        console.warn('Conversation deletion request listener error:', error);
      }
    });
  }

  function isDeletionRequestSchemaError(error) {
    return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(String(error?.code || ''))
      || /could not find the .* in the schema cache|relation .* does not exist|function .* does not exist/i
        .test(String(error?.message || ''));
  }

  async function getGlobalDeleteEligibleMessageIds(messageIds) {
    const context = captureOperationContext();
    const ids = [...new Set((messageIds || []).map(id => String(id || '')).filter(Boolean))];
    if (!ids.length) return [];
    if (ids.length > MESSAGE_RECEIPT_BATCH_SIZE) throw new Error('La sélection dépasse la limite de vérification.');
    if (!isCurrentOperation(context) || !await requireOnlineSession() || !window.supabaseClient?.rpc) {
      throw new Error('La vérification serveur de la suppression globale est indisponible.');
    }

    const { data, error } = await window.supabaseClient.rpc('get_messages_deletable_for_everyone', {
      p_conversation_id: context.conversationId,
      p_message_ids: ids
    });
    if (!isCurrentOperation(context)) throw new Error('La conversation a changé pendant la vérification.');
    if (error) {
      console.error('Server message-deletion eligibility check failed:', error);
      throw error;
    }
    if (!Array.isArray(data) || data.some(id => typeof id !== 'string')
      || new Set(data.map(String)).size !== data.length
      || data.some(id => !ids.includes(String(id)))) {
      throw new Error('Le serveur a renvoyé un résultat de vérification invalide.');
    }
    return data;
  }

  async function requestConversationDeletion() {
    const context = captureOperationContext();
    if (!isCurrentOperation(context) || !context.conversationId || !await requireOnlineSession()
      || !window.supabaseClient?.rpc) {
      throw new Error('Une connexion authentifiée est nécessaire pour demander la suppression.');
    }
    const { data, error } = await window.supabaseClient.rpc('request_conversation_deletion', {
      p_conversation_id: context.conversationId
    });
    if (!isCurrentOperation(context)) throw new Error('La conversation a changé pendant la demande.');
    if (error) {
      console.error('Conversation deletion request failed:', error);
      throw error;
    }
    const request = normalizeConversationDeletionRequest(data);
    if (!request || request.conversation_id !== context.conversationId
      || request.requester_id !== context.userId || request.status !== 'pending') {
      throw new Error('Le serveur a renvoyé une demande de suppression invalide.');
    }
    state.deletionRequests = [
      request,
      ...state.deletionRequests.filter(item => String(item.id) !== String(request.id))
    ].slice(0, 20);
    notifyDeletionRequestListeners(state.deletionRequests);
    void loadConversationDeletionRequests(context);
    return request;
  }

  function clearPurgeRetryTimer() {
    if (purgeRetryTimer !== null) {
      window.clearTimeout(purgeRetryTimer);
      purgeRetryTimer = null;
    }
  }

  function schedulePurgeRetry(context, requestId) {
    clearPurgeRetryTimer();
    purgeRetryTimer = window.setTimeout(() => {
      purgeRetryTimer = null;
      if (!isCurrentOperation(context) || state.lastCompletedDeletionId === String(requestId)) return;
      void startConversationDeletionPurge(requestId);
    }, purgeRetryDelay);
    purgeRetryDelay = Math.min(purgeRetryDelay * 2, 60000);
  }

  async function startConversationDeletionPurge(requestId) {
    const context = captureOperationContext();
    const key = String(requestId || '');
    if (!key || !isCurrentOperation(context) || !window.supabaseClient?.functions?.invoke) return false;
    if (purgeStartPromises.has(key)) return purgeStartPromises.get(key);

    const run = (async () => {
      try {
        const { data, error } = await window.supabaseClient.functions.invoke('conversation-deletion-purge', {
          body: { request_id: key }
        });
        if (!isCurrentOperation(context)) return false;
        if (error) {
          console.error('Conversation purge could not be started:', error.message);
          schedulePurgeRetry(context, key);
          return false;
        }
        purgeRetryDelay = 10000;
        clearPurgeRetryTimer();
        if (data?.status === 'completed') {
          await loadConversationDeletionRequests(context);
        }
        return data?.status === 'completed';
      } catch (error) {
        console.error('Conversation purge invocation failed:', error);
        schedulePurgeRetry(context, key);
        return false;
      } finally {
        purgeStartPromises.delete(key);
      }
    })();
    purgeStartPromises.set(key, run);
    return run;
  }

  async function respondToConversationDeletion(requestId, accept) {
    const context = captureOperationContext();
    if (!requestId || !isCurrentOperation(context) || !context.conversationId
      || !await requireOnlineSession() || !window.supabaseClient?.rpc) {
      throw new Error('Une connexion authentifiée est nécessaire pour répondre.');
    }
    const { data, error } = await window.supabaseClient.rpc('respond_to_conversation_deletion', {
      p_request_id: String(requestId),
      p_accept: accept === true
    });
    if (!isCurrentOperation(context)) throw new Error('La conversation a changé pendant la réponse.');
    if (error) {
      console.error('Conversation deletion response failed:', error);
      throw error;
    }
    const request = normalizeConversationDeletionRequest(data);
    if (!request || request.id !== String(requestId)
      || request.conversation_id !== context.conversationId
      || request.recipient_id !== context.userId
      || !['accepted', 'rejected'].includes(request.status)) {
      throw new Error('Le serveur a renvoyé une réponse de suppression invalide.');
    }
    state.deletionRequests = [
      request,
      ...state.deletionRequests.filter(item => String(item.id) !== String(request.id))
    ].slice(0, 20);
    notifyDeletionRequestListeners(state.deletionRequests);
    void loadConversationDeletionRequests(context);
    if (request.status === 'accepted') void startConversationDeletionPurge(request.id);
    return request;
  }

  function normalizeConversationDeletionRequest(value) {
    const request = Array.isArray(value) ? value[0] : value;
    if (!request || typeof request !== 'object'
      || !request.id || !request.conversation_id || !request.requester_id || !request.recipient_id
      || !request.status || !request.created_at || !request.expires_at) return null;
    return {
      id: String(request.id),
      conversation_id: String(request.conversation_id),
      requester_id: String(request.requester_id),
      recipient_id: String(request.recipient_id),
      status: String(request.status),
      created_at: String(request.created_at),
      expires_at: String(request.expires_at),
      responded_at: request.responded_at ? String(request.responded_at) : null,
      completed_at: request.completed_at ? String(request.completed_at) : null,
      failure_reason: request.failure_reason ? String(request.failure_reason) : null,
      purge_phase: request.purge_phase ? String(request.purge_phase) : null,
      purge_attempt_count: Number(request.purge_attempt_count || 0)
    };
  }

  async function loadConversationDeletionRequests(context = captureOperationContext(), { byCouple = false } = {}) {
    if ((!context?.conversationId && !byCouple) || !context?.coupleId || !isCurrentOperation(context)
      || deletionRequestSchemaUnavailable
      || !window.supabaseClient?.from) return [];
    try {
      let query = window.supabaseClient.from('conversation_deletion_requests')
        .select('id, conversation_id, requester_id, recipient_id, status, expires_at, created_at, responded_at, completed_at, failure_reason, purge_phase, purge_attempt_count')
        .eq('couple_id', context.coupleId);
      if (!byCouple) query = query.eq('conversation_id', context.conversationId);
      const { data, error } = await query
        .order('created_at', { ascending: false })
        .limit(20);
      if (!isCurrentOperation(context)) return [];
      if (error) {
        if (isDeletionRequestSchemaError(error)) {
          deletionRequestSchemaUnavailable = true;
          if (!deletionRequestSchemaWarningLogged) {
            console.error('Conversation deletion is disabled until its approved Supabase proposal is installed:', error);
            deletionRequestSchemaWarningLogged = true;
          }
          return [];
        }
        console.error('Could not load conversation deletion requests:', error);
        return [];
      }

      const requests = Array.isArray(data)
        ? data.map(normalizeConversationDeletionRequest).filter(Boolean)
        : [];
      state.deletionRequests = requests;
      state.conversationPurging = requests.some(request => ['accepted', 'purging'].includes(request.status));
      notifyDeletionRequestListeners(requests);

      const latestCompleted = requests
        .filter(request => request.status === 'completed' && request.id)
        .sort((left, right) => Date.parse(right.completed_at || right.created_at) - Date.parse(left.completed_at || left.created_at))[0];
      if (latestCompleted && String(latestCompleted.id) !== String(state.lastCompletedDeletionId || '')) {
        const cleanupContext = {
          ...context,
          conversationId: context.conversationId || latestCompleted.conversation_id
        };
        if (!state.conversationId && cleanupContext.conversationId) {
          state.conversationId = cleanupContext.conversationId;
        }
        if (await clearLocalConversationContent(cleanupContext, latestCompleted.id)) {
          void window.NotificationCenter?.showConversationDeletionCompleted?.(latestCompleted);
        }
      }
      const active = requests.find(request => ['accepted', 'purging', 'failed'].includes(request.status));
      if (active?.status === 'accepted' || active?.status === 'purging') {
        void startConversationDeletionPurge(active.id);
      } else if (active?.status === 'failed' && active.purge_attempt_count < 5) {
        schedulePurgeRetry(context, active.id);
      }
      return requests;
    } catch (error) {
      console.error('Conversation deletion status synchronization failed:', error);
      return [];
    }
  }

  function onConversationDeletionRequestsUpdated(listener) {
    if (typeof listener !== 'function') return () => {};
    deletionRequestListeners.add(listener);
    return () => deletionRequestListeners.delete(listener);
  }

  async function applyConversationDeletionRequestEvent(row, context) {
    if (!row || row.conversation_id !== context.conversationId || !isCurrentOperation(context)) return;
    state.deletionRequests = [
      row,
      ...state.deletionRequests.filter(request => String(request.id) !== String(row.id))
    ].slice(0, 20);
    state.conversationPurging = ['accepted', 'purging'].includes(row.status);
    notifyDeletionRequestListeners(state.deletionRequests);

    if (row.status === 'accepted' || row.status === 'purging') {
      void startConversationDeletionPurge(row.id);
    } else if (row.status === 'failed') {
      if (row.purge_attempt_count < 5) schedulePurgeRetry(context, row.id);
    } else if (row.status === 'completed' || row.status === 'rejected' || row.status === 'expired') {
      clearPurgeRetryTimer();
    }

    if (row.status !== 'completed' || String(row.id) === String(state.lastCompletedDeletionId || '')) return;
    try {
      if (!await clearLocalConversationContent(context, row.id)) return;
      void window.NotificationCenter?.showConversationDeletionCompleted?.(row);
      await window.RealtimeModule?.unsubscribe?.();
    } catch (error) {
      console.error('Conversation was deleted remotely, but this device could not clear its cached copy:', error);
    }
  }

  async function handleRealtimeMessage(payload, context) {
    if (!isCurrentOperation(context)) return;
    if (payload?.table === 'conversation_deletion_requests') {
      if (payload.new) await applyConversationDeletionRequestEvent(payload.new, context);
      return;
    }
    if (payload?.table === 'message_receipts') {
      applyMessageReceiptRows(payload.new ? [payload.new] : [], context);
      return;
    }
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
    if (isConversationVisibleForReceipts() && message.sender === 'partner'
      && !message.deletedForMe && !message.deletedForEveryone) {
      await queueMessageReceipts([message.id], 'opened', context);
    }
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
    if (messageReceiptSchemaAvailable && window.RealtimeModule.subscribeToMessageReceipts) {
      await window.RealtimeModule.subscribeToMessageReceipts(
        context.conversationId,
        payload => handleRealtimeMessage(payload, context)
      );
      if (!isCurrentOperation(context)) {
        await window.RealtimeModule.unsubscribe?.();
        return false;
      }
      await loadMessageReceipts(context);
    }
    return true;
  }

  function isReceiptSchemaError(error) {
    return ['PGRST202', 'PGRST205', '42P01', '42883'].includes(String(error?.code || ''))
      || /could not find the .* in the schema cache|relation .* does not exist|function .* does not exist/i.test(String(error?.message || ''));
  }

  function reportReceiptError(error, operation) {
    if (isReceiptSchemaError(error)) {
      messageReceiptSchemaAvailable = false;
      messageReceiptSchemaUnavailable = true;
      if (!messageReceiptSchemaWarningLogged) {
        console.error(`Message receipts are disabled until the approved Supabase schema is installed (${operation}):`, error.message || error);
        messageReceiptSchemaWarningLogged = true;
      }
      return;
    }
    console.error(`Message receipt ${operation} failed; the local receipt queue is retained:`, error?.message || error);
  }

  function scheduleMessageReceiptRetry(context = captureOperationContext()) {
    if (messageReceiptRetryTimer !== null || messageReceiptSchemaUnavailable || !isCurrentOperation(context)) return;
    const delay = messageReceiptRetryDelay;
    messageReceiptRetryDelay = Math.min(messageReceiptRetryDelay * 2, MESSAGE_RECEIPT_RETRY_MAX_MS);
    messageReceiptRetryTimer = window.setTimeout(() => {
      messageReceiptRetryTimer = null;
      void flushPendingMessageReceipts(captureOperationContext());
    }, delay);
  }

  async function queueMessageReceipts(messageIds, level, context = captureOperationContext()) {
    if (!context?.userId || !context.conversationId || !['opened', 'seen'].includes(level)) return false;
    const ids = [...new Set((messageIds || []).map(id => String(id || '')).filter(Boolean))];
    if (!ids.length) return true;

    const db = await openMessageCache();
    if (!db) {
      console.error('Cannot persist pending message receipts because IndexedDB is unavailable.');
      return false;
    }

    let transaction;
    let completion;
    try {
      transaction = db.transaction('message_receipts_outbox', 'readwrite');
      const store = transaction.objectStore('message_receipts_outbox');
      completion = transactionResult(transaction);
      await Promise.all(ids.map(messageId => new Promise((resolve, reject) => {
        const request = store.get([context.userId, context.conversationId, messageId]);
        request.onsuccess = () => {
          try {
            const previous = request.result;
            store.put({
              userId: context.userId,
              conversationId: context.conversationId,
              messageId,
              level: previous?.level === 'seen' || level === 'seen' ? 'seen' : 'opened',
              queuedAt: previous?.queuedAt || Date.now()
            });
            resolve(true);
          } catch (error) {
            reject(error);
          }
        };
        request.onerror = () => reject(request.error || new Error('Pending receipt lookup failed.'));
      })));
      await completion;
    } catch (error) {
      await completion?.catch(() => {});
      console.error('Could not persist pending message receipts:', error);
      return false;
    }

    ids.forEach(messageId => {
      const current = incomingReceiptStates.get(messageId) || {};
      incomingReceiptStates.set(messageId, {
        opened: true,
        seen: current.seen || level === 'seen'
      });
    });
    if (window.navigator?.onLine !== false && !state.offlineReadOnly) {
      if (messageReceiptFlushPromise) {
        void messageReceiptFlushPromise.then(() => {
          if (!messageReceiptSchemaUnavailable) void flushPendingMessageReceipts(captureOperationContext());
        });
      } else {
        void flushPendingMessageReceipts(context);
      }
    }
    return true;
  }

  async function readPendingMessageReceipts(context) {
    const db = await openMessageCache();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const request = db.transaction('message_receipts_outbox', 'readonly')
          .objectStore('message_receipts_outbox').getAll();
        request.onsuccess = () => resolve((request.result || []).filter(item =>
          item.userId === context.userId && item.conversationId === context.conversationId));
        request.onerror = () => {
          console.error('Could not read the pending message receipt queue:', request.error);
          resolve(null);
        };
      } catch (error) {
        console.error('Could not open the pending message receipt queue:', error);
        resolve(null);
      }
    });
  }

  async function removePendingMessageReceipts(context, messageIds) {
    const db = await openMessageCache();
    if (!db) return false;
    let transaction;
    try {
      transaction = db.transaction('message_receipts_outbox', 'readwrite');
      const store = transaction.objectStore('message_receipts_outbox');
      (messageIds || []).forEach(messageId => store.delete([
        context.userId, context.conversationId, String(messageId)
      ]));
      await transactionResult(transaction);
      return true;
    } catch (error) {
      console.error('Could not clear confirmed message receipts from the local queue:', error);
      return false;
    }
  }

  function applyMessageReceiptRows(rows, context = captureOperationContext()) {
    if (!isCurrentOperation(context) || !Array.isArray(rows)) return false;
    const updates = [];
    let incomingStateChanged = false;
    rows.forEach(row => {
      if (!row || row.conversation_id !== context.conversationId || !row.message_id) return;
      const message = state.messages.find(item => String(item.id) === String(row.message_id));
      if (!message) return;
      if (row.reader_id === context.userId && message.sender === 'partner') {
        const previous = incomingReceiptStates.get(String(row.message_id)) || {};
        incomingReceiptStates.set(String(row.message_id), {
          opened: previous.opened || !!row.opened_at,
          seen: previous.seen || !!row.seen_at
        });
        incomingStateChanged = true;
      } else if (row.reader_id !== context.userId && message.sender === 'me') {
        updates.push({
          ...message,
          openedAt: row.opened_at || message.openedAt || null,
          seenAt: row.seen_at || message.seenAt || null
        });
      }
    });
    if (updates.length) {
      state.messages = mergeMessages(state.messages, updates);
      notifyListeners();
      void cacheMessages(context.userId, context.conversationId, state.messages, context);
    }
    return !!updates.length || incomingStateChanged;
  }

  async function loadMessageReceipts(context = captureOperationContext()) {
    if (!context?.userId || !context.conversationId || !isCurrentOperation(context)
      || messageReceiptSchemaUnavailable || !window.supabaseClient?.from) return false;
    try {
      const { data, error } = await window.supabaseClient.from('message_receipts')
        .select('message_id, conversation_id, reader_id, opened_at, seen_at')
        .eq('conversation_id', context.conversationId);
      if (!isCurrentOperation(context)) return false;
      if (error) {
        messageReceiptSchemaAvailable = false;
        reportReceiptError(error, 'load');
        return false;
      }
      messageReceiptSchemaAvailable = true;
      applyMessageReceiptRows(data || [], context);
      return true;
    } catch (error) {
      messageReceiptSchemaAvailable = false;
      reportReceiptError(error, 'load');
      return false;
    }
  }

  async function flushPendingMessageReceipts(context = captureOperationContext()) {
    if (messageReceiptFlushPromise) return messageReceiptFlushPromise;
    if (!isCurrentOperation(context) || !messageReceiptSchemaAvailable
      || messageReceiptSchemaUnavailable || !window.supabaseClient?.rpc) return false;

    const run = (async () => {
      const pending = await readPendingMessageReceipts(context);
      if (!isCurrentOperation(context)) return false;
      if (pending === null) {
        scheduleMessageReceiptRetry(context);
        return false;
      }
      if (!pending.length) return true;

      for (const level of ['opened', 'seen']) {
        const matching = pending.filter(item => (item.level === 'seen' ? 'seen' : 'opened') === level);
        for (let offset = 0; offset < matching.length; offset += MESSAGE_RECEIPT_BATCH_SIZE) {
          if (!isCurrentOperation(context)) return false;
          const batch = matching.slice(offset, offset + MESSAGE_RECEIPT_BATCH_SIZE);
          const messageIds = batch.map(item => item.messageId);
          try {
            const { error } = await window.supabaseClient.rpc('record_message_receipts', {
              p_conversation_id: context.conversationId,
              p_message_ids: messageIds,
              p_level: level
            });
            if (!isCurrentOperation(context)) return false;
            if (error) {
              reportReceiptError(error, 'write');
              scheduleMessageReceiptRetry(context);
              return false;
            }
            if (!await removePendingMessageReceipts(context, messageIds)) {
              scheduleMessageReceiptRetry(context);
              return false;
            }
          } catch (error) {
            reportReceiptError(error, 'write');
            scheduleMessageReceiptRetry(context);
            return false;
          }
        }
      }

      messageReceiptRetryDelay = MESSAGE_RECEIPT_RETRY_BASE_MS;
      await loadMessageReceipts(context);
      return true;
    })();

    messageReceiptFlushPromise = run;
    try {
      return await run;
    } finally {
      if (messageReceiptFlushPromise === run) messageReceiptFlushPromise = null;
    }
  }

  function setConversationActive(active) {
    const visible = !!active && (!window.document || window.document.visibilityState === 'visible');
    const becameActive = visible && !state.conversationActive;
    state.conversationActive = visible;
    if (!state.conversationActive || !state.ready || !becameActive) return Promise.resolve(false);
    const messageIds = state.messages
      .filter(message => message.sender === 'partner' && !message.deletedForMe && !message.deletedForEveryone
        && !incomingReceiptStates.get(String(message.id))?.opened)
      .map(message => message.id);
    return queueMessageReceipts(messageIds, 'opened');
  }

  function markMessagesSeen(messageIds) {
    if (!isConversationVisibleForReceipts() || !state.ready) return Promise.resolve(false);
    const allowedIds = new Set(state.messages
      .filter(message => message.sender === 'partner' && !message.deletedForMe && !message.deletedForEveryone
        && !incomingReceiptStates.get(String(message.id))?.seen)
      .map(message => String(message.id)));
    const visibleIds = (messageIds || []).map(String).filter(id => allowedIds.has(id));
    return queueMessageReceipts(visibleIds, 'seen');
  }

  function isConversationVisibleForReceipts() {
    return state.conversationActive
      && (!window.document || window.document.visibilityState === 'visible');
  }

  async function reset() {
    initializationGeneration += 1;
    operationVersion += 1;
    initializationPromise = null;
    initializationUserId = null;
    initializedUserId = null;
    clearOutboxRetryTimer();
    if (messageReceiptRetryTimer !== null) window.clearTimeout(messageReceiptRetryTimer);
    messageReceiptRetryTimer = null;
    messageReceiptFlushPromise = null;
    state.coupleId = state.conversationId = state.userId = null;
    state.messages = [];
    state.ready = true;
    state.offlineReadOnly = false;
    state.conversationActive = false;
    state.conversationPurging = false;
    state.deletionRequests = [];
    state.lastCompletedDeletionId = null;
    incomingReceiptStates.clear();
    notifyListeners();
    notifyDeletionRequestListeners(state.deletionRequests);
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

  async function sendMediaFiles(files, type, replyId = null, videoDurations = []) {
    const config = MEDIA_BUCKETS[type];
    if (!config) throw new Error('Ce type de pièce jointe n’est pas pris en charge.');
    const context = captureOperationContext();
    if (!isCurrentQueueContext(context) || !context.userId || !context.conversationId || !state.coupleId) {
      throw new Error('La conversation doit être chargée avant de préparer des pièces jointes.');
    }
    const selected = Array.from(files || []);
    if (!selected.length) return { saved: true, messages: [], errors: [] };
    if (type === 'video') {
      const validation = validateVideoBatch(selected);
      const durations = Array.from(videoDurations || []);
      if (durations.length !== selected.length || durations.some(duration => !Number.isFinite(Number(duration)) || Number(duration) <= 0 || Number(duration) > 90)) {
        validation.errors.push({ error: window.I18n?.t('chat.videoTooLong') || 'Chaque vidéo doit durer au maximum 90 secondes.' });
        validation.valid = false;
      }
      if (!validation.valid) return { saved: false, messages: [], errors: validation.errors };
    }
    const messages = [];
    const errors = [];
    for (const file of selected) {
      const mimeType = String(file?.type || '').toLowerCase();
      const extension = String(file?.name || '').split('.').pop().toLowerCase();
      const validType = type === 'video'
        ? ((mimeType === 'video/mp4' && extension === 'mp4') || (mimeType === 'video/webm' && extension === 'webm'))
        : type === 'sticker'
        ? mimeType === 'image/png' && extension === 'png'
        : type === 'image'
        ? ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/avif'].includes(mimeType)
          || ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif'].includes(extension)
        : mimeType.startsWith('audio/')
          || ['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'opus'].includes(extension);
      if (!file || !validType) {
        errors.push({ name: file?.name || '', error: type === 'video'
          ? window.I18n?.t('chat.videoUnsupported') || 'Utilisez une vidéo MP4 ou WebM lisible par ce navigateur.'
          : 'Format de fichier non pris en charge.' });
        continue;
      }
      if (!file.size || file.size > config.maxBytes) {
        errors.push({ name: file.name || '', error: type === 'video'
          ? window.I18n?.t('chat.videoTooLarge') || 'Chaque vidéo doit peser au maximum 25 Mio.'
          : `Le fichier dépasse la limite de ${type === 'music' ? '100' : '50'} Mio ou est vide.` });
        continue;
      }
      const inferredMime = type === 'video' ? mimeType : type === 'sticker' ? 'image/png' : type === 'image'
        ? ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' }[extension] || mimeType)
        : ({ mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg' }[extension] || mimeType);
      const localBlob = file.slice(0, file.size, inferredMime);
      const payload = {
        text: type === 'video' ? `🎞️ ${file.name}` : type === 'sticker' ? `Sticker · ${file.name}` : type === 'image' ? `📷 ${file.name}` : `🎵 ${file.name}`,
        type,
        metadata: {
          name: file.name, mimeType: inferredMime, size: file.size, localBlob,
          ...(type === 'video' ? { duration: Number(videoDurations[selected.indexOf(file)]) } : {}),
          ...(type === 'sticker' ? {
            stickerId: typeof file.stickerId === 'string' ? file.stickerId : '',
            category: typeof file.category === 'string' ? file.category : '',
            title: typeof file.title === 'string' ? file.title : file.name
          } : {})
        }
      };
      try {
        const result = await queueMessageFromUser(payload, replyId, context);
        if (!result.saved) errors.push({ name: file.name, error: type === 'video'
          ? window.I18n?.t('chat.videoQueueSaveFailed') || 'Impossible d’enregistrer la vidéo dans la file locale.'
          : 'Impossible d’enregistrer ce fichier dans la file locale.' });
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
    if (Object.prototype.hasOwnProperty.call(updates || {}, 'deletedForEveryone')) return null;
    if (!await requireOnlineSession() || !messageId || !window.supabaseClient) return null;
    if (!isCurrentOperation(context)) return null;
    const message = state.messages.find(item => item.id === messageId);
    if (!message) return null;

    const next = { ...message, ...updates };
    const patch = {};
    if (Object.prototype.hasOwnProperty.call(updates, 'text')) patch.content = next.text || '';
    if (Object.prototype.hasOwnProperty.call(updates, 'replyTo')) patch.reply_to = next.replyTo || null;
    if (Object.prototype.hasOwnProperty.call(updates, 'edited')) patch.edited_at = next.edited ? new Date().toISOString() : null;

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
      if (!await requireOnlineSession() || !messageId || !window.supabaseClient?.from) return null;
      const existing = state.messages.find(item => String(item.id) === String(messageId));
      const context = captureOperationContext();
      if (!existing || existing.sender !== 'me'
        || (existing.deliveryState && existing.deliveryState !== 'sent')
        || existing.deletedForMe || existing.deletedForEveryone) return null;
      const metadata = normalizeStorageMetadata(existing.metadata);
      const hasStorageReference = Boolean(existing.metadata?.bucket || existing.metadata?.path);
      const target = metadata ? validateStorageCleanupTarget(context, messageId, metadata) : null;
      if (hasStorageReference && !target) {
        window.showToast?.('La suppression globale est annulée : le fichier ne peut pas être nettoyé sans vérification sûre.');
        return null;
      }
      const remote = await window.supabaseClient.from('messages')
        .select('id, conversation_id, sender_id, metadata, deleted_at')
        .eq('id', messageId)
        .eq('conversation_id', context.conversationId)
        .maybeSingle();
      if (!isCurrentOperation(context) || remote.error || !remote.data
        || String(remote.data.id) !== String(messageId)
        || remote.data.conversation_id !== context.conversationId
        || remote.data.sender_id !== context.userId
        || remote.data.deleted_at
        || (metadata && stableJson(normalizeStorageMetadata(remote.data.metadata)) !== stableJson(metadata))) return null;
      if (target) {
        if (!await persistStorageCleanup(context, messageId, metadata)) {
          window.showToast?.('La tâche de nettoyage ne peut pas être enregistrée localement; la suppression globale est annulée.');
          return null;
        }
      }
      const { data: deletionResult, error: deletionError } = await window.supabaseClient.rpc(
        'delete_message_for_everyone',
        { p_conversation_id: context.conversationId, p_message_id: String(messageId) }
      );
      if (!isCurrentOperation(context) || deletionError || deletionResult !== true) {
        if (deletionError) console.error('Server refused global message deletion:', deletionError);
        if (target) await removeStorageCleanupTask(context, messageId);
        return null;
      }

      const restoreLocalDeletion = async () => {
        if (!isCurrentOperation(context)) return;
        state.messages = mergeMessages([], state.messages.map(item => String(item.id) === String(messageId)
          ? { ...item, deletedForEveryone: !!existing.deletedForEveryone } : item));
        notifyListeners();
        await cacheMessages(context.userId, context.conversationId, state.messages, context);
      };
      const confirmation = await window.supabaseClient.from('messages')
        .select('id, conversation_id, sender_id, metadata, deleted_at')
        .eq('id', messageId)
        .eq('conversation_id', context.conversationId)
        .maybeSingle();
      if (!isCurrentOperation(context) || confirmation.error) {
        if (target) scheduleStorageCleanupRetry(context, STORAGE_CLEANUP_RETRY_BASE_MS);
        else await restoreLocalDeletion();
        return null;
      }
      const confirmedRemoteMessage = confirmation.data
        && String(confirmation.data.id) === String(messageId)
        && confirmation.data.conversation_id === context.conversationId
        && confirmation.data.sender_id === context.userId;
      if (confirmedRemoteMessage && !confirmation.data.deleted_at) {
        if (target) await removeStorageCleanupTask(context, messageId);
        await restoreLocalDeletion();
        return null;
      }
      if (!confirmation.data?.deleted_at
        || !confirmedRemoteMessage
        || (metadata && stableJson(normalizeStorageMetadata(confirmation.data.metadata)) !== stableJson(metadata))) {
        if (target) {
          // Keep the durable task: the remote result may be delayed or ambiguous.
          scheduleStorageCleanupRetry(context, STORAGE_CLEANUP_RETRY_BASE_MS);
          return null;
        }
        await restoreLocalDeletion();
        return null;
      }
      if (target) {
        await flushStorageCleanupQueue(context);
      }
      state.messages = state.messages.map(item => String(item.id) === String(messageId)
        ? { ...item, deletedForEveryone: true } : item);
      notifyListeners();
      await cacheMessages(context.userId, context.conversationId, state.messages, context);
      if (!isCurrentOperation(context)) return null;
      return state.messages.find(item => String(item.id) === String(messageId));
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
      state.conversationActive = false;
      state.conversationPurging = false;
      state.deletionRequests = [];
      state.lastCompletedDeletionId = null;
      incomingReceiptStates.clear();
      notifyListeners();
      notifyDeletionRequestListeners(state.deletionRequests);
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
            state.conversationActive = false;
            incomingReceiptStates.clear();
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
          state.conversationActive = false;
          incomingReceiptStates.clear();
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
          const deletedConversationContext = {
            ...captureOperationContext(),
            coupleId: membership.couple_id,
            conversationId: cachedConversationId || state.conversationId
          };
          if (deletedConversationContext.conversationId) {
            await loadConversationDeletionRequests(deletedConversationContext, { byCouple: true });
            if (generation !== initializationGeneration) return;
          }
          console.warn('No existing conversation found for this couple; no conversation was created.');
          state.conversationId = null;
          if (!wasReadOnly) {
            state.messages = [];
            state.ready = true;
            initializedUserId = userId;
            state.conversationActive = false;
            incomingReceiptStates.clear();
          }
          notifyListeners();
          return;
        }

        if (state.conversationId !== resolvedConversationId) {
          operationVersion += 1;
          state.conversationId = resolvedConversationId;
          state.conversationActive = false;
          state.conversationPurging = false;
          state.deletionRequests = [];
          state.lastCompletedDeletionId = null;
          incomingReceiptStates.clear();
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
        state.lastCompletedDeletionId = cachedContext?.conversationId === resolvedConversationId
          ? cachedContext.lastCompletedDeletionId || null
          : null;
        if (!state.offlineReadOnly) {
          await cacheConversation(userId, state.coupleId, resolvedConversationId, captureOperationContext());
          if (generation !== initializationGeneration) return;
        }

        await loadConversationDeletionRequests(captureOperationContext());
        if (generation !== initializationGeneration) return;
        if (!state.conversationId) {
          state.ready = true;
          state.conversationActive = false;
          initializedUserId = userId;
          notifyListeners();
          return;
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
        void flushStorageCleanupQueue(captureOperationContext());
        void flushPendingMessageReceipts(captureOperationContext());
        if (isConversationVisibleForReceipts()) {
          const partnerMessageIds = state.messages
            .filter(message => message.sender === 'partner' && !message.deletedForMe && !message.deletedForEveryone)
            .map(message => message.id);
          void queueMessageReceipts(partnerMessageIds, 'opened', captureOperationContext());
        }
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
    validateVideoBatch,
    createSignedMediaUrl,
    cacheRemoteMedia,
    retryQueuedMessage,
    updateMessage,
    addReaction,
    deleteMessage,
    getGlobalDeleteEligibleMessageIds,
    requestConversationDeletion,
    respondToConversationDeletion,
    startConversationDeletionPurge,
    loadConversationDeletionRequests,
    onConversationDeletionRequestsUpdated,
    getMessages,
    getMessage,
    onMessagesUpdated,
    setConversationActive,
    markMessagesSeen,
    importMessages,
    getState: () => ({ ...state, deletionRequests: state.deletionRequests.map(request => ({ ...request })) })
  };
})(window);
