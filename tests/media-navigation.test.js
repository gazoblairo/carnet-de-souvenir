const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const navigationSource = script.slice(
  script.indexOf('function initMediaPageNavigation() {'),
  script.indexOf('\nfunction ensureAppBackSentinel() {')
);

function classList(initial = []) {
  const values = new Set(initial);
  return {
    add(name) { values.add(name); },
    remove(name) { values.delete(name); },
    contains(name) { return values.has(name); },
    toggle(name, force) {
      const shouldAdd = force === undefined ? !values.has(name) : force;
      if (shouldAdd) values.add(name);
      else values.delete(name);
      return shouldAdd;
    }
  };
}

function createNavigationFixture() {
  const listeners = new Map();
  const addListener = (target, type, listener) => {
    const key = `${target}:${type}`;
    listeners.set(key, [...(listeners.get(key) || []), listener]);
  };
  const emit = (target, type, event = {}) => {
    for (const listener of listeners.get(`${target}:${type}`) || []) listener(event);
  };
  const attributes = () => ({
    values: new Map(),
    setAttribute(name, value) { this.values.set(name, value); }
  });

  const viewport = {
    clientWidth: 320,
    style: {},
    classList: classList(),
    listeners: new Map(),
    addEventListener(type, listener) { this.listeners.set(type, listener); },
    getBoundingClientRect() { return { width: this.clientWidth }; }
  };
  const track = {
    dataset: { activePage: 'photos' },
    style: { removeProperty(name) { if (name === 'transform') this.transform = ''; } },
    classList: classList()
  };
  const pages = {
    photos: { scrollHeight: 1200, classList: classList(['is-active']), setAttribute() {}, inert: false },
    music: { scrollHeight: 900, classList: classList(), setAttribute() {}, inert: true }
  };
  const tabs = ['photos', 'music'].map(page => ({
    dataset: { mediaPage: page },
    getAttribute() { return page === 'photos' ? 'mediaPhotosPage' : 'mediaMusicPage'; },
    classList: classList(page === 'photos' ? ['is-active'] : []),
    attributes: attributes(),
    setAttribute(name, value) { this.attributes.setAttribute(name, value); },
    addEventListener(type, listener) { addListener(`tab-${page}`, type, listener); },
    focus() {},
    tabIndex: page === 'photos' ? 0 : -1
  }));
  const tablist = {
    querySelectorAll() { return tabs; },
    addEventListener(type, listener) { addListener('tablist', type, listener); }
  };
  const mediaSection = { classList: classList(['active']) };
  const mainNavigation = { toggleAttribute(name, force) { this[name] = force; } };
  const mediaNavigation = { classList: classList(), toggleAttribute(name, force) { this[name] = force; } };
  const body = { classList: classList() };
  const mutationObservers = [];
  class TestMutationObserver {
    constructor(callback) { this.callback = callback; mutationObservers.push(this); }
    observe() {}
  }
  const document = {
    body,
    querySelector(selector) {
      return {
        '#multimedia .media-pages-viewport': viewport,
        '#multimedia .media-page-tabs': tablist,
        '#multimedia .media-navigation': mediaNavigation,
        '#multimedia .media-navigation-sentinel': null,
        '.navbar': mainNavigation
      }[selector] || null;
    },
    getElementById(id) {
      return {
        mediaPagesTrack: track,
        mediaPhotosPage: pages.photos,
        mediaMusicPage: pages.music,
        multimedia: mediaSection
      }[id] || null;
    },
    addEventListener(type, listener) { addListener('document', type, listener); }
  };
  const window = {
    scrollY: 0,
    MutationObserver: TestMutationObserver,
    addEventListener(type, listener) { addListener('window', type, listener); },
    setTimeout(callback) { return callback; },
    clearTimeout() {},
    CarnetCalls: { isVideoCallActive: () => false }
  };
  const context = {
    document,
    window,
    MutationObserver: TestMutationObserver,
    updateAllMediaSelectionUI() {}
  };

  vm.runInNewContext(`${navigationSource}\ninitMediaPageNavigation();`, context);
  const pointer = (x, y, target = { closest: () => null }) => ({
    isPrimary: true,
    button: 0,
    pointerId: 1,
    pointerType: 'touch',
    clientX: x,
    clientY: y,
    target
  });

  return {
    body,
    emit,
    mainNavigation,
    mediaNavigation,
    mediaSection,
    mutationObservers,
    pages,
    pointer,
    tabs,
    track,
    viewport,
    window
  };
}

test('Galerie et Musique suivent le doigt et les gestes gauche/droite synchronisent les onglets', () => {
  const app = createNavigationFixture();

  app.viewport.listeners.get('pointerdown')(app.pointer(280, 180));
  app.emit('window', 'pointermove', { pointerId: 1, clientX: 180, clientY: 184 });
  assert.equal(app.track.classList.contains('is-swiping'), true);
  assert.match(app.track.style.transform, /-100px/);
  app.emit('window', 'pointerup', { pointerId: 1, clientX: 180, clientY: 184 });
  assert.equal(app.track.dataset.activePage, 'music');
  assert.equal(app.tabs[1].attributes.values.get('aria-selected'), 'true');
  assert.equal(app.pages.photos.inert, true);
  assert.equal(app.track.style.transform, '');

  app.viewport.listeners.get('pointerdown')(app.pointer(50, 180));
  app.emit('window', 'pointermove', { pointerId: 1, clientX: 150, clientY: 180 });
  assert.match(app.track.style.transform, /-50% \+ 100px/);
  app.emit('window', 'pointerup', { pointerId: 1, clientX: 150, clientY: 180 });
  assert.equal(app.track.dataset.activePage, 'photos');
  assert.equal(app.tabs[0].attributes.values.get('aria-selected'), 'true');

  app.emit('tab-music', 'click');
  assert.equal(app.track.dataset.activePage, 'music');
  assert.equal(app.tabs[1].attributes.values.get('aria-selected'), 'true');
});

test('le geste vertical garde le défilement et ne change pas de rubrique', () => {
  const app = createNavigationFixture();
  app.viewport.listeners.get('pointerdown')(app.pointer(150, 100));
  app.emit('window', 'pointermove', { pointerId: 1, clientX: 154, clientY: 180 });
  app.emit('window', 'pointerup', { pointerId: 1, clientX: 154, clientY: 180 });
  assert.equal(app.track.dataset.activePage, 'photos');
  assert.equal(app.track.classList.contains('is-swiping'), false);

  const photoCardTarget = { closest: selector => selector.includes('.media-selection-check') ? null : null };
  app.viewport.listeners.get('pointerdown')(app.pointer(280, 150, photoCardTarget));
  app.emit('window', 'pointermove', { pointerId: 1, clientX: 190, clientY: 152 });
  assert.equal(app.track.classList.contains('is-swiping'), true);
});

test('un glissement trop court ne change pas de rubrique et le scroll fonctionne dans Musique', () => {
  const app = createNavigationFixture();
  app.viewport.listeners.get('pointerdown')(app.pointer(180, 160));
  app.emit('window', 'pointermove', { pointerId: 1, clientX: 150, clientY: 160 });
  app.emit('window', 'pointerup', { pointerId: 1, clientX: 150, clientY: 160 });
  assert.equal(app.track.dataset.activePage, 'photos');

  app.emit('tab-music', 'click');
  app.window.scrollY = 35;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), true);
  app.window.scrollY = 10;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), false);
});

test('les deux barres se masquent et réapparaissent avec hystérésis, uniquement dans Média', () => {
  const app = createNavigationFixture();
  app.window.scrollY = 12;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), false);
  app.window.scrollY = 40;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), true);
  assert.equal(app.mainNavigation.inert, true);
  assert.equal(app.mediaNavigation.inert, true);
  app.viewport.listeners.get('pointerdown')(app.pointer(280, 180));
  app.emit('window', 'pointermove', { pointerId: 1, clientX: 180, clientY: 182 });
  assert.equal(app.body.classList.contains('media-bars-hidden'), false);
  app.emit('window', 'pointerup', { pointerId: 1, clientX: 180, clientY: 182 });

  app.window.scrollY = 70;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), true);
  app.window.scrollY = 62;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), true);
  app.window.scrollY = 45;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), false);

  app.window.scrollY = 75;
  app.emit('window', 'scroll');
  assert.equal(app.body.classList.contains('media-bars-hidden'), true);
  app.mediaSection.classList.remove('active');
  app.mutationObservers[0].callback();
  assert.equal(app.body.classList.contains('media-bars-hidden'), false);
  assert.equal(app.mainNavigation.inert, false);
});

test('les éléments animés et les barres correspondent aux contrôles Média existants', () => {
  const pointerDownGuard = navigationSource.split("viewport.addEventListener('pointerdown'")[1]?.split(');')[0] || '';
  assert.match(html, /class="navbar"/);
  assert.match(html, /class="media-navigation"/);
  assert.match(html, /class="media-pages-viewport"/);
  assert.match(html, /class="media-pages-track" id="mediaPagesTrack"/);
  assert.doesNotMatch(pointerDownGuard, /\[role="button"\]|\[data-media-selectable\]/);
  assert.match(css, /#multimedia \.media-pages-viewport\s*\{[^}]*touch-action:\s*pan-y/s);
  assert.match(css, /\.media-pages-track\.is-swiping\s*\{\s*transition:\s*none;/);
  assert.match(css, /body\.media-bars-hidden \.navbar,[\s\S]*?#multimedia \.media-navigation/);
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*?#multimedia \.media-navigation\s*\{\s*transition:\s*none;/);
});
