const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'sounds.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const calls = fs.readFileSync(path.join(root, 'js', 'calls.js'), 'utf8');
const notifications = fs.readFileSync(path.join(root, 'js', 'notifications.js'), 'utf8');
const i18n = fs.readFileSync(path.join(root, 'js', 'i18n.js'), 'utf8');

function makeSoundHarness(savedPreferences) {
  const elements = new Map();
  const audioContexts = [];
  class MockAudioContext {
    constructor() {
      this.currentTime = 0;
      this.destination = {};
      this.oscillators = [];
      this.closed = false;
      audioContexts.push(this);
    }
    resume() { return Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
    createOscillator() {
      const oscillator = {
        stopCalls: 0,
        connect(node) { return node; },
        start() {},
        stop() { this.stopCalls += 1; },
        frequency: { setValueAtTime() {} }
      };
      this.oscillators.push(oscillator);
      return oscillator;
    }
    createGain() {
      return {
        gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {}
      };
    }
  }
  const makeElement = (id = '') => {
    const listeners = new Map();
    return {
      id, value: '', checked: false, hidden: false, disabled: false, textContent: '', innerHTML: '',
      dataset: {}, options: [], children: [],
      addEventListener(name, callback) { listeners.set(name, callback); },
      trigger(name) { listeners.get(name)?.({ target: this }); },
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.children.push(child); },
      setAttribute() {},
      pause() {},
      load() {},
      querySelector() { return null; }
    };
  };
  const document = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement(id));
      return elements.get(id);
    },
    createElement: tag => makeElement(tag),
    querySelectorAll: () => []
  };
  const storage = new Map([['carnet_sounds_v1:user-1', JSON.stringify(savedPreferences)]]);
  const window = {
    LocalDataScope: { getContext: () => ({ kind: 'account', userId: 'user-1', generation: 1 }) },
    I18n: { t: key => key },
    AudioContext: MockAudioContext,
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    addEventListener() {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    showToast() {},
    indexedDB: {
      open() {
        const request = {};
        queueMicrotask(() => request.onerror?.());
        return request;
      }
    }
  };
  vm.runInNewContext(source, { window, document, console, Blob, URL, Math, Date });
  return { window, document, elements, storage, audioContexts };
}

test('les sons proposent les six catégories indépendantes et trois ambiances', () => {
  assert.match(source, /incomingCall[\s\S]*messages[\s\S]*voice[\s\S]*media[\s\S]*confirmation[\s\S]*endCall/);
  assert.match(source, /\['romantic', 'discrete', 'classic'\]/);
  assert.match(source, /incomingCall:\s*\[15,\s*30\]/);
  assert.match(source, /messages:\s*\[2,\s*4\]/);
  assert.match(source, /confirmation:\s*\[0\.5,\s*2\]/);
});

test('les réglages sont isolés par compte et restaurables', () => {
  assert.match(source, /const PREFIX = 'carnet_sounds_v1'/);
  assert.match(source, /return `\$\{PREFIX\}:\$\{context\?\.userId \|\| 'guest'\}`/);
  assert.match(source, /function getDefaultPreferences/);
  assert.match(source, /preferences\s*=\s*getDefaultPreferences\(\)/);
  assert.match(source, /context\?\.kind === 'account'/);
});

test('la bibliothèque reste la source des musiques sans la modifier', () => {
  assert.match(source, /carnet-media-db-v1-\$\{encodeURIComponent\(context\.userId\)\}/);
  assert.match(source, /transaction = db\.transaction\('audios', 'readonly'\)/);
  assert.doesNotMatch(source, /deleteAudioRecord|delete\(/);
  assert.match(source, /id:\s*`library:\$\{track\.id\}`/);
});

test('les extraits sont persistés dans IndexedDB puis reliés au compte', () => {
  assert.match(source, /carnet-sound-clips-v1-\$\{encodeURIComponent\(context\.userId\)\}/);
  assert.match(source, /createObjectStore\('clips', \{ keyPath: 'id' \}\)/);
  assert.match(source, /preferences\.selections\[category\] = `clip:\$\{id\}`/);
  assert.match(source, /encodeWav/);
  assert.match(source, /OfflineAudioContext/);
});

test('les formats incompatibles ont un message explicite', () => {
  assert.match(source, /t\('sound\.formatUnsupported'\)/);
  assert.match(source, /t\('sound\.trimUnsupported'\)/);
  assert.match(source, /t\('sound\.trimFailed'\)/);
});

test('les sonneries sont arrêtées sur tous les états terminaux', () => {
  assert.match(source, /\['accepted', 'rejected', 'cancelled', 'missed', 'ended', 'failed', 'hangup'\]/);
  assert.match(source, /function stopRing/);
  assert.match(calls, /dispatchAction\('incoming'/);
  assert.match(calls, /dispatchAction\('accepted'/);
  assert.match(calls, /dispatchAction\(callStatus === 'failed'/);
});

test('les notifications utilisent les catégories indépendantes et évitent les doublons existants', () => {
  assert.match(notifications, /channel === 'voice' \? 'voice' : channel === 'media' \? 'media' : 'messages'/);
  assert.match(notifications, /seenMessageIds/);
  assert.match(notifications, /observeMessages/);
});

test('l’interface fournit les réglages, la prévisualisation et l’éditeur waveform', () => {
  assert.match(html, /id="soundSystemEnabled"/);
  assert.match(html, /id="soundSystemVolume"/);
  assert.match(html, /id="soundSystemAmbience"/);
  assert.match(html, /id="soundEditorDialog"/);
  assert.match(html, /id="soundEditorWaveform"/);
  assert.match(html, /id="soundEditorStart"/);
  assert.match(html, /id="soundEditorEnd"/);
  assert.match(html, /id="soundEditorPreview"/);
  assert.match(html, /id="soundEditorSave"/);
  assert.match(css, /\.sound-category-grid/);
  assert.match(css, /\.sound-editor-dialog/);
  assert.match(css, /\.sound-editor-waveform/);
});

test('les appels entrants utilisent une sonnerie séparée, répétée et arrêtée', () => {
  assert.match(source, /incomingCallVolume/);
  assert.match(source, /ringAudio/);
  assert.match(source, /ringAudio\.loop\s*=\s*true/);
  assert.match(source, /function stopIncomingRing/);
  assert.match(source, /action === 'incoming'\) void play\('incomingCall'\)/);
  assert.match(source, /stopForCallAction\(action\)/);
});

test('la musique d’ambiance est indépendante du WebRTC et ne démarre qu’au bon état', () => {
  assert.match(source, /callAmbienceEnabled/);
  assert.match(source, /callAmbienceVolume/);
  assert.match(source, /ambienceAudio/);
  assert.match(source, /ambienceAudio\.loop\s*=\s*true/);
  assert.match(source, /nextState === 'in-progress'/);
  assert.match(source, /\['ended', 'failed'\]/);
  assert.doesNotMatch(source, /microphone|getUserMedia|RTCPeerConnection|MediaStream/);
});

test('l’interface expose les deux nouveaux réglages indépendants', () => {
  assert.match(html, /sound\.incomingSectionTitle/);
  assert.match(html, /sound\.callAmbienceTitle/);
  assert.match(html, /id="incomingCallVolume"/);
  assert.match(html, /id="callAmbienceEnabled"/);
  assert.match(html, /id="callAmbienceVolume"/);
  assert.match(html, /id="soundSelect-callAmbience"/);
});

test('les paramètres sont répartis en trois sections françaises traduisibles', () => {
  assert.match(html, /data-i18n="notification\.sectionGeneral"/);
  assert.match(html, /data-i18n="sound\.incomingSectionTitle"/);
  assert.match(html, /data-i18n="sound\.otherSectionTitle"/);
  assert.match(html, /data-i18n="notification\.soundEnableHelp"/);
  assert.match(html, /data-i18n="sound\.ringtoneVolume"/);
  assert.match(html, /Appels entrants — sonnerie/);
  assert.match(html, /Autres sons/);
});

test('les cartes utilisent les couleurs de thème et se replient sur petit écran', () => {
  assert.match(css, /\.notification-section\s*\{[\s\S]*?var\(--bg-card\)/);
  assert.match(css, /\.notification-section-icon\s*\{[\s\S]*?var\(--primary\)/);
  assert.match(css, /@media \(max-width: 700px\)\s*\{[\s\S]*?\.notification-section-heading/);
  assert.match(css, /\.notification-section-grid\s*\{[\s\S]*?grid-template-columns: 1fr/);
});

test('la rubrique sonnerie est en français et expose sélection, écoute, import et extrait', () => {
  assert.match(html, /data-i18n="sound\.incomingSectionTitle">Appels entrants — sonnerie/);
  assert.match(html, /id="ringtoneDefaultList"/);
  assert.match(html, /data-i18n="sound\.chooseFromDevice">Choisir depuis l’appareil/);
  assert.match(html, /data-i18n="sound\.previewSelected">Écouter la sonnerie choisie/);
  assert.match(html, /data-i18n="sound\.editExcerpt">Découper un extrait/);
  assert.match(html, /data-i18n="sound\.restoreBuiltin">Revenir à une sonnerie intégrée/);
  assert.match(html, /id="soundEditorSave" data-i18n="sound\.editorSave"/);
  assert.doesNotMatch(html, /id="ringtoneSave"/);
  assert.doesNotMatch(html, />My music</);
  assert.doesNotMatch(html, />Default ringtones</);
});

test('plusieurs sonneries intégrées originales sont disponibles', () => {
  assert.match(i18n, /'sound\.ringtoneRomance': 'Romance douce'/);
  assert.match(i18n, /'sound\.ringtoneHeartbeat': 'Battement tendre'/);
  assert.match(i18n, /'sound\.ringtoneBell': 'Clochette classique'/);
  assert.match(i18n, /'sound\.ringtoneSoft': 'Carillon léger'/);
  assert.match(source, /duration: 20/);
  assert.match(source, /duration: 21/);
  assert.match(source, /DEFAULT_RINGTONES/);
});

test('le sélecteur ouvre un fichier audio compatible sans le définir avant son enregistrement', () => {
  assert.match(source, /ringtoneDeviceFile/);
  assert.match(source, /100 \* 1024 \* 1024/);
  assert.match(source, /openEditorWithSource\('incomingCall', \{ name: file\.name, blob: file \}\)/);
  assert.doesNotMatch(source, /saveClip\('incomingCall', file\.name, file\)/);
  assert.match(html, /accept="audio\/\*,\.mp3,\.wav,\.m4a,\.aac,\.ogg,\.flac,\.opus"/);
});

test('la liste des sonneries intégrées et importées ne charge pas la bibliothèque musicale', () => {
  const renderer = source.slice(source.indexOf('async function renderRingtoneLibrary'), source.indexOf('function escapeHtml'));
  assert.doesNotMatch(renderer, /getLibraryTracks|library:/);
  assert.match(renderer, /clip\.category === 'incomingCall'/);
  assert.match(renderer, /ringtone-choice-preview/);
  assert.match(html, /id="ringtoneCustomGroup" hidden/);
});

test('l’aperçu de sonnerie utilise un lecteur distinct et le volume dédié', () => {
  assert.match(source, /target: 'preview',\s*volume: preferences\.incomingCallVolume/);
  assert.match(source, /previewAudio\.volume = options\.volume \?\? preferences\.volume/);
  assert.match(source, /playTone\(ringtone\.notes, 0\.36, preferences\.incomingCallVolume, 'ring'\)/);
  assert.match(source, /ringAudio\.volume = preferences\.incomingCallVolume/);
});

test('la fin d’appel interrompt aussi les motifs synthétisés en cours', () => {
  assert.match(source, /function stopTone\(target\)/);
  assert.match(source, /function stopIncomingRing\(\) \{\s*stopTone\('ring'\)/);
  assert.match(source, /function stopPreview\(\) \{\s*stopTone\('preview'\)/);
});

test('arrêter une sonnerie synthétisée ferme immédiatement son contexte audio', async () => {
  const harness = makeSoundHarness({});
  await harness.window.CarnetSounds.initialize();
  await harness.window.CarnetSounds.play('incomingCall');
  const [context] = harness.audioContexts;
  assert.ok(context.oscillators.length > 1);
  assert.equal(context.closed, false);
  harness.window.CarnetSounds.stopRing();
  assert.equal(context.closed, true);
  assert.ok(context.oscillators.every(oscillator => oscillator.stopCalls > 1));
});

test('rétablir les autres sons conserve la sonnerie et son volume', () => {
  assert.match(source, /const \{ incomingCall \} = preferences\.selections/);
  assert.match(source, /preferences\.selections\.incomingCall = incomingCall/);
  assert.match(source, /preferences\.incomingCallVolume = incomingCallVolume/);
});

test('la réinitialisation des autres sons conserve réellement les préférences de sonnerie', async () => {
  const initial = {
    selections: { incomingCall: 'library:legacy', messages: 'clip:message-custom' },
    incomingCallVolume: 0.23,
    volume: 0.18
  };
  const harness = makeSoundHarness(initial);
  await harness.window.CarnetSounds.initialize();
  harness.document.getElementById('soundSystemReset').trigger('click');
  const updated = harness.window.CarnetSounds.getPreferences();
  assert.equal(updated.selections.incomingCall, 'library:legacy');
  assert.equal(updated.incomingCallVolume, 0.23);
  assert.notEqual(updated.selections.messages, 'clip:message-custom');
});

test('les nouvelles chaînes sont disponibles dans les huit langues', () => {
  const testI18n = new vm.Script(i18n);
  const window = {
    addEventListener() {},
    dispatchEvent() {},
    localStorage: { setItem() {} }
  };
  const document = {
    documentElement: {},
    querySelectorAll: () => [],
    getElementById: () => null
  };
  const context = {
    window, document, localStorage: { setItem() {} }, CustomEvent: class {},
    console, Intl, Date
  };
  testI18n.runInNewContext(context);
  const layoutBlock = i18n.match(/const NOTIFICATION_LAYOUT_MESSAGES = \{([\s\S]*?)\n  \};/)?.[1] || '';
  const soundBlock = i18n.match(/const SOUND_MESSAGES = \{([\s\S]*?)\n  \};/)?.[1] || '';
  const keys = [...`${layoutBlock}\n${soundBlock}`.matchAll(/'((?:notification|sound)\.[^']+)':/g)]
    .map(match => match[1])
    .filter((key, index, list) => list.indexOf(key) === index);
  const languages = ['fr', 'en', 'es', 'pt', 'de', 'it', 'ar', 'zh'];
  for (const language of languages) {
    const localeBlock = [layoutBlock, soundBlock].map(block =>
      block.match(new RegExp(`\\b${language}: \\{([\\s\\S]*?)\\n    \\},?`))?.[1] || ''
    ).join('\n');
    assert.equal(context.window.I18n.setLanguage(language), true);
    for (const key of keys) {
      const translation = context.window.I18n.t(key);
      assert.match(localeBlock, new RegExp(`'${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}':`), `${language}: ${key} is explicitly translated`);
      assert.notEqual(translation, key, `${language}: ${key}`);
    }
  }
});
