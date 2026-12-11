const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const projectRoot = path.resolve(__dirname, '..');
const phoneAuthSource = fs.readFileSync(path.join(projectRoot, 'js/phone-auth.js'), 'utf8');
const htmlSource = fs.readFileSync(path.join(projectRoot, 'index.html'), 'utf8');
const cssSource = fs.readFileSync(path.join(projectRoot, 'css/style.css'), 'utf8');
const scriptSource = fs.readFileSync(path.join(projectRoot, 'js/script.js'), 'utf8');
const cacheUserIdKey = 'carnet_message_cache_user_id';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function makeSession(userId) {
  return {
    user: { id: userId, phone: `+228${userId === 'user-a' ? '90000001' : '90000002'}` },
    access_token: `access-${userId}`,
    refresh_token: `refresh-${userId}`
  };
}

function makeHarness({ session = null, online = true, getSessionError = null, firstGetSession = null,
  pointer = null, confirm = true } = {}) {
  const elements = new Map();
  const documentCallbacks = [];
  const windowListeners = new Map();
  const emittedEvents = [];
  const localValues = new Map(pointer ? [[cacheUserIdKey, pointer]] : []);
  let currentSession = session;
  let activeGetSessionError = getSessionError;
  let firstDeferredSession = firstGetSession;
  let authStateCallback = null;
  let signOutCalls = 0;
  let resetCalls = 0;
  let messageInitializeCalls = 0;

  function element(id) {
    if (!elements.has(id)) {
      const listeners = new Map();
      elements.set(id, {
        id,
        hidden: id === 'phoneAuthScreen' || id === 'phoneAuthOpen',
        value: '',
        textContent: '',
        disabled: false,
        dataset: {},
        attributes: {},
        listeners,
        classList: { toggle() {} },
        addEventListener(type, callback) {
          const callbacks = listeners.get(type) || [];
          callbacks.push(callback);
          listeners.set(type, callbacks);
        },
        setAttribute(name, value) { this.attributes[name] = String(value); },
        removeAttribute(name) { delete this.attributes[name]; },
        focus() {},
        reset() {},
        async emit(type, event = {}) {
          await Promise.all((listeners.get(type) || []).map(callback => callback({ currentTarget: this, ...event })));
        }
      });
    }
    return elements.get(id);
  }

  const documentElement = { dataset: { appStartup: 'pending' } };
  const document = {
    documentElement,
    getElementById: element,
    querySelector: element,
    addEventListener(type, callback) {
      if (type === 'DOMContentLoaded') documentCallbacks.push(callback);
    }
  };
  const navigator = { onLine: online };
  const auth = {
    async getSession() {
      if (firstDeferredSession) {
        const waiting = firstDeferredSession;
        firstDeferredSession = null;
        return waiting.promise;
      }
      if (activeGetSessionError) throw activeGetSessionError;
      return { data: { session: currentSession }, error: null };
    },
    async getUser(token) {
      if (!currentSession || currentSession.access_token !== token) {
        return { data: { user: null }, error: new Error('Invalid access token') };
      }
      return { data: { user: currentSession.user }, error: null };
    },
    async signOut(options) {
      signOutCalls += 1;
      auth.lastSignOutOptions = options;
      currentSession = null;
      authStateCallback?.('SIGNED_OUT', null);
      return { error: null };
    },
    onAuthStateChange(callback) {
      authStateCallback = callback;
      return { data: { subscription: { unsubscribe() {} } } };
    }
  };
  const window = {
    navigator,
    localStorage: {
      getItem: key => localValues.has(key) ? localValues.get(key) : null,
      setItem: (key, value) => localValues.set(key, String(value)),
      removeItem: key => localValues.delete(key)
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    supabaseClient: { auth, functions: { invoke: async () => ({ data: {}, error: null }) } },
    MessageModule: {
      state: { userId: session?.user?.id || null, ready: false, offlineReadOnly: false },
      getState() { return this.state; },
      async reset() { resetCalls += 1; this.state = { userId: null, ready: false, offlineReadOnly: false }; },
      async initialize() {
        messageInitializeCalls += 1;
        this.state = { userId: currentSession?.user?.id || null, ready: true, offlineReadOnly: false };
      }
    },
    I18n: { t: (_key, fallback) => fallback || null },
    showToast() {},
    confirm: () => confirm,
    setTimeout,
    clearTimeout,
    addEventListener(type, callback) {
      const callbacks = windowListeners.get(type) || [];
      callbacks.push(callback);
      windowListeners.set(type, callbacks);
    },
    dispatchEvent(event) {
      emittedEvents.push(event);
      for (const callback of windowListeners.get(event.type) || []) callback(event);
      return true;
    }
  };
  window.window = window;

  const context = vm.createContext({
    window, document, navigator,
    console: { log() {}, warn() {}, error() {} },
    CustomEvent: class CustomEvent { constructor(type, options = {}) { this.type = type; this.detail = options.detail; } },
    TextEncoder, Response, setTimeout, clearTimeout, setImmediate
  });
  vm.runInContext(phoneAuthSource, context, { filename: 'js/phone-auth.js' });

  return {
    window, document, elements, auth,
    start() { documentCallbacks.forEach(callback => callback()); return window.CarnetAuth.initialize(); },
    setSession(value) { currentSession = value; },
    setOnline(value) { navigator.onLine = value; },
    setGetSessionError(error) { activeGetSessionError = error; },
    fireAuthState(event, value) { authStateCallback?.(event, value); },
    async emitWindow(eventName) {
      await Promise.all((windowListeners.get(eventName) || []).map(callback => callback()));
    },
    emittedEvents,
    counters: () => ({ signOutCalls, resetCalls, messageInitializeCalls }),
    localValues
  };
}

test('démarrage avec une session existante masque la connexion et ne déconnecte jamais automatiquement', async () => {
  const app = makeHarness({ session: makeSession('user-a') });
  await app.start();

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'authenticated');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, true);
  assert.equal(app.document.getElementById('phoneAuthScreen').hidden, true);
  assert.equal(app.elements.get('accountIdentifier').textContent, '+22890000001');
  assert.equal(app.elements.get('accountSignOut').disabled, false);
  assert.equal(app.counters().signOutCalls, 0);
});

test('démarrage sans session affiche la connexion et ne confond pas un compte absent avec un compte actif', async () => {
  const app = makeHarness({ session: null });
  await app.start();

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'anonymous');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, false);
  assert.equal(app.elements.get('phoneAuthNavOpen').textContent, 'Se connecter');
  assert.equal(app.elements.get('phoneAuthScreen').hidden, false);
  assert.equal(app.elements.get('accountSignOut').disabled, true);
});

test('une vérification lente conserve un état de chargement sans flash du formulaire', async () => {
  const waitingSession = deferred();
  const app = makeHarness({ firstGetSession: waitingSession });
  const started = app.start();

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'checking');
  assert.equal(app.elements.get('phoneAuthNavOpen').textContent, 'Vérification…');
  assert.equal(app.elements.get('phoneAuthNavOpen').disabled, true);
  assert.equal(app.document.getElementById('phoneAuthScreen').hidden, true);
  app.setSession(makeSession('user-a'));
  waitingSession.resolve({ data: { session: makeSession('user-a') }, error: null });
  await started;

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'authenticated');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, true);
});

test('une erreur temporaire ne montre pas le formulaire et propose une nouvelle vérification', async () => {
  const app = makeHarness({ getSessionError: new Error('temporary network failure'), pointer: 'user-a' });
  await app.start();

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'unavailable');
  assert.equal(app.elements.get('phoneAuthNavOpen').textContent, 'Réessayer');
  assert.equal(app.elements.get('phoneAuthNavOpen').disabled, false);
  assert.equal(app.elements.get('phoneAuthScreen').hidden, true);
  assert.equal(app.window.CarnetAuth.getOfflineMessageCacheUserId(), 'user-a');
  assert.equal(app.window.CarnetAuth.getAuthUiState() === 'authenticated', false);
});

test('un démarrage hors ligne sans session démarre en invité sans promouvoir le pointeur local', async () => {
  const app = makeHarness({ session: null, online: false, pointer: 'user-a' });
  await app.start();

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'guest');
  assert.equal(app.window.CarnetAuth.getOfflineMessageCacheUserId(), null);
  assert.equal(app.elements.get('phoneAuthScreen').hidden, true);
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, true);
  assert.equal(app.elements.get('phoneAuthOpen').hidden, true);

  const reopened = makeHarness({ session: null, online: false, pointer: 'user-a' });
  await reopened.start();
  assert.equal(reopened.window.CarnetAuth.getAuthUiState(), 'guest');
  assert.equal(reopened.elements.get('phoneAuthNavOpen').hidden, true);
  assert.equal(reopened.elements.get('phoneAuthOpen').hidden, true);
});

test('les boutons de connexion disparaissent hors ligne puis réapparaissent lorsque le réseau revient', async () => {
  const app = makeHarness({ session: null, online: true });
  await app.start();
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, false);
  assert.equal(app.elements.get('phoneAuthOpen').hidden, true);

  app.setOnline(false);
  await app.emitWindow('offline');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, true);
  assert.equal(app.elements.get('phoneAuthOpen').hidden, true);

  app.setOnline(true);
  await app.emitWindow('online');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, false);
  assert.equal(app.elements.get('phoneAuthOpen').hidden, true);
});

test('une session Supabase locale hors ligne reste en lecture seule et n’est pas présentée comme vérifiée', async () => {
  const app = makeHarness({ session: makeSession('user-a'), online: false, pointer: 'user-a' });
  await app.start();

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'offlineSession');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, true);
  assert.equal(app.elements.get('accountSessionStatus').textContent, 'Session enregistrée · mode hors connexion');
  assert.equal(await app.window.CarnetAuth.requireSession(), false);
  assert.equal(app.counters().messageInitializeCalls, 0);
  assert.equal(app.emittedEvents.some(event => event.type === 'carnet:supabase-authenticated'), false);
});

test('le retour du réseau restaure la session et cache le bouton sans actualisation', async () => {
  const app = makeHarness({ getSessionError: new Error('offline') });
  await app.start();
  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'unavailable');

  app.setGetSessionError(null);
  app.setSession(makeSession('user-a'));
  await app.emitWindow('online');

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'authenticated');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, true);
  assert.equal(app.emittedEvents.some(event => event.type === 'carnet:supabase-authenticated'), true);
});

test('la déconnexion ne survient qu’après une action volontaire et ne supprime pas les données locales', async () => {
  const app = makeHarness({ session: makeSession('user-a') });
  await app.start();
  assert.equal(app.counters().signOutCalls, 0);

  await app.elements.get('accountSignOut').emit('click');

  assert.equal(app.counters().signOutCalls, 1);
  assert.equal(app.auth.lastSignOutOptions.scope, 'local');
  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'anonymous');
  assert.equal(app.elements.get('phoneAuthNavOpen').hidden, false);
  assert.equal(app.elements.get('phoneAuthScreen').hidden, true);
});

test('un changement de compte met à jour l’identité et réinitialise le module une seule fois', async () => {
  const app = makeHarness({ session: makeSession('user-a') });
  await app.start();
  app.setSession(makeSession('user-b'));
  app.fireAuthState('SIGNED_IN', makeSession('user-b'));
  await new Promise(resolve => setImmediate(resolve));
  await new Promise(resolve => setImmediate(resolve));

  assert.equal(app.window.CarnetAuth.getAuthUiState(), 'authenticated');
  assert.equal(app.elements.get('accountIdentifier').textContent, '+22890000002');
  assert.equal(app.counters().resetCalls, 1);
  assert.equal(app.counters().messageInitializeCalls, 1);
  assert.equal(app.localValues.get(cacheUserIdKey), 'user-b');
});

test('le HTML garde le contenu derrière le splash jusqu’à la fin de l’initialisation', () => {
  assert.match(htmlSource, /data-app-startup="pending"/);
  assert.match(htmlSource, /id="appStartupScreen"/);
  assert.match(htmlSource, /<div id="app" inert>/);
  assert.match(htmlSource, /id="phoneAuthScreen"[^>]*hidden/);
  assert.match(cssSource, /html\[data-app-startup="pending"\] #app\s*\{\s*visibility:\s*hidden/s);
  assert.match(scriptSource, /const authInitialization = window\.CarnetAuth\?\.initialize\?\./);
  assert.match(scriptSource, /await initMessages\(\)/);
  assert.match(scriptSource, /finishStartup\(\)/);
});
