const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(root, 'js', 'personal-media.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

test('the slideshow starts from the empty state and offers a separate saved collection', () => {
  assert.match(html, /data-slideshow-empty[\s\S]*id="startSlideshow"[\s\S]*Créez votre diaporama/);
  assert.match(html, /data-slideshow-library[\s\S]*id="savedSlideshowCollection"[\s\S]*data-add-saved-slideshow/);
  assert.match(html, /type="file" accept="image\/\*" multiple data-slideshow-photo-picker/);
  assert.match(html, /type="file" accept="audio\/\*" data-slideshow-audio-picker/);
  assert.match(html, /data-slideshow-duration/);
  assert.match(html, /data-slideshow-transition/);
});

test('slideshow media is stored as account-scoped IndexedDB blobs with stable ordered IDs', () => {
  assert.match(source, /carnet-private-media-v1-\$\{encodeURIComponent\(user\)\}/);
  assert.match(source, /createObjectStore\('slideshowPhotos'/);
  assert.match(source, /createObjectStore\('slideshowAudio'/);
  assert.match(source, /const photoBlobs = await Promise\.all\(files\.map\(toStableBlob\)\)/);
  assert.match(source, /photoBlobs\.forEach\(\(blob, order\).*blob, type: blob\.type/);
  assert.match(source, /file\.arrayBuffer\(\)/);
  assert.match(source, /transaction\(stores, 'readwrite'\)/);
  assert.match(source, /sort\(\(a,b\)=>a\.order-b\.order\)/);
  assert.match(source, /latest\.slideshows=\[\.\.\.\(Array\.isArray\(latest\.slideshows\)/);
  assert.match(source, /number=existing\.reduce\([\s\S]*\)\+1/);
  assert.match(source, /photoCount:saved\.photoCount,duration,transition,audioId:saved\.audioId/);
  assert.match(source, /scopeApi\(\)\?\.write\('mediaFeatures', data\)/);
});

test('a saved slideshow can be individually confirmed for deletion without touching originals or other stores', () => {
  assert.match(source, /data-delete-saved-slideshow="\$\{esc\(slide\.id\)\}"/);
  assert.match(source, /data-slideshow-delete-cancel/);
  assert.match(source, /data-slideshow-delete-confirm/);
  assert.match(source, /querySelector\('\[data-personal-feature-card="slideshow"\]'\)/);
  assert.match(source, /if\(!pendingDeleteId\)return/);
  assert.match(source, /entry=>String\(entry\.slideshowId\)===String\(slideshowId\)/);
  assert.match(source, /changeSlideshowRecords\(database,photos,audio\)/);
  assert.match(source, /changeSlideshowRecords\(database,photos,audio,true\)/);
  assert.match(source, /carnet:local-data-scope',closeDeleteDialog/);
  assert.match(source, /carnet:local-data-locked',closeDeleteDialog/);
  assert.match(source, /slideshows:latestSlides\.filter\(item=>String\(item\.id\)!==String\(slideshowId\)\)/);
  assert.match(source, /Diaporama supprimé avec succès\./);
  assert.match(source, /Le fichier original ne sera pas supprimé/);
});

test('fermer puis rouvrir la configuration conserve les fichiers sélectionnés', () => {
  assert.match(source, /const dismissConfig=\(\)=>\{if\(config\.open\)config\.close\(\);\};/);
  assert.match(source, /config\.addEventListener\('cancel',event=>\{event\.preventDefault\(\);dismissConfig\(\);\}\)/);
  assert.match(source, /const openPicker=\(\)=>\{if\(chosenFiles\.length\)\{config\.showModal\(\);return;\}photoPicker\.click\(\);\}/);
  assert.match(source, /querySelectorAll\('\[data-slideshow-config-close\],\[data-slideshow-config-cancel\]'\)\.forEach\(button=>button\.addEventListener\('click',closeConfig\)\)/);
});

test('saved slides open in a controlled overlay and clean up timers and audio on exit', () => {
  assert.match(source, /data-open-saved-slideshow/);
  assert.match(source, /data-slide="prev"/);
  assert.match(source, /data-slide="next"/);
  assert.match(source, /data-slide="toggle"/);
  assert.match(source, /data-slide="fullscreen"/);
  assert.match(source, /Écouter la musique/);
  assert.match(source, /startTimer\(\)/);
  assert.match(source, /clearInterval\(timer\)/);
  assert.match(source, /activeAudio\?\.pause\(\)/);
  assert.match(source, /URL\.revokeObjectURL\(audioUrl\)/);
  assert.match(source, /audioElement\.play\(\)\.then\([\s\S]*\.catch\(/);
  assert.match(css, /\.slideshow-overlay\[hidden\]\{display:none!important\}/);
  assert.match(css, /\.saved-slideshow-card/);
});

test('playback cycles through varied transitions and hides its controls after one second of inactivity', () => {
  assert.match(source, /const effects=\['sun','thunder','sparks','petals','magic','wave','galaxy','romance','cinematic','light'\]/);
  assert.match(source, /choice===lastEffect/);
  assert.match(source, /controlsTimer=setTimeout\(\(\)=>overlay\.classList\.remove\('controls-visible'\),1000\)/);
  assert.match(source, /overlay\.addEventListener\('pointerdown',\(\)=>showControls\(\)\)/);
  assert.match(source, /overlay\.addEventListener\('mousemove'/);
  assert.match(source, /clearTimeout\(controlsTimer\)/);
  assert.match(source, /overlay\.querySelector\('\.slideshow-transition-layer'\)\?\.remove\(\)/);
  assert.match(source, /showControls\(\);show\(\)/);
  assert.match(css, /\.slideshow-overlay:not\(\.controls-visible\).*visibility:hidden/);
  assert.match(css, /prefers-reduced-motion:reduce\).*slideshow-overlay>img/);
  assert.match(css, /\.slideshow-controls \.slideshow-quit/);
});
