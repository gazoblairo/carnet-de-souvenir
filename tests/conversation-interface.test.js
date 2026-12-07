const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');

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
  for (const asset of ['css/style.css?v=20261207h', 'js/script.js?v=20261207e', 'js/local-data-scope.js?v=20261207b', 'js/i18n.js?v=20261206a', 'js/messages.js?v=20261206a', 'js/stickers.js?v=20261205a', 'js/notifications.js?v=20261205a']) {
    assert.ok(html.includes(asset), `index.html doit charger ${asset}`);
    assert.ok(worker.includes(`/${asset}`), `le service worker doit précacher ${asset}`);
  }
  assert.match(worker, /CACHE_NAME = 'carnet-v126'/);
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
  const copyHandler = script.split("document.getElementById('copySelectedMessages')?.addEventListener('click', async () => {")[1]?.split('\n  });')[0] || '';
  assert.match(html, /id="startMessageSelection"/);
  assert.match(html, /id="copySelectedMessages"/);
  assert.match(script, /const selectedMessageIds = new Set\(\)/);
  assert.match(script, /data-select-message=/);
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

test('les menus de message s’ouvrent par appui long, se ferment et restent accessibles sans points', () => {
  assert.doesNotMatch(script, /•••/);
  assert.match(script, /}, 520\)/);
  assert.match(script, /Math\.abs\(event\.clientX - swipeStart\.x\) > 10/);
  assert.match(script, /closeMessageActionMenus\(\)/);
  assert.match(script, /document\.addEventListener\('click', event => \{[\s\S]*?closeMessageActionMenus\(\)/);
  assert.match(script, /event\.key === 'Escape'[\s\S]*?closeMessageActionMenus\(\)/);
  assert.match(script, /window\.addEventListener\('popstate'/);
  assert.match(script, /<summary aria-label="Actions du message"[^>]*><span class="message-actions-label">Actions<\/span>/);
  assert.match(script, /data-action="copy"/);
  assert.match(script, /message\.sender === 'me' && message\.type === 'text'/);
});

test('un appui extérieur ferme le menu sans laisser le clic ou Retour naviguer vers l’accueil', () => {
  const outsidePress = script.split('const interceptOutsideMessageMenuPress = event => {')[1]?.split('\n  };')[0] || '';
  const menuPopstate = script.split("window.addEventListener('popstate', () => {")[1]?.split('}, true);')[0] || '';
  const navigationPopstate = script.split("window.addEventListener('popstate', event => {")[1]?.split('\n  });')[0] || '';
  assert.match(script, /document\.addEventListener\('pointerdown', interceptOutsideMessageMenuPress, \{ capture: true, passive: false \}\)/);
  assert.match(script, /document\.addEventListener\('touchstart', interceptOutsideMessageMenuPress, \{ capture: true, passive: false \}\)/);
  assert.match(outsidePress, /event\.preventDefault\(\)/);
  assert.match(outsidePress, /event\.stopImmediatePropagation\(\)/);
  assert.match(outsidePress, /closeMessageActionMenus\(\)/);
  assert.match(script, /if \(sameOutsideMenuPress\(event\)\)[\s\S]*?event\.stopImmediatePropagation\(\)/);
  assert.match(menuPopstate, /if \(messageMenuHistoryEntry\) closeMessageActionMenus\(true\)/);
  assert.match(navigationPopstate, /if \(messageMenuBackConsumed\)\s*\{\s*messageMenuBackConsumed = false;\s*return;/);
});

test('un clic sur un lien de navigation ferme le menu et active la section demandée', () => {
  const pointerStart = script.indexOf('  const interceptOutsideMessageMenuPress = event => {');
  const pointerEnd = script.indexOf('\n  };', pointerStart) + '\n  };'.length;
  const pointerSource = script.slice(pointerStart, pointerEnd);
  const createPointerHandler = new Function('document', 'closeMessageActionMenus', 'window', `
    let outsideMessageMenuPressTarget = null;
    ${pointerSource}
    return interceptOutsideMessageMenuPress;
  `);
  const sameOutsideMenuPressIndex = script.indexOf('const sameOutsideMenuPress = event => {');
  const clickListenerIndex = script.indexOf("  document.addEventListener('click', event => {", sameOutsideMenuPressIndex);
  const clickListenerEnd = script.indexOf('\n  }, true);', clickListenerIndex);
  const clickCallbackStart = script.indexOf('event => {', clickListenerIndex) + 'event => {'.length;
  const clickCallbackBody = script.slice(clickCallbackStart, clickListenerEnd);
  const createClickHandler = new Function('document', 'sameOutsideMenuPress', 'closeMessageActionMenus', `
    let outsideMessageMenuPressTarget = null;
    let longPressClickBubble = null;
    return event => {${clickCallbackBody}
    };
  `);
  const navigationStart = script.indexOf('function initNavigation() {');
  const navigationLinksStart = script.indexOf('  links.forEach(link => {', navigationStart);
  const navigationLinksEnd = script.indexOf("  navToggle?.addEventListener('click'", navigationLinksStart);
  const bindNavigationLinks = new Function(
    'links',
    'setAppActiveSection',
    'syncAppBackSentinel',
    script.slice(navigationLinksStart, navigationLinksEnd)
  );

  const verifyNavigationClick = (withPointerDown) => {
    let menuOpen = true;
    let closeCount = 0;
    let activeSection = 'accueil';
    let preventedCount = 0;
    let stoppedCount = 0;
    let navigationClick;
    const navigationLink = {
      dataset: { section: 'messages' },
      closest(selector) {
        return selector === '.nav-link[data-section]' ? this : null;
      },
      addEventListener(type, handler) {
        if (type === 'click') navigationClick = handler;
      }
    };
    const document = {
      querySelector(selector) {
        return selector === '.message-more-actions[open]' && menuOpen ? {} : null;
      }
    };
    const closeMessageActionMenus = () => {
      menuOpen = false;
      closeCount += 1;
    };
    const event = {
      target: navigationLink,
      preventDefault() { preventedCount += 1; },
      stopPropagation() { stoppedCount += 1; },
      stopImmediatePropagation() { stoppedCount += 1; }
    };

    bindNavigationLinks([navigationLink], target => { activeSection = target; }, () => {});
    if (withPointerDown) {
      createPointerHandler(document, closeMessageActionMenus, { setTimeout() {} })(event);
    }
    createClickHandler(document, () => false, closeMessageActionMenus)(event);

    assert.equal(menuOpen, false);
    assert.equal(closeCount, 1);
    assert.equal(preventedCount, 0);
    assert.equal(stoppedCount, 0);

    navigationClick(event);
    assert.equal(activeSection, 'messages');
    assert.equal(preventedCount, 1);
  };

  verifyNavigationClick(true);
  verifyNavigationClick(false);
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
  assert.match(script, /data-action="preview-image"/);
  assert.match(script, /imagePreviewDialog\.showModal\(\)/);
  assert.match(script, /\['Enter', ' '\]\.includes\(event\.key\)/);
  assert.match(html, /id="messageImagePreview"/);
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
