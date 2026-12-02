(function (window, document) {
  const E164 = /^\+[1-9]\d{7,14}$/;
  const GUEST_KEY = 'carnet_guest_access';
  const screen = () => document.getElementById('phoneAuthScreen');
  const openButton = () => document.getElementById('phoneAuthOpen');
  let mode = 'login';

  function hasGuestChoice() {
    try { return window.sessionStorage.getItem(GUEST_KEY) === 'true'; } catch { return false; }
  }

  function setGuestChoice(enabled) {
    try {
      if (enabled) window.sessionStorage.setItem(GUEST_KEY, 'true');
      else window.sessionStorage.removeItem(GUEST_KEY);
    } catch { /* Guest access still works for this page load. */ }
  }

  async function hasSession() {
    const client = window.supabaseClient;
    if (!client?.auth) return false;
    try {
      const { data, error } = await client.auth.getSession();
      return !error && !!data.session?.user;
    } catch { return false; }
  }

  async function requireSession(message = 'Connectez-vous pour utiliser cette fonction en ligne.') {
    if (await hasSession()) return true;
    showError(message);
    screen().hidden = false;
    openButton().hidden = true;
    document.getElementById('phoneAuthPhone').focus();
    return false;
  }

  function openLogin() {
    setMode('login');
    screen().hidden = false;
    openButton().hidden = true;
    showError('');
    document.getElementById('phoneAuthPhone').focus();
  }

  window.CarnetAuth = { hasSession, requireSession, isGuestMode: hasGuestChoice, openLogin };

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
    const client = window.supabaseClient;
    if (!client?.auth) {
      setGuestChoice(true);
      screen().hidden = true;
      openButton().hidden = false;
      window.showToast?.('Supabase est indisponible. Le carnet local reste accessible hors connexion.');
      return;
    }
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (data.session) {
        setGuestChoice(false);
        screen().hidden = true;
        openButton().hidden = true;
      } else if (hasGuestChoice() || !navigator.onLine) {
        setGuestChoice(true);
        screen().hidden = true;
        openButton().hidden = false;
        if (!navigator.onLine) window.showToast?.('Mode hors connexion : vos données locales restent accessibles.');
      }
    } catch (error) {
      console.error('Session restore failed:', error);
      setGuestChoice(true);
      screen().hidden = true;
      openButton().hidden = false;
      window.showToast?.('Connexion à Supabase impossible. Le carnet local reste accessible hors connexion.');
    }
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
    button.disabled = true;
    button.textContent = mode === 'signup' ? 'Création en cours…' : 'Connexion en cours…';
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
      const { data: restored, error: restoreError } = await client.auth.getSession();
      if (restoreError) throw restoreError;
      if (!restored.session?.user || !restored.session.access_token) {
        throw new Error('Connexion reçue, mais la session n’a pas pu être restaurée. Réessayez.');
      }
      setGuestChoice(false);
      screen().hidden = true;
      openButton().hidden = true;
      form.reset();
    } catch (error) {
      console.error(`Phone ${mode} failed:`, error);
      screen().hidden = false;
      openButton().hidden = true;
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
    document.getElementById('phoneLoginTab').addEventListener('click', () => setMode('login'));
    document.getElementById('phoneSignupTab').addEventListener('click', () => setMode('signup'));
    document.getElementById('phoneAuthForm').addEventListener('submit', submit);
    document.getElementById('phoneAuthNavOpen').addEventListener('click', openLogin);
    document.getElementById('phoneAuthOffline').addEventListener('click', () => {
      setGuestChoice(true);
      screen().hidden = true;
      openButton().hidden = false;
    });
    openButton().addEventListener('click', () => {
      screen().hidden = false;
      openButton().hidden = true;
      showError('Connectez-vous pour utiliser cette fonction en ligne. Vos données locales restent disponibles.');
      document.getElementById('phoneAuthPhone').focus();
    });
    window.supabaseClient?.auth?.onAuthStateChange((event, session) => {
      if (session && ['SIGNED_IN', 'TOKEN_REFRESHED', 'INITIAL_SESSION'].includes(event)) {
        setGuestChoice(false);
        screen().hidden = true;
        openButton().hidden = true;
        if (['SIGNED_IN', 'INITIAL_SESSION'].includes(event)) {
          window.dispatchEvent(new CustomEvent('carnet:supabase-authenticated', { detail: { session } }));
        }
        if (event === 'SIGNED_IN') window.MessageModule?.initialize?.();
      } else if (event === 'SIGNED_OUT') {
        window.MessageModule?.reset?.();
        openButton().hidden = false;
      }
    });
    restoreSession();
  });
})(window, document);
