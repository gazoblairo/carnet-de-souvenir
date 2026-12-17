const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'local-data-scope.js'), 'utf8');

function createScope({ failWrites = 0, failReads = 0 } = {}) {
  const values = new Map();
  let remainingFailures = failWrites;
  let remainingReadFailures = failReads;
  const localStorage = {
    getItem(key) {
      if (remainingReadFailures > 0) { remainingReadFailures -= 1; throw new Error('simulated temporary read failure'); }
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      if (remainingFailures > 0) { remainingFailures -= 1; throw new Error('simulated interruption'); }
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); }
  };
  const window = { localStorage, crypto: webcrypto, dispatchEvent() {} };
  vm.runInNewContext(source, { window, CustomEvent: class CustomEvent { constructor(type, options) { this.type = type; this.detail = options?.detail; } }, TextEncoder, Uint8Array, Date, Object, Array, String, JSON, encodeURIComponent, decodeURIComponent, Math });
  return { api: window.LocalDataScope, localStorage, values };
}

test('account A, account B, then A restore only each account collection', () => {
  const { api } = createScope();
  api.activateUser('account-a');
  api.write('memories', [{ id: 'a-memory', text: 'A' }]);
  api.activateUser('account-b');
  assert.deepEqual(api.read('memories', []), []);
  api.write('memories', [{ id: 'b-memory', text: 'B' }]);
  api.activateUser('account-a');
  assert.deepEqual(JSON.parse(JSON.stringify(api.read('memories', []))), [{ id: 'a-memory', text: 'A' }]);
});

test('every required personal collection is namespaced by the Supabase user ID', () => {
  const { api } = createScope();
  for (const name of ['memories', 'dates', 'goals', 'places', 'challenge', 'challengeHistory', 'gameState']) {
    api.activateUser('account-a');
    const value = name === 'challenge' || name === 'gameState' ? { id: `${name}-a` } : [{ id: `${name}-a` }];
    api.write(name, value);
    api.activateUser('account-b');
    assert.deepEqual(api.read(name, Array.isArray(value) ? [] : {}), Array.isArray(value) ? [] : {});
    api.activateUser('account-a');
    assert.equal(api.read(name, Array.isArray(value) ? [] : {})[Array.isArray(value) ? 0 : 'id']?.id || api.read(name, {})?.id, `${name}-a`);
  }
});

test('private media features stay separate when two accounts switch on the same device', () => {
  const { api } = createScope();
  api.activateUser('account-a');
  api.write('mediaFeatures', { chests: [{ id: 'a-chest', memories: [{ kind: 'photo', id: 'memory-a', photoId: 'photo-a', name: 'A', ambience: { trackId: 'track-a', name: 'A song' } }, { kind: 'letter', id: 'letter-a', title: 'A letter', text: 'Private text' }] }], privateAlbums: [{ id: 'a-album' }], personalPageBackgroundPhotoId: 'a-background' });
  api.activateUser('account-b');
  assert.deepEqual(JSON.parse(JSON.stringify(api.read('mediaFeatures', {}))), {});
  api.write('mediaFeatures', { chests: [{ id: 'b-chest' }] });
  api.activateUser('account-a');
  assert.deepEqual(JSON.parse(JSON.stringify(api.read('mediaFeatures', {}))), { chests: [{ id: 'a-chest', memories: [{ kind: 'photo', id: 'memory-a', photoId: 'photo-a', name: 'A', ambience: { trackId: 'track-a', name: 'A song' } }, { kind: 'letter', id: 'letter-a', title: 'A letter', text: 'Private text' }] }], privateAlbums: [{ id: 'a-album' }], personalPageBackgroundPhotoId: 'a-background' });
});

test('two members of one couple remain separate because local collections are not synced', () => {
  const { api } = createScope();
  api.activateUser('partner-a');
  api.write('goals', [{ id: 'goal-a', title: 'A' }]);
  api.activateUser('partner-b');
  assert.deepEqual(api.read('goals', []), []);
});

test('les couleurs de bulles personnalisées restent isolées par compte Supabase', () => {
  const { api } = createScope();
  api.activateUser('account-a');
  api.write('bubbleColors', { sent: '#123456', received: '#abcdef' });
  api.activateUser('account-b');
  assert.deepEqual(JSON.parse(JSON.stringify(api.read('bubbleColors', {}))), {});
  api.write('bubbleColors', { sent: '#654321' });
  api.activateUser('account-a');
  assert.deepEqual(JSON.parse(JSON.stringify(api.read('bubbleColors', {}))), { sent: '#123456', received: '#abcdef' });
});

test('locked and uncertain identities cannot read or write an account space', () => {
  const { api, values } = createScope();
  api.activateUser('account-a');
  api.write('dates', [{ id: 'a-date' }]);
  api.lock('session-error');
  assert.deepEqual(api.read('dates', []), []);
  assert.equal(api.write('dates', [{ id: 'wrong-account' }]), false);
  assert.equal(values.size, 1);
});

test('une enveloppe de compte illisible bloque le démarrage et ne peut pas être écrasée par des valeurs par défaut', () => {
  const { api, values } = createScope();
  api.activateUser('account-a');
  const key = api.getAccountStorageKey('memories');
  const corrupt = '{données locales non lisibles';
  values.set(key, corrupt);

  assert.equal(api.checkHealth().ok, false);
  assert.equal(api.checkHealth().collection, 'memories');
  assert.equal(api.write('memories', []), false);
  assert.equal(values.get(key), corrupt);
});

test('les namespaces vides sont distincts d’une lecture locale en erreur', () => {
  const { api } = createScope();
  api.activateUser('account-a');
  assert.equal(api.checkHealth().ok, true);
  assert.deepEqual(api.read('memories', []), []);
});

test('une panne temporaire de lecture bloque le démarrage sans remplacer le contenu enregistré', () => {
  const { api, values } = createScope({ failReads: 1 });
  api.activateUser('account-a');
  const key = api.getAccountStorageKey('memories');
  const original = JSON.stringify({ version: 1, data: [{ id: 'kept' }], imports: {} });
  values.set(key, original);

  const health = api.checkHealth();
  assert.equal(health.ok, false);
  assert.equal(health.reason, 'collection-error');
  assert.equal(api.write('memories', []), false);
  assert.equal(values.get(key), original);
});

test('legacy data stays unassigned and the voluntary import is idempotent', async () => {
  const { api, localStorage, values } = createScope();
  const legacy = JSON.stringify([{ id: 'old-1', title: 'Ancien souvenir' }, { id: 'old-2', title: 'Autre' }]);
  values.set('carnet_memories', legacy);
  api.activateUser('account-a');
  assert.deepEqual(api.read('memories', []), []);
  const first = await api.importLegacy('memories');
  const second = await api.importLegacy('memories');
  assert.equal(first.ok, true);
  assert.equal(first.imported, 2);
  assert.equal(second.duplicate, true);
  assert.equal(localStorage.getItem('carnet_memories'), legacy);
  assert.equal(api.read('memories', []).length, 2);
});

test('a migration interrupted before commit can be retried without changing its source', async () => {
  const { api, localStorage, values } = createScope({ failWrites: 1 });
  const legacy = JSON.stringify([{ id: 'old-1', title: 'Ancien souvenir' }]);
  values.set('carnet_memories', legacy);
  api.activateUser('account-a');
  const interrupted = await api.importLegacy('memories');
  assert.equal(interrupted.ok, false);
  assert.deepEqual(api.read('memories', []), []);
  const resumed = await api.importLegacy('memories');
  assert.equal(resumed.ok, true);
  assert.equal(api.read('memories', []).length, 1);
  assert.equal(localStorage.getItem('carnet_memories'), legacy);
});

test('offline reconnection for the same UID returns the same account space', () => {
  const { api } = createScope();
  api.activateUser('account-a');
  api.write('gameState', { category: 'romantique', history: ['a'] });
  api.lock('signed-out');
  api.activateUser('account-a', { verification: 'offline-session' });
  assert.deepEqual(JSON.parse(JSON.stringify(api.read('gameState', {}))), { category: 'romantique', history: ['a'] });
});

test('guest data stays separate until a verified account deliberately copies it', async () => {
  const { api } = createScope();
  api.activateGuest();
  api.write('memories', [{ id: 'guest-1', text: 'Invité' }]);
  api.activateUser('account-a');
  assert.deepEqual(api.read('memories', []), []);
  assert.equal(api.listGuest().some(item => item.name === 'memories'), true);
  const imported = await api.importGuest('memories');
  const repeated = await api.importGuest('memories');
  assert.equal(imported.ok, true);
  assert.equal(repeated.duplicate, true);
  assert.equal(api.read('memories', []).length, 1);
  api.activateGuest();
  assert.equal(api.read('memories', []).length, 1);
});

test('profile data is account scoped while theme preferences stay device scoped', () => {
  const { api } = createScope();
  api.activateUser('account-a');
  api.write('settings', {
    firstName1: 'A',
    photo1: 'data:image/png;base64,account-a-first',
    photo2: 'data:image/png;base64,account-a-second'
  });
  api.writeDevicePreferences({ theme: 'light' });
  api.activateUser('account-b');
  assert.deepEqual(api.read('settings', {}), {});
  assert.equal(api.readDevicePreferences().theme, 'light');
  api.activateUser('account-a');
  assert.deepEqual(
    { photo1: api.read('settings', {}).photo1, photo2: api.read('settings', {}).photo2 },
    { photo1: 'data:image/png;base64,account-a-first', photo2: 'data:image/png;base64,account-a-second' }
  );
});

test('a conflicting legacy record ID is copied under a distinct stable ID', async () => {
  const { api, values } = createScope();
  values.set('carnet_goals', JSON.stringify([{ id: 'same', title: 'Old' }]));
  api.activateUser('account-a');
  api.write('goals', [{ id: 'same', title: 'New' }]);
  const result = await api.importLegacy('goals');
  const goals = api.read('goals', []);
  assert.equal(result.ok, true);
  assert.equal(goals.length, 2);
  assert.equal(goals[0].title, 'New');
  assert.equal(goals[1].title, 'Old');
  assert.notEqual(goals[0].id, goals[1].id);
});

test('identical legacy entries without IDs preserve their original multiplicity across retries', async () => {
  const { api, values } = createScope();
  const repeated = { challenge: 'Même défi', date: '2026-01-01' };
  values.set('carnet_challenge_history', JSON.stringify([repeated, repeated]));
  api.activateUser('account-a');
  const first = await api.importLegacy('challengeHistory');
  const retry = await api.importLegacy('challengeHistory');
  assert.equal(first.ok, true);
  assert.equal(api.read('challengeHistory', []).length, 2);
  assert.equal(retry.duplicate, true);
  assert.equal(api.read('challengeHistory', []).length, 2);
});

test('startup gates account data until scope preparation and never removes a legacy gallery key', () => {
  const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
  const appLock = fs.readFileSync(path.join(__dirname, '..', 'js', 'app-lock.js'), 'utf8');
  assert.match(script, /await authInitialization;[\s\S]*?appStartupModulesReady = true;[\s\S]*?const prepared = prepareLocalDataScope\(authResult\);[\s\S]*?const dataReady = prepared && await handleLocalScopeTransition(?:\(authResult\.session\.user\))?/);
  assert.match(script, /authResult\?\.status === 'absent'[\s\S]*?window\.LocalDataScope\?\.lock\('session-absent'\)[\s\S]*?holdStartup\('auth-required'\)/);
  assert.match(script, /authResult\?\.status === 'guest'[\s\S]*?const prepared = prepareLocalDataScope\(authResult\)/);
  assert.match(script, /if \(startupFinished \|\| !appStartupModulesReady \|\| !startupAuthResolved\) return/);
  assert.match(script, /const dataReady = prepared && await handleLocalScopeTransition(?:\(authResult\.session\.user\))?/);
  assert.match(script, /carnet-gallery-db-v1-\$\{encodeURIComponent\(scope\.userId\)\}/);
  assert.doesNotMatch(script, /localStorage\.removeItem\(STORAGE_KEYS\.gallery\)/);
  assert.doesNotMatch(script, /localStorage\.removeItem\(STORAGE_KEYS\.messageSettings/);
  assert.doesNotMatch(appLock, /setItem\(storageKey,[\s\S]{0,160}?removeItem\(LEGACY_STORAGE_KEY\)/);
  assert.doesNotMatch(appLock, /setItem\(policyKey,[\s\S]{0,100}?removeItem\('carnet_app_lock_policy'\)/);
  assert.doesNotMatch(appLock, /setItem\(lastUnlockKey,[\s\S]{0,100}?removeItem\('carnet_app_last_unlock'\)/);
});
