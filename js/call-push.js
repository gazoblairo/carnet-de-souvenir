(() => {
  'use strict';
  const button = document.getElementById('callPushEnable');
  const status = document.getElementById('callPushStatus');
  const config = window.carnetSupabaseConfig;
  const vapidPublicKey = window.CARNET_PUSH_VAPID_PUBLIC_KEY || '';

  function decodeKey(value) {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
    return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
  }

  async function subscribeFromUserGesture() {
    if (!config?.url || !window.supabaseClient || !('serviceWorker' in navigator) || !('PushManager' in window) || !window.isSecureContext) {
      if (status) status.textContent = 'Web Push n’est pas disponible dans ce navigateur ou sur cette adresse.';
      return;
    }
    if (!vapidPublicKey) { if (status) status.textContent = 'La clé publique VAPID doit être configurée par l’administrateur.'; return; }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { if (status) status.textContent = 'Autorisation de notification refusée.'; return; }
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(vapidPublicKey) });
      const { data: { user }, error: authError } = await window.supabaseClient.auth.getUser();
      if (authError || !user) throw new Error('Connectez-vous pour enregistrer cet appareil.');
      const { error } = await window.supabaseClient.from('call_push_subscriptions').upsert({
        user_id: user.id, endpoint: subscription.endpoint, subscription: subscription.toJSON(), updated_at: new Date().toISOString()
      }, { onConflict: 'endpoint' });
      if (error) throw error;
      if (status) status.textContent = 'Cet appareil recevra les alertes d’appel lorsque le service serveur sera configuré.';
    } catch (error) {
      console.error('Call Push subscription failed.', error);
      if (status) status.textContent = error.message || 'Impossible d’activer les notifications Push.';
    }
  }

  button?.addEventListener('click', subscribeFromUserGesture);
  window.CarnetCallPush = Object.freeze({ async notify(callId) {
    if (!window.supabaseClient || !callId) return;
    const { error } = await window.supabaseClient.functions.invoke('call-push', { body: { action: 'send', callId } });
    if (error) console.warn('Call Push could not be requested; in-app calling continues.', error);
  } });
})();
