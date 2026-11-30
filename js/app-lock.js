(function (window, document) {
  const LEGACY_STORAGE_KEY = 'carnet_app_lock';
  let storageKey = LEGACY_STORAGE_KEY;
  let policyKey = 'carnet_app_lock_policy';
  let lastUnlockKey = 'carnet_app_last_unlock';
  let securityKey = 'carnet_app_lock_security';
  const TIMEOUTS = { '30s': 30000, '1m': 60000, '5m': 300000 };
  const PBKDF2_ITERATIONS = 310000;
  let screen;
  const root = document.documentElement;
  let record = null;
  let enteredPin = '';
  let pendingPin = '';
  let mode = '';
  let isLocked = false;
  let isProcessing = false;
  let lockTimer = null;
  let inactivityTimer = null;
  let lastActivity = Date.now();
  let pendingRegistration = null;
  let pendingAuthentication = null;
  const pendingRemovals = new Map();
  let webAuthnClient = null;

  function readSecurity() {
    try {
      const stored = JSON.parse(window.localStorage.getItem(securityKey) || 'null');
      const method = stored?.method;
      if (['pin', 'biometric', 'both', 'none'].includes(method)) return { method };
    } catch { /* Use the legacy PIN setting below. */ }
    return { method: record?.enabled ? 'pin' : 'none' };
  }

  function saveSecurity(method) {
    window.localStorage.setItem(securityKey, JSON.stringify({ method }));
  }

  function fromBase64Url(value) {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4);
    const binary = window.atob(normalized);
    return Uint8Array.from(binary, character => character.charCodeAt(0));
  }

  function toBase64Url(value) {
    const bytes = new Uint8Array(value);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function serializeCredential(credential, ceremony) {
    const response = credential.response;
    const body = {
      id: credential.id,
      rawId: toBase64Url(credential.rawId),
      type: credential.type,
      authenticatorAttachment: credential.authenticatorAttachment,
      clientExtensionResults: credential.getClientExtensionResults(),
      response: { clientDataJSON: toBase64Url(response.clientDataJSON) }
    };
    if (ceremony === 'registration') {
      body.response.attestationObject = toBase64Url(response.attestationObject);
      body.response.transports = response.getTransports?.() || [];
    } else {
      body.response.authenticatorData = toBase64Url(response.authenticatorData);
      body.response.signature = toBase64Url(response.signature);
      body.response.userHandle = response.userHandle ? toBase64Url(response.userHandle) : null;
    }
    return body;
  }

  function browserCreationOptions(options) {
    return {
      ...options,
      challenge: fromBase64Url(options.challenge),
      user: { ...options.user, id: fromBase64Url(options.user.id) },
      excludeCredentials: (options.excludeCredentials || []).map(item => ({ ...item, id: fromBase64Url(item.id) }))
    };
  }

  function browserRequestOptions(options) {
    return {
      ...options,
      challenge: fromBase64Url(options.challenge),
      allowCredentials: (options.allowCredentials || []).map(item => ({ ...item, id: fromBase64Url(item.id) }))
    };
  }

  async function authClient() {
    if (!webAuthnClient) {
      const config = window.carnetSupabaseConfig;
      if (!window.supabase?.createClient || !config?.url || !config?.publishableKey) {
        throw new Error(t('privacy.authUnavailable'));
      }
      // Keep this anonymous security identity separate from the app's existing Supabase session/RLS role.
      webAuthnClient = window.supabase.createClient(config.url, config.publishableKey, {
        auth: { storageKey: 'carnet_webauthn_auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
      });
    }
    const client = webAuthnClient;
    let { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (!data.session) {
      const signedIn = await client.auth.signInAnonymously();
      if (signedIn.error || !signedIn.data.session) throw signedIn.error || new Error(t('privacy.authUnavailable'));
      data = signedIn.data;
    }
    const verified = await client.auth.getUser(data.session.access_token);
    if (verified.error || !verified.data.user) throw verified.error || new Error(t('privacy.authUnavailable'));
    return client;
  }

  async function invokeWebAuthn(action, payload = {}) {
    const client = await authClient();
    const { data, error } = await client.functions.invoke('webauthn', { body: { action, ...payload } });
    if (error) throw new Error(data?.error || error.message || t('privacy.authUnavailable'));
    if (data?.error) throw new Error(data.error);
    return data;
  }

  async function checkPlatformAuthenticator() {
    if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials?.create || !navigator.credentials?.get) {
      throw new Error(t('privacy.webAuthnUnsupported'));
    }
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
      || !await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()) {
      throw new Error(t('privacy.webAuthnUnsupported'));
    }
  }

  function readPolicy() {
    try {
      const value = JSON.parse(window.localStorage.getItem(policyKey) || '{}');
      return { timeout: ['open', 'leave', ...Object.keys(TIMEOUTS)].includes(value.timeout) ? value.timeout : 'open' };
    } catch { return { timeout: 'open' }; }
  }

  function savePolicy(partial) {
    const policy = { ...readPolicy(), ...partial };
    window.localStorage.setItem(policyKey, JSON.stringify(policy));
    return policy;
  }

  function timeoutDuration() { return TIMEOUTS[readPolicy().timeout] || 0; }

  function lockNow() {
    if (!record?.enabled || isLocked || mode) return;
    isLocked = true;
    showScreen('unlock');
  }

  function checkInactivity() {
    const duration = timeoutDuration();
    if (duration && Date.now() - lastActivity >= duration) lockNow();
  }

  function scheduleInactivityLock() {
    window.clearTimeout(inactivityTimer);
    const duration = timeoutDuration();
    if (duration && record?.enabled && !isLocked) {
      inactivityTimer = window.setTimeout(checkInactivity, Math.max(0, duration - (Date.now() - lastActivity)));
    }
  }

  function t(key) {
    return window.I18n?.t(key) || key;
  }

  function readRecord() {
    const raw = window.localStorage.getItem(storageKey) || window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.enabled !== true) return null;
    if (![4, 6].includes(parsed.pinLength)
      || !/^[a-f\d]{32}$/.test(parsed.salt)
      || !/^[a-f\d]{64}$/.test(parsed.hash)
      || !Number.isSafeInteger(parsed.failedAttempts)
      || parsed.failedAttempts < 0
      || !Number.isFinite(parsed.lockedUntil)) {
      throw new Error('Stored PIN configuration is invalid.');
    }
    if (storageKey !== LEGACY_STORAGE_KEY && !window.localStorage.getItem(storageKey)) {
      window.localStorage.setItem(storageKey, JSON.stringify(parsed));
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    return parsed;
  }

  function saveRecord(nextRecord) {
    window.localStorage.setItem(storageKey, JSON.stringify(nextRecord));
    record = nextRecord;
  }

  function encodeHex(bytes) {
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function hashPin(pin, salt) {
    const key = await window.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(pin),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const bits = await window.crypto.subtle.deriveBits({
      name: 'PBKDF2',
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    }, key, 256);
    return encodeHex(new Uint8Array(bits));
  }

  function equalHashes(left, right) {
    if (left.length !== right.length) return false;
    let difference = 0;
    for (let index = 0; index < left.length; index += 1) {
      difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
    }
    return difference === 0;
  }

  function setError(message) {
    document.getElementById('appLockError').textContent = message || '';
  }

  function setBiometricStatus(message) {
    const status = document.getElementById('appLockBiometricStatus');
    if (status) status.textContent = message || t('privacy.biometricHelp');
  }

  async function prepareRegistration(method) {
    try {
      if (!record?.enabled) throw new Error(t('privacy.pinRequired'));
      await checkPlatformAuthenticator();
      setBiometricStatus(t('privacy.biometricPreparing'));
      const result = await invokeWebAuthn('registration-options');
      pendingRegistration = { ...result, method };
      const button = document.getElementById('appLockBiometricEnroll');
      button.hidden = false;
      setBiometricStatus(t('privacy.biometricReady'));
    } catch (error) {
      pendingRegistration = null;
      document.getElementById('appLockBiometricEnroll').hidden = true;
      refreshSettings();
      setBiometricStatus(error.message || t('privacy.authUnavailable'));
    }
  }

  async function chooseBiometricMethod(method) {
    if (!record?.enabled) {
      refreshSettings();
      window.showToast?.(t('privacy.pinRequired'));
      return;
    }
    try {
      const { credentials } = await invokeWebAuthn('credential-list');
      if (credentials.length) {
        saveSecurity(method);
        refreshSettings();
        setBiometricStatus(t('privacy.biometricReady'));
        await loadCredentials();
        return;
      }
    } catch (error) {
      setBiometricStatus(error.message || t('privacy.authUnavailable'));
      refreshSettings();
      return;
    }
    await prepareRegistration(method);
  }

  async function completeRegistration() {
    if (!pendingRegistration) return;
    const pending = pendingRegistration;
    const button = document.getElementById('appLockBiometricEnroll');
    button.disabled = true;
    try {
      const credential = await navigator.credentials.create({ publicKey: browserCreationOptions(pending.options) });
      if (!credential) throw new Error(t('privacy.registrationCancelled'));
      await invokeWebAuthn('registration-verify', {
        challengeId: pending.challengeId,
        credential: serializeCredential(credential, 'registration'),
        deviceName: deviceDisplayName()
      });
      saveSecurity(pending.method);
      pendingRegistration = null;
      button.hidden = true;
      refreshSettings();
      setBiometricStatus(t('privacy.registerSuccess'));
      window.showToast?.(t('privacy.registerSuccess'));
      await loadCredentials();
    } catch (error) {
      pendingRegistration = null;
      button.hidden = true;
      refreshSettings();
      setBiometricStatus(error.message || t('privacy.registrationFailed'));
    } finally {
      button.disabled = false;
    }
  }

  async function prepareAuthentication() {
    const button = document.getElementById('appLockBiometric');
    if (!button || mode !== 'unlock' || !['biometric', 'both'].includes(readSecurity().method)) return;
    button.hidden = false;
    button.disabled = true;
    try {
      await checkPlatformAuthenticator();
      const result = await invokeWebAuthn('authentication-options');
      pendingAuthentication = result;
      button.disabled = false;
    } catch (error) {
      pendingAuthentication = null;
      button.disabled = false;
      document.getElementById('appLockPinFallback').hidden = !record?.enabled;
      setError(error.message || t('privacy.authUnavailable'));
    }
  }

  async function authenticateWithPlatform() {
    try {
      if (!pendingAuthentication) {
        await prepareAuthentication();
        if (!pendingAuthentication) return;
        setError(t('privacy.biometricReady'));
        return;
      }
      const pending = pendingAuthentication;
      document.getElementById('appLockBiometric').disabled = true;
      const credential = await navigator.credentials.get({ publicKey: browserRequestOptions(pending.options) });
      if (!credential) throw new Error(t('privacy.authenticationFailed'));
      await invokeWebAuthn('authentication-verify', {
        challengeId: pending.challengeId,
        credential: serializeCredential(credential, 'authentication')
      });
      pendingAuthentication = null;
      hideScreen();
    } catch (error) {
      pendingAuthentication = null;
      document.getElementById('appLockPinFallback').hidden = !record?.enabled;
      setError(error.message || t('privacy.authenticationFailed'));
    } finally {
      const button = document.getElementById('appLockBiometric');
      if (button) button.disabled = false;
    }
  }

  function deviceDisplayName() {
    const platform = navigator.userAgentData?.platform || navigator.platform || 'Appareil';
    const known = ['Android', 'iPhone', 'iPad', 'Mac', 'Win', 'Linux'].find(value => platform.includes(value));
    return known ? `Notre Carnet · ${known}` : 'Notre Carnet · Appareil';
  }

  async function loadCredentials() {
    const host = document.getElementById('appLockCredentials');
    if (!host) return;
    host.replaceChildren();
    try {
      const { credentials } = await invokeWebAuthn('credential-list');
      if (!credentials.length) {
        host.textContent = t('privacy.credentialsEmpty');
        return credentials;
      }
      credentials.forEach(credential => {
        const row = document.createElement('div');
        row.className = 'app-lock-credential';
        const label = document.createElement('span');
        label.textContent = credential.device_name;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn-secondary';
        remove.textContent = t(pendingRemovals.has(credential.credential_id) ? 'privacy.credentialRemoveConfirm' : 'privacy.credentialRemove');
        remove.addEventListener('click', () => removeCredential(credential.credential_id, remove));
        row.append(label, remove);
        host.append(row);
      });
      return credentials;
    } catch (error) {
      host.textContent = error.message || t('privacy.authUnavailable');
      return null;
    }
  }

  async function removeCredential(credentialId, button) {
    try {
      let pending = pendingRemovals.get(credentialId);
      if (!pending) {
        const result = await invokeWebAuthn('authentication-options', { credentialId });
        pending = { ...result, credentialId };
        pendingRemovals.set(credentialId, pending);
        button.textContent = t('privacy.credentialRemoveConfirm');
        return;
      }
      button.disabled = true;
      const credential = await navigator.credentials.get({ publicKey: browserRequestOptions(pending.options) });
      if (!credential) throw new Error(t('privacy.authenticationFailed'));
      await invokeWebAuthn('credential-remove', {
        challengeId: pending.challengeId,
        credentialId,
        credential: serializeCredential(credential, 'authentication')
      });
      pendingRemovals.delete(credentialId);
      const credentials = await loadCredentials();
      if (credentials?.length === 0 && ['biometric', 'both'].includes(readSecurity().method)) {
        saveSecurity('pin');
        refreshSettings();
      }
    } catch (error) {
      pendingRemovals.delete(credentialId);
      button.textContent = t('privacy.credentialRemove');
      setBiometricStatus(error.message || t('privacy.authenticationFailed'));
    } finally {
      button.disabled = false;
    }
  }

  function renderPin() {
    const length = mode.startsWith('unlock') || mode === 'verify-change' || mode === 'verify-disable'
      ? Number(record?.pinLength) || 4
      : Number(document.getElementById('appLockPinLength').value) || 4;
    const dots = document.getElementById('appLockDots');
    dots.replaceChildren(...Array.from({ length }, (_, index) => {
      const dot = document.createElement('span');
      dot.className = `app-lock-dot${index < enteredPin.length ? ' is-filled' : ''}`;
      dot.setAttribute('aria-hidden', 'true');
      return dot;
    }));
    return length;
  }

  function renderPrompt() {
    const keys = {
      unlock: 'lock.promptUnlock',
      setup: 'lock.promptCreate',
      confirm: 'lock.promptConfirm',
      'verify-change': 'lock.promptCurrent',
      'verify-disable': 'lock.promptCurrent'
    };
    document.getElementById('appLockPrompt').textContent = t(keys[mode] || 'lock.promptUnlock');
    document.getElementById('appLockCancel').hidden = isLocked;
    renderPin();
  }

  function refreshSettings() {
    const enabled = !!record?.enabled;
    const method = readSecurity().method;
    document.getElementById('appLockEnabled').checked = enabled;
    document.getElementById('appLockPinLength').value = String(record?.pinLength || 4);
    document.getElementById('appLockConfigure').textContent = t(enabled ? 'privacy.changePin' : 'privacy.configurePin');
    document.querySelectorAll('input[name="appLockMethod"]').forEach(input => { input.checked = input.value === method; });
    const timeout = document.getElementById('appLockTimeout');
    if (timeout) timeout.value = readPolicy().timeout;
  }

  function showScreen(nextMode) {
    mode = nextMode;
    enteredPin = '';
    document.querySelectorAll('#appLockKeypad button').forEach(button => { button.disabled = false; });
    screen.hidden = false;
    screen.classList.toggle('is-locked', isLocked);
    root.dataset.appLockDialog = 'open';
    document.getElementById('app').inert = true;
    setError('');
    renderPrompt();
    renderUnlockControls();
    const keypad = document.getElementById('appLockKeypad');
    if (!keypad.hidden) keypad.querySelector('[data-pin-digit]')?.focus();
    else document.getElementById('appLockBiometric')?.focus();
  }

  function renderUnlockControls() {
    const biometricMode = mode === 'unlock' && ['biometric', 'both'].includes(readSecurity().method);
    const biometricButton = document.getElementById('appLockBiometric');
    const pinFallback = document.getElementById('appLockPinFallback');
    const keypad = document.getElementById('appLockKeypad');
    biometricButton.hidden = !biometricMode;
    pinFallback.hidden = !biometricMode || !record?.enabled || readSecurity().method !== 'both';
    keypad.hidden = biometricMode;
    if (biometricMode) prepareAuthentication();
  }

  function hideScreen() {
    window.clearInterval(lockTimer);
    lockTimer = null;
    mode = '';
    enteredPin = '';
    pendingPin = '';
    isLocked = false;
    document.querySelectorAll('#appLockKeypad button').forEach(button => { button.disabled = false; });
    screen.hidden = true;
    delete root.dataset.appLockDialog;
    delete root.dataset.appLockBoot;
    document.getElementById('app').inert = false;
    if (record?.enabled) {
      lastActivity = Date.now();
      window.localStorage.setItem(lastUnlockKey, String(lastActivity));
      scheduleInactivityLock();
    }
    pendingAuthentication = null;
    refreshSettings();
  }

  function cancelFlow() {
    if (isLocked) return;
    hideScreen();
  }

  function rateLimitMessage() {
    const seconds = Math.max(1, Math.ceil((record.lockedUntil - Date.now()) / 1000));
    return t('lock.wait').replace('{seconds}', String(seconds));
  }

  function startRateLimitTimer() {
    window.clearInterval(lockTimer);
    const update = () => {
      if (!record?.lockedUntil || record.lockedUntil <= Date.now()) {
        window.clearInterval(lockTimer);
        lockTimer = null;
        if (record) {
          record.lockedUntil = 0;
          saveRecord(record);
        }
        setError('');
        document.querySelectorAll('#appLockKeypad button').forEach(button => { button.disabled = false; });
        return;
      }
      setError(rateLimitMessage());
    };
    document.querySelectorAll('#appLockKeypad button').forEach(button => { button.disabled = true; });
    update();
    lockTimer = window.setInterval(update, 1000);
  }

  async function saveNewPin(pin) {
    const salt = window.crypto.getRandomValues(new Uint8Array(16));
    const hash = await hashPin(pin, salt);
    saveRecord({
      enabled: true,
      pinLength: pin.length,
      salt: encodeHex(salt),
      hash,
      failedAttempts: 0,
      lockedUntil: 0
    });
    if (readSecurity().method === 'none') saveSecurity('pin');
    refreshSettings();
    hideScreen();
  }

  async function verifyCurrentPin(pin) {
    const lockedUntil = Number(record?.lockedUntil) || 0;
    if (lockedUntil > Date.now()) {
      setError(rateLimitMessage());
      startRateLimitTimer();
      return false;
    }

    const actualHash = await hashPin(pin, Uint8Array.from(
      record.salt.match(/.{2}/g).map(value => parseInt(value, 16))
    ));
    if (equalHashes(actualHash, record.hash)) {
      record.failedAttempts = 0;
      record.lockedUntil = 0;
      saveRecord(record);
      return true;
    }

    record.failedAttempts = (Number(record.failedAttempts) || 0) + 1;
    if (record.failedAttempts >= 5) {
      const delay = Math.min(300000, 30000 * (2 ** (record.failedAttempts - 5)));
      record.lockedUntil = Date.now() + delay;
      saveRecord(record);
      startRateLimitTimer();
    } else {
      saveRecord(record);
      setError(t('lock.wrong'));
    }
    return false;
  }

  async function submitPin(pin) {
    if (mode === 'unlock') {
      if (!await verifyCurrentPin(pin)) {
        enteredPin = '';
        renderPin();
        return;
      }
      hideScreen();
      return;
    }

    if (mode === 'verify-change' || mode === 'verify-disable') {
      if (!await verifyCurrentPin(pin)) {
        enteredPin = '';
        renderPin();
        return;
      }
      if (mode === 'verify-disable') {
        window.localStorage.removeItem(storageKey);
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
        record = null;
        saveSecurity('none');
        refreshSettings();
        hideScreen();
        return;
      }
      showScreen('setup');
      return;
    }

    if (mode === 'setup') {
      pendingPin = pin;
      showScreen('confirm');
      return;
    }

    if (mode === 'confirm') {
      if (pin !== pendingPin) {
        pendingPin = '';
        showScreen('setup');
        setError(t('lock.mismatch'));
        return;
      }
      await saveNewPin(pin);
    }
  }

  function appendDigit(digit) {
    if (isProcessing) return;
    if (mode === 'unlock' && record?.lockedUntil > Date.now()) return;
    setError('');
    const length = renderPin();
    if (enteredPin.length >= length) return;
    enteredPin += digit;
    renderPin();
    if (enteredPin.length === length) {
      const pin = enteredPin;
      enteredPin = '';
      isProcessing = true;
      document.querySelectorAll('#appLockKeypad button').forEach(button => { button.disabled = true; });
      submitPin(pin).catch(error => {
        console.error('Échec de la vérification du code PIN.', error);
        setError(t('lock.storageError'));
        renderPin();
      }).finally(() => {
        isProcessing = false;
        if (!screen.hidden && (!record?.lockedUntil || record.lockedUntil <= Date.now())) {
          document.querySelectorAll('#appLockKeypad button').forEach(button => { button.disabled = false; });
        }
      });
    }
  }

  function init() {
    screen = document.getElementById('appLockScreen');
    const enabledToggle = document.getElementById('appLockEnabled');
    const lengthSelect = document.getElementById('appLockPinLength');
    const configureButton = document.getElementById('appLockConfigure');
    const timeoutSelect = document.getElementById('appLockTimeout');

    try {
      const pairing = JSON.parse(window.localStorage.getItem('carnet_pairing_state') || 'null');
      if (pairing?.myCode) {
        const suffix = `:${String(pairing.myCode).toUpperCase()}`;
        storageKey = `${LEGACY_STORAGE_KEY}${suffix}`;
        policyKey = `carnet_app_lock_policy${suffix}`;
        lastUnlockKey = `carnet_app_last_unlock${suffix}`;
        securityKey = `carnet_app_lock_security${suffix}`;
        if (!window.localStorage.getItem(policyKey) && window.localStorage.getItem('carnet_app_lock_policy')) {
          window.localStorage.setItem(policyKey, window.localStorage.getItem('carnet_app_lock_policy'));
          window.localStorage.removeItem('carnet_app_lock_policy');
        }
        if (!window.localStorage.getItem(lastUnlockKey) && window.localStorage.getItem('carnet_app_last_unlock')) {
          window.localStorage.setItem(lastUnlockKey, window.localStorage.getItem('carnet_app_last_unlock'));
          window.localStorage.removeItem('carnet_app_last_unlock');
        }
      }
    } catch { /* Keep the legacy local-only key if pairing state is unavailable. */ }

    try {
      record = readRecord();
    } catch (error) {
      console.error('Impossible de lire la configuration du verrouillage.', error);
      setError(t('lock.storageError'));
    }
    refreshSettings();
    if (timeoutSelect) timeoutSelect.addEventListener('change', () => {
      savePolicy({ timeout: timeoutSelect.value });
      lastActivity = Date.now();
      scheduleInactivityLock();
    });

    document.querySelectorAll('input[name="appLockMethod"]').forEach(input => input.addEventListener('change', () => {
      if (input.value === 'pin') {
        pendingRegistration = null;
        document.getElementById('appLockBiometricEnroll').hidden = true;
        if (!record?.enabled) {
          if (!window.isSecureContext || !window.crypto?.subtle) { refreshSettings(); window.showToast?.(t('lock.unsupported')); return; }
          showScreen('setup');
        } else {
          saveSecurity('pin');
          refreshSettings();
        }
      } else if (input.value === 'none') {
        pendingRegistration = null;
        if (record?.enabled) {
          refreshSettings();
          showScreen('verify-disable');
        } else {
          saveSecurity('none');
          refreshSettings();
        }
      } else if (input.value === 'biometric' || input.value === 'both') {
        chooseBiometricMethod(input.value);
      }
    }));

    document.getElementById('appLockBiometricEnroll').addEventListener('click', completeRegistration);
    document.getElementById('appLockCredentialRefresh').addEventListener('click', loadCredentials);
    document.getElementById('appLockBiometric').addEventListener('click', authenticateWithPlatform);
    document.getElementById('appLockPinFallback').addEventListener('click', () => {
      pendingAuthentication = null;
      document.getElementById('appLockBiometric').hidden = true;
      document.getElementById('appLockPinFallback').hidden = true;
      document.getElementById('appLockKeypad').hidden = false;
      document.getElementById('appLockPrompt').textContent = t('lock.promptUnlock');
      document.querySelector('#appLockKeypad [data-pin-digit]')?.focus();
    });

    if (root.dataset.appLockBoot === 'locked') {
      isLocked = true;
      if (!record) {
        showScreen('unlock');
        setError(t('lock.storageError'));
      } else {
        showScreen('unlock');
        if (record.lockedUntil > Date.now()) startRateLimitTimer();
      }
    }

    enabledToggle.addEventListener('change', () => {
      if (enabledToggle.checked) {
        enabledToggle.checked = false;
        if (!window.isSecureContext || !window.crypto?.subtle) {
          window.showToast?.(t('lock.unsupported'));
          return;
        }
        showScreen('setup');
      } else if (record?.enabled) {
        enabledToggle.checked = true;
        showScreen('verify-disable');
      }
    });

    configureButton.addEventListener('click', () => {
      if (!window.isSecureContext || !window.crypto?.subtle) {
        window.showToast?.(t('lock.unsupported'));
        return;
      }
      showScreen(record?.enabled ? 'verify-change' : 'setup');
    });

    lengthSelect.addEventListener('change', () => {
      document.getElementById('appLockPinLength').value = lengthSelect.value;
    });

    document.getElementById('appLockKeypad').addEventListener('click', event => {
      const digitButton = event.target.closest('[data-pin-digit]');
      if (digitButton) appendDigit(digitButton.dataset.pinDigit);
    });
    document.getElementById('appLockBackspace').addEventListener('click', () => {
      if (isProcessing) return;
      enteredPin = enteredPin.slice(0, -1);
      setError('');
      renderPin();
    });
    document.getElementById('appLockCancel').addEventListener('click', cancelFlow);
    screen.addEventListener('keydown', event => {
      if (/^\d$/.test(event.key)) appendDigit(event.key);
      else if (event.key === 'Backspace' && !isProcessing) {
        enteredPin = enteredPin.slice(0, -1);
        renderPin();
      } else if (event.key === 'Escape') cancelFlow();
    });

    document.addEventListener('visibilitychange', () => {
      const policy = readPolicy();
      if (document.visibilityState === 'hidden') {
        if (policy.timeout === 'leave') lockNow();
        return;
      }
      checkInactivity();
      scheduleInactivityLock();
    });
    ['pointerdown', 'keydown', 'touchstart', 'click'].forEach(type => document.addEventListener(type, () => {
      if (isLocked || !record?.enabled) return;
      lastActivity = Date.now();
      scheduleInactivityLock();
    }, { passive: true, capture: true }));
    window.addEventListener('pagehide', () => {
      if (record?.enabled && readPolicy().timeout === 'leave') lockNow();
    });
    window.addEventListener('carnet:languagechange', renderPrompt);
    root.dataset.appLockReady = 'true';
    if (record?.enabled && root.dataset.appLockBoot !== 'locked') {
      lastActivity = Date.now();
      window.localStorage.setItem(lastUnlockKey, String(lastActivity));
      scheduleInactivityLock();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window, document);
