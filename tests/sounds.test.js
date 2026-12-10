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
  assert.match(source, /Ce format audio ne peut pas être découpé dans ce navigateur/);
  assert.match(source, /Le découpage audio n’est pas pris en charge par ce navigateur/);
  assert.match(source, /Le format source peut être incompatible/);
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
  assert.match(html, /Musique des appels entrants|Appels entrants/);
  assert.match(html, /Musique pendant les appels/);
  assert.match(html, /id="incomingCallVolume"/);
  assert.match(html, /id="callAmbienceEnabled"/);
  assert.match(html, /id="callAmbienceVolume"/);
  assert.match(html, /id="soundSelect-callAmbience"/);
});

test('la rubrique Ringtone expose les commandes anglaises demandées', () => {
  assert.match(html, />Ringtone</);
  assert.match(html, />Choose ringtone</);
  assert.match(html, />Choose from device</);
  assert.match(html, />Default ringtones</);
  assert.match(html, />My music</);
  assert.match(html, />Preview</);
  assert.match(html, />Trim</);
  assert.match(html, />Save ringtone</);
  assert.match(html, />Reset</);
});

test('plusieurs sonneries intégrées originales sont disponibles', () => {
  assert.match(source, /Romance/);
  assert.match(source, /Heartbeat/);
  assert.match(source, /Classic Bell/);
  assert.match(source, /Soft Chime/);
  assert.match(source, /DEFAULT_RINGTONES/);
});

test('le sélecteur appareil copie uniquement les formats audio réellement pris en charge', () => {
  assert.match(source, /ringtoneDeviceFile/);
  assert.match(source, /100 \* 1024 \* 1024/);
  assert.match(source, /saveClip\('incomingCall', file\.name, file\)/);
  assert.match(html, /Apple Music/);
});
