const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');

test('la zone de jumelage reste visible et le code affiché vient du serveur', () => {
  assert.match(html, /id="messagesPairingBlock"/);
  assert.match(html, /id="joinPartnerTriggerBtn"/);
  assert.match(html, /id="partnerCodeInput"/);
  assert.doesNotMatch(css, /#messages \.messages-v2-pairing,\s*#messages \.messages-v2-gate/);
  assert.match(script, /client\.rpc\('create_couple_invitation'\)/);
  assert.match(script, /typeof data === 'string' \? data\.trim\(\) : ''/);
  assert.match(script, /state\.invitationCode \|\| 'Appuyez sur/);
  assert.doesNotMatch(script, /pairingCodeDisplay[\s\S]{0,200}state\.myCode/);
});

test('la bannière hors ligne ne capte aucun clic de la messagerie', () => {
  const bannerRule = css.match(/\.offline-banner\s*\{[^}]*\}/)?.[0] || '';
  assert.match(bannerRule, /pointer-events:\s*none/);
});

test('le compositeur contient un contrôle vocal et une préécoute annulable', () => {
  assert.match(html, /id="messageSendBtn"[^>]*data-mode="record"/);
  assert.match(html, /id="voiceRecordingPreview" controls/);
  assert.match(html, /id="voiceRecordingCancel"/);
  assert.match(css, /#messages \.message-voice-attachment audio/);
});

test('la navigation conserve un état de démarrage unique et respecte le mouvement réduit', () => {
  assert.match(html, /data-app-startup="pending"/);
  assert.match(script, /if \(startupFinished\) return/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.app-startup-screen\s*\{\s*transition:\s*none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.section\.active\s*\{\s*animation:\s*none;/);
});

test('les fichiers mis à jour sont inclus dans le cache hors ligne versionné', () => {
  for (const asset of ['css/style.css?v=20261205c', 'js/script.js?v=20261205c', 'js/messages.js?v=20261205c']) {
    assert.ok(html.includes(asset), `index.html doit charger ${asset}`);
    assert.ok(worker.includes(`/${asset}`), `le service worker doit précacher ${asset}`);
  }
  assert.match(worker, /CACHE_NAME = 'carnet-v107'/);
});

test('la synchronisation des messages ne bloque plus l’affichage de l’application au démarrage', () => {
  const initMessages = script.split('async function initMessages() {')[1]?.split('\nfunction initDates()')[0] || '';
  const listenerIndex = initMessages.indexOf('onMessagesUpdated');
  const startupInitializeIndex = initMessages.indexOf('void window.MessageModule.initialize()');
  assert.ok(listenerIndex >= 0);
  assert.ok(startupInitializeIndex > listenerIndex);
  assert.doesNotMatch(initMessages.slice(listenerIndex, startupInitializeIndex), /await window\.MessageModule\.initialize\(\)/);
});

test('la vue masque localement les messages supprimés envoyés comme reçus', () => {
  assert.match(script, /if \(message\.deletedForMe\) return false;/);
});
