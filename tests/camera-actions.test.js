const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8').replace(/\r\n/g, '\n');

function sectionBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `marker absent: ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `marker absent: ${endMarker}`);
  return source.slice(start, end);
}

const attachmentActionRegistration = sectionBetween(
  script,
  "const chooseMessagePhotosButton = document.getElementById('chooseMessagePhotos');",
  'cameraModeButtons.forEach'
);
const bindingFunction = sectionBetween(
  script,
  'function bindMessageAttachmentActions(',
  '\nfunction registerComposerTripleTap('
);
const openPhotos = sectionBetween(script, 'const openMessagePhotos = () => {', 'const setCameraMode = async mode => {');
const openCamera = sectionBetween(script, 'const openMessageCamera = async () => {', 'const openMessagePhotos = () => {');
const startCamera = sectionBetween(script, 'const startCameraPreview = async (deviceId = null) => {', 'const openMessageCamera = async () => {');

test('Caméra et Photos possèdent des contrôles HTML uniques et distincts', () => {
  assert.equal((html.match(/id="chooseMessageCamera"/g) || []).length, 1);
  assert.equal((html.match(/id="chooseMessagePhotos"/g) || []).length, 1);
  assert.match(html, /id="messagePhotosInput"[^>]*multiple/);
  assert.doesNotMatch(html, /<label[^>]+for="chooseMessageCamera"/);
});

test('le clic Caméra appelle uniquement le parcours getUserMedia', () => {
  assert.equal((script.match(/bindMessageAttachmentActions\(/g) || []).length, 2);
  assert.match(attachmentActionRegistration, /bindMessageAttachmentActions\(\s*chooseMessageCameraButton,\s*chooseMessagePhotosButton,[\s\S]*?void openMessageCamera\(\)[\s\S]*?openMessagePhotos/);
  const cameraCallback = sectionBetween(attachmentActionRegistration, '    () => {\n      attachmentDialog?.close();\n      void openMessageCamera();', '    },\n    openMessagePhotos');
  assert.doesNotMatch(cameraCallback, /photoInput|messagePhotosInput|openMessagePhotos|\.click\(\)/);
  assert.match(openCamera, /showModal\(\)/);
  assert.match(openCamera, /await startCameraPreview\(cameraDeviceId\)/);
  assert.match(startCamera, /navigator\.mediaDevices\.getUserMedia\(/);
  assert.match(startCamera, /facingMode: \{ ideal: 'environment' \}/);
});

test('le clic Photos ouvre uniquement le sélecteur multiple', () => {
  assert.equal((script.match(/const openMessagePhotos = \(\) => \{/g) || []).length, 1);
  assert.match(attachmentActionRegistration, /bindMessageAttachmentActions\(\s*chooseMessageCameraButton,\s*chooseMessagePhotosButton,[\s\S]*?openMessagePhotos\s*\);/);
  assert.doesNotMatch(openPhotos, /openMessageCamera|getUserMedia|startCameraPreview/);
  assert.match(openPhotos, /photoInput\.click\(\)/);
  assert.doesNotMatch(openPhotos, /openMessageCamera|getUserMedia|startCameraPreview/);
});

test('l’input Photos refuse tout clic sans intention explicite du bouton Photos', () => {
  const inputGuard = sectionBetween(script, "photoInput?.addEventListener('click'", "photoInput?.addEventListener('change'");
  assert.match(inputGuard, /if \(messagePhotoPickerIntent\) return/);
  assert.match(inputGuard, /event\.preventDefault\(\)/);
  assert.match(inputGuard, /event\.stopImmediatePropagation\(\)/);
  assert.match(openPhotos, /messagePhotoPickerIntent = true/);
  assert.match(openPhotos, /messagePhotoPickerIntent = false/);
});

test('les actions Caméra et Photos arrêtent les autres gestionnaires de clic concurrents', () => {
  assert.match(bindingFunction, /event\.stopImmediatePropagation\(\)/);
  assert.match(bindingFunction, /bindAction\(cameraButton, openCamera\)/);
  assert.match(bindingFunction, /bindAction\(photosButton, openPhotos\)/);
  assert.doesNotMatch(script, /(?:chooseMessageCamera|chooseMessagePhotos)[^\n]*addEventListener\('(pointerdown|touchstart|touchend)'/);
});

test('le gestionnaire réellement lié route Caméra et Photos vers des actions indépendantes', () => {
  const context = {};
  vm.runInNewContext(`
    ${bindingFunction}
    const makeButton = () => {
      const listeners = [];
      return {
        listeners,
        addEventListener(type, listener, options) { listeners.push({ type, listener, options }); },
        dispatchClick() {
          let stopped = false;
          const event = {
            preventDefault() {},
            stopImmediatePropagation() { stopped = true; }
          };
          for (const item of listeners) {
            if (item.type === 'click') item.listener(event);
            if (stopped) break;
          }
        }
      };
    };
    const cameraButton = makeButton();
    const photosButton = makeButton();
    let cameraCalls = 0;
    let photosCalls = 0;
    bindMessageAttachmentActions(cameraButton, photosButton, () => cameraCalls++, () => photosCalls++);
    cameraButton.dispatchClick();
    globalThis.routeResult = { cameraCalls, photosCalls, cameraHandlerCount: cameraButton.listeners.length, photosHandlerCount: photosButton.listeners.length };
    photosButton.dispatchClick();
    globalThis.routeResult.cameraCallsAfterPhotos = cameraCalls;
    globalThis.routeResult.photosCallsAfterPhotos = photosCalls;
  `, context);
  assert.deepEqual({ ...context.routeResult }, {
    cameraCalls: 1,
    photosCalls: 0,
    cameraHandlerCount: 1,
    photosHandlerCount: 1,
    cameraCallsAfterPhotos: 1,
    photosCallsAfterPhotos: 1
  });
});
