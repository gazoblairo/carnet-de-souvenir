const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'personal-media-floating.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');

test('les espaces personnels ne sont plus intégrés au contenu initial de la Galerie', () => {
  const start = html.indexOf('id="mediaPhotosPage"');
  const end = html.indexOf('id="mediaMusicPage"');
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(html.slice(start, end), /personal-media-card|personalMediaTitle/);
  assert.match(html, /id="galleryGrid"/);
  assert.match(html, /id="playlistList"/);
});

test('le bouton reste viewport-fixed et animé, et la page plein écran offre les trois accès', () => {
  assert.match(css, /\.personal-media-fab\{[^}]*position:fixed;[^}]*top:50%;[^}]*border-radius:50%/);
  assert.match(script, /document\.body\.append\(button,\s*\.\.\.\(backgroundLayer \? \[backgroundLayer\] : \[\]\), panel\)/);
  assert.match(css, /\.personal-media-page\{position:fixed;[^}]*inset:0/);
  assert.match(css, /personalMediaFabBreathe[^}]*infinite/);
  assert.match(css, /personal-media-feature-grid\{display:grid;grid-template-columns:repeat\(3/);
  assert.match(html, /<section class="personal-media-page"[^>]*id="personalMediaQuickMenu"/);
  assert.match(html, /id="personalMediaClose"[^>]*Retour à Médias/);
  assert.match(script, /window\.scrollTo\(0, savedScrollY\)/);
  for (const feature of ['chest', 'slideshow', 'private']) {
    assert.match(html, new RegExp(`data-open-personal-feature="${feature}"`));
    assert.match(html, new RegExp(`data-personal-feature-card="${feature}"`));
  }
  assert.match(script, /MutationObserver\(updateVisibility\)/);
  assert.match(script, /event\.key === 'Escape'/);
  assert.match(worker, /personal-media-floating\.js\?v=20261213a/);
});

test('le bouton flottant présente le cœur en verre et garde son libellé centré en mouvement réduit', () => {
  const fab = html.match(/<button class="personal-media-fab" id="personalMediaFab"[\s\S]*?<\/button>/)?.[0];
  assert.ok(fab);
  assert.match(fab, /class="personal-media-fab__heart"/);
  assert.match(fab, /class="personal-media-fab__label" aria-hidden="true">Notre histoire/);
  assert.doesNotMatch(fab, />\s*\+\s*</);
  assert.match(css, /\.personal-media-fab::after\{[^}]*animation:personalMediaFabShine/);
  assert.match(css, /\.personal-media-fab__sparkle--one/);
  assert.match(css, /\.personal-media-fab__label\{[^}]*right:calc\(100% \+ 10px\)/);
  assert.match(css, /\.personal-media-fab__label\{transform:translateY\(-50%\)!important\}/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{[^}]*\.personal-media-fab__sparkle[^}]*animation:none!important/);
});

test('chaque fonctionnalité s’ouvre seule en plein écran et revient aux cercles en gardant le même fond et l’état des formulaires', () => {
  const makeClassList = () => {
    const values = new Set();
    return {
      add: value => values.add(value),
      remove: value => values.delete(value),
      contains: value => values.has(value),
      toggle: (value, force) => {
        const enabled = force === undefined ? !values.has(value) : Boolean(force);
        if (enabled) values.add(value); else values.delete(value);
        return enabled;
      }
    };
  };
  const element = () => ({
    hidden: false, dataset: {}, style: { setProperty(name, value) { this[name] = value; }, removeProperty(name) { delete this[name]; } },
    classList: makeClassList(), handlers: {}, attributes: {},
    addEventListener(name, handler) { this.handlers[name] = handler; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    querySelector() { return null; }
  });
  const section = element(); section.classList.add('active');
  const button = element();
  const panel = element(); panel.hidden = true;
  const closeButton = element();
  const menu = element();
  const featureView = element();
  const backButton = element();
  const backgroundLayer = element(); backgroundLayer.hidden = true;
  const featureNames = ['chest', 'slideshow', 'private'];
  const cards = featureNames.map(name => {
    const card = element(); card.dataset.personalFeatureCard = name;
    card.formState = { draft: `${name}-draft` };
    card.querySelector = selector => selector === 'h3' ? { id: `${name}-heading` } : { focus() {} };
    return card;
  });
  const featureContent = { querySelectorAll: () => cards };
  const prompt = element();
  const media = new Map([
    ['multimedia', section], ['personalMediaFab', button], ['personalMediaQuickMenu', panel],
    ['personalMediaMenuView', menu], ['personalMediaFeatureView', featureView],
    ['personalMediaFeatureContent', featureContent], ['personalMediaBack', backButton], ['personalMediaClose', closeButton],
    ['personalMediaPageBackground', backgroundLayer], ['personalMediaCustomizePrompt', prompt]
  ]);
  const handlers = {};
  const document = {
    readyState: 'complete', body: { style: {}, append() {} },
    getElementById: id => media.get(id) || null,
    addEventListener: (name, handler) => { handlers[name] = handler; }
  };
  const scope = {};
  const window = {
    LocalDataScope: { getContext: () => scope, read: () => ({ personalPageBackgroundPhotoId: 'photo-1' }) },
    PersonalMediaGallery: { findPhoto: id => id === 'photo-1' ? { src: 'data:image/jpeg;base64,shared-photo' } : null },
    addEventListener() {}, dispatchEvent() {}, scrollY: 0, scrollTo() {}
  };
  class MutationObserver { observe() {} }
  class Event { constructor(type) { this.type = type; } }
  vm.runInNewContext(script, { window, document, MutationObserver, Event });
  const sharedBackground = backgroundLayer.style['--personal-media-background-image'];
  assert.equal(sharedBackground, 'url("data:image/jpeg;base64,shared-photo")');
  assert.equal(backgroundLayer.hidden, true, 'le fond est masqué tant que la page est fermée');

  button.handlers.click();
  assert.equal(panel.hidden, false);
  assert.equal(backgroundLayer.hidden, false);
  assert.equal(prompt.hidden, true, 'le message ne s’affiche pas quand la photo existe');

  for (const name of featureNames) {
    menu.handlers.click({ target: { closest: () => ({ dataset: { openPersonalFeature: name } }) } });
    assert.equal(menu.hidden, true, `${name}: la page des cercles est masquée`);
    assert.equal(featureView.hidden, false, `${name}: la vue plein écran est ouverte`);
    assert.equal(panel.classList.contains('is-feature-active'), true);
    assert.equal(panel.dataset.activeFeature, name);
    assert.equal(featureView.attributes['aria-labelledby'], `${name}-heading`);
    assert.deepEqual(cards.map(card => card.hidden), featureNames.map(cardName => cardName !== name));
    assert.equal(backgroundLayer.hidden, false, `${name}: le même fond reste visible`);
    assert.equal(backgroundLayer.style['--personal-media-background-image'], sharedBackground);

    backButton.handlers.click();
    assert.equal(menu.hidden, false, `${name}: retour aux cercles`);
    assert.equal(featureView.hidden, true);
    assert.equal(panel.classList.contains('is-feature-active'), false);
    assert.equal(backgroundLayer.hidden, false, 'le fond partagé reste sur la page principale');
    assert.equal(cards.find(card => card.dataset.personalFeatureCard === name).formState.draft, `${name}-draft`);
  }

  closeButton.handlers.click();
  assert.equal(panel.hidden, true);
  assert.equal(backgroundLayer.hidden, true, 'la couche est retirée lorsque la page se ferme');
});

test('les vues actives occupent le viewport et le fond dédié couvre les zones sûres mobiles', () => {
  assert.match(css, /#personalMediaQuickMenu \[hidden\]\{display:none!important\}/);
  assert.match(css, /\.personal-media-page\.is-feature-active \.personal-media-page-header\{display:none/);
  assert.match(css, /\.personal-media-page\.is-feature-active \.personal-media-page-main\{[^}]*min-height:100dvh/);
  assert.match(css, /\.personal-media-page-background\{position:fixed;z-index:1299;inset:0;width:100vw;height:100vh;height:100dvh/);
  assert.match(css, /\.personal-media-page-background:not\(\[hidden\]\)\{[^}]*background-position:center center;background-size:cover;background-repeat:no-repeat/);
  assert.match(css, /env\(safe-area-inset-top\)/);
  assert.match(css, /env\(safe-area-inset-bottom\)/);
});
