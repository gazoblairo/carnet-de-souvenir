const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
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
  'function bindMessageAttachmentAction(',
  '\nfunction registerComposerTripleTap('
);
const openPhotos = sectionBetween(script, 'const openMessagePhotos = () => {', 'const setCameraMode = async mode => {');
const openCamera = sectionBetween(script, 'const openMessageCamera = async () => {', 'const openMessagePhotos = () => {');
const startCamera = sectionBetween(script, 'const startCameraPreview = async (deviceId = null) => {', 'const openMessageCamera = async () => {');
const cameraBinding = attachmentActionRegistration.match(
  /bindMessageAttachmentAction\(chooseMessageCameraButton, \(\) => \{ void openMessageCamera\(\); \}\)/
)?.[0];
const captureCameraPhoto = sectionBetween(
  script,
  'const captureCameraPhoto = async () => {',
  'const resumeCameraPreview = async () => {'
);
const resumeCameraPreview = sectionBetween(
  script,
  'const resumeCameraPreview = async () => {',
  'const startCameraRecording = () => {'
);
const switchCamera = sectionBetween(
  script,
  'const switchCamera = async () => {',
  "cameraDialog?.addEventListener('close'"
);
const cameraDeviceChangeBinding = sectionBetween(
  script,
  "cameraDeviceSelect?.addEventListener('change'",
  "\n  cameraCaptureButton?.addEventListener"
);
const stopCameraPreview = sectionBetween(
  script,
  'const stopCameraPreview = () => {',
  'const clearCameraCapture = () => {'
);
const resetCameraSession = sectionBetween(
  script,
  'const resetCameraSession = () => {',
  'const closeCameraDialog = () => {'
);
const closeCameraDialog = sectionBetween(
  script,
  'const closeCameraDialog = () => {',
  'const startCameraPreview = async (deviceId = null) => {'
);
const addMediaDrafts = sectionBetween(
  script,
  'const addMediaDrafts = (files, type) => {',
  'const addVideoDrafts = async files => {'
);
const sendMediaDrafts = sectionBetween(
  script,
  'const sendMediaDrafts = async (draftsToSend = [...mediaDrafts]) => {',
  "mediaDraftSendButton?.addEventListener('click'"
);
const sendCameraCapture = sectionBetween(
  script,
  'const sendCameraCapture = async () => {',
  "cameraSendButton?.addEventListener('click'"
);

function makeClickButton() {
  return {
    listener: null,
    addCalls: 0,
    removeCalls: 0,
    options: null,
    addEventListener(type, listener, options) {
      assert.equal(type, 'click');
      this.listener = listener;
      this.addCalls += 1;
      this.options = options;
    },
    removeEventListener(type, listener, options) {
      assert.equal(type, 'click');
      assert.equal(options, true);
      if (this.listener === listener) this.listener = null;
      this.removeCalls += 1;
    },
    click() {
      const event = {
        prevented: false,
        stopped: false,
        preventDefault() { this.prevented = true; },
        stopImmediatePropagation() { this.stopped = true; }
      };
      this.listener?.(event);
      return event;
    }
  };
}

test('Caméra et Photos possèdent des contrôles HTML uniques et distincts', () => {
  assert.equal((html.match(/id="chooseMessageCamera"/g) || []).length, 1);
  assert.equal((html.match(/id="chooseMessagePhotos"/g) || []).length, 1);
  assert.match(html, /id="messagePhotosInput"[^>]*multiple/);
  assert.doesNotMatch(html, /<label[^>]+for="(?:chooseMessageCamera|messagePhotosInput)"/);
  assert.doesNotMatch(html, /messageCameraDiagnostics|data-camera-diagnostic/);
});

test('Caméra est liée directement et appelle une fois openMessageCamera', () => {
  assert.ok(cameraBinding, 'un écouteur direct doit être attaché au bouton Caméra');
  assert.match(attachmentActionRegistration, /bindMessageAttachmentAction\(chooseMessageCameraButton,\s*\(\) => \{\s*void openMessageCamera\(\);/);
  assert.doesNotMatch(attachmentActionRegistration, /window\.addEventListener\('click'/);
  assert.doesNotMatch(script, /messageCameraAttachmentClickHandler|messageCameraAttachmentClickListenerBound|routeMessageCameraClick/);
  assert.match(openCamera, /showModal\(\)/);
  assert.match(openCamera, /await startCameraPreview\(cameraDeviceId\)/);
  assert.match(startCamera, /navigator\.mediaDevices\.getUserMedia\(/);
  assert.doesNotMatch(openCamera, /photoInput|messagePhotosInput|\.click\(\)/);
  assert.match(startCamera, /facingMode: \{ ideal: 'environment' \}/);

  const cameraButton = makeClickButton();
  const context = {
    chooseMessageCameraButton: cameraButton,
    photoInput: { click() { context.fileInputCalls.push('messagePhotosInput'); } },
    videoInput: { click() { context.fileInputCalls.push('messageVideosInput'); } },
    musicInput: { click() { context.fileInputCalls.push('messageMusicInput'); } },
    fileInputCalls: [],
    openMessageCamera() {
      context.cameraCalls += 1;
    },
    cameraCalls: 0
  };
  vm.runInNewContext(`
    const messageAttachmentActionListeners = new WeakMap();
    ${bindingFunction}
    ${cameraBinding};
    ${cameraBinding};
  `, context);
  const event = cameraButton.click();
  assert.equal(cameraButton.options, true);
  assert.equal(cameraButton.addCalls, 2);
  assert.equal(cameraButton.removeCalls, 1);
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
  assert.equal(context.cameraCalls, 1);
  assert.deepEqual(context.fileInputCalls, []);
});

test('Photos garde son écouteur direct et ouvre uniquement le sélecteur multiple', () => {
  assert.equal((script.match(/const openMessagePhotos = \(\) => \{/g) || []).length, 1);
  assert.match(attachmentActionRegistration, /bindMessageAttachmentAction\(chooseMessagePhotosButton,\s*openMessagePhotos\)/);
  assert.doesNotMatch(openPhotos, /openMessageCamera|getUserMedia|startCameraPreview/);
  assert.match(openPhotos, /photoInput\.click\(\)/);
  assert.doesNotMatch(openPhotos, /openMessageCamera|getUserMedia|startCameraPreview/);

  const photosButton = makeClickButton();
  const context = {
    chooseMessagePhotosButton: photosButton,
    photoInput: { click() { context.fileInputCalls.push('messagePhotosInput'); } },
    videoInput: { click() { context.fileInputCalls.push('messageVideosInput'); } },
    musicInput: { click() { context.fileInputCalls.push('messageMusicInput'); } },
    attachmentDialog: { open: true, close() { this.open = false; } },
    showToast() { context.toastCalls += 1; },
    fileInputCalls: [],
    toastCalls: 0,
    cameraCalls: 0
  };
  vm.runInNewContext(`
    const messageAttachmentActionListeners = new WeakMap();
    ${bindingFunction}
    ${openPhotos}
    bindMessageAttachmentAction(chooseMessagePhotosButton, openMessagePhotos);
    bindMessageAttachmentAction(chooseMessagePhotosButton, openMessagePhotos);
  `, context);
  const event = photosButton.click();
  assert.equal(photosButton.addCalls, 2);
  assert.equal(photosButton.removeCalls, 1);
  assert.equal(event.prevented, true);
  assert.equal(event.stopped, true);
  assert.deepEqual(context.fileInputCalls, ['messagePhotosInput']);
  assert.equal(context.cameraCalls, 0);
  assert.equal(context.attachmentDialog.open, false);
});

test('une erreur caméra est affichée sans ouvrir un sélecteur de fichiers', async () => {
  const errorMessages = [];
  const fileInputCalls = [];
  const context = {
    navigator: {
      mediaDevices: {
        async getUserMedia() {
          context.getUserMediaCalls += 1;
          throw Object.assign(new Error('Permission refusée'), { name: 'NotAllowedError' });
        }
      }
    },
    window: { isSecureContext: true },
    cameraMode: 'photo',
    cameraStream: null,
    cameraOpeningRequestId: null,
    cameraRequestId: 0,
    cameraDeviceId: null,
    cameraDialog: {
      open: false,
      showModal() { this.open = true; }
    },
    attachmentDialog: {
      open: true,
      close() { this.open = false; }
    },
    cameraVideo: { hidden: true, srcObject: null },
    cameraPlaceholder: { hidden: false },
    cameraLiveControls: { hidden: true },
    cameraReviewControls: { hidden: false },
    cameraTitle: { textContent: '' },
    cameraSwitchButton: { hidden: false },
    cameraDeviceSelect: { hidden: true, replaceChildren() {} },
    cameraDevices: [],
    cameraIsMobile: false,
    photoInput: { click() { fileInputCalls.push('messagePhotosInput'); } },
    getUserMediaCalls: 0,
    clearCameraCapture() {},
    updateCameraControls() {},
    setCameraError(message) { errorMessages.push(message); },
    setCameraStatus() {},
    stopCameraPreview() {},
    getMessageCameraErrorMessage: name => `Accès caméra refusé (${name}).`
  };
  const openCameraAndPreview = vm.runInNewContext(
    `${startCamera}\n${openCamera}\nopenMessageCamera`,
    context
  );

  await openCameraAndPreview();

  assert.equal(context.getUserMediaCalls, 1);
  assert.equal(context.cameraDialog.open, true);
  assert.equal(context.attachmentDialog.open, false);
  assert.ok(errorMessages.includes('Accès caméra refusé (NotAllowedError).'));
  assert.deepEqual(fileInputCalls, []);
});

test('aucun gestionnaire ou élément HTML ne peut déclencher l’input Photos depuis Caméra', () => {
  assert.doesNotMatch(script, /photoInput\?\.addEventListener\('click'/);
  assert.doesNotMatch(script, /messagePhotoPickerIntent/);
  assert.equal((openPhotos.match(/photoInput\.click\(\)/g) || []).length, 1);
  assert.match(openPhotos, /photoInput\.click\(\)/);
  assert.doesNotMatch(openCamera, /photoInput|messagePhotosInput|\.click\(\)/);
  assert.doesNotMatch(html, /<label[^>]+for="(?:chooseMessageCamera|messagePhotosInput)"/);
});

test('les actions Caméra et Photos utilisent uniquement leurs écouteurs directs', () => {
  assert.match(bindingFunction, /event\.stopImmediatePropagation\(\)/);
  assert.match(attachmentActionRegistration, /bindMessageAttachmentAction\(chooseMessageCameraButton/);
  assert.match(attachmentActionRegistration, /bindMessageAttachmentAction\(chooseMessagePhotosButton/);
  assert.doesNotMatch(attachmentActionRegistration, /window\.addEventListener\('click'/);
  assert.match(attachmentActionRegistration, /if \(!bindMessageAttachmentAction\(chooseMessageCameraButton,[\s\S]*?console\.error\('The message Camera button is unavailable/);
  assert.match(attachmentActionRegistration, /if \(!bindMessageAttachmentAction\(chooseMessagePhotosButton,[\s\S]*?console\.error\('The message Photos button is unavailable/);
  assert.doesNotMatch(script, /(?:chooseMessageCamera|chooseMessagePhotos)[^\n]*addEventListener\('(pointerdown|touchstart|touchend)'/);
});

test('les appareils peuvent être sélectionnés sur ordinateur et la caméra est arrêtée à Échap', () => {
  assert.match(html, /id="messageCameraDeviceSelect"[^>]*hidden/);
  assert.match(startCamera, /cameraDeviceSelect\.appendChild\(option\)/);
  assert.match(script, /cameraDeviceSelect\?\.addEventListener\('change'/);
  assert.match(script, /deviceId: \{ exact: deviceId \}/);
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*?\.message-camera-dialog\s*\{[^}]*height:\s*100vh;[^}]*height:\s*100dvh;/);
  assert.match(script, /cameraDialog\?\.addEventListener\('cancel'[\s\S]*?closeCameraDialog\(\)/);
  assert.match(script, /cameraDialog\?\.addEventListener\('close', \(\) => \{\s*if \(!cameraDialog\.open\) resetCameraSession\(\)/);
});

test('la liste des webcams Windows relance le flux avec la caméra sélectionnée', () => {
  const previewRequests = [];
  const deviceSelect = {
    value: 'webcam-front',
    addEventListener(type, listener) {
      assert.equal(type, 'change');
      this.listener = listener;
    }
  };
  const context = {
    cameraDeviceSelect: deviceSelect,
    cameraDeviceId: 'webcam-front',
    startCameraPreview(deviceId) { previewRequests.push(deviceId); }
  };
  vm.runInNewContext(cameraDeviceChangeBinding, context);

  deviceSelect.listener();
  assert.deepEqual(previewRequests, []);
  deviceSelect.value = 'webcam-back';
  deviceSelect.listener();
  assert.equal(context.cameraDeviceId, 'webcam-back');
  assert.deepEqual(previewRequests, ['webcam-back']);
});

test('la capture crée un aperçu JPEG, arrête le flux et affiche la confirmation', async () => {
  const track = { stopCalls: 0, stop() { this.stopCalls += 1; } };
  const stream = { getTracks: () => [track] };
  const blob = { size: 12, type: 'image/jpeg' };
  let drawnFrame = null;
  const canvas = {
    width: 0,
    height: 0,
    getContext(type, options) {
      assert.equal(type, '2d');
      assert.equal(options.alpha, false);
      return { drawImage: (...args) => { drawnFrame = args; } };
    },
    toBlob(callback, type, quality) {
      assert.equal(type, 'image/jpeg');
      assert.equal(quality, 0.92);
      callback(blob);
    }
  };
  class TestFile {
    constructor(parts, name, options) {
      this.parts = parts;
      this.name = name;
      this.type = options.type;
      this.lastModified = options.lastModified;
    }
  }
  const context = {
    cameraMode: 'photo',
    cameraStream: stream,
    cameraRequestId: 7,
    cameraOpeningRequestId: null,
    cameraDialog: { open: true },
    cameraVideo: {
      videoWidth: 1280,
      videoHeight: 720,
      srcObject: stream,
      hidden: false,
      pause() {}
    },
    cameraCaptureButton: { disabled: false },
    cameraCapturePreview: {
      src: '',
      hidden: true,
      removeAttribute() {}
    },
    cameraRecordingPreview: null,
    cameraPlaceholder: { hidden: false },
    cameraLiveControls: { hidden: false },
    cameraReviewControls: { hidden: true },
    cameraTitle: { textContent: '' },
    document: { createElement: tag => {
      assert.equal(tag, 'canvas');
      return canvas;
    } },
    File: TestFile,
    URL: { createObjectURL: file => `blob:${file.name}`, revokeObjectURL() {} },
    setCameraError(message) { context.cameraError = message; },
    updateCameraControls() {}
  };
  vm.runInNewContext(`
    ${stopCameraPreview}
    ${captureCameraPhoto}
    globalThis.capture = captureCameraPhoto;
    globalThis.capturedFile = () => capturedCameraFile;
  `, context);

  await context.capture();

  const photo = context.capturedFile();
  assert.equal(canvas.width, 1280);
  assert.equal(canvas.height, 720);
  assert.equal(drawnFrame[0], context.cameraVideo);
  assert.deepEqual(Array.from(drawnFrame.slice(1)), [0, 0, 1280, 720]);
  assert.equal(photo.type, 'image/jpeg');
  assert.match(photo.name, /^photo-\d+\.jpg$/);
  assert.equal(context.cameraCapturePreview.src, `blob:${photo.name}`);
  assert.equal(context.cameraCapturePreview.hidden, false);
  assert.equal(context.cameraLiveControls.hidden, true);
  assert.equal(context.cameraReviewControls.hidden, false);
  assert.equal(context.cameraTitle.textContent, 'Aperçu de la photo');
  assert.equal(track.stopCalls, 1);
  assert.equal(context.cameraStream, null);
});

test('le changement de caméra arrête l’ancien flux et la fermeture arrête le nouveau', async () => {
  const streamRecords = ['front', 'rear'].map(deviceId => {
    const track = {
      stopCalls: 0,
      stop() { this.stopCalls += 1; },
      getSettings: () => ({ deviceId })
    };
    return { track, stream: {
      getTracks: () => [track],
      getVideoTracks: () => [track],
      getAudioTracks: () => []
    } };
  });
  const streams = [...streamRecords];
  const requests = [];
  const context = {
    navigator: {
      userAgentData: { mobile: true },
      mediaDevices: {
        async getUserMedia(constraints) {
          if (requests.length) assert.equal(streamRecords[0].track.stopCalls, 1);
          requests.push(constraints);
          return streams.shift().stream;
        },
        async enumerateDevices() {
          return [
            { deviceId: 'front', kind: 'videoinput', label: 'Caméra avant' },
            { deviceId: 'rear', kind: 'videoinput', label: 'Caméra arrière' }
          ];
        }
      }
    },
    window: {},
    document: { createElement: () => ({}) },
    cameraMode: 'photo',
    cameraRequestId: 0,
    cameraOpeningRequestId: null,
    cameraStream: null,
    cameraDevices: [],
    cameraDeviceId: null,
    cameraIsMobile: true,
    cameraRecordingSession: null,
    cameraRecordingTimer: null,
    cameraDialog: { open: true, close() { this.open = false; } },
    cameraVideo: { hidden: true, srcObject: null, pause() {}, async play() {} },
    cameraPlaceholder: { hidden: false },
    cameraSwitchButton: { hidden: true, disabled: false },
    cameraDeviceSelect: {
      hidden: true,
      disabled: false,
      options: [],
      replaceChildren() { this.options = []; },
      appendChild(option) { this.options.push(option); },
      set value(value) { this.selected = value; }
    },
    cameraCaptureButton: { disabled: true, hidden: false },
    cameraStartRecordingButton: { disabled: true, hidden: true },
    cameraStopRecordingButton: { disabled: true, hidden: true },
    cameraRecordingTime: { hidden: true, textContent: '0:00' },
    cameraModeButtons: [],
    cameraTitle: { textContent: 'Caméra' },
    cameraLiveControls: { hidden: false },
    cameraReviewControls: { hidden: true },
    clearCameraCapture() {},
    discardCameraRecording() {},
    setCameraError() {},
    setCameraStatus() {},
    refreshCameraPermission: async () => {},
    getMessageCameraErrorMessage: name => `Erreur caméra : ${name}`,
    updateCameraControls() {}
  };
  vm.runInNewContext(`
    ${stopCameraPreview}
    ${startCamera}
    ${switchCamera}
    ${resetCameraSession}
    ${closeCameraDialog}
    globalThis.start = startCameraPreview;
    globalThis.switch = switchCamera;
    globalThis.close = closeCameraDialog;
  `, context);

  await context.start();
  assert.equal(context.cameraDeviceSelect.hidden, true);
  assert.equal(context.cameraSwitchButton.hidden, false);
  assert.deepEqual(JSON.parse(JSON.stringify(requests[0].video)), {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1280 },
    height: { ideal: 720 }
  });
  await context.switch();
  assert.equal(requests.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(requests[1].video)), {
    deviceId: { exact: 'rear' },
    width: { ideal: 1280 },
    height: { ideal: 720 }
  });
  assert.equal(context.cameraVideo.srcObject, context.cameraStream);
  assert.equal(context.cameraDeviceId, 'rear');
  assert.equal(context.cameraSwitchButton.hidden, false);
  assert.equal(streamRecords[0].track.stopCalls, 1);
  assert.equal(streamRecords[1].track.stopCalls, 0);

  context.close();
  assert.equal(context.cameraDialog.open, false);
  assert.equal(context.cameraStream, null);
  assert.equal(context.cameraVideo.srcObject, null);
  assert.equal(streamRecords[0].track.stopCalls, 1);
  assert.equal(streamRecords[1].track.stopCalls, 1);
  assert.equal(context.cameraDeviceSelect.hidden, true);
});

test('la photo caméra traverse le pipeline image existant et les formats invalides sont rejetés', async () => {
  const photo = {
    name: 'photo-1.jpg',
    type: 'image/jpeg',
    size: 1024,
    slice() { return { size: this.size, type: this.type }; }
  };
  const invalidFile = { name: 'document.txt', type: 'text/plain', size: 10 };
  const mediaDrafts = [];
  const sentMedia = [];
  const context = {
    capturedCameraFile: photo,
    mediaDrafts,
    messageMediaDraftSequence: 0,
    mediaDraftPanel: { scrollIntoView() {} },
    mediaDraftList: {},
    mediaDraftSendButton: { disabled: false },
    activeReplyMessageId: 'reply-1',
    cameraDialog: { open: true },
    URL: {
      createObjectURL: () => 'blob:camera-photo',
      revokeObjectURL(url) { context.revokedUrls.push(url); }
    },
    revokedUrls: [],
    navigator: { onLine: true },
    window: {
      MessageModule: {
        async sendMediaFiles(...args) {
          sentMedia.push(args);
          return { saved: true, messages: [{ id: 'queued-photo' }], errors: [] };
        }
      }
    },
    closeCameraDialog() {
      context.cameraDialog.open = false;
      context.capturedCameraFile = null;
    },
    renderMediaDrafts() {},
    showToast(message) { context.toast = message; }
  };
  vm.runInNewContext(`
    ${addMediaDrafts}
    ${sendMediaDrafts}
    ${sendCameraCapture}
    globalThis.addDrafts = addMediaDrafts;
    globalThis.sendCapture = sendCameraCapture;
  `, context);

  const invalidDrafts = context.addDrafts([invalidFile], 'image');
  assert.equal(invalidDrafts.length, 0);
  assert.match(context.toast, /Format non pris en charge/);
  await context.sendCapture();

  assert.equal(sentMedia.length, 1);
  assert.equal(sentMedia[0][0][0], photo);
  assert.equal(sentMedia[0][1], 'image');
  assert.equal(sentMedia[0][2], 'reply-1');
  assert.deepEqual(Array.from(sentMedia[0][3]), []);
  assert.equal(context.cameraDialog.open, false);
  assert.equal(context.mediaDrafts.length, 0);
  assert.deepEqual(context.revokedUrls, ['blob:camera-photo']);
  assert.match(context.toast, /conversation/);
});

test('un appareil sans caméra reçoit un message clair sans ouvrir de sélecteur', () => {
  const cameraErrorMessages = sectionBetween(
    script,
    'function getMessageCameraErrorMessage(',
    '\nfunction getCameraRecordingMimeType('
  );
  const context = {};
  vm.runInNewContext(`
    ${cameraErrorMessages}
    globalThis.cameraErrorMessage = getMessageCameraErrorMessage('NotFoundError', true);
  `, context);
  assert.equal(context.cameraErrorMessage, 'Aucune caméra n’est disponible sur cet appareil.');
  assert.doesNotMatch(openCamera, /photoInput|messagePhotosInput|\\.click\\(\\)/);
});
