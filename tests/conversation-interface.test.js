const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8');
const stickers = fs.readFileSync(path.join(root, 'js/stickers.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');

function getFunctionSource(name) {
  const match = script.match(new RegExp(`(?:async\\s+)?function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`));
  assert.ok(match, `la fonction ${name} doit exister`);
  return match[0];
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

test('la bannière hors ligne ne capte aucun clic de la messagerie', () => {
  const bannerRule = css.match(/\.offline-banner\s*\{[^}]*\}/)?.[0] || '';
  assert.match(bannerRule, /pointer-events:\s*none/);
});

test('le compositeur contient un contrôle vocal et une préécoute annulable', () => {
  assert.match(html, /id="messageSendBtn"[^>]*data-mode="record"/);
  assert.match(html, /id="voiceRecordingPreview" controls/);
  assert.match(html, /id="voiceRecordingCancel"/);
  assert.match(css, /#messages \.message-voice-attachment audio/);
});

test('les gestes du compositeur ouvrent les stickers ou la caméra sans envoyer avant confirmation', () => {
  assert.match(html, /id="messageCameraDialog"[^>]*aria-labelledby="messageCameraTitle"/);
  assert.doesNotMatch(html, /id="messageCameraInput"/);
  assert.match(script, /composer\.addEventListener\('pointerdown'/);
  assert.match(script, /document\.addEventListener\('pointermove'/);
  assert.match(script, /document\.addEventListener\('pointercancel'/);
  assert.match(script, /document\.getElementById\('chooseMessageStickers'\);[\s\S]*?stickerTrigger\.click\(\)/);
  assert.match(script, /composer\.addEventListener\('click', event =>[\s\S]*?event\.detail >= 3/);
  assert.match(script, /registerComposerTripleTap\(composerTapState, event, Date\.now\(\)\)/);
  assert.match(script, /navigator\.mediaDevices\?\.getUserMedia/);
  assert.match(script, /const openComposerCamera = \(\) => \{[\s\S]*?void openMessageCamera\(\)/);
  assert.match(script, /window\.MessageModule\?\.sendMediaFiles\?\.\(/);
  assert.doesNotMatch(script, /cameraInput|messageCameraInput/);

  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('canOpenComposerStickerPicker')}
    ${getFunctionSource('registerComposerTripleTap')}
    const empty = { value: '', selectionStart: 0, selectionEnd: 0 };
    const typed = { value: 'bonjour', selectionStart: 7, selectionEnd: 7 };
    const selected = { value: '', selectionStart: 0, selectionEnd: 1 };
    const taps = { count: 0, lastAt: 0, lastX: 0, lastY: 0, pointerType: '' };
    const tap = (time, x = 20) => registerComposerTripleTap(taps, { pointerType: 'touch', clientX: x, clientY: 20 }, time);
    globalThis.gestureTestResult = {
      blankAllowed: canOpenComposerStickerPicker(empty, 0, 2000, false),
      typedBlocked: canOpenComposerStickerPicker(typed, 0, 2000, false),
      selectedBlocked: canOpenComposerStickerPicker(selected, 0, 2000, false),
      keyboardBlocked: canOpenComposerStickerPicker(empty, 1500, 2000, false),
      composingBlocked: canOpenComposerStickerPicker(empty, 0, 2000, true),
      firstTap: tap(100),
      secondTap: tap(300),
      thirdTap: tap(500),
      delayedTap: tap(1400),
      distantTap: tap(1500, 100)
    };
  `, context);
  assert.equal(context.gestureTestResult.blankAllowed, true);
  assert.equal(context.gestureTestResult.typedBlocked, false);
  assert.equal(context.gestureTestResult.selectedBlocked, false);
  assert.equal(context.gestureTestResult.keyboardBlocked, false);
  assert.equal(context.gestureTestResult.composingBlocked, false);
  assert.equal(context.gestureTestResult.firstTap, false);
  assert.equal(context.gestureTestResult.secondTap, false);
  assert.equal(context.gestureTestResult.thirdTap, true);
  assert.equal(context.gestureTestResult.delayedTap, false);
  assert.equal(context.gestureTestResult.distantTap, false);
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
  assert.match(script, /cameraStream\?\.getTracks\?\.\(\)\.forEach\(track => track\.stop\(\)\)/);
  assert.match(script, /cameraVideo\.srcObject = null/);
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
  assert.match(script, /getElementById\('chooseMessagePhotos'\)\?\.addEventListener\('click', \(\) => \{\s*attachmentDialog\?\.close\(\);\s*photoInput\?\.click\(\);/);
  assert.match(script, /getElementById\('chooseMessageVideos'\)\?\.addEventListener\('click', \(\) => \{\s*attachmentDialog\?\.close\(\);\s*videoInput\?\.click\(\);/);
  assert.match(script, /getElementById\('chooseMessageMusic'\)\?\.addEventListener\('click', \(\) => \{\s*attachmentDialog\?\.close\(\);\s*musicInput\?\.click\(\);/);
  assert.match(stickers, /getElement\('chooseMessageStickers'\)\?\.addEventListener\('click', \(\) => \{ getElement\('messageAttachmentMenu'\)\?\.close\(\); openLibrary\(\); \}\)/);
  assert.match(script, /getElementById\('chooseMessageCamera'\)\?\.addEventListener\('click', \(\) => \{\s*attachmentDialog\?\.close\(\);\s*void openMessageCamera\(\);/);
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
  assert.match(script, /scope\.write\('bubbleColors', \{ \.\.\.MESSAGE_BUBBLE_COLOR_DEFAULTS \}\)/);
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
  assert.match(startup, /const prepared = prepareLocalDataScope\(authResult\);[\s\S]*?const dataReady = prepared && await handleLocalScopeTransition\(\)/);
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

test('les fichiers mis à jour sont inclus dans le cache hors ligne versionné', () => {
  for (const asset of ['css/style.css?v=20261209c', 'js/script.js?v=20261209e', 'js/local-data-scope.js?v=20261207b', 'js/i18n.js?v=20261206a', 'js/messages.js?v=20261206a', 'js/stickers.js?v=20261205a', 'js/notifications.js?v=20261205a']) {
    assert.ok(html.includes(asset), `index.html doit charger ${asset}`);
    assert.ok(worker.includes(`/${asset}`), `le service worker doit précacher ${asset}`);
  }
  assert.match(worker, /CACHE_NAME = 'carnet-v134'/);
  assert.match(worker, /new URL\(event\.request\.url\)\.origin !== self\.location\.origin\) return/);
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

test('le panneau regroupe les réglages en six catégories et le préchargement audio est paramétrable', () => {
  const tabMarkup = html.split('<nav class="messages-settings-tabs"')[1]?.split('</nav>')[0] || '';
  assert.equal((tabMarkup.match(/data-settings-tab=/g) || []).length, 6);
  assert.match(html, /id="settingsPanelPerformance"/);
  assert.match(html, /id="messageVoicePreload"/);
  assert.match(script, /bindSelect\('messageVoicePreload', 'voicePreload'\)/);
  assert.match(script, /const preload = getMessageSettings\(\)\.voicePreload === 'metadata' \? 'metadata' : 'none'/);
  for (const key of ['chat.tab.conversations', 'chat.tab.performance', 'chat.voicePreload', 'chat.selectMessages']) {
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
  for (const action of ['copy', 'pin', 'reply', 'favorite', 'delete-for-me', 'copy-selected', 'cancel']) {
    assert.match(html, new RegExp(`data-selection-action="${action}"`));
  }
  assert.match(html, /data-selection-action="open-reactions"[^>]*aria-haspopup="dialog"[\s\S]*?<svg/);
  assert.equal((html.match(/data-selection-action="react"/g) || []).length, 0);
});

test('un clic hors de la barre ferme la sélection sans bloquer ses actions ni le clic synthétique du maintien', () => {
  assert.match(script, /getElementById\('messages'\)\?\.addEventListener\('click'[\s\S]*?shouldDismissMessageSelectionClick\(event\.target, selectionToolbar, longPressClickMessageId\)[\s\S]*?\}, true\)/);
  const context = {};
  vm.runInNewContext(`
    ${getFunctionSource('shouldDismissMessageSelectionClick')}
    const toolbar = { contains: target => target.insideToolbar };
    const target = (messageId = '', insideToolbar = false) => ({
      insideToolbar,
      closest: selector => selector === '.message-bubble' && messageId ? { dataset: { messageId } } : null
    });
    globalThis.dismissClickResults = [
      shouldDismissMessageSelectionClick(target('', true), toolbar, null),
      shouldDismissMessageSelectionClick(target(), toolbar, null),
      shouldDismissMessageSelectionClick(target('message-1'), toolbar, 'message-1'),
      shouldDismissMessageSelectionClick(target('message-2'), toolbar, 'message-1')
    ];
  `, context);
  assert.deepEqual(Array.from(context.dismissClickResults), [false, true, false, true]);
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
    setMessageSelectionMode(true, 'message-1');
    toggleMessageSelection('message-2');
    toggleMessageSelection('message-1');
    setMessageSelectionMode(false);
  `, context);
  assert.equal(context.messageSelectionMode, false);
  assert.equal(context.selectedMessageIds.size, 0);
});

test('la navigation garde son gestionnaire normal sans intercepteur du menu contextuel', () => {
  const navigationStart = script.indexOf('function initNavigation() {');
  const navigationLinksStart = script.indexOf('  links.forEach(link => {', navigationStart);
  const navigationLinksEnd = script.indexOf("  navToggle?.addEventListener('click'", navigationLinksStart);
  const navigationLinks = script.slice(navigationLinksStart, navigationLinksEnd);
  assert.match(navigationLinks, /link\.addEventListener\('click'/);
  assert.doesNotMatch(script, /interceptOutsideMessageMenuPress|messageMenuBackConsumed|message-more-actions/);
});

test('le dernier message est affiché au rendu et un contrôle permet d’y revenir', () => {
  assert.match(html, /id="messagesJumpToLatest"/);
  assert.match(script, /preserveScroll \|\| !wasAtLatest \? previousScrollTop : list\.scrollHeight/);
  assert.match(script, /target === 'messages' && !wasMessagesActive/);
  assert.match(script, /thread\.addEventListener\('scroll', updateMessagesJumpButton/);
  assert.match(script, /thread\.scrollTo\(\{ top: thread\.scrollHeight/);
});

test('les images des messages ont un aperçu agrandi accessible au clic et au clavier', () => {
  assert.match(script, /data-preview-message-image=/);
  assert.match(html, /data-selection-action="preview-image"/);
  assert.match(script, /action === 'preview-image'/);
  assert.match(script, /imagePreviewDialog\.showModal\(\)/);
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
  assert.match(script, /resetMessageBubbleColors'[\s\S]*?scope\.write\('bubbleColors', \{ \.\.\.MESSAGE_BUBBLE_COLOR_DEFAULTS \}\)/);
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
