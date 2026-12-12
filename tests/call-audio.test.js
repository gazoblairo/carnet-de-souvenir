const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'call-audio.js'), 'utf8');

function createAudioHarness() {
  const listeners = new Map();
  const audios = [];
  const window = {
    LocalDataScope: { getContext: () => ({ kind: 'guest' }) },
    addEventListener(name, callback) { listeners.set(name, callback); },
    showToast() {}
  };
  class Audio {
    constructor(src) { this.src = src; this.paused = false; this.volume = 1; audios.push(this); }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  const document = {
    addEventListener() {}, visibilityState: 'visible',
    getElementById() { return null; },
    createElement() { return { append() {} }; }
  };
  vm.runInNewContext(source, { window, document, Audio, localStorage: { getItem: () => null, setItem() {} }, console });
  return { listeners, audios };
}

test('la sonnerie sortante est unique et s’arrête dès la réponse', async () => {
  const { listeners, audios } = createAudioHarness();
  const receive = listeners.get('carnet:call-action');
  receive({ detail: { action: 'start', callId: 'call-1' } });
  receive({ detail: { action: 'start', callId: 'call-1' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audios.length, 1);
  assert.match(audios[0].src, /carnet-outgoing-classic\.wav/);
  receive({ detail: { action: 'accepted', callId: 'call-1' } });
  assert.equal(audios[0].paused, true);
});

test('la sonnerie entrante s’arrête au refus ou à la fin', async () => {
  const { listeners, audios } = createAudioHarness();
  const receive = listeners.get('carnet:call-action');
  receive({ detail: { action: 'incoming', callId: 'call-2' } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(audios.length, 1);
  assert.match(audios[0].src, /carnet-incoming-soft\.wav/);
  receive({ detail: { action: 'rejected', callId: 'call-2' } });
  assert.equal(audios[0].paused, true);
});

test('les réglages entrants et sortants et les sons locaux sont présents', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const id of ['callincomingEnabled', 'callincomingTone', 'calloutgoingEnabled', 'calloutgoingTone', 'callPushEnable']) assert.match(html, new RegExp(`id="${id}"`));
  for (const file of ['carnet-incoming-soft.wav', 'carnet-incoming-bell.wav', 'carnet-outgoing-classic.wav', 'carnet-outgoing-gentle.wav']) {
    const data = fs.readFileSync(path.join(root, 'assets', 'sounds', file));
    assert.equal(data.toString('ascii', 0, 4), 'RIFF');
    assert.equal(data.toString('ascii', 8, 12), 'WAVE');
  }
});

test('le code de notification Push valide le statut et utilise une durée courte', () => {
  const edge = fs.readFileSync(path.join(root, 'supabase', 'functions', 'call-push', 'index.ts'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  assert.match(edge, /call\.status !== 'ringing'/);
  assert.match(edge, /ttl: 45/);
  assert.match(worker, /type !== 'incoming-call'/);
});
