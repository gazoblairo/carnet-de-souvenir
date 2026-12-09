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
  const mainScript = {
    tagName: 'SCRIPT',
    src: 'https://example.test/js/script.js?v=20261209o'
  };
  const document = {
    body,
    scripts: [mainScript],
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
  const cacheNames = ['carnet-v143'];
  const mediaDevices = { getUserMedia: originalGetUserMedia };
  const navigator = {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/130.0',
    platform: 'Win32',
    maxTouchPoints: 0,
    userAgentData: { platform: 'Windows', mobile: false },
    mediaDevices,
    serviceWorker: {
      controller: {
        scriptURL: 'https://example.test/service-worker.js',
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
      for (const listener of windowListeners.get(type) || []) listener(event);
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
      href: `https://example.test/${search}`
    },
    caches: { keys: async () => cacheNames },
    console,
    addEventListener(type, listener) {
      const callbacks = windowListeners.get(type) || [];
      callbacks.push(listener);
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

  harness.dispatchDocument('load', { type: 'load', target: harness.document.scripts[0] });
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
  assert.equal(mainScript.details.scripts[0].version, '20261209o');
  assert.equal(mainScript.details.scripts[0].loadStatus, 'loaded');
  assert.deepEqual(findEntry(harness, 'cache-storage').details.cacheNames, ['carnet-v143']);
  assert.equal(harness.window.CameraDiagnostics.getReport().includes('service-worker.js'), true);
});

test('diagnostics load before app scripts and their assets are precached at matching versions', () => {
  const diagnosticScriptPosition = html.indexOf('js/camera-diagnostics.js?v=20261209a');
  const firstApplicationScriptPosition = html.indexOf('vendor/supabase-js-2.120.0.js');
  assert.ok(diagnosticScriptPosition >= 0);
  assert.ok(diagnosticScriptPosition < firstApplicationScriptPosition);
  assert.match(html, /css\/style\.css\?v=20261209j/);
  assert.match(serviceWorker, /'\/js\/camera-diagnostics\.js\?v=20261209a'/);
  assert.match(serviceWorker, /'\/css\/style\.css\?v=20261209j'/);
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
