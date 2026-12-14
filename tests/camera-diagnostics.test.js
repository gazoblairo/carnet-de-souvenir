const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const html = read('index.html');
const script = read('js/script.js');
const css = read('css/style.css');
const worker = read('service-worker.js');

test('le panneau et le chargement du diagnostic caméra ont disparu', () => {
  assert.doesNotMatch(html, /camera-diagnostics|CameraDiagnostics|Diagnostic caméra|refreshMessageCameraDiagnostics|copyMessageCameraDiagnostics/i);
  assert.doesNotMatch(script, /cameraDiagnosticState|renderCameraDiagnostics|copyCameraDiagnosticReport|refreshCameraPermission|camera-diagnostics/i);
  assert.doesNotMatch(css, /camera-diagnostics|message-camera-diagnostics|copyMessageCameraDiagnostics/i);
  assert.doesNotMatch(worker, /camera-diagnostics/i);
  assert.equal(fs.existsSync(path.join(root, 'js/camera-diagnostics.js')), false);
});

test('les commandes médias normales et l’ouverture caméra restent présentes', () => {
  for (const id of ['messageAttachmentMenu', 'chooseMessagePhotos', 'chooseMessageVideos', 'chooseMessageMusic', 'chooseMessageStickers', 'chooseMessageCamera', 'messageCameraDialog', 'switchMessageCamera']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(script, /bindMessageAttachmentAction\(chooseMessageCameraButton, \(\) => \{ void openMessageCamera\(\); \}\)/);
  assert.match(script, /navigator\.mediaDevices\.getUserMedia\(\{ audio: cameraMode === 'video', video \}\)/);
  assert.match(script, /navigator\.mediaDevices\.getUserMedia\(\{ audio: false, video \}\)/);
  assert.match(script, /cameraDialog\?\.addEventListener\('close'[\s\S]*?resetCameraSession\(\)/);
});

test('le service worker précache les versions corrigées sans le diagnostic', () => {
  assert.match(html, /css\/style\.css\?v=20261213j/);
  assert.match(html, /js\/script\.js\?v=20261213a/);
  assert.match(worker, /CACHE_NAME = 'carnet-v178'/);
  assert.match(worker, /'\/css\/style\.css\?v=20261213j'/);
  assert.match(worker, /'\/js\/script\.js\?v=20261213a'/);
  assert.doesNotMatch(worker, /camera-diagnostics\.js/);
});








