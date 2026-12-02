(function(window) {
  let channel = null;
  let channelConversationId = null;
  let subscribed = false;
  let subscriptionPromise = null;
  let cancelPendingSubscription = null;
  let channelCleanup = Promise.resolve();
  let operationVersion = 0;
  const knownChannels = new Set();
  const channelCleanups = new Map();

  function removeChannel(target) {
    if (!target) return Promise.resolve();
    if (channelCleanups.has(target)) return channelCleanups.get(target);
    const cleanup = Promise.resolve()
      .then(() => target.unsubscribe())
      .then(() => { knownChannels.delete(target); });
    channelCleanups.set(target, cleanup);
    cleanup.then(
      () => { if (channelCleanups.get(target) === cleanup) channelCleanups.delete(target); },
      () => { if (channelCleanups.get(target) === cleanup) channelCleanups.delete(target); }
    );
    return cleanup;
  }

  async function removeAllKnownChannels() {
    const results = await Promise.allSettled([...knownChannels].map(removeChannel));
    const failed = results.find(result => result.status === 'rejected');
    if (failed) throw failed.reason;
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
    const cancelPending = cancelPendingSubscription;
    channel = null;
    channelConversationId = null;
    subscribed = false;
    subscriptionPromise = null;
    cancelPendingSubscription = null;
    cancelPending?.(new Error('Realtime subscription was superseded.'));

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

    const candidate = window.supabaseClient
      .channel(`messages:${conversationId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`
      }, payload => {
        if (channel !== candidate || operationVersion !== requestVersion) return;
        callback(payload);
      });

    channel = candidate;
    channelConversationId = conversationId;
    knownChannels.add(candidate);
    let resolveSubscription;
    let rejectSubscription;
    let settled = false;
    let timer = null;
    const promise = new Promise((resolve, reject) => {
      resolveSubscription = resolve;
      rejectSubscription = reject;
    });
    subscriptionPromise = promise;

    const clearCandidate = () => {
      if (channel !== candidate) return;
      channel = null;
      channelConversationId = null;
      subscribed = false;
      subscriptionPromise = null;
      cancelPendingSubscription = null;
    };

    const fail = (error, unsubscribeCandidate = false) => {
      if (settled) return;
      settled = true;
      if (timer !== null) window.clearTimeout(timer);
      clearCandidate();
      if (unsubscribeCandidate) {
        channelCleanup = Promise.resolve()
          .then(() => removeChannel(candidate))
          .catch(cleanupError => console.warn('⚠️ Realtime failed-channel cleanup error:', cleanupError));
      }
      rejectSubscription(error);
    };

    cancelPendingSubscription = error => fail(error || new Error('Realtime subscription cancelled.'));
    timer = window.setTimeout(() => {
      fail(new Error(`Realtime subscription timed out for conversation ${conversationId}.`), true);
    }, 30000);

    try {
      candidate.subscribe(status => {
        if (channel !== candidate || operationVersion !== requestVersion || settled) return;
        if (status === 'SUBSCRIBED') {
          settled = true;
          subscribed = true;
          cancelPendingSubscription = null;
          if (timer !== null) window.clearTimeout(timer);
          console.log('✅ Realtime subscribed to:', conversationId);
          resolveSubscription();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          fail(new Error(`Realtime ${status} for conversation ${conversationId}.`), true);
        }
      });
    } catch (error) {
      fail(error, true);
    }

    return promise;
  }

  async function unsubscribe() {
    operationVersion += 1;
    const previousChannel = channel;
    const cancelPending = cancelPendingSubscription;
    channel = null;
    channelConversationId = null;
    subscribed = false;
    subscriptionPromise = null;
    cancelPendingSubscription = null;
    cancelPending?.(new Error('Realtime subscription cancelled.'));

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
