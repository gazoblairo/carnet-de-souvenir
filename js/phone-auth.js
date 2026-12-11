(function (window, document) {
  const E164 = /^\+[1-9]\d{7,14}$/;
  const GUEST_KEY = 'carnet_guest_access';
  const MESSAGE_CACHE_USER_ID_KEY = 'carnet_message_cache_user_id';
  const screen = () => document.getElementById('phoneAuthScreen');
  const openButton = () => document.getElementById('phoneAuthOpen');
  let mode = 'login';
  let sessionRestorePromise = null;
  let sessionVerificationPending = false;
  let authInitializationPromise = null;
  let authUiInitialized = false;
  let authUiState = 'checking';
  let authUiSession = null;
  let lastAuthenticatedEventUserId = null;
  let signOutInProgress = false;
  let pendingMessageAccountTransition = false;
  let sessionStateGeneration = 0;

  function translate(key, fallback) {
    return window.I18n?.t?.(key) || fallback;
  }

  function updateAccountCard() {
    const status = document.getElementById('accountSessionStatus');
    const identifier = document.getElementById('accountIdentifier');
    const signOutButton = document.getElementById('accountSignOut');
    if (!status || !identifier || !signOutButton) return;

    const statusLabels = {
      checking: translate('account.authChecking', 'Vérification…'),
      offlineSession: translate('account.statusOffline', 'Session enregistrée · mode hors connexion'),
      authenticated: navigator.onLine === false
        ? translate('account.statusOffline', 'Session enregistrée · mode hors connexion')
        : translate('account.statusConnected', 'Compte connecté'),
      anonymous: translate('account.statusSignedOut', 'Aucun compte connecté'),
      guest: translate('account.statusGuest', 'Mode hors connexion'),
      unavailable: translate('account.statusUnavailable', 'Vérification temporairement indisponible')
    };
    status.textContent = statusLabels[authUiState] || statusLabels.unavailable;
    const user = ['authenticated', 'offlineSession'].includes(authUiState) ? authUiSession?.user : null;
    identifier.textContent = user?.phone || user?.email || (user ? 'Compte Supabase' : '—');
    signOutButton.disabled = !['authenticated', 'offlineSession'].includes(authUiState) || signOutInProgress;
  }

  function setAuthUiState(nextState, session = null) {
    authUiState = nextState;
    if (session) authUiSession = session;
    if (nextState === 'anonymous' || nextState === 'guest') authUiSession = null;

    const navButton = document.getElementById('phoneAuthNavOpen');
    const loginButton = openButton();
    const hasActiveSession = ['authenticated', 'offlineSession'].includes(nextState);
    const sessionCheckPending = ['checking', 'unavailable'].includes(nextState);
    const offline = navigator.onLine === false;
    if (loginButton) loginButton.hidden = hasActiveSession || sessionCheckPending || offline;
    if (navButton) {
      if (navButton.dataset) navButton.dataset.authState = nextState === 'unavailable' ? 'checking' : nextState;
      navButton.setAttribute('aria-busy', String(nextState === 'checking' || nextState === 'unavailable'));
      navButton.disabled = nextState === 'checking' || ['authenticated', 'offlineSession'].includes(nextState);
      navButton.hidden = hasActiveSession || offline;
      navButton.textContent = nextState === 'checking' ? translate('account.authChecking', 'Vérification…')
        : nextState === 'unavailable' ? translate('account.authRetry', 'Réessayer')
          : 'Se connecter';
    }

    updateAccountCard();
  }

  function dispatchAuthenticated(session, { force = false } = {}) {
    const userId = session?.user?.id;
    if (!userId || (!force && lastAuthenticatedEventUserId === userId)) return;
    lastAuthenticatedEventUserId = userId;
    window.dispatchEvent(new CustomEvent('carnet:supabase-authenticated', { detail: { session } }));
  }

  function hasGuestChoice() {
    try { return window.sessionStorage.getItem(GUEST_KEY) === 'true'; } catch { return false; }
  }

  function setGuestChoice(enabled) {
    try {
      if (enabled) window.sessionStorage.setItem(GUEST_KEY, 'true');
      else window.sessionStorage.removeItem(GUEST_KEY);
    } catch { /* Guest access still works for this page load. */ }
  }

  function getMessageCacheUserId() {
    try {
      const userId = window.localStorage.getItem(MESSAGE_CACHE_USER_ID_KEY);
      return typeof userId === 'string' && userId.trim() ? userId : null;
    } catch { return null; }
  }

  function clearMessageCacheUserId() {
    try { window.localStorage.removeItem(MESSAGE_CACHE_USER_ID_KEY); } catch { /* Cache identity is best-effort metadata. */ }
  }

  function invalidateMismatchedMessageCacheUserId(userId) {
    try {
      const rememberedUserId = window.localStorage.getItem(MESSAGE_CACHE_USER_ID_KEY);
      if (rememberedUserId && rememberedUserId !== userId) clearMessageCacheUserId();
    } catch { /* Do not let local metadata access affect authentication. */ }
  }

  async function rememberVerifiedMessageCacheUserId(session, alreadyVerified = false) {
    const client = window.supabaseClient;
    const expectedUserId = session?.user?.id;
    if (!navigator.onLine || !expectedUserId || !session?.access_token || !client?.auth?.getUser) return false;

    try {
      if (!alreadyVerified) {
        const { data, error } = await client.auth.getUser(session.access_token);
        if (error || data?.user?.id !== expectedUserId) return false;
      }

      // Confirm that the verified identity is still the active local session before persisting it.
      const { data: current, error: currentError } = await client.auth.getSession();
      if (currentError || current?.session?.user?.id !== expectedUserId) return false;

      window.localStorage.setItem(MESSAGE_CACHE_USER_ID_KEY, expectedUserId);
      return true;
    } catch (error) {
      console.warn('Could not verify the message-cache account identity:', error);
      return false;
    }
  }

  async function getSessionState() {
    const client = window.supabaseClient;
    if (!client?.auth) {
      return { status: 'error', error: new Error('Supabase authentication is unavailable.') };
    }
    try {
      const { data, error } = await client.auth.getSession();
      if (error) return { status: 'error', error };
      if (!data || !Object.prototype.hasOwnProperty.call(data, 'session')) {
        return { status: 'error', error: new Error('Supabase returned an invalid session response.') };
      }
      const session = data?.session;
      if (session === null) {
        clearMessageCacheUserId();
        return { status: 'absent', session: null };
      }
      if (session?.user && session.access_token) {
        invalidateMismatchedMessageCacheUserId(session.user.id);
        return { status: 'valid', session };
      }
      return { status: 'error', error: new Error('Supabase returned an incomplete session.') };
    } catch (error) {
      return { status: 'error', error };
    }
  }

  async function verifyRemoteSession(session) {
    if (navigator.onLine === false) return { status: 'offline' };
    const client = window.supabaseClient;
    if (!client?.auth?.getUser || !session?.access_token || !session?.user?.id) {
      return { status: 'error', error: new Error('A remote session verification is unavailable.') };
    }
    try {
      const { data, error } = await client.auth.getUser(session.access_token);
      if (error || data?.user?.id !== session.user.id) {
        return { status: 'error', error: error || new Error('Supabase could not confirm the session user.') };
      }
      const current = await client.auth.getSession();
      if (current.error) return { status: 'error', error: current.error };
      if (current.data?.session?.user?.id !== session.user.id
        || current.data?.session?.access_token !== session.access_token) {
        return { status: 'changed', session: current.data?.session || null };
      }
      return { status: 'valid' };
    } catch (error) {
      return { status: 'error', error };
    }
  }

  async function hasSession() {
    const result = await getSessionState();
    if (result.status !== 'valid') return false;
    return (await verifyRemoteSession(result.session)).status === 'valid';
  }

  function showSessionUnavailable(error) {
    sessionVerificationPending = true;
    screen().hidden = true;
    openButton().hidden = true;
    setAuthUiState('unavailable');
    console.warn('Session verification is temporarily unavailable; keeping the current authentication state.', error);
    if (document.documentElement?.dataset?.appStartup === 'pending') {
      const startupMessage = document.getElementById('appStartupMessage');
      if (startupMessage) startupMessage.textContent = 'Restauration des données locales…';
    } else {
      window.showToast?.('Vérification de la connexion impossible pour le moment. Réessayez lorsque le réseau sera disponible.');
    }
  }

  async function requireSession(message = 'Connectez-vous pour utiliser cette fonction en ligne.') {
    const result = await getSessionState();
    if (result.status === 'error') {
      showSessionUnavailable(result.error);
      return false;
    }
    if (result.status === 'absent') {
      setAuthUiState('anonymous');
      showError(message);
      screen().hidden = false;
      openButton().hidden = true;
      document.getElementById('phoneAuthPhone').focus();
      return false;
    }
    const verification = await verifyRemoteSession(result.session);
    if (verification.status === 'offline') {
      setAuthUiState('offlineSession', result.session);
      window.showToast?.('Mode hors connexion : cette action nécessite une connexion vérifiée.');
      return false;
    }
    if (verification.status !== 'valid') {
      showSessionUnavailable(verification.error);
      return false;
    }
    setAuthUiState('authenticated', result.session);
    const messageState = window.MessageModule?.getState?.();
    if (messageState?.userId && messageState.userId !== result.session.user.id) {
      await window.MessageModule.reset();
      await window.MessageModule.initialize();
      return false;
    }
    if (messageState?.offlineReadOnly) {
      window.showToast?.('Les messages hors ligne sont consultables uniquement. Reconnectez-vous pour effectuer cette action.');
      return false;
    }
    return true;
  }

  function openLogin() {
    if (['authenticated', 'offlineSession'].includes(authUiState)) return;
    if (authUiState === 'checking' || authUiState === 'unavailable') {
      void restoreSession();
      return;
    }
    setMode('login');
    screen().hidden = false;
    openButton().hidden = true;
    showError('');
    document.getElementById('phoneAuthPhone').focus();
  }

  window.CarnetAuth = {
    hasSession,
    requireSession,
    isGuestMode: hasGuestChoice,
    openLogin,
    getOfflineMessageCacheUserId: getMessageCacheUserId,
    initialize: () => authInitializationPromise || restoreSession(),
    getAuthUiState: () => authUiState,
    async getAccountInfo() {
      const result = await getSessionState();
      return result.status === 'valid'
        ? { status: 'authenticated', user: result.session.user }
        : { status: result.status, user: null };
    },
    async signOut() {
      if (signOutInProgress) return { ok: false, error: new Error('Sign-out is already in progress.') };
      const client = window.supabaseClient;
      if (!client?.auth?.signOut) return { ok: false, error: new Error('Supabase sign-out is unavailable.') };
      signOutInProgress = true;
      updateAccountCard();
      try {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
        return { ok: true };
      } catch (error) {
        console.error('Voluntary sign-out failed:', error);
        return { ok: false, error };
      } finally {
        signOutInProgress = false;
        updateAccountCard();
      }
    }
  };

  function setMode(next) {
    mode = next;
    const signup = mode === 'signup';
    document.getElementById('phoneLoginTab').classList.toggle('active', !signup);
    document.getElementById('phoneSignupTab').classList.toggle('active', signup);
    document.getElementById('phoneLoginTab').setAttribute('aria-selected', String(!signup));
    document.getElementById('phoneSignupTab').setAttribute('aria-selected', String(signup));
    document.getElementById('phoneAuthTitle').textContent = signup ? 'Créez votre espace à deux' : 'Votre histoire, à deux';
    document.querySelector('.phone-auth-intro').textContent = signup ? 'Inscrivez-vous avec votre numéro et choisissez un mot de passe.' : 'Connectez-vous pour retrouver votre carnet.';
    document.getElementById('phoneAuthSubmit').textContent = signup ? 'Créer mon compte' : 'Se connecter';
    document.getElementById('phoneAuthPassword').autocomplete = signup ? 'new-password' : 'current-password';
    document.getElementById('phoneAuthError').textContent = '';
  }

  function showError(message) {
    document.getElementById('phoneAuthError').textContent = message;
  }

  async function restoreSession() {
    if (sessionRestorePromise) return sessionRestorePromise;
    const requestGeneration = sessionStateGeneration;
    const restore = (async () => {
      const result = await getSessionState();
      if (requestGeneration !== sessionStateGeneration) return { status: 'superseded' };
      if (result.status === 'valid') {
        const verification = await verifyRemoteSession(result.session);
        if (requestGeneration !== sessionStateGeneration) return { status: 'superseded' };
        if (verification.status === 'error') {
          showSessionUnavailable(verification.error);
          return { status: 'error', error: verification.error };
        }
        if (verification.status === 'changed') {
          sessionVerificationPending = true;
          const error = new Error('The Supabase session changed during verification.');
          showSessionUnavailable(error);
          return { status: 'error', error };
        }
        authUiSession = result.session;
        setAuthUiState(verification.status === 'offline' ? 'offlineSession' : 'authenticated', result.session);
        setGuestChoice(false);
        screen().hidden = true;
        openButton().hidden = true;
        if (verification.status === 'offline') {
          sessionVerificationPending = true;
          return { status: 'offline', session: result.session };
        }
        void rememberVerifiedMessageCacheUserId(result.session, true);
        if (pendingMessageAccountTransition) {
          pendingMessageAccountTransition = false;
          await window.MessageModule?.initialize?.();
          if (requestGeneration !== sessionStateGeneration) return { status: 'superseded' };
        }
        if (sessionVerificationPending) {
          sessionVerificationPending = false;
          dispatchAuthenticated(result.session, { force: true });
        }
        return { status: 'valid', session: result.session };
      } else if (result.status === 'absent' && (hasGuestChoice() || !navigator.onLine)) {
        setAuthUiState('guest');
        setGuestChoice(true);
        screen().hidden = true;
        openButton().hidden = navigator.onLine === false;
        if (!navigator.onLine) window.showToast?.('Mode hors connexion : vos données locales restent accessibles.');
      } else if (result.status === 'absent') {
        setAuthUiState('anonymous');
        setGuestChoice(false);
        screen().hidden = false;
        openButton().hidden = true;
      } else {
        showSessionUnavailable(result.error);
      }
      return result;
    })();
    sessionRestorePromise = restore;
    try {
      return await restore;
    } finally {
      if (sessionRestorePromise === restore) sessionRestorePromise = null;
    }
  }

  async function restoreAfterAuthEvent(generation) {
    const activeRestore = sessionRestorePromise;
    if (activeRestore) await activeRestore;
    if (generation !== sessionStateGeneration) return { status: 'superseded' };
    return restoreSession();
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const phone = document.getElementById('phoneAuthPhone').value.trim();
    const password = document.getElementById('phoneAuthPassword').value;
    const button = document.getElementById('phoneAuthSubmit');
    showError('');
    if (!E164.test(phone)) return showError('Saisissez un numéro international valide au format E.164 (ex. +22890123456).');
    if (password.length < 8) return showError('Le mot de passe doit contenir au moins 8 caractères.');
    if (new TextEncoder().encode(password).byteLength > 1024) return showError('Le mot de passe est trop long.');
    const client = window.supabaseClient;
    if (!client?.functions?.invoke || !client?.auth?.setSession) return showError('Le service de connexion est indisponible. Réessayez plus tard.');
    setAuthUiState('checking');
    button.disabled = true;
    button.textContent = mode === 'signup' ? 'Création en cours…' : 'Connexion en cours…';
    let sessionWasCreated = false;
    try {
      const { data, error } = await client.functions.invoke('phone-auth', { body: { action: mode, phone, password } });
      if (error) {
        let serverMessage = data?.error;
        try {
          if (!serverMessage && error.context instanceof Response) serverMessage = (await error.context.clone().json())?.error;
        } catch { /* Keep the SDK error below when the response has no JSON body. */ }
        throw new Error(serverMessage || error.message || 'Le service de connexion est temporairement indisponible.');
      }
      if (data?.error) throw new Error(data.error);
      if (!data?.access_token || !data?.refresh_token) throw new Error('Le service n’a pas renvoyé une session valide. Réessayez.');
      const { error: sessionError } = await client.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
      if (sessionError) throw sessionError;
      sessionWasCreated = true;
      const { data: restored, error: restoreError } = await client.auth.getSession();
      if (restoreError) throw restoreError;
      if (!restored.session?.user || !restored.session.access_token) {
        throw new Error('Connexion reçue, mais la session n’a pas pu être restaurée. Réessayez.');
      }
      const verification = await verifyRemoteSession(restored.session);
      if (verification.status !== 'valid') {
        throw verification.error || new Error('La session doit être vérifiée en ligne avant de poursuivre.');
      }
      await rememberVerifiedMessageCacheUserId(restored.session, true);
      setGuestChoice(false);
      setAuthUiState('authenticated', restored.session);
      screen().hidden = true;
      openButton().hidden = true;
      form.reset();
    } catch (error) {
      console.error(`Phone ${mode} failed:`, error);
      if (sessionWasCreated) {
        showSessionUnavailable(error);
      } else {
        setAuthUiState('anonymous');
        screen().hidden = false;
        openButton().hidden = true;
      }
      const message = error?.message || '';
      if (/already registered/i.test(message)) showError('Ce numéro possède déjà un compte. Connectez-vous ou utilisez un autre numéro.');
      else if (/invalid phone number or password/i.test(message)) showError('Numéro ou mot de passe incorrect.');
      else if (/too many attempts/i.test(message)) showError('Trop de tentatives. Patientez avant de réessayer.');
      else if (/E\.164/i.test(message)) showError('Le numéro doit être au format international E.164 (ex. +22890123456).');
      else if (/at least 8 characters/i.test(message)) showError('Le mot de passe doit contenir au moins 8 caractères.');
      else showError(message || 'Une erreur est survenue. Vérifiez votre connexion puis réessayez.');
    } finally {
      button.disabled = false;
      button.textContent = mode === 'signup' ? 'Créer mon compte' : 'Se connecter';
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (authUiInitialized) return;
    authUiInitialized = true;
    setAuthUiState('checking');
    document.getElementById('phoneLoginTab').addEventListener('click', () => setMode('login'));
    document.getElementById('phoneSignupTab').addEventListener('click', () => setMode('signup'));
    document.getElementById('phoneAuthForm').addEventListener('submit', submit);
    document.getElementById('phoneAuthNavOpen').addEventListener('click', openLogin);
    document.getElementById('phoneAuthOffline').addEventListener('click', () => {
      setGuestChoice(true);
      setAuthUiState('guest');
      screen().hidden = true;
      openButton().hidden = navigator.onLine === false;
    });
    openButton().addEventListener('click', () => {
      if (['authenticated', 'offlineSession'].includes(authUiState)) return;
      screen().hidden = false;
      openButton().hidden = true;
      showError('Connectez-vous pour utiliser cette fonction en ligne. Vos données locales restent disponibles.');
      document.getElementById('phoneAuthPhone').focus();
    });
    document.getElementById('accountSignOut')?.addEventListener('click', async () => {
      if (!['authenticated', 'offlineSession'].includes(authUiState)
        || !window.confirm(translate('account.signOutConfirm', 'Voulez-vous vraiment vous déconnecter de ce compte sur cet appareil ?'))) return;
      const result = await window.CarnetAuth.signOut();
      const status = document.getElementById('accountActionStatus');
      if (status) status.textContent = result.ok
        ? translate('account.signOutSuccess', 'Déconnexion confirmée.')
        : translate('account.signOutFailed', 'La déconnexion a échoué. Votre session reste active.');
    });
    window.supabaseClient?.auth?.onAuthStateChange((event, session) => {
      if (session?.user?.id && session.access_token
        && ['SIGNED_IN', 'TOKEN_REFRESHED', 'INITIAL_SESSION'].includes(event)) {
        const generation = ++sessionStateGeneration;
        sessionVerificationPending = sessionVerificationPending
          || ['SIGNED_IN', 'INITIAL_SESSION'].includes(event)
          || ['unavailable', 'offlineSession'].includes(authUiState);
        authUiSession = session;
        setAuthUiState(navigator.onLine === false ? 'offlineSession' : 'checking', session);
        invalidateMismatchedMessageCacheUserId(session.user?.id);
        setGuestChoice(false);
        screen().hidden = true;
        openButton().hidden = true;
        const currentUserId = window.MessageModule?.getState?.().userId;
        if (currentUserId && currentUserId !== session.user?.id) {
          pendingMessageAccountTransition = true;
          void Promise.resolve(window.MessageModule.reset())
            .then(() => restoreAfterAuthEvent(generation));
        } else {
          void restoreAfterAuthEvent(generation);
        }
      } else if (event === 'SIGNED_OUT') {
        sessionStateGeneration += 1;
        sessionVerificationPending = false;
        lastAuthenticatedEventUserId = null;
        authUiSession = null;
        clearMessageCacheUserId();
        window.MessageModule?.reset?.();
        setAuthUiState('anonymous');
        screen().hidden = true;
        openButton().hidden = false;
      }
    });
    window.addEventListener('offline', () => setAuthUiState(authUiState, authUiSession));
    window.addEventListener('online', async () => {
      setAuthUiState(authUiState, authUiSession);
      await restoreSession();
    });
    authInitializationPromise = restoreSession();
    window.addEventListener('carnet:languagechange', updateAccountCard);
  });
})(window, document);
