(function(window) {
  if (new URLSearchParams(window.location.search).get('cameraDiag') !== '1') return;

  const document = window.document;
  const entries = [];
  const MAX_ENTRIES = 300;
  const mainScriptLoadStates = new Map();
  const seenInteractionEvents = new WeakSet();
  const eventListenerStatus = {
    window: { click: false, pointerdown: false },
    document: { click: false, pointerdown: false }
  };
  let cacheNames = 'Loading…';
  let panelInitialized = false;
  let panel = null;
  let activityOutput = null;
  let logOutput = null;
  let statusOutput = null;
  let getUserMediaSequence = 0;
  let pointerdownCount = 0;
  let clickCount = 0;

  try {
    document.documentElement?.setAttribute('data-camera-diagnostics-active', 'true');
  } catch (error) {
    recordSafely('activation-marker-error', () => getErrorSummary(error));
  }

  function redactText(value) {
    return String(value ?? '')
      .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]')
      .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted-token]')
      .replace(/([?&](?:access_token|refresh_token|token|api_?key|password|secret|authorization|code|invite)=)[^&\s#)]+/gi, '$1[redacted]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]')
      .replace(/\+?\d[\d\s().-]{7,}\d/g, value => (
        /^(?:\d{1,3}\.){3}\d{1,3}$/.test(value.trim()) ? value : '[redacted-number]'
      ));
  }

  function safeValue(value, key = '', depth = 0, seen = new WeakSet()) {
    if (/^(?:deviceId|groupId|token|accessToken|refreshToken|apiKey|password|secret|authorization|label)$/i.test(key)) {
      return '[redacted]';
    }
    if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
    if (typeof value === 'string') return redactText(value).slice(0, 1000);
    if (typeof value === 'undefined') return '[undefined]';
    if (typeof value === 'function') return '[function]';
    if (depth >= 6) return '[depth limit]';
    if (typeof value !== 'object') return `[${typeof value}]`;
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    if (Array.isArray(value)) return value.slice(0, 30).map(item => safeValue(item, '', depth + 1, seen));

    const result = {};
    try {
      Object.keys(value).slice(0, 50).forEach(name => {
        result[name] = safeValue(value[name], name, depth + 1, seen);
      });
    } catch {
      return '[unavailable]';
    }
    return result;
  }

  function safeStack() {
    try {
      return redactText(new Error('Diagnostic call stack').stack || 'Stack unavailable');
    } catch {
      return 'Stack unavailable';
    }
  }

  function getElementSummary(element) {
    if (!element || element.nodeType !== 1) return null;
    return {
      tag: String(element.tagName || '').toLowerCase(),
      id: redactText(element.id || ''),
      class: redactText(typeof element.className === 'string'
        ? element.className
        : element.className?.baseVal || element.getAttribute?.('class') || '')
    };
  }

  function getErrorSummary(error) {
    if (!error) return { name: 'UnknownError', message: 'No error details available.' };
    return {
      name: redactText(error.name || 'Error'),
      message: redactText(error.message || String(error)).slice(0, 2000),
      stack: error.stack ? redactText(error.stack) : safeStack()
    };
  }

  function renderEntries() {
    if (!logOutput) return;
    logOutput.textContent = entries.map(entry => (
      `${entry.time}  ${entry.type}\n${JSON.stringify(entry.details, null, 2)}`
    )).join('\n\n');
    logOutput.scrollTop = logOutput.scrollHeight;
  }

  function record(type, details = {}) {
    try {
      const entry = {
        time: new Date().toISOString(),
        type,
        details: safeValue(details)
      };
      if (entries.length >= MAX_ENTRIES) entries.shift();
      entries.push(entry);
      renderEntries();
      return entry;
    } catch (error) {
      try {
        window.console?.warn('Camera diagnostic logging failed; continuing without blocking the application.', error);
      } catch {
        return null;
      }
      return null;
    }
  }

  function recordSafely(type, detailsFactory) {
    try {
      record(type, typeof detailsFactory === 'function' ? detailsFactory() : detailsFactory);
    } catch (error) {
      try {
        window.console?.warn('Camera diagnostic capture failed; continuing without blocking the application.', error);
      } catch {
        return;
      }
    }
  }

  function getMainScriptInfo() {
    const scripts = Array.from(document.scripts || []).filter(script => (
      String(script.src || '').includes('/js/script.js')
    ));
    return scripts.map(script => {
      let version = '';
      try {
        version = new URL(script.src, window.location.href).searchParams.get('v') || '';
      } catch {
        version = '';
      }
      return {
        url: script.src || '[inline script]',
        version,
        loadStatus: mainScriptLoadStates.get(script.src) || 'load event not observed'
      };
    });
  }

  function getDiagnosticScriptInfo() {
    return Array.from(document.scripts || [])
      .filter(script => String(script.src || '').includes('/js/camera-diagnostics.js'))
      .map(script => {
        let version = '';
        try {
          version = new URL(script.src, window.location.href).searchParams.get('v') || '';
        } catch {
          version = '';
        }
        return {
          url: redactText(script.src || ''),
          version,
          loadStatus: 'executed'
        };
      });
  }

  function getEnvironmentInfo() {
    const navigator = window.navigator || {};
    const userAgent = navigator.userAgent || '';
    const browser = /Edg(?:A|iOS)?\//i.test(userAgent)
      ? 'Microsoft Edge'
      : /Firefox|FxiOS/i.test(userAgent)
        ? 'Firefox'
        : /(?:Chrome|CriOS)\//i.test(userAgent)
          ? 'Google Chrome / Chromium'
          : /Safari\//i.test(userAgent)
            ? 'Safari'
            : 'Unknown';
    const userAgentData = navigator.userAgentData;
    return {
      browser,
      operatingSystem: userAgentData?.platform || navigator.platform || 'Unavailable',
      deviceType: typeof userAgentData?.mobile === 'boolean'
        ? (userAgentData.mobile ? 'Mobile' : 'Desktop')
        : (/Android|iPhone|iPad|iPod/i.test(userAgent) ? 'Mobile' : 'Desktop or unknown'),
      maxTouchPoints: navigator.maxTouchPoints ?? 'Unavailable'
    };
  }

  function getRuntimeInfo() {
    return {
      moduleActive: true,
      panelInitialized,
      eventListeners: eventListenerStatus,
      pageOrigin: redactText(window.location.origin),
      environment: getEnvironmentInfo(),
      diagnosticScripts: getDiagnosticScriptInfo(),
      mainScripts: getMainScriptInfo(),
      serviceWorkerController: redactText(
        window.navigator?.serviceWorker?.controller?.scriptURL || 'No active controller'
      ),
      cacheNames
    };
  }

  function getReport() {
    return JSON.stringify({
      enabledBy: '?cameraDiag=1',
      runtime: getRuntimeInfo(),
      activity: {
        pointerdownCount,
        clickCount
      },
      entries
    }, null, 2);
  }

  function updateActivityIndicator() {
    if (!activityOutput) return;
    activityOutput.textContent = (
      `Diagnostic actif · pointerdown : ${pointerdownCount} · clics : ${clickCount}`
    );
  }

  function setStatus(message) {
    if (statusOutput) statusOutput.textContent = message;
  }

  function clearEntries() {
    entries.length = 0;
    pointerdownCount = 0;
    clickCount = 0;
    updateActivityIndicator();
    renderEntries();
    setStatus('Diagnostic effacé.');
  }

  async function copyReport() {
    const report = getReport();
    try {
      if (typeof window.navigator?.clipboard?.writeText === 'function') {
        await window.navigator.clipboard.writeText(report);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = report;
        textarea.setAttribute('readonly', '');
        textarea.className = 'camera-diagnostics-copy-buffer';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand?.('copy');
        textarea.remove();
        if (!copied) throw new Error('Clipboard copy was refused by the browser.');
      }
      setStatus('Rapport copié.');
      record('report-copied', { message: 'Diagnostic report copied by the user.' });
    } catch (error) {
      setStatus(`Copie impossible : ${redactText(error?.message || String(error))}`);
      record('report-copy-error', getErrorSummary(error));
    }
  }

  function createPanel() {
    if (panel || !document.body) return;

    panel = document.createElement('section');
    panel.className = 'camera-diagnostics-panel';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Diagnostic temporaire de la caméra');

    const header = document.createElement('header');
    header.className = 'camera-diagnostics-header';
    const title = document.createElement('strong');
    title.textContent = 'Diagnostic caméra · temporaire';

    const actions = document.createElement('div');
    actions.className = 'camera-diagnostics-actions';
    const copyButton = document.createElement('button');
    copyButton.type = 'button';
    copyButton.textContent = 'Copier le rapport';
    copyButton.addEventListener('click', () => { void copyReport(); });
    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.textContent = 'Effacer le diagnostic';
    clearButton.addEventListener('click', clearEntries);
    actions.append(copyButton, clearButton);
    header.append(title, actions);

    activityOutput = document.createElement('p');
    activityOutput.className = 'camera-diagnostics-activity';
    activityOutput.setAttribute('role', 'status');
    statusOutput = document.createElement('p');
    statusOutput.className = 'camera-diagnostics-status';
    statusOutput.setAttribute('role', 'status');
    statusOutput.setAttribute('aria-live', 'polite');
    statusOutput.textContent = 'Collecte des informations du navigateur…';
    logOutput = document.createElement('pre');
    logOutput.className = 'camera-diagnostics-log';
    panel.append(header, activityOutput, statusOutput, logOutput);
    document.body.appendChild(panel);
    updateActivityIndicator();
    renderEntries();
  }

  function onDocumentClick(event) {
    if (!event || typeof event !== 'object' || seenInteractionEvents.has(event)) return;
    seenInteractionEvents.add(event);
    if (event.type === 'pointerdown') pointerdownCount += 1;
    if (event.type === 'click') clickCount += 1;
    try {
      updateActivityIndicator();
    } catch {
      // Keep event capture independent of the diagnostic panel's rendering.
    }

    try {
      const target = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
      const parent = target?.parentElement || null;
      let button = null;
      try {
        button = target?.closest?.('button') || null;
      } catch {
        button = null;
      }
      recordSafely('click', () => ({
        eventType: event.type || 'click',
        target: getElementSummary(target),
        parent: getElementSummary(parent),
        button: getElementSummary(button),
        pointerType: event.pointerType || undefined,
        buttonNumber: typeof event.button === 'number' ? event.button : undefined,
        trusted: Boolean(event.isTrusted)
      }));
    } catch (error) {
      record('click-capture-error', getErrorSummary(error));
    }
  }

  function onFileInputChange(event) {
    const input = event.target;
    if (String(input?.type || '').toLowerCase() !== 'file') return;
    recordSafely('file-input-change', () => ({
      input: getElementSummary(input),
      type: input.type,
      selectedFileCount: Number(input.files?.length || 0),
      note: 'File names and contents are intentionally not collected.'
    }));
  }

  function onScriptResourceEvent(event) {
    const script = event.target;
    if (String(script?.tagName || '').toLowerCase() !== 'script'
      || !String(script.src || '').includes('/js/script.js')) return;
    const status = event.type === 'load' ? 'loaded' : 'load error';
    mainScriptLoadStates.set(script.src, status);
    record('main-script-resource', { url: script.src, status });
  }

  function patchFileInputClick() {
    const prototype = window.HTMLInputElement?.prototype;
    const original = prototype?.click;
    if (!prototype || typeof original !== 'function') {
      record('instrumentation-unavailable', { target: 'HTMLInputElement.prototype.click' });
      return;
    }

    const diagnosticClick = function(...args) {
      if (String(this?.type || '').toLowerCase() === 'file') {
        recordSafely('file-input-click', () => ({
          inputId: redactText(this.id || ''),
          inputType: String(this.type || ''),
          time: new Date().toISOString(),
          stack: safeStack()
        }));
      }
      return Reflect.apply(original, this, args);
    };

    try {
      Object.defineProperty(prototype, 'click', {
        configurable: true,
        enumerable: Object.getOwnPropertyDescriptor(prototype, 'click')?.enumerable ?? false,
        writable: true,
        value: diagnosticClick
      });
      if (prototype.click !== diagnosticClick) throw new Error('Input click wrapper was not installed.');
    } catch (error) {
      record('instrumentation-error', {
        target: 'HTMLInputElement.prototype.click',
        error: getErrorSummary(error)
      });
    }
  }

  function patchGetUserMedia() {
    const mediaDevices = window.navigator?.mediaDevices;
    const original = mediaDevices?.getUserMedia;
    if (!mediaDevices || typeof original !== 'function') {
      record('getUserMedia-unavailable', { supported: false });
      return;
    }

    const diagnosticGetUserMedia = function(...args) {
      const callId = ++getUserMediaSequence;
      const startedAt = new Date().toISOString();
      const stack = safeStack();
      recordSafely('getUserMedia-call', () => ({
        callId,
        time: startedAt,
        parameters: safeValue(args),
        stack
      }));

      let result;
      try {
        result = Reflect.apply(original, this, args);
      } catch (error) {
        recordSafely('getUserMedia-result', () => ({
          callId,
          time: new Date().toISOString(),
          status: 'synchronous error',
          error: getErrorSummary(error)
        }));
        throw error;
      }

      try {
        if (result && typeof result.then === 'function') {
          result.then(
            stream => {
              let trackKinds = [];
              try {
                trackKinds = stream?.getTracks?.().map(track => track.kind) || [];
              } catch {
                trackKinds = ['unavailable'];
              }
              recordSafely('getUserMedia-result', () => ({
                callId,
                time: new Date().toISOString(),
                status: 'success',
                trackKinds
              }));
            },
            error => {
              recordSafely('getUserMedia-result', () => ({
                callId,
                time: new Date().toISOString(),
                status: 'error',
                error: getErrorSummary(error)
              }));
            }
          );
        } else {
          recordSafely('getUserMedia-result', () => ({
            callId,
            time: new Date().toISOString(),
            status: 'success',
            resultType: typeof result
          }));
        }
      } catch (error) {
        record('instrumentation-error', {
          target: 'getUserMedia result observer',
          error: getErrorSummary(error)
        });
      }
      return result;
    };

    try {
      Object.defineProperty(mediaDevices, 'getUserMedia', {
        configurable: true,
        enumerable: Object.getOwnPropertyDescriptor(mediaDevices, 'getUserMedia')?.enumerable ?? true,
        writable: true,
        value: diagnosticGetUserMedia
      });
      if (mediaDevices.getUserMedia !== diagnosticGetUserMedia) {
        throw new Error('getUserMedia wrapper was not installed.');
      }
    } catch (error) {
      record('instrumentation-error', {
        target: 'navigator.mediaDevices.getUserMedia',
        error: getErrorSummary(error)
      });
    }
  }

  function updateServiceWorkerInfo() {
    const navigator = window.navigator || {};
    const controller = navigator.serviceWorker?.controller;
    recordSafely('service-worker', () => ({
      controller: controller?.scriptURL || 'No active controller',
      state: controller?.state || 'Unavailable'
    }));
    if (window.caches && typeof window.caches.keys === 'function') {
      window.caches.keys().then(
        names => {
          cacheNames = names;
          recordSafely('cache-storage', () => ({ cacheNames }));
        },
        error => recordSafely('cache-storage-error', () => getErrorSummary(error))
      );
    } else {
      cacheNames = 'Cache Storage unavailable';
      record('cache-storage', { cacheNames });
    }
  }

  function onGlobalError(event) {
    if (!event.message && !event.error) return;
    record('javascript-error', {
      message: redactText(event.message || 'Script error'),
      source: redactText(event.filename || ''),
      line: event.lineno || 0,
      column: event.colno || 0,
      stack: event.error?.stack ? redactText(event.error.stack) : 'Stack unavailable'
    });
  }

  function onUnhandledRejection(event) {
    const reason = event.reason;
    const error = reason && typeof reason === 'object'
      ? getErrorSummary(reason)
      : { name: typeof reason, message: redactText(reason).slice(0, 2000) };
    record('unhandled-rejection', error);
  }

  function initializePanel() {
    if (panelInitialized) return;
    panelInitialized = true;
    try {
      createPanel();
    } catch (error) {
      recordSafely('panel-initialization-error', () => getErrorSummary(error));
    }
    record('environment', getEnvironmentInfo());
    record('main-script', { scripts: getMainScriptInfo() });
    updateServiceWorkerInfo();
  }

  for (const [targetName, target] of [['window', window], ['document', document]]) {
    for (const type of ['click', 'pointerdown']) {
      try {
        target.addEventListener(type, onDocumentClick, true);
        eventListenerStatus[targetName][type] = true;
      } catch (error) {
        recordSafely('interaction-listener-error', () => ({
          target: targetName,
          eventType: type,
          error: getErrorSummary(error)
        }));
      }
    }
  }
  document.addEventListener('change', onFileInputChange, true);
  document.addEventListener('load', onScriptResourceEvent, true);
  document.addEventListener('error', onScriptResourceEvent, true);
  document.addEventListener('DOMContentLoaded', initializePanel, { once: true });
  window.addEventListener('error', onGlobalError, true);
  window.addEventListener('unhandledrejection', onUnhandledRejection, true);
  window.navigator?.serviceWorker?.addEventListener?.('controllerchange', updateServiceWorkerInfo);

  try {
    patchFileInputClick();
  } catch (error) {
    recordSafely('instrumentation-error', () => ({
      target: 'HTMLInputElement.prototype.click',
      error: getErrorSummary(error)
    }));
  }
  try {
    patchGetUserMedia();
  } catch (error) {
    recordSafely('instrumentation-error', () => ({
      target: 'navigator.mediaDevices.getUserMedia',
      error: getErrorSummary(error)
    }));
  }

  if (document.readyState !== 'loading') initializePanel();

  window.CameraDiagnostics = Object.freeze({
    clear: clearEntries,
    getReport,
    getEntries: () => entries.map(entry => JSON.parse(JSON.stringify(entry)))
  });
})(window);
