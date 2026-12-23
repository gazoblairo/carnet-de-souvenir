const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the global viewport prevents manual page zoom without disabling native scrolling', () => {
  const viewport = html.match(/<meta\s+name=["']viewport["']\s+content=["']([^"']+)["']/i)?.[1];
  assert.ok(viewport, 'a global viewport declaration is present');
  assert.match(viewport, /maximum-scale\s*=\s*1/i);
  assert.match(viewport, /user-scalable\s*=\s*no/i);

  const globalRule = css.match(/(?:^|\n)\*,\s*\*::before,\s*\*::after\s*\{([^}]*)\}/i)?.[1] || '';
  assert.match(globalRule, /touch-action\s*:\s*pan-x\s+pan-y\s*;/i, 'all page and nested scrolling targets allow panning but not browser zoom');
  const touchActions = [...css.matchAll(/touch-action\s*:\s*([^;]+);/gi)].map(match => match[1].trim().toLowerCase());
  assert.ok(touchActions.length > 0);
  assert.ok(touchActions.every(value => !/(?:^|\s)(?:auto|manipulation|pinch-zoom)(?:\s|$)/.test(value)), 'no component re-enables pinch or double-tap zoom');
  assert.match(css, /html\s*\{[^}]*touch-action\s*:\s*pan-x\s+pan-y\s*;/i);
  assert.match(css, /body\s*\{[^}]*touch-action\s*:\s*pan-x\s+pan-y\s*;/i);

  for (const source of [read('js/script.js'), read('js/calls.js'), read('js/app-lock.js'), read('js/phone-auth.js')]) {
    assert.doesNotMatch(source, /(?:meta\[name\s*=\s*['\"]viewport|createElement\(\s*['\"]meta|touchAction\s*=|style\.zoom\s*=|visualViewport\.scale\s*=)/i, 'application scripts must not restore browser page zoom');
  }
});

test('the PWA offline shell ships the same no-zoom stylesheet under a fresh cache version', () => {
  const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  assert.match(html, /css\/style\.css\?v=20261223b/);
  assert.match(worker, /CACHE_NAME = 'carnet-v188'/);
  assert.match(worker, /'\/css\/style\.css\?v=20261223b'/);
});

test('the real messaging action bar remains, while legacy and search toolbars stay absent or hidden', () => {
  assert.match(html, /<header\s+class=["']messages-chat-header["']/i);
  assert.match(html, /id=["']messagesBackBtn["']/i);
  assert.match(html, /id=["']messagesCallTrigger["']/i);
  assert.doesNotMatch(html, /class=["'][^"']*messages-v2-header/i);

  const toolsRule = css.match(/#messages\s+\.messages-v2-tools\s*,\s*#messages\s+\.messages-v2-gate\s*\{([^}]*)\}/i)?.[1] || '';
  assert.match(toolsRule, /display\s*:\s*none\s*!important/i);
});








