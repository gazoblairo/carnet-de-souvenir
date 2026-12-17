const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
const navigationSource = script.slice(
  script.indexOf('function normalizeAppSectionHistory(sections) {'),
  script.indexOf('\nfunction updateSmartNavigation(')
);
const validSections = ['accueil', 'multimedia', 'messages', 'plus', 'jeux']
  .map(id => ({ id }));
const context = {
  APP_SECTION_HISTORY_LIMIT: 50,
  document: { querySelectorAll: () => validSections }
};
vm.runInNewContext(`${navigationSource}
globalThis.navigationHistoryHelpers = {
  normalizeAppSectionHistory,
  recordAppSectionNavigation,
  popAppSectionHistory
};`, context);

const helpers = context.navigationHistoryHelpers;
const asArray = value => JSON.parse(JSON.stringify(value));

test('la pile de navigation ignore les sections invalides et les doublons adjacents', () => {
  assert.deepEqual(asArray(helpers.normalizeAppSectionHistory([
    'accueil', 'accueil', 'section-inconnue', 'multimedia', 'messages'
  ])), ['accueil', 'multimedia', 'messages']);
});

test('le Retour suit les sections réellement visitées sans ajouter un clic identique', () => {
  let history = ['accueil'];
  history = helpers.recordAppSectionNavigation(history, 'accueil', 'multimedia');
  history = helpers.recordAppSectionNavigation(history, 'multimedia', 'multimedia');
  history = helpers.recordAppSectionNavigation(history, 'multimedia', 'messages');
  assert.deepEqual(asArray(history), ['accueil', 'multimedia', 'messages']);

  const previous = helpers.popAppSectionHistory(history, 'messages');
  assert.deepEqual(asArray(previous), {
    history: ['accueil', 'multimedia'],
    section: 'multimedia'
  });
});

test('les visites répétées restent navigables et la pile est bornée', () => {
  let history = ['accueil'];
  history = helpers.recordAppSectionNavigation(history, 'accueil', 'multimedia');
  history = helpers.recordAppSectionNavigation(history, 'multimedia', 'accueil');
  assert.deepEqual(asArray(history), ['accueil', 'multimedia', 'accueil']);
  assert.deepEqual(asArray(helpers.popAppSectionHistory(history, 'accueil')), {
    history: ['accueil', 'multimedia'],
    section: 'multimedia'
  });

  for (let index = 0; index < 60; index += 1) {
    const current = index % 2 ? 'multimedia' : 'accueil';
    const target = index % 2 ? 'accueil' : 'multimedia';
    history = helpers.recordAppSectionNavigation(history, current, target);
  }
  assert.equal(history.length, 50);
});

test('la navigation sérialise la pile dans le sentinelle sans pousser une entrée par section', () => {
  const setSection = script.split('function setAppActiveSection(target, options = {}) {')[1]
    ?.split('\nfunction initMediaPageNavigation() {')[0] || '';
  const back = script.split('function navigateBackInApp() {')[1]
    ?.split('\nfunction initNavigation() {')[0] || '';
  const navigation = script.split('function initNavigation() {')[1]
    ?.split('\n/* ===== Theme Toggle ===== */')[0] || '';

  assert.match(setSection, /recordAppSectionNavigation\(appSectionHistory, currentSection, target\)/);
  assert.doesNotMatch(setSection, /history\.pushState/);
  assert.match(back, /popAppSectionHistory\(appSectionHistory, currentSection\)/);
  assert.match(script, /state\[APP_SECTION_HISTORY_KEY\] = normalizeAppSectionHistory\(appSectionHistory\)/);
  assert.match(navigation, /event\.state\?\.\[APP_BACK_SENTINEL_KEY\]/);
  assert.match(navigation, /setAppActiveSection\(restoredSection, \{ recordNavigation: false \}\)/);
});

test('Retour ferme la surface ouverte en dernier, même si elle précède dans le DOM', () => {
  const surfacesSource = script.slice(
    script.indexOf('function getOpenBackSurfaceElements() {'),
    script.indexOf('\nfunction setAppActiveSection(')
  );
  const makeSurface = (id, kind) => ({
    id,
    kind,
    open: kind === 'dialog',
    hidden: kind !== 'dialog',
    classList: { contains: name => kind === name },
    parentElement: { closest: () => null },
    contains: () => false,
    matches(selector) {
      return selector === 'dialog[open]' ? this.kind === 'dialog' && this.open
        : selector === '.modal-overlay' ? this.kind === 'modal-overlay' && !this.hidden
          : false;
    },
    requestClose() { this.open = false; }
  });
  const firstOpened = makeSurface('firstDialog', 'dialog');
  const secondOpened = makeSurface('secondDialog', 'dialog');
  secondOpened.open = false;
  const elements = [secondOpened, firstOpened];
  const trigger = {
    isConnected: true,
    focusCount: 0,
    closest: () => null,
    focus() { this.focusCount += 1; }
  };
  const context = {
    appBackSurfaceStack: [],
    appLastBackSurfaceTrigger: trigger,
    requestAnimationFrame: callback => callback(),
    document: {
      activeElement: null,
      body: {},
      documentElement: { dataset: {} },
      querySelectorAll: () => elements.filter(element => element.kind === 'dialog' ? element.open : !element.hidden),
      querySelector: () => null,
      getElementById: () => null
    },
    getAppCurrentSection: () => 'accueil'
  };
  vm.runInNewContext(`${surfacesSource}
globalThis.backSurfaceHelpers = { syncAppBackSurfaceStack, getOpenBackSurface, closeTopmostBackSurface };`, context);

  context.backSurfaceHelpers.syncAppBackSurfaceStack();
  secondOpened.open = true;
  context.backSurfaceHelpers.syncAppBackSurfaceStack();

  assert.equal(context.backSurfaceHelpers.getOpenBackSurface().element.id, 'secondDialog');
  assert.equal(context.backSurfaceHelpers.closeTopmostBackSurface(), true);
  assert.equal(secondOpened.open, false);
  assert.equal(trigger.focusCount, 1);
  assert.equal(context.backSurfaceHelpers.getOpenBackSurface().element.id, 'firstDialog');
});

test('Retour et Échap ferment les surfaces avant toute navigation de section', () => {
  const back = script.split('function navigateBackInApp() {')[1]
    ?.split('\nfunction initNavigation() {')[0] || '';
  const navigation = script.split('function initNavigation() {')[1]
    ?.split('\n/* ===== Theme Toggle ===== */')[0] || '';

  assert.ok(back.indexOf('closeTopmostBackSurface()') < back.indexOf('isVideoCallActive'));
  assert.match(navigation, /event\.key !== 'Escape'[\s\S]*getOpenBackSurface\(\)[\s\S]*closeTopmostBackSurface\(\)/);
  assert.match(navigation, /topSurface && topSurface\.type !== 'vinyl-fullscreen'/);
  assert.match(navigation, /\[VINYL_FULLSCREEN_HISTORY_KEY\]: true/);
});
