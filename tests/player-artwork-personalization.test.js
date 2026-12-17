const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

function sourceBetween(startMarker, endMarker) {
  const start = script.indexOf(startMarker);
  const end = script.indexOf(endMarker, start);
  assert.notEqual(start, -1, `source contains ${startMarker}`);
  assert.notEqual(end, -1, `source contains ${endMarker}`);
  return script.slice(start, end);
}

function createArtworkImage() {
  return {
    hidden: true,
    src: '',
    onerror: null,
    removeAttribute(name) {
      if (name === 'src') this.src = '';
    }
  };
}

test('the official manifest icon is the default in both readers and the welcome preview', () => {
  const officialIcon = manifest.icons.find(icon => icon.sizes === '512x512');
  assert.ok(officialIcon);
  assert.equal(officialIcon.src, '/assets/icons/app-icon-512.png');
  assert.match(html, /id="trackArtwork"[^>]*>/);
  assert.match(html, /id="immersiveArtwork"[^>]*src="\/assets\/icons\/app-icon-512\.png"/);
  assert.match(html, /id="playerArtworkWelcomePreview" src="\/assets\/icons\/app-icon-512\.png"/);
  assert.match(html, /id="settingsPlayerArtworkOpen"/);
});

test('both player views use the same per-profile artwork and fall back to the official icon', () => {
  const elements = new Map([
    ['trackArtwork', createArtworkImage()],
    ['immersiveArtwork', createArtworkImage()],
    ['immersiveBackdropArtwork', createArtworkImage()],
    ['vinylCenterArtwork', createArtworkImage()],
    ['trackLabel', { hidden: false }],
    ['trackCover', { setAttribute(name, value) { this[name] = value; } }]
  ]);
  let objectUrlNumber = 0;
  const context = vm.createContext({
    DEFAULT_PLAYER_ARTWORK_URL: '/assets/icons/app-icon-512.png',
    customPlayerArtworkBlob: null,
    customPlayerArtworkObjectUrl: null,
    customPlayerArtworkObjectUrlBlob: null,
    customVinylCenterArtworkBlob: null,
    window: { I18n: { t: key => key } },
    document: { getElementById: id => elements.get(id) || null },
    URL: {
      createObjectURL() { objectUrlNumber += 1; return `blob:art-${objectUrlNumber}`; },
      revokeObjectURL() {}
    }
  });
  vm.runInContext(sourceBetween(
    'function getEffectivePlayerArtworkBlob() {',
    '\nfunction resetPlayerArtworkForScope()'
  ) + sourceBetween(
    'function updatePlayerArtworkViews() {',
    '\nfunction resetPlayerArtworkForScope()'
  ), context);

  context.updatePlayerArtworkViews();
  for (const id of ['trackArtwork', 'immersiveArtwork', 'immersiveBackdropArtwork']) {
    assert.equal(elements.get(id).src, '/assets/icons/app-icon-512.png');
    assert.equal(elements.get(id).hidden, false);
  }

  context.customPlayerArtworkBlob = { personal: true };
  context.updatePlayerArtworkViews();
  const sources = ['trackArtwork', 'immersiveArtwork', 'immersiveBackdropArtwork']
    .map(id => elements.get(id).src);
  assert.equal(new Set(sources).size, 1);
  assert.match(sources[0], /^blob:art-/);
});

test('artwork and welcome markers use separate user-scoped IndexedDB keys', () => {
  const scope = { kind: 'account', userId: 'one@example.test' };
  const context = vm.createContext({
    window: { LocalDataScope: { getContext: () => scope } }
  });
  vm.runInContext(sourceBetween(
    'function getPlayerArtworkRecordId() {',
    '\nasync function savePlayerArtwork('
  ), context);

  const firstProfileId = context.getPlayerArtworkRecordId();
  const firstWelcomeId = context.getPlayerArtworkWelcomeRecordId();
  scope.userId = 'two@example.test';
  assert.notEqual(context.getPlayerArtworkRecordId(), firstProfileId);
  assert.notEqual(context.getPlayerArtworkWelcomeRecordId(), firstWelcomeId);
});

test('photo files are decoded before they can replace the saved artwork', async () => {
  let nextUrl = 0;
  const revokedUrls = [];
  class MockImage {
    naturalWidth = 120;
    naturalHeight = 120;
    set src(value) {
      this.source = value;
      queueMicrotask(() => this.onload());
    }
  }
  const context = vm.createContext({
    Image: MockImage,
    URL: {
      createObjectURL() { nextUrl += 1; return `blob:validate-${nextUrl}`; },
      revokeObjectURL(value) { revokedUrls.push(value); }
    }
  });
  vm.runInContext(sourceBetween(
    'async function validatePlayerArtworkFile(file) {',
    '\nfunction updatePlayerArtworkWelcomePreview('
  ), context);

  await assert.rejects(context.validatePlayerArtworkFile({ type: 'text/plain', size: 2 }));
  const file = {
    type: 'image/png',
    size: 3,
    slice() { return { storedAsBlob: true }; }
  };
  assert.deepEqual(await context.validatePlayerArtworkFile(file), { storedAsBlob: true });
  assert.deepEqual(revokedUrls, ['blob:validate-1']);
});

test('the first-use prompt is limited to newly created accounts', async () => {
  const cutoff = Date.parse('2026-12-17T12:59:56Z');
  const context = vm.createContext({
    PLAYER_ARTWORK_ONBOARDING_CUTOFF: cutoff,
    STORAGE_KEYS: { settings: 'settings' },
    customPlayerArtworkBlob: null,
    customVinylCenterArtworkBlob: null,
    playerArtworkWelcomeCandidate: null,
    window: {
      LocalDataScope: { isCurrent: () => true },
      addEventListener() {}
    },
    document: { getElementById: () => ({ dataset: { appStartup: 'pending' } }) },
    getPlayerArtworkWelcomeSeen: async () => false,
    markPlayerArtworkWelcomeSeen: async () => {},
    showPendingPlayerArtworkWelcome() {},
    load: () => ({}),
    console
  });
  vm.runInContext(sourceBetween(
    'async function preparePlayerArtworkWelcome(context, user) {',
    '\nasync function refreshPlayerArtworkForScope('
  ), context);

  await context.preparePlayerArtworkWelcome(
    { kind: 'account', userId: 'existing', generation: 1 },
    { created_at: new Date(cutoff - 1000).toISOString() }
  );
  assert.equal(context.playerArtworkWelcomeCandidate, null);

  await context.preparePlayerArtworkWelcome(
    { kind: 'account', userId: 'new', generation: 2 },
    { created_at: new Date(cutoff + 1000).toISOString() }
  );
  assert.equal(context.playerArtworkWelcomeCandidate.scope.userId, 'new');

  context.playerArtworkWelcomeCandidate = null;
  await context.preparePlayerArtworkWelcome(
    { kind: 'guest', userId: 'new-guest', generation: 3 },
    null
  );
  assert.equal(context.playerArtworkWelcomeCandidate.scope.userId, 'new-guest');
});
