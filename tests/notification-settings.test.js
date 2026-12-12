const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/notifications.js'), 'utf8');

function createHarness(seedPreferences = {}) {
  const elements = new Map();
  const makeElement = (id, dataset = {}) => {
    const listeners = new Map();
    const element = {
      id, dataset, type: 'checkbox', checked: false, disabled: false, hidden: false,
      value: '', textContent: '', files: [],
      addEventListener(name, callback) { listeners.set(name, callback); },
      trigger(name, event = {}) { listeners.get(name)?.({ target: element, ...event }); }
    };
    elements.set(id, element);
    return element;
  };
  const ids = [
    'notificationAllEnabled', 'notificationSoundEnabled', 'notificationSound',
    'notificationSoundFileName', 'notificationRemoveSound', 'notificationVibration',
    'notificationVibrationHelp', 'notificationDndEnabled', 'notificationDndStart',
    'notificationDndEnd', 'notificationHideContent', 'notificationPermissionButton',
    'notificationPermissionStatus', 'notificationTestSound', 'notificationChooseSound',
    'notificationSoundFile', 'notificationExceptionMessages', 'notificationExceptionVoice',
    'notificationExceptionMedia'
  ];
  ids.forEach(id => makeElement(id, id.startsWith('notificationException')
    ? { notificationException: id.replace('notificationException', '').toLowerCase() }
    : (id === 'notificationAllEnabled' ? { notificationSetting: 'enabled' } : {})));
  elements.get('notificationSound').value = 'soft';
  const types = ['messages', 'voice', 'media'].map(type => makeElement(`type-${type}`, { notificationType: type }));
  const exceptions = ['messages', 'voice', 'media'].map(type => elements.get(`notificationException${type[0].toUpperCase()}${type.slice(1)}`));
  const storage = new Map();
  storage.set('carnet_notification_preferences:A1B2', JSON.stringify(seedPreferences));
  const notifications = [];
  const soundCalls = [];
  const audioSources = [];
  const document = {
    getElementById(id) { return elements.get(id) || makeElement(id); },
    querySelector(selector) {
      if (selector === '#notificationSound option[value="custom"]') return { disabled: true };
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '[data-notification-setting]') return [elements.get('notificationAllEnabled')];
      if (selector === '[data-notification-type]') return types;
      if (selector === '[data-notification-exception]') return exceptions;
      return [];
    },
    addEventListener() {}
  };
  const window = {
    localStorage: {
      getItem(key) { return storage.get(key) ?? null; },
      setItem(key, value) { storage.set(key, value); }
    },
    getPairingState: () => ({ myCode: 'A1B2' }),
    isSecureContext: true,
    Notification: { permission: 'granted' },
    navigator: { vibrate: () => true, serviceWorker: { getRegistration: async () => ({ showNotification: async (...args) => notifications.push(args) }) } },
    Audio: class {
      constructor(source) { this.source = source; this.volume = 1; }
      play() { audioSources.push(this.source); return Promise.resolve(); }
    },
    addEventListener() {},
    showToast() {},
    I18n: { t: key => key },
    setTimeout,
    console
  };
  vm.runInNewContext(source, { window, document, console, FileReader: class {} });
  let observer;
  window.NotificationCenter.initialize({ getMessages: () => [], onMessagesUpdated: callback => { observer = callback; } });
  return { elements, types, exceptions, storage, notifications, soundCalls, audioSources, window, observer };
}

test('les préférences de notifications texte, vocal et média s’enregistrent par profil et déclenchent les canaux choisis', async () => {
  const harness = createHarness({ soundEnabled: false, hideContent: false });
  const { elements, types, storage, notifications, observer } = harness;
  elements.get('notificationAllEnabled').checked = true;
  elements.get('notificationAllEnabled').trigger('change');
  elements.get('type-voice').checked = false;
  elements.get('type-voice').trigger('change');
  elements.get('type-media').checked = true;
  elements.get('type-media').trigger('change');
  elements.get('notificationExceptionVoice').checked = true;
  elements.get('notificationExceptionVoice').trigger('change');

  const saved = JSON.parse(storage.get('carnet_notification_preferences:A1B2'));
  assert.equal(saved.enabled, true);
  assert.equal(saved.channels.voice, false);
  assert.equal(saved.channels.media, true);
  assert.deepEqual(saved.dndExceptions, ['voice']);

  observer([{ id: 'voice-off', sender: 'partner', type: 'voice' }, { id: 'media-on', sender: 'partner', type: 'image' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(notifications.map(([title, options]) => [title, options.body]), [
    ['notification.genericSender', 'notification.mediaBody']
  ]);
});

test('les messages texte reçus restent notifiables après activation et le contenu masqué respecte la préférence', async () => {
  const harness = createHarness({ soundEnabled: false });
  const { elements, notifications, observer } = harness;
  elements.get('notificationAllEnabled').checked = true;
  elements.get('notificationAllEnabled').trigger('change');
  observer([{ id: 'text-1', sender: 'partner', type: 'text', text: 'Message confidentiel' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0][1].body, 'notification.genericBody');
});

test('le mode par type utilise le module des sons généraux et le son personnalisé reste un choix effectif', async () => {
  const byType = createHarness({ enabled: true, sound: 'soft' });
  byType.window.CarnetAppSounds = { play: async category => byType.soundCalls.push(category) };
  byType.observer([{ id: 'typed-sound', sender: 'partner', type: 'text', text: 'Bonjour' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(byType.soundCalls, ['messages']);
  assert.deepEqual(byType.audioSources, []);

  const custom = createHarness({
    enabled: true,
    sound: 'custom',
    customSound: { name: 'Mon son', dataUrl: 'data:audio/wav;base64,AA==' }
  });
  custom.window.CarnetAppSounds = { play: async category => custom.soundCalls.push(category) };
  custom.observer([{ id: 'custom-sound', sender: 'partner', type: 'text', text: 'Bonjour' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(custom.audioSources, ['data:audio/wav;base64,AA==']);
  assert.deepEqual(custom.soundCalls, []);
});
