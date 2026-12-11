(() => {
  'use strict';

  const PREFIX = 'carnet_sounds_v1';
  const CATEGORIES = ['incomingCall', 'callAmbience', 'messages', 'voice', 'media', 'confirmation', 'endCall'];
  const LIMITS = Object.freeze({
    incomingCall: [15, 30],
    callAmbience: [15, 30],
    messages: [2, 4],
    voice: [2, 4],
    media: [2, 4],
    confirmation: [0.5, 2],
    endCall: [0.5, 3]
  });
  const DEFAULTS = Object.freeze({
    enabled: true,
    volume: 0.7,
    ambience: 'romantic',
    selections: Object.freeze({
      incomingCall: 'builtin-romance',
      callAmbience: 'none',
      messages: 'preset:discrete:message',
      voice: 'preset:discrete:voice',
      media: 'preset:discrete:message',
      confirmation: 'preset:classic:confirmation',
      endCall: 'preset:classic:end'
    }),
    callAmbienceEnabled: false,
    callAmbienceVolume: 0.35,
    incomingCallVolume: 0.7
  });
  function createRingtoneNotes(frequencies, phraseInterval) {
    const notes = [];
    for (let phrase = 0; phrase < 9; phrase += 1) {
      frequencies.forEach((frequency, index) => {
        notes.push({ frequency, delay: phrase * phraseInterval + index * 0.18 });
      });
    }
    return notes;
  }

  const DEFAULT_RINGTONES = Object.freeze([
    Object.freeze({ id: 'builtin-romance', name: 'Romance', nameKey: 'sound.ringtoneRomance', duration: 21, notes: createRingtoneNotes([523.25, 659.25, 783.99, 659.25], 2.5) }),
    Object.freeze({ id: 'builtin-heartbeat', name: 'Heartbeat', nameKey: 'sound.ringtoneHeartbeat', duration: 21, notes: createRingtoneNotes([392, 392, 523.25, 659.25], 2.5) }),
    Object.freeze({ id: 'builtin-bell', name: 'Classic Bell', nameKey: 'sound.ringtoneBell', duration: 20, notes: createRingtoneNotes([659.25, 880, 659.25], 2.4) }),
    Object.freeze({ id: 'builtin-soft', name: 'Soft Chime', nameKey: 'sound.ringtoneSoft', duration: 20, notes: createRingtoneNotes([587.33, 698.46, 783.99], 2.4) })
  ]);

  let preferences = null;
  let scopeGeneration = null;
  let userId = null;
  let activeRing = null;
  let ringTimer = null;
  let previewAudio = null;
  let previewTimer = null;
  let previewObjectUrl = null;
  const tonePlaybacks = { ring: null, preview: null };
  let ringAudio = null;
  let ringObjectUrl = null;
  let ambienceAudio = null;
  let ambienceObjectUrl = null;
  let clipDatabase = null;
  let clipDatabaseGeneration = null;
  let editorCategory = null;
  let editorSource = null;
  let editorDecoded = null;
  let editorDecodeFailed = false;

  function t(key, values = {}) {
    let message = window.I18n?.t?.(key) || key;
    Object.entries(values).forEach(([name, value]) => {
      message = message.replaceAll(`{${name}}`, String(value));
    });
    return message;
  }

  function ringtoneName(ringtone) {
    return t(ringtone.nameKey);
  }

  function getContext() {
    const context = window.LocalDataScope?.getContext?.();
    return context?.kind === 'account' ? context : null;
  }

  function getStorageKey(context = getContext()) {
    return `${PREFIX}:${context?.userId || 'guest'}`;
  }

  function getDefaultPreferences() {
    return {
      enabled: DEFAULTS.enabled,
      volume: DEFAULTS.volume,
      ambience: DEFAULTS.ambience,
      selections: { ...DEFAULTS.selections },
      callAmbienceEnabled: DEFAULTS.callAmbienceEnabled,
      callAmbienceVolume: DEFAULTS.callAmbienceVolume,
      incomingCallVolume: DEFAULTS.incomingCallVolume
    };
  }

  function sanitizePreferences(value) {
    const next = getDefaultPreferences();
    if (!value || typeof value !== 'object' || Array.isArray(value)) return next;
    if (typeof value.enabled === 'boolean') next.enabled = value.enabled;
    if (Number.isFinite(Number(value.volume))) next.volume = Math.max(0, Math.min(1, Number(value.volume)));
    if (typeof value.callAmbienceEnabled === 'boolean') next.callAmbienceEnabled = value.callAmbienceEnabled;
    if (Number.isFinite(Number(value.callAmbienceVolume))) next.callAmbienceVolume = Math.max(0, Math.min(1, Number(value.callAmbienceVolume)));
    if (Number.isFinite(Number(value.incomingCallVolume))) next.incomingCallVolume = Math.max(0, Math.min(1, Number(value.incomingCallVolume)));
    if (['romantic', 'discrete', 'classic'].includes(value.ambience)) next.ambience = value.ambience;
    if (value.selections && typeof value.selections === 'object') {
      CATEGORIES.forEach(category => {
        if (typeof value.selections[category] === 'string') next.selections[category] = value.selections[category];
      });
    }
    return next;
  }

  function loadPreferences() {
    const context = getContext();
    if (!context) {
      preferences = getDefaultPreferences();
      userId = null;
      scopeGeneration = null;
      stopAll();
      return preferences;
    }
    if (scopeGeneration === context.generation && userId === context.userId) return preferences;
    scopeGeneration = context.generation;
    userId = context.userId;
    stopAll();
    try {
      preferences = sanitizePreferences(JSON.parse(window.localStorage.getItem(getStorageKey(context)) || 'null'));
    } catch {
      preferences = getDefaultPreferences();
    }
    return preferences;
  }

  function persistPreferences() {
    const context = getContext();
    if (!context) return false;
    try {
      window.localStorage.setItem(getStorageKey(context), JSON.stringify(preferences));
      renderControls();
      return true;
    } catch (error) {
      console.error('Unable to persist sound preferences.', error);
      return false;
    }
  }

  function stopTone(target) {
    const playback = tonePlaybacks[target];
    if (!playback) return;
    tonePlaybacks[target] = null;
    if (playback.timer !== null) window.clearTimeout(playback.timer);
    playback.oscillators.forEach(oscillator => {
      try {
        oscillator.stop();
      } catch {
        // An oscillator may already have stopped naturally.
      }
    });
    void playback.context.close().catch(() => {});
  }

  function playTone(notes, duration = 0.12, volume = preferences?.volume, target = null) {
    if (!preferences?.enabled) return Promise.resolve(false);
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return Promise.reject(new Error(t('sound.synthesisUnsupported')));
    if (target) stopTone(target);
    const context = new AudioContext();
    const playback = target ? { context, oscillators: [], timer: null } : null;
    if (playback) tonePlaybacks[target] = playback;
    const resumed = context.resume ? context.resume().catch(() => {}) : Promise.resolve();
    return resumed.then(() => {
      if (playback && tonePlaybacks[target] !== playback) return false;
      const now = context.currentTime;
      notes.forEach((note, index) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const start = now + (note.delay || index * 0.12);
        oscillator.type = note.type || 'sine';
        oscillator.frequency.setValueAtTime(note.frequency, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.18 * Math.max(0, Math.min(1, Number(volume) || 0))), start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + duration + 0.03);
        playback?.oscillators.push(oscillator);
      });
      const lastNoteDelay = Math.max(0, ...notes.map((note, index) => note.delay ?? index * 0.12));
      const timer = window.setTimeout(() => {
        if (playback && tonePlaybacks[target] === playback) tonePlaybacks[target] = null;
        if (playback) playback.timer = null;
        context.close().catch?.(() => {});
      }, (lastNoteDelay + duration + 1) * 1000);
      if (playback) playback.timer = timer;
      return true;
    });
  }

  function ambientPreset(selection) {
    const ambience = selection?.split(':')[1] || preferences.ambience;
    if (ambience === 'romantic') {
      return [
        { frequency: 523.25 }, { frequency: 659.25, delay: 0.12 },
        { frequency: 783.99, delay: 0.24 }, { frequency: 659.25, delay: 0.36 }
      ];
    }
    if (ambience === 'discrete') {
      return [{ frequency: 587.33 }, { frequency: 659.25, delay: 0.08 }];
    }
    return [{ frequency: 440 }, { frequency: 880, delay: 0.14 }];
  }

  function stopPreview() {
    stopTone('preview');
    if (previewTimer !== null) window.clearTimeout(previewTimer);
    previewTimer = null;
    if (previewAudio) {
      previewAudio.pause();
      previewAudio.src = '';
      previewAudio.load?.();
    }
    previewAudio = null;
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    previewObjectUrl = null;
  }

  function stopIncomingRing() {
    stopTone('ring');
    if (ringTimer !== null) window.clearInterval(ringTimer);
    ringTimer = null;
    activeRing = null;
    if (ringAudio) {
      ringAudio.pause();
      ringAudio.src = '';
      ringAudio.load?.();
      ringAudio = null;
    }
    if (ringObjectUrl) URL.revokeObjectURL(ringObjectUrl);
    ringObjectUrl = null;
  }

  function stopAmbience() {
    if (ambienceAudio) {
      ambienceAudio.pause();
      ambienceAudio.src = '';
      ambienceAudio.load?.();
      ambienceAudio = null;
    }
    if (ambienceObjectUrl) URL.revokeObjectURL(ambienceObjectUrl);
    ambienceObjectUrl = null;
  }

  function stopRing() {
    stopIncomingRing();
  }

  function stopAll() {
    stopRing();
    stopAmbience();
    stopPreview();
  }

  async function openClipDatabase() {
    const context = getContext();
    if (!context) throw new Error(t('sound.accountUnavailable'));
    if (clipDatabase && clipDatabaseGeneration === context.generation) return clipDatabase;
    if (clipDatabase) clipDatabase.close();
    const name = `carnet-sound-clips-v1-${encodeURIComponent(context.userId)}`;
    clipDatabase = await new Promise((resolve, reject) => {
      const request = window.indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains('clips')) {
          request.result.createObjectStore('clips', { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error(t('sound.storageOpenFailed')));
    });
    clipDatabaseGeneration = context.generation;
    return clipDatabase;
  }

  async function getClip(id) {
    if (!id?.startsWith('clip:')) return null;
    const db = await openClipDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('clips', 'readonly');
      const request = transaction.objectStore('clips').get(id.slice(5));
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async function getLibraryTracks() {
    const context = getContext();
    if (!context || !window.indexedDB) return [];
    const name = `carnet-media-db-v1-${encodeURIComponent(context.userId)}`;
    return new Promise(resolve => {
      const request = window.indexedDB.open(name);
      request.onerror = () => resolve([]);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('audios')) {
          db.close();
          resolve([]);
          return;
        }
        const transaction = db.transaction('audios', 'readonly');
        const getAll = transaction.objectStore('audios').getAll();
        getAll.onsuccess = () => {
          const tracks = (getAll.result || []).map(track => ({
            id: `library:${track.id}`,
            name: track.name || t('sound.defaultTrackName'),
            type: track.type || 'audio/*',
            file: track.file
          }));
          db.close();
          resolve(tracks);
        };
        getAll.onerror = () => {
          db.close();
          resolve([]);
        };
      };
    });
  }

  async function resolveSelection(selection) {
    if (!selection) return null;
    if (selection.startsWith('builtin-')) {
      const ringtone = DEFAULT_RINGTONES.find(item => item.id === selection);
      return ringtone ? {
        builtIn: true,
        name: ringtoneName(ringtone),
        duration: ringtone.duration,
        notes: ringtone.notes
      } : null;
    }
    if (selection.startsWith('clip:')) {
      const clip = await getClip(selection);
      if (!clip?.blob) return null;
      return { name: clip.name, blob: clip.blob };
    }
    if (selection.startsWith('library:')) {
      const tracks = await getLibraryTracks();
      const track = tracks.find(item => item.id === selection);
      if (!track?.file) return null;
      return { name: track.name, blob: track.file };
    }
    return null;
  }

  async function playSelection(selection, options = {}) {
    if (!preferences?.enabled) return false;
    const resolved = await resolveSelection(selection);
    if (resolved?.builtIn) {
      const volume = options.volume ?? (options.target === 'ring'
        ? preferences.incomingCallVolume : preferences.volume);
      await playTone(resolved.notes, options.noteDuration ?? 0.36, volume, options.target);
      return true;
    }
    if (resolved?.blob) {
      const target = options.target === 'ring' ? 'ring'
        : options.target === 'ambience' ? 'ambience' : 'preview';
      if (target === 'ring') {
        stopIncomingRing();
        ringObjectUrl = URL.createObjectURL(resolved.blob);
        ringAudio = new window.Audio(ringObjectUrl);
        ringAudio.volume = preferences.incomingCallVolume;
        ringAudio.loop = true;
      } else if (target === 'ambience') {
        stopAmbience();
        ambienceObjectUrl = URL.createObjectURL(resolved.blob);
        ambienceAudio = new window.Audio(ambienceObjectUrl);
        ambienceAudio.volume = preferences.callAmbienceVolume;
        ambienceAudio.loop = true;
      } else {
        stopPreview();
        previewObjectUrl = URL.createObjectURL(resolved.blob);
        previewAudio = new window.Audio(previewObjectUrl);
        previewAudio.volume = options.volume ?? preferences.volume;
        previewAudio.loop = !!options.loop;
        if (!previewAudio.loop) previewAudio.addEventListener('ended', stopPreview, { once: true });
      }
      const audio = target === 'ring' ? ringAudio : target === 'ambience' ? ambienceAudio : previewAudio;
      const promise = audio.play();
      if (options.duration) {
        const stop = target === 'ring' ? stopIncomingRing
          : target === 'ambience' ? stopAmbience : stopPreview;
        if (target === 'preview') {
          if (previewTimer !== null) window.clearTimeout(previewTimer);
          previewTimer = window.setTimeout(stop, options.duration * 1000);
        } else {
          window.setTimeout(stop, options.duration * 1000);
        }
      }
      try {
        await promise;
      } catch (error) {
        if (target === 'preview') stopPreview();
        throw error;
      }
      return true;
    }
    await playTone(ambientPreset(selection), options.duration ? Math.min(options.duration, 0.45) : 0.12);
    return true;
  }

  async function play(category, options = {}) {
    loadPreferences();
    if (!preferences.enabled) return false;
    if (category === 'incomingCall') {
      stopIncomingRing();
      activeRing = preferences.selections.incomingCall;
      if (activeRing.startsWith('builtin-')) {
        const ringtone = DEFAULT_RINGTONES.find(item => item.id === activeRing);
        if (ringtone) {
          const started = await playTone(ringtone.notes, 0.36, preferences.incomingCallVolume, 'ring');
          if (started && activeRing === ringtone.id) {
            ringTimer = window.setInterval(() => {
              if (activeRing === ringtone.id) void playTone(ringtone.notes, 0.36, preferences.incomingCallVolume, 'ring').catch(() => {});
            }, ringtone.duration * 1000);
          }
        }
      } else if (activeRing.startsWith('preset:')) {
        const preset = activeRing;
        const started = await playTone(ambientPreset(preset), 0.45, preferences.incomingCallVolume, 'ring');
        if (started && activeRing === preset) {
          ringTimer = window.setInterval(() => {
            if (activeRing === preset) void playTone(ambientPreset(preset), 0.45, preferences.incomingCallVolume, 'ring').catch(() => {});
          }, 800);
        }
      } else {
        await playSelection(activeRing, { loop: true, target: 'ring' });
      }
      return true;
    }
    if (category === 'callAmbience') {
      if (!preferences.callAmbienceEnabled || preferences.selections.callAmbience === 'none') return false;
      stopAmbience();
      await playSelection(preferences.selections.callAmbience, { loop: true, target: 'ambience' });
      return true;
    }
    const selection = preferences.selections[category] || preferences.selections.messages;
    return playSelection(selection, options);
  }

  function stopForCallAction(action) {
    if (['accepted', 'rejected', 'cancelled', 'missed', 'ended', 'failed', 'hangup'].includes(action)) {
      activeRing = null;
      stopRing();
    }
  }

  function handleCallAction(event) {
    const action = event.detail?.action;
    if (action === 'incoming') void play('incomingCall');
    else if (action === 'accepted') {
      stopForCallAction(action);
      void play('confirmation');
    } else if (['rejected', 'cancelled', 'missed', 'ended', 'failed'].includes(action)) {
      stopForCallAction(action);
      stopAmbience();
      void play(action === 'missed' ? 'endCall' : 'endCall');
    }
  }

  function handleCallState(event) {
    const nextState = event.detail?.state;
    if (nextState === 'in-progress') {
      stopIncomingRing();
      void play('callAmbience');
    } else if (['ended', 'failed'].includes(nextState)) {
      stopIncomingRing();
      stopAmbience();
    } else if (nextState === 'incoming') {
      stopAmbience();
    }
  }

  function renderControls() {
    loadPreferences();
    const enabled = document.getElementById('soundSystemEnabled');
    const volume = document.getElementById('soundSystemVolume');
    const ambience = document.getElementById('soundSystemAmbience');
    const incomingVolume = document.getElementById('incomingCallVolume');
    const callAmbienceEnabled = document.getElementById('callAmbienceEnabled');
    const callAmbienceVolume = document.getElementById('callAmbienceVolume');
    if (enabled) enabled.checked = preferences.enabled;
    if (volume) volume.value = String(Math.round(preferences.volume * 100));
    if (ambience) ambience.value = preferences.ambience;
    if (incomingVolume) incomingVolume.value = String(Math.round(preferences.incomingCallVolume * 100));
    if (callAmbienceEnabled) callAmbienceEnabled.checked = preferences.callAmbienceEnabled;
    if (callAmbienceVolume) callAmbienceVolume.value = String(Math.round(preferences.callAmbienceVolume * 100));
    CATEGORIES.forEach(category => {
      const select = document.getElementById(`soundSelect-${category}`);
      if (select) select.value = preferences.selections[category];
    });
    const current = document.getElementById('ringtoneCurrent');
    const trimButton = document.getElementById('ringtoneTrim');
    if (current) {
      const selection = preferences.selections.incomingCall;
      const builtin = DEFAULT_RINGTONES.find(ringtone => ringtone.id === selection);
      if (trimButton) trimButton.disabled = !selection.startsWith('clip:') && !selection.startsWith('library:');
      current.textContent = builtin ? t('sound.ringtoneSelected', { name: ringtoneName(builtin) }) : selection === 'none'
        ? t('sound.noRingtoneSelected')
        : selection.startsWith('clip:')
          ? t('sound.customRingtoneSelected')
          : selection.startsWith('library:')
            ? t('sound.legacyLibraryRingtone')
            : t('sound.noRingtoneSelected');
    }
  }

  async function getSavedClips() {
    const db = await openClipDatabase();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('clips', 'readonly');
      const request = transaction.objectStore('clips').getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error(t('sound.clipReadFailed')));
    });
  }

  async function populateLibrarySelects() {
    const tracks = await getLibraryTracks();
    let clips = [];
    try {
      clips = await getSavedClips();
    } catch {
      clips = [];
    }
    document.querySelectorAll('[data-sound-category]').forEach(select => {
      const category = select.dataset.soundCategory;
      if (!CATEGORIES.includes(category)) return;
      const previous = preferences?.selections?.[category];
      const options = [category === 'callAmbience'
        ? `<option value="none">${escapeHtml(t('sound.optionDisabled'))}</option>`
        : `<option value="${DEFAULTS.selections[category]}">${escapeHtml(t('sound.optionBuiltin'))}</option>`]
        .concat(tracks.map(track => `<option value="${track.id}">${escapeHtml(track.name)}</option>`))
        .concat(clips.filter(clip => clip.category === category).map(clip =>
          `<option value="clip:${clip.id}">${escapeHtml(clip.name)}</option>`));
      select.innerHTML = options.join('');
      if (previous && [...select.options].some(option => option.value === previous)) select.value = previous;
    });
    await renderRingtoneLibrary();
  }

  async function renderRingtoneLibrary() {
    const defaultList = document.getElementById('ringtoneDefaultList');
    const customList = document.getElementById('ringtoneCustomList');
    const customGroup = document.getElementById('ringtoneCustomGroup');
    if (defaultList) {
      defaultList.innerHTML = '';
      DEFAULT_RINGTONES.forEach(ringtone => {
        const row = document.createElement('div');
        row.className = 'ringtone-choice-row';
        const chooseButton = document.createElement('button');
        chooseButton.type = 'button';
        chooseButton.dataset.ringtoneId = ringtone.id;
        chooseButton.className = 'ringtone-choice';
        chooseButton.textContent = ringtoneName(ringtone);
        chooseButton.setAttribute('aria-pressed', String(preferences.selections.incomingCall === ringtone.id));
        chooseButton.addEventListener('click', () => {
          stopPreview();
          preferences.selections.incomingCall = ringtone.id;
          persistPreferences();
          void renderRingtoneLibrary();
        });
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'ringtone-choice-preview';
        previewButton.textContent = t('sound.preview');
        previewButton.setAttribute('aria-label', `${t('sound.preview')}: ${ringtoneName(ringtone)}`);
        previewButton.addEventListener('click', () => {
          void playSelection(ringtone.id, { volume: preferences.incomingCallVolume, target: 'preview' })
            .catch(error => window.showToast?.(error.message || t('sound.previewFailed')));
        });
        row.append(chooseButton, previewButton);
        defaultList.appendChild(row);
      });
    }
    if (customList) {
      customList.innerHTML = '';
      let clips = [];
      try {
        clips = await getSavedClips();
      } catch {
        clips = [];
      }
      const items = clips.filter(clip => clip.category === 'incomingCall').map(clip => ({
          id: `clip:${clip.id}`,
          name: clip.name
        }));
      if (customGroup) customGroup.hidden = !items.length;
      items.forEach(item => {
        const row = document.createElement('div');
        row.className = 'ringtone-choice-row';
        const chooseButton = document.createElement('button');
        chooseButton.type = 'button';
        chooseButton.dataset.ringtoneId = item.id;
        chooseButton.className = 'ringtone-choice';
        chooseButton.textContent = item.name;
        chooseButton.setAttribute('aria-pressed', String(preferences.selections.incomingCall === item.id));
        chooseButton.addEventListener('click', () => {
          stopPreview();
          preferences.selections.incomingCall = item.id;
          persistPreferences();
          void renderRingtoneLibrary();
        });
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'ringtone-choice-preview';
        previewButton.textContent = t('sound.preview');
        previewButton.setAttribute('aria-label', `${t('sound.preview')}: ${item.name}`);
        previewButton.addEventListener('click', () => {
          void playSelection(item.id, {
            duration: LIMITS.incomingCall[1],
            volume: preferences.incomingCallVolume
          }).catch(error => window.showToast?.(error.message || t('sound.previewFailed')));
        });
        row.append(chooseButton, previewButton);
        customList.appendChild(row);
      });
    }
  }

  function escapeHtml(value) {
    const text = String(value ?? '');
    return text.replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  async function saveClip(category, name, blob) {
    const context = getContext();
    if (!context) throw new Error(t('sound.accountUnavailable'));
    const db = await openClipDatabase();
    const id = `${category}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const record = { id, name, blob, category, createdAt: Date.now() };
    await new Promise((resolve, reject) => {
      const transaction = db.transaction('clips', 'readwrite');
      transaction.objectStore('clips').put(record);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error(t('sound.clipSaveFailed')));
      transaction.onabort = () => reject(transaction.error || new Error(t('sound.clipSaveInterrupted')));
    });
    preferences.selections[category] = `clip:${id}`;
    persistPreferences();
    await populateLibrarySelects();
    return `clip:${id}`;
  }

  function drawWaveform(canvas, decoded, startSeconds = 0, endSeconds = decoded?.duration || 0) {
    if (!canvas || !decoded) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const width = canvas.width;
    const height = canvas.height;
    context.clearRect(0, 0, width, height);
    context.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--primary') || '#ef8fac';
    const channel = decoded.getChannelData(0);
    const startFrame = Math.floor((startSeconds / decoded.duration) * channel.length);
    const endFrame = Math.ceil((endSeconds / decoded.duration) * channel.length);
    const step = Math.max(1, Math.floor((endFrame - startFrame) / width));
    context.beginPath();
    for (let x = 0; x < width; x += 1) {
      let peak = 0;
      const base = startFrame + Math.floor((x / width) * (endFrame - startFrame));
      for (let frame = base; frame < Math.min(base + step, endFrame); frame += 1) {
        peak = Math.max(peak, Math.abs(channel[frame] || 0));
      }
      const barHeight = Math.max(2, peak * height * 0.88);
      context.fillRect(x, (height - barHeight) / 2, 1, barHeight);
    }
  }

  async function openEditor(category, selection) {
    return openEditorWithSource(category, await resolveSelection(selection));
  }

  async function openEditorWithSource(category, source) {
    const dialog = document.getElementById('soundEditorDialog');
    if (!dialog) return;
    editorCategory = CATEGORIES.includes(category) ? category : 'messages';
    editorSource = source;
    editorDecoded = null;
    editorDecodeFailed = false;
    if (!editorSource?.blob) {
      window.showToast?.(t('sound.selectAudioFile'));
      return;
    }
    const decodedSource = document.getElementById('soundEditorSource');
    const status = document.getElementById('soundEditorStatus');
    const limits = LIMITS[editorCategory];
    document.getElementById('soundEditorCategory').textContent = t({
      incomingCall: 'sound.categoryIncomingCall',
      callAmbience: 'sound.categoryCallAmbience',
      messages: 'sound.categoryMessages',
      voice: 'sound.categoryVoice',
      media: 'sound.categoryMedia',
      confirmation: 'sound.categoryConfirmation',
      endCall: 'sound.categoryEndCall'
    }[editorCategory]);
    decodedSource.textContent = editorSource.name;
    try {
      const arrayBuffer = await editorSource.blob.arrayBuffer();
      const decodeContext = new (window.AudioContext || window.webkitAudioContext)();
      try {
        editorDecoded = await decodeContext.decodeAudioData(arrayBuffer);
      } finally {
        await decodeContext.close?.().catch?.(() => {});
      }
      const duration = editorDecoded.duration;
      const start = document.getElementById('soundEditorStart');
      const end = document.getElementById('soundEditorEnd');
      start.max = String(duration);
      end.max = String(duration);
      const initialLength = Math.min(limits[1], duration);
      start.value = '0';
      end.value = String(initialLength);
      status.textContent = t('sound.recommendedDuration', { min: limits[0], max: limits[1] });
      updateEditorStatus();
    } catch (error) {
      editorDecoded = null;
      editorDecodeFailed = true;
      status.textContent = t('sound.formatUnsupported');
      window.showToast?.(status.textContent);
    }
    if (typeof dialog.showModal === 'function') dialog.showModal();
  }

  function updateEditorStatus() {
    if (!editorDecoded) return;
    const start = Number(document.getElementById('soundEditorStart').value);
    let end = Number(document.getElementById('soundEditorEnd').value);
    const duration = Math.max(0, end - start);
    const limits = LIMITS[editorCategory];
    if (end <= start) end = Math.min(editorDecoded.duration, start + 0.1);
    const message = document.getElementById('soundEditorStatus');
    const status = duration >= limits[0] && duration <= limits[1]
      ? t('sound.durationSuitable')
      : t('sound.durationOutOfRange', { min: limits[0], max: limits[1] });
    message.textContent = t('sound.durationSelected', { duration: duration.toFixed(1), status });
    drawWaveform(document.getElementById('soundEditorWaveform'), editorDecoded, start, end);
  }

  async function previewEditor() {
    if (!editorSource?.blob) {
      window.showToast?.(t('sound.noPreviewAvailable'));
      return;
    }
    const canRenderSelection = editorDecoded
      && (window.OfflineAudioContext || window.webkitOfflineAudioContext);
    const blob = canRenderSelection ? await trimEditorBlob(false) : editorSource.blob;
    if (!blob) return;
    stopPreview();
    previewObjectUrl = URL.createObjectURL(blob);
    previewAudio = new window.Audio(previewObjectUrl);
    previewAudio.volume = editorCategory === 'incomingCall'
      ? preferences.incomingCallVolume : preferences.volume;
    previewAudio.addEventListener('ended', stopPreview, { once: true });
    try {
      await previewAudio.play();
    } catch (error) {
      window.showToast?.(t('sound.previewBlocked'));
    }
  }

  async function trimEditorBlob(validateDuration = true) {
    if (!editorDecoded) return null;
    const start = Number(document.getElementById('soundEditorStart').value);
    const end = Number(document.getElementById('soundEditorEnd').value);
    if (!(end > start)) {
      window.showToast?.(t('sound.invalidRange'));
      return null;
    }
    const limits = LIMITS[editorCategory];
    const duration = end - start;
    if (validateDuration && (duration < limits[0] || duration > limits[1])) {
      window.showToast?.(t('sound.durationOutOfRange', { min: limits[0], max: limits[1] }));
      return null;
    }
    if (!window.OfflineAudioContext && !window.webkitOfflineAudioContext) {
      window.showToast?.(t('sound.trimUnsupported'));
      return null;
    }
    const OfflineAudioContext = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const frameStart = Math.floor(start * editorDecoded.sampleRate);
    const frameEnd = Math.min(editorDecoded.length, Math.ceil(end * editorDecoded.sampleRate));
    const frameCount = frameEnd - frameStart;
    const offline = new OfflineAudioContext(editorDecoded.numberOfChannels, frameCount, editorDecoded.sampleRate);
    const buffer = offline.createBuffer(editorDecoded.numberOfChannels, frameCount, editorDecoded.sampleRate);
    for (let channel = 0; channel < editorDecoded.numberOfChannels; channel += 1) {
      buffer.copyToChannel(editorDecoded.getChannelData(channel).slice(frameStart, frameEnd), channel);
    }
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start();
    try {
      const rendered = await offline.startRendering();
      const wavBlob = await encodeWav(rendered);
      return wavBlob;
    } catch (error) {
      window.showToast?.(t('sound.trimFailed'));
      return null;
    }
  }

  function encodeWav(buffer) {
    const channels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const bytesPerSample = 2;
    const blockAlign = channels * bytesPerSample;
    const dataLength = buffer.length * blockAlign;
    const arrayBuffer = new ArrayBuffer(44 + dataLength);
    const view = new DataView(arrayBuffer);
    let offset = 0;
    const write = value => {
      for (let index = 0; index < value.length; index += 1) view.setUint8(offset++, value.charCodeAt(index));
    };
    write('RIFF');
    view.setUint32(offset, 36 + dataLength, true); offset += 4;
    write('WAVE');
    write('fmt ');
    view.setUint32(offset, 16, true); offset += 4;
    view.setUint16(offset, 1, true); offset += 2;
    view.setUint16(offset, channels, true); offset += 2;
    view.setUint32(offset, sampleRate, true); offset += 4;
    view.setUint32(offset, sampleRate * blockAlign, true); offset += 4;
    view.setUint16(offset, blockAlign, true); offset += 2;
    view.setUint16(offset, bytesPerSample * 8, true); offset += 2;
    write('data');
    view.setUint32(offset, dataLength, true); offset += 4;
    for (let frame = 0; frame < buffer.length; frame += 1) {
      for (let channel = 0; channel < channels; channel += 1) {
        let sample = buffer.getChannelData(channel)[frame];
        sample = Math.max(-1, Math.min(1, sample));
        view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
        offset += 2;
      }
    }
    return new Blob([arrayBuffer], { type: 'audio/wav' });
  }

  function bindControls() {
    document.getElementById('soundSystemEnabled')?.addEventListener('change', event => {
      preferences.enabled = event.target.checked;
      if (!preferences.enabled) stopAll();
      persistPreferences();
    });
    document.getElementById('soundSystemVolume')?.addEventListener('input', event => {
      preferences.volume = Math.max(0, Math.min(1, Number(event.target.value) / 100));
      persistPreferences();
    });
    document.getElementById('soundSystemAmbience')?.addEventListener('change', event => {
      preferences.ambience = event.target.value;
      persistPreferences();
    });
    document.getElementById('incomingCallVolume')?.addEventListener('input', event => {
      preferences.incomingCallVolume = Math.max(0, Math.min(1, Number(event.target.value) / 100));
      if (ringAudio) ringAudio.volume = preferences.incomingCallVolume;
      persistPreferences();
    });
    document.getElementById('ringtoneChooseDevice')?.addEventListener('click', () => {
      document.getElementById('ringtoneDeviceFile')?.click();
    });
    document.getElementById('ringtoneDeviceFile')?.addEventListener('change', async event => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;
      const supported = (file.type || '').startsWith('audio/')
        || /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i.test(file.name);
      if (!supported) {
        window.showToast?.(t('sound.fileTypeUnsupported'));
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        window.showToast?.(t('sound.fileTooLarge'));
        return;
      }
      try {
        await openEditorWithSource('incomingCall', { name: file.name, blob: file });
      } catch (error) {
        window.showToast?.(error.message || t('sound.copyFailed'));
      }
    });
    document.getElementById('ringtonePreview')?.addEventListener('click', () => {
      void playSelection(preferences.selections.incomingCall, {
        duration: LIMITS.incomingCall[1],
        target: 'preview',
        volume: preferences.incomingCallVolume
      }).catch(error => window.showToast?.(error.message || t('sound.previewFailed')));
    });
    document.getElementById('ringtoneTrim')?.addEventListener('click', () => {
      void openEditor('incomingCall', preferences.selections.incomingCall);
    });
    document.getElementById('ringtoneReset')?.addEventListener('click', () => {
      stopPreview();
      preferences.selections.incomingCall = 'builtin-romance';
      preferences.incomingCallVolume = 0.7;
      persistPreferences();
      void renderRingtoneLibrary();
    });
    document.getElementById('callAmbienceEnabled')?.addEventListener('change', event => {
      preferences.callAmbienceEnabled = event.target.checked;
      if (!preferences.callAmbienceEnabled) stopAmbience();
      persistPreferences();
    });
    document.getElementById('callAmbienceVolume')?.addEventListener('input', event => {
      preferences.callAmbienceVolume = Math.max(0, Math.min(1, Number(event.target.value) / 100));
      if (ambienceAudio) ambienceAudio.volume = preferences.callAmbienceVolume;
      persistPreferences();
    });
    document.querySelectorAll('[data-sound-category]').forEach(select => {
      select.addEventListener('change', () => {
        const category = select.dataset.soundCategory;
        preferences.selections[category] = select.value;
        if (category === 'callAmbience') {
          if (select.value === 'none') {
            preferences.callAmbienceEnabled = false;
            stopAmbience();
          } else {
            preferences.callAmbienceEnabled = true;
          }
        }
        persistPreferences();
      });
    });
    document.querySelectorAll('[data-sound-preview]').forEach(button => {
      button.addEventListener('click', () => {
        const category = button.dataset.soundPreview;
        void playSelection(preferences.selections[category], { duration: LIMITS[category][1] }).catch(error => {
          window.showToast?.(error.message || t('sound.previewFailed'));
        });
      });
    });
    document.querySelectorAll('[data-sound-edit]').forEach(button => {
      button.addEventListener('click', () => {
        const category = button.dataset.soundEdit;
        void openEditor(category, preferences.selections[category]);
      });
    });
    ['soundEditorStart', 'soundEditorEnd'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', updateEditorStatus);
    });
    document.getElementById('soundEditorPreview')?.addEventListener('click', () => { void previewEditor(); });
    document.getElementById('soundEditorSave')?.addEventListener('click', async () => {
      if (!editorDecoded) {
        window.showToast?.(t('sound.clipFormatUnsupported'));
        return;
      }
      const blob = await trimEditorBlob();
      if (!blob) return;
      try {
        await saveClip(editorCategory, `Extrait ${editorSource?.name || 'audio'}`, blob);
        document.getElementById('soundEditorDialog')?.close?.();
        if (editorCategory === 'incomingCall') await renderRingtoneLibrary();
        await populateLibrarySelects();
        window.showToast?.(t('sound.excerptSaved'));
      } catch (error) {
        window.showToast?.(error.message || t('sound.saveFailed'));
      }
    });
    document.getElementById('soundSystemReset')?.addEventListener('click', () => {
      const { incomingCall } = preferences.selections;
      const incomingCallVolume = preferences.incomingCallVolume;
      preferences = getDefaultPreferences();
      preferences.selections.incomingCall = incomingCall;
      preferences.incomingCallVolume = incomingCallVolume;
      persistPreferences();
      void populateLibrarySelects();
    });
  }

  async function initialize() {
    loadPreferences();
    renderControls();
    bindControls();
    await populateLibrarySelects();
    renderControls();
  }

  window.addEventListener('carnet:local-data-scope', () => {
    loadPreferences();
    void populateLibrarySelects();
  });
  window.addEventListener('carnet:languagechange', () => {
    renderControls();
    void populateLibrarySelects();
    const dialog = document.getElementById('soundEditorDialog');
    if (dialog?.open) {
      const categoryKey = {
        incomingCall: 'sound.categoryIncomingCall',
        callAmbience: 'sound.categoryCallAmbience',
        messages: 'sound.categoryMessages',
        voice: 'sound.categoryVoice',
        media: 'sound.categoryMedia',
        confirmation: 'sound.categoryConfirmation',
        endCall: 'sound.categoryEndCall'
      }[editorCategory];
      if (categoryKey) document.getElementById('soundEditorCategory').textContent = t(categoryKey);
      document.getElementById('soundEditorSource').textContent =
        editorSource?.name || t('sound.editorNoSource');
      if (editorDecoded) updateEditorStatus();
      else document.getElementById('soundEditorStatus').textContent = editorDecodeFailed
        ? t('sound.formatUnsupported') : t('sound.editorInitialStatus');
    }
  });
  window.addEventListener('carnet:call-action', handleCallAction);
  window.addEventListener('carnet:call-statechange', handleCallState);

  window.CarnetSounds = Object.freeze({
    initialize,
    play,
    stopRing,
    stopAll,
    getPreferences: () => sanitizePreferences(preferences),
    getLibraryTracks,
    stopAmbience,
    stopIncomingRing,
    DEFAULT_RINGTONES,
    openEditor,
    LIMITS
  });
})();
