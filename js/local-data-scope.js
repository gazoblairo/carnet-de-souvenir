(function (window) {
  'use strict';

  const PREFIX = 'carnet_account_data_v1';
  const DEVICE_KEY = 'carnet_device_preferences_v1';
  const COLLECTIONS = Object.freeze({
    settings: { key: 'carnet_settings', kind: 'object' },
    memories: { key: 'carnet_memories', kind: 'array' },
    gallery: { key: 'carnet_gallery', kind: 'array' },
    audios: { key: 'carnet_audios', kind: 'array' },
    dates: { key: 'carnet_dates', kind: 'array' },
    goals: { key: 'carnet_goals', kind: 'array' },
    places: { key: 'carnet_places', kind: 'array' },
    challenge: { key: 'carnet_challenge', kind: 'object' },
    challengeHistory: { key: 'carnet_challenge_history', kind: 'array' },
    gameState: { key: 'carnet_game_state', kind: 'object' },
    messageHeader: { key: 'carnet_message_header', kind: 'object' },
    bubbleColors: { key: 'carnet_message_bubble_colors', kind: 'object' },
    mediaFeatures: { key: 'carnet_media_features', kind: 'object' }
  });
  const LEGACY_KEYS = Object.freeze(Object.fromEntries(Object.entries(COLLECTIONS).map(([name, entry]) => [entry.key, name])));
  const SETTINGS_PROFILE_FIELDS = Object.freeze([
    'firstName1', 'firstName2', 'nickname1', 'nickname2', 'showNicknames',
    'coupleQuote', 'startDate', 'couplePhoto', 'photo1', 'photo2'
  ]);
  const DEVICE_FIELDS = Object.freeze(['theme']);
  let active = null;
  let generation = 0;
  let unhealthyGeneration = null;

  function safeId(value) {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  function keyFor(name, userId = active?.userId) {
    if (!COLLECTIONS[name] || !safeId(userId)) return null;
    return `${PREFIX}:${encodeURIComponent(userId)}:${name}`;
  }

  function inspectEnvelope(key) {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) return { state: 'empty', envelope: null };
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !Object.prototype.hasOwnProperty.call(parsed, 'data')) {
        return { state: 'invalid', envelope: null };
      }
      return { state: 'ready', envelope: parsed };
    } catch (error) { return { state: 'error', envelope: null, error }; }
  }

  function readEnvelope(key) {
    const result = inspectEnvelope(key);
    return result.state === 'ready' ? result.envelope : null;
  }

  function isValidValue(name, value) {
    const kind = COLLECTIONS[name]?.kind;
    return kind === 'array' ? Array.isArray(value)
      : kind === 'object' ? value !== null && typeof value === 'object' && !Array.isArray(value)
        : false;
  }

  function checkHealth() {
    const context = getContext();
    if (!context) return { ok: false, reason: 'scope-locked' };
    for (const name of Object.keys(COLLECTIONS)) {
      const result = inspectEnvelope(keyFor(name, context.userId));
      if (result.state === 'invalid' || result.state === 'error') {
        unhealthyGeneration = context.generation;
        return { ok: false, reason: `collection-${result.state}`, collection: name, error: result.error };
      }
      if (result.state === 'ready' && !isValidValue(name, result.envelope.data)) {
        unhealthyGeneration = context.generation;
        return { ok: false, reason: 'collection-invalid-data', collection: name };
      }
    }
    if (unhealthyGeneration === context.generation) unhealthyGeneration = null;
    return { ok: true, context };
  }

  function activateUser(userId, { verification = 'verified' } = {}) {
    const normalized = safeId(userId);
    if (!normalized || !['verified', 'offline-session'].includes(verification)) {
      lock('unverified');
      return false;
    }
    generation += 1;
    active = { userId: normalized, kind: 'account', verification, generation };
    window.dispatchEvent?.(new CustomEvent('carnet:local-data-scope', { detail: { ...active } }));
    return true;
  }

  function activateGuest() {
    generation += 1;
    active = { userId: 'guest', kind: 'guest', verification: 'device-only', generation };
    window.dispatchEvent?.(new CustomEvent('carnet:local-data-scope', { detail: { ...active } }));
    return true;
  }

  function lock(reason = 'identity-uncertain') {
    generation += 1;
    active = null;
    window.dispatchEvent?.(new CustomEvent('carnet:local-data-locked', { detail: { reason, generation } }));
  }

  function getContext() { return active ? { ...active } : null; }
  function isCurrent(context) {
    return !!active && !!context && active.generation === context.generation && active.userId === context.userId;
  }

  function read(name, fallback) {
    const context = getContext();
    const key = keyFor(name, context?.userId);
    if (!key) return fallback;
    const result = inspectEnvelope(key);
    return result.state === 'ready' && isValidValue(name, result.envelope.data) ? result.envelope.data : fallback;
  }

  function write(name, value) {
    const context = getContext();
    const key = keyFor(name, context?.userId);
    if (!key || !isValidValue(name, value) || unhealthyGeneration === context.generation) return false;
    try {
      const inspected = inspectEnvelope(key);
      if (inspected.state === 'invalid' || inspected.state === 'error'
        || (inspected.state === 'ready' && !isValidValue(name, inspected.envelope.data))) return false;
      const current = inspected.envelope;
      const serialized = JSON.stringify({ version: 1, data: value, imports: current?.imports || {} });
      window.localStorage.setItem(key, serialized);
      return window.localStorage.getItem(key) === serialized;
    } catch { return false; }
  }

  function readDevicePreferences() {
    try {
      const value = JSON.parse(window.localStorage.getItem(DEVICE_KEY) || 'null');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  }

  function writeDevicePreferences(partial) {
    if (!partial || typeof partial !== 'object' || Array.isArray(partial)) return false;
    try {
      const next = { ...readDevicePreferences(), ...partial };
      const serialized = JSON.stringify(next);
      window.localStorage.setItem(DEVICE_KEY, serialized);
      return window.localStorage.getItem(DEVICE_KEY) === serialized;
    } catch { return false; }
  }

  function readLegacy(name) {
    const descriptor = COLLECTIONS[name];
    if (!descriptor) return { found: false, valid: false, value: null };
    try {
      const raw = window.localStorage.getItem(descriptor.key);
      if (raw === null) return { found: false, valid: false, value: null };
      const value = JSON.parse(raw);
      return { found: true, valid: isValidValue(name, value), value };
    } catch { return { found: true, valid: false, value: null }; }
  }

  function canonical(value) {
    if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
    if (value && typeof value === 'object') {
      return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
    }
    return JSON.stringify(value);
  }

  async function sourceFingerprint(value) {
    const text = canonical(value);
    if (!window.crypto?.subtle || typeof TextEncoder !== 'function') return null;
    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
  }

  function mergeArrays(target, source) {
    const output = target.slice();
    const existingIds = new Map(output.filter(item => item && typeof item === 'object' && item.id != null).map(item => [String(item.id), item]));
    const targetOccurrences = new Map();
    const sourceOccurrences = new Map();
    output.filter(item => !item || typeof item !== 'object' || item.id == null)
      .forEach(item => targetOccurrences.set(canonical(item), (targetOccurrences.get(canonical(item)) || 0) + 1));
    source.forEach((item, index) => {
      const id = item && typeof item === 'object' && item.id != null ? String(item.id) : null;
      const value = canonical(item);
      if (!id) {
        const occurrence = (sourceOccurrences.get(value) || 0) + 1;
        sourceOccurrences.set(value, occurrence);
        if ((targetOccurrences.get(value) || 0) >= occurrence) return;
        output.push(item);
        targetOccurrences.set(value, occurrence);
        return;
      }
      if (existingIds.has(id) && canonical(existingIds.get(id)) === value) return;
      let candidate = item;
      if (existingIds.has(id)) {
        const baseId = `legacy-import:${id}:${index}`;
        let uniqueId = baseId;
        let suffix = 1;
        while (existingIds.has(uniqueId)) { uniqueId = `${baseId}:${suffix}`; suffix += 1; }
        candidate = { ...item, id: uniqueId };
      }
      output.push(candidate);
      if (candidate && typeof candidate === 'object' && candidate.id != null) existingIds.set(String(candidate.id), candidate);
    });
    return output;
  }

  async function importLegacy(name, expectedGeneration = active?.generation) {
    const context = getContext();
    if (!context || context.kind !== 'account' || !isCurrent(context) || expectedGeneration !== context.generation) {
      return { ok: false, reason: 'scope-unavailable' };
    }
    const legacy = readLegacy(name);
    if (!legacy.found) return { ok: false, reason: 'not-found' };
    if (!legacy.valid) return { ok: false, reason: 'invalid-source' };
    const key = keyFor(name, context.userId);
    if (!key || !isCurrent(context)) return { ok: false, reason: 'scope-changed' };
    const inspectedTarget = inspectEnvelope(key);
    if (inspectedTarget.state === 'invalid' || inspectedTarget.state === 'error'
      || (inspectedTarget.state === 'ready' && !isValidValue(name, inspectedTarget.envelope.data))) {
      return { ok: false, reason: 'target-data-unavailable' };
    }
    const current = inspectedTarget.envelope || { version: 1, data: COLLECTIONS[name].kind === 'array' ? [] : {}, imports: {} };
    const sourceValue = name === 'settings'
      ? Object.fromEntries(SETTINGS_PROFILE_FIELDS.filter(field => Object.prototype.hasOwnProperty.call(legacy.value, field)).map(field => [field, legacy.value[field]]))
      : legacy.value;
    const fingerprint = await sourceFingerprint(sourceValue);
    if (!fingerprint || !isCurrent(context)) return { ok: false, reason: 'integrity-check-unavailable' };
    const sourceId = `${name}:${fingerprint}`;
    if (current.imports?.[sourceId]) {
      if (name === 'settings' && Object.prototype.hasOwnProperty.call(legacy.value, 'theme')
        && !Object.prototype.hasOwnProperty.call(readDevicePreferences(), 'theme')) {
        const themeSaved = writeDevicePreferences({ theme: legacy.value.theme });
        if (!themeSaved) return { ok: false, reason: 'device-preference-write-failed' };
      }
      return { ok: true, imported: 0, duplicate: true };
    }
    const data = COLLECTIONS[name].kind === 'array'
      ? mergeArrays(Array.isArray(current.data) ? current.data : [], sourceValue)
      : { ...(sourceValue || {}), ...(current.data || {}) };
    const serialized = JSON.stringify({
      version: 1,
      data,
      imports: { ...(current.imports || {}), [sourceId]: { fingerprint, importedAt: Date.now() } }
    });
    try {
      if (!isCurrent(context)) return { ok: false, reason: 'scope-changed' };
      window.localStorage.setItem(key, serialized);
      if (window.localStorage.getItem(key) !== serialized) return { ok: false, reason: 'integrity-check-failed' };
      if (name === 'settings' && Object.prototype.hasOwnProperty.call(legacy.value, 'theme')
        && !Object.prototype.hasOwnProperty.call(readDevicePreferences(), 'theme')
        && !writeDevicePreferences({ theme: legacy.value.theme })) {
        return { ok: false, reason: 'device-preference-write-failed' };
      }
      return { ok: true, imported: COLLECTIONS[name].kind === 'array' ? data.length - (current.data || []).length : Object.keys(sourceValue || {}).length };
    } catch (error) {
      return { ok: false, reason: 'write-failed', error };
    }
  }

  function listLegacy() {
    return Object.entries(COLLECTIONS).map(([name, descriptor]) => {
      const result = readLegacy(name);
      return { name, key: descriptor.key, found: result.found, valid: result.valid,
        count: Array.isArray(result.value) ? result.value.length : result.valid ? Object.keys(result.value).length : 0 };
    }).filter(item => item.found);
  }

  function listGuest() {
    return Object.entries(COLLECTIONS).map(([name, descriptor]) => {
      const envelope = readEnvelope(keyFor(name, 'guest'));
      if (!envelope || !isValidValue(name, envelope.data)) return null;
      const value = envelope.data;
      const empty = Array.isArray(value) ? value.length === 0 : Object.keys(value).length === 0;
      return empty ? null : { name, key: descriptor.key, count: Array.isArray(value) ? value.length : Object.keys(value).length };
    }).filter(Boolean);
  }

  async function importGuest(name, expectedGeneration = active?.generation) {
    const context = getContext();
    if (!context || context.kind !== 'account' || !isCurrent(context) || expectedGeneration !== context.generation) {
      return { ok: false, reason: 'scope-unavailable' };
    }
    const source = readEnvelope(keyFor(name, 'guest'));
    if (!source || !isValidValue(name, source.data)) return { ok: false, reason: 'not-found' };
    const sourceValue = name === 'settings'
      ? Object.fromEntries(SETTINGS_PROFILE_FIELDS.filter(field => Object.prototype.hasOwnProperty.call(source.data, field)).map(field => [field, source.data[field]]))
      : source.data;
    const fingerprint = await sourceFingerprint(sourceValue);
    if (!fingerprint || !isCurrent(context)) return { ok: false, reason: 'integrity-check-unavailable' };
    const targetKey = keyFor(name, context.userId);
    const inspectedTarget = inspectEnvelope(targetKey);
    if (inspectedTarget.state === 'invalid' || inspectedTarget.state === 'error'
      || (inspectedTarget.state === 'ready' && !isValidValue(name, inspectedTarget.envelope.data))) {
      return { ok: false, reason: 'target-data-unavailable' };
    }
    const target = inspectedTarget.envelope || { version: 1, data: COLLECTIONS[name].kind === 'array' ? [] : {}, imports: {} };
    const sourceId = `guest:${name}:${fingerprint}`;
    if (target.imports?.[sourceId]) return { ok: true, imported: 0, duplicate: true };
    const data = COLLECTIONS[name].kind === 'array'
      ? mergeArrays(Array.isArray(target.data) ? target.data : [], sourceValue)
      : { ...(sourceValue || {}), ...(target.data || {}) };
    const serialized = JSON.stringify({ version: 1, data, imports: { ...(target.imports || {}), [sourceId]: { fingerprint, importedAt: Date.now() } } });
    try {
      if (!isCurrent(context)) return { ok: false, reason: 'scope-changed' };
      window.localStorage.setItem(targetKey, serialized);
      if (window.localStorage.getItem(targetKey) !== serialized) return { ok: false, reason: 'integrity-check-failed' };
      return { ok: true, imported: COLLECTIONS[name].kind === 'array' ? data.length - (target.data || []).length : Object.keys(sourceValue || {}).length };
    } catch (error) {
      return { ok: false, reason: 'write-failed', error };
    }
  }

  window.LocalDataScope = Object.freeze({
    collectionNames: Object.freeze(Object.keys(COLLECTIONS)),
    legacyKeys: LEGACY_KEYS,
    profileFields: SETTINGS_PROFILE_FIELDS,
    deviceFields: DEVICE_FIELDS,
    activateUser,
    activateGuest,
    lock,
    getContext,
    isCurrent,
    checkHealth,
    read,
    write,
    readDevicePreferences,
    writeDevicePreferences,
    readLegacy,
    importLegacy,
    listLegacy,
    importGuest,
    listGuest,
    getAccountStorageKey: keyFor
  });
})(window);
