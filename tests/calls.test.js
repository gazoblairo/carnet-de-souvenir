const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js/calls.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

test('le mini-lecteur d’appel reste visible en dehors de l’écran masqué', () => {
  const callScreenStart = html.indexOf('<section class="call-screen"');
  const callScreenEnd = html.indexOf('</section>', callScreenStart);
  const callMiniIndex = html.indexOf('id="callMini"');
  const closeScreen = source.slice(source.indexOf('async function closeScreen() {'), source.indexOf('\n  function isVideoCallNavigationLocked()'));

  assert.ok(callScreenStart >= 0);
  assert.ok(callMiniIndex > callScreenEnd);
  assert.match(closeScreen, /screen\.hidden = true/);
  assert.doesNotMatch(closeScreen, /clearCallTimers\(\)/);
});

function makeElement(id, document) {
  const listeners = new Map();
  const classes = new Set();
  return {
    id,
    hidden: id !== 'messagesCallTrigger',
    open: false,
    textContent: id === 'messagesPartnerName' ? 'Camille' : '',
    src: id === 'messagePartnerAvatar' ? 'partner-photo.jpg' : '',
    srcObject: null,
    paused: true,
    playCount: 0,
    dataset: {},
    style: {},
    attributes: {},
    children: [],
    parent: null,
    listeners,
    classList: {
      add: (...names) => names.forEach(name => classes.add(name)),
      remove: (...names) => names.forEach(name => classes.delete(name)),
      contains: name => classes.has(name)
    },
    addEventListener(name, callback) {
      const callbacks = listeners.get(name) || [];
      callbacks.push(callback);
      listeners.set(name, callbacks);
    },
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name] ?? null; },
    appendChild(child) { this.children.push(child); child.parent = this; return child; },
    append(...children) { children.forEach(child => this.appendChild(child)); },
    replaceChildren(...children) {
      this.children.forEach(child => { child.parent = null; });
      this.children = [];
      children.forEach(child => this.appendChild(child));
    },
    insertBefore(child, reference) {
      const index = this.children.indexOf(reference);
      if (index === -1) return this.appendChild(child);
      this.children.splice(index, 0, child);
      child.parent = this;
      return child;
    },
    get parentNode() { return this.parent; },
    remove() {
      if (!this.parent) return;
      this.parent.children = this.parent.children.filter(child => child !== this);
      this.parent = null;
    },
    select() {},
    play() {
      this.playCount += 1;
      this.paused = false;
      return Promise.resolve();
    },
    pause() { this.paused = true; },
    focus() { document.activeElement = this; },
    contains(target) { return target === this || target?.parent === this; },
    getBoundingClientRect() {
      if (id === 'messagesCallTrigger') return { left: 950, right: 996, top: 20, bottom: 66 };
      if (id === 'messagesCallOptions') return { left: 0, right: 244, top: 0, bottom: 142, width: 244, height: 142 };
      if (id === 'messages-call-menu') return { left: 950, right: 996, top: 20, bottom: 66, width: 46, height: 46 };
      return { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
    },
    querySelector(selector) {
      if (selector === 'small') return null;
      if (selector.includes('accept')) return document.elements.get('callAccept');
      if (selector.includes('hangup')) return document.elements.get('callHangup');
      if (selector.includes('call-return-button')) return document.elements.get('callReturnButton');
      if (selector.includes('toggle-microphone')) return document.elements.get('callMicrophone');
      if (selector.includes('toggle-speaker')) return document.elements.get('callSpeakerButton');
      if (selector.includes('toggle-speaker')) return document.elements.get('callSpeakerButton');
      if (selector.includes('toggle-camera')) return document.elements.get('callCamera');
      if (selector.includes('data-call-action')) return document.actionButton;
      return null;
    },
    dispatch(name, event = {}) {
      for (const callback of listeners.get(name) || []) callback({
        target: this,
        preventDefault() {},
        stopPropagation() {},
        ...event
      });
    }
  };
}

function createTrack(kind = 'audio', settings = {}, capabilities = {}) {
  return {
    kind,
    enabled: true,
    muted: false,
    readyState: 'live',
    settings,
    capabilities,
    getSettingsCalls: 0,
    getCapabilitiesCalls: 0,
    getSettings() {
      this.getSettingsCalls += 1;
      return this.settings;
    },
    getCapabilities() {
      this.getCapabilitiesCalls += 1;
      return this.capabilities;
    },
    stopCount: 0,
    stop() {
      this.stopCount += 1;
      this.readyState = 'ended';
    }
  };
}

class FakeMediaStream {
  constructor(tracks = []) { this.tracks = [...tracks]; }
  getTracks() { return this.tracks; }
  getAudioTracks() { return this.tracks.filter(track => track.kind === 'audio'); }
  getVideoTracks() { return this.tracks.filter(track => track.kind === 'video'); }
  addTrack(track) { this.tracks.push(track); }
  removeTrack(track) { this.tracks = this.tracks.filter(item => item !== track); }
}

function createHarness({
  startResult = 'call-1',
  mediaPermissionError = null,
  cameraPermissionError = null,
  shortIceTimers = false,
  shortCallsSubscriptionTimeout = false,
  callsSubscriptionStatuses = ['SUBSCRIBED'],
  callsSubscriptionError = null,
  callsSubscribeError = null,
  mediaConstraintError = null,
  mobilePlatform = false,
  supportsNoiseSuppression = true,
  wakeLockSupported = true,
  wakeLockError = null,
  getStatsSupported = true,
  audioStats = [],
  audioTrackSettings = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: false,
    channelCount: 1,
    deviceId: 'mic-default'
  },
  audioTrackCapabilities = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true
  },
  videoTrackSettings = {
    facingMode: 'environment',
    deviceId: 'camera-back',
    width: 1280,
    height: 720
  },
  turnServers = null,
  callReadError = null
} = {}) {
  const userId = 'user-1';
  const partnerId = 'partner-1';
  const callId = 'call-1';
  const session = { user: { id: userId }, access_token: 'test-token' };
  const calls = new Map();
  const rpcCalls = [];
  const channels = [];
  const removedChannels = [];
  const consoleErrors = [];
  const consoleInfos = [];
  const consoleWarnings = [];
  const callStartDiagnostics = [];
  let callRowReadCount = 0;
  const peerConnections = [];
  const localStreams = [];
  const mediaDeviceConstraints = [];
  const wakeLockRequests = [];
  const wakeLockSentinels = [];
  let pendingMediaConstraintError = mediaConstraintError;
  let pendingCameraPermissionError = cameraPermissionError;
  const clipboardWrites = [];
  const callActions = [];
  const windowListeners = new Map();
  const documentListeners = new Map();
  const createdElements = [];
  const document = {
    elements: new Map(),
    activeElement: null,
    visibilityState: 'visible',
    createElement(tagName) {
      const element = makeElement(`created-${createdElements.length + 1}`, this);
      element.tagName = tagName.toUpperCase();
      element.value = '';
      createdElements.push(element);
      return element;
    },
    addEventListener(name, callback, options) {
      const callbacks = documentListeners.get(name) || [];
      callbacks.push({ callback, options });
      documentListeners.set(name, callbacks);
    },
    getElementById(id) { return this.elements.get(id) || null; },
    querySelector(selector) { return selector === '.messages-call-menu' ? this.elements.get('messages-call-menu') : null; }
  };
  Object.defineProperty(document, 'hidden', {
    get() { return this.visibilityState === 'hidden'; }
  });
  const ids = [
    'callScreen', 'messages-call-menu', 'messagesCallTrigger', 'messagesCallOptions', 'callStatus',
    'callDuration', 'callPartnerName', 'callPartnerPhoto', 'callPartnerAvatar', 'callVideoStage',
    'callControls', 'callIncomingControls', 'callReturnButton', 'callMicrophone', 'callCamera',
    'callHangup', 'callAccept', 'callRemoteAudio', 'messagesPartnerName', 'messagePartnerAvatar',
    'callBackgroundPhoto', 'callPartnerInitials', 'callConnectionQuality', 'callMinimizeButton',
    'callMini', 'callMiniPhoto', 'callMiniInitials', 'callMiniName', 'callMiniStatus',
    'callMiniDuration', 'callMiniRestore', 'callMiniHangup', 'callSpeakerButton',
    'callLocalVideo', 'callRemoteVideo', 'callLocalPlaceholder', 'callRemotePlaceholder',
    'callSwitchCamera',
    'callWakeLockStatus', 'call-screen-card', 'call-partner'
  ];
  for (const id of ids) document.elements.set(id, makeElement(id, document));
  const screen = document.elements.get('callScreen');
  const card = document.elements.get('call-screen-card');
  const callPartner = document.elements.get('call-partner');
  screen.appendChild(card);
  card.appendChild(callPartner);
  for (const id of ['callPartnerPhoto', 'callPartnerName', 'callStatus', 'callWakeLockStatus', 'callDuration']) {
    callPartner.appendChild(document.elements.get(id));
  }
  const microphoneLabel = { textContent: 'Micro actif' };
  document.elements.get('callMicrophone').querySelector = selector => (
    selector === 'small' ? microphoneLabel : null
  );
  screen.querySelector = selector => {
    if (selector === '.call-screen-card') return document.elements.get('call-screen-card');
    if (selector.includes('accept')) return document.elements.get('callAccept');
    if (selector.includes('hangup')) return document.elements.get('callHangup');
    if (selector.includes('call-return-button')) return document.elements.get('callReturnButton');
    if (selector.includes('toggle-microphone')) return document.elements.get('callMicrophone');
    if (selector.includes('toggle-camera')) return document.elements.get('callCamera');
    if (selector.includes('data-call-action')) return document.actionButton;
    return null;
  };
  class FakeRTCPeerConnection {
    constructor(configuration) {
      this.configuration = configuration;
      this.signalingState = 'stable';
      this.connectionState = 'new';
      this.iceConnectionState = 'new';
      this.remoteDescription = null;
      this.localDescription = null;
      this.closed = false;
      this.addedTracks = [];
      this.senders = [];
      this.addedCandidates = [];
      this.createdOffers = [];
      this.createdAnswers = 0;
      this.restartIceCalls = 0;
      this.closeCalls = 0;
      this.getStatsCalls = 0;
      if (!getStatsSupported) this.getStats = undefined;
      peerConnections.push(this);
    }
    addTrack(track, stream) {
      const entry = { track, stream };
      const sender = {
        track,
        async replaceTrack(nextTrack) {
          sender.track = nextTrack;
          entry.track = nextTrack;
        }
      };
      this.addedTracks.push(entry);
      this.senders.push(sender);
      return sender;
    }
    getSenders() { return this.senders; }
    async getStats() {
      this.getStatsCalls += 1;
      return new Map(audioStats.map(stat => [stat.id, stat]));
    }
    async createOffer(options) {
      this.createdOffers.push(options || null);
      const video = this.addedTracks.some(item => item.track.kind === 'video');
      return {
        type: 'offer',
        sdp: `v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n${video ? 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\n' : ''}`
      };
    }
    async createAnswer() {
      this.createdAnswers += 1;
      const video = this.remoteDescription?.sdp?.includes('m=video');
      return {
        type: 'answer',
        sdp: `v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n${video ? 'm=video 9 UDP/TLS/RTP/SAVPF 96\r\n' : ''}`
      };
    }
    async setLocalDescription(description) {
      this.localDescription = {
        ...description,
        toJSON() { return { type: this.type, sdp: this.sdp }; }
      };
      this.signalingState = description.type === 'offer' ? 'have-local-offer' : 'stable';
    }
    async setRemoteDescription(description) {
      this.remoteDescription = description;
      this.signalingState = description.type === 'offer' ? 'have-remote-offer' : 'stable';
    }
    async addIceCandidate(candidate) { this.addedCandidates.push(candidate); }
    restartIce() { this.restartIceCalls += 1; }
    close() {
      this.closeCalls += 1;
      this.closed = true;
      this.connectionState = 'closed';
    }
    emitTrack(track = createTrack()) {
      const tracks = Array.isArray(track) ? track : [track];
      const stream = new FakeMediaStream(tracks);
      for (const incomingTrack of tracks) {
        this.ontrack?.({ track: incomingTrack, streams: [stream] });
      }
      return { track: tracks[0], stream };
    }
    connect(track = createTrack()) {
      const result = this.emitTrack(track);
      this.connectionState = 'connected';
      this.iceConnectionState = 'connected';
      this.onconnectionstatechange?.();
      this.oniceconnectionstatechange?.();
      return result;
    }
    setIceState(state) {
      this.iceConnectionState = state;
      this.connectionState = state;
      this.oniceconnectionstatechange?.();
      this.onconnectionstatechange?.();
    }
  }

  function makeCallChannel(name, options) {
    const subscriptions = [];
    const handlers = [];
    const channel = {
      name, options, subscriptions, handlers,
      on(type, filter, callback) { handlers.push({ type, filter, callback }); return this; },
      subscribe(callback) {
        subscriptions.push(callback);
        if (name.startsWith('calls:') && callsSubscribeError) throw callsSubscribeError;
        const statuses = name.startsWith('calls:')
          ? callsSubscriptionStatuses
          : ['SUBSCRIBED'];
        for (const status of statuses) {
          callback(status, status === 'CHANNEL_ERROR' ? callsSubscriptionError : undefined);
        }
        return this;
      },
      async unsubscribe() { removedChannels.push(name); return 'ok'; },
      async send(message) {
        channel.lastSent = message;
        return 'ok';
      },
      emit(type, payload) {
        for (const handler of handlers) {
          if (handler.type === type && (!handler.filter?.event || handler.filter.event === '*'
            || handler.filter.event === payload?.event)) {
            handler.callback(payload);
          }
        }
      }
    };
    channels.push(channel);
    return channel;
  }

  function queryBuilder(table) {
    const filters = [];
    const query = {
      select() { return this; },
      eq(column, value) { filters.push(['eq', column, value]); return this; },
      in(column, values) { filters.push(['in', column, values]); return this; },
      async maybeSingle() {
        if (table === 'couple_members') {
          if (filters.some(([, column, value]) => column === 'user_id' && value === userId)) {
            return { data: { couple_id: 'couple-1' }, error: null };
          }
          return { data: null, error: null };
        }
        callRowReadCount += 1;
        if (callReadError) return { data: null, error: callReadError };
        const id = filters.find(([, column]) => column === 'id')?.[2];
        return { data: calls.get(String(id)) || null, error: null };
      },
      then(resolve, reject) {
        let rows = [];
        if (table === 'couple_members') {
          rows = [{ user_id: userId }, { user_id: partnerId }];
        } else if (table === 'calls') {
          rows = [...calls.values()].filter(row => filters.every(([kind, column, value]) => (
            kind === 'eq' ? row[column] === value : value.includes(row[column])
          )));
        }
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
      }
    };
    return query;
  }

  let authCallback = null;
  const client = {
    auth: {
      async getSession() { return { data: { session }, error: null }; },
      async getUser(token) {
        assert.equal(token, session.access_token);
        return { data: { user: session.user }, error: null };
      },
      onAuthStateChange(callback) {
        authCallback = callback;
        return { data: { subscription: { unsubscribe: async () => {} } } };
      }
    },
    from(table) { return queryBuilder(table); },
    async rpc(name, parameters) {
      rpcCalls.push({ name, parameters });
      if (name === 'start_call') {
        const row = {
          id: callId, caller_id: userId, callee_id: parameters.p_callee_id,
          call_type: parameters.p_call_type, status: 'ringing', created_at: new Date().toISOString()
        };
        calls.set(callId, row);
        return { data: typeof startResult === 'function' ? startResult(row) : startResult, error: null };
      }
      const id = parameters.p_call_id;
      const row = calls.get(id);
      if (!row) return { data: null, error: new Error('call missing') };
      row.status = ({
        accept_call: 'accepted',
        reject_call: 'rejected',
        cancel_call: 'cancelled',
        end_call: 'ended'
      })[name];
      return { data: row.status, error: null };
    },
    channel: makeCallChannel,
    async removeChannel(channel) {
      removedChannels.push(channel.name);
      return 'ok';
    }
  };
  const window = {
    supabaseClient: client,
    carnetSupabaseClientIsLive: false,
    CarnetAuth: { isGuestMode: () => false },
    innerWidth: 1024,
    innerHeight: 768,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    matchMedia: () => ({ matches: false }),
    dispatchEvent(event) {
      if (event?.type === 'carnet:call-action') callActions.push(event.detail);
    },
    addEventListener(name, callback) {
      const callbacks = windowListeners.get(name) || [];
      callbacks.push(callback);
      windowListeners.set(name, callbacks);
    }
  };
  window.setTimeout = (callback, delay, ...args) => {
    const shouldShorten = (shortIceTimers && delay === 12_000)
      || (shortCallsSubscriptionTimeout && delay === 20_000);
    return setTimeout(callback, shouldShorten ? 1 : delay, ...args);
  };
  class FakeWakeLockSentinel {
    constructor() {
      this.released = false;
      this.listeners = new Map();
    }
    addEventListener(name, callback) {
      const callbacks = this.listeners.get(name) || [];
      callbacks.push(callback);
      this.listeners.set(name, callbacks);
    }
    removeEventListener(name, callback) {
      this.listeners.set(name, (this.listeners.get(name) || []).filter(listener => listener !== callback));
    }
    async release() {
      if (this.released) return;
      this.released = true;
      for (const callback of this.listeners.get('release') || []) callback({ target: this });
    }
  }
  const wakeLock = wakeLockSupported ? {
    async request(type) {
      wakeLockRequests.push(type);
      if (wakeLockError) throw wakeLockError;
      const sentinel = new FakeWakeLockSentinel();
      wakeLockSentinels.push(sentinel);
      return sentinel;
    }
  } : null;
  window.navigator = {
    userAgentData: { mobile: mobilePlatform },
    wakeLock,
    mediaDevices: {
      getSupportedConstraints() {
        return {
          echoCancellation: true,
          noiseSuppression: supportsNoiseSuppression,
          autoGainControl: true,
          channelCount: true
        };
      },
      async enumerateDevices() {
        return [
          { kind: 'audioinput', deviceId: 'mic-default', label: 'Microphone par défaut' },
          { kind: 'audioinput', deviceId: 'mic-headset', label: 'Casque USB' },
          { kind: 'audiooutput', deviceId: 'speaker-default', label: 'Sortie par défaut' }
        ];
      },
      async getUserMedia(constraints) {
        mediaDeviceConstraints.push(constraints);
        if (pendingMediaConstraintError) {
          const error = pendingMediaConstraintError;
          pendingMediaConstraintError = null;
          throw error;
        }
        if (mediaPermissionError) throw mediaPermissionError;
        if (constraints.video && pendingCameraPermissionError) {
          const error = pendingCameraPermissionError;
          pendingCameraPermissionError = null;
          throw error;
        }
        const cameraFacingMode = constraints.video?.facingMode?.ideal || videoTrackSettings.facingMode;
        const stream = new FakeMediaStream([
          createTrack('audio', audioTrackSettings, audioTrackCapabilities),
          ...(constraints.video ? [createTrack('video', { ...videoTrackSettings, facingMode: cameraFacingMode })] : [])
        ]);
        localStreams.push(stream);
        return stream;
      }
    },
    clipboard: { async writeText(text) { clipboardWrites.push(text); } }
  };
  window.RTCPeerConnection = FakeRTCPeerConnection;
  window.MediaStream = FakeMediaStream;
  if (turnServers !== null) window.carnetGetCallTurnServers = async () => turnServers;
  window.CustomEvent = class CustomEvent {
    constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
  };
  const context = {
    window, document, CustomEvent: window.CustomEvent, console: {
      error: (...args) => {
        consoleErrors.push(args.map(value => String(value)));
        if (args[0] === 'Call startup failed.') callStartDiagnostics.push(args[1]);
      },
      info: (...args) => consoleInfos.push(args),
      warn: (...args) => consoleWarnings.push(args),
      log() {}
    },
    setTimeout, clearTimeout, setInterval, clearInterval,
    TypeError, Error, Promise, Set, Map, Date, String, Math
  };
  vm.runInNewContext(source, context);

  function clickAction(action) {
    const button = {
      dataset: { callAction: action },
      setAttribute(name, value) { this.attributes ||= {}; this.attributes[name] = value; },
      attributes: {}
    };
    screen.dispatch('click', { target: { closest: selector => selector === 'button[data-call-action]' ? button : null } });
  }

  function setVisibility(visibilityState) {
    document.visibilityState = visibilityState;
    for (const { callback } of documentListeners.get('visibilitychange') || []) {
      callback({ type: 'visibilitychange', target: document });
    }
  }

  function dispatchWindowEvent(name) {
    for (const callback of windowListeners.get(name) || []) callback({ type: name });
  }

  return {
    window, document, client, calls, rpcCalls, channels, removedChannels, consoleErrors,
    callStartDiagnostics,
    peerConnections, localStreams, mediaDeviceConstraints, consoleInfos, consoleWarnings,
    wakeLockRequests, wakeLockSentinels,
    createdElements, clipboardWrites,
    microphoneLabel, callActions, windowListeners,
    get callRowReadCount() { return callRowReadCount; },
    clickAction, setVisibility, dispatchWindowEvent, get authCallback() { return authCallback; },
    userId, partnerId, callId
  };
}

async function settle() {
  await new Promise(resolve => setTimeout(resolve, 10));
}

function signalChannelFor(harness, callId) {
  return harness.channels.find(channel => channel.name === `call:${callId}`);
}

async function establishOutgoingMedia(harness, callType = 'audio') {
  await harness.window.CarnetCalls.begin(callType);
  await settle();
  const row = harness.calls.get(harness.callId);
  row.status = 'accepted';
  const callsChannel = harness.channels.find(channel => channel.name === `calls:${harness.userId}`);
  callsChannel.emit('postgres_changes', { new: row });
  await settle();
  return { row, signalChannel: signalChannelFor(harness, row.id) };
}

async function connectOutgoingMedia(harness) {
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  harness.peerConnections[0].connect();
  await settle();
  return { row, signalChannel, connection: harness.peerConnections[0] };
}

async function establishIncomingMedia(harness, callId = 'incoming-media', callType = 'audio') {
  harness.authCallback('INITIAL_SESSION', {
    user: { id: harness.userId },
    access_token: 'test-token'
  });
  await settle();
  const row = {
    id: callId,
    caller_id: harness.partnerId,
    callee_id: harness.userId,
    call_type: callType,
    status: 'ringing',
    created_at: new Date().toISOString()
  };
  harness.calls.set(row.id, row);
  const callsChannel = harness.channels.find(channel => channel.name === `calls:${harness.userId}`);
  callsChannel.emit('postgres_changes', { new: row });
  await settle();
  harness.clickAction('accept');
  await settle();
  return { row, signalChannel: signalChannelFor(harness, row.id) };
}

function emitSignal(channel, event, callId, senderId, payload = {}) {
  channel.emit('broadcast', {
    event,
    payload: { callId, senderId, ...payload }
  });
}

test('le démarrage utilise un canal calls privé, le partenaire vérifié et les paramètres exacts', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.rpcCalls[0])), {
    name: 'start_call',
    parameters: { p_callee_id: harness.partnerId, p_call_type: 'audio' }
  });
  assert.equal(harness.window.CarnetCalls.getState().state, 'outgoing');
  const signalChannel = harness.channels.find(channel => channel.name === `call:${harness.callId}`);
  assert.deepEqual(JSON.parse(JSON.stringify(signalChannel.options)), { config: { private: true } });
  const callsChannel = harness.channels.find(channel => channel.name === `calls:${harness.userId}`);
  assert.ok(callsChannel);
  assert.deepEqual(JSON.parse(JSON.stringify(callsChannel.options)), { config: { private: true } });
  assert.equal(callsChannel.handlers[0].type, 'postgres_changes');
  assert.deepEqual(JSON.parse(JSON.stringify(callsChannel.handlers[0].filter)), {
    event: '*', schema: 'public', table: 'calls'
  });
  harness.clickAction('hangup');
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.rpcCalls.at(-1))), {
    name: 'cancel_call', parameters: { p_call_id: harness.callId }
  });
});

test('les échecs de souscription Postgres Changes gardent leur statut et empêchent start_call', async t => {
  for (const status of ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']) {
    await t.test(status, async testContext => {
      const error = status === 'CHANNEL_ERROR'
        ? Object.assign(new Error('détail serveur non journalisable'), { code: '42501' })
        : null;
      const harness = createHarness({
        callsSubscriptionStatuses: [status],
        callsSubscriptionError: error
      });
      testContext.after(() => harness.window.CarnetCalls.cleanup());
      await harness.window.CarnetCalls.begin('audio');
      assert.equal(harness.rpcCalls.some(call => call.name === 'start_call'), false);
      assert.equal(harness.callStartDiagnostics.length, 0);
      assert.match(harness.document.getElementById('callStatus').textContent, /Supabase|service des appels|canal/i);
      assert.equal(harness.consoleErrors.flat().join(' ').includes('détail serveur non journalisable'), false);
    });
  }
});

test('le timeout local de confirmation est distinct de TIMED_OUT et ne lance pas start_call', async t => {
  const harness = createHarness({
    callsSubscriptionStatuses: [],
    shortCallsSubscriptionTimeout: true
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  assert.equal(harness.rpcCalls.some(call => call.name === 'start_call'), false);
  assert.equal(harness.callStartDiagnostics.length, 0);
  assert.match(harness.document.getElementById('callStatus').textContent, /20 secondes/);
});

test('les erreurs Realtime de binding n’exposent aucun panneau ni détail interne', async t => {
  const harness = createHarness({
    callsSubscriptionStatuses: ['CHANNEL_ERROR'],
    callsSubscriptionError: new Error('private binding detail')
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  assert.equal(harness.rpcCalls.some(call => call.name === 'start_call'), false);
  assert.match(harness.document.getElementById('callStatus').textContent, /abonnement aux appels/i);
  assert.equal(harness.document.getElementById('callWakeLockStatus').hidden, true);
  assert.equal(harness.consoleErrors.flat().join(' ').includes('private binding detail'), false);
});

test('une exception du SDK pendant subscribe ne démarre pas l’appel et garde la reconnexion', async t => {
  const harness = createHarness({
    callsSubscriptionStatuses: [],
    callsSubscribeError: Object.assign(new TypeError('secret SDK detail'), { code: 'SDK_ERROR' })
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  assert.equal(harness.rpcCalls.some(call => call.name === 'start_call'), false);
  assert.equal(harness.callStartDiagnostics.length, 0);
  assert.ok(harness.removedChannels.includes(`calls:${harness.userId}`));
  assert.equal(harness.consoleErrors.flat().join(' ').includes('secret SDK detail'), false);
});

test('le diagnostic Realtime a disparu sans supprimer les abonnements ni la signalisation WebRTC', async t => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const styles = fs.readFileSync(path.join(__dirname, '..', 'css/style.css'), 'utf8');
  assert.doesNotMatch(source, /RealtimeDiagnostic|callsDiagnostic|realtimeDiagnostic|runRealtimeDiagnostic/);
  assert.doesNotMatch(html, /callsRealtimeDiagnostic|realtime-diagnostic-step/);
  assert.doesNotMatch(styles, /app-realtime-diagnostic|realtime-diagnostic-step/);

  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  const callsChannel = harness.channels.find(channel => channel.name === `calls:${harness.userId}`);
  const signalChannel = harness.channels.find(channel => channel.name === `call:${harness.callId}`);
  assert.ok(callsChannel?.handlers.some(handler => handler.type === 'postgres_changes'));
  assert.ok(signalChannel?.handlers.some(handler => handler.type === 'broadcast'));
  assert.equal(typeof harness.window.CarnetCalls.runRealtimeDiagnostic, 'undefined');
});

test('une ligne complète retournée par start_call confirme l’appel sans dépendre d’un SELECT séparé', async t => {
  const harness = createHarness({
    startResult: row => [row],
    callReadError: Object.assign(new Error('RLS denied'), { code: '42501' })
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  assert.equal(harness.callRowReadCount, 0);
  assert.equal(harness.window.CarnetCalls.getState().state, 'outgoing');
  assert.equal(harness.window.CarnetCalls.getState().callId, harness.callId);
});

test('un refus RLS de start_call expose le stade et le code sans journaliser le message serveur', async t => {
  const privateMessage = 'Sensitive row and access_token=do-not-log';
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const rpcError = Object.assign(new Error(privateMessage), { code: '42501' });
  harness.client.rpc = async (name, parameters) => {
    harness.rpcCalls.push({ name, parameters });
    return { data: null, error: rpcError };
  };
  await harness.window.CarnetCalls.begin('audio');
  assert.match(harness.document.getElementById('callStatus').textContent, /start_call \(42501\)/);
  assert.equal(harness.callStartDiagnostics[0].stage, 'start_call RPC');
  assert.equal(harness.callStartDiagnostics[0].code, '42501');
  assert.equal(harness.consoleErrors.flat().join(' ').includes(privateMessage), false);
  assert.equal(harness.window.CarnetCalls.getState().callId, null);
});

test('une réponse RPC sans identifiant reconnu indique sa forme sans démarrer l’appel', async t => {
  const harness = createHarness({ startResult: { accepted: true } });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  const status = harness.document.getElementById('callStatus').textContent;
  assert.match(status, /sans renvoyer un identifiant d’appel reconnu/i);
  assert.equal(harness.callStartDiagnostics[0].stage, 'RPC response validation');
  assert.deepEqual(JSON.parse(JSON.stringify(harness.callStartDiagnostics[0].responseShape)), {
    type: 'object',
    keys: ['accepted']
  });
  assert.equal(harness.window.CarnetCalls.getState().callId, null);
});

test('un refus SELECT/RLS après start_call est diagnostiqué et ne confirme pas l’appel', async t => {
  const harness = createHarness({
    callReadError: Object.assign(new Error('Sensitive row detail'), { code: '42501' })
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  assert.match(harness.document.getElementById('callStatus').textContent, /start_call a répondu.*SELECT\/RLS/i);
  assert.equal(harness.callStartDiagnostics[0].stage, 'call row confirmation');
  assert.ok(harness.rpcCalls.some(call => call.name === 'cancel_call'));
  assert.equal(harness.window.CarnetCalls.getState().callId, null);
});

test('deux clics rapprochés ne créent qu’un seul appel', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  await Promise.all([
    harness.window.CarnetCalls.begin('audio'),
    harness.window.CarnetCalls.begin('video', { calleeId: 'untrusted-user' })
  ]);
  assert.equal(harness.rpcCalls.filter(call => call.name === 'start_call').length, 1);
  assert.equal(harness.rpcCalls[0].parameters.p_callee_id, harness.partnerId);
});

test('l’interface expose un appel vidéo, la caméra locale et la bascule mobile', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'css/style.css'), 'utf8');
  assert.match(html, /data-call-type="video"[^>]*>/);
  assert.doesNotMatch(html, /data-call-type="video"[^>]*disabled/);
  assert.match(html, /data-call-action="toggle-camera"/);
  assert.match(html, /id="callSwitchCamera"/);
  assert.match(html, /id="callLocalVideo"[^>]*autoplay[^>]*muted[^>]*playsinline/);
  assert.match(html, /id="callRemoteVideo"[^>]*autoplay[^>]*muted[^>]*playsinline/);
  assert.match(css, /\.call-video-stage\s*\{[^}]*position:\s*relative/);
  assert.match(css, /\.call-video-stage\s*\{[^}]*min-height:\s*300px/);
  assert.match(css, /\.call-screen\[data-call-type="video"\] \.call-screen-card\s*\{[^}]*width:\s*min\(100%, 1040px\)/);
  assert.match(css, /\.call-switch-camera\s*\{[^}]*position:\s*absolute/);
  assert.match(css, /\.call-screen\[data-call-type="video"\] \.call-screen-card\s*\{[^}]*height:\s*100dvh/);
  assert.match(css, /\.call-screen\[data-call-type="video"\] \.call-local-video\s*\{[^}]*cursor:\s*grab/);
  assert.match(css, /\.call-screen\[data-call-type="video"\] \.call-remote-video video\s*\{[^}]*object-fit:\s*cover/);
  assert.match(source, /localVideoFrame\.addEventListener\('pointerdown'/);
  assert.match(source, /let cameraFacingMode = 'user'/);
});

test('un appel vidéo entrant accepte la caméra et négocie les pistes vidéo', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishIncomingMedia(harness, 'incoming-video', 'video');
  assert.equal(harness.window.CarnetCalls.getState().type, 'video');
  assert.equal(harness.mediaDeviceConstraints.length, 2);
  assert.equal(harness.localStreams[0].getAudioTracks().length, 1);
  assert.equal(harness.localStreams[0].getVideoTracks().length, 1);
  assert.deepEqual(harness.peerConnections[0].addedTracks.map(item => item.track.kind), ['audio', 'video']);

  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'offer',
    description: {
      type: 'offer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n'
    }
  });
  await settle();
  const connection = harness.peerConnections[0];
  assert.equal(connection.createdAnswers, 1);
  assert.match(connection.localDescription.sdp, /m=video/);
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'offer',
    description: {
      type: 'offer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n'
    }
  });
  await settle();
  assert.equal(connection.createdAnswers, 1, 'une même offre Realtime ne doit pas être traitée deux fois');
});

test('les signaux ready dupliqués ne lancent pas de redémarrage ICE ni de fin d’appel', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  assert.equal(connection.createdOffers.length, 1);

  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();

  assert.equal(connection.createdOffers.length, 1);
  assert.equal(connection.restartIceCalls, 0);
  assert.equal(connection.closed, false);
  assert.equal(harness.rpcCalls.some(call => call.name === 'end_call'), false);
});

test('un événement ontrack audio répété conserve une piste et une seule lecture distante', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { connection } = await connectOutgoingMedia(harness);
  const remoteAudio = harness.document.getElementById('callRemoteAudio');
  const remoteTrack = remoteAudio.srcObject.getAudioTracks()[0];

  connection.ontrack({ track: remoteTrack, streams: [] });
  connection.ontrack({ track: remoteTrack, streams: [] });

  assert.equal(harness.peerConnections.length, 1);
  assert.equal(connection.addedTracks.filter(item => item.track.kind === 'audio').length, 1);
  assert.equal(remoteAudio.srcObject.getAudioTracks().length, 1);
  assert.equal(remoteAudio.playCount, 1);
  assert.ok(harness.consoleInfos.some(([label, details]) => label === 'Call audio topology.'
    && details.phase === 'duplicate-track-event'
    && details.remoteAudioTracks.length === 1));
});

test('un appel vidéo demande audio et caméra puis affiche les deux flux', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness, 'video');
  assert.equal(harness.rpcCalls[0].parameters.p_call_type, 'video');
  assert.equal(harness.mediaDeviceConstraints.length, 2);
  assert.equal(harness.mediaDeviceConstraints[0].video, false);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.mediaDeviceConstraints[1].video)), {
    facingMode: { ideal: 'user' },
    width: { ideal: 1280 },
    height: { ideal: 720 }
  });
  assert.equal(harness.localStreams[0].getVideoTracks().length, 1);
  assert.equal(harness.window.CarnetCalls.getState().cameraEnabled, true);
  assert.equal(harness.window.CarnetCalls.getState().cameraAriaPressed, 'false');
  assert.equal(harness.window.CarnetCalls.isVideoCallActive(), true);
  assert.equal(harness.document.getElementById('callMinimizeButton').hidden, true);
  assert.equal(harness.peerConnections[0].addedTracks.some(item => item.track.kind === 'video'), true);

  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: {
      type: 'answer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n'
    }
  });
  await settle();
  const remoteAudio = createTrack('audio');
  const remoteVideo = createTrack('video');
  harness.peerConnections[0].connect([remoteAudio, remoteVideo]);
  await settle();

  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
  assert.equal(harness.document.getElementById('callLocalVideo').srcObject, harness.localStreams[0]);
  assert.equal(harness.document.getElementById('callLocalVideo').hidden, false);
  assert.equal(harness.document.getElementById('callRemoteVideo').srcObject.getVideoTracks()[0], remoteVideo);
  assert.equal(harness.document.getElementById('callRemoteVideo').hidden, false);
  assert.equal(harness.document.getElementById('callRemoteVideo').muted, true);
  assert.equal(harness.document.getElementById('callRemoteAudio').srcObject.getTracks().length, 1);
  assert.equal(harness.document.getElementById('callRemoteAudio').srcObject.getAudioTracks()[0], remoteAudio);
  assert.notEqual(harness.document.getElementById('callRemoteAudio').srcObject,
    harness.document.getElementById('callRemoteVideo').srcObject);
  assert.equal(harness.document.getElementById('callRemoteAudio').playCount, 1);
  assert.equal(harness.document.getElementById('callCamera').hidden, false);
  assert.equal(harness.document.getElementById('callSwitchCamera').hidden, false);
  assert.equal(harness.document.getElementById('callMicrophone').hidden, false);
  assert.equal(harness.document.getElementById('callHangup').hidden, false);
});

test('un appel vidéo actif bloque sa réduction et sa fermeture jusqu’au raccrochage', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness, 'video');
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n' }
  });
  await settle();
  harness.peerConnections[0].connect([createTrack('audio'), createTrack('video')]);
  await settle();
  const screen = harness.document.getElementById('callScreen');

  harness.document.getElementById('callMinimizeButton').dispatch('click');
  await harness.window.CarnetCalls.close();
  assert.equal(screen.hidden, false);
  assert.match(harness.document.getElementById('callStatus').textContent, /raccrochez d’abord/i);
  assert.equal(harness.window.CarnetCalls.isVideoCallActive(), true);

  harness.clickAction('hangup');
  assert.equal(harness.window.CarnetCalls.isVideoCallActive(), false);
  assert.equal(screen.hidden, true);
  await settle();
  assert.equal(harness.window.CarnetCalls.isVideoCallActive(), false);
  await harness.window.CarnetCalls.close();
  assert.equal(screen.hidden, true);
});

test('la caméra refusée conserve l’appel audio et peut être réactivée', async t => {
  const harness = createHarness({ cameraPermissionError: Object.assign(new Error('camera denied'), { name: 'NotAllowedError' }) });
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness, 'video');
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: {
      type: 'answer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
    }
  });

  test('un appel vidéo reste connecté en audio si le partenaire n’envoie aucune vidéo', async t => {
    const harness = createHarness();
    t.after(() => harness.window.CarnetCalls.cleanup());
    const { row, signalChannel } = await establishOutgoingMedia(harness, 'video');
    emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
    await settle();
    emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
      type: 'answer',
      description: {
        type: 'answer',
        sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
      }
    });
    await settle();
    harness.peerConnections[0].connect(createTrack('audio'));
    await settle();
    assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
    assert.equal(harness.document.getElementById('callRemoteVideo').hidden, true);
    assert.equal(harness.document.getElementById('callRemotePlaceholder').hidden, false);
  });
  await settle();
  harness.peerConnections[0].connect(createTrack('audio'));
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
  assert.match(harness.document.getElementById('callStatus').textContent, /appel audio maintenu/i);
  assert.equal(harness.document.getElementById('callCamera').hidden, false);
  assert.equal(harness.document.getElementById('callCamera').attributes['aria-pressed'], 'true');
  harness.clickAction('toggle-camera');
  await settle();
  await settle();
  assert.equal(harness.localStreams[0].getVideoTracks().length, 1);
  assert.equal(harness.document.getElementById('callCamera').attributes['aria-pressed'], 'false');
});

test('la commande caméra coupe la piste et la bascule avant/arrière remplace la piste', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness, 'video');
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: {
      type: 'answer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n'
    }
  });
  await settle();
  const remoteAudio = createTrack('audio');
  const remoteVideo = createTrack('video');
  harness.peerConnections[0].connect([remoteAudio, remoteVideo]);
  await settle();

  const localVideoTrack = harness.localStreams[0].getVideoTracks()[0];
  harness.clickAction('toggle-camera');
  assert.equal(localVideoTrack.enabled, false);
  assert.equal(harness.document.getElementById('callCamera').attributes['aria-pressed'], 'true');

  harness.clickAction('toggle-camera');
  assert.equal(localVideoTrack.enabled, true);
  assert.equal(harness.document.getElementById('callCamera').attributes['aria-pressed'], 'false');

  harness.document.getElementById('callSwitchCamera').dispatch('click');
  await settle();
  const replacement = harness.localStreams[0].getVideoTracks()[0];
  assert.notEqual(replacement, localVideoTrack);
  assert.equal(replacement.getSettings().facingMode, 'environment');
  assert.equal(harness.peerConnections[0].getSenders().find(sender => sender.track.kind === 'video').track, replacement);
  assert.equal(localVideoTrack.stopCount, 1);
});

test('la signalisation SDP/ICE reste sur le canal privé et n’est pas journalisée', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  await settle();
  const channel = harness.channels.find(item => item.name === `call:${harness.callId}`);
  const secret = 'sdp-secret-test';
  await harness.window.CarnetCalls.sendSignal('sdp', { sdp: secret });
  assert.equal(channel.lastSent.type, 'broadcast');
  assert.equal(channel.lastSent.event, 'sdp');
  assert.deepEqual(channel.lastSent.payload, { sdp: secret });
  let received = null;
  harness.window.CarnetCalls.onSignal((event, payload) => { received = { event, payload }; });
  channel.emit('broadcast', { event: 'ice', payload: { candidate: 'ice-secret-test' } });
  assert.deepEqual(received, { event: 'ice', payload: { candidate: 'ice-secret-test' } });
  assert.equal(harness.consoleErrors.flat().join(' ').includes(secret), false);
  await assert.rejects(harness.window.CarnetCalls.sendSignal('public', {}), /Événement de signalisation inconnu/);
});

test('un appel entrant est dédupliqué et l’acceptation exige la ligne confirmée', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const session = { user: { id: harness.userId }, access_token: 'test-token' };
  harness.authCallback('INITIAL_SESSION', session);
  await settle();
  const row = {
    id: 'incoming-1', caller_id: harness.partnerId, callee_id: harness.userId,
    call_type: 'audio', status: 'ringing', created_at: new Date().toISOString()
  };
  harness.calls.set(row.id, row);
  const channel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  assert.ok(channel, JSON.stringify(harness.consoleErrors));
  assert.deepEqual(JSON.parse(JSON.stringify(channel.options)), { config: { private: true } });
  channel.emit('postgres_changes', { new: row });
  channel.emit('postgres_changes', { new: row });
  assert.equal(harness.window.CarnetCalls.getState().state, 'incoming', JSON.stringify({
    call: harness.window.CarnetCalls.getState(), errors: harness.consoleErrors,
    channels: harness.channels.map(item => item.name)
  }));
  assert.equal(harness.window.CarnetCalls.getState().callId, row.id);
  harness.clickAction('accept');
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.rpcCalls.at(-1))), {
    name: 'accept_call', parameters: { p_call_id: row.id }
  });
  assert.equal(harness.window.CarnetCalls.getState().state, 'connecting');
  await harness.window.CarnetCalls.cleanup();
  assert.ok(harness.removedChannels.includes(`calls:${harness.userId}`));
});

test('un appel accepté sur un autre appareil ne déclenche pas le microphone localement', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  harness.authCallback('INITIAL_SESSION', {
    user: { id: harness.userId },
    access_token: 'test-token'
  });
  await settle();
  const row = {
    id: 'incoming-accepted-elsewhere',
    caller_id: harness.partnerId,
    callee_id: harness.userId,
    call_type: 'audio',
    status: 'ringing',
    created_at: new Date().toISOString()
  };
  harness.calls.set(row.id, row);
  const channel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  channel.emit('postgres_changes', { new: row });
  row.status = 'accepted';
  channel.emit('postgres_changes', { new: row });
  await settle();
  assert.equal(harness.mediaDeviceConstraints.length, 0);
  assert.equal(harness.peerConnections.length, 0);
  assert.match(harness.document.getElementById('callStatus').textContent, /microphone inactif ici/i);
});

test('refuser et terminer appellent les RPC correspondantes avec un identifiant confirmé', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  harness.authCallback('INITIAL_SESSION', { user: { id: harness.userId }, access_token: 'test-token' });
  await settle();
  const incoming = {
    id: 'incoming-reject', caller_id: harness.partnerId, callee_id: harness.userId,
    call_type: 'audio', status: 'ringing', created_at: new Date().toISOString()
  };
  harness.calls.set(incoming.id, incoming);
  const channel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  channel.emit('postgres_changes', { new: incoming });
  harness.clickAction('reject');
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.rpcCalls.at(-1))), {
    name: 'reject_call', parameters: { p_call_id: incoming.id }
  });
  assert.equal(harness.window.CarnetCalls.getState().state, 'ended');

  const secondIncoming = {
    ...incoming, id: 'incoming-end', status: 'ringing', created_at: new Date(Date.now() + 1).toISOString()
  };
  harness.calls.set(secondIncoming.id, secondIncoming);
  channel.emit('postgres_changes', { new: secondIncoming });
  const accepted = { ...secondIncoming, status: 'accepted' };
  harness.calls.set(accepted.id, accepted);
  channel.emit('postgres_changes', { new: accepted });
  assert.equal(harness.window.CarnetCalls.getState().state, 'connecting');
  harness.clickAction('hangup');
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.rpcCalls.at(-1))), {
    name: 'end_call', parameters: { p_call_id: accepted.id }
  });
});

test('une réponse RPC seule ne confirme pas l’acceptation sans changement serveur', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  harness.authCallback('INITIAL_SESSION', { user: { id: harness.userId }, access_token: 'test-token' });
  await settle();
  const incoming = {
    id: 'incoming-unconfirmed', caller_id: harness.partnerId, callee_id: harness.userId,
    call_type: 'audio', status: 'ringing', created_at: new Date().toISOString()
  };
  harness.calls.set(incoming.id, incoming);
  const channel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  channel.emit('postgres_changes', { new: incoming });
  harness.client.rpc = async (name, parameters) => {
    harness.rpcCalls.push({ name, parameters });
    return { data: 'accepted', error: null };
  };
  harness.clickAction('accept');
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'incoming');
});

test('un échec RPC reste explicite et ne valide pas un appel', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  harness.client.rpc = async (name, parameters) => {
    harness.rpcCalls.push({ name, parameters });
    return { data: null, error: new Error('offline') };
  };
  await harness.window.CarnetCalls.begin('audio');
  assert.equal(harness.window.CarnetCalls.getState().state, 'failed');
  assert.match(harness.document.getElementById('callStatus').textContent, /Échec pendant la RPC start_call/);
  assert.equal(harness.window.CarnetCalls.getState().callId, null);
});

test('la déconnexion désabonne les canaux Postgres et Broadcast privés', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  harness.authCallback('INITIAL_SESSION', { user: { id: harness.userId }, access_token: 'test-token' });
  await settle();
  await harness.window.CarnetCalls.begin('audio');
  await settle();
  harness.authCallback('SIGNED_OUT', null);
  await settle();
  assert.ok(harness.removedChannels.includes(`calls:${harness.userId}`));
  assert.ok(harness.removedChannels.includes(`call:${harness.callId}`));
  assert.equal(harness.window.CarnetCalls.getState().callId, null);
});

test('l’appelant crée une offre audio uniquement après la disponibilité du destinataire', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  assert.equal(harness.peerConnections.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.mediaDeviceConstraints[0])), {
    audio: {
      echoCancellation: { ideal: true },
      noiseSuppression: true,
      autoGainControl: { ideal: true },
      channelCount: { ideal: 1 }
    },
    video: false
  });
  const microphoneTrack = harness.localStreams[0].getAudioTracks()[0];
  assert.ok(microphoneTrack.getSettingsCalls >= 1);
  assert.equal(microphoneTrack.getCapabilitiesCalls, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.consoleInfos[0][1])), {
    settings: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: false,
      channelCount: 1
    },
    capabilities: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true
    },
    selectedInputIdentified: true
  });
  assert.equal(harness.peerConnections[0].addedTracks[0].track, microphoneTrack);
  assert.equal(harness.peerConnections[0].addedTracks[0].stream, harness.localStreams[0]);
  assert.equal(harness.peerConnections[0].createdOffers.length, 0);
  assert.deepEqual(harness.wakeLockRequests, []);
  await settle();
  assert.deepEqual(JSON.parse(JSON.stringify(harness.consoleInfos.find(([label]) =>
    label === 'Available microphone inputs.')[1])), {
    count: 2,
    selectedInputAvailable: true
  });

  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  assert.equal(connection.createdOffers.length, 1);
  assert.equal(connection.localDescription.type, 'offer');
  assert.equal(signalChannel.lastSent.event, 'sdp');
  assert.equal(signalChannel.lastSent.payload.type, 'offer');
  assert.equal(harness.window.CarnetCalls.getState().state, 'connecting');
});

test('des contraintes refusées réessaient avec les réglages natifs sans bloquer l’appel', async t => {
  const constraintError = Object.assign(new Error('unsupported noise processing constraint'), {
    name: 'OverconstrainedError',
    constraint: 'noiseSuppression'
  });
  const harness = createHarness({
    mediaConstraintError: constraintError,
    audioTrackSettings: { echoCancellation: false, noiseSuppression: false }
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await establishIncomingMedia(harness, 'incoming-audio-constraint-fallback');

  assert.equal(harness.mediaDeviceConstraints.length, 2);
  assert.deepEqual(JSON.parse(JSON.stringify(harness.mediaDeviceConstraints[1])), {
    audio: {
      echoCancellation: { ideal: true },
      noiseSuppression: { ideal: true },
      autoGainControl: { ideal: true },
      channelCount: { ideal: 1 }
    },
    video: false
  });
  assert.equal(harness.peerConnections.length, 1);
  assert.equal(harness.localStreams[0].getAudioTracks()[0].readyState, 'live');
  assert.equal(harness.consoleInfos[0][1].settings.noiseSuppression, false);
  assert.equal(harness.consoleWarnings[0][1].constraint, 'noiseSuppression');
});

test('les métriques WebRTC exposent concealment, pertes et jitter audio sans identifiants réseau', async t => {
  const harness = createHarness({
    audioStats: [
      {
        id: 'inbound-audio',
        type: 'inbound-rtp',
        kind: 'audio',
        timestamp: 1234,
        packetsReceived: 500,
        packetsLost: 4,
        jitter: 0.025,
        concealedSamples: 960,
        concealmentEvents: 2,
        totalSamplesDecoded: 24000,
        ssrc: 456,
        address: '192.0.2.1'
      },
      {
        id: 'outbound-audio',
        type: 'outbound-rtp',
        mediaType: 'audio',
        packetsSent: 400,
        bytesSent: 32000,
        totalSamplesSent: 24000
      },
      {
        id: 'selected-pair',
        type: 'candidate-pair',
        selected: true,
        currentRoundTripTime: 0.04,
        availableOutgoingBitrate: 64000,
        localAddress: '192.0.2.2'
      },
      {
        id: 'video',
        type: 'inbound-rtp',
        kind: 'video',
        packetsLost: 99
      },
      {
        id: 'unselected-pair',
        type: 'candidate-pair',
        state: 'succeeded',
        packetsLost: 99
      }
    ]
  });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await establishIncomingMedia(harness, 'incoming-audio-stats');

  const stats = await harness.window.CarnetCalls.getAudioStats();
  assert.equal(harness.peerConnections[0].getStatsCalls, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(stats)), [
    {
      type: 'inbound-rtp',
      timestamp: 1234,
      packetsReceived: 500,
      packetsLost: 4,
      jitter: 0.025,
      concealedSamples: 960,
      concealmentEvents: 2,
      totalSamplesDecoded: 24000
    },
    {
      type: 'outbound-rtp',
      packetsSent: 400,
      bytesSent: 32000,
      totalSamplesSent: 24000
    },
    {
      type: 'candidate-pair',
      currentRoundTripTime: 0.04,
      availableOutgoingBitrate: 64000,
      selected: true
    }
  ]);
});

test('les métriques restent facultatives pour ne pas empêcher un appel sans getStats', async t => {
  const harness = createHarness({ getStatsSupported: false });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await establishIncomingMedia(harness, 'incoming-audio-no-stats');
  assert.deepEqual(JSON.parse(JSON.stringify(await harness.window.CarnetCalls.getAudioStats())), []);
  assert.equal(harness.window.CarnetCalls.getState().state, 'connecting');
});

test('Android conserve ses contraintes audio idéales et l’appel reste possible sans suppression native', async t => {
  const androidHarness = createHarness({
    mobilePlatform: true,
    audioTrackSettings: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
      deviceId: 'mic-default'
    }
  });
  t.after(() => androidHarness.window.CarnetCalls.cleanup());
  await establishOutgoingMedia(androidHarness);
  assert.deepEqual(JSON.parse(JSON.stringify(androidHarness.mediaDeviceConstraints[0].audio)), {
    echoCancellation: { ideal: true },
    noiseSuppression: { ideal: true },
    autoGainControl: { ideal: true },
    channelCount: { ideal: 1 }
  });

  const unsupportedHarness = createHarness({
    supportsNoiseSuppression: false,
    audioTrackSettings: {
      echoCancellation: true,
      autoGainControl: true,
      channelCount: 1
    },
    audioTrackCapabilities: {
      echoCancellation: true,
      autoGainControl: true
    }
  });
  t.after(() => unsupportedHarness.window.CarnetCalls.cleanup());
  await establishIncomingMedia(unsupportedHarness, 'incoming-no-native-noise-suppression');
  assert.equal('noiseSuppression' in unsupportedHarness.mediaDeviceConstraints[0].audio, false);
  assert.equal(unsupportedHarness.peerConnections.length, 1);
  assert.equal(unsupportedHarness.localStreams[0].getAudioTracks()[0].readyState, 'live');
});

test('la configuration ICE utilise STUN et accepte des identifiants TURN fournis à durée limitée', async t => {
  const turnServer = {
    urls: 'turns:turn.example.test:443?transport=tcp',
    username: 'temporary-user',
    credential: 'temporary-credential'
  };
  const harness = createHarness({ turnServers: [turnServer] });
  t.after(() => harness.window.CarnetCalls.cleanup());
  await establishOutgoingMedia(harness);
  const iceServers = harness.peerConnections[0].configuration.iceServers;
  assert.equal(iceServers[0].urls, 'stun:stun.l.google.com:19302');
  assert.deepEqual(JSON.parse(JSON.stringify(iceServers[1])), turnServer);
  assert.equal(harness.consoleErrors.flat().join(' ').includes(turnServer.credential), false);
});

test('le destinataire répond à l’offre et met en attente les candidats ICE reçus avant le SDP', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishIncomingMedia(harness);
  const candidateBeforeSdp = {
    candidate: 'candidate:early',
    sdpMid: '0',
    sdpMLineIndex: 0
  };
  emitSignal(signalChannel, 'ice', row.id, harness.partnerId, { candidate: candidateBeforeSdp });
  await settle();
  assert.equal(harness.peerConnections[0].addedCandidates.length, 0);

  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'offer',
    description: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  const connection = harness.peerConnections[0];
  assert.deepEqual(connection.addedCandidates, [candidateBeforeSdp]);
  assert.equal(connection.createdAnswers, 1);
  assert.equal(connection.localDescription.type, 'answer');
  assert.equal(signalChannel.lastSent.event, 'sdp');
  assert.equal(signalChannel.lastSent.payload.type, 'answer');
});

test('la réponse SDP et les candidats ICE ne sont acceptés que pour le bon appel et le partenaire', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  emitSignal(signalChannel, 'ice', 'other-call', harness.partnerId, {
    candidate: { candidate: 'candidate:wrong-call' }
  });
  emitSignal(signalChannel, 'sdp', row.id, 'stranger', {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  assert.equal(connection.addedCandidates.length, 0);
  assert.equal(connection.remoteDescription, null);

  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  const candidateAfterSdp = { candidate: 'candidate:valid', sdpMid: '0', sdpMLineIndex: 0 };
  emitSignal(signalChannel, 'ice', row.id, harness.partnerId, { candidate: candidateAfterSdp });
  await settle();
  assert.equal(connection.remoteDescription.type, 'answer');
  assert.deepEqual(connection.addedCandidates, [candidateAfterSdp]);
});

test('le flux audio distant est lu et la durée ne démarre qu’après une connexion WebRTC réelle', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'connecting');
  const remoteTrack = createTrack('audio');
  const { stream } = connection.connect(remoteTrack);
  await settle();
  assert.equal(harness.document.getElementById('callRemoteAudio').srcObject.getAudioTracks()[0], remoteTrack);
  assert.equal(harness.document.getElementById('callRemoteAudio').playCount, 1);
  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
  assert.equal(harness.document.getElementById('callDuration').hidden, false);
});

test('onglet masqué, fermeture de l’écran et retour conservent WebRTC et réacquièrent le Wake Lock', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, connection } = await connectOutgoingMedia(harness);
  const localTrack = harness.localStreams[0].getAudioTracks()[0];
  assert.deepEqual(harness.wakeLockRequests, ['screen']);
  assert.equal(harness.wakeLockSentinels[0].released, false);

  await harness.window.CarnetCalls.close();
  harness.setVisibility('hidden');
  harness.dispatchWindowEvent('pagehide');
  assert.equal(harness.peerConnections[0].closed, false);
  assert.equal(localTrack.readyState, 'live');
  assert.equal(harness.document.getElementById('callRemoteAudio').srcObject.getAudioTracks()[0].readyState, 'live');
  assert.equal(harness.wakeLockSentinels[0].released, true);
  assert.equal(harness.removedChannels.includes(`call:${row.id}`), false);

  harness.setVisibility('visible');
  harness.dispatchWindowEvent('pageshow');
  await settle();
  assert.deepEqual(harness.wakeLockRequests, ['screen', 'screen']);
  assert.equal(harness.wakeLockSentinels[1].released, false);
  await harness.wakeLockSentinels[1].release();
  assert.equal(harness.document.getElementById('callWakeLockStatus').hidden, false);
  harness.setVisibility('visible');
  await settle();
  assert.equal(harness.wakeLockRequests.length, 3);

  connection.setIceState('disconnected');
  await settle();
  assert.equal(harness.wakeLockSentinels[2].released, true);
  assert.equal(localTrack.readyState, 'live');
  connection.connect();
  await settle();
  assert.equal(harness.wakeLockRequests.length, 4);

  harness.clickAction('hangup');
  await settle();
  assert.equal(connection.closed, true);
  assert.equal(localTrack.readyState, 'ended');
  assert.equal(harness.wakeLockSentinels[3].released, true);
  assert.equal(harness.document.getElementById('callWakeLockStatus').hidden, true);
});

test('une indisponibilité ou un refus du Wake Lock est signalé sans interrompre l’appel', async t => {
  for (const options of [
    { wakeLockSupported: false },
    { wakeLockError: Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }) }
  ]) {
    const harness = createHarness(options);
    try {
      await connectOutgoingMedia(harness);
      assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
      assert.equal(harness.peerConnections[0].closed, false);
      assert.equal(harness.document.getElementById('callWakeLockStatus').hidden, false);
      assert.match(harness.document.getElementById('callWakeLockStatus').textContent, /écran (?:allumé|peut s’éteindre)/i);
    } finally {
      await harness.window.CarnetCalls.cleanup();
    }
  }
});

test('la commande microphone coupe et réactive effectivement la piste locale', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  harness.peerConnections[0].connect();
  const track = harness.localStreams[0].getAudioTracks()[0];

  harness.clickAction('toggle-microphone');
  assert.equal(track.enabled, false);
  assert.equal(harness.document.getElementById('callMicrophone').attributes['aria-pressed'], 'true');
  assert.equal(harness.microphoneLabel.textContent, 'Micro coupé');
  harness.clickAction('toggle-microphone');
  assert.equal(track.enabled, true);
  assert.equal(harness.document.getElementById('callMicrophone').attributes['aria-pressed'], 'false');
  assert.equal(harness.microphoneLabel.textContent, 'Micro actif');
});

test('un refus de permission microphone échoue explicitement et termine l’appel côté serveur', async t => {
  const permissionError = Object.assign(new Error('permission denied'), { name: 'NotAllowedError' });
  const harness = createHarness({ mediaPermissionError: permissionError });
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row } = await establishIncomingMedia(harness, 'incoming-permission-denied');
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'failed');
  assert.match(harness.document.getElementById('callStatus').textContent, /accès au microphone a été refusé/i);
  assert.ok(harness.rpcCalls.some(call => call.name === 'end_call' && call.parameters.p_call_id === row.id));
});

test('un échec audio pendant un appel connecté libère immédiatement le Wake Lock', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  await connectOutgoingMedia(harness);
  const localTrack = harness.localStreams[0].getAudioTracks()[0];
  assert.equal(harness.wakeLockSentinels[0].released, false);

  localTrack.onended();
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'failed');
  assert.equal(harness.peerConnections[0].closed, true);
  assert.equal(localTrack.readyState, 'ended');
  assert.equal(harness.wakeLockSentinels[0].released, true);
  assert.equal(harness.document.getElementById('callWakeLockStatus').hidden, true);
});

test('une description vidéo reçue ne lance jamais une négociation média vidéo', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishIncomingMedia(harness, 'incoming-video-description');
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'offer',
    description: { type: 'offer', sdp: 'v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n' }
  });
  await settle();
  assert.equal(harness.peerConnections[0].createdAnswers, 0);
  assert.equal(harness.window.CarnetCalls.getState().state, 'failed');
  assert.ok(harness.rpcCalls.some(call => call.name === 'end_call' && call.parameters.p_call_id === row.id));
});

test('raccrocher ferme la connexion et libère les pistes et le lecteur audio', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  harness.peerConnections[0].connect();
  harness.clickAction('hangup');
  await settle();
  assert.equal(harness.peerConnections[0].closed, true);
  assert.equal(harness.peerConnections[0].closeCalls, 1);
  assert.equal(harness.localStreams[0].getAudioTracks()[0].readyState, 'ended');
  assert.equal(harness.localStreams[0].getAudioTracks()[0].stopCount, 1);
  assert.equal(harness.wakeLockSentinels[0].released, true);
  assert.equal(harness.document.getElementById('callRemoteAudio').srcObject, null);
  assert.ok(harness.rpcCalls.some(call => call.name === 'end_call' && call.parameters.p_call_id === row.id));
  assert.equal(harness.window.CarnetCalls.getState().state, 'ended');
});

test('une ancienne ligne Realtime ringing reçue en double ne réouvre pas un appel terminé', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row } = await connectOutgoingMedia(harness);
  harness.clickAction('hangup');
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'ended');
  const channel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  const staleRingingRow = { ...row, status: 'ringing' };

  channel.emit('postgres_changes', { new: staleRingingRow });
  channel.emit('postgres_changes', { new: staleRingingRow });
  await settle();

  assert.equal(harness.window.CarnetCalls.getState().state, 'ended');
  assert.equal(harness.window.CarnetCalls.getState().callId, null);
  assert.equal(harness.peerConnections.length, 1);
  assert.equal(harness.peerConnections[0].closed, true);
});

test('raccrocher un appel vidéo libère les pistes vidéo locales et distantes', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness, 'video');
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\\r\\nm=audio 9 UDP/TLS/RTP/SAVPF 111\\r\\nm=video 9 UDP/TLS/RTP/SAVPF 96\\r\\n' }
  });
  await settle();
  const remoteTracks = [createTrack('audio'), createTrack('video')];
  harness.peerConnections[0].connect(remoteTracks);
  await settle();
  const localVideoTrack = harness.localStreams[0].getVideoTracks()[0];

  harness.clickAction('hangup');
  await settle();

  assert.equal(localVideoTrack.readyState, 'ended');
  assert.equal(localVideoTrack.stopCount, 1);
  assert.ok(remoteTracks.every(track => track.onended === null && track.onunmute === null));
  assert.equal(harness.document.getElementById('callLocalVideo').srcObject, null);
  assert.equal(harness.document.getElementById('callRemoteVideo').srcObject, null);
  assert.equal(harness.peerConnections[0].closed, true);
});

test('une déconnexion ICE déclenche un redémarrage borné et le nettoyage ne laisse aucune connexion', async t => {
  const harness = createHarness({ shortIceTimers: true });
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  connection.connect();
  connection.setIceState('disconnected');
  await new Promise(resolve => setTimeout(resolve, 15));
  assert.equal(connection.restartIceCalls, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(connection.createdOffers.at(-1))), { iceRestart: true });
  assert.equal(harness.wakeLockSentinels[0].released, true);

  await harness.window.CarnetCalls.cleanup();
  assert.equal(connection.closed, true);
  assert.equal(harness.localStreams[0].getAudioTracks()[0].readyState, 'ended');
  assert.equal(harness.document.getElementById('callRemoteAudio').srcObject, null);
  assert.ok(harness.removedChannels.includes(`call:${row.id}`));
  assert.equal(connection.onicecandidate, null);
  assert.equal(connection.ontrack, null);
});

test('les notifications entrant, accepté et terminé sont émises sans doublon', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const session = { user: { id: harness.userId }, access_token: 'test-token' };
  harness.authCallback('INITIAL_SESSION', session);
  await settle();

  const incoming = {
    id: 'incoming-notifications',
    caller_id: harness.partnerId,
    callee_id: harness.userId,
    call_type: 'audio',
    status: 'ringing',
    created_at: new Date().toISOString()
  };
  harness.calls.set(incoming.id, incoming);
  const callsChannel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  callsChannel.emit('postgres_changes', { new: incoming });
  callsChannel.emit('postgres_changes', { new: incoming });
  assert.equal(harness.callActions.filter(action => action.action === 'incoming').length, 1);

  incoming.status = 'accepted';
  harness.calls.set(incoming.id, incoming);
  callsChannel.emit('postgres_changes', { new: incoming });
  await settle();
  harness.clickAction('hangup');
  await settle();

  const acceptedActions = harness.callActions.filter(action =>
    action.callId === incoming.id && action.action === 'accepted');
  assert.equal(acceptedActions.length, 1);
  const terminalActions = harness.callActions.filter(action =>
    action.callId === incoming.id && ['ended', 'cancelled', 'rejected', 'missed', 'failed'].includes(action.action));
  assert.equal(terminalActions.length, 1);
});

test('l’événement accepté est notifié une fois côté appelant', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  await harness.window.CarnetCalls.begin('audio');
  await settle();
  const row = harness.calls.get(harness.callId);
  row.status = 'accepted';
  const callsChannel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  callsChannel.emit('postgres_changes', { new: row });
  callsChannel.emit('postgres_changes', { new: row });
  await settle();
  const acceptedActions = harness.callActions.filter(action =>
    action.callId === row.id && action.action === 'accepted');
  assert.equal(acceptedActions.length, 1);
});

test('une piste distante terminée reste récupérable sans échec immédiat', async t => {
  const harness = createHarness({ shortIceTimers: true });
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  const remote = connection.connect();
  remote.track.onended?.();
  await settle();
  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
  assert.notEqual(harness.document.getElementById('callStatus').textContent, 'L’appel a échoué');
});

test('le retour réseau déclenche une reprise WebRTC côté appelant', async t => {
  const harness = createHarness({ shortIceTimers: true });
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  const connection = harness.peerConnections[0];
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  connection.connect();
  connection.setIceState('disconnected');
  harness.windowListeners.get('online')?.forEach(callback => callback());
  await settle();
  assert.equal(connection.restartIceCalls, 1);
  assert.match(harness.document.getElementById('callStatus').textContent, /réseau rétabli|connexion/i);
});

test('une déconnexion ICE temporaire côté destinataire ne raccroche pas et attend la reprise', async t => {
  const harness = createHarness({ shortIceTimers: true });
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishIncomingMedia(harness, 'incoming-ice-disconnect');
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'offer',
    description: { type: 'offer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  const connection = harness.peerConnections[0];
  connection.connect();
  connection.setIceState('disconnected');
  await new Promise(resolve => setTimeout(resolve, 20));

  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
  assert.equal(connection.closed, false);
  assert.equal(harness.localStreams[0].getAudioTracks()[0].readyState, 'live');
  assert.equal(harness.rpcCalls.some(call => call.name === 'end_call'), false);

  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'offer',
    description: { type: 'offer', sdp: 'v=0\r\na=ice-ufrag:restart\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  connection.connect();
  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');
  assert.equal(connection.closed, false);
});

test('réduire puis restaurer l’écran conserve la connexion audio active', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  const { row, signalChannel } = await establishOutgoingMedia(harness);
  emitSignal(signalChannel, 'ready', row.id, harness.partnerId);
  await settle();
  emitSignal(signalChannel, 'sdp', row.id, harness.partnerId, {
    type: 'answer',
    description: { type: 'answer', sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n' }
  });
  await settle();
  harness.peerConnections[0].connect();

  const minimize = harness.document.getElementById('callMinimizeButton');
  minimize.dispatch('click');
  assert.equal(harness.document.getElementById('callScreen').hidden, true);
  assert.equal(harness.document.getElementById('callMini').hidden, false);
  assert.equal(harness.peerConnections[0].closed, false);
  assert.equal(harness.localStreams[0].getAudioTracks()[0].readyState, 'live');

  const restore = harness.document.getElementById('callMiniRestore');
  restore.dispatch('click');
  assert.equal(harness.document.getElementById('callScreen').hidden, false);
  assert.equal(harness.document.getElementById('callMini').hidden, true);
  assert.equal(harness.peerConnections[0].closed, false);
  assert.equal(harness.window.CarnetCalls.getState().state, 'in-progress');

  await harness.window.CarnetCalls.close();
  assert.equal(harness.document.getElementById('callScreen').hidden, true);
  assert.equal(harness.document.getElementById('callMini').hidden, false);
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal(harness.document.getElementById('callMiniDuration').textContent, '00:01');
  assert.equal(harness.peerConnections[0].closed, false);
});

test('l’écran affiche la photo et le nom du partenaire, jamais ceux du propriétaire', async t => {
  const harness = createHarness();
  t.after(() => harness.window.CarnetCalls.cleanup());
  harness.authCallback('INITIAL_SESSION', {
    user: { id: harness.userId },
    access_token: 'test-token'
  });
  await settle();
  const row = {
    id: 'incoming-profile',
    caller_id: harness.partnerId,
    callee_id: harness.userId,
    call_type: 'audio',
    status: 'ringing',
    created_at: new Date().toISOString()
  };
  harness.calls.set(row.id, row);
  const callsChannel = harness.channels.find(item => item.name === `calls:${harness.userId}`);
  callsChannel.emit('postgres_changes', { new: row });
  await settle();

  assert.equal(harness.document.getElementById('callPartnerName').textContent, 'Camille');
  assert.equal(harness.document.getElementById('callPartnerPhoto').src, 'partner-photo.jpg');
  assert.equal(harness.document.getElementById('callMiniName').textContent, 'Camille');
  assert.equal(harness.document.getElementById('callMiniPhoto').src, 'partner-photo.jpg');
});
