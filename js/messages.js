(function(window) {
  const state = {
    coupleId: null,
    conversationId: null,
    userId: null,
    messages: [],
    ready: false,
    listeners: []
  };
  let initializationPromise = null;
  let initializationUserId = null;
  let initializedUserId = null;
  let initializationGeneration = 0;

  async function requireOnlineSession() {
    if (!window.CarnetAuth?.requireSession) return false;
    return window.CarnetAuth.requireSession('Connectez-vous pour accéder à la messagerie en ligne. Vos données locales restent disponibles.');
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

  function buildDbMessage(message) {
    const row = {
      conversation_id: state.conversationId,
      sender_id: state.userId,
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

  async function loadMessages(generation = initializationGeneration) {
    const conversationId = state.conversationId;
    const userId = state.userId;
    if (!await requireOnlineSession()) {
      if (generation !== initializationGeneration || conversationId !== state.conversationId || userId !== state.userId) return false;
      throw new Error('Online session is required to load messages.');
    }
    if (generation !== initializationGeneration || conversationId !== state.conversationId || userId !== state.userId) return false;
    if (!window.supabaseClient || !conversationId || !userId) {
      throw new Error('Supabase client or conversation identity is missing.');
    }

    const { data, error } = await window.supabaseClient
      .from('messages')
      .select('id, conversation_id, sender_id, content, message_type, reply_to, edited_at, deleted_at, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (generation !== initializationGeneration || conversationId !== state.conversationId || userId !== state.userId) return;
    if (error) {
      console.error('❌ Supabase load messages error:', error.message);
      throw error;
    }

    state.messages = (data || []).map(mapDbRowToMessage);
    state.ready = true;
    notifyListeners();
    await markPartnerMessagesRead(generation);
    return true;
  }

  async function handleRealtimeEvent(payload) {
    const generation = initializationGeneration;
    const row = payload?.new;
    if (!row || row.conversation_id !== state.conversationId) return;
    const message = mapDbRowToMessage(row);
    const index = state.messages.findIndex(item => item.id === message.id);
    if (index >= 0) state.messages[index] = { ...state.messages[index], ...message };
    else state.messages.push(message);
    state.messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    notifyListeners();
    await markPartnerMessagesRead(generation);
  }

  async function subscribeRealtime() {
    if (!window.RealtimeModule || !state.conversationId) {
      throw new Error('RealtimeModule or conversation id is missing.');
    }
    await window.RealtimeModule.subscribeToConversation(state.conversationId, handleRealtimeEvent);
  }

  // The confirmed messages schema has no status column; read receipts stay session-local.
  async function markPartnerMessagesRead(generation = initializationGeneration) {
    const userId = state.userId;
    if (!userId || !await window.CarnetAuth?.hasSession?.()
      || generation !== initializationGeneration || userId !== state.userId) return;
    state.messages = state.messages.map(message => message.sender === 'partner'
      ? { ...message, status: 'read' }
      : message);
    notifyListeners();
  }

  async function reset() {
    initializationGeneration += 1;
    initializationPromise = null;
    initializationUserId = null;
    initializedUserId = null;
    state.coupleId = state.conversationId = state.userId = null;
    state.messages = [];
    state.ready = true;
    notifyListeners();
    await window.RealtimeModule?.unsubscribe?.();
  }

  async function sendTextMessage(text, replyId = null) {
    if (!await requireOnlineSession()) return null;
    if (!text || !window.supabaseClient || !state.conversationId || !state.userId) {
      throw new Error('MessageModule is not ready or missing conversation.');
    }

    const createdAt = Date.now();
    const message = window.createMessagePayload(text, 'text', null, replyId);
    message.createdAt = createdAt;
    message.status = 'sent';

    const { data, error } = await window.supabaseClient
      .from('messages')
      .insert(buildDbMessage(message))
      .select('id, conversation_id, sender_id, content, message_type, reply_to, edited_at, deleted_at, created_at')
      .single();

    if (error) {
      console.error('❌ Supabase insert message error:', error.message);
      throw error;
    }

    const savedMessage = mapDbRowToMessage(data);
    state.messages.push(savedMessage);
    state.messages.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
    notifyListeners();
    return savedMessage;
  }

  async function updateMessage(messageId, updates) {
    if (!await requireOnlineSession() || !messageId || !window.supabaseClient) return null;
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
        .eq('conversation_id', state.conversationId);
      if (error) {
        console.warn('Supabase update message error', error.message);
        return null;
      }
    }

    state.messages = state.messages.map(item => item.id === messageId ? next : item);
    notifyListeners();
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
    if (!await requireOnlineSession() || !Array.isArray(messages) || !window.supabaseClient || !state.conversationId || !state.userId) return;
    const validMessages = messages.map(message => window.normalizeMessage({
      ...message,
      sender: message.sender || (message.author === 'Vous' ? 'me' : 'partner'),
      createdAt: message.createdAt || message.date || Date.now()
    }));
    const rows = validMessages.map(message => buildDbMessage({ ...message, sender: 'me' }));
    const { error } = await window.supabaseClient.from('messages').insert(rows);
    if (error) {
      console.warn('Supabase import messages error', error.message);
      return;
    }
    try {
      await loadMessages();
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
    const requestGeneration = initializationGeneration;
    const client = window.supabaseClient;
    if (!client?.auth) return;

    let userId = null;
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      userId = data?.session?.user?.id || null;
    } catch (error) {
      console.error('❌ MessageModule could not read the active session:', error);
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

    if (initializationPromise && initializationUserId === userId) return initializationPromise;
    if (initializedUserId === userId && state.ready) return state;

    const generation = ++initializationGeneration;
    initializationUserId = userId;
    initializedUserId = null;
    state.coupleId = state.conversationId = null;
    state.userId = userId;
    state.messages = [];
    state.ready = false;

    const run = (async () => {
      try {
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
          state.ready = true;
          initializedUserId = userId;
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
        state.conversationId = conversation?.id || null;
        if (!state.conversationId) {
          console.warn('No existing conversation found for this couple; no conversation was created.');
          state.ready = true;
          initializedUserId = userId;
          notifyListeners();
          return;
        }

        const loaded = await loadMessages(generation);
        if (generation !== initializationGeneration) return;
        if (!loaded) throw new Error('Message loading was cancelled before completion.');
        await subscribeRealtime();
        if (generation !== initializationGeneration) return;
        initializedUserId = userId;
      } catch (error) {
        if (generation !== initializationGeneration) return;
        console.error('❌ MessageModule initialization failed:', error);
        initializedUserId = null;
        state.ready = false;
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
