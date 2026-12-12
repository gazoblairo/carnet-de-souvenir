const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const source = fs.readFileSync(path.join(root, 'js', 'personal-media-floating.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');

test('le menu propose une personnalisation vide sans remplacer les trois cercles', () => {
  assert.match(html, /id="personalMediaCustomizePrompt"[^>]*hidden/);
  assert.match(html, /✨ Ton espace mérite une touche personnelle !/);
  assert.match(html, /Choisis une photo de ta galerie pour créer un univers qui te ressemble\./);
  assert.match(html, /id="personalMediaCustomizeButton"[^>]*>📸 Personnaliser mon espace/);
  assert.equal((html.match(/class="personal-media-feature-circle"/g) || []).length, 3);
  assert.match(source, /if \(prompt\) prompt\.hidden = hasPhoto/);
});

test('la photo est importée une fois dans la Galerie et sa référence est isolée dans mediaFeatures', () => {
  assert.match(html, /id="personalPageBackgroundInput" type="file" accept="image\/\*" hidden/);
  assert.match(html, /🎨 Personnaliser l’arrière-plan de mon espace/);
  assert.match(html, /id="personalPageBackgroundPreview"/);
  assert.match(html, /id="personalPageBackgroundRemove"/);
  assert.match(source, /PersonalMediaGallery\?\.importFiles\?\.\(\[file\], input\)/);
  assert.match(source, /LocalDataScope\.write\('mediaFeatures', \{ \.\.\.features, personalPageBackgroundPhotoId: String\(photo\.id\) \}\)/);
  assert.match(source, /LocalDataScope\.read\('mediaFeatures', \{\}\)/);
  assert.match(source, /personalPageBackgroundPhotoId/);
  assert.match(appSource, /findPhoto: photoId => \{[\s\S]*galleryDatabaseScopeKey !== `\$\{scope\.kind\}:\$\{scope\.userId\}`/);
});

test('la personnalisation se retire sans supprimer la photo originale et le fond reste responsive', () => {
  assert.match(source, /const \{ personalPageBackgroundPhotoId, \.\.\.remaining \} = features/);
  assert.match(source, /window\.LocalDataScope\.write\('mediaFeatures', remaining\)/);
  assert.match(source, /La photo originale restera dans la Galerie/);
  assert.match(css, /\.personal-media-page-background:not\(\[hidden\]\)\{[^}]*background-size:cover/);
  assert.match(css, /\.personal-media-page\.has-custom-background \.personal-media-page-main/);
  assert.match(source, /carnet:local-data-scope/);
});
