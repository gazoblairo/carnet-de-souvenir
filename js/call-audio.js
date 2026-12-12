(() => {
  'use strict';

  const KEY = 'carnet_call_audio_v1';
  const choices = ['carnet-incoming-soft.wav', 'carnet-incoming-bell.wav'];
  const outgoingChoices = ['carnet-outgoing-classic.wav', 'carnet-outgoing-gentle.wav'];
  const defaults = { incomingEnabled: true, incomingTone: choices[0], incomingVolume: 0.8, outgoingEnabled: true, outgoingTone: outgoingChoices[0], outgoingVolume: 0.55 };
  let prefs = { ...defaults };
  let accountId = null;
  let current = null;
  let audio = null;
  let playbackGeneration = 0;
  const terminal = new Set(['accepted', 'rejected', 'cancelled', 'missed', 'ended', 'failed', 'expired', 'hangup']);

  function load() {
    const ctx = window.LocalDataScope?.getContext?.();
    const nextId = ctx?.kind === 'account' ? ctx.userId : 'guest';
    if (nextId === accountId) return;
    stop();
    accountId = nextId;
    try {
      const saved = JSON.parse(localStorage.getItem(`${KEY}:${accountId}`) || 'null');
      prefs = { ...defaults, ...(saved && typeof saved === 'object' ? saved : {}) };
      if (!choices.includes(prefs.incomingTone) && prefs.incomingTone !== 'custom:incoming') prefs.incomingTone = defaults.incomingTone;
      if (!outgoingChoices.includes(prefs.outgoingTone) && prefs.outgoingTone !== 'custom:outgoing') prefs.outgoingTone = defaults.outgoingTone;
      for (const key of ['incomingVolume', 'outgoingVolume']) prefs[key] = Math.max(0, Math.min(1, Number(prefs[key]) || 0));
      prefs.incomingEnabled = prefs.incomingEnabled === true;
      prefs.outgoingEnabled = prefs.outgoingEnabled === true;
    } catch { prefs = { ...defaults }; }
    render();
  }

  function save() {
    try { localStorage.setItem(`${KEY}:${accountId || 'guest'}`, JSON.stringify(prefs)); } catch (error) { console.warn('Call sound settings were not saved.', error); }
  }

  function stop(callId) {
    if (callId && current?.callId && callId !== current.callId) return;
    playbackGeneration += 1;
    current = null;
    if (audio) { audio.pause(); audio.currentTime = 0; audio.onended = null; audio = null; }
  }

  function start(action, detail = {}) {
    const callId = String(detail.callId || '');
    if (!callId || current?.callId === callId && current.action === action) return;
    stop();
    load();
    const outgoing = action === 'start';
    if (!(outgoing ? prefs.outgoingEnabled : prefs.incomingEnabled)) return;
    const selectedTone = outgoing ? prefs.outgoingTone : prefs.incomingTone;
    const generation = playbackGeneration;
    current = { callId, action };
    void getSource(outgoing ? 'outgoing' : 'incoming', selectedTone).then(source => {
      if (generation !== playbackGeneration || current?.callId !== callId) return;
      audio = new Audio(source);
      audio.preload = 'auto';
      audio.volume = outgoing ? prefs.outgoingVolume : prefs.incomingVolume;
      audio.loop = true;
      return audio.play();
    }).catch(error => {
      if (generation === playbackGeneration) console.info('Call ringtone awaits a browser audio gesture or is unavailable.', error);
    });
  }

  async function getSource(direction, selectedTone) {
    if (selectedTone !== `custom:${direction}`) return `/assets/sounds/${selectedTone}`;
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('carnet-call-audio-v1', 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise((resolve, reject) => {
      const request = db.transaction('tones').objectStore('tones').get(`${accountId || 'guest'}:${direction}`);
      request.onsuccess = () => request.result ? resolve(request.result) : reject(new Error('Le son personnalisé est introuvable.'));
      request.onerror = () => reject(request.error);
    });
  }

  function onAction(event) {
    const action = event.detail?.action;
    if (action === 'incoming' || action === 'start') start(action, event.detail || {});
    else if (terminal.has(action)) stop(event.detail?.callId);
  }

  function render() {
    for (const direction of ['incoming', 'outgoing']) {
      const enabled = document.getElementById(`call${direction}Enabled`);
      const select = document.getElementById(`call${direction}Tone`);
      const volume = document.getElementById(`call${direction}Volume`);
      if (enabled) enabled.checked = prefs[`${direction}Enabled`];
      if (select) {
        const tone = prefs[`${direction}Tone`];
        let custom = select.querySelector('option[value^="custom:"]');
        if (tone === `custom:${direction}` && !custom) { custom = document.createElement('option'); custom.value = tone; custom.textContent = 'Son personnalisé'; select.append(custom); }
        select.value = tone;
      }
      if (volume) volume.value = String(Math.round(prefs[`${direction}Volume`] * 100));
    }
  }

  function bind() {
    for (const direction of ['incoming', 'outgoing']) {
      const enabled = document.getElementById(`call${direction}Enabled`);
      const select = document.getElementById(`call${direction}Tone`);
      const volume = document.getElementById(`call${direction}Volume`);
      enabled?.addEventListener('change', () => { prefs[`${direction}Enabled`] = enabled.checked; save(); if (!enabled.checked && current?.action === (direction === 'incoming' ? 'incoming' : 'start')) stop(); });
      select?.addEventListener('change', () => { prefs[`${direction}Tone`] = select.value; save(); });
      volume?.addEventListener('input', () => { prefs[`${direction}Volume`] = Number(volume.value) / 100; if (current?.action === (direction === 'incoming' ? 'incoming' : 'start') && audio) audio.volume = prefs[`${direction}Volume`]; save(); });
      document.getElementById(`call${direction}Preview`)?.addEventListener('click', () => {
        stop(); void getSource(direction, prefs[`${direction}Tone`]).then(source => { audio = new Audio(source); audio.volume = prefs[`${direction}Volume`]; return audio.play(); }).catch(() => window.showToast?.('La lecture audio est bloquée par le navigateur.'));
      });
      document.getElementById(`call${direction}File`)?.addEventListener('change', async event => {
        const file = event.target.files?.[0]; event.target.value = '';
        if (!file || !file.type.startsWith('audio/') || file.size > 5 * 1024 * 1024) { if (file) window.showToast?.('Choisissez un fichier audio de 5 Mo maximum.'); return; }
        try {
          const data = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(file); });
          const db = await new Promise((resolve, reject) => { const request = indexedDB.open('carnet-call-audio-v1', 1); request.onupgradeneeded = () => request.result.createObjectStore('tones'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
          await new Promise((resolve, reject) => { const tx = db.transaction('tones', 'readwrite'); tx.objectStore('tones').put(data, `${accountId || 'guest'}:${direction}`); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
          prefs[`${direction}Tone`] = `custom:${direction}`; save(); render();
        } catch (error) { console.error('Could not import call sound.', error); window.showToast?.('Impossible d’enregistrer ce son sur cet appareil.'); }
      });
    }
  }

  window.addEventListener('carnet:call-action', onAction);
  window.addEventListener('carnet:call-statechange', event => { if (['connecting', 'in-progress', 'ended', 'failed'].includes(event.detail?.state)) stop(event.detail?.callId); });
  window.addEventListener('carnet:local-data-scope', () => load());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load(); });
  document.addEventListener('DOMContentLoaded', () => { load(); bind(); });
  window.CarnetCallAudio = Object.freeze({ stop, getPreferences: () => ({ ...prefs }) });
})();
