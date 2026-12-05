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
  const MESSAGE_CACHE_VERSION = 1;
  const MESSAGE_CACHE_BLOCKED_TIMEOUT_MS = 3000;
  let messageCacheDbPromise = null;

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
        metadata: normalized.metadata || previous.metadata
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
      state.messages = mergeMessages(sameCacheScope ? state.messages : [], cachedMessages);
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
    return window.normalizeMessage({
      id: row.id || `${createdAt}-${Math.random().toString(36).slice(2, 8)}`,
      sender: senderId === state.userId ? 'me' : 'partner',
      text: row.content || '',
      type: row.message_type || 'text',
      createdAt,
      time: new Date(createdAt).toLocaleTimeString(window.I18n?.getLocale() || 'fr-FR', { hour: '2-digit', minute: '2-digit' }),
      status: senderId === state.userId ? 'sent' : 'delivered',
      edited: !!row.edited_at,
      replyTo: row.reply_to || null,
      deletedForMe: false,
      deletedForEveryone: deleted,
      author: senderId === state.userId ? 'Vous' : 'Votre moitié'
    });
  }

  function buildDbMessage(message, context = captureOperationContext()) {
    const row = {
      conversation_id: context.conversationId,
      sender_id: context.userId,
      content: message.text || '',
      message_type: message.type || 'text',
      reply_to: message.replyTo || null,
      created_at: new Date(message.createdAt || Date.now()).toISOString()
    };
    Object.keys(row).forEach(key => {
      if (row[key] === null || row[key] === undefined) delete row[key];
    });
    return row;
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
      .select('id, conversation_id, sender_id, content, message_type, reply_to, edited_at, deleted_at, created_at')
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
    const remoteMessages = (data || []).map(mapDbRowToMessage);
    state.messages = mergeMessages(state.messages, remoteMessages);
    state.ready = true;
    notifyListeners();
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
    const message = mapDbRowToMessage(row);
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
    state.coupleId = state.conversationId = state.userId = null;
    state.messages = [];
    state.ready = true;
    state.offlineReadOnly = false;
    notifyListeners();
    await window.RealtimeModule?.unsubscribe?.();
  }

  async function sendTextMessage(text, replyId = null) {
    const context = captureOperationContext();
    if (!isCurrentOperation(context)) return null;
    if (!await requireOnlineSession()) return null;
    if (!isCurrentOperation(context)) return null;
    if (!text || !window.supabaseClient || !context.conversationId || !context.userId) {
      throw new Error('MessageModule is not ready or missing conversation.');
    }

    const createdAt = Date.now();
    const message = window.createMessagePayload(text, 'text', null, replyId);
    message.createdAt = createdAt;
    message.status = 'sent';

    const { data, error } = await window.supabaseClient
      .from('messages')
      .insert(buildDbMessage(message, context))
      .select('id, conversation_id, sender_id, content, message_type, reply_to, edited_at, deleted_at, created_at')
      .single();

    if (!isCurrentOperation(context)) return null;
    if (error) {
      console.error('❌ Supabase insert message error:', error.message);
      throw error;
    }

    const savedMessage = mapDbRowToMessage(data);
    state.messages = mergeMessages(state.messages, [savedMessage]);
    notifyListeners();
    await cacheMessages(context.userId, context.conversationId, state.messages, context);
    if (!isCurrentOperation(context)) return null;
    return savedMessage;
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
    if (!await requireOnlineSession() || !messageId) return null;
    return updateMessage(messageId, forEveryone
      ? { deletedForEveryone: true }
      : { deletedForMe: true });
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
      } catch (error) {
        if (generation !== initializationGeneration) return;
        console.error('❌ MessageModule initialization failed:', error);
        initializedUserId = null;
        if (!messagesLoaded) {
          const knownUserId = state.userId;
          const offlineGeneration = enterOfflineReadOnly();
          state.ready = state.ready || state.messages.length > 0;
          await restoreOfflineCache(offlineGeneration, knownUserId);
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
    const refresh = Promise.resolve(initialize());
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
