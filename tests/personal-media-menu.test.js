const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const menuScript = fs.readFileSync(path.join(root, 'js', 'personal-media-floating.js'), 'utf8');
const menuMarkup = html.match(/<section class="personal-media-menu-view"[\s\S]*?<\/section>/)?.[0] || '';

test('la page outils affiche exactement trois accès circulaires centrés', () => {
  assert.equal((menuMarkup.match(/class="personal-media-feature-circle"/g) || []).length, 3);
  assert.doesNotMatch(menuMarkup, /personal-media-feature-tile|personal-media-page-intro|personal-media-page-eyebrow/);
  assert.match(menuMarkup, /data-open-personal-feature="chest"/);
  assert.match(menuMarkup, /data-open-personal-feature="slideshow"/);
  assert.match(menuMarkup, /data-open-personal-feature="private"/);
  assert.match(css, /\.personal-media-menu-view\{display:grid;min-height:[^}]*place-items:center/);
  assert.match(css, /\.personal-media-feature-circle>span\{[^}]*aspect-ratio:1[^}]*border-radius:50%/);
});

test('les cercles conservent les accès existants et le retour à Médias', () => {
  assert.match(menuScript, /data-open-personal-feature/);
  assert.match(menuScript, /dataset\.personalFeatureCard === requestedFeature/);
  assert.match(menuScript, /backButton\?\.addEventListener\('click', \(\) => \{ window\.dispatchEvent\(new Event\('carnet:private-vault-close'\)\); showPanel\('menu'\); panel\.scrollTop = 0; \}\)/);
  assert.match(menuScript, /closeButton\?\.addEventListener\('click', closePanel\)/);
  assert.match(html, /id="personalMediaBack">← Retour aux cercles/);
  assert.match(menuScript, /panel\.dataset\.activeFeature = requestedFeature/);
  assert.match(menuScript, /featureView\.setAttribute\('aria-labelledby', selectedCard\.querySelector\('h3'\)/);
  assert.match(menuScript, /delete panel\.dataset\.activeFeature/);
  for (const [feature, heading] of [['chest', 'personalMediaChestTitle'], ['slideshow', 'personalMediaSlideshowTitle'], ['private', 'personalMediaPrivateTitle']]) {
    assert.match(html, new RegExp(`data-personal-feature-card="${feature}" hidden><h3 id="${heading}"`));
  }
});

test('chaque vue conserve le fond personnalisé commun et masque les autres cartes sans les retirer', () => {
  assert.match(menuScript, /panel\.classList\.toggle\('has-custom-background', hasPhoto\)/);
  assert.match(css, /\.personal-media-page-background:not\(\[hidden\]\)\{[^}]*background-size:cover/);
  assert.match(menuScript, /featureCards\.forEach\(card => \{ card\.hidden = card !== selectedCard; \}\)/);
  assert.match(menuScript, /featureCards\.forEach\(card => \{ card\.hidden = true; \}\)/);
  assert.match(html, /id="personalMediaCustomizePrompt"[^>]*hidden/);
});

test('les cercles s’adaptent aux petits écrans et respectent la réduction des animations', () => {
  assert.match(css, /@media\(max-width:480px\)\{\.personal-media-menu-view/);
  assert.match(css, /\.personal-media-page \.personal-media-feature-grid\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{\.personal-media-feature-circle/);
});
