const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(
  path.join(__dirname, '..', 'js', 'camera-diagnostics.js'),
  'utf8'
);
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const serviceWorker = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');

function makeElement(tagName) {
  const listeners = new Map();
  const element = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    children: [],
    attributes: {},
    className: '',
    textContent: '',
    parentElement: null,
    scrollTop: 0,
    scrollHeight: 0,
    value: '',
    addEventListener(type, listener) {
      const callbacks = listeners.get(type) || [];
      callbacks.push(listener);
      listeners.set(type, callbacks);
    },
    getListeners(type) {
      return listeners.get(type) || [];
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    append(...children) {
      children.forEach(child => this.appendChild(child));
    },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      return child;
    },
    remove() {
      const siblings = this.parentElement?.children || [];
      const index = siblings.indexOf(this);
      if (index >= 0) siblings.splice(index, 1);
    },
    select() {},
    closest(selector) {
      let candidate = this;
      while (candidate) {
        if (selector === 'button' && candidate.tagName === 'BUTTON') return candidate;
        candidate = candidate.parentElement;
      }
      return null;
    }
  };
  return element;
}

function makeHarness({ search = '?cameraDiag=1', gum } = {}) {
  const documentListeners = new Map();
  const windowListeners = new Map();
  const body = makeElement('body');
  const diagnosticScript = {
    tagName: 'SCRIPT',
    src: 'http://127.0.0.1:8765/js/camera-diagnostics.js?v=20261209d'
  };
  const mainScript = {
    tagName: 'SCRIPT',
    src: 'http://127.0.0.1:8765/js/script.js?v=20261210a'
  };
  const document = {
    documentElement: makeElement('html'),
    body,
    scripts: [diagnosticScript, mainScript],
    readyState: 'loading',
    execCommand: () => true,
    addEventListener(type, listener, options) {
      const callbacks = documentListeners.get(type) || [];
      callbacks.push({ listener, options });
      documentListeners.set(type, callbacks);
    },
    createElement: makeElement,
    getListeners(type) {
      return documentListeners.get(type) || [];
    }
  };
  const nativeClickCalls = [];
  const inputPrototype = {
    click() {
      nativeClickCalls.push(this.id);
      return `native:${this.id}`;
    }
  };
  const originalGetUserMedia = gum || (() => Promise.resolve({
    getTracks: () => [{ kind: 'video' }]
  }));
  const cacheNames = ['carnet-v152'];
  const mediaDevices = { getUserMedia: originalGetUserMedia };
  const navigator = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130.0',
    platform: 'Win32',
    maxTouchPoints: 0,
    userAgentData: { platform: 'Windows', mobile: false },
    mediaDevices,
    serviceWorker: {
      controller: {
        scriptURL: 'http://127.0.0.1:8765/service-worker.js',
        state: 'activated'
      },
      addEventListener() {}
    },
    clipboard: {
      async writeText(value) {
        harness.copiedReport = value;
      }
    }
  };
  const harness = {
    document,
    body,
    navigator,
    inputPrototype,
    nativeClickCalls,
    originalGetUserMedia,
    cacheNames,
    copiedReport: null,
    dispatchDocument(type, event) {
      for (const { listener } of documentListeners.get(type) || []) listener(event);
    },
    dispatchWindow(type, event) {
      for (const { listener } of windowListeners.get(type) || []) listener(event);
    },
    getWindowListeners(type) {
      return windowListeners.get(type) || [];
    },
    findByClass(className, node = body) {
      if (node.className === className) return node;
      for (const child of node.children || []) {
        const found = harness.findByClass(className, child);
        if (found) return found;
      }
      return null;
    }
  };
  const window = {
    document,
    navigator,
    HTMLInputElement: { prototype: inputPrototype },
    location: {
      search,
      href: `http://127.0.0.1:8765/${search}`,
      origin: 'http://127.0.0.1:8765'
    },
    caches: { keys: async () => cacheNames },
    console,
    addEventListener(type, listener, options) {
      const callbacks = windowListeners.get(type) || [];
      callbacks.push({ listener, options });
      windowListeners.set(type, callbacks);
    }
  };
  const context = {
    window,
    URL,
    URLSearchParams,
    console
  };
  vm.runInNewContext(source, context, { filename: 'camera-diagnostics.js' });
  harness.window = window;
  return harness;
}

function getDiagnosticEntries(harness) {
  return JSON.parse(JSON.stringify(harness.window.CameraDiagnostics.getEntries()));
}

function findEntry(harness, type) {
  return getDiagnosticEntries(harness).find(entry => entry.type === type);
}

async function initialize(harness) {
  harness.dispatchDocument('DOMContentLoaded', {});
  await Promise.resolve();
  await Promise.resolve();
}

test('diagnostics are inactive unless the exact query parameter is enabled', () => {
  const harness = makeHarness({ search: '?cameraDiag=true' });
  assert.equal(harness.window.CameraDiagnostics, undefined);
  assert.equal(harness.inputPrototype.click.name, 'click');
  assert.equal(harness.navigator.mediaDevices.getUserMedia, harness.originalGetUserMedia);
  assert.deepEqual(harness.document.getListeners('click'), []);
  assert.deepEqual(harness.getWindowListeners('click'), []);
});

test('early capture records real click target and main script version', async () => {
  const harness = makeHarness();
  const parent = makeElement('div');
  parent.id = 'messageAttachmentMenu';
  const button = makeElement('button');
  button.id = 'chooseMessageCamera';
  button.className = 'camera-button';
  parent.appendChild(button);
  harness.dispatchDocument('pointerdown', {
    type: 'pointerdown',
    target: button,
    isTrusted: true,
    pointerType: 'mouse',
    button: 0
  });
  harness.dispatchDocument('click', { target: button, isTrusted: true });

  harness.dispatchDocument('load', {
    type: 'load',
    target: harness.document.scripts.find(script => script.src.includes('/js/script.js'))
  });
  await initialize(harness);

  const click = getDiagnosticEntries(harness).find(entry => (
    entry.type === 'click' && entry.details.eventType === 'click'
  ));
  assert.equal(click.details.target.id, 'chooseMessageCamera');
  assert.equal(click.details.parent.id, 'messageAttachmentMenu');
  assert.equal(click.details.trusted, true);
  assert.ok(getDiagnosticEntries(harness).some(entry => (
    entry.type === 'click'
    && entry.details.eventType === 'pointerdown'
    && entry.details.pointerType === 'mouse'
  )));
  const mainScript = findEntry(harness, 'main-script');
  assert.equal(mainScript.details.scripts[0].version, '20261210a');
  assert.equal(mainScript.details.scripts[0].loadStatus, 'loaded');
  assert.deepEqual(findEntry(harness, 'cache-storage').details.cacheNames, ['carnet-v152']);
  const report = JSON.parse(harness.window.CameraDiagnostics.getReport());
  assert.equal(report.runtime.moduleActive, true);
  assert.equal(report.runtime.panelInitialized, true);
  assert.equal(report.runtime.diagnosticScripts[0].version, '20261209d');
  assert.equal(report.runtime.diagnosticScripts[0].loadStatus, 'executed');
  assert.deepEqual(report.runtime.eventListeners, {
    window: { click: true, pointerdown: true },
    document: { click: true, pointerdown: true }
  });
  assert.equal(report.runtime.pageOrigin, 'http://127.0.0.1:8765');
  assert.equal(report.runtime.mainScripts[0].url, 'http://127.0.0.1:8765/js/script.js?v=20261210a');
  assert.equal(report.runtime.serviceWorkerController, 'http://127.0.0.1:8765/service-worker.js');
  assert.equal(harness.document.documentElement.attributes['data-camera-diagnostics-active'], 'true');
});

test('capture on window and document counts clicks independently and identifies both attachment buttons', async () => {
  const harness = makeHarness();
  await initialize(harness);
  const parent = makeElement('div');
  parent.id = 'messageAttachmentMenu';
  const photosButton = makeElement('button');
  photosButton.id = 'chooseMessagePhotos';
  const cameraButton = makeElement('button');
  cameraButton.id = 'chooseMessageCamera';
  parent.append(photosButton, cameraButton);

  for (const button of [photosButton, cameraButton]) {
    for (const type of ['pointerdown', 'click']) {
      const event = {
        type,
        target: button,
        isTrusted: true,
        pointerType: 'mouse',
        button: 0
      };
      harness.dispatchWindow(type, event);
      harness.dispatchDocument(type, event);
    }
  }

  for (const target of ['window', 'document']) {
    const listeners = target === 'window'
      ? harness.getWindowListeners.bind(harness)
      : harness.document.getListeners.bind(harness.document);
    for (const type of ['pointerdown', 'click']) {
      assert.ok(listeners(type).some(({ options }) => options === true), `${target} ${type} capture listener`);
    }
  }

  const entries = getDiagnosticEntries(harness);
  for (const buttonId of ['chooseMessagePhotos', 'chooseMessageCamera']) {
    assert.ok(entries.some(entry => (
      entry.type === 'click'
      && entry.details.eventType === 'click'
      && entry.details.target.id === buttonId
    )), `click logged for ${buttonId}`);
  }
  assert.match(harness.findByClass('camera-diagnostics-activity').textContent, /pointerdown : 2 · clics : 2/);
  const report = JSON.parse(harness.window.CameraDiagnostics.getReport());
  assert.deepEqual(report.activity, { pointerdownCount: 2, clickCount: 2 });
  assert.equal(report.runtime.eventListeners.window.click, true);
  assert.equal(report.runtime.eventListeners.document.click, true);
});

test('diagnostics load before app scripts and their assets are precached at matching versions', () => {
  const diagnosticScriptPosition = html.indexOf('js/camera-diagnostics.js?v=20261209d');
  const firstApplicationScriptPosition = html.indexOf('vendor/supabase-js-2.120.0.js');
  assert.ok(diagnosticScriptPosition >= 0);
  assert.ok(diagnosticScriptPosition < firstApplicationScriptPosition);
  assert.match(html, /css\/style\.css\?v=20261210c/);
  assert.match(serviceWorker, /'\/js\/camera-diagnostics\.js\?v=20261209d'/);
  assert.match(serviceWorker, /'\/css\/style\.css\?v=20261210c'/);
  for (const className of [
    'camera-diagnostics-panel',
    'camera-diagnostics-actions',
    'camera-diagnostics-log'
  ]) {
    assert.ok(css.includes(`.${className}`), `missing diagnostic panel style: ${className}`);
  }
  assert.match(css, /\.camera-diagnostics-panel\s*\{[^}]*pointer-events:\s*none/);
  assert.match(css, /\.camera-diagnostics-actions button\s*\{[^}]*pointer-events:\s*auto/);
});

test('file input click preserves the native return value while capturing its stack', async () => {
  const harness = makeHarness();
  await initialize(harness);
  const fileInput = Object.assign(Object.create(harness.inputPrototype), {
    type: 'file',
    id: 'messagePhotosInput'
  });

  function invokePhotosPicker() {
    return fileInput.click();
  }

  assert.equal(invokePhotosPicker(), 'native:messagePhotosInput');
  assert.deepEqual(harness.nativeClickCalls, ['messagePhotosInput']);
  const entry = findEntry(harness, 'file-input-click');
  assert.equal(entry.details.inputId, 'messagePhotosInput');
  assert.equal(entry.details.inputType, 'file');
  assert.match(entry.details.stack, /invokePhotosPicker/);
});

test('camera getUserMedia preserves its original promise and records sanitized results', async () => {
  let resolveRequest;
  const originalPromise = new Promise(resolve => { resolveRequest = resolve; });
  const harness = makeHarness({ gum: () => originalPromise });
  await initialize(harness);

  const request = harness.navigator.mediaDevices.getUserMedia({
    video: { deviceId: 'private-device-id', facingMode: 'environment' },
    audio: false
  });
  assert.equal(request, originalPromise);
  resolveRequest({ getTracks: () => [{ kind: 'video' }] });
  await request;
  await Promise.resolve();

  const call = findEntry(harness, 'getUserMedia-call');
  assert.equal(call.details.parameters[0].video.deviceId, '[redacted]');
  assert.equal(call.details.parameters[0].video.facingMode, 'environment');
  assert.match(call.details.stack, /getUserMedia/);
  assert.equal(findEntry(harness, 'getUserMedia-result').details.status, 'success');
});

test('camera rejection is unchanged and diagnosed without invoking a file picker', async () => {
  const cameraError = Object.assign(new Error('Camera permission was denied'), {
    name: 'NotAllowedError'
  });
  const originalPromise = Promise.reject(cameraError);
  const harness = makeHarness({ gum: () => originalPromise });
  await initialize(harness);

  const returnedPromise = harness.navigator.mediaDevices.getUserMedia({ video: true });
  assert.equal(returnedPromise, originalPromise);
  await assert.rejects(returnedPromise, error => error === cameraError);
  await Promise.resolve();

  assert.deepEqual(harness.nativeClickCalls, []);
  const result = findEntry(harness, 'getUserMedia-result');
  assert.equal(result.details.status, 'error');
  assert.equal(result.details.error.name, 'NotAllowedError');
  assert.equal(findEntry(harness, 'file-input-click'), undefined);
});

test('file changes record only the input identity and count, never file names or content', async () => {
  const harness = makeHarness();
  await initialize(harness);
  const input = {
    nodeType: 1,
    tagName: 'INPUT',
    id: 'messagePhotosInput',
    className: 'photos-input',
    type: 'file',
    files: [{ name: 'private-photo-name.jpg', content: 'private-photo-content' }]
  };
  harness.dispatchDocument('change', { target: input });

  const report = harness.window.CameraDiagnostics.getReport();
  assert.equal(findEntry(harness, 'file-input-change').details.selectedFileCount, 1);
  assert.equal(report.includes('private-photo-name.jpg'), false);
  assert.equal(report.includes('private-photo-content'), false);
});

test('diagnostic controls copy and clear the report', async () => {
  const harness = makeHarness();
  await initialize(harness);
  const actions = harness.findByClass('camera-diagnostics-actions');
  assert.ok(actions);
  const [copyButton, clearButton] = actions.children;

  copyButton.getListeners('click')[0]();
  await Promise.resolve();
  assert.match(harness.copiedReport, /cameraDiag=1/);

  clearButton.getListeners('click')[0]();
  assert.deepEqual(getDiagnosticEntries(harness), []);
});

test('JavaScript errors and unhandled rejections are recorded and clear is available', async () => {
  const harness = makeHarness();
  await initialize(harness);
  harness.dispatchWindow('error', {
    message: 'A script failed',
    filename: 'https://example.test/js/script.js',
    lineno: 42,
    colno: 7,
    error: new Error('A script failed')
  });
  harness.dispatchWindow('unhandledrejection', {
    reason: new Error('An asynchronous operation failed')
  });
  assert.ok(findEntry(harness, 'javascript-error'));
  assert.ok(findEntry(harness, 'unhandled-rejection'));

  harness.window.CameraDiagnostics.clear();
  assert.deepEqual(getDiagnosticEntries(harness), []);
});
