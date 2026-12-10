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
  const controls = document.getElementById('callControls');
  const incomingControls = document.getElementById('callIncomingControls');
  const returnButton = document.getElementById('callReturnButton');
  const microphoneButton = screen.querySelector('[data-call-action="toggle-microphone"]');
  const cameraButton = screen.querySelector('[data-call-action="toggle-camera"]');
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
  const realtimeDiagnosticRunButton = document.getElementById('callsRealtimeDiagnosticRun');
  const realtimeDiagnosticMode = document.getElementById('callsRealtimeDiagnosticMode');
  const realtimeDiagnosticSteps = document.getElementById('callsRealtimeDiagnosticSteps');
  let callsDiagnosticPanel = null;
  let callsDiagnosticFields = null;
  let callsDiagnosticCopyButton = null;
  let realtimeDiagnosticRunning = false;

  let state = 'outgoing';
  let type = 'audio';
  let elapsedSeconds = 0;
  let startedAt = null;
  let durationTimer = null;
  let ringingTimer = null;
  let menuCloseTimer = null;
  let previousFocus = null;
  let microphoneMuted = false;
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
  let localOutboundCallPending = false;
  let pendingLocalAcceptCallId = null;
  let locallyAuthorizedCallIds = new Set();
  let peerConnection = null;
  let localMediaStream = null;
  let remoteMediaStream = null;
  let mediaCallId = null;
  let mediaSetupPromise = null;
  let pendingIceCandidates = [];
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
    duration.hidden = state !== 'in-progress' && state !== 'ended';
    videoStage.hidden = true;
    controls.hidden = state === 'incoming' || state === 'ended' || state === 'failed';
    incomingControls.hidden = state !== 'incoming';
    returnButton.hidden = state !== 'ended' && state !== 'failed';
    microphoneButton.hidden = state !== 'in-progress';
    if (cameraButton) cameraButton.hidden = true;
    hangupButton.hidden = state === 'incoming';
    if (acceptButton) acceptButton.hidden = type !== 'audio';
    microphoneButton.disabled = callActionInFlight || !localMediaStream;
    hangupButton.disabled = callActionInFlight;
    acceptButton.disabled = callActionInFlight;
    incomingControls.querySelectorAll?.('[data-call-action]')?.forEach(button => {
      button.disabled = callActionInFlight;
    });
    minimizeButton.hidden = state === 'ended' || state === 'failed';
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

  const realtimeErrorValueKeys = [
    'name', 'message', 'code', 'reason', 'status', 'statusCode', 'statusText', 'details', 'hint'
  ];
  const realtimeErrorNestedKeys = ['cause', 'context', 'details'];
  const realtimeErrorPropertyKeys = new Set([
    ...realtimeErrorValueKeys, ...realtimeErrorNestedKeys
  ]);

  function readRealtimeProperty(value, key) {
    try {
      return value?.[key];
    } catch {
      return undefined;
    }
  }

  function collectRealtimeErrorSources(error) {
    if (!error || typeof error !== 'object') return [];
    const sources = [];
    const pending = [{ value: error, path: 'error', depth: 0 }];
    const seen = new Set();
    while (pending.length) {
      const source = pending.shift();
      if (!source.value || typeof source.value !== 'object' || seen.has(source.value)) continue;
      seen.add(source.value);
      sources.push(source);
      if (source.depth >= 3) continue;
      for (const key of realtimeErrorNestedKeys) {
        const nested = readRealtimeProperty(source.value, key);
        if (nested && typeof nested === 'object' && !seen.has(nested)) {
          pending.push({ value: nested, path: `${source.path}.${key}`, depth: source.depth + 1 });
        }
      }
    }
    return sources;
  }

  function sanitizeRealtimeText(value) {
    if (typeof value !== 'string' || !value.trim()) return null;
    let text = value.slice(0, 1200);
    if (/(?:^|\s)(?:v=0|o=-\s|m=(?:audio|video)|a=(?:candidate|ice-ufrag|ice-pwd|fingerprint):|candidate:)/im.test(text)) {
      return '[données SDP/ICE masquées]';
    }
    text = text
      .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [masqué]')
      .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[jeton masqué]')
      .replace(/\b(access_token|refresh_token|authorization|token|apikey|api_key|secret|password)\s*[:=]\s*(?:"[^"]*"|'[^']*'|[^,\s;&]+)/gi, '$1=[masqué]')
      .replace(/\bsb_(?:publishable|secret)_[A-Za-z0-9_-]+\b/gi, '[clé masquée]')
      .replace(/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, '[identifiant masqué]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[adresse masquée]')
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[adresse réseau masquée]')
      .replace(/\b(?:https?|wss?):\/\/[^\s"'<>]+/gi, '[URL masquée]')
      .replace(/\+?\d(?:[\s().-]*\d){7,}/g, '[numéro masqué]');
    return text.slice(0, 600);
  }

  function safeRealtimeErrorNode(value, depth = 0, seen = new Set()) {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') return sanitizeRealtimeText(value);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (typeof value !== 'object' || depth >= 3 || seen.has(value)) return null;
    seen.add(value);

    const safeNode = {};
    for (const key of realtimeErrorValueKeys) {
      const property = readRealtimeProperty(value, key);
      if (typeof property === 'string') {
        safeNode[key] = key === 'name'
          ? (/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(property) ? property : null)
          : sanitizeRealtimeText(property);
      } else if ((typeof property === 'number' && Number.isFinite(property)) || typeof property === 'boolean') {
        safeNode[key] = property;
      }
    }
    for (const key of realtimeErrorNestedKeys) {
      const property = readRealtimeProperty(value, key);
      if (property && typeof property === 'object') {
        safeNode[key] = safeRealtimeErrorNode(property, depth + 1, seen);
      } else if (typeof property === 'string') {
        safeNode[key] = sanitizeRealtimeText(property);
      }
    }

    let propertyNames = [];
    try {
      propertyNames = Object.getOwnPropertyNames(value)
        .filter(key => realtimeErrorPropertyKeys.has(key));
    } catch {
      propertyNames = [];
    }
    if (propertyNames.length) safeNode.properties = propertyNames;
    return Object.keys(safeNode).length ? safeNode : null;
  }

  function firstRealtimeErrorValue(sources, key) {
    for (const { value } of sources) {
      const candidate = readRealtimeProperty(value, key);
      if (candidate !== null && candidate !== undefined && candidate !== '') return candidate;
    }
    return null;
  }

  function realtimeDiagnosticCode(sources) {
    for (const { value } of sources) {
      const code = readRealtimeProperty(value, 'code');
      if (typeof code === 'number' && Number.isFinite(code)) return code;
      if (typeof code === 'string' && /^[A-Za-z0-9_.-]{1,32}$/.test(code)) return code;
    }
    return null;
  }

  function callsRealtimeErrorCategory(error, sources = collectRealtimeErrorSources(error)) {
    if (!sources.length) return null;
    const codes = sources.map(({ value }) => readRealtimeProperty(value, 'code'));
    const stringCodes = codes.filter(code => typeof code === 'string').map(code => code.toLowerCase());
    const diagnosticText = sources
      .flatMap(({ value }) => ['message', 'reason', 'details', 'hint', 'statusText']
        .map(key => readRealtimeProperty(value, key)))
      .filter(value => typeof value === 'string')
      .join(' ')
      .toLowerCase();

    if (codes.some(code => ['42501', 401, 403, '401', '403'].includes(code))
      || /\b(unauthori[sz]ed|forbidden|permission denied|access denied|row-level security)\b/.test(diagnosticText)) {
      return 'authorization';
    }
    if (diagnosticText.includes('mismatch between server and client bindings for postgres changes')) {
      return 'postgres_binding_mismatch';
    }
    if (codes.some(code => typeof code === 'number' && code >= 1000 && code <= 4999)
      || /websocket|socket closed|transport failure/.test(diagnosticText)) {
      return 'websocket';
    }
    if (/publication|not enabled|not configured|unknown (?:schema|table)|invalid (?:schema|table)|realtime configuration/.test(diagnosticText)) {
      return 'realtime_configuration';
    }
    if (stringCodes.some(code => /^(?:econn|enet|ehost|enotfound|etimedout|network)/.test(code))
      || /network|connection lost|fetch failed|connection refused|connection error/.test(diagnosticText)) {
      return 'connection';
    }
    if (diagnosticText || codes.some(code => code !== null && code !== undefined)) return 'other_identified';
    return 'unclassified';
  }

  function realtimeDiagnosticProperties(sources) {
    return sources.map(({ value, path }) => {
      let keys = [];
      try {
        keys = Object.getOwnPropertyNames(value).filter(key => realtimeErrorPropertyKeys.has(key));
      } catch {
        keys = [];
      }
      return keys.length ? { source: path, keys } : null;
    }).filter(Boolean);
  }

  function realtimeDiagnostic(status, error) {
    const sources = collectRealtimeErrorSources(error);
    const rawName = firstRealtimeErrorValue(sources, 'name');
    const errorName = typeof rawName === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(rawName)
      ? rawName
      : null;
    const diagnostic = {
      status: ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status) ? status : null,
      code: realtimeDiagnosticCode(sources),
      errorName,
      category: callsRealtimeErrorCategory(error, sources),
      message: sanitizeRealtimeText(firstRealtimeErrorValue(sources, 'message')),
      reason: sanitizeRealtimeText(firstRealtimeErrorValue(sources, 'reason')),
      details: safeRealtimeErrorNode(firstRealtimeErrorValue(sources, 'details')),
      hint: sanitizeRealtimeText(firstRealtimeErrorValue(sources, 'hint')),
      context: safeRealtimeErrorNode(readRealtimeProperty(error, 'context')),
      cause: safeRealtimeErrorNode(readRealtimeProperty(error, 'cause')),
      properties: realtimeDiagnosticProperties(sources)
    };
    const hasDetail = [
      diagnostic.code,
      diagnostic.message,
      diagnostic.reason,
      diagnostic.details,
      diagnostic.hint,
      diagnostic.context,
      diagnostic.cause
    ].some(value => value !== null);
    diagnostic.detailNote = hasDetail
      ? null
      : 'Le SDK n’a fourni aucun détail exploitable au-delà du statut.';
    return diagnostic;
  }

  function diagnosticNow() {
    return typeof window.performance?.now === 'function' ? window.performance.now() : Date.now();
  }

  function integrationErrorDetails(error) {
    const source = error?.realtimeDiagnostic || realtimeDiagnostic(
      ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(error?.realtimeStatus)
        ? error.realtimeStatus
        : null,
      error
    );
    const status = source?.status || (
      ['LOCAL_TIMEOUT', 'NOT_CONFIRMED', 'SUBSCRIBE_THROWN'].includes(error?.realtimeStatus)
        ? error.realtimeStatus
        : null
    );
    const keys = [
      'code', 'errorName', 'category', 'message', 'reason', 'details',
      'hint', 'context', 'cause', 'properties', 'detailNote'
    ];
    return {
      status,
      detailSource: ['supabase_sdk', 'application', 'local_observation'].includes(error?.diagnosticSource)
        ? error.diagnosticSource
        : error?.name === 'RealtimeSubscriptionError' && source?.detailNote
          ? 'application'
          : 'supabase_sdk',
      ...Object.fromEntries(keys.map(key => [key, source?.[key] ?? null]))
    };
  }

  function renderRealtimeIntegrationDiagnostic(result) {
    if (!realtimeDiagnosticMode || !realtimeDiagnosticSteps) return;
    const modeMessages = {
      real: result.status === 'confirmed'
        ? 'Test réel confirmé : session, WebSocket Realtime et abonnement public.calls.'
        : result.status === 'failed'
          ? 'Test réel échoué : consultez les étapes et les détails filtrés.'
          : 'Client réel détecté, mais le test Realtime n’a pas pu être exécuté jusqu’au bout.',
      simulated: 'Mode simulé/non réel : aucune connexion Supabase n’a été tentée.',
      unavailable: 'Client Supabase indisponible : aucun test réseau n’a été exécuté.'
    };
    realtimeDiagnosticMode.textContent = modeMessages[result.execution] || modeMessages.unavailable;
    realtimeDiagnosticMode.dataset.state = result.status === 'confirmed'
      ? 'confirmed'
      : result.status === 'failed'
        ? 'failed'
        : 'unavailable';
    realtimeDiagnosticSteps.replaceChildren();

    for (const step of result.steps) {
      const item = document.createElement('li');
      item.className = 'realtime-diagnostic-step';
      item.dataset.state = step.status;

      const heading = document.createElement('div');
      heading.className = 'realtime-diagnostic-step-heading';
      const name = document.createElement('strong');
      name.textContent = step.name;
      const status = document.createElement('span');
      status.textContent = `${({
        confirmed: 'Confirmé',
        failed: 'Échec',
        'not-run': 'Non exécuté'
      })[step.status] || 'Non exécuté'} · ${step.durationMs} ms`;
      heading.append(name, status);
      item.appendChild(heading);

      if (step.message) {
        const message = document.createElement('p');
        message.textContent = step.message;
        item.appendChild(message);
      }
      if (step.diagnostic) {
        const details = document.createElement('pre');
        details.textContent = JSON.stringify(step.diagnostic, null, 2);
        item.appendChild(details);
      }
      realtimeDiagnosticSteps.appendChild(item);
    }
  }

  function createIntegrationStep(name, status, startedAt, message = null, diagnostic = null) {
    return {
      name,
      status,
      durationMs: Math.max(0, Math.round(diagnosticNow() - startedAt)),
      ...(message ? { message } : {}),
      ...(diagnostic ? { diagnostic } : {})
    };
  }

  function notRunIntegrationStep(name) {
    return { name, status: 'not-run', durationMs: 0, message: 'Étape non exécutée.' };
  }

  async function waitForRealtimeSocket(realtime, generation, timeoutMs = 15_000) {
    const startedAt = diagnosticNow();
    while (diagnosticNow() - startedAt < timeoutMs) {
      if (generation !== accountGeneration || window.supabaseClient !== realtimeDiagnosticClient) {
        throw new Error('La session ou le client a changé pendant le diagnostic.');
      }
      if (realtime.isConnected()) return true;
      await new Promise(resolve => window.setTimeout(resolve, 100));
    }
    return realtime.isConnected();
  }

  let realtimeDiagnosticClient = null;
  async function runRealtimeDiagnostic() {
    if (realtimeDiagnosticRunning) return null;
    realtimeDiagnosticRunning = true;
    if (realtimeDiagnosticRunButton) realtimeDiagnosticRunButton.disabled = true;

    const client = window.supabaseClient;
    const isLiveClient = window.carnetSupabaseClientIsLive === true && !!client;
    const result = {
      execution: !client ? 'unavailable' : isLiveClient ? 'real' : 'simulated',
      status: 'not-run',
      steps: []
    };

    if (!isLiveClient) {
      result.steps.push(createIntegrationStep(
        'Origine du client Supabase',
        'not-run',
        diagnosticNow(),
        client
          ? 'Le client présent n’est pas celui initialisé par supabase.js ; il est traité comme simulé.'
          : 'Aucun client Supabase n’est initialisé.'
      ));
      result.steps.push(notRunIntegrationStep('Session réellement authentifiée'));
      result.steps.push(notRunIntegrationStep('Connexion WebSocket Realtime'));
      result.steps.push(notRunIntegrationStep('Abonnement Postgres Changes à public.calls'));
      renderRealtimeIntegrationDiagnostic(result);
      realtimeDiagnosticRunning = false;
      if (realtimeDiagnosticRunButton) realtimeDiagnosticRunButton.disabled = false;
      return result;
    }

    const runGeneration = accountGeneration;
    realtimeDiagnosticClient = client;
    result.steps.push(createIntegrationStep(
      'Origine du client Supabase',
      'confirmed',
      diagnosticNow(),
      'Client créé par supabase.js ; aucune clé ni identité de compte n’est affichée.'
    ));

    let userId;
    let stepStartedAt = diagnosticNow();
    try {
      const verified = await getVerifiedSession(currentUserId || null);
      if (runGeneration !== accountGeneration || window.supabaseClient !== client
        || (currentUserId && currentUserId !== verified.userId)) {
        throw new Error('La session ou le client a changé pendant le diagnostic.');
      }
      userId = verified.userId;
      result.steps.push(createIntegrationStep(
        'Session réellement authentifiée',
        'confirmed',
        stepStartedAt,
        'Session validée via le client Supabase de l’application ; identifiant masqué.'
      ));
    } catch (error) {
      result.steps.push(createIntegrationStep(
        'Session réellement authentifiée',
        'failed',
        stepStartedAt,
        'La session n’a pas pu être vérifiée ; aucun test Realtime ne sera déclaré réussi.',
        integrationErrorDetails(error)
      ));
      result.steps.push(notRunIntegrationStep('Connexion WebSocket Realtime'));
      result.steps.push(notRunIntegrationStep('Abonnement Postgres Changes à public.calls'));
      result.status = 'not-run';
      renderRealtimeIntegrationDiagnostic(result);
      realtimeDiagnosticClient = null;
      realtimeDiagnosticRunning = false;
      if (realtimeDiagnosticRunButton) realtimeDiagnosticRunButton.disabled = false;
      return result;
    }

    const realtime = client.realtime;
    stepStartedAt = diagnosticNow();
    try {
      if (typeof realtime?.isConnected !== 'function' || typeof realtime?.connect !== 'function') {
        throw new Error('Le client Supabase ne fournit pas les méthodes du socket Realtime.');
      }
      const wasConnected = realtime.isConnected();
      if (!wasConnected) realtime.connect();
      const connected = wasConnected || await waitForRealtimeSocket(realtime, runGeneration);
      if (!connected) {
        const state = typeof realtime.connectionState === 'function'
          ? realtime.connectionState()
          : 'unknown';
        const safeState = ['connecting', 'open', 'closing', 'closed'].includes(state) ? state : 'unknown';
        const error = new Error('Socket Realtime non confirmé ouvert.');
        error.diagnosticSource = 'local_observation';
        error.realtimeDiagnostic = {
          status: null,
          code: null,
          errorName: null,
          category: null,
          message: null,
          reason: null,
          details: null,
          hint: null,
          context: null,
          cause: null,
          properties: [],
          detailNote: `Le SDK n’a fourni aucun détail d’erreur ; état observé du socket : ${safeState}.`
        };
        throw error;
      }
      result.steps.push(createIntegrationStep(
        'Connexion WebSocket Realtime',
        'confirmed',
        stepStartedAt,
        wasConnected
          ? 'Socket déjà ouvert sur le client partagé ; état vérifié.'
          : 'Ouverture du socket Realtime confirmée sur le client partagé.'
      ));
    } catch (error) {
      result.steps.push(createIntegrationStep(
        'Connexion WebSocket Realtime',
        'failed',
        stepStartedAt,
        'Le socket Realtime n’a pas été confirmé ouvert.',
        integrationErrorDetails(error)
      ));
      result.steps.push(notRunIntegrationStep('Abonnement Postgres Changes à public.calls'));
      result.status = 'failed';
      renderRealtimeIntegrationDiagnostic(result);
      realtimeDiagnosticClient = null;
      realtimeDiagnosticRunning = false;
      if (realtimeDiagnosticRunButton) realtimeDiagnosticRunButton.disabled = false;
      return result;
    }

    stepStartedAt = diagnosticNow();
    try {
      await getVerifiedSession(userId);
      if (runGeneration !== accountGeneration || window.supabaseClient !== client
        || (currentUserId && currentUserId !== userId)) {
        throw new Error('La session ou le client a changé avant l’abonnement.');
      }

      const reusedApplicationChannel = callsChannel?.state === 'joined'
        && callsChannelUserId === userId;
      let subscribed = reusedApplicationChannel;
      if (!subscribed) subscribed = await subscribeToCalls(userId, runGeneration);
      if (!subscribed || !callsChannel || callsChannelUserId !== userId
        || callsChannel.state !== 'joined'
        || runGeneration !== accountGeneration || window.supabaseClient !== client) {
        throw makeCallsSubscriptionError('NOT_CONFIRMED');
      }
      await getVerifiedSession(userId);
      if (runGeneration !== accountGeneration || window.supabaseClient !== client
        || (currentUserId && currentUserId !== userId)) {
        throw new Error('La session ou le client a changé avant la confirmation finale.');
      }
      result.steps.push(createIntegrationStep(
        'Abonnement Postgres Changes à public.calls',
        'confirmed',
        stepStartedAt,
        reusedApplicationChannel
          ? 'Abonnement applicatif déjà confirmé et réutilisé ; aucune souscription en double.'
          : 'SUBSCRIBED reçu via le flux normal de l’application : event *, schema public, table calls.'
      ));
      result.status = 'confirmed';
    } catch (error) {
      result.steps.push(createIntegrationStep(
        'Abonnement Postgres Changes à public.calls',
        'failed',
        stepStartedAt,
        'L’abonnement réel n’a pas reçu de confirmation fiable SUBSCRIBED.',
        integrationErrorDetails(error)
      ));
      result.status = 'failed';
    }

    renderRealtimeIntegrationDiagnostic(result);
    realtimeDiagnosticClient = null;
    realtimeDiagnosticRunning = false;
    if (realtimeDiagnosticRunButton) realtimeDiagnosticRunButton.disabled = false;
    return result;
  }

  function createCallsDiagnosticPanel() {
    const statusContainer = statusElement.parentNode;
    if (!statusContainer?.insertBefore || typeof document.createElement !== 'function') return false;

    callsDiagnosticPanel = document.createElement('details');
    callsDiagnosticPanel.id = 'callRealtimeDiagnostic';
    callsDiagnosticPanel.className = 'call-realtime-diagnostic';
    callsDiagnosticPanel.setAttribute('role', 'region');
    callsDiagnosticPanel.setAttribute('aria-label', 'Diagnostic de souscription Realtime');
    Object.assign(callsDiagnosticPanel.style, {
      width: '100%',
      margin: '0.35rem 0 0',
      padding: '0.85rem',
      border: '1px solid var(--border-color, rgba(150, 150, 150, 0.35))',
      borderRadius: '0.85rem',
      background: 'var(--surface-color, rgba(120, 120, 120, 0.12))',
      color: 'var(--text-color, inherit)',
      textAlign: 'left'
    });

    const summary = document.createElement('summary');
    summary.textContent = 'Diagnostic Realtime';
    summary.style.cursor = 'pointer';
    callsDiagnosticPanel.appendChild(summary);

    callsDiagnosticFields = document.createElement('pre');
    callsDiagnosticFields.id = 'callRealtimeDiagnosticFields';
    callsDiagnosticFields.setAttribute('aria-live', 'polite');
    Object.assign(callsDiagnosticFields.style, {
      margin: '0.75rem 0',
      maxWidth: '100%',
      overflowX: 'auto',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'anywhere',
      fontSize: '0.8rem'
    });
    callsDiagnosticPanel.appendChild(callsDiagnosticFields);

    callsDiagnosticCopyButton = document.createElement('button');
    callsDiagnosticCopyButton.id = 'callRealtimeDiagnosticCopy';
    callsDiagnosticCopyButton.type = 'button';
    callsDiagnosticCopyButton.textContent = 'Copier le diagnostic';
    callsDiagnosticCopyButton.addEventListener('click', async () => {
      const text = callsDiagnosticFields.textContent;
      try {
        if (window.navigator?.clipboard?.writeText) {
          try {
            await window.navigator.clipboard.writeText(text);
          } catch {
            if (!copyDiagnosticFallback(text)) throw new Error('Clipboard unavailable.');
          }
        } else if (!copyDiagnosticFallback(text)) {
          throw new Error('Clipboard unavailable.');
        }
        callsDiagnosticCopyButton.textContent = 'Diagnostic copié';
      } catch {
        callsDiagnosticCopyButton.textContent = 'Copie indisponible';
      }
    });

    callsDiagnosticPanel.appendChild(callsDiagnosticCopyButton);
    statusContainer.insertBefore(callsDiagnosticPanel, duration);
    return true;
  }

  function copyDiagnosticFallback(text) {
    if (typeof document.execCommand !== 'function') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    Object.assign(textarea.style, { position: 'fixed', opacity: '0', pointerEvents: 'none' });
    const card = screen.querySelector('.call-screen-card');
    if (!card?.appendChild) return false;
    card.appendChild(textarea);
    try {
      textarea.select();
      return document.execCommand('copy');
    } finally {
      textarea.remove();
    }
  }

  function showCallsSubscriptionDiagnostic(diagnostic) {
    if (!diagnostic) return;
    if (!callsDiagnosticPanel && !createCallsDiagnosticPanel()) return;
    callsDiagnosticFields.textContent = JSON.stringify(diagnostic, null, 2);
    callsDiagnosticCopyButton.textContent = 'Copier le diagnostic';
    callsDiagnosticPanel.open = true;
    callsDiagnosticPanel.hidden = false;
  }

  function hideCallsSubscriptionDiagnostic() {
    if (callsDiagnosticPanel) callsDiagnosticPanel.hidden = true;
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

  function makeCallsSubscriptionError(status, cause = null) {
    const error = new Error(`Postgres Changes subscription status: ${status}`);
    error.name = 'RealtimeSubscriptionError';
    error.realtimeStatus = status;
    error.realtimeDiagnostic = realtimeDiagnostic(status, cause);
    error.code = error.realtimeDiagnostic.code;
    error.realtimeErrorName = error.realtimeDiagnostic.errorName;
    error.realtimeCategory = error.realtimeDiagnostic.category;
    return error;
  }

  function logCallsSubscriptionFailure(status, error) {
    const diagnostic = error?.realtimeDiagnostic;
    console.error('Calls Postgres Changes subscription failed.', {
      status,
      code: diagnostic?.code ?? safeCallErrorCode(error),
      errorName: diagnostic?.errorName || error?.realtimeErrorName || null,
      category: diagnostic?.category || error?.realtimeCategory || safeCallErrorCategory(error)
    });
    showCallsSubscriptionDiagnostic(diagnostic);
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
      const codeHint = error?.code ? ` · code ${error.code}` : '';
      switch (error?.realtimeStatus) {
        case 'CHANNEL_ERROR':
          if (error?.realtimeCategory === 'postgres_binding_mismatch') {
            return `Le serveur Realtime a refusé le binding Postgres Changes de public.calls${codeHint}. Vérifiez la publication de la table et la correspondance des filtres.`;
          }
          return `Supabase a renvoyé CHANNEL_ERROR pour public.calls${codeHint}. Vérifiez la publication Realtime, les droits SELECT/RLS et l’état du service.`;
        case 'TIMED_OUT':
          return `Supabase n’a pas répondu à temps à la souscription public.calls (TIMED_OUT)${codeHint}.`;
        case 'CLOSED':
          return `Le canal Postgres Changes public.calls s’est fermé avant SUBSCRIBED (CLOSED)${codeHint}.`;
        case 'LOCAL_TIMEOUT':
          return `Aucune confirmation SUBSCRIBED pour public.calls après 20 secondes${codeHint}.`;
        case 'NOT_CONFIRMED':
          return `Le canal Postgres Changes public.calls n’est pas actif ; start_call n’a pas été lancé${codeHint}.`;
        case 'SUBSCRIBE_THROWN':
          return `Le SDK a levé une erreur en enregistrant Postgres Changes sur public.calls${codeHint}.`;
        default:
          return `L’abonnement Postgres Changes à public.calls a échoué${codeHint}. Consultez le diagnostic sécurisé dans la console.`;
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
    return `Échec pendant ${callStartStageLabel(stage)}${categoryHint}${codeHint}. Consultez le diagnostic sécurisé dans la console.`;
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
      && generation === accountGeneration && activeCall.type === 'audio';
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

  function stopWebRtcResources(callId = mediaCallId) {
    if (callId && mediaCallId && callId !== mediaCallId) return;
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
    remoteMediaStream = null;
    speakerEnabled = false;
    speakerButton?.setAttribute('aria-pressed', 'false');
    mediaCallId = null;
    mediaSetupPromise = null;
    pendingIceCandidates = [];
    mediaReady = false;
    remoteMediaReady = false;
    readyReplySent = false;
    initialOfferCreated = false;
    iceRestartAttempts = 0;
  }

  function finishCallMediaFailure(call, message) {
    if (!call || activeCall?.id !== call.id) return;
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

  function maybeMarkAudioConnected(call, connection) {
    if (!isCurrentMediaCall(call.id) || peerConnection !== connection || connection.connectionState !== 'connected') return;
    const hasRemoteAudio = remoteMediaStream?.getAudioTracks?.().some(track => track.readyState !== 'ended');
    if (!hasRemoteAudio) return;
    window.clearTimeout(iceReconnectTimer);
    iceReconnectTimer = null;
    iceRestartAttempts = 0;
    if (state !== 'in-progress') setUiState('in-progress', 'audio');
  }

  async function createAndSendOffer(call, restartIce = false) {
    const connection = peerConnection;
    if (!connection || !isCurrentMediaCall(call.id) || currentUserId !== call.callerId) return;
    if (connection.signalingState !== 'stable') return;
    if (!restartIce && initialOfferCreated) return;
    if (restartIce) {
      if (iceRestartAttempts >= MAX_ICE_RESTARTS) {
        finishCallMediaFailure(call, 'La connexion audio n’a pas pu être rétablie.');
        return;
      }
      iceRestartAttempts += 1;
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
    if (iceReconnectTimer !== null || !isCurrentMediaCall(call.id) || peerConnection !== connection) return;
    statusElement.textContent = 'Connexion interrompue · tentative de rétablissement…';
    const gracePeriod = currentUserId === call.callerId
      ? ICE_RECONNECT_GRACE_MS
      : ICE_RECONNECT_GRACE_MS * 2;
    iceReconnectTimer = window.setTimeout(() => {
      iceReconnectTimer = null;
      if (!isCurrentMediaCall(call.id) || peerConnection !== connection
        || connection.connectionState === 'connected') return;
      if (currentUserId !== call.callerId) {
        finishCallMediaFailure(call, 'La connexion audio a été interrompue.');
        return;
      }
      void createAndSendOffer(call, true).catch(() => {
        finishCallMediaFailure(call, 'La connexion audio n’a pas pu être rétablie.');
      });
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
      maybeMarkAudioConnected(activeCall, peerConnection);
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
      maybeMarkAudioConnected(call, connection);
      return;
    }
    if (connection.connectionState === 'disconnected' || connection.connectionState === 'failed'
      || connection.iceConnectionState === 'disconnected' || connection.iceConnectionState === 'failed') {
      scheduleIceRecovery(call, connection);
    }
  }

  async function setupAudioCall(call, generation) {
    await ensureSignalChannel(call, generation);
    if (!isCurrentMediaCall(call.id, generation) || !signalSubscribed || signalCallId !== call.id) {
      throw new Error('Le canal privé de l’appel n’est pas disponible.');
    }
    if (typeof window.RTCPeerConnection !== 'function' || typeof window.MediaStream !== 'function') {
      throw new Error('WebRTC audio n’est pas pris en charge dans ce navigateur.');
    }
    const mediaDevices = window.navigator?.mediaDevices;
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      throw new Error('Le microphone est indisponible dans ce navigateur ou ce contexte.');
    }
    const stream = await mediaDevices.getUserMedia({ audio: true, video: false });
    if (!isCurrentMediaCall(call.id, generation) || activeCall.status !== 'accepted') {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const audioTracks = stream.getAudioTracks();
    if (!audioTracks.length) {
      stream.getTracks().forEach(track => track.stop());
      throw new Error('Aucune piste microphone n’a été fournie.');
    }
    localMediaStream = stream;
    audioTracks.forEach(track => {
      track.enabled = !microphoneMuted;
      track.onended = () => {
        if (isCurrentMediaCall(call.id, generation)) {
          finishCallMediaFailure(call, 'La piste du microphone a été interrompue.');
        }
      };
    });
    const configuration = await getIceConfiguration(call);
    if (!isCurrentMediaCall(call.id, generation)) return;

    const connection = new window.RTCPeerConnection(configuration);
    peerConnection = connection;
    remoteMediaStream = new window.MediaStream();
    connection.onicecandidate = event => {
      if (!event.candidate || !isCurrentMediaCall(call.id, generation)) return;
      const candidate = event.candidate.toJSON?.() || event.candidate;
      if (typeof candidate.candidate !== 'string' || candidate.candidate.length > 4096) return;
      void sendSignal('ice', { ...localSignalIdentity(call.id), candidate })
        .catch(() => console.error('A private ICE candidate could not be sent.'));
    };
    connection.ontrack = event => {
      if (!isCurrentMediaCall(call.id, generation) || peerConnection !== connection) return;
      const incomingStream = event.streams?.[0];
      const incomingTrack = event.track;
      if (incomingTrack?.kind !== 'audio') {
        finishCallMediaFailure(call, 'Seul le son est pris en charge pour cet appel.');
        return;
      }
      if (incomingStream) {
        remoteMediaStream = incomingStream;
      } else if (incomingTrack && !remoteMediaStream.getTracks().includes(incomingTrack)) {
        remoteMediaStream.addTrack(incomingTrack);
      }
      if (!remoteAudio) {
        finishCallMediaFailure(call, 'Le lecteur audio distant est indisponible.');
        return;
      }
      remoteAudio.srcObject = remoteMediaStream;
      if (incomingTrack) {
        incomingTrack.onunmute = () => maybeMarkAudioConnected(call, connection);
        incomingTrack.onended = () => {
          if (isCurrentMediaCall(call.id, generation)) {
            statusElement.textContent = 'Flux audio interrompu · tentative de rétablissement…';
            scheduleIceRecovery(call, connection);
          }
        };
      }
      const playback = remoteAudio.play?.();
      void playback?.catch(() => {
        if (isCurrentMediaCall(call.id, generation)) {
          statusElement.textContent = 'Touchez l’écran pour activer le son entrant.';
        }
      });
      maybeMarkAudioConnected(call, connection);
    };
    connection.onconnectionstatechange = () => handlePeerConnectionState(call, connection);
    connection.oniceconnectionstatechange = () => handlePeerConnectionState(call, connection);
    localMediaStream.getAudioTracks().forEach(track => connection.addTrack(track, localMediaStream));

    mediaReady = true;
    await sendSignal('ready', localSignalIdentity(call.id));
    if (remoteMediaReady && currentUserId === call.callerId) {
      await createAndSendOffer(call);
    }
  }

  function startAudioCall(call, generation = accountGeneration) {
    if (call.type !== 'audio' || call.status !== 'accepted' || mediaFailureCallId === call.id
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
    const setup = setupAudioCall(call, generation).catch(error => {
      if (!isCurrentMediaCall(call.id, generation)) return;
      const message = error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError'
        ? 'L’accès au microphone a été refusé.'
        : error?.name === 'NotFoundError'
          ? 'Aucun microphone n’a été détecté.'
          : error?.name === 'NotReadableError'
            ? 'Le microphone est déjà utilisé par une autre application.'
            : 'La connexion audio n’a pas pu être préparée.';
      finishCallMediaFailure(call, message);
      console.error('Audio call setup failed.');
    }).finally(() => {
      if (mediaSetupPromise === setup) mediaSetupPromise = null;
    });
    mediaSetupPromise = setup;
    return setup;
  }

  async function handleWebRtcSignal(eventName, payload) {
    const call = activeCall;
    if (!call || call.type !== 'audio' || !isCurrentMediaCall(call.id)
      || !matchesRemoteSignal(payload, call)) return;
    const connection = peerConnection;
    try {
      if (eventName === 'ready') {
        remoteMediaReady = true;
        if (mediaReady && !readyReplySent) {
          readyReplySent = true;
          await sendSignal('ready', localSignalIdentity(call.id));
        }
        if (currentUserId === call.callerId && mediaReady) await createAndSendOffer(call);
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
      if (/^\s*m=video/im.test(payload.description.sdp)) {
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
      finishCallMediaFailure(call, 'La négociation audio a échoué.');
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
    if (!activeCall || callMinimized) return;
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
    const functionName = call.status === 'ringing' && call.callerId === currentUserId
      ? 'cancel_call'
      : 'end_call';
    locallyStoppedCallId = call.id;
    stopWebRtcResources(call.id);
    window.clearTimeout(ringingTimer);
    ringingTimer = null;
    statusElement.textContent = 'Raccrochage…';
    await performCallAction(functionName, 'p_call_id', call.id);
    if (activeCall?.id === call.id) {
      mediaFailureCallId = call.id;
      mediaFailureMessage = 'Appel interrompu localement.';
      setUiState('failed', call.type, 'Fin côté serveur non confirmée. Réessayez lorsque le réseau sera rétabli.');
      requestServerCallEnd(call.id, accountGeneration, 0, functionName);
    }
  }

  function setCallFromServer(call, generation = accountGeneration) {
    if (generation !== accountGeneration || !isParticipant(call)) return;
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
      const stateMessage = call.type === 'audio' ? null : 'Les appels vidéo ne sont pas encore disponibles.';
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
      if (call.type === 'audio') void ensureSignalChannel(call, generation);
    } else if (call.status === 'accepted') {
      window.clearTimeout(ringingTimer);
      ringingTimer = null;
      if (call.type !== 'audio') {
        finishCallMediaFailure(call, 'Les appels vidéo ne sont pas encore disponibles.');
        return;
      }
      if (previousStatus === 'ringing') dispatchAction('accepted', call.id);
      if (!locallyAuthorizedCallIds.has(call.id)) {
        setUiState('connecting', call.type, 'Appel accepté sur un autre appareil · microphone inactif ici.');
        void unsubscribeSignal().catch(() => console.error('Could not close the unused call signaling channel.'));
        return;
      }
      if (state !== 'in-progress') setUiState('connecting', call.type);
      if (mediaFailureCallId !== call.id && locallyStoppedCallId !== call.id) {
        void startAudioCall(call, generation);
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
    if ((call.callerId === userId && localOutboundCallPending
      && call.calleeId === partnerUserId && call.type === 'audio')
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
        void requireCallsSubscription(userId, generation).catch(error => {
          if (generation !== accountGeneration) return;
          logCallsSubscriptionFailure(error?.realtimeStatus || 'RETRY_FAILED', error);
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
          logCallsSubscriptionFailure('LOCAL_TIMEOUT', error);
          reject(error);
          void removeRealtimeChannel(candidate).catch(() => {
            console.error('Could not remove the failed calls Postgres Changes channel.');
          });
          scheduleCallsReconnect(userId, generation);
        }, SUBSCRIPTION_TIMEOUT_MS);
        candidate.subscribe((subscriptionStatus, subscriptionError) => {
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
            const error = makeCallsSubscriptionError(subscriptionStatus, subscriptionError);
            logCallsSubscriptionFailure(subscriptionStatus, error);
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
      } catch (error) {
        if (callsSubscriptionTimeout !== null) window.clearTimeout(callsSubscriptionTimeout);
        callsSubscriptionTimeout = null;
        if (callsChannel === candidate) {
          callsChannel = null;
          callsChannelUserId = null;
        }
        callsSubscriptionCancel = null;
        const subscriptionError = makeCallsSubscriptionError('SUBSCRIBE_THROWN', error);
        logCallsSubscriptionFailure('SUBSCRIBE_THROWN', subscriptionError);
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
    hideCallsSubscriptionDiagnostic();
    let callId = null;
    let rpcResult = null;
    let stage = 'session validation';
    let operationGeneration = accountGeneration;
    try {
      if (callType !== 'audio') throw new TypeError('Seuls les appels audio sont disponibles pour le moment.');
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
    } catch (error) {
      if (operationGeneration !== accountGeneration) return;
      const diagnostic = stage === 'RPC response validation'
        ? { responseShape: rpcResultShape(rpcResult) }
        : {};
      if (stage === 'Realtime subscription') {
        showCallsSubscriptionDiagnostic(error?.realtimeDiagnostic);
      }
      logCallStartFailure(stage, error, diagnostic);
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
    if (functionName === 'accept_call' && activeCall.type !== 'audio') return;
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
    clearCallTimers();
    screen.hidden = true;
    if (mini && activeCall) mini.hidden = false;
    previousFocus?.focus?.();
    previousFocus = null;
  }

  realtimeDiagnosticRunButton?.addEventListener('click', () => {
    void runRealtimeDiagnostic();
  });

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
    runRealtimeDiagnostic,
    sendSignal,
    onSignal,
    getState: () => ({ state, type, callId: activeCall?.id || null }),
    async cleanup() {
      if (authSubscription?.subscription) await authSubscription.subscription.unsubscribe();
      window.removeEventListener?.('offline', handleNetworkOffline);
      window.removeEventListener?.('online', handleNetworkOnline);
      await cleanupAccountState();
    }
  });
})();
