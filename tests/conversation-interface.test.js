const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8');
const translations = fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8');
const calls = fs.readFileSync(path.join(root, 'js/calls.js'), 'utf8');
const stickers = fs.readFileSync(path.join(root, 'js/stickers.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
const vercelIgnore = fs.readFileSync(path.join(root, '.vercelignore'), 'utf8');

function getFunctionSource(name) {
  const match = script.match(new RegExp(`(?:async\\s+)?function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`));
  assert.ok(match, `la fonction ${name} doit exister`);
  return match[0];
}

function createBubblePaletteHarness() {
  const defaults = script.match(/const MESSAGE_BUBBLE_COLOR_DEFAULTS = Object\.freeze\(\{[^;]*\);/)?.[0];
  const fields = script.match(/const MESSAGE_BUBBLE_COLOR_FIELDS = Object\.freeze\(\[[^;]*\);/)?.[0];
  const palettes = script.match(/const MESSAGE_BUBBLE_PALETTES = Object\.freeze\(\{[\s\S]*?\n\}\);/)?.[0];
  assert.ok(defaults && fields && palettes, 'les définitions des couleurs doivent exister');

  let activeAccount = 'account-a';
  const stores = new Map();
  const localDataScope = {
    getContext: () => activeAccount ? { kind: 'account', accountId: activeAccount } : null,
    isCurrent: context => !!activeAccount && context?.accountId === activeAccount,
    read(key, fallback) {
      return stores.get(activeAccount)?.[key] ?? fallback;
    },
    write(key, value) {
      const state = stores.get(activeAccount) || {};
      state[key] = JSON.parse(JSON.stringify(value));
      stores.set(activeAccount, state);
      return true;
    }
  };
  const buttons = [];
  const paletteContainers = {
    sent: { replaceChildren(...children) { this.children = children; buttons.push(...children); } },
    received: { replaceChildren(...children) { this.children = children; buttons.push(...children); } }
  };
  const outputs = ['sent', 'received'].map(key => ({
    dataset: { messageBubbleCurrent: key },
    textContent: ''
  }));
  const threadProperties = {};
  const thread = { style: { setProperty: (key, value) => { threadProperties[key] = value; } } };
  const previewProperties = [{}, {}];
  const previews = previewProperties.map(properties => ({
    style: { setProperty: (key, value) => { properties[key] = value; } }
  }));
  const document = {
    documentElement: { dataset: { theme: 'light' } },
    getElementById(id) {
      if (id === 'modernMessagesList') return thread;
      if (id === 'resetMessageBubbleColors') return { disabled: false };
      if (id === 'messageBubbleLivePreview') return previews[0];
      if (id === 'messageVoiceLivePreview') return previews[1];
      return null;
    },
    querySelector(selector) {
      const match = selector.match(/data-message-bubble-palette="(sent|received)"/);
      return match ? paletteContainers[match[1]] : null;
    },
    querySelectorAll(selector) {
      if (selector === '[data-message-bubble-option]') return buttons;
      if (selector === '[data-message-bubble-current]') return outputs;
      return [];
    },
    createElement(tagName) {
      return {
        tagName,
        dataset: {},
        style: { setProperty() {} },
        attributes: {},
        children: [],
        listeners: {},
        setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(name, callback) { this.listeners[name] = callback; },
        append(...children) { this.children.push(...children); },
        appendChild(child) { this.children.push(child); }
      };
    }
  };
  const context = {
    window: { LocalDataScope: localDataScope },
    document
  };
  vm.runInNewContext([
    defaults,
    fields,
    palettes,
    getFunctionSource('getMessageBubbleColors'),
    getFunctionSource('messageColorMix'),
    getFunctionSource('messageColorLuminance'),
    getFunctionSource('messageColorContrast'),
    getFunctionSource('chooseMessageForeground'),
    getFunctionSource('applyMessageBubbleColors'),
    getFunctionSource('saveMessageBubbleColor'),
    getFunctionSource('renderMessageBubblePalettes'),
    getFunctionSource('resetMessageBubbleColors')
  ].join('\n'), context);
  return {
    buttons,
    context,
    document,
    outputs,
    previewProperties,
    stores,
    threadProperties,
    setActiveAccount(account) { activeAccount = account; },
    getStoredColors(account) { return stores.get(account)?.bubbleColors; },
    getPaletteData() {
      return JSON.parse(vm.runInNewContext('JSON.stringify(MESSAGE_BUBBLE_PALETTES)', context));
    }
  };
}

test('la zone de jumelage reste visible et le code affiché vient du serveur', () => {
  assert.match(html, /id="messagesPairingBlock"/);
  assert.match(html, /id="joinPartnerTriggerBtn"/);
  assert.match(html, /id="partnerCodeInput"/);
  assert.doesNotMatch(css, /#messages \.messages-v2-pairing,\s*#messages \.messages-v2-gate/);
  assert.match(script, /client\.rpc\('create_couple_invitation'\)/);
  assert.match(script, /typeof data === 'string' \? data\.trim\(\) : ''/);
  assert.match(script, /state\.invitationCode \|\| 'Appuyez sur/);
  assert.doesNotMatch(script, /pairingCodeDisplay[\s\S]{0,200}state\.myCode/);
});

test('la bannière hors ligne supprimée ne revient ni dans le HTML ni dans le CSS', () => {
  assert.doesNotMatch(html, /offlineBanner|offline-banner|Mode hors ligne — Vos données sont sauvegardées localement/);
  assert.doesNotMatch(css, /\.offline-banner/);
});

test('le compositeur contient un contrôle vocal et une préécoute annulable', () => {
  assert.match(html, /id="messageSendBtn"[^>]*data-mode="record"/);
  assert.match(html, /class="voice-recording-visualizer" aria-hidden="true"[\s\S]*?<span><\/span>/);
  assert.match(html, /id="voiceRecordingPreview" controls/);
  assert.match(html, /id="voiceRecordingCancel"/);
  assert.match(css, /#messages \.message-voice-attachment audio/);
  assert.match(css, /#messages \.messages-v2-composer \.composer-area \.message-send-btn\[data-mode="record"\]/);
  assert.match(css, /#messages \.messages-v2-composer:has\(#messageSendBtn\[data-mode="recording"\]\) \.voice-recording-panel/);
  assert.match(css, /#messages \.messages-v2-composer:has\(#messageSendBtn\[data-mode="voice-sending"\]\) \.voice-recording-visualizer/);
  assert.match(css, /#messages \.voice-recording-panel\[hidden\]\s*\{\s*display:\s*none;/);
  assert.match(script, /btn\.dataset\.mode = 'voice-sending'/);
});

test('les gestes du compositeur ouvrent le menu rapide ou la caméra sans envoi implicite', () => {
  assert.match(html, /id="messageCameraDialog"[^>]*aria-labelledby="messageCameraTitle"/);
  assert.doesNotMatch(html, /id="messageCameraInput"/);
  assert.match(script, /composer\.addEventListener\('pointerdown'/);
  assert.match(script, /document\.addEventListener\('pointermove'/);
  assert.match(script, /document\.addEventListener\('pointercancel'/);
  assert.match(script, /document\.getElementById\('chooseMessageStickers'\);[\s\S]*?stickerTrigger\.click\(\)/);
  assert.match(script, /registerComposerTripleTap\(composerTapState, event, Date\.now\(\)\)[\s\S]*?openComposerCamera\(\)/);
  assert.doesNotMatch(script, /event\.detail >= 3/);
  assert.match(script, /registerComposerTripleTap\(composerTapState, event, Date\.now\(\)\)/);
  assert.match(script, /navigator\.mediaDevices\?\.getUserMedia/);
  assert.match(script, /const openComposerCamera = \(\) => \{[\s\S]*?void openMessageCamera\(\)/);
  assert.match(script, /window\.MessageModule\?\.sendMediaFiles\?\.\(/);
  assert.doesNotMatch(script, /cameraInput|messageCameraInput/);

  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('canUseComposerGesture')}
    ${getFunctionSource('registerComposerTripleTap')}
    const empty = { value: '', selectionStart: 0, selectionEnd: 0 };
    const typed = { value: 'bonjour', selectionStart: 7, selectionEnd: 7 };
    const selected = { value: '', selectionStart: 0, selectionEnd: 1 };
    const mouseTaps = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const touchTaps = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const doubleTaps = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const delayedTaps = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const distantTaps = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const slowTaps = { count: 0, startedAt: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const tap = (state, pointerType, time, x = 20) => registerComposerTripleTap(state, { pointerType, clientX: x, clientY: 20 }, time);
    globalThis.gestureTestResult = {
      blankAllowed: canUseComposerGesture(empty, 0, 2000, false),
      typedBlocked: canUseComposerGesture(typed, 0, 2000, false),
      selectedBlocked: canUseComposerGesture(selected, 0, 2000, false),
      keyboardBlocked: canUseComposerGesture(empty, 1500, 2000, false),
      composingBlocked: canUseComposerGesture(empty, 0, 2000, true),
      mouseFirstTap: tap(mouseTaps, 'mouse', 100),
      mouseSecondTap: tap(mouseTaps, 'mouse', 300),
      mouseThirdTap: tap(mouseTaps, 'mouse', 500),
      touchFirstTap: tap(touchTaps, 'touch', 100),
      touchSecondTap: tap(touchTaps, 'touch', 300),
      touchThirdTap: tap(touchTaps, 'touch', 500),
      touchAfterReset: tap(touchTaps, 'touch', 600),
      doubleTapFirst: tap(doubleTaps, 'touch', 100),
      doubleTapSecond: tap(doubleTaps, 'touch', 300),
      delayedFirstTap: tap(delayedTaps, 'touch', 100),
      delayedSecondTap: tap(delayedTaps, 'touch', 1000),
      distantFirstTap: tap(distantTaps, 'touch', 100),
      distantSecondTap: tap(distantTaps, 'touch', 200, 100),
      slowFirstTap: tap(slowTaps, 'touch', 100),
      slowSecondTap: tap(slowTaps, 'touch', 500),
      slowThirdTap: tap(slowTaps, 'touch', 1501)
    };
  `, context);
  assert.equal(context.gestureTestResult.blankAllowed, true);
  assert.equal(context.gestureTestResult.typedBlocked, false);
  assert.equal(context.gestureTestResult.selectedBlocked, false);
  assert.equal(context.gestureTestResult.keyboardBlocked, false);
  assert.equal(context.gestureTestResult.composingBlocked, false);
  assert.equal(context.gestureTestResult.mouseFirstTap, false);
  assert.equal(context.gestureTestResult.mouseSecondTap, false);
  assert.equal(context.gestureTestResult.mouseThirdTap, true);
  assert.equal(context.gestureTestResult.touchFirstTap, false);
  assert.equal(context.gestureTestResult.touchSecondTap, false);
  assert.equal(context.gestureTestResult.touchThirdTap, true);
  assert.equal(context.gestureTestResult.touchAfterReset, false);
  assert.equal(context.gestureTestResult.doubleTapFirst, false);
  assert.equal(context.gestureTestResult.doubleTapSecond, false);
  assert.equal(context.gestureTestResult.delayedFirstTap, false);
  assert.equal(context.gestureTestResult.delayedSecondTap, false);
  assert.equal(context.gestureTestResult.distantFirstTap, false);
  assert.equal(context.gestureTestResult.distantSecondTap, false);
  assert.equal(context.gestureTestResult.slowFirstTap, false);
  assert.equal(context.gestureTestResult.slowSecondTap, false);
  assert.equal(context.gestureTestResult.slowThirdTap, false);
});

test('le menu rapide remplace tous les contrôles du compositeur et garde les deux actions accessibles', () => {
  const composerMarkup = html.match(/<div class="composer-area" id="composerArea">[\s\S]*?<div class="message-heartburst"/)?.[0];
  assert.ok(composerMarkup, 'la zone du compositeur doit exister');
  assert.match(composerMarkup, /<div class="composer-controls" id="composerControls">[\s\S]*id="messageComposer"[\s\S]*id="messageSendBtn"/);
  assert.match(composerMarkup, /id="composerQuickMenu"[^>]*aria-hidden="true" inert hidden/);
  assert.match(composerMarkup, /id="composerPasteButton"[^>]*type="button"/);
  assert.match(composerMarkup, /id="composerStickersButton"[^>]*type="button"/);
  assert.equal((composerMarkup.match(/class="composer-quick-action /g) || []).length, 2);
  assert.match(composerMarkup, /data-i18n="chat\.paste"/);
  assert.match(composerMarkup, /data-i18n="chat\.stickers"/);
  assert.match(css, /#messages \.composer-area\.has-quick-actions \.composer-controls\s*\{[^}]*visibility:\s*hidden/);
  assert.match(css, /#messages \.composer-quick-menu\s*\{[^}]*position:\s*absolute[^}]*grid-template-columns:\s*repeat\(2/);
  assert.match(css, /#messages \.composer-quick-action--stickers svg/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?#messages \.composer-quick-menu/);
  assert.match(script, /composerLongPressTimer = window\.setTimeout\(\(\) => \{\s*if \(composerPress === press\) openComposerQuickMenu\(\);\s*\}, 540\)/);
  assert.match(script, /composer\.addEventListener\('contextmenu'[\s\S]*?openComposerQuickMenu\(\)[\s\S]*?composerPress\?\.longPressTriggered/);
  assert.match(script, /composerStickersButton\?\.addEventListener\('click'[\s\S]*?stickerTrigger\.click\(\)/);

  for (const key of [
    'chat.composerQuickActions',
    'chat.paste',
    'chat.stickers',
    'chat.clipboardEmpty',
    'chat.clipboardUnavailable',
    'chat.stickersUnavailable'
  ]) {
    assert.equal(Array.from(translations.matchAll(new RegExp(`'${key}':`, 'g'))).length, 8, `${key} doit exister dans les huit langues`);
  }
});

test('l’ouverture et la fermeture du menu rapide masquent les contrôles et les retirent du parcours clavier', () => {
  function createNode() {
    const attributes = new Map();
    const classes = new Set();
    return {
      attributes,
      classes,
      hidden: true,
      classList: {
        toggle(name, force) {
          if (force) classes.add(name);
          else classes.delete(name);
        },
        remove(name) { classes.delete(name); }
      },
      toggleAttribute(name, force) {
        if (force) attributes.set(name, '');
        else attributes.delete(name);
      },
      setAttribute(name, value) { attributes.set(name, value); }
    };
  }
  const composerArea = createNode();
  const controls = createNode();
  const menu = createNode();
  const context = {};
  vm.runInNewContext(getFunctionSource('setComposerQuickActionMenuOpen'), context);

  assert.equal(context.setComposerQuickActionMenuOpen(composerArea, controls, menu, true), true);
  assert.equal(composerArea.classes.has('has-quick-actions'), true);
  assert.equal(controls.attributes.has('inert'), true);
  assert.equal(menu.hidden, false);
  assert.equal(menu.attributes.has('inert'), false);
  assert.equal(menu.attributes.get('aria-hidden'), 'false');

  assert.equal(context.setComposerQuickActionMenuOpen(composerArea, controls, menu, false), true);
  assert.equal(composerArea.classes.has('has-quick-actions'), false);
  assert.equal(controls.attributes.has('inert'), false);
  assert.equal(menu.hidden, true);
  assert.equal(menu.attributes.has('inert'), true);
  assert.equal(menu.attributes.get('aria-hidden'), 'true');
});

test('le collage insère uniquement du texte à la sélection et gère les refus du presse-papiers', async () => {
  const composer = {
    value: 'Bonjour monde',
    selectionStart: 8,
    selectionEnd: 13,
    setRangeText(text, start, end, selectionMode) {
      this.value = `${this.value.slice(0, start)}${text}${this.value.slice(end)}`;
      this.selectionStart = start + text.length;
      this.selectionEnd = this.selectionStart;
      this.range = { text, start, end, selectionMode };
    },
    dispatchEvent(event) { this.dispatchedEvent = event; },
    focus(options) { this.focusOptions = options; }
  };
  const context = vm.createContext({ Event });
  vm.runInContext(getFunctionSource('insertTextAtComposerSelection'), context);
  assert.equal(context.insertTextAtComposerSelection(composer, 'tout le monde'), true);
  assert.equal(composer.value, 'Bonjour tout le monde');
  assert.deepEqual(composer.range, { text: 'tout le monde', start: 8, end: 13, selectionMode: 'end' });
  assert.equal(composer.dispatchedEvent.type, 'input');
  assert.equal(composer.dispatchedEvent.bubbles, true);
  assert.equal(composer.focusOptions.preventScroll, true);

  const unchanged = { value: 'Texte conservé', selectionStart: 5, selectionEnd: 5 };
  assert.equal(context.insertTextAtComposerSelection(unchanged, ''), false);
  assert.equal(unchanged.value, 'Texte conservé');

  vm.runInContext(getFunctionSource('readComposerClipboardText'), context);
  assert.equal(await context.readComposerClipboardText({ async readText() { return 'collé'; } }), 'collé');
  assert.equal(await context.readComposerClipboardText({ async readText() { return ''; } }), '');
  await assert.rejects(() => context.readComposerClipboardText({
    async readText() { throw new Error('permission refusée'); }
  }), /permission refusée/);
  assert.throws(() => context.readComposerClipboardText(null), /unavailable/);
  const pasteHandlerStart = script.indexOf('const pasteFromComposerClipboard = async () => {');
  const pasteHandlerEnd = script.indexOf('\n  };', pasteHandlerStart);
  const pasteHandler = script.slice(pasteHandlerStart, pasteHandlerEnd);
  assert.match(pasteHandler, /chat\.clipboardEmpty/);
  assert.match(pasteHandler, /showClipboardUnavailable\(\)/);
  assert.match(script, /chat\.clipboardUnavailable/);
  assert.doesNotMatch(pasteHandler, /sendTextMessage|sendMediaFiles/);
});

test('la caméra gère les permissions, les appareils absents et les contextes non sécurisés', () => {
  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('getMessageCameraErrorMessage')}
    globalThis.cameraErrors = {
      insecure: getMessageCameraErrorMessage('', false),
      unsupported: getMessageCameraErrorMessage('NotSupportedError', true),
      denied: getMessageCameraErrorMessage('NotAllowedError', true),
      missing: getMessageCameraErrorMessage('NotFoundError', true),
      busy: getMessageCameraErrorMessage('NotReadableError', true)
    };
  `, context);
  assert.match(context.cameraErrors.insecure, /HTTPS ou sur localhost/);
  assert.match(context.cameraErrors.unsupported, /navigateur ne prend pas en charge/);
  assert.match(context.cameraErrors.denied, /paramètres du site/);
  assert.match(context.cameraErrors.missing, /Aucune caméra/);
  assert.match(context.cameraErrors.busy, /déjà utilisée/);
  assert.match(script, /facingMode: \{ ideal: 'environment' \}/);
  assert.match(script, /deviceId: \{ exact: deviceId \}/);
  assert.match(script, /if \(cameraDialog\.open \|\| cameraStream \|\| cameraOpeningRequestId !== null\) return/);
  assert.match(script, /cameraOpeningRequestId = requestId/);
  assert.match(script, /cameraStream\?\.getTracks\?\.\(\)\.forEach\(track => track\.stop\(\)\)/);
  assert.match(script, /cameraVideo\.srcObject = null/);
});

test('les formats et le chronomètre de la caméra vidéo suivent les capacités du navigateur', () => {
  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('getCameraRecordingMimeType')}
    ${getFunctionSource('getCameraRecordingExtension')}
    ${getFunctionSource('formatCameraRecordingTime')}
    class MockMediaRecorder {}
    MockMediaRecorder.isTypeSupported = type => type === 'video/webm;codecs=vp8,opus';
    globalThis.cameraRecordingHelpers = {
      supportedType: getCameraRecordingMimeType(MockMediaRecorder),
      unsupportedType: getCameraRecordingMimeType({ isTypeSupported: () => false }),
      noProbeType: getCameraRecordingMimeType(class MockWithoutProbe {}),
      webmExtension: getCameraRecordingExtension('video/webm;codecs=vp8,opus'),
      mp4Extension: getCameraRecordingExtension('video/mp4'),
      unsupportedExtension: getCameraRecordingExtension('video/quicktime'),
      duration: formatCameraRecordingTime(6000000)
    };
  `, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.cameraRecordingHelpers)), {
    supportedType: 'video/webm;codecs=vp8,opus',
    unsupportedType: '',
    noProbeType: '',
    webmExtension: 'webm',
    mp4Extension: 'mp4',
    unsupportedExtension: '',
    duration: '100:00'
  });
});

test('la capture caméra permet la reprise, l’annulation et l’envoi via le brouillon existant', () => {
  for (const id of ['messageCameraVideo', 'captureMessagePhoto', 'switchMessageCamera', 'retakeMessagePhoto', 'cancelMessagePhoto', 'sendMessageCameraPhoto', 'closeMessageCamera']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(script, /canvas\.toBlob\(resolve, 'image\/jpeg', 0\.92\)/);
  assert.match(script, /capturedCameraFile = new File\(\[blob\]/);
  assert.match(script, /cameraRetakeButton\?\.addEventListener\('click', \(\) => \{ void resumeCameraPreview\(\); \}\)/);
  assert.match(script, /cameraCancelButton\?\.addEventListener\('click', closeCameraDialog\)/);
  assert.match(script, /cameraSendButton\?\.addEventListener\('click', \(\) => \{ void sendCameraCapture\(\); \}\)/);
  assert.match(script, /const sendCameraCapture = async \(\) => \{[\s\S]*?addMediaDrafts\(\[capturedCameraFile\], 'image'\)[\s\S]*?sendMediaDrafts\(\[draft\]\)/);
});

test('la caméra enregistre, prévisualise, annule et envoie une vidéo par le flux existant', () => {
  for (const id of [
    'cameraPhotoMode', 'cameraVideoMode', 'messageCameraRecordingPreview',
    'startMessageVideoRecording', 'stopMessageVideoRecording', 'messageCameraRecordingTime'
  ]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /message-camera-mode-switch[^]*?aria-pressed="true"[^]*?data-camera-mode="photo"[^]*?data-camera-mode="video"/);
  assert.match(script, /getUserMedia\(\{ audio: cameraMode === 'video', video \}\)/);
  assert.match(script, /new window\.MediaRecorder\(cameraStream/);
  assert.match(script, /recorder\.start\(\)/);
  assert.match(script, /recorder\.stop\(\)/);
  assert.match(script, /cameraRecordingPreview\.src = cameraCapturePreviewUrl/);
  assert.match(script, /cameraRecordingSession[\s\S]*?stopCameraPreview\(\)/);
  assert.match(script, /const sendCameraCapture = async \(\) => \{[\s\S]*?addVideoDrafts\(\[capturedCameraFile\]\)[\s\S]*?sendMediaDrafts\(\[draft\]\)/);
  assert.match(script, /const discardCameraRecording = \(\) => \{[\s\S]*?session\.discarded = true;[\s\S]*?stopCameraPreview\(\)/);
  assert.match(css, /\.message-camera-mode-switch button\[aria-pressed="true"\]/);
  assert.match(css, /\.message-camera-record-start span/);
  const recordingImplementation = script.match(/const startCameraRecording = \(\) => \{[\s\S]*?\n  \};/)?.[0] || '';
  assert.doesNotMatch(recordingImplementation, /90000|25 \* 1024 \* 1024/);
});

test('le menu média présente chaque action et garde ses gestionnaires existants', () => {
  for (const [id, label] of [
    ['chooseMessagePhotos', 'Photos'],
    ['chooseMessageVideos', 'Vidéos'],
    ['chooseMessageMusic', 'Musique'],
    ['chooseMessageStickers', 'Stickers'],
    ['chooseMessageCamera', 'Caméra']
  ]) {
    assert.match(html, new RegExp(`id="${id}"[\\s\\S]*?message-attachment-option-label[^>]*>${label}<`));
  }
  assert.match(script, /bindMessageAttachmentAction\(chooseMessagePhotosButton,\s*openMessagePhotos\)/);
  assert.match(script, /getElementById\('chooseMessageVideos'\)\?\.addEventListener\('click', \(\) => \{\s*attachmentDialog\?\.close\(\);\s*videoInput\?\.click\(\);/);
  assert.match(script, /getElementById\('chooseMessageMusic'\)\?\.addEventListener\('click', \(\) => \{\s*attachmentDialog\?\.close\(\);\s*musicInput\?\.click\(\);/);
  assert.match(stickers, /getElement\('chooseMessageStickers'\)\?\.addEventListener\('click', \(\) => \{ getElement\('messageAttachmentMenu'\)\?\.close\(\); openLibrary\(\); \}\)/);
  assert.match(script, /bindMessageAttachmentAction\(chooseMessageCameraButton,\s*\(\) => \{\s*void openMessageCamera\(\)/);
  assert.doesNotMatch(script, /messageCameraAttachmentClickHandler|messageCameraAttachmentClickListenerBound|routeMessageCameraClick/);
  assert.match(script, /cameraSendButton\?\.addEventListener\('click', \(\) => \{ void sendCameraCapture\(\); \}\)/);
});

test('le menu médias a une grille animée, réduit le mouvement et reste dans la zone visible', () => {
  assert.match(css, /#messageAttachmentMenu \.message-attachment-options\s*\{[^}]*grid-template-columns:\s*repeat\(3/);
  assert.match(css, /@media \(max-width: 430px\)\s*\{[^}]*grid-template-columns:\s*repeat\(2/);
  assert.match(css, /var\(--messages-visual-height/);
  assert.match(css, /@starting-style/);
  assert.match(css, /prefers-reduced-motion:\s*reduce[\s\S]*?messageAttachmentMenu \.message-attachment-options button\s*\{\s*transition:\s*none;\s*animation:\s*none;/);
});

test('les bulles personnalisées utilisent quatre palettes et un lecteur vocal synchronisé', () => {
  for (const key of ['sent', 'received', 'sentVoice', 'receivedVoice']) {
    assert.match(html, new RegExp(`data-message-bubble-color="${key}"`));
    assert.match(script, new RegExp(`--message-${key.replace(/[A-Z]/g, match => `-${match.toLowerCase()}`)}-color`));
  }
  assert.match(script, /scope\.write\('bubbleColors', colors\)/);
  assert.match(script, /scope\.write\('bubbleColors', \{ \.\.\.stored, \.\.\.MESSAGE_BUBBLE_COLOR_DEFAULTS \}\)/);
  assert.match(script, /message-voice-waveform[\s\S]*?message-voice-seek/);
  assert.match(script, /currentTime\s*\/\s*duration\s*\*\s*100/);
  assert.match(script, /voiceAudio\.currentTime\s*=.*voiceAudio\.duration/);
  assert.match(script, /if \(seek && document\.activeElement !== seek\) seek\.value = String\(progress\)/);
  assert.match(script, /audio\.ended \? 100/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--mine[\s\S]*?var\(--message-sent-color/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--their[\s\S]*?var\(--message-received-color/);
  assert.match(css, /\.message-voice-audio \{ position: absolute/);
  assert.doesNotMatch(script, /message-voice-attachment"><span[\s\S]{0,180}<audio controls/);
});

test('les capsules vocales utilisent des accents bleu et rose avec une onde issue du fichier audio', () => {
  assert.match(script, /sent: '#e97798'.*sentVoice: '#3478d4'.*receivedVoice: '#df8eaa'/);
  assert.match(html, /value="#3478d4" data-message-bubble-color="sentVoice"/);
  assert.match(html, /value="#df8eaa" data-message-bubble-color="receivedVoice"/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--voice \.message-voice-attachment\.is-playing\s*\{[^}]*box-shadow:/);
  assert.match(script, /message-voice-divider/);
  assert.match(script, /AudioContextClass/);
  assert.match(script, /context\.decodeAudioData\(await response\.arrayBuffer\(\)\)/);
  assert.match(script, /buffer\.getChannelData\(channel\)/);
  assert.match(script, /voiceAudio\.readyState >= 1\) analyzeWaveform\(\)/);
  assert.match(css, /\.message-bubble--mine\s*\{[\s\S]*?border-radius: 28px/);
  assert.match(css, /message-sent-color[^\n]*18%, white 82%/);
  assert.match(css, /message-sent-voice-start, #f0449b/);
  assert.match(css, /message-voice-divider \{/);
  assert.match(css, /message-voice-attachment\.is-playing \.message-voice-pause-icon/);
  assert.match(script, /https\?:\\\/\\\//);
  assert.match(script, /senderIsMine \? profile\.photo1 : profile\.photo2/);
  assert.match(script, /senderPhoto && !fallbackPhotos\.includes\(senderPhoto\)/);
  assert.match(script, /image\.addEventListener\('error'[\s\S]*?fallback\.hidden = false/);
  assert.match(css, /\.message-voice-avatar\s*\{/);
  assert.match(css, /message-bubble--voice\.message-bubble--mine \.message-voice-attachment\s*\{[^}]*background:\s*transparent/s);
  assert.match(css, /message-voice-waveform span\s*\{[^}]*animation:\s*none/s);
});

test('les photos distinctes des profils priment sur un ancien en-tête et les anciennes photos restent récupérables', () => {
  const defaults = {
    photo1: 'assets/images/couple.svg',
    photo2: 'assets/images/couple.svg',
    couplePhoto: 'assets/images/couple.svg',
    firstName1: 'Marie',
    firstName2: 'Thomas',
    nickname1: '',
    nickname2: '',
    showNicknames: false
  };
  const readState = (settingsData, header) => {
    const context = {
      DEFAULT_SETTINGS: defaults,
      MESSAGE_HEADER_STORAGE_KEY: 'carnet_message_header',
      STORAGE_KEYS: { settings: 'carnet_settings' },
      getSettings: () => ({ ...defaults, ...settingsData }),
      load: key => key === 'carnet_message_header' ? header : settingsData
    };
    vm.runInNewContext(`${getFunctionSource('getMessageHeaderState')}\nresult = getMessageHeaderState();`, context);
    return JSON.parse(JSON.stringify(context.result));
  };

  const distinct = readState(
    { photo1: 'data:image/png;base64,first', photo2: 'data:image/png;base64,second' },
    { photo1: 'data:image/png;base64,stale-first', photo2: 'data:image/png;base64,stale-second' }
  );
  assert.equal(distinct.photo1, 'data:image/png;base64,first');
  assert.equal(distinct.photo2, 'data:image/png;base64,second');

  const legacy = readState(
    { photo1: defaults.photo1, photo2: defaults.photo2 },
    { photo1: 'data:image/png;base64,legacy-first', photo2: 'data:image/png;base64,legacy-second' }
  );
  assert.equal(legacy.photo1, 'data:image/png;base64,legacy-first');
  assert.equal(legacy.photo2, 'data:image/png;base64,legacy-second');
});

test('la photo définie dans la messagerie est aussi persistée dans le profil du second partenaire', () => {
  const defaults = { photo2: 'assets/images/couple.svg' };
  const settings = { photo2: defaults.photo2 };
  let header = {};
  let target;
  let renders = 0;
  const context = {
    DEFAULT_SETTINGS: defaults,
    registerProfilePhotoTarget: value => { target = value; },
    getMessageHeaderState: () => ({ photo2: settings.photo2 }),
    saveSettings: partial => { Object.assign(settings, partial); return true; },
    saveMessageHeaderState: partial => { header = { ...header, ...partial }; },
    renderCoupleInfo: () => { renders += 1; },
    getSettings: () => settings
  };
  vm.runInNewContext(`${getFunctionSource('initMessageProfilePhotos')}\ninitMessageProfilePhotos();`, context);

  target.write('data:image/png;base64,partner-two');
  assert.equal(settings.photo2, 'data:image/png;base64,partner-two');
  assert.equal(header.photo2, 'data:image/png;base64,partner-two');
  assert.equal(target.read(), 'data:image/png;base64,partner-two');

  target.reset();
  assert.equal(settings.photo2, defaults.photo2);
  assert.equal(header.photo2, defaults.photo2);
  assert.equal(renders, 2);
});

test('la navigation conserve un état de démarrage unique et respecte le mouvement réduit', () => {
  assert.match(html, /data-app-startup="pending"/);
  assert.match(script, /if \(startupFinished \|\| !appStartupModulesReady \|\| !startupAuthResolved\) return/);
  assert.match(script, /holdStartup = \(state = 'pending'\) =>/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.app-startup-screen\s*\{\s*transition:\s*none;/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?\.section\.active\s*\{\s*animation:\s*none;/);
});

test('le démarrage attend une identité sûre et les chargements locaux avant de révéler le compte', () => {
  const startup = script.split("document.addEventListener('DOMContentLoaded', async () => {")[1] || '';
  assert.match(startup, /if \(appStartupModulesReady && startupAuthResolved\) finishStartup\(\)/);
  assert.match(startup, /await authInitialization/);
  assert.match(startup, /void Promise\.resolve\(window\.I18n\?\.init\(\)\)/);
  assert.match(startup, /const prepared = prepareLocalDataScope\(authResult\);[\s\S]*?const dataReady = prepared && await handleLocalScopeTransition(?:\(authResult\.session\.user\))?/);
  assert.match(startup, /dataReady && window\.MessageModule\?\.getState\?\.\(\)\.userId === authResult\.session\.user\.id/);
  assert.match(startup, /authResult\?\.status === 'absent'[\s\S]*?holdStartup\('auth-required'\)/);
  assert.match(startup, /session-or-local-data-unavailable[\s\S]*?holdStartup\('auth-required'\)/);
  assert.match(startup, /await verifyCoupleForSession\(authResult\.session\)/);
  assert.doesNotMatch(startup, /\['valid', 'absent', 'offline', 'error'\]\.includes\(authResult\?\.status\)/);
  assert.match(html, /if \(method !== 'none'.*dataset\.appLockBoot = 'locked'/);
  assert.match(html, /id="appLockScreen"[^>]*hidden/);
  assert.match(css, /html\[data-app-lock-boot="locked"\] #app\s*\{\s*visibility:\s*hidden;/);
  assert.match(css, /html\[data-app-lock-boot="locked"\] #appLockScreen\s*\{\s*display:\s*flex;/);
  assert.match(css, /html\[data-app-startup="auth-required"\] #app\s*\{\s*visibility:\s*hidden;/);
  assert.match(css, /html\[data-app-startup="auth-required"\] \.app-startup-screen\s*\{\s*display:\s*none;/);
});

test('les accusés restent compacts, harmonisés avec les couleurs de bulle et réduisent les transitions', () => {
  const receiptStyle = css.match(
    /#messages \.message-bubble-footer > span:first-child > \.message-delivery-status--receipt\s*\{([^}]*)\}/
  )?.[1] || '';
  assert.match(receiptStyle, /display:\s*inline-flex/);
  assert.match(receiptStyle, /max-width:\s*100%/);
  assert.match(receiptStyle, /var\(--message-sent-color/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--mine \.message-bubble-footer\s*\{[^}]*justify-content:\s*flex-end;[^}]*flex-wrap:\s*wrap;[^}]*transform:\s*none;/s);
  assert.match(css, /@keyframes message-receipt-status-in/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*#messages \.message-delivery-status--receipt\s*\{\s*animation:\s*none;\s*transition:\s*none;/);
});

test('les palettes présentent exactement les vingt couleurs demandées', () => {
  const harness = createBubblePaletteHarness();
  const palettes = harness.getPaletteData();
  assert.deepEqual(palettes.sent.map(({ name, color }) => [name, color]), [
    ['Bleu royal', '#4169E1'],
    ['Violet électrique', '#8B5CF6'],
    ['Vert émeraude', '#10B981'],
    ['Bleu océan', '#0284C7'],
    ['Rose fuchsia', '#E84393'],
    ['Turquoise', '#06B6D4'],
    ['Rouge corail', '#F45B69'],
    ['Indigo premium', '#4F46E5'],
    ['Orange coucher de soleil', '#F97316'],
    ['Vert menthe intense', '#059669']
  ]);
  assert.deepEqual(palettes.received.map(({ name, color }) => [name, color]), [
    ['Gris perle', '#E5E7EB'],
    ['Lavande pastel', '#EDE9FE'],
    ['Bleu ciel', '#DBEAFE'],
    ['Vert sauge', '#D1FAE5'],
    ['Rose poudré', '#FCE7F3'],
    ['Crème ivoire', '#FEF3C7'],
    ['Turquoise pâle', '#CFFAFE'],
    ['Pêche pastel', '#FFEDD5'],
    ['Gris bleuté', '#E2E8F0'],
    ['Mauve doux', '#F3E8FF']
  ]);
  assert.match(html, /data-message-bubble-palette="sent"/);
  assert.match(html, /data-message-bubble-palette="received"/);
});

test('les sélections mettent à jour immédiatement les bulles, persistent par compte et restent indépendantes', () => {
  const harness = createBubblePaletteHarness();
  harness.context.renderMessageBubblePalettes();
  harness.context.applyMessageBubbleColors();
  assert.equal(harness.buttons.length, 20);
  assert.ok(harness.buttons.every(button => button.type === 'button' && button.attributes['aria-label']));

  const sentButton = harness.buttons.find(button => button.dataset.messageBubblePaletteColor === '#4169e1');
  sentButton.listeners.click();
  assert.equal(harness.threadProperties['--message-sent-color'], '#4169e1');
  assert.equal(harness.threadProperties['--message-sent-voice-color'], '#4169e1');
  assert.equal(harness.previewProperties[0]['--message-sent-color'], '#4169e1');
  assert.equal(harness.previewProperties[1]['--message-sent-voice-color'], '#4169e1');
  assert.equal(sentButton.attributes['aria-pressed'], 'true');
  assert.equal(harness.context.getMessageBubbleColors().received, '#c989a2');

  const receivedButton = harness.buttons.find(button => button.dataset.messageBubblePaletteColor === '#cffafe');
  receivedButton.listeners.click();
  assert.equal(harness.threadProperties['--message-received-color'], '#cffafe');
  assert.equal(harness.threadProperties['--message-received-voice-color'], '#cffafe');
  assert.equal(harness.context.getMessageBubbleColors().sent, '#4169e1');
  assert.equal(harness.outputs[0].textContent, 'Couleur actuelle : Bleu royal · #4169E1');
  assert.equal(harness.outputs[1].textContent, 'Couleur actuelle : Turquoise pâle · #CFFAFE');

  harness.setActiveAccount('account-b');
  harness.context.applyMessageBubbleColors();
  assert.equal(harness.context.getMessageBubbleColors().sent, '#e97798');
  assert.equal(harness.context.getMessageBubbleColors().received, '#c989a2');
  assert.equal(harness.getStoredColors('account-b'), undefined);
  harness.setActiveAccount('account-a');
  harness.context.applyMessageBubbleColors();
  assert.equal(harness.context.getMessageBubbleColors().sent, '#4169e1');
  assert.equal(harness.context.getMessageBubbleColors().received, '#cffafe');

  harness.stores.get('account-a').bubbleColors.additionalPreference = 'keep';
  assert.equal(harness.context.resetMessageBubbleColors(), true);
  assert.equal(harness.context.getMessageBubbleColors().sent, '#e97798');
  assert.equal(harness.getStoredColors('account-a').additionalPreference, 'keep');
  assert.equal(harness.context.getMessageBubbleColors().sentVoice, '#3478d4');
  assert.equal(harness.context.getMessageBubbleColors().receivedVoice, '#df8eaa');
});

test('les aperçus couleur restent actualisés même si le fil de discussion n’est pas encore monté', () => {
  const harness = createBubblePaletteHarness();
  const getElementById = harness.document.getElementById.bind(harness.document);
  harness.document.getElementById = id => id === 'modernMessagesList' ? null : getElementById(id);

  assert.doesNotThrow(() => harness.context.applyMessageBubbleColors());
  assert.equal(harness.previewProperties[0]['--message-sent-color'], '#e97798');
  assert.equal(harness.previewProperties[1]['--message-received-voice-color'], '#df8eaa');
});

test('les couleurs des bulles vocales gardent le contraste sans modifier leur lecteur', () => {
  const harness = createBubblePaletteHarness();
  harness.context.renderMessageBubblePalettes();
  const colorLuminance = hex => {
    const channels = hex.match(/[0-9a-f]{2}/gi).map(value => parseInt(value, 16) / 255);
    const linear = channels.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const contrast = (first, second) => {
    const values = [colorLuminance(first), colorLuminance(second)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  };
  const mixHex = (color, background, share) => `#${harness.context.messageColorMix(color, background, share)
    .map(channel => channel.toString(16).padStart(2, '0')).join('')}`;

  for (const theme of ['light', 'dark']) {
    harness.document.documentElement.dataset.theme = theme;
    for (const button of harness.buttons) {
      button.listeners.click();
      const sent = button.dataset.messageBubblePaletteKey === 'sent';
      const direction = sent ? 'sent' : 'received';
      const start = harness.threadProperties[`--message-${direction}-voice-start`];
      const end = harness.threadProperties[`--message-${direction}-voice-end`];
      const foreground = harness.threadProperties[`--message-${direction}-voice-foreground`];
      assert.ok(contrast(start, foreground) >= 4.5, `${theme} voice start contrast`);
      assert.ok(contrast(end, foreground) >= 4.5, `${theme} voice end contrast`);
      const control = harness.threadProperties[`--message-${direction}-voice-control-foreground`];
      assert.ok(contrast(control, foreground) >= 4.5, `${theme} voice button contrast`);

      const bubbleForeground = harness.threadProperties[`--message-${direction}-foreground`];
      const bubbleColor = button.dataset.messageBubblePaletteColor;
      const textBackgrounds = sent
        ? [mixHex(bubbleColor, '#ffffff', 0.18), mixHex(bubbleColor, '#ffffff', 0.36), '#ffffff']
        : [mixHex(bubbleColor, '#ffffff', 0.12), mixHex(bubbleColor, '#ffffff', 0.28), '#ffffff'];
      assert.ok(textBackgrounds.every(background => contrast(bubbleForeground, background) >= 4.5), `${theme} ${direction} text contrast`);
    }
  }

  assert.match(css, /#messages \.message-voice-play svg\s*\{\s*width:\s*25px/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--voice \.message-voice-waveform/);
  assert.match(css, /\.message-voice-seek/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--voice \.message-voice-avatar/);
  assert.match(css, /#messages \.message-voice-attachment audio/);
  assert.match(css, /@media \(max-width: 420px\)[\s\S]*?\.message-bubble-palette-options/);
  assert.match(css, /@media \(max-width: 340px\)[\s\S]*?\.message-bubble-palette-options/);
});

test('les bulles colorées sont portées par le contenu sans cadre extérieur et gardent le lecteur intégré', () => {
  assert.match(css, /message-bubble--text:not\(\.message-bubble--media\)[\s\S]*?background:\s*transparent !important;[\s\S]*?border:\s*0 !important;[\s\S]*?box-shadow:\s*none !important;/);
  assert.match(css, /message-bubble--text:not\(\.message-bubble--media\) \.message-bubble-content[\s\S]*?background:[\s\S]*?var\(--message-received-color/);
  assert.match(css, /message-bubble--text\.message-bubble--mine:not\(\.message-bubble--media\) \.message-bubble-content[\s\S]*?var\(--message-sent-color/);
  assert.match(css, /message-bubble--voice\s*\{[\s\S]*?background:\s*transparent !important;[\s\S]*?box-shadow:\s*none !important;/);
  assert.match(css, /message-bubble--voice \.message-voice-attachment[\s\S]*?background:\s*linear-gradient/);
  assert.match(css, /message-voice-waveform span[\s\S]*?var\(--bar-progress/);
  assert.match(script, /bar\.style\.setProperty\('--bar-progress', `\$\{fill \* 100\}%`\)/);
  assert.match(css, /message-voice-attachment\.is-playing \.message-voice-waveform span[\s\S]*?messageWaveformBreath/);
  assert.match(css, /message-voice-play-icon[\s\S]*?message-voice-pause-icon/);
  assert.match(script, /getMessageReceiptStatusMarkup\(message\)/);
  assert.match(css, /message-bubble--text:not\(\.message-bubble--media\) \.message-bubble-footer/);
  assert.match(css, /message-bubble--voice \.message-bubble-footer/);
  assert.match(css, /message-reactions:not\(:empty\)[\s\S]*?message-reaction-chip/);
  assert.match(css, /message-bubble--voice \.message-bubble-content\s*\{[^}]*background:\s*transparent !important;[^}]*box-shadow:\s*none !important;/s);
  assert.match(css, /message-voice-duration\s*\{[^}]*align-self:\s*center;[^}]*text-align:\s*right;/s);
  assert.match(script, /message-voice-track[\s\S]*?message-voice-current[\s\S]*?<\/div><span class="message-voice-duration"/);
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*?message-voice-attachment/);
  assert.match(css, /@media \(max-width: 340px\)[\s\S]*?message-voice-attachment/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?messageWaveformBreath/);
});

test('la forme d’onde initiale comporte des barres visibles et garde des hauteurs variées', () => {
  const markup = vm.runInNewContext(
    `function fortyMessageVoiceWaveBars() { return 40; }\n${getFunctionSource('createMessageVoiceWaveform')}\ncreateMessageVoiceWaveform()`
  );
  const heights = [...markup.matchAll(/--wave-height:(\d+)%/g)].map((match) => Number(match[1]));

  assert.equal(heights.length, 40);
  assert.ok(Math.min(...heights) >= 22);
  assert.ok(Math.max(...heights) <= 94);
  assert.ok(new Set(heights).size >= 12);
  assert.match(script, /Math\.sqrt\(samples\[index\] \/ maxPeak\)/);
});

test('la progression des barres et du curseur suit la position réelle du lecteur vocal', () => {
  const barProgress = [];
  const bars = Array.from({ length: 40 }, () => ({
    style: { setProperty: (_name, value) => barProgress.push(value) }
  }));
  const seek = { value: '0' };
  const elapsed = { textContent: '' };
  const durationLabel = { textContent: '' };
  const attachmentProgress = [];
  const attachment = {
    style: { setProperty: (_name, value) => attachmentProgress.push(value) },
    querySelector(selector) {
      return selector === '.message-voice-seek' ? seek
        : selector === '.message-voice-current' ? elapsed
          : selector === '.message-voice-duration' ? durationLabel : null;
    },
    querySelectorAll: () => bars
  };
  const audio = { currentTime: 10, duration: 20, ended: false, closest: () => attachment };
  const formatMessageVoiceTime = (seconds) => `0:${String(Math.floor(seconds)).padStart(2, '0')}`;

  vm.runInNewContext(
    `${getFunctionSource('updateMessageVoiceProgress')}\nupdateMessageVoiceProgress(audio)`,
    { audio, document: { activeElement: null }, formatMessageVoiceTime, fortyMessageVoiceWaveBars: () => 40 }
  );

  assert.deepEqual(attachmentProgress, ['50%']);
  assert.equal(seek.value, '50');
  assert.equal(elapsed.textContent, '0:10');
  assert.equal(durationLabel.textContent, '0:20');
  assert.equal(barProgress[0], '100%');
  assert.equal(barProgress[19], '100%');
  assert.equal(barProgress[20], '0%');
  assert.equal(barProgress[39], '0%');
});

test('le menu et l’écran d’appel utilisent WebRTC audio et vidéo', () => {
  for (const state of ['outgoing', 'incoming', 'connecting', 'in-progress', 'ended']) {
    assert.ok(calls.includes(`'${state}'`), `js/calls.js doit gérer l’état ${state}`);
  }
  for (const [, id] of calls.matchAll(/getElementById\('([^']+)'\)/g)) {
    assert.ok(html.includes(`id="${id}"`), `index.html doit fournir #${id}`);
  }
  for (const className of ['messages-call-menu', 'messages-call-options', 'call-screen', 'call-screen-card', 'call-video-stage', 'call-partner', 'call-controls', 'call-incoming-controls', 'call-return-button']) {
    assert.match(css, new RegExp(`\\.${className}(?:[^a-zA-Z0-9_-]|$)`), `style.css doit définir .${className}`);
  }
  assert.match(script, /closest\('\.messages-chat-avatar, \.messages-settings-menu, \.messages-call-menu,/);
  assert.equal((calls.match(/event\.stopPropagation\(\)/g) || []).length, 3);
  assert.match(calls, /event\.key !== 'Escape'/);
  assert.match(calls, /addEventListener\('resize'/);
  assert.match(css, /@keyframes messages-call-halo/);
  assert.match(html, /data-call-type="audio"/);
  assert.match(html, /data-call-type="video"/);
  assert.match(html, /id="callScreen"/);
  assert.match(html, /aria-controls="messagesCallOptions" aria-expanded="false"/);
  assert.match(html, /id="messagesCallOptions"/);
  assert.match(css, /\.call-screen/);
  assert.match(css, /\[data-theme="dark"\].*\.call-screen/);
  assert.match(calls, /window\.supabaseClient/);
  assert.match(calls, /getMicrophoneStream/);
  assert.match(calls, /getCameraStream/);
  assert.match(calls, /new window\.RTCPeerConnection/);
  assert.match(html, /data-call-type="video"/);
  assert.doesNotMatch(html, /data-call-type="video"[^>]*disabled/);
  assert.match(html, /data-call-action="toggle-camera"/);
  assert.match(html, /id="callSwitchCamera"/);
});

test('les fichiers mis à jour sont inclus dans le cache hors ligne versionné', () => {
  for (const asset of ['css/style.css?v=20261223b', 'js/phone-auth.js?v=20261211a', 'js/script.js?v=20261223b', 'js/personal-media.js?v=20261217a', 'js/personal-media-floating.js?v=20261213a', 'js/calls.js?v=20261211c', 'js/local-data-scope.js?v=20261207b', 'js/i18n.js?v=20261220f', 'js/messages.js?v=20261206b', 'js/realtime.js?v=20261203c', 'js/stickers.js?v=20261205a', 'js/app-lock.js?v=20261211a', 'js/notifications.js?v=20261211a', 'js/sounds.js?v=20261211a', 'js/share-target.js?v=20261213a']) {
    assert.ok(html.includes(asset), `index.html doit charger ${asset}`);
    assert.ok(worker.includes(`/${asset}`), `le service worker doit précacher ${asset}`);
  }
  assert.match(worker, /CACHE_NAME = 'carnet-v188'/);
  assert.match(worker, /new URL\(event\.request\.url\)\.origin !== self\.location\.origin\) return/);
});

test('le déploiement Vercel exclut les fichiers de développement et les sources Supabase non nécessaires', () => {
  for (const pattern of ['.env.*', '**/.env.*', 'tests/', 'supabase/', '*.md', '**/*.md', '*.sql', '**/*.sql']) {
    assert.ok(vercelIgnore.split(/\r?\n/).includes(pattern), `.vercelignore doit exclure ${pattern}`);
  }
  for (const requiredAsset of ['index.html', 'supabase.js', 'css/style.css', 'js/script.js', 'manifest.json', 'service-worker.js', 'assets/', 'vendor/']) {
    assert.ok(!vercelIgnore.split(/\r?\n/).includes(requiredAsset), `.vercelignore ne doit pas exclure ${requiredAsset}`);
  }
});

test('les bulles écrites gardent leur hauteur intrinsèque sans modifier le lecteur vocal', () => {
  const textBubble = css.match(/#messages \.messages-v2-thread \.message-bubble--text\s*\{([^}]*)\}/)?.[1] || '';
  const textHeader = css.match(/#messages \.messages-v2-thread \.message-bubble--text \.message-bubble-header\s*\{([^}]*)\}/)?.[1] || '';
  const textContent = css.match(/#messages \.messages-v2-thread \.message-bubble--text \.message-bubble-content\s*\{([^}]*)\}/)?.[1] || '';
  const textFooter = css.match(/#messages \.messages-v2-thread \.message-bubble--text \.message-bubble-footer\s*\{([^}]*)\}/)?.[1] || '';
  const longTextContent = css.match(/\.message-bubble--long-text \.message-bubble-content > div:last-child\s*\{([^}]*)\}/)?.[1] || '';
  const textFooterRule = css.match(/#messages \.messages-v2-thread \.message-bubble--text \.message-bubble-footer\s*\{([^}]*)\}/)?.[1] || '';
  const voiceBubble = css.match(/#messages \.messages-v2-thread \.message-bubble--voice\s*\{([^}]*)\}/)?.[1] || '';

  assert.match(textBubble, /height:\s*auto/);
  assert.match(textBubble, /flex:\s*0 0 auto/);
  assert.match(textBubble, /overflow:\s*hidden/);
  assert.match(textHeader, /height:\s*auto/);
  assert.match(textHeader, /min-height:\s*18px/);
  assert.match(textHeader, /overflow:\s*visible/);
  assert.match(textContent, /flex:\s*0 0 auto/);
  assert.match(textContent, /overflow-wrap:\s*anywhere/);
  assert.match(textFooter, /flex:\s*0 0 auto/);
  assert.match(textFooter, /flex-wrap:\s*wrap/);
  assert.match(script, /message\.type === 'text' && text\.length > 32/);
  assert.match(script, /message\.type === 'text' && \/\[\\r\\n\]\/\.test\(text\)/);
  assert.match(longTextContent, /padding-inline:\s*24%/);
  assert.match(textFooterRule, /justify-content:\s*center/);
  assert.match(css, /\.message-bubble--multiline-text \.message-bubble-footer\s*\{[^}]*transform:\s*scaleX\(0\.75\)/);
  assert.match(voiceBubble, /width:\s*fit-content/);
  assert.match(voiceBubble, /border-radius:\s*999px/);
  assert.match(voiceBubble, /overflow:\s*visible/);
});

test('la bibliothèque permet les catégories, favoris, collection et création manuelle sans MediaPipe', () => {
  const stickerModule = fs.readFileSync(path.join(root, 'js/stickers.js'), 'utf8');
  for (const id of ['stickerLibraryDialog', 'catalogStickerGrid', 'personalStickerGrid', 'stickerPhotoInput', 'stickerEditorCanvas', 'stickerBrushSize', 'stickerZoom', 'stickerUndo', 'stickerRedo', 'stickerOutline', 'stickerDecoration']) {
    assert.ok(html.includes(`id="${id}"`), `${id} doit exister`);
  }
  for (const category of ['romantique', 'mignon', 'drole', 'expressions']) assert.ok(html.includes(`data-sticker-category="${category}"`));
  assert.match(stickerModule, /destination-in/);
  assert.match(stickerModule, /destination-out/);
  assert.match(stickerModule, /MAX_EDGE = 768/);
  assert.doesNotMatch(stickerModule, /mediapipe|\.wasm|\.tflite/i);
  assert.match(stickerModule, /carnet-sticker-library-db/);
});

test('les stickers reçus utilisent un média privé signé et peuvent être enregistrés sans supprimer le fichier partagé', () => {
  const stickerModule = fs.readFileSync(path.join(root, 'js/stickers.js'), 'utf8');
  const messageSource = fs.readFileSync(path.join(root, 'js/messages.js'), 'utf8');
  assert.match(script, /message-sticker-attachment/);
  assert.match(script, /data-message-media="sticker"/);
  assert.match(script, /data-save-sticker-id/);
  assert.match(stickerModule, /cacheRemoteMedia\(messageId\)/);
  assert.match(stickerModule, /sendMediaFiles\(\[file\], 'sticker', replyId\)/);
  assert.match(messageSource, /upsert: false/);
  assert.match(script, /createSignedMediaUrl/);
  assert.match(script, /MessageReplyBridge =/);
  assert.match(stickerModule, /MessageReplyBridge\?\.getId/);
});

test('la synchronisation des messages ne bloque plus l’affichage de l’application au démarrage', () => {
  const initMessages = script.split('async function initMessages() {')[1]?.split('\nfunction initDates()')[0] || '';
  const listenerIndex = initMessages.indexOf('onMessagesUpdated');
  const startupInitializeIndex = initMessages.indexOf('void window.MessageModule.initialize()');
  assert.ok(listenerIndex >= 0);
  assert.ok(startupInitializeIndex > listenerIndex);
  assert.doesNotMatch(initMessages.slice(listenerIndex, startupInitializeIndex), /await window\.MessageModule\.initialize\(\)/);
});

test('la vue masque localement les messages supprimés envoyés comme reçus', () => {
  assert.match(script, /if \(message\.deletedForMe\) return false;/);
});

test('les réglages personnels de densité et d’animations sont persistés et appliqués', () => {
  assert.match(html, /id="messageSpacingSelect"/);
  assert.match(html, /id="messageAnimationsToggle"/);
  assert.match(script, /messageSpacing: 'comfortable'/);
  assert.match(script, /saveMessageSettings\(\{ messageSpacing: event\.target\.value === 'compact' \? 'compact' : 'comfortable' \}\)/);
  assert.match(script, /saveMessageSettings\(\{ animations: event\.target\.checked \}\)/);
  assert.match(script, /thread\.dataset\.messageSpacing/);
  assert.match(script, /thread\.dataset\.messageAnimations/);
});

test('le panneau organise les réglages de messagerie en six catégories accessibles avec aperçu visuel', () => {
  const tabMarkup = html.split('<nav class="messages-settings-tabs"')[1]?.split('</nav>')[0] || '';
  const tabCategories = [...tabMarkup.matchAll(/data-settings-tab="([^"]+)"/g)].map(([, category]) => category);
  assert.deepEqual(tabCategories, ['appearance', 'messages', 'voice', 'conversation', 'media', 'other']);
  assert.doesNotMatch(tabMarkup, /Notifications|Confidentialité|settingsTabNotifications|settingsTabPrivacy/);
  const panels = [...html.matchAll(/data-settings-panel="([^"]+)"/g)].map(([, category]) => category);
  assert.equal(panels.length, 6);
  assert.equal(panels.filter(category => category === 'other').length, 1);
  for (const category of ['appearance', 'messages', 'voice', 'conversation', 'media', 'other']) {
    assert.equal(panels.filter(panel => panel === category).length, 1);
  }
  const otherPanel = html.match(/<section class="messages-settings-view" role="tabpanel" id="settingsPanelConversation"[\s\S]*?<\/section>\s*<section class="messages-settings-view" role="tabpanel" id="settingsPanelPerformance"/)?.[0] || '';
  assert.match(otherPanel, /id="requestConversationDeletion"/);
  assert.doesNotMatch(otherPanel, /exportConversationBtn|clearLocalHistory|manageDownloads|settingsPanelAbout|settingsMessageCount/);
  assert.match(html, /id="settingsPanelNotifications" hidden/);
  assert.match(html, /id="settingsNotificationsContent"/);
  assert.match(script, /notificationPanel\.id = 'appNotificationSettings'/);
  assert.match(script, /notificationHost\.append\(card\)/);
  assert.match(html, /id="messageBubbleLivePreview"[\s\S]*?messages-settings-preview__bubble--received[\s\S]*?messages-settings-preview__bubble--sent/);
  assert.match(html, /id="messageVoiceLivePreview"[\s\S]*?message-voice-settings-preview__wave[\s\S]*?message-voice-settings-preview__duration/);
  assert.match(html, /aria-hidden="true"[\s\S]*?messages-settings-preview__bubble/);
  assert.match(css, /#messages \.messages-settings-group\s*\{[^}]*border-radius/);
  assert.match(css, /#messages \.messages-settings-panel\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /#messages \.messages-settings-panel \.message-bubble-palette-stack\s*\{[^}]*grid/);
  assert.match(css, /@media \(max-width: 620px\)[\s\S]*?#messages \.messages-settings-group/);
  assert.match(css, /@media \(max-width: 620px\)[\s\S]*?#messages \.messages-settings-tabs\s*\{[^}]*grid-template-columns:\s*repeat\(2/s);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?#messages \.message-voice-settings-preview__capsule/);
  assert.match(html, /id="settingsPanelPerformance"/);
  assert.match(html, /id="messageVoicePreload"/);
  assert.match(html, /id="messageBubbleStyleSelect"/);
  assert.match(html, /id="notificationAllEnabled"/);
  assert.match(html, /id="messageStorageEstimate"/);
  assert.match(script, /bindSelect\('messageVoicePreload', 'voicePreload'\)/);
  assert.match(script, /const preload = getMessageSettings\(\)\.voicePreload === 'metadata' \? 'metadata' : 'none'/);
  for (const key of ['chat.tab.conversations', 'chat.tab.voice', 'chat.tab.other', 'chat.bubbleColorsTitle', 'chat.bubbleCustomizationTitle', 'chat.previewReceivedMessage', 'chat.previewSentMessage', 'chat.settingsPreview', 'chat.voicePreload', 'chat.selectMessages']) {
    assert.match(fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8'), new RegExp(`'${key}':`));
  }
});

test('le panneau média affiche une estimation de stockage sans supprimer de données', () => {
  const estimate = script.split('async function updateMessageStorageEstimate() {')[1]?.split('\n}')[0] || '';
  assert.match(html, /id="messageStorageEstimate"/);
  assert.match(estimate, /navigator\.storage\?\.estimate\?\.\(\)/);
  assert.match(estimate, /Cette estimation couvre les données du site, pas uniquement les messages/);
  assert.doesNotMatch(estimate, /\.delete\(|\.clear\(/);
});

test('la messagerie permet de répondre par balayage et de retrouver le message cité', () => {
  assert.match(script, /Math\.abs\(deltaX\) >= 64/);
  assert.match(script, /handleMessageAction\('reply', swipeStart\.id\)/);
  assert.match(script, /data-reply-target=/);
  assert.match(script, /scrollIntoView\(\{ behavior:/);
});

test('la sélection multiple copie les messages sans action distante', () => {
  const copyHandler = getFunctionSource('copySelectedMessagesToClipboard');
  assert.match(html, /id="startMessageSelection"/);
  assert.match(html, /id="copySelectedMessages"/);
  assert.match(script, /const selectedMessageIds = new Set\(\)/);
  assert.match(script, /data-select-message=/);
  assert.match(html, /data-selection-action="copy-selected"/);
  assert.match(copyHandler, /navigator\.clipboard\.writeText\(text\)/);
  assert.doesNotMatch(copyHandler, /supabaseClient|MessageModule/);
});

test('le débordement de page reste bloqué sans désactiver les défilements horizontaux utiles', () => {
  assert.match(css, /html\s*\{[^}]*overflow-x:\s*clip/s);
  assert.match(css, /body\s*\{[^}]*overflow-x:\s*clip/s);
  assert.match(css, /\.media-settings-tabs\s*\{[^}]*overflow-x:\s*auto/s);
});

test('les boutons de connexion suivent l’état confirmé de session et gardent les sessions hors ligne', () => {
  const authState = fs.readFileSync(path.join(root, 'js/phone-auth.js'), 'utf8');
  const setter = authState.split('function setAuthUiState(nextState, session = null) {')[1]?.split('\n  }')[0] || '';
  assert.match(setter, /const loginButton = openButton\(\)/);
  assert.match(setter, /\['authenticated', 'offlineSession'\]\.includes\(nextState\)/);
  assert.match(setter, /loginButton\.hidden = hasActiveSession \|\| sessionCheckPending/);
  assert.match(authState, /event === 'SIGNED_OUT'[\s\S]*?setAuthUiState\('anonymous'\)/);
});

test('un appui long sélectionne le message dans la barre supérieure pour tous les types', () => {
  const headerStart = html.indexOf('<header class="messages-chat-header">');
  const selectionToolbarPosition = html.indexOf('id="messageSelectionToolbar"');
  const headerEnd = html.indexOf('</header>', selectionToolbarPosition);
  assert.match(script, /}, 520\)/);
  assert.match(script, /Math\.abs\(event\.clientX - swipeStart\.x\) > 10/);
  assert.match(script, /setMessageSelectionMode\(true, bubble\.dataset\.messageId\)/);
  assert.match(script, /is-selected-for-actions/);
  assert.ok(selectionToolbarPosition > headerStart && selectionToolbarPosition < headerEnd);
  assert.doesNotMatch(script, /message-more-actions|openMessageActionMenu/);
  for (const action of ['copy', 'pin', 'reply', 'favorite', 'delete', 'copy-selected', 'cancel']) {
    assert.match(html, new RegExp(`data-selection-action="${action}"`));
  }
  assert.match(html, /id="messageDeleteDialog"[\s\S]*?data-message-delete-choice="me"[\s\S]*?data-message-delete-choice="everyone"[\s\S]*?id="confirmMessageDeleteEveryone"/);
  assert.match(html, /id="messageDeleteCount"[^>]*aria-live="polite"/);
  assert.match(html, /id="messageDeleteLocalDescription"/);
  assert.match(script, /else if \(action === 'delete'\) visible = selectedCount > 0/);
  assert.match(script, /if \(action === 'delete'\) \{[\s\S]*?openMessageDeleteDialog\(\);[\s\S]*?return;/);
  assert.match(script, /void executeMessageDeletion\(true\)/);
  assert.match(script, /if \(messageSelectionMode && bubble\) \{/);
  const bulkDeletion = script.match(/const executeMessageDeletion = async forEveryone => \{[\s\S]*?\n  \};/)?.[0] || '';
  assert.match(bulkDeletion, /for \(const id of ids\)/);
  assert.match(bulkDeletion, /window\.MessageModule\.deleteMessage\(id, forEveryone\)/);
  assert.match(bulkDeletion, /const remainingIds = ids\.filter/);
  assert.match(bulkDeletion, /selectedMessageIds\.delete\(id\)/);
  assert.match(html, /data-selection-action="open-reactions"[^>]*aria-haspopup="dialog"[\s\S]*?<svg/);
  assert.equal((html.match(/data-selection-action="react"/g) || []).length, 0);
});

test('un clic sur une bulle conserve la sélection et un clic extérieur la ferme', () => {
  assert.match(script, /getElementById\('messages'\)\?\.addEventListener\('click'[\s\S]*?shouldDismissMessageSelectionClick\(event\.target, selectionToolbar\)[\s\S]*?\}, true\)/);
  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('shouldDismissMessageSelectionClick')}
    const toolbar = { contains: target => target.insideToolbar };
    const target = (messageId = '', insideToolbar = false) => ({
      insideToolbar,
      closest: selector => selector === '.message-bubble' && messageId ? { dataset: { messageId } } : null
    });
    globalThis.dismissClickResults = [
      shouldDismissMessageSelectionClick(target('', true), toolbar),
      shouldDismissMessageSelectionClick(target(), toolbar),
      shouldDismissMessageSelectionClick(target('message-1'), toolbar),
      shouldDismissMessageSelectionClick(target('message-2'), toolbar)
    ];
  `, context);
  assert.deepEqual(Array.from(context.dismissClickResults), [false, true, false, false]);
});

test('la palette de réactions est catégorisée, filtrable et reliée au système de réaction existant', () => {
  assert.match(html, /id="messageReactionPalette"[^>]*role="dialog"/);
  assert.match(html, /id="messageReactionSearch" type="search"/);
  assert.match(script, /void handleMessageAction\('react', messageId, reaction\)/);
  assert.match(script, /await window\.MessageModule\.addReaction\(messageId, selectedReaction\)/);
  assert.match(script, /renderMessageReactionPalette\(activeCategory, reactionSearch\.value\)/);

  const categoriesDeclaration = script.match(/const MESSAGE_REACTION_CATEGORIES = \[[\s\S]*?\n\];/)?.[0];
  assert.ok(categoriesDeclaration);
  class FakeElement {
    constructor() {
      this.dataset = {};
      this.attributes = {};
      this.children = [];
    }
    setAttribute(name, value) { this.attributes[name] = value; }
    appendChild(child) { this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
  }
  const elements = {
    messageReactionCategories: new FakeElement(),
    messageReactionEmojiGrid: new FakeElement()
  };
  const context = {
    document: {
      getElementById: id => elements[id],
      createElement: () => new FakeElement()
    }
  };
  vm.runInNewContext(`
    ${categoriesDeclaration}
    ${getFunctionSource('renderMessageReactionPalette')}
    renderMessageReactionPalette();
  `, context);

  assert.equal(elements.messageReactionCategories.children.length, 7);
  assert.equal(elements.messageReactionEmojiGrid.children.length >= 20, true);
  vm.runInNewContext(`renderMessageReactionPalette('love', '❤️');`, context);
  assert.equal(elements.messageReactionEmojiGrid.children.length, 1);
  assert.equal(elements.messageReactionEmojiGrid.children[0].dataset.reactionEmoji, '❤️');
  assert.equal(elements.messageReactionCategories.children[1].attributes['aria-selected'], 'true');
});

test('la palette s’ouvre près du bouton, reste dans l’écran et peut se fermer en restituant le focus', () => {
  const categoriesDeclaration = script.match(/const MESSAGE_REACTION_CATEGORIES = \[[\s\S]*?\n\];/)?.[0];
  assert.ok(categoriesDeclaration);
  class FakeElement {
    constructor(rect = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 }) {
      this.rect = rect;
      this.dataset = {};
      this.attributes = {};
      this.children = [];
      this.style = {};
      this.hidden = false;
      this.focused = false;
      const classes = new Set();
      this.classList = {
        add: value => classes.add(value),
        remove: value => classes.delete(value),
        contains: value => classes.has(value)
      };
    }
    setAttribute(name, value) { this.attributes[name] = value; }
    appendChild(child) { this.children.push(child); return child; }
    replaceChildren() { this.children = []; }
    getBoundingClientRect() { return this.rect; }
    focus() { this.focused = true; }
    querySelector(selector) {
      return selector === '.message-reaction-category'
        ? elements.messageReactionCategories.children[0] || null
        : null;
    }
  }
  const elements = {
    messageReactionCategories: new FakeElement(),
    messageReactionEmojiGrid: new FakeElement(),
    messageReactionSearch: new FakeElement(),
    messageReactionPalette: new FakeElement({ left: 0, right: 300, top: 0, bottom: 250, width: 300, height: 250 })
  };
  elements.messageReactionPalette.hidden = true;
  const anchor = new FakeElement({ left: 270, right: 310, top: 380, bottom: 420, width: 40, height: 40 });
  const context = {
    document: {
      getElementById: id => elements[id],
      createElement: () => new FakeElement(),
      querySelector: () => anchor.attributes['aria-expanded'] === 'true' ? anchor : null
    },
    window: {
      innerWidth: 320,
      innerHeight: 500,
      requestAnimationFrame: callback => callback(),
      clearTimeout() {},
      setTimeout(callback) { callback(); return 1; }
    },
    anchor,
    elements
  };
  vm.runInNewContext(`
    ${categoriesDeclaration}
    let messageReactionPaletteCloseTimer = null;
    ${getFunctionSource('renderMessageReactionPalette')}
    ${getFunctionSource('positionMessageReactionPalette')}
    ${getFunctionSource('openMessageReactionPalette')}
    ${getFunctionSource('closeMessageReactionPalette')}
    openMessageReactionPalette(anchor, 'message-1');
    const paletteOpened = {
      hidden: elements.messageReactionPalette.hidden,
      messageId: elements.messageReactionPalette.dataset.messageId,
      expanded: anchor.attributes['aria-expanded'],
      left: elements.messageReactionPalette.style.left,
      top: elements.messageReactionPalette.style.top
    };
    closeMessageReactionPalette(true, true);
    globalThis.paletteInteractionResult = {
      opened: paletteOpened,
      hiddenAfterClose: elements.messageReactionPalette.hidden,
      expandedAfterClose: anchor.attributes['aria-expanded'],
      focusRestored: anchor.focused
    };
  `, context);

  const result = context.paletteInteractionResult;
  assert.equal(result.opened.hidden, false);
  assert.equal(result.opened.messageId, 'message-1');
  assert.equal(result.opened.expanded, 'true');
  assert.equal(result.opened.left, '12px');
  assert.equal(result.opened.top, '122px');
  assert.equal(result.hiddenAfterClose, true);
  assert.equal(result.expandedAfterClose, 'false');
  assert.equal(result.focusRestored, true);
});

test('les actions de sélection sont des icônes avec infobulles au maintien et restent dans le conteneur', () => {
  assert.match(script, /selectionToolbar\.addEventListener\('pointerdown'/);
  assert.match(script, /}, 480\)/);
  assert.match(script, /actionTooltipShownForPress/);
  assert.match(script, /suppressedActionClick === button/);
  assert.match(script, /void handleMessageAction\(action, messageId, button\.dataset\.reaction \|\| null\)/);
  assert.match(css, /messages-chat-header\.is-selecting-messages > :not\(\.messages-selection-toolbar\)\s*\{[^}]*display:\s*none/s);
  assert.match(css, /messages-chat-header \.messages-selection-toolbar\s*\{[^}]*overflow-x:\s*auto/s);
  assert.match(css, /\.message-selection-action-tooltip\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /@media \(max-width: 620px\)[\s\S]*?\.message-selection-action\s*\{/);
});

test('le mode de sélection met à jour plusieurs éléments puis restaure l’interface', () => {
  const context = {
    messageSelectionMode: false,
    selectedMessageIds: new Set(),
    syncRenderedMessageSelection() {},
    updateMessageSelectionControls() {},
    hideMessageSelectionActionTooltip() {}
  };
  vm.runInNewContext(`
    ${getFunctionSource('setMessageSelectionMode')}
    ${getFunctionSource('toggleMessageSelection')}
    globalThis.selectionCounts = [];
    setMessageSelectionMode(true, 'message-1');
    selectionCounts.push(selectedMessageIds.size);
    toggleMessageSelection('message-2');
    selectionCounts.push(selectedMessageIds.size);
    toggleMessageSelection('message-1');
    selectionCounts.push(selectedMessageIds.size);
    toggleMessageSelection('message-2');
  `, context);
  assert.equal(context.messageSelectionMode, false);
  assert.equal(context.selectedMessageIds.size, 0);
  assert.deepEqual(Array.from(context.selectionCounts), [1, 2, 1]);
  assert.match(script, /if \(selectedMessageIds\.size === 0\) \{\s*setMessageSelectionMode\(false\);/);
  assert.match(script, /if \(checkbox\.checked\) selectedMessageIds\.add[\s\S]*?if \(selectedMessageIds\.size === 0\) \{\s*setMessageSelectionMode\(false\);/);
});

test('la suppression globale est réservée aux messages propres déjà envoyés', () => {
  const recentCreatedAt = Date.now();
  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('canDeleteMessageForEveryone')}
    globalThis.globalDeleteEligibility = [
      canDeleteMessageForEveryone({ sender: 'me', deliveryState: 'sent', createdAt: ${recentCreatedAt} }),
      canDeleteMessageForEveryone({ sender: 'partner', deliveryState: 'sent', createdAt: ${recentCreatedAt} }),
      canDeleteMessageForEveryone({ sender: 'me', deliveryState: 'queued', createdAt: ${recentCreatedAt} }),
      canDeleteMessageForEveryone({ sender: 'me', deliveryState: 'failed', createdAt: ${recentCreatedAt} }),
      canDeleteMessageForEveryone({ sender: 'me', deliveryState: 'sent', createdAt: ${recentCreatedAt}, deletedForMe: true }),
      canDeleteMessageForEveryone({ sender: 'me', deliveryState: 'sent', createdAt: ${recentCreatedAt}, type: 'document', metadata: { bucket: 'unknown', path: 'file.bin' } })
    ];
  `, context);
  assert.deepEqual(Array.from(context.globalDeleteEligibility), [true, false, false, false, false, false]);
});

test('la navigation garde son gestionnaire normal sans intercepteur du menu contextuel', () => {
  const navigationStart = script.indexOf('function initNavigation() {');
  const navigationLinksStart = script.indexOf('  links.forEach(link => {', navigationStart);
  const navigationLinksEnd = script.indexOf("  navToggle?.addEventListener('click'", navigationLinksStart);
  const navigationLinks = script.slice(navigationLinksStart, navigationLinksEnd);
  assert.match(navigationLinks, /link\.addEventListener\('click'/);
  assert.doesNotMatch(script, /interceptOutsideMessageMenuPress|messageMenuBackConsumed|message-more-actions/);
});

test('un appel vidéo actif empêche les changements de section, les onglets média et le retour', () => {
  assert.match(getFunctionSource('setAppActiveSection'), /CarnetCalls\?\.isVideoCallActive\?\.\(\)/);
  assert.match(getFunctionSource('setAppActiveSection'), /notifyVideoNavigationBlocked/);
  assert.match(getFunctionSource('navigateBackInApp'), /CarnetCalls\?\.isVideoCallActive\?\.\(\)/);
  assert.match(getFunctionSource('navigateBackInApp'), /notifyVideoNavigationBlocked/);
  assert.match(script, /const selectPage = \(pageName, focusTab = false\) => \{[\s\S]*?CarnetCalls\?\.isVideoCallActive\?\.\(\)/);
});

test('le tiroir de navigation présente les six destinations avec des icônes et des libellés traduits', () => {
  const drawer = html.match(/<nav class="nav-drawer"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(drawer, 'le menu latéral doit être présent');
  const routes = Array.from(drawer.matchAll(/<a href="#([^"]+)" class="nav-link[^"]*" data-section="([^"]+)"/g), match => [match[1], match[2]]);
  assert.deepEqual(routes, [
    ['accueil', 'accueil'],
    ['messages', 'messages'],
    ['souvenirs', 'souvenirs'],
    ['multimedia', 'multimedia'],
    ['jeux', 'jeux'],
    ['plus', 'plus']
  ]);
  assert.equal((drawer.match(/class="nav-link-icon"/g) || []).length, 6);
  assert.equal((drawer.match(/class="nav-link-label" data-i18n=/g) || []).length, 6);
  assert.match(drawer, /id="navBackdrop"/);
  assert.match(css, /#navLinks\.nav-links\.open/);
  assert.match(css, /color-mix\(in srgb, var\(--bg-card\).*var\(--primary\)/);
  assert.match(css, /@media \(max-width: 480px\)[\s\S]*?#navLinks\.nav-links/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?#navLinks\.nav-links/);
});

test('le clic sur Souvenirs du menu affiche le message sans changer de section', () => {
  const navigationClick = script.match(/links\.forEach\(link => \{[\s\S]*?setAppActiveSection\(target\);[\s\S]*?\n  \}\);/)?.[0];
  assert.ok(navigationClick, 'le gestionnaire des liens du menu doit être présent');
  assert.match(navigationClick, /target === 'souvenirs' && navLinks\?\.contains\(link\)/);
  assert.match(navigationClick, /setNavDrawerOpen\(false\);[\s\S]*?memoriesNotice\.showModal\(\);[\s\S]*?return;/);
  assert.ok(navigationClick.indexOf('memoriesNotice.showModal()') < navigationClick.indexOf('setAppActiveSection(target)'));
  assert.match(script, /Cette page n’est pas encore fonctionnelle\. Nous travaillons actuellement à son amélioration\. Elle sera disponible prochainement\. ❤️/);
  assert.match(script, /data-memories-notice-close/);
});

test('les libellés du menu sont disponibles dans toutes les langues prises en charge', () => {
  for (const key of [
    'nav.menuHome',
    'nav.menuMessages',
    'nav.menuMemories',
    'nav.menuMedia',
    'nav.menuGames',
    'nav.menuSettings',
    'nav.closeMenu'
  ]) {
    assert.equal(Array.from(translations.matchAll(new RegExp(`'${key}':`, 'g'))).length, 8, `${key} doit exister dans les huit langues`);
  }
});

test('l’ouverture du tiroir synchronise le voile, l’inertie et les attributs accessibles', () => {
  function createNode() {
    const attributes = new Map();
    const classes = new Set();
    return {
      attributes,
      classes,
      classList: {
        toggle(name, force) {
          if (force) classes.add(name);
          else classes.delete(name);
          return force;
        }
      },
      setAttribute(name, value) { attributes.set(name, value); },
      toggleAttribute(name, force) {
        if (force) attributes.set(name, '');
        else attributes.delete(name);
      }
    };
  }

  const nodes = new Map([
    ['navDrawer', createNode()],
    ['navLinks', createNode()],
    ['navToggle', createNode()],
    ['navBackdrop', createNode()]
  ]);
  const context = vm.createContext({ document: { getElementById: id => nodes.get(id) } });
  vm.runInContext(getFunctionSource('setNavDrawerOpen'), context);

  vm.runInContext('setNavDrawerOpen(true)', context);
  assert.equal(nodes.get('navDrawer').attributes.has('inert'), false);
  assert.equal(nodes.get('navDrawer').attributes.get('aria-hidden'), 'false');
  assert.equal(nodes.get('navLinks').classes.has('open'), true);
  assert.equal(nodes.get('navLinks').attributes.has('inert'), false);
  assert.equal(nodes.get('navLinks').attributes.get('aria-hidden'), 'false');
  assert.equal(nodes.get('navToggle').attributes.get('aria-expanded'), 'true');
  assert.equal(nodes.get('navBackdrop').classes.has('open'), true);
  assert.equal(nodes.get('navBackdrop').attributes.has('inert'), false);

  vm.runInContext('setNavDrawerOpen(false)', context);
  assert.equal(nodes.get('navDrawer').attributes.has('inert'), true);
  assert.equal(nodes.get('navDrawer').attributes.get('aria-hidden'), 'true');
  assert.equal(nodes.get('navLinks').classes.has('open'), false);
  assert.equal(nodes.get('navLinks').attributes.has('inert'), true);
  assert.equal(nodes.get('navLinks').attributes.get('aria-hidden'), 'true');
  assert.equal(nodes.get('navToggle').attributes.get('aria-expanded'), 'false');
  assert.equal(nodes.get('navBackdrop').classes.has('open'), false);
  assert.equal(nodes.get('navBackdrop').attributes.has('inert'), true);
});

test('la rubrique active reste visible et est annoncée comme page courante', () => {
  const links = ['accueil', 'messages', 'souvenirs'].map(section => ({
    dataset: { section },
    attributes: new Map(),
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); }
  }));
  const context = vm.createContext({
    document: { querySelectorAll: () => links },
    getAppCurrentSection: () => 'messages'
  });
  vm.runInContext(getFunctionSource('updateNavMenuForActiveSection'), context);
  vm.runInContext('updateNavMenuForActiveSection()', context);

  assert.equal(links[0].attributes.has('aria-current'), false);
  assert.equal(links[1].attributes.get('aria-current'), 'page');
  assert.equal(links[2].attributes.has('aria-current'), false);
  assert.doesNotMatch(getFunctionSource('updateNavMenuForActiveSection'), /\.hidden\s*=/);
});

test('le dernier message est affiché au rendu et un contrôle permet d’y revenir', () => {
  assert.match(html, /id="messagesJumpToLatest"/);
  assert.match(script, /preserveScroll \|\| !wasAtLatest \? previousScrollTop : list\.scrollHeight/);
  assert.match(script, /target === 'messages' && !wasMessagesActive/);
  assert.match(script, /thread\.addEventListener\('scroll', updateMessagesJumpButton/);
  assert.match(script, /thread\.scrollTo\(\{ top: thread\.scrollHeight/);
});

test('les images et vidéos des messages ont un aperçu agrandi accessible au clic et au clavier', () => {
  assert.match(script, /data-preview-message-image=/);
  assert.match(script, /data-preview-message-video=/);
  assert.match(html, /data-selection-action="preview-image"/);
  assert.match(script, /action === 'preview-image'/);
  assert.match(script, /async function openMessageMediaPreview\(messageId\)/);
  assert.match(script, /dialog\.showModal\(\)/);
  assert.match(script, /navigateMessageMediaPreview/);
  assert.match(html, /id="messageVideoPreviewContent" controls playsinline/);
  assert.match(html, /data-image-preview-action="delete"/);
  assert.match(script, /openMessageDeleteDialog\(\)/);
  assert.match(script, /\['Enter', ' '\]\.includes\(event\.key\)/);
  assert.match(html, /id="messageImagePreview"/);
  assert.match(html, /data-image-preview-action="download"/);
  assert.match(html, /data-image-preview-action="share"/);
  assert.match(css, /\.message-image-preview:not\(\[open\]\)\s*\{\s*display:\s*none;/);
  assert.match(script, /handleMessageImagePreviewAction/);
});

test('les actions de l’aperçu utilisent un lien média signé avec ou sans téléchargement', async () => {
  const makeContext = () => {
    let clicked = false;
    let signedOptions;
    let sharedUrl = '';
    const link = { href: '', download: '', rel: '', click() { clicked = true; }, remove() {} };
    const context = {
      document: {
        getElementById: () => ({ dataset: { messageId: 'image-1' } }),
        createElement: () => link,
        body: { appendChild() {} }
      },
      window: {
        MessageModule: {
          getMessage: () => ({ id: 'image-1', type: 'image', metadata: { name: 'vacances.jpg', bucket: 'couple-photos', path: 'couple/user/vacances.jpg' } }),
          createSignedMediaUrl: async (bucket, path, options) => {
            signedOptions = options;
            return `https://media.example/${bucket}/${path}`;
          }
        },
        navigator: { share: async ({ url }) => { sharedUrl = url; } },
        setTimeout
      },
      messageAttachmentObjectUrls: new Map(),
      URL: { createObjectURL() { return 'blob:temp'; }, revokeObjectURL() {} },
      showToast() {},
      console
    };
    return {
      context,
      get clicked() { return clicked; },
      get link() { return link; },
      get signedOptions() { return signedOptions; },
      get sharedUrl() { return sharedUrl; }
    };
  };

  const download = makeContext();
  await vm.runInNewContext(`${getFunctionSource('handleMessageImagePreviewAction')}\nhandleMessageImagePreviewAction('download')`, download.context);
  assert.equal(download.clicked, true);
  assert.equal(download.link.download, 'vacances.jpg');
  assert.deepEqual(JSON.parse(JSON.stringify(download.signedOptions)), { download: 'vacances.jpg' });

  const share = makeContext();
  await vm.runInNewContext(`${getFunctionSource('handleMessageImagePreviewAction')}\nhandleMessageImagePreviewAction('share')`, share.context);
  assert.equal(share.sharedUrl, 'https://media.example/couple-photos/couple/user/vacances.jpg');
  assert.equal(share.signedOptions, undefined);
});

test('les quatre médias ont un rendu dédié et conservent leurs sources locales ou signées', () => {
  const context = {
    messageAttachmentObjectUrls: new Map(),
    activeMessageAttachmentUrls: new Set(),
    URL: { createObjectURL: () => 'blob:message-media', revokeObjectURL() {} },
    escapeHtml: value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]),
    formatMediaTime: seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`,
    window: { I18n: { t: key => key } }
  };
  const media = [
    { type: 'image', id: 'image', metadata: { name: 'photo.jpg', bucket: 'couple-photos', path: 'couple/user/photo.jpg' } },
    { type: 'video', id: 'video', metadata: { name: 'clip.mp4', duration: 12, size: 1024, bucket: 'couple-videos', path: 'couple/user/clip.mp4' } },
    { type: 'music', id: 'music', metadata: { name: 'track.mp3', title: 'Titre', artist: 'Artiste', album: 'Album', artwork: 'https://example.test/cover.jpg', bucket: 'couple-music', path: 'couple/user/track.mp3' } },
    { type: 'sticker', id: 'sticker', metadata: { name: 'coeur.png', title: 'Cœur', bucket: 'couple-photos', path: 'couple/user/coeur.png' } }
  ];
  const rendered = vm.runInNewContext(
    `${getFunctionSource('getMessageContentMarkup')}\nmedia.map(message => getMessageContentMarkup(message, media));`,
    { ...context, media }
  );
  const [image, video, music, sticker] = JSON.parse(JSON.stringify(rendered));

  assert.match(image, /message-image-attachment/);
  assert.match(image, /data-message-media="image"/);
  assert.match(video, /message-video-stage/);
  assert.match(video, /controls playsinline/);
  assert.match(video, /data-video-duration/);
  assert.match(video, /data-video-download/);
  assert.match(music, /message-music-card/);
  assert.match(music, /Titre/);
  assert.match(music, /Artiste/);
  assert.match(music, /Album/);
  assert.match(music, /data-message-media="music"/);
  assert.match(sticker, /message-sticker-attachment/);
  assert.match(sticker, /data-save-sticker-id/);
  assert.match(css, /message-bubble--media/);
  assert.match(css, /max-width:\s*min\(100%, 460px\)/);
  assert.match(css, /message-bubble--media\.message-bubble--text\s*\{[^}]*padding:\s*0;[^}]*border:\s*0;[^}]*background:\s*transparent;[^}]*box-shadow:\s*none;/s);
  assert.match(css, /message-image-attachment\s*\{[^}]*padding:\s*0;/s);
  assert.match(css, /message-image-attachment img\s*\{[^}]*object-fit:\s*contain/s);
  assert.match(css, /message-sticker-attachment img\s*\{[^}]*object-fit:\s*contain/s);
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*?message-music-attachment/);
  assert.match(script, /video\.addEventListener\('durationchange', updateDuration\)/);
  assert.match(script, /audio\.addEventListener\('durationchange', updateDuration\)/);
});

test('les bulles et lecteurs vocaux ont des styles adaptés aux thèmes, aux petits écrans et au mouvement réduit', () => {
  assert.match(css, /#messages \.message-bubble--mine\s*\{[^}]*--message-own-bubble/s);
  assert.match(css, /:root\[data-theme="dark"\] #messages \.message-bubble--their/s);
  assert.match(css, /#messages \.message-voice-attachment audio::-webkit-media-controls-play-button/);
  assert.match(css, /#messages \.message-voice-attachment::before\s*\{[^}]*content:/s);
  assert.match(css, /#messages \.reply-preview\s*\{[^}]*border-inline-start/s);
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*?#messages \.message-bubble/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*?#messages \.message-bubble/);
});

test('les animations vocales suivent la lecture réelle et cessent dès la pause ou la fin', () => {
  assert.match(script, /function setMessageVoiceVisualState\(audio, isPlaying\)/);
  assert.match(script, /audio\.classList\.toggle\('is-playing', isPlaying\)/);
  assert.match(script, /attachment\?\.classList\.toggle\('is-playing', isPlaying\)/);
  assert.match(script, /classList\.toggle\('is-voice-playing', isPlaying\)/);
  assert.match(script, /currentTime \/ duration \* 100/);
  assert.match(script, /\['loadedmetadata', 'durationchange', 'timeupdate', 'seeking', 'seeked', 'ended'\]/);
  assert.match(script, /\['pause', 'ended', 'error'\]\.forEach\(type => voiceAudio\.addEventListener\(type, \(\) => \{\s*updateMessageVoiceProgress/);
  assert.match(script, /if \(activeVoicePlaybackAudio && activeVoicePlaybackAudio !== audio\) \{[\s\S]*?setMessageVoiceVisualState\(previousAudio, false\);[\s\S]*?previousAudio\.pause\(\)/);
  assert.match(css, /\.message-bubble\.is-voice-playing::after[\s\S]*?animation: messageVoiceSheen/);
  assert.doesNotMatch(css, /\.message-voice-attachment\.is-playing::before\s*\{[^}]*animation:/);
  assert.match(css, /\.message-reactions:not\(:empty\) > \.message-reaction-chip \{ animation: messageReactionArrive/);
  assert.match(css, /data-message-animations="false"[\s\S]*?animation: none !important/);
});

test('les quatre couleurs personnalisées sont distinctes et stockées dans l’espace du compte', () => {
  for (const id of ['messageBubbleColorSent', 'messageBubbleColorReceived', 'messageBubbleColorSentVoice', 'messageBubbleColorReceivedVoice']) {
    assert.match(html, new RegExp(`id="${id}" type="color"`));
  }
  for (const key of ['sent', 'received', 'sentVoice', 'receivedVoice']) {
    assert.match(html, new RegExp(`data-message-bubble-color="${key}"`));
  }
  assert.match(script, /scope\.write\('bubbleColors', colors\)/);
  assert.match(script, /context\.kind !== 'account'/);
  assert.match(html, /id="resetMessageBubbleColors"/);
  assert.match(script, /resetMessageBubbleColors'[\s\S]*?resetMessageBubbleColors\(\)/);
  assert.match(html, /id="restoreMessageAppearance"/);
  assert.match(css, /var\(--message-sent-color/);
  assert.match(css, /var\(--message-received-voice-color/);
  assert.match(css, /:root\[data-theme="dark"\] #messages \.message-bubble--their \.message-voice-attachment/);
});

test('le retour dans la conversation se replace instantanément sans déplacer le lecteur pendant le rendu', () => {
  assert.match(script, /behavior: 'instant'/);
  assert.match(script, /preserveScroll \|\| !wasAtLatest \? previousScrollTop : list\.scrollHeight/);
});

test('les réactions, sélections et bulles écrites n’ont que des transitions ou animations brèves', () => {
  assert.match(css, /#messages \.message-bubble \{ animation-duration: 360ms/);
  assert.match(css, /#messages \.message-select-control input:checked \{ transform: scale\(1\.08\); \}/);
  assert.match(css, /@keyframes messageReactionArrive[\s\S]*?to \{ opacity: 1; transform: translateY\(0\) scale\(1\); \}/);
  assert.doesNotMatch(css, /#messages \.message-bubble\s*\{[^}]*animation:[^;]*infinite/s);
});

test('le second clic arrête et envoie le vocal via l’outbox existante', () => {
  const initMessages = script.split('async function initMessages() {')[1]?.split('\nfunction initDates()')[0] || '';
  assert.match(initMessages, /if \(voiceRecorder\?\.state === 'recording'\)[\s\S]*?voiceRecorder\.stop\(\)/);
  assert.match(initMessages, /voiceRecorder\.addEventListener\('stop'[\s\S]*?await sendVoicePayload\(voice\)/);
  assert.match(initMessages, /window\.MessageModule\.sendVoiceMessage\(voice\.src, voice\.mimeType, voice\.duration/);
  assert.match(initMessages, /En attente de connexion pour l’envoi/);
  assert.match(script, /function pauseMusicForVoice\(\)/);
  assert.match(script, /function resumeMusicAfterVoice\(\)/);
  assert.match(script, /currentTime: Number\(currentAudio\.currentTime\)/);
  assert.match(script, /currentAudio\.currentTime = Math\.min\(resumeState\.currentTime/);
  assert.match(script, /voiceAudio\.addEventListener\('play', \(\) => beginMessageVoicePlayback\(voiceAudio\)\)/);
  assert.match(script, /function beginMessageVoicePlayback\(audio\)/);
  assert.match(script, /function endMessageVoicePlayback\(audio\)/);
  assert.match(script, /function stopVoicePlaybackForMusicCommand\(\)/);
});

test('le filtre de liens partagés fonctionne et les vidéos sont disponibles dans les médias', () => {
  assert.match(html, /data-media-filter="link"[^>]*><span/);
  assert.match(script, /activeMessageMediaType === 'link' && !\/https\?:\\\/\\\/\/i\.test/);
  assert.match(script, /activeMessageMediaType !== 'link' && message\.type !== activeMessageMediaType/);
  assert.match(html, /data-media-filter="video"><span/);
});

test('les anciens formats restent normalisés et les bulles utilisent deux variantes distinctes', () => {
  assert.match(script, /text: message\.text \|\| message\.content \|\| message\.title \|\| ''/);
  assert.match(script, /message-bubble--\$\{message\.type === 'voice' \? 'voice' : 'text'\}/);
  assert.match(script, /const remote = !src && message\.metadata\?\.bucket && message\.metadata\?\.path/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--text[\s\S]*?border-radius: 999px/);
  assert.match(css, /#messages \.messages-v2-thread \.message-bubble--voice[\s\S]*?background: transparent/);
});

test('un reçu « Vu » exige une bulle partenaire suffisamment visible dans la conversation active', async () => {
  const bubbles = [
    { dataset: { messageId: 'partner-visible' }, isConnected: true },
    { dataset: { messageId: 'partner-partial' }, isConnected: true },
    { dataset: { messageId: 'own-message' }, isConnected: true }
  ];
  const messages = new Map([
    ['partner-visible', { id: 'partner-visible', sender: 'partner' }],
    ['partner-partial', { id: 'partner-partial', sender: 'partner' }],
    ['own-message', { id: 'own-message', sender: 'me' }]
  ]);
  const marked = [];
  let sectionActive = true;
  let visibilityState = 'visible';
  let observer;
  const list = { querySelectorAll: () => bubbles };
  class TestIntersectionObserver {
    constructor(callback, options) {
      this.callback = callback;
      this.options = options;
      this.observed = [];
      observer = this;
    }
    observe(target) { this.observed.push(target); }
    unobserve(target) { this.observed = this.observed.filter(item => item !== target); }
    disconnect() { this.observed = []; }
  }
  const window = {
    IntersectionObserver: TestIntersectionObserver,
    MessageModule: {
      getMessage: id => messages.get(id),
      markMessagesSeen: ids => { marked.push(...ids); return true; }
    }
  };
  const document = {
    visibilityState,
    getElementById(id) {
      if (id === 'modernMessagesList') return list;
      if (id === 'messages') return { classList: { contains: () => sectionActive } };
      return null;
    }
  };
  const context = vm.createContext({ window, document, messageVisibilityObserver: null, console });
  vm.runInContext(`${getFunctionSource('observeVisiblePartnerMessages')}\nobserveVisiblePartnerMessages();`, context);

  assert.equal(observer.options.root, list);
  assert.equal(observer.options.threshold, 0.5);
  assert.deepEqual(observer.observed, [bubbles[0], bubbles[1]]);
  observer.callback([
    { isIntersecting: true, intersectionRatio: 0.49, target: bubbles[1] },
    { isIntersecting: true, intersectionRatio: 0.5, target: bubbles[0] }
  ]);
  await Promise.resolve();
  assert.deepEqual(marked, ['partner-visible']);

  sectionActive = false;
  observer.callback([{ isIntersecting: true, intersectionRatio: 1, target: bubbles[1] }]);
  visibilityState = 'hidden';
  document.visibilityState = visibilityState;
  sectionActive = true;
  observer.callback([{ isIntersecting: true, intersectionRatio: 1, target: bubbles[1] }]);
  await Promise.resolve();
  assert.deepEqual(marked, ['partner-visible']);
});

test('l’interface ne confirme « Envoyé », « Ouvert » ou « Vu » qu’avec l’état serveur correspondant', () => {
  const result = JSON.parse(vm.runInNewContext(`
    ${getFunctionSource('getMessageReceiptStatusMarkup')}
    JSON.stringify([
      getMessageReceiptStatusMarkup({ sender: 'me', deliveryState: 'queued', status: 'pending' }),
      getMessageReceiptStatusMarkup({ sender: 'me', status: 'read' }),
      getMessageReceiptStatusMarkup({ sender: 'me', deliveryState: 'sent', status: 'sent' }),
      getMessageReceiptStatusMarkup({ sender: 'me', deliveryState: 'sent', status: 'opened' }),
      getMessageReceiptStatusMarkup({ sender: 'me', deliveryState: 'sent', status: 'read' }),
      getMessageReceiptStatusMarkup({ sender: 'partner', deliveryState: 'sent', status: 'read' })
    ])
  `));
  assert.deepEqual(result, [
    '',
    '',
    '<span class="message-delivery-status message-delivery-status--receipt" aria-label="Envoyé">📤 Envoyé</span>',
    '<span class="message-delivery-status message-delivery-status--receipt" aria-label="Ouvert">💗 Ouvert</span>',
    '<span class="message-delivery-status message-delivery-status--receipt" aria-label="Vu">👀 Vu</span>',
    ''
  ]);
});








