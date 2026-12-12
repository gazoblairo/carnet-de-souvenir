(() => {
  'use strict';

  const CALL_STATES = new Set(['outgoing', 'incoming', 'connecting', 'in-progress', 'ended', 'failed']);
  const CALL_TYPES = new Set(['audio', 'video']);
  const CALL_STATUSES = new Set(['ringing', 'accepted', 'rejected', 'cancelled', 'missed', 'ended', 'failed']);
  const SIGNAL_EVENTS = new Set(['sdp', 'ice', 'ready']);
  const CALL_TIMEOUT_MS = 60_000;
  const SUBSCRIPTION_TIMEOUT_MS = 20_000;
  const MAX_RECONNECT_ATTEMPTS = 7;
  const ICE_RECONNECT_GRACE_MS = 12_000;
  const MAX_ICE_RESTARTS = 2;
  const MAX_PENDING_ICE_CANDIDATES = 128;
  const MAX_SEEN_SIGNAL_MESSAGES = 512;
  const FAILED_ICE_GRACE_MS = 45_000;
  const STUN_ICE_SERVERS = Object.freeze([
    Object.freeze({ urls: 'stun:stun.l.google.com:19302' })
  ]);
  const screen = document.getElementById('callScreen');
  const callMenu = document.querySelector('.messages-call-menu');

  if (!screen || !callMenu) return;

  const callTrigger = document.getElementById('messagesCallTrigger');
  const callOptions = document.getElementById('messagesCallOptions');
  const statusElement = document.getElementById('callStatus');
  const duration = document.getElementById('callDuration');
  const partnerName = document.getElementById('callPartnerName');
  const partnerPhoto = document.getElementById('callPartnerPhoto');
  const partnerAvatar = document.getElementById('callPartnerAvatar');
  const backgroundPhoto = document.getElementById('callBackgroundPhoto');
  const partnerInitials = document.getElementById('callPartnerInitials');
  const connectionQuality = document.getElementById('callConnectionQuality');
  const videoStage = document.getElementById('callVideoStage');
  const localVideo = document.getElementById('callLocalVideo');
  const localVideoFrame = document.querySelector('.call-local-video');
  const remoteVideo = document.getElementById('callRemoteVideo');
  const localVideoPlaceholder = document.getElementById('callLocalPlaceholder');
  const remoteVideoPlaceholder = document.getElementById('callRemotePlaceholder');
  const controls = document.getElementById('callControls');
  const incomingControls = document.getElementById('callIncomingControls');
  const returnButton = document.getElementById('callReturnButton');
  const microphoneButton = screen.querySelector('[data-call-action="toggle-microphone"]');
  const cameraButton = screen.querySelector('[data-call-action="toggle-camera"]');
  const switchCameraButton = document.getElementById('callSwitchCamera');
  const hangupButton = screen.querySelector('[data-call-action="hangup"]');
  const acceptButton = screen.querySelector('[data-call-action="accept"]');
  const remoteAudio = document.getElementById('callRemoteAudio');
  const callName = document.getElementById('messagesPartnerName');
  const conversationPhoto = document.getElementById('messagePartnerAvatar');
  const minimizeButton = document.getElementById('callMinimizeButton');
  const mini = document.getElementById('callMini');
  const miniPhoto = document.getElementById('callMiniPhoto');
  const miniInitials = document.getElementById('callMiniInitials');
  const miniName = document.getElementById('callMiniName');
  const miniStatus = document.getElementById('callMiniStatus');
  const miniDuration = document.getElementById('callMiniDuration');
  const miniRestore = document.getElementById('callMiniRestore');
  const miniHangup = document.getElementById('callMiniHangup');
  const speakerButton = document.getElementById('callSpeakerButton');
  const wakeLockStatus = document.getElementById('callWakeLockStatus');

  let state = 'outgoing';
  let type = 'audio';
  let elapsedSeconds = 0;
  let startedAt = null;
  let durationTimer = null;
  let ringingTimer = null;
  let menuCloseTimer = null;
  let previousFocus = null;
  let microphoneMuted = false;
  let cameraEnabled = false;
  let cameraFacingMode = 'user';
  let cameraSwitchInFlight = false;
  let cameraFallbackMessage = null;
  let speakerEnabled = false;
  let callMinimized = false;
  let currentUserId = null;
  let accountGeneration = 0;
  let callActionInFlight = false;
  let callsChannel = null;
  let callsChannelUserId = null;
  let callsSubscriptionPromise = null;
  let callsSubscriptionCancel = null;
  let callsSubscriptionTimeout = null;
  let callsReconnectTimer = null;
  let callsReconnectAttempts = 0;
  let accountReconnectTimer = null;
  let accountReconnectAttempts = 0;
  let signalChannel = null;
  let signalCallId = null;
  let signalSubscribed = false;
  let signalSubscriptionPromise = null;
  let signalSubscriptionCancel = null;
  let signalSubscribingCallId = null;
  let signalReconnectTimer = null;
  let signalReconnectAttempts = 0;
  let signalHandlers = new Set();
  let activeCall = null;
  let finishedCallIds = new Set();
  let localOutboundCallPending = false;
  let pendingLocalAcceptCallId = null;
  let locallyAuthorizedCallIds = new Set();
  let peerConnection = null;
  let localMediaStream = null;
  let remoteMediaStream = null;
  let remoteAudioStream = null;
  let localVideoDrag = null;
  let mediaCallId = null;
  let mediaSetupPromise = null;
  let pendingIceCandidates = [];
  let seenSignalMessages = new Set();
  let mediaReady = false;
  let remoteMediaReady = false;
  let readyReplySent = false;
  let initialOfferCreated = false;
  let iceRestartAttempts = 0;
  let iceReconnectTimer = null;
  let mediaFailureEndTimer = null;
  let mediaFailureMessage = null;
  let mediaFailureCallId = null;
  let locallyStoppedCallId = null;
  let screenWakeLock = null;
  let screenWakeLockRequest = null;
  let screenWakeLockReleaseHandler = null;
  let partnerUserId = null;
  let coupleId = null;
  let seenIncomingIds = new Set();
  let notifiedCallActions = new Set();
  let authSubscription = null;

  function formatDuration(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function updateDuration() {
    if (startedAt !== null) elapsedSeconds = Math.floor((Date.now() - startedAt) / 1000);
    duration.textContent = formatDuration(elapsedSeconds);
    if (miniDuration) miniDuration.textContent = formatDuration(elapsedSeconds);
  }

  function dispatchAction(action, callId = activeCall?.id || null) {
    if (callId) {
      const notificationKey = `${callId}:${action}`;
      if (notifiedCallActions.has(notificationKey)) return;
      notifiedCallActions.add(notificationKey);
    }
    window.dispatchEvent(new CustomEvent('carnet:call-action', {
      detail: { action, state, type, callId }
    }));
  }

  function dispatchStateChange() {
    window.dispatchEvent(new CustomEvent('carnet:call-statechange', {
      detail: { state, type, callId: activeCall?.id || null }
    }));
  }

  function updatePartner(partner = {}) {
    const name = partner.name || callName?.textContent?.trim() || 'Votre moitié';
    const photo = partner.photo || partner.avatar || conversationPhoto?.src || 'assets/images/couple.svg';
    const fallbackInitial = name && name !== 'Votre moitié'
      ? Array.from(name.trim())[0].toUpperCase()
      : '♥';
    const hasCustomPhoto = !!photo
      && !/couple\.svg(?:$|[?#])/i.test(String(photo));
    const displayPhoto = hasCustomPhoto ? photo : 'assets/images/couple.svg';
    partnerName.textContent = name;
    partnerPhoto.src = displayPhoto;
    partnerAvatar.src = displayPhoto;
    backgroundPhoto?.setAttribute('src', displayPhoto);
    partnerPhoto.alt = `Photo de ${name}`;
    if (partnerInitials) {
      partnerInitials.textContent = fallbackInitial;
      partnerInitials.hidden = hasCustomPhoto;
    }
    partnerPhoto.hidden = !hasCustomPhoto;
    if (miniName) miniName.textContent = name;
    if (miniPhoto) {
      miniPhoto.src = displayPhoto;
      miniPhoto.hidden = !hasCustomPhoto;
    }
    if (miniInitials) {
      miniInitials.textContent = fallbackInitial;
      miniInitials.hidden = hasCustomPhoto;
    }
  }

  function render() {
    const typeLabel = type === 'video' ? 'vidéo' : 'audio';
    const stateLabels = {
      outgoing: `Appel ${typeLabel} sortant…`,
      incoming: `Appel ${typeLabel} entrant`,
      connecting: type === 'audio' ? 'Connexion audio…' : `Connexion ${typeLabel}…`,
      'in-progress': `Appel ${typeLabel} connecté`,
      ended: 'Appel terminé',
      failed: 'L’appel a échoué'
    };

    screen.dataset.callState = state;
    screen.dataset.callType = type;
    statusElement.textContent = stateLabels[state];
    if (state === 'in-progress' && cameraFallbackMessage) {
      statusElement.textContent = cameraFallbackMessage;
    }
    duration.hidden = state !== 'in-progress' && state !== 'ended';
    videoStage.hidden = type !== 'video';
    controls.hidden = state === 'incoming' || state === 'ended' || state === 'failed';
    incomingControls.hidden = state !== 'incoming';
    returnButton.hidden = state !== 'ended' && state !== 'failed';
    microphoneButton.hidden = state !== 'in-progress';
    if (cameraButton) {
      cameraButton.hidden = type !== 'video' || state !== 'in-progress';
      cameraButton.disabled = callActionInFlight || cameraSwitchInFlight || !localMediaStream;
      cameraButton.setAttribute('aria-pressed', String(!cameraEnabled));
      cameraButton.setAttribute('aria-label', cameraEnabled ? 'Couper la caméra' : 'Activer la caméra');
      const cameraLabel = cameraButton.querySelector('small');
      if (cameraLabel) cameraLabel.textContent = cameraEnabled ? 'Caméra active' : 'Caméra coupée';
    }
    if (switchCameraButton) {
      switchCameraButton.hidden = type !== 'video' || state !== 'in-progress';
      switchCameraButton.disabled = callActionInFlight || cameraSwitchInFlight || !cameraEnabled;
    }
    hangupButton.hidden = state === 'incoming';
    if (acceptButton) acceptButton.hidden = false;
    microphoneButton.disabled = callActionInFlight || !localMediaStream;
    hangupButton.disabled = callActionInFlight;
    acceptButton.disabled = callActionInFlight;
    incomingControls.querySelectorAll?.('[data-call-action]')?.forEach(button => {
      button.disabled = callActionInFlight;
    });
    minimizeButton.hidden = state === 'ended' || state === 'failed'
      || (type === 'video' && ['connecting', 'in-progress'].includes(state));
    if (connectionQuality) {
      const qualityLabels = {
        outgoing: 'Sonnerie',
        incoming: 'Appel entrant',
        connecting: 'Connexion en cours',
        'in-progress': 'Connexion excellente',
        ended: 'Appel terminé',
        failed: 'Connexion interrompue'
      };
      const qualityDot = connectionQuality.querySelector('span');
      const qualityText = connectionQuality.querySelector('strong');
      if (qualityText) qualityText.textContent = qualityLabels[state];
      if (qualityDot) {
        qualityDot.style.background = state === 'failed' ? '#df3f58'
          : state === 'connecting' || state === 'outgoing' || state === 'incoming' ? '#f5c85b'
            : '#64d4a2';
      }
    }
    if (miniStatus) {
      miniStatus.textContent = stateLabels[state];
    }

    if (state === 'in-progress' || state === 'ended') updateDuration();
    syncVideoElements();
  }

  function isConnectedCall() {
    return state === 'in-progress' && activeCall?.status === 'accepted'
      && peerConnection?.connectionState === 'connected';
  }

  function showWakeLockLimitation(message) {
    if (!wakeLockStatus) return;
    wakeLockStatus.textContent = message;
    wakeLockStatus.hidden = false;
  }

  function clearWakeLockLimitation() {
    if (!wakeLockStatus) return;
    wakeLockStatus.textContent = '';
    wakeLockStatus.hidden = true;
  }

  function releaseScreenWakeLock() {
    const sentinel = screenWakeLock;
    screenWakeLock = null;
    if (!sentinel) return;
    if (screenWakeLockReleaseHandler) {
      sentinel.removeEventListener?.('release', screenWakeLockReleaseHandler);
      screenWakeLockReleaseHandler = null;
    }
    if (sentinel.released) return;
    try {
      void sentinel.release().catch(error => {
        console.warn('Could not release the screen wake lock.', { name: error?.name || 'Error' });
      });
    } catch (error) {
      console.warn('Could not release the screen wake lock.', { name: error?.name || 'Error' });
    }
  }

  function handleWakeLockRelease(sentinel) {
    if (screenWakeLock !== sentinel) return;
    screenWakeLock = null;
    screenWakeLockReleaseHandler = null;
    if (isConnectedCall() && document.visibilityState !== 'hidden') {
      showWakeLockLimitation('Le système a libéré le verrouillage : l’écran peut s’éteindre pendant l’appel.');
    }
  }

  function synchronizeScreenWakeLock() {
    if (!isConnectedCall()) {
      releaseScreenWakeLock();
      clearWakeLockLimitation();
      return Promise.resolve();
    }
    if (document.visibilityState === 'hidden' || document.hidden === true) {
      releaseScreenWakeLock();
      return Promise.resolve();
    }
    const wakeLock = window.navigator?.wakeLock;
    if (typeof wakeLock?.request !== 'function') {
      showWakeLockLimitation('Le navigateur ne permet pas de garder l’écran allumé; il peut s’éteindre pendant l’appel.');
      return Promise.resolve();
    }
    if (screenWakeLock && !screenWakeLock.released) {
      clearWakeLockLimitation();
      return Promise.resolve();
    }
    if (screenWakeLockRequest) return screenWakeLockRequest;

    let request;
    request = (async () => {
      try {
        const sentinel = await wakeLock.request('screen');
        if (!isConnectedCall() || document.visibilityState === 'hidden' || document.hidden === true) {
          await sentinel.release();
          return;
        }
        if (sentinel.released) {
          showWakeLockLimitation('Le système a libéré le verrouillage : l’écran peut s’éteindre pendant l’appel.');
          return;
        }
        screenWakeLock = sentinel;
        screenWakeLockReleaseHandler = () => handleWakeLockRelease(sentinel);
        sentinel.addEventListener('release', screenWakeLockReleaseHandler, { once: true });
        clearWakeLockLimitation();
      } catch {
        if (isConnectedCall() && document.visibilityState !== 'hidden') {
          showWakeLockLimitation('Le navigateur ou le système a refusé le verrouillage : l’écran peut s’éteindre.');
        }
      } finally {
        if (screenWakeLockRequest === request) screenWakeLockRequest = null;
      }
    })();
    screenWakeLockRequest = request;
    return request;
  }

  function handleCallVisibilityChange() {
    void synchronizeScreenWakeLock();
  }

  function handleCallPageHide() {
    releaseScreenWakeLock();
  }

  function handleCallPageShow() {
    void synchronizeScreenWakeLock();
  }

  function open() {
    if (callMinimized) {
      screen.hidden = true;
      if (mini) mini.hidden = false;
      return;
    }
    if (screen.hidden) {
      previousFocus = callMenu.contains(document.activeElement)
        ? callTrigger
        : document.activeElement;
    }
    screen.hidden = false;
    if (mini) mini.hidden = true;
    screen.querySelector('[data-call-action="accept"]:not([hidden]), [data-call-action="hangup"]:not([hidden]), .call-return-button:not([hidden])')?.focus();
  }

  function setUiState(nextState, callType = type, message = null) {
    if (!CALL_STATES.has(nextState)) throw new TypeError(`État d’appel inconnu : ${nextState}`);
    if (!CALL_TYPES.has(callType)) throw new TypeError(`Type d’appel inconnu : ${callType}`);
    type = callType;
    state = nextState;
    updatePartner();
    screen.setAttribute('aria-busy', String(nextState === 'outgoing' || nextState === 'connecting'));
    window.clearInterval(durationTimer);
    durationTimer = null;
    if (nextState === 'in-progress' && startedAt === null) startedAt = Date.now();
    if (nextState === 'ended' || nextState === 'failed') startedAt = null;
    if (nextState === 'in-progress') durationTimer = window.setInterval(updateDuration, 1000);
    render();
    if (message) statusElement.textContent = message;
    void synchronizeScreenWakeLock();
    open();
    dispatchStateChange();
  }

  function positionCallMenu() {
    callMenu.classList.remove('opens-upward');
    const triggerBounds = callTrigger.getBoundingClientRect();
    const optionsBounds = callOptions.getBoundingClientRect();
    const menuBounds = callMenu.getBoundingClientRect();
    const margin = 12;
    const availableBelow = Math.max(0, window.innerHeight - triggerBounds.bottom - margin);
    const availableAbove = Math.max(0, triggerBounds.top - margin);
    const openUpward = availableBelow < optionsBounds.height && availableAbove > availableBelow;

    if (openUpward) callMenu.classList.add('opens-upward');
    callOptions.style.maxHeight = `${openUpward ? availableAbove : availableBelow}px`;
    const minLeft = margin - menuBounds.left;
    const maxLeft = Math.max(minLeft, window.innerWidth - margin - menuBounds.left - optionsBounds.width);
    const rightAlignedLeft = menuBounds.width - optionsBounds.width;
    callOptions.style.left = `${Math.min(maxLeft, Math.max(minLeft, rightAlignedLeft))}px`;
    callOptions.style.right = 'auto';
  }

  function openCallMenu() {
    window.clearTimeout(menuCloseTimer);
    menuCloseTimer = null;
    callMenu.classList.remove('is-closing');
    callMenu.open = true;
    callTrigger.setAttribute('aria-expanded', 'true');
    positionCallMenu();
  }

  function closeCallMenu(animate = true) {
    if (!callMenu.open) return;
    window.clearTimeout(menuCloseTimer);
    callTrigger.setAttribute('aria-expanded', 'false');
    if (!animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      callMenu.open = false;
      callMenu.classList.remove('is-closing');
      menuCloseTimer = null;
      return;
    }
    callMenu.classList.add('is-closing');
    menuCloseTimer = window.setTimeout(() => {
      callMenu.open = false;
      callMenu.classList.remove('is-closing', 'opens-upward');
      menuCloseTimer = null;
    }, 170);
  }

  function clearCallTimers() {
    window.clearTimeout(ringingTimer);
    ringingTimer = null;
    window.clearInterval(durationTimer);
    durationTimer = null;
  }

  function normalizeCallRow(row) {
    if (!row || typeof row !== 'object') return null;
    const id = row.id || row.call_id;
    if (id === undefined || id === null || !row.caller_id || !row.callee_id
      || !CALL_TYPES.has(row.call_type) || !CALL_STATUSES.has(row.status)) return null;
    return {
      id: String(id),
      callerId: String(row.caller_id),
      calleeId: String(row.callee_id),
      type: row.call_type,
      status: row.status,
      createdAt: row.created_at || null
    };
  }

  function callIdFromRpcResult(result) {
    if (Array.isArray(result) && result.length !== 1) return null;
    const value = Array.isArray(result) ? result[0] : result;
    if (typeof value === 'string' || typeof value === 'number') return String(value);
    if (value && typeof value === 'object') {
      const id = value.id || value.call_id;
      if (id !== undefined && id !== null) return String(id);
    }
    return null;
  }

  function callRowFromRpcResult(result) {
    if (Array.isArray(result) && result.length !== 1) return null;
    const value = Array.isArray(result) ? result[0] : result;
    return normalizeCallRow(value);
  }

  function safeCallErrorCode(error) {
    return typeof error?.code === 'string' && /^(?:[0-9A-Z]{5}|PGRST\d{3})$/i.test(error.code)
      ? error.code.toUpperCase()
      : null;
  }

  function safeCallErrorCategory(error) {
    const code = safeCallErrorCode(error);
    if (code === '42501') return 'permission_denied';
    if (code === '23505') return 'constraint_conflict';
    if (code === 'PGRST202' || code === '42883') return 'rpc_not_found';

    const message = typeof error?.message === 'string' ? error.message.toLowerCase() : '';
    if (message.includes('row-level security') || message.includes('permission denied')) return 'permission_denied';
    if (message.includes('fetch') || message.includes('network') || message.includes('connection')) return 'network_error';
    if (message.includes('timeout') || message.includes('timed out')) return 'timeout';
    if (message.includes('jwt') || message.includes('token')) return 'authentication_error';
    return 'unclassified';
  }

  function callStartStageLabel(stage) {
    return ({
      'session validation': 'la vérification de session',
      'partner resolution': 'la vérification du partenaire',
      'Realtime subscription': 'l’abonnement Realtime',
      'start_call RPC': 'la RPC start_call',
      'RPC response validation': 'la validation de sa réponse',
      'call row confirmation': 'la confirmation de la ligne calls',
      'partner verification': 'la vérification du partenaire retourné',
      'cancel_call confirmation': 'la confirmation de l’annulation'
    })[stage] || 'le démarrage de l’appel';
  }

  function rpcResultShape(result) {
    const value = Array.isArray(result) ? result[0] : result;
    if (Array.isArray(result)) return { type: 'array', length: result.length, firstType: typeof value };
    if (value && typeof value === 'object') {
      return { type: 'object', keys: Object.keys(value).slice(0, 12) };
    }
    return { type: typeof value };
  }

  function logCallStartFailure(stage, error, extra = {}) {
    const knownErrorNames = new Set(['Error', 'TypeError', 'PostgrestError', 'AuthApiError', 'FunctionsHttpError']);
    const details = {
      stage,
      errorName: knownErrorNames.has(error?.name) ? error.name : 'Error',
      code: safeCallErrorCode(error),
      category: safeCallErrorCategory(error),
      realtimeStatus: error?.realtimeStatus || null,
      ...extra
    };
    console.error('Call startup failed.', details);
  }

  function makeCallsSubscriptionError(status) {
    const error = new Error(`Postgres Changes subscription status: ${status}`);
    error.name = 'RealtimeSubscriptionError';
    error.realtimeStatus = status;
    return error;
  }

  function callStartFailureMessage(stage, error) {
    const code = safeCallErrorCode(error);
    const category = safeCallErrorCategory(error);
    if (stage === 'start_call RPC' && category === 'permission_denied') {
      const codeHint = code ? ` (${code})` : '';
      return `Supabase a refusé la RPC start_call${codeHint}. Vérifiez ses droits EXECUTE et les règles RLS appliquées par la fonction.`;
    }
    if (stage === 'start_call RPC' && category === 'rpc_not_found') {
      return 'La RPC start_call est introuvable ou sa signature ne correspond pas à l’appel du client.';
    }
    if (stage === 'RPC response validation') {
      return 'La RPC start_call a répondu sans renvoyer un identifiant d’appel reconnu.';
    }
    if (stage === 'call row confirmation' && category === 'permission_denied') {
      return 'start_call a répondu, mais la lecture de la ligne calls est refusée par les droits SELECT/RLS.';
    }
    if (stage === 'call row confirmation') {
      return 'start_call a répondu, mais la ligne créée n’a pas pu être confirmée. Vérifiez le retour RPC, le schéma de calls et les règles SELECT/RLS.';
    }
    if (stage === 'partner resolution' && category === 'permission_denied') {
      const codeHint = code ? ` (${code})` : '';
      return `Supabase a refusé la lecture du jumelage${codeHint}. Vérifiez les règles SELECT/RLS de couple_members.`;
    }
    if (stage === 'partner verification') {
      return 'L’appel reçu du serveur ne correspond pas au partenaire associé à ce compte.';
    }
    if (stage === 'Realtime subscription') {
      switch (error?.realtimeStatus) {
        case 'CHANNEL_ERROR':
          return 'Supabase n’a pas pu établir l’abonnement aux appels. Vérifiez votre connexion et réessayez.';
        case 'TIMED_OUT':
          return 'Supabase n’a pas répondu à temps pour établir l’abonnement aux appels.';
        case 'CLOSED':
          return 'Le canal des mises à jour d’appels s’est fermé avant son activation.';
        case 'LOCAL_TIMEOUT':
          return 'Le service des appels n’a pas confirmé sa connexion après 20 secondes.';
        case 'NOT_CONFIRMED':
          return 'Le service des appels n’est pas connecté; aucun appel n’a été lancé.';
        case 'SUBSCRIBE_THROWN':
          return 'Le service des appels n’a pas pu être démarré. Vérifiez votre connexion et réessayez.';
        default:
          return 'Le service des appels n’a pas pu être connecté. Vérifiez votre connexion et réessayez.';
      }
    }
    const codeHint = code ? ` · code ${code}` : '';
    const categoryHint = ({
      network_error: ' (erreur réseau)',
      timeout: ' (délai d’attente dépassé)',
      authentication_error: ' (échec de validation de session)',
      constraint_conflict: ' (conflit de contrainte serveur)',
      permission_denied: ' (permissions/RLS refusées)'
    })[category] || '';
    return `Échec pendant ${callStartStageLabel(stage)}${categoryHint}${codeHint}.`;
  }

  async function getVerifiedSession(expectedUserId = null) {
    const client = window.supabaseClient;
    if (!client?.auth?.getSession || !client?.auth?.getUser) {
      throw new Error('La connexion Supabase n’est pas disponible.');
    }
    const { data: sessionData, error: sessionError } = await client.auth.getSession();
    if (sessionError) throw sessionError;
    const session = sessionData?.session;
    const userId = session?.user?.id;
    if (!userId || !session.access_token) throw new Error('Connectez-vous pour utiliser les appels.');
    const { data: verifiedData, error: verifiedError } = await client.auth.getUser(session.access_token);
    if (verifiedError) throw verifiedError;
    if (verifiedData?.user?.id !== userId || (expectedUserId && userId !== expectedUserId)) {
      throw new Error('La session du compte a changé. Réessayez.');
    }
    const { data: currentData, error: currentError } = await client.auth.getSession();
    if (currentError) throw currentError;
    if (currentData?.session?.user?.id !== userId
      || currentData?.session?.access_token !== session.access_token) {
      throw new Error('La session du compte a changé. Réessayez.');
    }
    return { client, userId };
  }

  async function resolvePartner(client, userId, generation = accountGeneration) {
    const { data: membership, error: membershipError } = await client
      .from('couple_members')
      .select('couple_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (membershipError) throw membershipError;
    if (!membership?.couple_id) throw new Error('Aucun partenaire n’est associé à ce compte.');

    const { data: members, error: membersError } = await client
      .from('couple_members')
      .select('user_id')
      .eq('couple_id', membership.couple_id);
    if (membersError) throw membersError;
    if (generation !== accountGeneration || userId !== currentUserId) {
      throw new Error('Le compte actif a changé. Réessayez.');
    }
    const memberIds = [...new Set((members || []).map(member => String(member.user_id)))];
    if (!memberIds.includes(String(userId))) throw new Error('Le jumelage du compte n’a pas pu être vérifié.');
    const partners = memberIds.filter(memberId => memberId !== String(userId));
    if (partners.length !== 1) throw new Error('Le partenaire associé à ce compte n’a pas pu être vérifié.');
    return { coupleId: String(membership.couple_id), partnerId: partners[0] };
  }

  function isParticipant(call, userId = currentUserId) {
    return !!call && !!userId && (call.callerId === userId || call.calleeId === userId);
  }

  async function fetchCall(client, callId, userId, generation = accountGeneration) {
    const { data, error } = await client.from('calls').select('*').eq('id', callId).maybeSingle();
    if (error) throw error;
    if (generation !== accountGeneration || userId !== currentUserId) {
      throw new Error('Le compte actif a changé.');
    }
    const call = normalizeCallRow(data);
    if (!call || !isParticipant(call, userId)) {
      throw new Error('L’appel n’a pas pu être confirmé par le serveur.');
    }
    return call;
  }

  async function removeRealtimeChannel(channel) {
    if (!channel) return;
    const client = window.supabaseClient;
    if (client?.removeChannel) {
      const result = await client.removeChannel(channel);
      if (result === 'error') throw new Error('Realtime n’a pas pu fermer le canal d’appel.');
      return;
    }
    await channel.unsubscribe();
  }

  async function unsubscribeSignal() {
    const previous = signalChannel;
    signalSubscriptionCancel?.();
    signalSubscriptionCancel = null;
    signalChannel = null;
    signalCallId = null;
    signalSubscribed = false;
    signalSubscriptionPromise = null;
    signalSubscribingCallId = null;
    if (signalReconnectTimer !== null) window.clearTimeout(signalReconnectTimer);
    signalReconnectTimer = null;
    signalReconnectAttempts = 0;
    signalHandlers = new Set();
    if (previous) await removeRealtimeChannel(previous);
  }

  async function subscribeSignal(call, userId, generation) {
    await unsubscribeSignal();
    if (generation !== accountGeneration || userId !== currentUserId || !isParticipant(call, userId)) return false;
    const client = window.supabaseClient;
    if (!client?.channel) throw new Error('La signalisation Realtime n’est pas disponible.');
    let candidate;
    candidate = client.channel(`call:${call.id}`, { config: { private: true } });
    candidate
      .on('broadcast', { event: 'sdp' }, message => {
        if (signalChannel === candidate && signalSubscribed && accountGeneration === generation) {
          dispatchSignal('sdp', message?.payload);
          void handleWebRtcSignal('sdp', message?.payload);
        }
      })
      .on('broadcast', { event: 'ice' }, message => {
        if (signalChannel === candidate && signalSubscribed && accountGeneration === generation) {
          dispatchSignal('ice', message?.payload);
          void handleWebRtcSignal('ice', message?.payload);
        }
      })
      .on('broadcast', { event: 'ready' }, message => {
        if (signalChannel === candidate && signalSubscribed && accountGeneration === generation) {
          dispatchSignal('ready', message?.payload);
          void handleWebRtcSignal('ready', message?.payload);
        }
      });

    signalChannel = candidate;
    signalCallId = call.id;
    await new Promise((resolve, reject) => {
      let settled = false;
      const cancel = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        resolve(false);
      };
      const timeout = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        signalSubscriptionCancel = null;
        reject(new Error('La connexion privée de signalisation a expiré.'));
      }, SUBSCRIPTION_TIMEOUT_MS);
      signalSubscriptionCancel = cancel;
      try {
        candidate.subscribe(subscriptionStatus => {
          if (signalChannel !== candidate || generation !== accountGeneration) return;
          if (subscriptionStatus === 'SUBSCRIBED' && !settled) {
            settled = true;
            signalSubscriptionCancel = null;
            signalSubscribed = true;
            window.clearTimeout(timeout);
            resolve();
          } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(subscriptionStatus)) {
            signalSubscribed = false;
            if (signalChannel === candidate) signalChannel = null;
            if (!settled) {
              settled = true;
              signalSubscriptionCancel = null;
              window.clearTimeout(timeout);
              reject(new Error('La connexion privée de signalisation a échoué.'));
            }
            void removeRealtimeChannel(candidate)
              .catch(() => console.error('Private call signaling channel cleanup failed.'))
              .finally(() => scheduleSignalReconnect(call, generation));
          }
        });
      } catch (error) {
        window.clearTimeout(timeout);
        settled = true;
        signalSubscriptionCancel = null;
        reject(error);
      }
    });
    return signalChannel === candidate && signalSubscribed && generation === accountGeneration;
  }

  function scheduleSignalReconnect(call, generation) {
    if (signalReconnectTimer !== null || !activeCall || activeCall.id !== call.id
      || generation !== accountGeneration) return;
    if (signalReconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      statusElement.textContent = 'Appel en attente · signalisation privée indisponible';
      console.error('Private call signaling reconnection stopped after repeated failures.');
      return;
    }
    signalReconnectAttempts += 1;
    const delay = Math.min(1000 * (2 ** (signalReconnectAttempts - 1)), 30_000);
    signalReconnectTimer = window.setTimeout(() => {
      signalReconnectTimer = null;
      if (activeCall?.id === call.id && generation === accountGeneration) {
        void ensureSignalChannel(call, generation);
      }
    }, delay);
  }

  async function sendSignal(eventName, payload) {
    if (!SIGNAL_EVENTS.has(eventName)) throw new TypeError('Événement de signalisation inconnu.');
    if (!signalChannel || !signalSubscribed || !signalCallId || !activeCall
      || signalCallId !== activeCall.id || !isParticipant(activeCall)) {
      throw new Error('Aucun canal privé de signalisation n’est prêt.');
    }
    const result = await signalChannel.send({
      type: 'broadcast',
      event: eventName,
      payload
    });
    if (result !== 'ok') throw new Error('Le signal n’a pas pu être envoyé au canal privé.');
  }

  function onSignal(handler) {
    if (typeof handler !== 'function') throw new TypeError('Le gestionnaire de signalisation doit être une fonction.');
    signalHandlers.add(handler);
    return () => signalHandlers.delete(handler);
  }

  function dispatchSignal(eventName, payload) {
    for (const handler of signalHandlers) {
      try {
        handler(eventName, payload);
      } catch (error) {
        console.error('A private call signal handler failed.', error);
      }
    }
  }

  function isCurrentMediaCall(callId, generation = accountGeneration) {
    return !!activeCall && activeCall.id === callId && mediaCallId === callId
      && generation === accountGeneration && CALL_TYPES.has(activeCall.type);
  }

  function remoteParticipantId(call) {
    if (call.callerId === currentUserId) return call.calleeId;
    if (call.calleeId === currentUserId) return call.callerId;
    return null;
  }

  function matchesRemoteSignal(payload, call) {
    return !!call && signalCallId === call.id && payload?.callId === call.id
      && payload?.senderId === remoteParticipantId(call)
      && payload.senderId !== currentUserId;
  }

  function localSignalIdentity(callId = mediaCallId) {
    return { callId, senderId: currentUserId };
  }

  function isMobileAudioPlatform() {
    const navigator = window.navigator;
    if (typeof navigator?.userAgentData?.mobile === 'boolean') return navigator.userAgentData.mobile;
    return /Android|iPhone|iPad|iPod/i.test(`${navigator?.userAgent || ''} ${navigator?.platform || ''}`)
      || (navigator?.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function audioCaptureConstraints(mediaDevices) {
    let supported = null;
    if (typeof mediaDevices.getSupportedConstraints === 'function') {
      try {
        supported = mediaDevices.getSupportedConstraints();
      } catch (error) {
        console.warn('Could not inspect supported microphone constraints.', {
          name: error?.name || 'Error'
        });
      }
    }
    const supports = name => !supported || supported[name] === true;
    const mobile = isMobileAudioPlatform();
    const audio = {};
    if (supports('echoCancellation')) audio.echoCancellation = { ideal: true };
    if (supports('noiseSuppression')) {
      audio.noiseSuppression = mobile ? { ideal: true } : true;
    }
    if (supports('autoGainControl')) {
      audio.autoGainControl = { ideal: true };
    }
    if (supports('channelCount')) audio.channelCount = { ideal: 1 };
    return audio;
  }

  function isConstraintError(error) {
    return error?.name === 'OverconstrainedError' || error?.name === 'ConstraintNotSatisfiedError';
  }

  async function getMicrophoneStream(mediaDevices) {
    const audio = audioCaptureConstraints(mediaDevices);
    try {
      return await mediaDevices.getUserMedia({
        audio,
        video: false
      });
    } catch (error) {
      if (!isConstraintError(error)) throw error;
      console.warn('Preferred microphone constraints are unavailable; retrying with browser defaults.', {
        constraint: error.constraint || null
      });
      if (audio.noiseSuppression === true) {
        try {
          return await mediaDevices.getUserMedia({
            audio: { ...audio, noiseSuppression: { ideal: true } },
            video: false
          });
        } catch (retryError) {
          if (!isConstraintError(retryError)) throw retryError;
        }

      }
      return mediaDevices.getUserMedia({ audio: true, video: false });
    }
  }

  function cameraCaptureConstraints(facingMode = cameraFacingMode) {
    return {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 }
    };
  }

  async function getCameraStream(mediaDevices, facingMode = cameraFacingMode) {
    return mediaDevices.getUserMedia({
      audio: false,
      video: cameraCaptureConstraints(facingMode)
    });
  }

  function cameraTrackFromStream(stream) {
    return stream?.getVideoTracks?.().find(track => track.readyState !== 'ended') || null;
  }

  function stopCameraTrack(track) {
    if (!track) return;
    track.onended = null;
    track.stop();
  }

  function reportMicrophoneSettings(track) {
    let settings = null;
    try {
      settings = track.getSettings?.() || null;
    } catch (error) {
      console.warn('Could not inspect microphone processing settings.', {
        name: error?.name || 'Error'
      });
    }
    let capabilities = null;
    try {
      capabilities = track.getCapabilities?.() || null;
    } catch (error) {
      console.warn('Could not inspect microphone processing capabilities.', {
        name: error?.name || 'Error'
      });
    }
    console.info('Microphone processing actually applied and supported.', {
      settings: {
        echoCancellation: settings?.echoCancellation ?? null,
        noiseSuppression: settings?.noiseSuppression ?? null,
        autoGainControl: settings?.autoGainControl ?? null,
        channelCount: settings?.channelCount ?? null
      },
      capabilities: {
        echoCancellation: capabilities?.echoCancellation ?? null,
        noiseSuppression: capabilities?.noiseSuppression ?? null,
        autoGainControl: capabilities?.autoGainControl ?? null
      },
      selectedInputIdentified: Boolean(settings?.deviceId)
    });
  }

  function reportAudioTopology(phase, call, connection = peerConnection) {
    const localTracks = localMediaStream?.getAudioTracks?.() || [];
    const remoteTracks = remoteAudioStream?.getAudioTracks?.() || [];
    const audioElements = Array.from(document.querySelectorAll?.('audio') || []);
    console.info('Call audio topology.', {
      phase,
      callType: call?.type || type,
      peerConnectionActive: !!connection && connection === peerConnection
        && connection.connectionState !== 'closed',
      localAudioTracks: localTracks.map(track => ({
        enabled: track.enabled, muted: track.muted, readyState: track.readyState
      })),
      remoteAudioTracks: remoteTracks.map(track => ({
        enabled: track.enabled, muted: track.muted, readyState: track.readyState
      })),
      remoteAudioElementsReadingStream: remoteAudioStream ? audioElements.filter(element =>
        element.srcObject === remoteAudioStream && element.paused !== true).length : 0,
      remoteAudioPaused: remoteAudio?.paused ?? null,
      remoteVideoMuted: remoteVideo?.muted ?? null
    });
  }

  async function reportAvailableMicrophones(mediaDevices, track) {
    if (typeof mediaDevices.enumerateDevices !== 'function') return;
    try {
      const [devices, settings] = await Promise.all([
        mediaDevices.enumerateDevices(),
        Promise.resolve().then(() => track.getSettings?.())
      ]);
      const inputs = devices.filter(device => device.kind === 'audioinput');
      const selectedDeviceId = settings?.deviceId;
      console.info('Available microphone inputs.', {
        count: inputs.length,
        selectedInputAvailable: selectedDeviceId
          ? inputs.some(device => device.deviceId === selectedDeviceId)
          : null
      });
    } catch (error) {
      console.warn('Could not enumerate microphone inputs.', {
        name: error?.name || 'Error'
      });
    }
  }

  async function getAudioStats() {
    const connection = peerConnection;
    if (typeof connection?.getStats !== 'function') return [];
    const report = await connection.getStats();
    const metrics = [];
    const fieldsByType = {
      'inbound-rtp': [
        'packetsReceived', 'packetsLost', 'jitter', 'jitterBufferDelay',
        'jitterBufferTargetDelay', 'jitterBufferEmittedCount', 'concealedSamples',
        'concealmentEvents', 'silentConcealedSamples', 'insertedSamplesForDeceleration',
        'removedSamplesForAcceleration', 'totalSamplesReceived', 'totalSamplesDecoded',
        'totalSamplesDuration', 'totalAudioEnergy'
      ],
      'outbound-rtp': [
        'packetsSent', 'bytesSent', 'retransmittedPacketsSent', 'totalSamplesSent',
        'totalAudioEnergy', 'audioLevel'
      ],
      'remote-inbound-rtp': [
        'packetsLost', 'jitter', 'roundTripTime', 'fractionLost', 'roundTripTimeMeasurements'
      ],
      'candidate-pair': [
        'currentRoundTripTime', 'availableOutgoingBitrate', 'bytesSent', 'bytesReceived',
        'packetsLost', 'packetsReceived', 'state', 'nominated', 'selected'
      ]
    };

    report.forEach(stat => {
      if (!Object.hasOwn(fieldsByType, stat.type)) return;
      const fields = fieldsByType[stat.type];
      if (stat.type !== 'candidate-pair' && stat.kind !== 'audio' && stat.mediaType !== 'audio') return;
      if (stat.type === 'candidate-pair' && stat.selected !== true && stat.nominated !== true) return;
      const metric = { type: stat.type };
      if (typeof stat.timestamp === 'number' && Number.isFinite(stat.timestamp)) {
        metric.timestamp = stat.timestamp;
      }
      for (const field of fields) {
        const value = stat[field];
        if ((typeof value === 'number' && Number.isFinite(value))
          || typeof value === 'boolean' || typeof value === 'string') {
          metric[field] = value;
        }
      }
      metrics.push(metric);
    });
    return metrics;
  }

  async function getIceConfiguration(call) {
    const configuration = { iceServers: [...STUN_ICE_SERVERS] };
    // TURN credentials must be short-lived and supplied by an authenticated backend.
    const provideTurnServers = window.carnetGetCallTurnServers;
    if (typeof provideTurnServers !== 'function') return configuration;

    const turnServers = await provideTurnServers({ callId: call.id });
    if (!Array.isArray(turnServers)) throw new Error('La configuration TURN fournie est invalide.');
    for (const server of turnServers) {
      const urls = Array.isArray(server?.urls) ? server.urls : [server?.urls];
      if (!urls.length || urls.some(url => typeof url !== 'string' || !/^turns?:/i.test(url))
        || typeof server.username !== 'string' || !server.username
        || typeof server.credential !== 'string' || !server.credential) {
        throw new Error('La configuration TURN fournie est invalide.');
      }
    }
    configuration.iceServers.push(...turnServers);
    return configuration;
  }

  function renderMicrophoneState() {
    microphoneButton.setAttribute('aria-pressed', String(microphoneMuted));
    microphoneButton.setAttribute('aria-label', microphoneMuted ? 'Activer le microphone' : 'Couper le microphone');
    const label = microphoneButton.querySelector('small');
    if (label) label.textContent = microphoneMuted ? 'Micro coupé' : 'Micro actif';
  }

  function syncVideoElements() {
    if (!localVideo && !remoteVideo) return;
    const localVideoTrack = localMediaStream?.getVideoTracks?.().find(track => track.readyState !== 'ended') || null;
    const remoteVideoTrack = remoteMediaStream?.getVideoTracks?.().find(track => track.readyState !== 'ended') || null;
    if (localVideo) {
      localVideo.srcObject = localVideoTrack && cameraEnabled ? localMediaStream : null;
      localVideo.hidden = type !== 'video' || !cameraEnabled || !localVideoTrack;
      localVideo.dataset.facingMode = cameraFacingMode;
      localVideo.muted = true;
    }
    if (localVideoPlaceholder) {
      localVideoPlaceholder.hidden = type !== 'video' || (cameraEnabled && !!localVideoTrack);
    }
    if (remoteVideo) {
      remoteVideo.srcObject = remoteVideoTrack ? remoteMediaStream : null;
      remoteVideo.hidden = type !== 'video' || !remoteVideoTrack;
      remoteVideo.muted = true;
    }
    if (remoteVideoPlaceholder) {
      remoteVideoPlaceholder.hidden = type !== 'video' || !!remoteVideoTrack;
    }
  }

  function stopWebRtcResources(callId = mediaCallId) {
    if (callId && mediaCallId && callId !== mediaCallId) return;
    if (peerConnection || localMediaStream || remoteMediaStream) {
      reportAudioTopology('teardown', activeCall, peerConnection);
    }
    window.clearTimeout(iceReconnectTimer);
    iceReconnectTimer = null;
    remoteMediaStream?.getTracks?.().forEach(track => {
      track.onunmute = null;
      track.onended = null;
    });

    const connection = peerConnection;
    peerConnection = null;
    if (connection) {
      connection.onicecandidate = null;
      connection.ontrack = null;
      connection.onconnectionstatechange = null;
      connection.oniceconnectionstatechange = null;
      try {
        connection.close();
      } catch {
        console.error('Could not close the WebRTC connection.');
      }
    }

    const stream = localMediaStream;
    localMediaStream = null;
    stream?.getTracks?.().forEach(track => {
      track.onended = null;
      track.stop();
    });
    if (remoteAudio) {
      remoteAudio.pause?.();
      remoteAudio.srcObject = null;
      if (speakerEnabled && typeof remoteAudio.setSinkId === 'function') {
        void remoteAudio.setSinkId('default').catch?.(() => {});
      }
    }
    if (localVideo) {
      localVideo.pause?.();
      localVideo.srcObject = null;
    }
    if (remoteVideo) {
      remoteVideo.pause?.();
      remoteVideo.srcObject = null;
    }
    remoteMediaStream = null;
    remoteAudioStream = null;
    speakerEnabled = false;
    speakerButton?.setAttribute('aria-pressed', 'false');
    mediaCallId = null;
    mediaSetupPromise = null;
    pendingIceCandidates = [];
    seenSignalMessages = new Set();
    mediaReady = false;
    remoteMediaReady = false;
    readyReplySent = false;
    initialOfferCreated = false;
    iceRestartAttempts = 0;
    cameraEnabled = false;
    cameraSwitchInFlight = false;
    cameraFallbackMessage = null;
    cameraFacingMode = 'user';
    localVideoDrag = null;
    if (localVideoFrame) {
      localVideoFrame.style.left = '';
      localVideoFrame.style.top = '';
      localVideoFrame.style.right = '';
      localVideoFrame.style.bottom = '';
    }
    syncVideoElements();
  }

  function finishCallMediaFailure(call, message) {
    if (!call || activeCall?.id !== call.id || mediaCallId !== call.id
      || locallyStoppedCallId === call.id || mediaFailureCallId === call.id) return;
    mediaFailureCallId = call.id;
    mediaFailureMessage = message;
    stopWebRtcResources(call.id);
    setUiState('failed', call.type, message);
    requestServerCallEnd(call.id, accountGeneration, 0, 'end_call');
  }

  function requestServerCallEnd(callId, generation, attempt = 0, functionName = 'end_call') {
    if (generation !== accountGeneration || activeCall?.id !== callId) return;
    if (callActionInFlight) {
      if (attempt < 20) {
        mediaFailureEndTimer = window.setTimeout(
          () => requestServerCallEnd(callId, generation, attempt + 1, functionName),
          250
        );
      }
      return;
    }
    void performCallAction(functionName, 'p_call_id', callId).then(() => {
      if (generation !== accountGeneration || activeCall?.id !== callId) return;
      if (attempt < 2) {
        mediaFailureEndTimer = window.setTimeout(
          () => requestServerCallEnd(callId, generation, attempt + 1, functionName),
          1000
        );
      } else {
        statusElement.textContent = `${mediaFailureMessage || 'L’appel a été interrompu.'} Fin côté serveur non confirmée.`;
      }
    });
  }

  async function flushPendingIceCandidates(call, connection) {
    while (pendingIceCandidates.length && peerConnection === connection && activeCall?.id === call.id) {
      const candidate = pendingIceCandidates.shift();
      await connection.addIceCandidate(candidate);
    }
  }

  function serializeDescription(description) {
    if (!description) throw new Error('La description SDP locale est absente.');
    return description.toJSON?.() || { type: description.type, sdp: description.sdp };
  }

  function maybeMarkMediaConnected(call, connection) {
    if (!isCurrentMediaCall(call.id) || peerConnection !== connection || connection.connectionState !== 'connected') return;
    const hasRemoteAudio = remoteMediaStream?.getAudioTracks?.().some(track => track.readyState !== 'ended');
    if (!hasRemoteAudio) return;
    window.clearTimeout(iceReconnectTimer);
    iceReconnectTimer = null;
    iceRestartAttempts = 0;
    if (state !== 'in-progress') setUiState('in-progress', call.type);
    else render();
  }

  async function createAndSendOffer(call, restartIce = false) {
    const connection = peerConnection;
    if (!connection || !isCurrentMediaCall(call.id) || currentUserId !== call.callerId) return;
    if (!restartIce && connection.signalingState !== 'stable') return;
    if (!restartIce && initialOfferCreated) return;
    if (restartIce) {
      if (iceRestartAttempts >= MAX_ICE_RESTARTS) {
        finishCallMediaFailure(call, 'La connexion audio n’a pas pu être rétablie.');
        return;
      }
      iceRestartAttempts += 1;
      if (connection.signalingState !== 'stable') return;
      connection.restartIce?.();
    } else {
      initialOfferCreated = true;
    }

    const offer = await connection.createOffer(restartIce ? { iceRestart: true } : undefined);
    if (!isCurrentMediaCall(call.id) || peerConnection !== connection) return;
    await connection.setLocalDescription(offer);
    if (!isCurrentMediaCall(call.id) || peerConnection !== connection) return;
    await sendSignal('sdp', {
      ...localSignalIdentity(call.id),
      type: 'offer',
      description: serializeDescription(connection.localDescription)
    });
  }

  function scheduleIceRecovery(call, connection) {
    if (iceReconnectTimer !== null || !isCurrentMediaCall(call.id) || peerConnection !== connection
      || connection.connectionState === 'connected') return;
    statusElement.textContent = 'Connexion interrompue · tentative de rétablissement…';
    const isCaller = currentUserId === call.callerId;
    const hardFailure = connection.connectionState === 'failed' || connection.iceConnectionState === 'failed';
    if (!isCaller && !hardFailure) {
      statusElement.textContent = 'Réseau interrompu · attente de reprise par l’appelant…';
      return;
    }
    const gracePeriod = isCaller ? ICE_RECONNECT_GRACE_MS : FAILED_ICE_GRACE_MS;
    iceReconnectTimer = window.setTimeout(() => {
      iceReconnectTimer = null;
      if (!isCurrentMediaCall(call.id) || peerConnection !== connection
        || connection.connectionState === 'connected') return;
      if (!isCaller) {
        finishCallMediaFailure(call, 'La connexion audio a été interrompue.');
        return;
      }
      void createAndSendOffer(call, true).then(() => {
        scheduleIceRecovery(call, connection);
      }).catch(() => finishCallMediaFailure(call, 'La connexion audio n’a pas pu être rétablie.'));
    }, gracePeriod);
  }

  function handleNetworkOffline() {
    if (activeCall && peerConnection && mediaCallId === activeCall.id) {
      scheduleIceRecovery(activeCall, peerConnection);
    }
  }

  function handleNetworkOnline() {
    if (!activeCall || !peerConnection || mediaCallId !== activeCall.id) return;
    if (peerConnection.connectionState === 'connected') {
      maybeMarkMediaConnected(activeCall, peerConnection);
      return;
    }
    if (window.clearTimeout && iceReconnectTimer !== null) {
      window.clearTimeout(iceReconnectTimer);
      iceReconnectTimer = null;
    }
    statusElement.textContent = 'Réseau rétabli · reprise de la connexion audio…';
    if (currentUserId === activeCall.callerId) {
      void createAndSendOffer(activeCall, true).catch(() => {
        finishCallMediaFailure(activeCall, 'La connexion audio n’a pas pu être rétablie.');
      });
    }
  }

  function handlePeerConnectionState(call, connection) {
    if (!isCurrentMediaCall(call.id) || peerConnection !== connection) return;
    if (connection.connectionState === 'connected') {
      maybeMarkMediaConnected(call, connection);
      void synchronizeScreenWakeLock();
      return;
    }
    if (connection.connectionState === 'disconnected' || connection.connectionState === 'failed'
      || connection.iceConnectionState === 'disconnected' || connection.iceConnectionState === 'failed') {
      void synchronizeScreenWakeLock();
      scheduleIceRecovery(call, connection);
    }
  }

  async function setupMediaCall(call, generation) {
    await ensureSignalChannel(call, generation);
    if (!isCurrentMediaCall(call.id, generation) || !signalSubscribed || signalCallId !== call.id) {
      throw new Error('Le canal privé de l’appel n’est pas disponible.');
    }
    if (typeof window.RTCPeerConnection !== 'function' || typeof window.MediaStream !== 'function') {
      throw new Error('WebRTC n’est pas pris en charge dans ce navigateur.');
    }
    const mediaDevices = window.navigator?.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      throw new Error('Le microphone est indisponible dans ce navigateur ou ce contexte.');
    }
    const stream = await getMicrophoneStream(mediaDevices);
    if (!isCurrentMediaCall(call.id, generation) || activeCall.status !== 'accepted') {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('Aucune piste microphone n’a été fournie.');
    }
    audioTracks.forEach(reportMicrophoneSettings);
    void reportAvailableMicrophones(mediaDevices, audioTracks[0]);
    localMediaStream = stream;
    reportAudioTopology('microphone-captured', call);
    audioTracks.forEach(track => {
      track.enabled = !microphoneMuted;
      track.onended = () => {
        if (isCurrentMediaCall(call.id, generation)) {
          finishCallMediaFailure(call, 'La piste du microphone a été interrompue.');
        }
      };
    });
    if (call.type === 'video') {
      try {
        const cameraStream = await getCameraStream(mediaDevices);
        if (!isCurrentMediaCall(call.id, generation) || activeCall.status !== 'accepted') {
          cameraStream.getTracks().forEach(track => track.stop());
          return;
        }
        const cameraTrack = cameraTrackFromStream(cameraStream);
        if (!cameraTrack) {
          cameraStream.getTracks().forEach(track => track.stop());
          throw new Error('Aucune piste caméra n’a été fournie.');
        }
        cameraTrack.enabled = true;
        cameraTrack.onended = () => {
          if (isCurrentMediaCall(call.id, generation) && cameraEnabled) {
            cameraEnabled = false;
            cameraFallbackMessage = 'Caméra indisponible · appel audio maintenu.';
            render();
            statusElement.textContent = cameraFallbackMessage;
          }
        };
        localMediaStream.addTrack(cameraTrack);
        cameraEnabled = true;
        render();
      } catch (error) {
        cameraEnabled = false;
        cameraFallbackMessage = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError'
          ? 'Caméra refusée · appel audio maintenu.'
          : error?.name === 'NotFoundError'
            ? 'Aucune caméra détectée · appel audio maintenu.'
            : 'Caméra indisponible · appel audio maintenu.';
        statusElement.textContent = cameraFallbackMessage;
        console.warn('Video camera unavailable; continuing with audio.', {
          name: error?.name || 'Error'
        });
      }
    }
    const configuration = await getIceConfiguration(call);
    if (!isCurrentMediaCall(call.id, generation)) return;

    const connection = new window.RTCPeerConnection(configuration);
    peerConnection = connection;
    reportAudioTopology('peer-connection-created', call, connection);
    remoteMediaStream = new window.MediaStream();
    remoteAudioStream = new window.MediaStream();
    connection.onicecandidate = event => {
      if (!event.candidate || !isCurrentMediaCall(call.id, generation)) return;
      const candidate = event.candidate.toJSON?.() || event.candidate;
      if (typeof candidate.candidate !== 'string' || candidate.candidate.length > 4096) return;
      void sendSignal('ice', { ...localSignalIdentity(call.id), candidate })
        .catch(() => console.error('A private ICE candidate could not be sent.'));
    };
    connection.ontrack = event => {
      if (!isCurrentMediaCall(call.id, generation) || peerConnection !== connection) return;
      const incomingTrack = event.track;
      if (incomingTrack?.kind !== 'audio' && !(call.type === 'video' && incomingTrack?.kind === 'video')) return;
      const isNewRemoteTrack = incomingTrack && !remoteMediaStream.getTracks().includes(incomingTrack);
      if (isNewRemoteTrack) {
        remoteMediaStream.addTrack(incomingTrack);
      }
      if (!remoteAudio) {
        finishCallMediaFailure(call, 'Le lecteur audio distant est indisponible.');
        return;
      }
      if (incomingTrack) {
        incomingTrack.onunmute = () => maybeMarkMediaConnected(call, connection);
        incomingTrack.onended = () => {
          if (isCurrentMediaCall(call.id, generation)) {
            statusElement.textContent = 'Flux média interrompu · tentative de rétablissement…';
            scheduleIceRecovery(call, connection);
          }
        };
      }
      if (incomingTrack?.kind === 'audio' && remoteAudio) {
        if (isNewRemoteTrack && !remoteAudioStream.getTracks().includes(incomingTrack)) {
          remoteAudioStream.addTrack(incomingTrack);
        }
        syncVideoElements();
        const needsPlayback = remoteAudio.srcObject !== remoteAudioStream || remoteAudio.paused === true;
        if (remoteAudio.srcObject !== remoteAudioStream) remoteAudio.srcObject = remoteAudioStream;
        if (needsPlayback) {
          const playback = remoteAudio.play?.();
          void playback?.catch(() => {
            if (isCurrentMediaCall(call.id, generation)) {
              statusElement.textContent = 'Touchez l’écran pour activer le son entrant.';
            }
          });
        }
        reportAudioTopology(isNewRemoteTrack ? 'remote-audio-track-added' : 'duplicate-track-event', call, connection);
      }
      if (incomingTrack?.kind === 'video') syncVideoElements();
      if (incomingTrack?.kind === 'video' && remoteVideo) {
        const playback = remoteVideo.play?.();
        void playback?.catch(() => {});
      }
      maybeMarkMediaConnected(call, connection);
    };
    connection.onconnectionstatechange = () => handlePeerConnectionState(call, connection);
    connection.oniceconnectionstatechange = () => handlePeerConnectionState(call, connection);
    localMediaStream.getAudioTracks().forEach(track => connection.addTrack(track, localMediaStream));
    localMediaStream.getVideoTracks?.().forEach(track => connection.addTrack(track, localMediaStream));
    reportAudioTopology('local-tracks-added-to-peer-connection', call, connection);

    mediaReady = true;
    await sendSignal('ready', localSignalIdentity(call.id));
    if (remoteMediaReady && currentUserId === call.callerId) {
      await createAndSendOffer(call);
    }
  }

  function startMediaCall(call, generation = accountGeneration) {
    if (!CALL_TYPES.has(call.type) || call.status !== 'accepted' || mediaFailureCallId === call.id
      || locallyStoppedCallId === call.id) return;
    if (mediaCallId === call.id) return mediaSetupPromise || Promise.resolve();
    stopWebRtcResources();
    mediaCallId = call.id;
    remoteMediaReady = false;
    readyReplySent = false;
    initialOfferCreated = false;
    mediaFailureMessage = null;
    mediaFailureCallId = null;
    locallyStoppedCallId = null;
    const setup = setupMediaCall(call, generation).catch(error => {
      if (!isCurrentMediaCall(call.id, generation)) return;
      const message = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError'
        ? 'L’accès au microphone a été refusé.'
        : error?.name === 'NotFoundError'
          ? 'Aucun microphone n’a été détecté.'
          : error?.name === 'NotReadableError'
            ? 'Le microphone est déjà utilisé par une autre application.'
            : `La connexion ${call.type === 'video' ? 'vidéo' : 'audio'} n’a pas pu être préparée.`;
      finishCallMediaFailure(call, message);
      console.error(`${call.type === 'video' ? 'Video' : 'Audio'} call setup failed.`);
    }).finally(() => {
      if (mediaSetupPromise === setup) mediaSetupPromise = null;
    });
    mediaSetupPromise = setup;
    return setup;
  }

  async function handleWebRtcSignal(eventName, payload) {
    const call = activeCall;
    if (!call || !CALL_TYPES.has(call.type) || !isCurrentMediaCall(call.id)
      || !matchesRemoteSignal(payload, call)) return;
    const connection = peerConnection;
    let signalKey = null;
    if (eventName === 'sdp' && ['offer', 'answer'].includes(payload?.type)
      && typeof payload?.description?.sdp === 'string') {
      signalKey = `sdp:${payload.type}:${payload.description.sdp}`;
    } else if (eventName === 'ice' && payload?.candidate && typeof payload.candidate === 'object') {
      try { signalKey = `ice:${JSON.stringify(payload.candidate)}`; } catch { signalKey = null; }
    }
    if (signalKey) {
      if (seenSignalMessages.has(signalKey)) return;
      if (seenSignalMessages.size >= MAX_SEEN_SIGNAL_MESSAGES) {
        seenSignalMessages.delete(seenSignalMessages.values().next().value);
      }
      seenSignalMessages.add(signalKey);
    }
    try {
      if (eventName === 'ready') {
        remoteMediaReady = true;
        if (mediaReady && !readyReplySent) {
          readyReplySent = true;
          await sendSignal('ready', localSignalIdentity(call.id));
        }
        if (currentUserId === call.callerId && mediaReady && !initialOfferCreated) {
          await createAndSendOffer(call);
        }
        return;
      }
      if (!connection || !mediaReady) return;

      if (eventName === 'ice') {
        const candidate = payload.candidate;
        if (!candidate || typeof candidate !== 'object' || typeof candidate.candidate !== 'string') return;
        if (connection.remoteDescription) {
          await connection.addIceCandidate(candidate);
        } else {
          if (pendingIceCandidates.length >= MAX_PENDING_ICE_CANDIDATES) {
            throw new Error('Trop de candidats ICE en attente.');
          }
          pendingIceCandidates.push(candidate);
        }
        return;
      }

      if (eventName !== 'sdp' || !payload.description
        || !['offer', 'answer'].includes(payload.type)
        || payload.description.type !== payload.type
        || typeof payload.description.sdp !== 'string'
        || payload.description.sdp.length === 0
        || payload.description.sdp.length > 512_000) return;
      if (call.type === 'audio' && /^\s*m=video/im.test(payload.description.sdp)) {
        throw new Error('Un appel audio ne peut pas négocier de flux vidéo.');
      }
      if (payload.type === 'offer' && currentUserId === call.calleeId
        && connection.signalingState === 'stable') {
        window.clearTimeout(iceReconnectTimer);
        iceReconnectTimer = null;
        await connection.setRemoteDescription(payload.description);
        await flushPendingIceCandidates(call, connection);
        const answer = await connection.createAnswer();
        if (!isCurrentMediaCall(call.id) || peerConnection !== connection) return;
        await connection.setLocalDescription(answer);
        await sendSignal('sdp', {
          ...localSignalIdentity(call.id),
          type: 'answer',
          description: serializeDescription(connection.localDescription)
        });
      } else if (payload.type === 'answer' && currentUserId === call.callerId
        && connection.signalingState === 'have-local-offer') {
        await connection.setRemoteDescription(payload.description);
        await flushPendingIceCandidates(call, connection);
      }
    } catch {
      if (!isCurrentMediaCall(call.id) || peerConnection !== connection
        || locallyStoppedCallId === call.id || mediaFailureCallId === call.id) return;
      finishCallMediaFailure(call, `La négociation ${call.type === 'video' ? 'vidéo' : 'audio'} a échoué.`);
      console.error('Private WebRTC signaling failed.');
    }
  }

  async function toggleMicrophone() {
    if (state !== 'in-progress' || !localMediaStream || !activeCall
      || !localMediaStream.getAudioTracks().some(track => track.readyState !== 'ended')) return;
    microphoneMuted = !microphoneMuted;
    localMediaStream.getAudioTracks().forEach(track => { track.enabled = !microphoneMuted; });
    renderMicrophoneState();
    dispatchAction('toggle-microphone');
  }

  async function toggleCamera() {
    if (state !== 'in-progress' || type !== 'video' || !localMediaStream || !activeCall
      || cameraSwitchInFlight) return;
    const track = cameraTrackFromStream(localMediaStream);
    if (!track) {
      cameraSwitchInFlight = true;
      render();
      try {
        const cameraStream = await getCameraStream(window.navigator.mediaDevices);
        if (!isCurrentMediaCall(activeCall?.id) || state !== 'in-progress' || !peerConnection || !localMediaStream) {
          cameraStream.getTracks().forEach(track => track.stop());
          return;
        }
        const cameraTrack = cameraTrackFromStream(cameraStream);
        if (!cameraTrack) throw new Error('Aucune piste caméra n’a été fournie.');
        cameraTrack.enabled = true;
        cameraTrack.onended = () => {
          if (isCurrentMediaCall(activeCall?.id) && cameraEnabled) {
            cameraEnabled = false;
            cameraFallbackMessage = 'Caméra indisponible · appel audio maintenu.';
            render();
          }
        };
        localMediaStream.addTrack(cameraTrack);
        peerConnection.addTrack(cameraTrack, localMediaStream);
        cameraEnabled = true;
        cameraButton?.setAttribute('aria-pressed', 'false');
        cameraFallbackMessage = null;
        syncVideoElements();
        if (currentUserId === activeCall.callerId) {
          await createAndSendOffer(activeCall, true);
        } else {
          await sendSignal('ready', localSignalIdentity(activeCall.id));
        }
        dispatchAction('toggle-camera');
      } catch (error) {
        cameraFallbackMessage = 'Caméra indisponible · appel audio maintenu.';
        statusElement.textContent = cameraFallbackMessage;
        console.warn('Could not re-enable the call camera.', {
          name: error?.name || 'Error'
        });
      } finally {
        cameraSwitchInFlight = false;
        render();
        cameraButton?.setAttribute('aria-pressed', String(!cameraEnabled));
      }
      return;
    }
    cameraEnabled = !cameraEnabled;
    track.enabled = cameraEnabled;
    render();
    dispatchAction('toggle-camera');
  }

  async function switchCamera() {
    if (state !== 'in-progress' || type !== 'video' || !activeCall || !peerConnection
      || !localMediaStream || cameraSwitchInFlight || !cameraEnabled) return;
    cameraSwitchInFlight = true;
    render();
    const oldTrack = cameraTrackFromStream(localMediaStream);
    const nextFacingMode = cameraFacingMode === 'environment' ? 'user' : 'environment';
    try {
      const cameraStream = await getCameraStream(window.navigator.mediaDevices, nextFacingMode);
      if (!isCurrentMediaCall(activeCall?.id) || state !== 'in-progress' || !peerConnection || !localMediaStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        return;
      }
      const nextTrack = cameraTrackFromStream(cameraStream);
      if (!nextTrack) throw new Error('Aucune piste caméra n’a été fournie.');
      nextTrack.enabled = true;
      const sender = peerConnection.getSenders?.().find(item => item.track?.kind === 'video');
      if (sender && typeof sender.replaceTrack === 'function') {
        await sender.replaceTrack(nextTrack);
      } else {
        peerConnection.addTrack(nextTrack, localMediaStream);
      }
      localMediaStream.removeTrack?.(oldTrack);
      localMediaStream.addTrack(nextTrack);
      stopCameraTrack(oldTrack);
      cameraFacingMode = nextFacingMode;
      cameraFallbackMessage = null;
      syncVideoElements();
      dispatchAction('switch-camera');
    } catch (error) {
      statusElement.textContent = 'La caméra n’a pas pu être changée · caméra actuelle conservée.';
      console.warn('Could not switch the call camera.', {
        name: error?.name || 'Error'
      });
    } finally {
      cameraSwitchInFlight = false;
      render();
    }
  }

  async function toggleSpeaker() {
    if (!remoteAudio || typeof remoteAudio.setSinkId !== 'function') return;
    try {
      const devices = typeof navigator.mediaDevices?.enumerateDevices === 'function'
        ? await navigator.mediaDevices.enumerateDevices()
        : [];
      const outputs = devices.filter(device => device.kind === 'audiooutput');
      if (!outputs.length) return;
      const alternate = outputs.find(device => device.deviceId !== 'default');
      await remoteAudio.setSinkId(speakerEnabled ? 'default' : (alternate?.deviceId || 'default'));
      speakerEnabled = !speakerEnabled;
      speakerButton.setAttribute('aria-pressed', String(speakerEnabled));
      speakerButton.setAttribute('aria-label', speakerEnabled
        ? 'Utiliser le haut-parleur par défaut'
        : 'Activer le haut-parleur');
    } catch {
      speakerButton.disabled = true;
      speakerButton.title = 'Sélection du haut-parleur non prise en charge';
    }
  }

  function refreshSpeakerSupport() {
    if (!speakerButton) return;
    const supported = typeof remoteAudio?.setSinkId === 'function';
    speakerButton.disabled = !supported;
    speakerButton.title = supported
      ? 'Choisir la sortie audio disponible'
      : 'Sélection du haut-parleur non prise en charge';
  }

  function minimizeCall() {
    if (!activeCall || callMinimized || isVideoCallNavigationLocked()) {
      if (isVideoCallNavigationLocked()) notifyVideoNavigationBlocked();
      return;
    }
    callMinimized = true;
    screen.hidden = true;
    if (mini) mini.hidden = false;
    updateDuration();
  }

  function restoreCall() {
    if (!callMinimized) return;
    callMinimized = false;
    screen.hidden = false;
    if (mini) mini.hidden = true;
    open();
  }

  async function hangupActiveCall() {
    if (!activeCall || callActionInFlight) return;
    const call = activeCall;
    dispatchAction('hangup', call.id);
    const functionName = call.status === 'ringing' && call.callerId === currentUserId
      ? 'cancel_call'
      : 'end_call';
    locallyStoppedCallId = call.id;
    stopWebRtcResources(call.id);
    if (call.type === 'video') await closeScreen();
    window.clearTimeout(ringingTimer);
    ringingTimer = null;
    statusElement.textContent = 'Raccrochage…';
    await performCallAction(functionName, 'p_call_id', call.id);
    if (activeCall?.id === call.id) {
      mediaFailureCallId = call.id;
      mediaFailureMessage = 'Appel interrompu localement.';
      setUiState('failed', call.type, 'Fin côté serveur non confirmée. Réessayez lorsque le réseau sera rétabli.');
      if (call.type === 'video') {
        screen.hidden = false;
        open();
      }
      requestServerCallEnd(call.id, accountGeneration, 0, functionName);
    }
  }

  function setCallFromServer(call, generation = accountGeneration) {
    if (generation !== accountGeneration || !isParticipant(call) || finishedCallIds.has(call.id)) return;
    if (activeCall?.id === call.id && activeCall.status === 'accepted' && call.status === 'ringing') return;
    const previousStatus = activeCall?.id === call.id ? activeCall.status : null;
    const isIncoming = call.calleeId === currentUserId;
    const isOutgoing = call.callerId === currentUserId;
    if (!isIncoming && !isOutgoing) return;
    if (activeCall && activeCall.id !== call.id) return;
    const remoteUserId = isIncoming ? call.callerId : call.calleeId;
    if (partnerUserId && remoteUserId !== partnerUserId) return;

    if (activeCall?.id !== call.id) {
      microphoneMuted = false;
      renderMicrophoneState();
    }
    activeCall = call;
    type = call.type;
    if (call.status === 'ringing') {
      const stateMessage = null;
      setUiState(isIncoming ? 'incoming' : 'outgoing', call.type, stateMessage);
      window.clearTimeout(ringingTimer);
      ringingTimer = window.setTimeout(() => {
        if (activeCall?.id !== call.id || activeCall.status !== 'ringing') return;
        if (callActionInFlight) {
          ringingTimer = window.setTimeout(() => {
            if (activeCall?.id === call.id && activeCall.status === 'ringing') {
              if (activeCall.callerId === currentUserId) void performCallAction('cancel_call', 'p_call_id', call.id);
              else finishCall('missed', call.type);
            }
          }, 1000);
          return;
        }
        if (activeCall.callerId === currentUserId) void performCallAction('cancel_call', 'p_call_id', call.id);
        else finishCall('missed', call.type);
      }, CALL_TIMEOUT_MS);
      if (isIncoming && !seenIncomingIds.has(call.id)) {
        seenIncomingIds.add(call.id);
        dispatchAction('incoming', call.id);
      }
      void ensureSignalChannel(call, generation);
    } else if (call.status === 'accepted') {
      window.clearTimeout(ringingTimer);
      ringingTimer = null;
      if (locallyStoppedCallId === call.id || mediaFailureCallId === call.id) return;
      if (previousStatus === 'ringing') dispatchAction('accepted', call.id);
      if (!locallyAuthorizedCallIds.has(call.id)) {
        setUiState('connecting', call.type, 'Appel accepté sur un autre appareil · microphone inactif ici.');
        void unsubscribeSignal().catch(() => console.error('Could not close the unused call signaling channel.'));
        return;
      }
      if (state !== 'in-progress') setUiState('connecting', call.type);
      if (mediaFailureCallId !== call.id && locallyStoppedCallId !== call.id) {
        void startMediaCall(call, generation);
      }
    } else {
      finishCall(call.status, call.type);
    }
  }

  async function ensureSignalChannel(call, generation = accountGeneration) {
    if (signalCallId === call.id && signalSubscribed) return;
    if (signalSubscriptionPromise && signalSubscribingCallId === call.id) return signalSubscriptionPromise;
    const subscription = subscribeSignal(call, currentUserId, generation);
    signalSubscriptionPromise = subscription;
    signalSubscribingCallId = call.id;
    try {
      await subscription;
      signalReconnectAttempts = 0;
    } catch (error) {
      if (generation !== accountGeneration || activeCall?.id !== call.id) return;
      console.error('Private call signaling channel could not be established.', error);
      statusElement.textContent = 'Appel en attente · signalisation privée indisponible';
      scheduleSignalReconnect(call, generation);
    } finally {
      if (signalSubscriptionPromise === subscription) {
        signalSubscriptionPromise = null;
        signalSubscribingCallId = null;
      }
    }
  }

  async function handleCallChange(payload, userId, generation) {
    if (generation !== accountGeneration || userId !== currentUserId) return;
    const row = payload?.new || payload?.old;
    const call = normalizeCallRow(row);
    if (!call || !isParticipant(call, userId)) return;
    if (finishedCallIds.has(call.id)) return;
    if ((call.callerId === userId && localOutboundCallPending
      && call.calleeId === partnerUserId && CALL_TYPES.has(call.type))
      || (call.calleeId === userId && pendingLocalAcceptCallId === call.id)) {
      locallyAuthorizedCallIds.add(call.id);
    }
    if (activeCall?.id === call.id
      || (call.status === 'ringing' && (call.calleeId === userId || call.callerId === userId))) {
      setCallFromServer(call, generation);
    }
  }

  async function processExistingCalls(client, userId, generation) {
    const [incomingResult, outgoingResult] = await Promise.all([
      client.from('calls').select('*').eq('callee_id', userId).in('status', ['ringing', 'accepted']),
      client.from('calls').select('*').eq('caller_id', userId).in('status', ['ringing', 'accepted'])
    ]);
    if (incomingResult.error) throw incomingResult.error;
    if (outgoingResult.error) throw outgoingResult.error;
    if (generation !== accountGeneration || userId !== currentUserId || activeCall) return;
    const rows = [...(incomingResult.data || []), ...(outgoingResult.data || [])]
      .map(normalizeCallRow)
      .filter(call => call && isParticipant(call, userId))
      .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
    if (rows[0]) setCallFromServer(rows[0], generation);
  }

  function scheduleCallsReconnect(userId, generation) {
    if (callsReconnectTimer !== null || generation !== accountGeneration) return;
    if (callsReconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      console.error('Call Realtime reconnection stopped after repeated failures.');
      return;
    }
    callsReconnectAttempts += 1;
    const delay = Math.min(1000 * (2 ** (callsReconnectAttempts - 1)), 30_000);
    callsReconnectTimer = window.setTimeout(() => {
      callsReconnectTimer = null;
      if (userId === currentUserId && generation === accountGeneration) {
        void requireCallsSubscription(userId, generation).catch(() => {
          if (generation !== accountGeneration) return;
          scheduleCallsReconnect(userId, generation);
        });
      }
    }, delay);
  }

  async function requireCallsSubscription(userId, generation) {
    const subscribed = await subscribeToCalls(userId, generation);
    if (generation !== accountGeneration || userId !== currentUserId) {
      throw new Error('Le compte actif a changé.');
    }
    if (subscribed !== true || !callsChannel || callsChannelUserId !== userId) {
      throw makeCallsSubscriptionError('NOT_CONFIRMED');
    }
  }

  async function subscribeToCalls(userId, generation = accountGeneration) {
    if (callsChannel && callsChannelUserId === userId) return callsSubscriptionPromise || true;
    if (callsSubscriptionPromise && callsChannelUserId === userId) return callsSubscriptionPromise;
    const client = window.supabaseClient;
    if (!client?.channel || generation !== accountGeneration || userId !== currentUserId) return false;

    let cancelSubscription = null;
    const subscribePromise = new Promise((resolve, reject) => {
      let settled = false;
      let candidate;
      const cancel = () => {
        if (settled) return;
        settled = true;
        if (callsSubscriptionTimeout !== null) window.clearTimeout(callsSubscriptionTimeout);
        callsSubscriptionTimeout = null;
        resolve(false);
      };
      cancelSubscription = cancel;
      callsSubscriptionCancel = cancelSubscription;
      try {
        // The channel is private for project policy; Postgres Changes still uses the table publication/RLS.
        candidate = client.channel(`calls:${userId}`, { config: { private: true } })
          .on('postgres_changes', {
            event: '*',
            schema: 'public',
            table: 'calls'
          }, payload => {
            void handleCallChange(payload, userId, generation);
          });
        callsChannel = candidate;
        callsChannelUserId = userId;
        callsSubscriptionTimeout = window.setTimeout(() => {
          if (callsChannel !== candidate || settled) return;
          settled = true;
          callsSubscriptionCancel = null;
          callsSubscriptionTimeout = null;
          callsChannel = null;
          callsChannelUserId = null;
          const error = makeCallsSubscriptionError('LOCAL_TIMEOUT');
          reject(error);
          void removeRealtimeChannel(candidate).catch(() => {
            console.error('Could not remove the failed calls Postgres Changes channel.');
          });
          scheduleCallsReconnect(userId, generation);
        }, SUBSCRIPTION_TIMEOUT_MS);
        candidate.subscribe(subscriptionStatus => {
          if (callsChannel !== candidate || generation !== accountGeneration) return;
          if (subscriptionStatus === 'SUBSCRIBED') {
            callsReconnectAttempts = 0;
            if (callsSubscriptionTimeout !== null) window.clearTimeout(callsSubscriptionTimeout);
            callsSubscriptionTimeout = null;
            if (!settled) {
              settled = true;
              callsSubscriptionCancel = null;
              resolve(true);
              void processExistingCalls(client, userId, generation).catch(error => {
                if (generation === accountGeneration) console.error('Could not restore pending calls.', error);
              });
            }
          } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(subscriptionStatus)) {
            if (callsSubscriptionTimeout !== null) window.clearTimeout(callsSubscriptionTimeout);
            callsSubscriptionTimeout = null;
            callsChannel = null;
            callsChannelUserId = null;
            const error = makeCallsSubscriptionError(subscriptionStatus);
            if (!settled) {
              settled = true;
              callsSubscriptionCancel = null;
              reject(error);
            }
            void removeRealtimeChannel(candidate).catch(() => {
              console.error('Could not remove the failed calls Postgres Changes channel.');
            });
            scheduleCallsReconnect(userId, generation);
          }
        });
      } catch {
        if (callsSubscriptionTimeout !== null) window.clearTimeout(callsSubscriptionTimeout);
        callsSubscriptionTimeout = null;
        if (callsChannel === candidate) {
          callsChannel = null;
          callsChannelUserId = null;
        }
        callsSubscriptionCancel = null;
        const subscriptionError = makeCallsSubscriptionError('SUBSCRIBE_THROWN');
        if (candidate) {
          void removeRealtimeChannel(candidate).catch(() => {
            console.error('Could not remove the failed calls Postgres Changes channel.');
          });
        }
        reject(subscriptionError);
        scheduleCallsReconnect(userId, generation);
      }
    });
    callsSubscriptionPromise = subscribePromise;
    try {
      return await subscribePromise;
    } finally {
      if (callsSubscriptionPromise === subscribePromise) callsSubscriptionPromise = null;
      if (callsSubscriptionCancel === cancelSubscription) callsSubscriptionCancel = null;
    }
  }

  async function cleanupAccountState() {
    accountGeneration += 1;
    window.clearTimeout(mediaFailureEndTimer);
    mediaFailureEndTimer = null;
    releaseScreenWakeLock();
    clearWakeLockLimitation();
    stopWebRtcResources();
    const oldCallsChannel = callsChannel;
    callsChannel = null;
    callsChannelUserId = null;
    callsSubscriptionCancel?.();
    callsSubscriptionCancel = null;
    callsSubscriptionPromise = null;
    if (callsSubscriptionTimeout !== null) window.clearTimeout(callsSubscriptionTimeout);
    if (callsReconnectTimer !== null) window.clearTimeout(callsReconnectTimer);
    if (accountReconnectTimer !== null) window.clearTimeout(accountReconnectTimer);
    callsSubscriptionTimeout = null;
    callsReconnectTimer = null;
    accountReconnectTimer = null;
    callsReconnectAttempts = 0;
    accountReconnectAttempts = 0;
    window.clearTimeout(ringingTimer);
    ringingTimer = null;
    try {
      await unsubscribeSignal();
    } catch (error) {
      console.error('Private call channel cleanup failed during account transition.', error);
    }
    if (oldCallsChannel) {
      try {
        await removeRealtimeChannel(oldCallsChannel);
      } catch (error) {
        console.error('Call updates channel cleanup failed during account transition.', error);
      }
    }
    currentUserId = null;
    partnerUserId = null;
    coupleId = null;
    activeCall = null;
    finishedCallIds = new Set();
    locallyAuthorizedCallIds.clear();
    localOutboundCallPending = false;
    pendingLocalAcceptCallId = null;
    mediaFailureCallId = null;
    mediaFailureMessage = null;
    locallyStoppedCallId = null;
    seenIncomingIds = new Set();
    notifiedCallActions = new Set();
    callActionInFlight = false;
    callMinimized = false;
    speakerEnabled = false;
    if (mini) mini.hidden = true;
    window.clearInterval(durationTimer);
    durationTimer = null;
    if (!screen.hidden) screen.hidden = true;
  }

  async function connectAccount(session) {
    const sessionUserId = session?.user?.id;
    if (!sessionUserId || window.CarnetAuth?.isGuestMode?.()) {
      await cleanupAccountState();
      return;
    }
    if (currentUserId && currentUserId !== sessionUserId) await cleanupAccountState();
    if (currentUserId === sessionUserId && callsChannelUserId === sessionUserId) return;
    const generation = accountGeneration;
    try {
      const verified = await getVerifiedSession(sessionUserId);
      if (generation !== accountGeneration) return;
      currentUserId = verified.userId;
      const resolved = await resolvePartner(verified.client, verified.userId, generation);
      if (generation !== accountGeneration) return;
      partnerUserId = resolved.partnerId;
      coupleId = resolved.coupleId;
      await requireCallsSubscription(verified.userId, generation);
      accountReconnectAttempts = 0;
      if (accountReconnectTimer !== null) window.clearTimeout(accountReconnectTimer);
      accountReconnectTimer = null;
    } catch (error) {
      if (generation !== accountGeneration) return;
      console.error('Call services could not initialize.', error);
      if (callsChannelUserId === sessionUserId) {
        const previous = callsChannel;
        callsChannel = null;
        callsChannelUserId = null;
        if (previous) await removeRealtimeChannel(previous);
      }
      if (currentUserId === sessionUserId && accountReconnectTimer === null
        && accountReconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        accountReconnectAttempts += 1;
        const delay = Math.min(1000 * (2 ** (accountReconnectAttempts - 1)), 30_000);
        accountReconnectTimer = window.setTimeout(() => {
          accountReconnectTimer = null;
          if (currentUserId === sessionUserId && generation === accountGeneration) void connectAccount(session);
        }, delay);
      }
    }
  }

  function finishCall(callStatus, callType = type) {
    const finishedCallId = activeCall?.id || null;
    if (finishedCallId) {
      finishedCallIds.add(finishedCallId);
      if (finishedCallIds.size > 128) finishedCallIds.delete(finishedCallIds.values().next().value);
    }
    const callFailure = finishedCallId && mediaFailureCallId === finishedCallId
      ? mediaFailureMessage
      : null;
    window.clearTimeout(ringingTimer);
    ringingTimer = null;
    window.clearTimeout(mediaFailureEndTimer);
    mediaFailureEndTimer = null;
    if (startedAt !== null) updateDuration();
    clearCallTimers();
    stopWebRtcResources(finishedCallId);
    if (finishedCallId) locallyAuthorizedCallIds.delete(finishedCallId);
    const terminalLabels = {
      rejected: 'Appel refusé',
      cancelled: 'Appel annulé',
      missed: 'Appel manqué',
      ended: 'Appel terminé',
      failed: 'L’appel a échoué'
    };
    const nextState = callStatus === 'failed' || callFailure ? 'failed' : 'ended';
    setUiState(nextState, callType, callFailure || terminalLabels[callStatus] || 'Appel terminé');
    if (finishedCallId) dispatchAction(callStatus === 'failed' ? 'failed' : callStatus, finishedCallId);
    callMinimized = false;
    if (mini) mini.hidden = true;
    void unsubscribeSignal().catch(error => console.error('Could not close the private call channel.', error));
    activeCall = null;
    if (callType === 'video') {
      screen.hidden = true;
      previousFocus?.focus?.();
      previousFocus = null;
    }
  }

  async function invokeCallRpc(functionName, parameters, userId, generation) {
    const client = window.supabaseClient;
    const { data, error } = await client.rpc(functionName, parameters);
    if (error) throw error;
    if (generation !== accountGeneration || userId !== currentUserId) {
      throw new Error('Le compte actif a changé.');
    }
    return data;
  }

  async function startCall(callType) {
    if (callActionInFlight || activeCall) return;
    callActionInFlight = true;
    let callId = null;
    let rpcResult = null;
    let stage = 'session validation';
    let operationGeneration = accountGeneration;
    try {
      if (!CALL_TYPES.has(callType)) throw new TypeError(`Type d’appel inconnu : ${callType}`);
      microphoneMuted = false;
      renderMicrophoneState();
      mediaFailureCallId = null;
      mediaFailureMessage = null;
      locallyStoppedCallId = null;
      const { client, userId } = await getVerifiedSession();
      if (currentUserId && currentUserId !== userId) await cleanupAccountState();
      if (!currentUserId) currentUserId = userId;
      const generation = accountGeneration;
      operationGeneration = generation;
      stage = 'partner resolution';
      const resolved = await resolvePartner(client, userId, generation);
      if (generation !== accountGeneration || userId !== currentUserId) throw new Error('Le compte actif a changé.');
      partnerUserId = resolved.partnerId;
      coupleId = resolved.coupleId;
      stage = 'Realtime subscription';
      await requireCallsSubscription(userId, generation);
      if (generation !== accountGeneration || userId !== currentUserId) throw new Error('Le compte actif a changé.');

      type = callType;
      elapsedSeconds = 0;
      startedAt = null;
      setUiState('outgoing', callType);
      localOutboundCallPending = true;
      stage = 'start_call RPC';
      rpcResult = await invokeCallRpc('start_call', {
        p_callee_id: resolved.partnerId,
        p_call_type: callType
      }, userId, generation);
      stage = 'RPC response validation';
      callId = callIdFromRpcResult(rpcResult);
      if (!callId) throw new Error('La RPC start_call n’a pas renvoyé d’identifiant reconnu.');
      const rpcCall = callRowFromRpcResult(rpcResult);
      if (rpcCall && rpcCall.id !== callId) throw new Error('La ligne RPC et son identifiant ne correspondent pas.');
      stage = 'call row confirmation';
      const call = rpcCall || await fetchCall(client, callId, userId, generation);
      stage = 'partner verification';
      if (call.callerId !== userId || call.calleeId !== resolved.partnerId) {
        throw new Error('Le serveur a renvoyé un appel qui ne correspond pas au partenaire associé.');
      }
      locallyAuthorizedCallIds.add(call.id);
      setCallFromServer(call, generation);
      dispatchAction('start', call.id);
      void window.CarnetCallPush?.notify(call.id);
    } catch (error) {
      if (operationGeneration !== accountGeneration) return;
      const diagnostic = stage === 'RPC response validation'
        ? { responseShape: rpcResultShape(rpcResult) }
        : {};
      if (stage !== 'Realtime subscription') logCallStartFailure(stage, error, diagnostic);
      let cancellationConfirmed = false;
      if (callId && currentUserId) {
        try {
          await invokeCallRpc('cancel_call', { p_call_id: callId }, currentUserId, accountGeneration);
          const cancelledCall = await fetchCall(window.supabaseClient, callId, currentUserId, accountGeneration);
          if (cancelledCall.status === 'cancelled') {
            finishCall('cancelled', cancelledCall.type);
            cancellationConfirmed = true;
          }
        } catch (cancelError) {
          logCallStartFailure('cancel_call confirmation', cancelError);
        }
      }
      if (!cancellationConfirmed && activeCall?.callerId === currentUserId && activeCall.status === 'ringing') {
        statusElement.textContent = 'Appel envoyé · confirmation serveur en attente';
      } else if (!cancellationConfirmed) {
        setUiState('failed', type, callStartFailureMessage(stage, error));
      }
    } finally {
      localOutboundCallPending = false;
      callActionInFlight = false;
    }
  }

  async function performCallAction(functionName, parameterName, callId = activeCall?.id) {
    if (!callId || callActionInFlight || !activeCall || activeCall.id !== callId) return;
    if (functionName === 'accept_call' && !CALL_TYPES.has(activeCall.type)) return;
    callActionInFlight = true;
    const generation = accountGeneration;
    const userId = currentUserId;
    if (functionName === 'accept_call') pendingLocalAcceptCallId = callId;
    try {
      const { client, userId: verifiedUserId } = await getVerifiedSession(userId);
      if (verifiedUserId !== userId) throw new Error('La session du compte a changé.');
      await invokeCallRpc(functionName, { [parameterName]: callId }, userId, generation);
      const confirmed = await fetchCall(client, callId, userId, generation);
      if (activeCall?.id !== callId || generation !== accountGeneration) return;
      if (functionName === 'accept_call' && confirmed.status === 'accepted'
        && confirmed.calleeId === userId) {
        locallyAuthorizedCallIds.add(callId);
      }
      setCallFromServer(confirmed, generation);
      if (confirmed.status === 'accepted') {
        dispatchAction('accepted', callId);
      } else if (['rejected', 'cancelled', 'missed', 'ended', 'failed'].includes(confirmed.status)) {
        dispatchAction(confirmed.status, callId);
      }
    } catch (error) {
      if (generation === accountGeneration && activeCall?.id === callId) {
        statusElement.textContent = 'La mise à jour de l’appel n’a pas été confirmée. Vérifiez votre connexion.';
        console.error(`Call RPC ${functionName} failed.`);
      }
    } finally {
      if (pendingLocalAcceptCallId === callId) pendingLocalAcceptCallId = null;
      if (generation === accountGeneration) callActionInFlight = false;
    }
  }

  async function updateCurrentCallFromServer() {
    if (!activeCall || !currentUserId) return;
    const call = await fetchCall(window.supabaseClient, activeCall.id, currentUserId);
    setCallFromServer(call);
  }

  async function closeScreen() {
    if (isVideoCallNavigationLocked()) {
      notifyVideoNavigationBlocked();
      return;
    }
    clearCallTimers();
    screen.hidden = true;
    if (mini && activeCall && locallyStoppedCallId !== activeCall.id) mini.hidden = false;
    else if (mini) mini.hidden = true;
    previousFocus?.focus?.();
    previousFocus = null;
  }

  function isVideoCallNavigationLocked() {
    return type === 'video' && (state === 'connecting' || state === 'in-progress')
      && locallyStoppedCallId !== activeCall?.id;
  }

  function notifyVideoNavigationBlocked() {
    if (isVideoCallNavigationLocked()) {
      statusElement.textContent = 'Raccrochez d’abord pour quitter l’appel vidéo.';
    }
  }

  refreshSpeakerSupport();

  callMenu.addEventListener('click', event => {
    const summary = event.target.closest('summary');
    if (summary === callTrigger) {
      event.preventDefault();
      event.stopPropagation();
      if (callMenu.open && !callMenu.classList.contains('is-closing')) closeCallMenu();
      else openCallMenu();
      return;
    }
    const button = event.target.closest('button[data-call-type]');
    if (button) {
      event.preventDefault();
      event.stopPropagation();
      closeCallMenu();
      void startCall(button.dataset.callType);
    }
  });

  screen.addEventListener('click', event => {
    if (state === 'in-progress' && remoteAudio?.paused && remoteAudio.srcObject) {
      const playback = remoteAudio.play?.();
      void playback?.catch(() => {
        statusElement.textContent = 'Le son entrant est bloqué par le navigateur.';
      });
    }
    const button = event.target.closest('button[data-call-action]');
    if (!button) return;
    switch (button.dataset.callAction) {
      case 'accept':
        void performCallAction('accept_call', 'p_call_id');
        break;
      case 'reject':
        void performCallAction('reject_call', 'p_call_id');
        break;
      case 'hangup': {
        void hangupActiveCall();
        break;
      }
      case 'toggle-microphone':
        void toggleMicrophone();
        break;
      case 'toggle-camera':
        void toggleCamera();
        break;
      case 'toggle-speaker':
        void toggleSpeaker();
        break;
      default:
        break;
    }
  });

  returnButton.addEventListener('click', () => { void closeScreen(); });
  minimizeButton?.addEventListener('click', () => minimizeCall());
  miniRestore?.addEventListener('click', () => restoreCall());
  miniHangup?.addEventListener('click', () => { void hangupActiveCall(); });
  switchCameraButton?.addEventListener('click', () => { void switchCamera(); });
  if (localVideoFrame) {
    localVideoFrame.addEventListener('pointerdown', event => {
      if (!isVideoCallNavigationLocked() || event.target.closest('button') || event.button !== 0) return;
      const bounds = localVideoFrame.getBoundingClientRect();
      localVideoDrag = {
        pointerId: event.pointerId,
        offsetX: event.clientX - bounds.left,
        offsetY: event.clientY - bounds.top
      };
      localVideoFrame.setPointerCapture?.(event.pointerId);
      localVideoFrame.classList.add('is-dragging');
      event.preventDefault();
    });
    localVideoFrame.addEventListener('pointermove', event => {
      if (!localVideoDrag || event.pointerId !== localVideoDrag.pointerId) return;
      const bounds = localVideoFrame.getBoundingClientRect();
      const left = Math.max(8, Math.min(window.innerWidth - bounds.width - 8, event.clientX - localVideoDrag.offsetX));
      const top = Math.max(8, Math.min(window.innerHeight - bounds.height - 96, event.clientY - localVideoDrag.offsetY));
      localVideoFrame.style.left = `${left}px`;
      localVideoFrame.style.top = `${top}px`;
      localVideoFrame.style.right = 'auto';
      localVideoFrame.style.bottom = 'auto';
    });
    const endLocalVideoDrag = event => {
      if (!localVideoDrag || (event.pointerId !== undefined && event.pointerId !== localVideoDrag.pointerId)) return;
      localVideoDrag = null;
      localVideoFrame.classList.remove('is-dragging');
    };
    localVideoFrame.addEventListener('pointerup', endLocalVideoDrag);
    localVideoFrame.addEventListener('pointercancel', endLocalVideoDrag);
  }
  document.addEventListener('click', event => {
    if (!callMenu.contains(event.target)) closeCallMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !callMenu.open) return;
    event.preventDefault();
    event.stopPropagation();
    closeCallMenu();
    callTrigger.focus();
  }, true);
  const repositionCallMenu = () => {
    if (callMenu.open && !callMenu.classList.contains('is-closing')) positionCallMenu();
  };
  window.addEventListener('resize', repositionCallMenu);
  window.addEventListener('offline', handleNetworkOffline);
  window.addEventListener('online', handleNetworkOnline);
  window.addEventListener('pagehide', handleCallPageHide);
  window.addEventListener('pageshow', handleCallPageShow);
  document.addEventListener('visibilitychange', handleCallVisibilityChange);
  document.addEventListener('scroll', repositionCallMenu, true);

  window.addEventListener('carnet:supabase-authenticated', event => {
    void connectAccount(event.detail?.session);
  });
  authSubscription = window.supabaseClient?.auth?.onAuthStateChange?.((event, session) => {
    if (event === 'SIGNED_OUT' || !session?.user?.id) {
      void cleanupAccountState();
      return;
    }
    if (currentUserId && session.user.id !== currentUserId) void cleanupAccountState();
    if (['SIGNED_IN', 'INITIAL_SESSION', 'TOKEN_REFRESHED', 'USER_UPDATED'].includes(event)) {
      if (currentUserId === session.user.id && callsChannelUserId === session.user.id) return;
      window.setTimeout(() => { void connectAccount(session); }, 0);
    }
  });

  window.CarnetCalls = Object.freeze({
    begin: startCall,
    close: closeScreen,
    refresh: updateCurrentCallFromServer,
    getAudioStats,
    isVideoCallActive: isVideoCallNavigationLocked,
    notifyVideoNavigationBlocked,
    sendSignal,
    onSignal,
    getState: () => ({
      state,
      type,
      callId: activeCall?.id || null,
      cameraEnabled,
      cameraAriaPressed: cameraButton?.getAttribute('aria-pressed')
    }),
    async cleanup() {
      if (authSubscription?.subscription) await authSubscription.subscription.unsubscribe();
      window.removeEventListener?.('offline', handleNetworkOffline);
      window.removeEventListener?.('online', handleNetworkOnline);
      window.removeEventListener?.('pagehide', handleCallPageHide);
      window.removeEventListener?.('pageshow', handleCallPageShow);
      document.removeEventListener?.('visibilitychange', handleCallVisibilityChange);
      await cleanupAccountState();
    }
  });
})();
