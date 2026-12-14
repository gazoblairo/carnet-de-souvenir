const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'personal-media.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

test('private albums expose both import sources and a multi-file image/video picker', () => {
  assert.match(html, /data-private-media-pick/);
  assert.match(html, /Galerie du téléphone/);
  assert.match(html, /data-private-gallery-open/);
  assert.match(html, /Galerie de Notre Carnet/);
  assert.match(html, /type="file" accept="image\/\*,video\/\*" multiple/);
  assert.match(html, /data-private-media-confirm/);
  assert.match(html, /data-private-media-cancel/);
});

test('private media is encrypted before account-scoped IndexedDB persistence', () => {
  assert.match(source, /indexedDB\.open\(`carnet-private-media-v1-\$\{encodeURIComponent\(user\)\}`, 5\)/);
  assert.match(source, /createObjectStore\('privateVaultMedia'/);
  assert.match(source, /async function savePrivateMediaFiles\(files, source='phone'\)/);
  assert.match(source, /seal\(privateVaultMediaKey,await file\.arrayBuffer\(\)\)/);
  assert.match(source, /const tx=database\.transaction\('privateVaultMedia','readwrite'\),store=tx\.objectStore\('privateVaultMedia'\);records\.forEach\(record=>store\.put\(record\)\)/);
  assert.match(source, /wrappedMediaKey/);
  assert.match(source, /function closePrivateVault\(\)\s*\{\s*stopPrivateMedia\(\);privateVaultMediaKey=null/);
});

test('copying from Notre Carnet leaves source gallery files in place; private removal only deletes the private record', () => {
  assert.match(source, /getPrivateVaultSelection\?\.\(\)\|\|\[\]/);
  assert.match(source, /savePrivateMediaFiles\(files,'carnet-gallery'\)/);
  assert.match(source, /carnet:private-gallery-source-open/);
  assert.doesNotMatch(source, /carnet:private-gallery-selection-confirm[\s\S]{0,500}PersonalMediaGallery\.delete/);
  assert.match(source, /objectStore\('privateVaultMedia'\)\.delete\(remove\.dataset\.privateMediaDelete\)/);
  assert.match(source, /Le fichier original ne sera pas supprimé/);
});

test('Notre Carnet source selection reuses the existing Images section and returns to the unlocked vault', () => {
  const appSource = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');
  const floating = fs.readFileSync(path.join(root, 'js', 'personal-media-floating.js'), 'utf8');
  assert.match(html, /id="mediaPhotosTab"[^>]*data-media-page="photos"/);
  assert.match(html, /id="galleryGrid"/);
  assert.match(appSource, /window\.addEventListener\('carnet:private-gallery-source-open', openPrivateVaultGallerySelection\)/);
  assert.match(appSource, /setAppActiveSection\('multimedia'\)/);
  assert.match(appSource, /document\.getElementById\('mediaPhotosTab'\)\?\.click\(\)/);
  assert.match(appSource, /getPrivateVaultSelection: \(\) => getGallery\(\)\.filter/);
  assert.match(floating, /suspendForPrivateGallery/);
  assert.match(floating, /returnToPrivateGallery/);
  assert.doesNotMatch(html, /data-private-gallery-dialog/);
});

test('the unlocked collection includes photo enlargement, inline video playback, delete confirmation, and locking', () => {
  assert.match(source, /record\.kind==='video'\?`<video data-private-media-player controls playsinline/);
  assert.match(source, /record\.kind==='video'\?`<video data-private-media-player[\s\S]*?<button type="button" data-private-media-open/);
  assert.match(source, /confirm\('Supprimer cet élément de la collection privée \? Le fichier original ne sera pas supprimé\.'/);
  assert.match(source, /data-private-vault-lock-now/);
  assert.match(css, /\.private-vault-media-grid/);
  assert.match(css, /\.private-vault-source-card\.phone/);
  assert.match(css, /\.private-vault-source-card\.carnet/);
});
