const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');

function sourceBetween(startMarker, endMarker) {
  const start = script.indexOf(startMarker);
  const end = script.indexOf(endMarker, start);
  assert.notEqual(start, -1, `source contains ${startMarker}`);
  assert.notEqual(end, -1, `source contains ${endMarker}`);
  return script.slice(start, end);
}

function makeClassList(initial = []) {
  const values = new Set(initial);
  return {
    contains(name) { return values.has(name); },
    toggle(name, force) {
      const shouldAdd = force === undefined ? !values.has(name) : force;
      if (shouldAdd) values.add(name);
      else values.delete(name);
      return shouldAdd;
    }
  };
}

function createAudioFixture() {
  const pendingFrames = new Map();
  const elements = new Map();
  let nextFrameId = 0;
  const makeElement = (id, properties = {}) => {
    const element = { id, textContent: '', value: '', style: {}, ...properties };
    elements.set(id, element);
    return element;
  };
  const player = makeElement('playlistPlayer', { classList: makeClassList(['is-vinyl-fullscreen']) });
  const ring = makeElement('immersiveProgressRing');
  const centerTime = makeElement('immersiveRemainingTime');
  const trail = makeElement('immersiveProgressTrail', {
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; }
  });
  const dot = makeElement('immersiveProgressDot', {
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; }
  });
  const progress = makeElement('trackProgress');
  const remaining = makeElement('trackRemaining');
  const elapsed = makeElement('trackElapsed');
  const trackTime = makeElement('trackTime');
  const playPauseButton = makeElement('playPauseBtn', {
    classList: makeClassList(),
    setAttribute(name, value) { this[name] = value; }
  });
  makeElement('trackArtist');
  makeElement('trackAlbum');

  class MockAudio {
    constructor() {
      this.listeners = new Map();
      this.duration = NaN;
      this.currentTime = 0;
      this.paused = true;
      this.ended = false;
      this.volume = 1;
    }

    addEventListener(name, listener) {
      this.listeners.set(name, [...(this.listeners.get(name) || []), listener]);
    }

    dispatch(name) {
      for (const listener of this.listeners.get(name) || []) listener();
    }
  }

  const context = vm.createContext({
    Audio: MockAudio,
    currentAudio: null,
    currentTrackIndex: 0,
    immersiveProgressFrame: null,
    playlistTracks: [{ name: 'Artiste - Chanson.mp3' }],
    document: {
      getElementById(id) { return elements.get(id) || null; },
      createElementNS(namespace, tagName) {
        return {
          namespace,
          tagName,
          attributes: {},
          textContent: '',
          setAttribute(name, value) { this.attributes[name] = value; }
        };
      },
      querySelectorAll() { return []; }
    },
    navigator: {},
    window: {},
    getTrackMetadata() { return { artist: 'Artiste', album: 'Album' }; },
    getMediaPreferences() { return { lockScreen: false }; },
    updatePlayerVolumeDisplay() {},
    updateMediaSessionPosition() {},
    updateVinylRotation() {},
    playNextTrack() {},
    requestAnimationFrame(callback) {
      const id = ++nextFrameId;
      pendingFrames.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id) { pendingFrames.delete(id); }
  });
  const playerFunctions = sourceBetween(
    'function updatePlayerPlaybackState() {',
    '\nfunction getTrackMetadata('
  );
  const progressFunctions = sourceBetween(
    'function stopImmersiveProgressAnimation() {',
    '\nfunction updatePlayerVolumeDisplay() {'
  );
  const audioFunction = sourceBetween('function getAudioPlayer() {', '\nasync function playTrack(');
  const formatter = sourceBetween('function formatMediaTime(seconds) {', '\n/* ===== Toast ===== */');
  vm.runInContext(`${formatter}\n${playerFunctions}\n${progressFunctions}\n${audioFunction}`, context);

  return {
    audio: vm.runInContext('getAudioPlayer()', context),
    elements: { player, ring, centerTime, trail, dot, progress, remaining, elapsed, trackTime, playPauseButton },
    pendingFrames,
    runNextFrame() {
      const next = pendingFrames.entries().next().value;
      assert.ok(next, 'a progress animation frame is scheduled');
      pendingFrames.delete(next[0]);
      next[1]();
    }
  };
}

test('the expanded artwork is a gradient countdown face with an outer progress ring', () => {
  assert.match(html, /<div class="immersive-artwork-frame">[\s\S]*?<svg class="immersive-progress-ring"[\s\S]*?id="immersiveProgressRing"/);
  assert.match(html, /class="immersive-countdown-face"[\s\S]*?id="immersiveRemainingTime"/);
  assert.match(html, /id="immersiveProgressTrail"[\s\S]*id="immersiveProgressDot"/);
  assert.match(html, /id="immersiveProgressRing"[^>]*pathLength="100"[^>]*stroke-dasharray="100 100"/);
  assert.doesNotMatch(html, /immersive-time-dial|immersiveDialLabels|immersiveDialTicks/);
  assert.match(css, /#multimedia \.playlist-player\.is-vinyl-fullscreen \.immersive-artwork-frame\s*\{[^}]*border-radius:\s*50%/);
  assert.match(css, /#multimedia \.playlist-player\.is-vinyl-fullscreen \.immersive-artwork-frame\s*\{[^}]*aspect-ratio:\s*1/);
  assert.match(html, /class="immersive-countdown-face"[^>]*>[\s\S]*?id="immersiveArtwork"/);
  assert.match(css, /#multimedia \.immersive-countdown-face\s*\{[^}]*linear-gradient\(140deg,\s*rgba\(241, 124, 168, 0\.58\) 0%,\s*rgba\(195, 75, 197, 0\.54\) 52%,\s*rgba\(101, 120, 232, 0\.62\) 100%\)/);
  assert.match(css, /#multimedia \.immersive-countdown-face span\s*\{[^}]*color:\s*#fff/);
  assert.match(css, /#multimedia \.immersive-progress-ring__value\s*\{[^}]*stroke:\s*url\("#immersiveProgressGradient"\)/);
  assert.match(css, /#multimedia \.playlist-player\.is-vinyl-fullscreen #trackRemaining\s*\{\s*display:\s*none;/);
  assert.doesNotMatch(css, /immersive-time-dial/);
  assert.doesNotMatch(script, /immersiveDial/);
});

test('the music page exposes its dedicated upward expansion handle', () => {
  assert.equal((html.match(/id="vinylExpandHandle"/g) || []).length, 1);
  assert.match(html, /<\/main>\s*<button class="vinyl-expand-handle" id="vinylExpandHandle"/);
  assert.match(html, /id="vinylExpandHandle"[^>]*aria-label="Glisse vers le haut pour agrandir le disque"/);
  assert.match(html, /vinyl-expand-handle__grip/);
  assert.match(html, /vinyl-expand-handle__arrows/);
  assert.match(html, /vinyl-expand-handle__label">Glisse vers le haut pour agrandir le disque</);
  assert.match(css, /#vinylExpandHandle\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /#vinylExpandHandle\s*\{[^}]*bottom:\s*0/s);
  assert.match(css, /safe-area-inset-bottom/);
  assert.match(css, /body:has\(#multimedia\.active #mediaPagesTrack\[data-active-page="music"\]\) #vinylExpandHandle\s*\{\s*display:\s*flex;/);
  assert.match(css, /body\.is-vinyl-immersive #vinylExpandHandle\s*\{\s*display:\s*none;/);
  assert.match(css, /#multimedia \.playlist-list\s*\{[^}]*padding-bottom:\s*calc\(/s);
  assert.match(css, /@keyframes vinylExpandArrows/);
  assert.match(css, /@keyframes vinylExpandGripGlow/);
  assert.match(css, /#vinylExpandHandle\s*\{[^}]*touch-action:\s*none/s);
});

test('the dedicated upward drag expands only after reaching its threshold', () => {
  const listeners = new Map();
  const classes = new Set();
  const style = {
    values: new Map(),
    setProperty(name, value) { this.values.set(name, value); },
    removeProperty(name) { this.values.delete(name); }
  };
  const handle = {
    style,
    classList: {
      values: new Set(),
      add(name) { this.values.add(name); },
      remove(name) { this.values.delete(name); },
      contains(name) { return this.values.has(name); }
    },
    addEventListener(name, listener) { listeners.set(name, listener); },
    setPointerCapture(id) { this.capturedPointer = id; }
  };
  const player = {
    style: { ...style, values: new Map() },
    classList: {
      contains(name) { return classes.has(name); },
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); }
    }
  };
  let expansions = 0;
  const context = vm.createContext({
    currentTrackIndex: 0,
    playlistTracks: [{ name: 'Chanson.mp3' }],
    document: {
      getElementById(id) {
        return id === 'playlistPlayer' ? player : id === 'vinylExpandHandle' ? handle : null;
      }
    },
    toggleVinylFullscreen(open) {
      assert.equal(open, true);
      expansions += 1;
    }
  });
  vm.runInContext(sourceBetween('function initVinylExpandGesture() {', '\nfunction handleVinylImmersivePointerDown('), context);
  vm.runInContext('initVinylExpandGesture()', context);

  const pointer = (name, clientY) => listeners.get(name)({
    pointerId: 7,
    button: 0,
    isPrimary: true,
    clientY,
    detail: 1,
    preventDefault() {}
  });
  pointer('pointerdown', 400);
  pointer('pointermove', 345);
  assert.equal(player.style.values.get('--vinyl-drag-scale'), '1.34375');
  assert.equal(handle.style.values.get('--vinyl-drag-offset'), '-55px');
  assert.equal(handle.classList.contains('is-vinyl-dragging'), true);
  pointer('pointerup', 345);
  assert.equal(expansions, 0, 'a short drag returns without opening the large player');
  assert.equal(classes.has('is-vinyl-dragging'), false);
  assert.equal(handle.classList.contains('is-vinyl-dragging'), false);
  assert.equal(player.style.values.has('--vinyl-drag-scale'), false);
  assert.equal(handle.style.values.has('--vinyl-drag-offset'), false);

  pointer('pointerdown', 400);
  pointer('pointermove', 260);
  listeners.get('pointercancel')({
    pointerId: 7,
    detail: 1
  });
  assert.equal(expansions, 0, 'cancelling an active gesture does not open the large player');
  assert.equal(classes.has('is-vinyl-dragging'), false);

  pointer('pointerdown', 400);
  pointer('pointermove', 280);
  pointer('pointerup', 280);
  assert.equal(expansions, 1, 'a drag reaching the threshold opens the existing large player');
});

test('audio events synchronize countdown, ring, trailing segment and moving point', () => {
  const fixture = createAudioFixture();
  const { audio, elements, pendingFrames, runNextFrame } = fixture;
  const offset = () => Number(elements.ring.style.strokeDashoffset);
  const closeTo = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.02, `${actual} should be near ${expected}`);

  audio.duration = 180;
  audio.currentTime = 0;
  audio.dispatch('loadedmetadata');
  closeTo(offset(), 100);
  assert.equal(elements.centerTime.textContent, '03:00');
  assert.equal(elements.dot.attributes.cx, '50');
  assert.equal(elements.dot.attributes.cy, '3');
  assert.equal(elements.trail.attributes.d, '');

  audio.currentTime = 60;
  audio.paused = false;
  audio.dispatch('play');
  audio.dispatch('timeupdate');
  closeTo(offset(), 100 * (2 / 3));
  assert.equal(elements.remaining.textContent, '02:00');
  assert.equal(elements.centerTime.textContent, '02:00');
  closeTo(Number(elements.dot.attributes.cx), 90.7);
  closeTo(Number(elements.dot.attributes.cy), 73.5);
  assert.notEqual(elements.trail.attributes.d, '');
  assert.equal(pendingFrames.size, 1);

  audio.currentTime = 60.5;
  runNextFrame();
  closeTo(offset(), 100 * (1 - 60.5 / 180));
  audio.currentTime = 90;
  audio.dispatch('timeupdate');
  closeTo(offset(), 50);
  assert.equal(elements.remaining.textContent, '01:30');
  assert.equal(elements.centerTime.textContent, '01:30');

  audio.paused = true;
  audio.dispatch('pause');
  assert.equal(pendingFrames.size, 0, 'pausing cancels the animation frame');
  const pausedOffset = offset();
  const pausedDot = { ...elements.dot.attributes };
  const pausedTrail = elements.trail.attributes.d;
  audio.currentTime = 100;
  assert.equal(offset(), pausedOffset, 'the ring stays still while paused');
  assert.deepEqual(elements.dot.attributes, pausedDot, 'the marker stays still while paused');
  assert.equal(elements.trail.attributes.d, pausedTrail, 'the glow segment stays still while paused');

  audio.paused = false;
  audio.dispatch('play');
  audio.currentTime = 30;
  audio.dispatch('seeking');
  closeTo(offset(), 100 * (5 / 6));
  assert.equal(elements.remaining.textContent, '02:30');
  assert.equal(elements.centerTime.textContent, '02:30');
  closeTo(Number(elements.dot.attributes.cx), 90.7);
  closeTo(Number(elements.dot.attributes.cy), 26.5);

  audio.duration = 240;
  audio.currentTime = 120;
  audio.dispatch('durationchange');
  closeTo(offset(), 50);
  closeTo(Number(elements.dot.attributes.cx), 50);
  closeTo(Number(elements.dot.attributes.cy), 97);
  assert.equal(elements.remaining.textContent, '02:00');
  assert.equal(elements.centerTime.textContent, '02:00');

  audio.currentTime = 240;
  audio.ended = true;
  audio.paused = true;
  audio.dispatch('ended');
  closeTo(offset(), 0);
  assert.equal(elements.remaining.textContent, '00:00');
  assert.equal(elements.centerTime.textContent, '00:00');
  assert.equal(elements.progress.value, '100');
  closeTo(Number(elements.dot.attributes.cx), 50);
  closeTo(Number(elements.dot.attributes.cy), 3);

  audio.ended = false;
  audio.duration = 120;
  audio.currentTime = 0;
  audio.dispatch('loadedmetadata');
  closeTo(offset(), 100);
  assert.equal(elements.remaining.textContent, '02:00');
  assert.equal(elements.centerTime.textContent, '02:00');
  assert.equal(elements.dot.attributes.cx, '50');
  assert.equal(elements.trail.attributes.d, '');

  elements.player.classList.toggle('is-vinyl-fullscreen', false);
  audio.dispatch('timeupdate');
  assert.match(elements.remaining.textContent, /^−/);
});
