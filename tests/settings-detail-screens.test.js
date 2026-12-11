const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');

const categories = ['appearance', 'notifications', 'privacy', 'storage', 'accessibility', 'info', 'account'];

test('chaque sous-page de paramètres garde son en-tête, son retour et son contenu', () => {
  for (const category of categories) {
    const page = html.match(new RegExp(`<section class="settings-category-page" id="settingsPage${category[0].toUpperCase()}${category.slice(1)}"[\\s\\S]*?<\\/section>\\s*<section class="settings-category-page"|<section class="settings-category-page" id="settingsPage${category[0].toUpperCase()}${category.slice(1)}"[\\s\\S]*?\\n\\s*<\\/section>`, 'i'))?.[0];
    assert.ok(page, `la page ${category} existe`);
    assert.match(page, /class="settings-page-header"/);
    assert.match(page, /data-settings-back/);
    assert.match(page, /class="settings-page-content"/);
    assert.match(html, new RegExp(`data-settings-open-category="${category}"`));
  }
});

test('le style des détails est partagé, adaptatif et respecte les thèmes et le mouvement réduit', () => {
  assert.match(css, /#plus \.settings-category-page\s*\{/);
  assert.match(css, /#plus \.settings-page-header\s*\{[^}]*var\(--bg-card\)/s);
  assert.match(css, /#plus \.settings-page-back:hover/);
  assert.match(css, /#plus \.settings-page-content > \.feature-card/);
  assert.match(css, /#plus \.settings-category-page :is\(select, textarea/);
  assert.match(css, /#messages \.messages-settings-panel/);
  assert.match(css, /#messages \.messages-settings-tab\.is-active/);
  assert.match(css, /@media \(max-width: 640px\)\s*\{[^}]*#plus \.settings-page-header/s);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*#plus \.settings-page-back/s);
});

test('les boutons de détail conservent leur navigation et leur retour existants', () => {
  assert.match(script, /function openSettingsCategory\(category, focusHeading = true\)/);
  assert.match(script, /function closeSettingsCategoryPage\(returnFocus = true\)/);
  assert.match(script, /event\.target\.closest\('\[data-settings-back\]'\)/);
  assert.match(script, /document\.querySelector\(`\[data-settings-open-category="\$\{category\}"\]`\)\?\.focus\(\)/);
});
