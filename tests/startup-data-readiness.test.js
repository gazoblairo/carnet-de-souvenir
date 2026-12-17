const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8');
const scope = fs.readFileSync(path.join(root, 'js/local-data-scope.js'), 'utf8');
const startup = script.split("document.addEventListener('DOMContentLoaded', async () => {")[1] || '';

test('une session absente ou une erreur garde l’accueil verrouillé au lieu de traiter le carnet comme neuf', () => {
  assert.match(startup, /authResult\?\.status === 'absent'[\s\S]*?holdStartup\('auth-required'\)/);
  assert.match(startup, /session-or-local-data-unavailable[\s\S]*?holdStartup\('auth-required'\)/);
  assert.doesNotMatch(startup, /\['valid', 'absent', 'offline', 'error'\]\.includes\(authResult\?\.status\)/);
  assert.match(startup, /if \(startupFinished \|\| !appStartupModulesReady \|\| !startupAuthResolved\) return/);
});

test('l’identité active et la santé du namespace précèdent le rendu des données personnelles', () => {
  const transition = script.split('async function handleLocalScopeTransition(user = null) {')[1]?.split('\nfunction initializeUnattributedDataPanel()')[0] || '';
  assert.match(transition, /const localScopeHealth = window\.LocalDataScope\?\.checkHealth\?\.\(\)/);
  assert.ok(transition.indexOf('checkHealth') < transition.indexOf('refreshLocalDataViews()'));
  assert.match(startup, /await window\.MessageModule\?\.initialize\?\.\(\)[\s\S]*?prepareLocalDataScope\(authResult\)[\s\S]*?await handleLocalScopeTransition\(authResult\.session\.user\)/);
  assert.match(startup, /dataReady && window\.MessageModule\?\.getState\?\.\(\)\.userId === authResult\.session\.user\.id/);
});

test('le formulaire des noms est décidé avec les préférences du compte après activation', () => {
  const initOnboarding = script.split('function initOnboarding() {')[1]?.split('\nfunction ensureOnboardingProfileConfigured()')[0] || '';
  assert.doesNotMatch(initOnboarding, /openOnboardingModal\(\)/);
  assert.match(script, /function ensureOnboardingProfileConfigured\(\)[\s\S]*?load\(STORAGE_KEYS\.settings, \{\}\)[\s\S]*?openOnboardingModal\(\)/);
  assert.match(script, /function openOnboardingModal\(\)[\s\S]*?const savedProfile = load\(STORAGE_KEYS\.settings, \{\}\)[\s\S]*?savedProfile\.firstName1[\s\S]*?savedProfile\.firstName2/);
  assert.match(startup, /dataReady && window\.MessageModule\?\.getState\?\.\(\)\.userId === authResult\.session\.user\.id\) \{\s*ensureOnboardingProfileConfigured\(\)/);
  assert.match(startup, /if \(prepared && await handleLocalScopeTransition\(\)\) \{\s*ensureOnboardingProfileConfigured\(\)/);
});

test('les données historiques ne sont ni attribuées automatiquement ni effacées lors du démarrage', () => {
  assert.doesNotMatch(startup, /importLegacy\(|importGuest\(/);
  assert.doesNotMatch(script, /localStorage\.removeItem\(STORAGE_KEYS\.(settings|memories|gallery|audios|dates|goals|places)/);
  assert.match(scope, /function checkHealth\(\)/);
  assert.match(scope, /inspected\.state === 'invalid' \|\| inspected\.state === 'error'/);
});

test('un changement de compte verrouille l’interface avant toute nouvelle lecture locale', () => {
  const authListener = startup.split('window.supabaseClient?.auth?.onAuthStateChange?.((event, session) => {')[1]?.split('\n  });')[0] || '';
  assert.match(authListener, /holdStartup\(event === 'SIGNED_OUT' \? 'auth-required' : 'pending'\)/);
  assert.ok(authListener.indexOf('holdStartup') < authListener.indexOf("LocalDataScope?.lock"));
  assert.match(startup, /messageState\?\.userId !== session\.user\.id/);
  assert.match(startup, /let startupGeneration = 0/);
  assert.match(startup, /if \(currentGeneration !== startupGeneration\) return/);
  assert.match(startup, /if \(initialGeneration !== startupGeneration\) return/);
  const transition = script.split('async function handleLocalScopeTransition(user = null) {')[1]?.split('\nfunction initializeUnattributedDataPanel()')[0] || '';
  assert.match(transition, /window\.LocalDataScope\?\.isCurrent\?\.\(context\)/);
});
