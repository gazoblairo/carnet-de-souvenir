(function(window) {
  const MAX_RECONNECT_ATTEMPTS = 8;
  const INITIAL_RECONNECT_DELAY_MS = 1000;
  const MAX_RECONNECT_DELAY_MS = 30000;
  const SUBSCRIPTION_TIMEOUT_MS = 30000;

  let channel = null;
  let channelConversationId = null;
  let subscribed = false;
  let subscriptionPromise = null;
  let resolveInitialSubscription = null;
  let rejectInitialSubscription = null;
  let initialSubscriptionSettled = false;
  let reconnectTimer = null;
  let subscriptionTimeout = null;
  let reconnectAttempts = 0;
  let channelCleanup = Promise.resolve();
  let operationVersion = 0;
  let onlineHandler = null;
  let channelStartInProgress = false;
  let channelStartVersion = null;
  const knownChannels = new Set();
  const channelCleanups = new Map();

  function removeChannel(target) {
    if (!target) return Promise.resolve();
    if (channelCleanups.has(target)) return channelCleanups.get(target);
    const cleanup = Promise.resolve()
      .then(() => target.unsubscribe())
      .then(() => { knownChannels.delete(target); })
      .finally(() => {
        if (channelCleanups.get(target) === cleanup) channelCleanups.delete(target);
      });
    channelCleanups.set(target, cleanup);
    return cleanup;
  }

  async function removeAllKnownChannels() {
    const results = await Promise.allSettled([...knownChannels].map(removeChannel));
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
  }

  function clearTimers() {
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    if (subscriptionTimeout !== null) window.clearTimeout(subscriptionTimeout);
    reconnectTimer = null;
    subscriptionTimeout = null;
  }

  function removeOnlineListener() {
    if (!onlineHandler) return;
    window.removeEventListener('online', onlineHandler);
    onlineHandler = null;
  }

  function watchForNetworkRecovery(conversationId, callback, version) {
    removeOnlineListener();
    onlineHandler = () => {
      if (version !== operationVersion || channelConversationId !== conversationId) return;
      if (subscribed || channel || reconnectTimer !== null
        || (channelStartInProgress && channelStartVersion === version)) return;

      reconnectAttempts = 0;
      console.warn(`🌐 Network restored; starting a new Realtime reconnect sequence for conversation ${conversationId}.`);
      scheduleReconnect(conversationId, callback, version, 'Browser reported network online.');
    };
    window.addEventListener('online', onlineHandler);
  }

  function settleInitialSubscription(error) {
    if (initialSubscriptionSettled) return;
    initialSubscriptionSettled = true;
    const resolve = resolveInitialSubscription;
    const reject = rejectInitialSubscription;
    resolveInitialSubscription = null;
    rejectInitialSubscription = null;
    if (error) reject?.(error);
    else resolve?.();
  }

  function reconnectDelay(attempt) {
    return Math.min(INITIAL_RECONNECT_DELAY_MS * (2 ** Math.max(0, attempt - 1)), MAX_RECONNECT_DELAY_MS);
  }

  function scheduleReconnect(conversationId, callback, version, reason) {
    if (version !== operationVersion || reconnectTimer !== null) return;
    channelConversationId = conversationId;
    subscribed = false;
    if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      const error = new Error(`Realtime reconnect limit reached for conversation ${conversationId}.`);
      console.error('❌ Realtime reconnect stopped:', error.message, reason || '');
      subscriptionPromise = null;
      settleInitialSubscription(error);
      return;
    }

    reconnectAttempts += 1;
    const delay = reconnectDelay(reconnectAttempts);
    console.warn(`⚠️ Realtime interrupted for conversation ${conversationId}; reconnect ${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS} in ${delay} ms.`, reason || '');
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = null;
      startChannel(conversationId, callback, version);
    }, delay);
  }

  async function discardChannel(target, version) {
    if (channel === target) channel = null;
    if (version === operationVersion) subscribed = false;
    try {
      await removeChannel(target);
    } catch (error) {
      console.warn('⚠️ Realtime channel cleanup failed:', error);
    }
  }

  async function startChannel(conversationId, callback, version) {
    if (version !== operationVersion
      || (channelStartInProgress && channelStartVersion === version)) return;
    channelStartInProgress = true;
    channelStartVersion = version;
    try {
      await startChannelAttempt(conversationId, callback, version);
    } finally {
      if (channelStartVersion === version) {
        channelStartInProgress = false;
        channelStartVersion = null;
      }
    }
  }

  async function startChannelAttempt(conversationId, callback, version) {
    if (version !== operationVersion) return;
    try {
      await channelCleanup;
      await removeAllKnownChannels();
    } catch (error) {
      scheduleReconnect(conversationId, callback, version, `Previous channel cleanup failed: ${error?.message || error}`);
      return;
    }
    if (version !== operationVersion) return;

    let candidate;
    try {
      candidate = window.supabaseClient
        .channel(`messages:${conversationId}`)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`
        }, payload => {
          if (channel !== candidate || operationVersion !== version) return;
          if (payload?.eventType === 'INSERT' || payload?.new) {
            console.debug('📨 Realtime message event received:', payload?.eventType || 'change', conversationId);
          }
          callback(payload);
        });
    } catch (error) {
      scheduleReconnect(conversationId, callback, version, `Channel creation failed: ${error?.message || error}`);
      return;
    }

    channel = candidate;
    channelConversationId = conversationId;
    knownChannels.add(candidate);
    subscriptionTimeout = window.setTimeout(() => {
      if (channel !== candidate || version !== operationVersion) return;
      subscriptionTimeout = null;
      void discardChannel(candidate, version).finally(() => {
        scheduleReconnect(conversationId, callback, version, 'Subscription handshake timed out.');
      });
    }, SUBSCRIPTION_TIMEOUT_MS);

    try {
      candidate.subscribe(status => {
        if (channel !== candidate || version !== operationVersion) return;
        if (status === 'SUBSCRIBED') {
          if (subscriptionTimeout !== null) window.clearTimeout(subscriptionTimeout);
          subscriptionTimeout = null;
          const wasSubscribed = subscribed;
          subscribed = true;
          reconnectAttempts = 0;
          if (!wasSubscribed) {
            console.log(`✅ Realtime subscribed to conversation ${conversationId}${initialSubscriptionSettled ? ' after reconnect' : ''}.`);
          }
          settleInitialSubscription();
          subscriptionPromise = null;
          return;
        }

        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (subscriptionTimeout !== null) window.clearTimeout(subscriptionTimeout);
          subscriptionTimeout = null;
          console.warn(`⚠️ Realtime status ${status} for conversation ${conversationId}.`);
          void discardChannel(candidate, version).finally(() => {
            scheduleReconnect(conversationId, callback, version, status);
          });
        }
      });
    } catch (error) {
      if (subscriptionTimeout !== null) window.clearTimeout(subscriptionTimeout);
      subscriptionTimeout = null;
      void discardChannel(candidate, version).finally(() => {
        scheduleReconnect(conversationId, callback, version, `Subscribe threw: ${error?.message || error}`);
      });
    }
  }

  async function subscribeToConversation(conversationId, callback) {
    if (!window.supabaseClient || !conversationId || typeof callback !== 'function') {
      throw new Error('subscribeToConversation requires a client, conversation id, and callback.');
    }

    if (channelConversationId === conversationId) {
      if (subscribed) return;
      if (subscriptionPromise) return subscriptionPromise;
    }

    const requestVersion = ++operationVersion;
    const previousChannel = channel;
    removeOnlineListener();
    clearTimers();
    channel = null;
    channelConversationId = null;
    subscribed = false;
    subscriptionPromise = null;
    settleInitialSubscription(new Error('Realtime subscription was superseded.'));
    resolveInitialSubscription = null;
    rejectInitialSubscription = null;
    initialSubscriptionSettled = false;
    reconnectAttempts = 0;

    if (previousChannel) {
      try {
        await removeChannel(previousChannel);
      } catch (error) {
        console.warn('⚠️ Error unsubscribing from previous Realtime channel:', error);
        throw error;
      }
    }
    await channelCleanup;
    await removeAllKnownChannels();
    if (requestVersion !== operationVersion) throw new Error('Realtime subscription was superseded.');

    subscriptionPromise = new Promise((resolve, reject) => {
      resolveInitialSubscription = resolve;
      rejectInitialSubscription = reject;
    });
    watchForNetworkRecovery(conversationId, callback, requestVersion);
    void startChannel(conversationId, callback, requestVersion);
    return subscriptionPromise;
  }

  async function unsubscribe() {
    operationVersion += 1;
    const previousChannel = channel;
    removeOnlineListener();
    clearTimers();
    channel = null;
    channelConversationId = null;
    subscribed = false;
    subscriptionPromise = null;
    reconnectAttempts = 0;
    settleInitialSubscription(new Error('Realtime subscription cancelled.'));
    resolveInitialSubscription = null;
    rejectInitialSubscription = null;
    initialSubscriptionSettled = false;

    const channelsToRemove = new Set(knownChannels);
    if (previousChannel) channelsToRemove.add(previousChannel);
    const results = await Promise.allSettled([...channelsToRemove].map(removeChannel));
    results.filter(result => result.status === 'rejected').forEach(result => {
      console.error('❌ Unsubscribe error:', result.reason);
    });
    try {
      await channelCleanup;
      await removeAllKnownChannels();
    } catch (error) {
      console.error('❌ Realtime cleanup remains pending:', error);
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', () => {
      unsubscribe().catch(error => console.warn('Cleanup unsubscribe warning:', error));
    });
  }

  window.RealtimeModule = { subscribeToConversation, unsubscribe };
})(window);
