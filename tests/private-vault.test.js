const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'js', 'personal-media.js'), 'utf8');
const floating = fs.readFileSync(path.join(root, 'js', 'personal-media-floating.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

test('the private albums gate uses a circular 0–9 dial with four visual indicators', () => {
  assert.match(html, /data-private-vault-screen/);
  assert.match(html, /data-private-vault-dial/);
  assert.match(html, /data-private-vault-indicators[\s\S]*<i><\/i><i><\/i><i><\/i><i><\/i>/);
  assert.match(source, /for\(let digit=0;digit<=9;digit\+\+\)/);
  assert.match(source, /button\.style\.left=.*Math\.cos\(angle\)/);
  assert.match(html, /data-private-vault-number-ring/);
  assert.match(source, /privateVaultNumberRing\.append\(button\)/);
  assert.match(source, /privateVaultDigits\.length>=4/);
  assert.doesNotMatch(html, /type="number"[^>]*private-vault/);
  assert.doesNotMatch(html, /Mot de passe oublié|Code de secours|Réinitialiser mon code/i);
});

test('the four-digit code is stored only as a per-user PBKDF2/AES-GCM verifier', () => {
  assert.match(source, /privateVaultCredential:\{version:1,kdf:'PBKDF2-SHA-256',iterations:250000,salt:\[\.\.\.salt\],challenge:\[\.\.\.challenge\],marker/);
  assert.match(source, /derive\(pin,salt\)/);
  assert.match(source, /scopeApi\(\)\?\.write\('mediaFeatures'/);
  assert.match(source, /privateVaultUnlocked=false/);
  assert.match(source, /carnet:private-vault-close/);
  assert.match(floating, /requestedFeature === 'private'\) window\.dispatchEvent\(new Event\('carnet:private-vault-open'\)\)/);
  assert.match(floating, /carnet:private-vault-close/);
  assert.match(source, /indexedDB\.open\(`carnet-private-media-v1-\$\{encodeURIComponent\(user\)\}`/);
});

test('PBKDF2 code verification survives JSON storage and rejects a wrong PIN', async () => {
  const startDerive = source.indexOf('  async function derive(');
  const endDerive = source.indexOf('\n  const seal', startDerive);
  const startSeal = endDerive + 1;
  const endSeal = source.indexOf('\n  function asBytes', startSeal);
  const startBytes = endSeal + 1;
  const endBytes = source.indexOf('\n  const open', startBytes);
  const startOpen = endBytes + 1;
  const endOpen = source.indexOf('\n', startOpen);
  assert.ok(startDerive >= 0 && endOpen > startOpen);
  const helpers = vm.runInNewContext(`${source.slice(startDerive, endDerive)}\n${source.slice(startSeal, endSeal)}\n${source.slice(startBytes, endBytes)}\n${source.slice(startOpen, endOpen)}\n({derive,seal,open})`, {
    crypto: webcrypto, TextEncoder, Uint8Array, ArrayBuffer
  });
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const challenge = webcrypto.getRandomValues(new Uint8Array(32));
  const key = await helpers.derive('0000', salt);
  const marker = await helpers.seal(key, challenge);
  const persisted = JSON.parse(JSON.stringify({ salt: [...salt], challenge: [...challenge], marker: { iv: [...marker.iv], cipher: [...marker.cipher] } }));
  const reopenedKey = await helpers.derive('0000', new Uint8Array(persisted.salt));
  assert.deepEqual([...new Uint8Array(await helpers.open(reopenedKey, persisted.marker))], [...challenge]);
  const legacyMarker = JSON.parse(JSON.stringify(marker));
  assert.deepEqual([...new Uint8Array(await helpers.open(reopenedKey, legacyMarker))], [...challenge], 'older IndexedDB markers serialized as numeric-key objects remain readable');
  const wrongKey = await helpers.derive('1234', new Uint8Array(persisted.salt));
  await assert.rejects(helpers.open(wrongKey, persisted.marker));
});

test('wrong codes clear the four indicators and run the red lock error animation', () => {
  assert.match(source, /privateVaultDigits=\[\];privateVaultBusy=true;const indicators/);
  assert.match(source, /privateVaultStage==='unlock'\?'Code incorrect/);
  assert.match(source, /screen\.classList\.add\('is-error'\)/);
  assert.match(css, /private-vault-screen\.is-error/);
  assert.match(css, /@keyframes private-vault-lock-blink/);
});

test('each selected digit rotates the number ring before the stored four-digit sequence is verified', () => {
  assert.match(source, /async function rotatePrivateVaultDial\(digit, selectionIndex\)/);
  assert.match(source, /ring\.animate\(\[\{transform:`rotate\(\$\{from\}deg\)`\},\{transform:`rotate\(\$\{target\}deg\)`\}\]/);
  assert.match(source, /duration:selectionIndex===3\?980:850/);
  assert.match(source, /await new Promise\(resolve=>setTimeout\(resolve,150\)\)/);
  assert.match(source, /await rotatePrivateVaultDial\(digit,selectionIndex\)/);
  assert.match(source, /const pin=privateVaultDigits\.join\(''\)/);
  assert.match(source, /async function finishPrivateVaultDial\(\)/);
  assert.match(source, /classList\.add\('is-docking'\)/);
  assert.match(css, /\.private-vault-number-ring\{position:absolute;[^}]*transform-style:preserve-3d/);
  assert.match(css, /\.private-vault-number-ring \.private-vault-digit\{[^}]*translateZ\(12px\)/);
});

test('PIN changes remain behind the vault and the retired password-per-album interface is gone', () => {
  assert.match(source, /if\(!privateVaultUnlocked\)return;privateVaultUnlocked=false;privateVaultStage='change'/);
  assert.match(source, /stage==='changeConfirm'/);
  assert.match(source, /async function derive\(password, salt, iterations=250000\)/);
  assert.doesNotMatch(source + html + css, /privateAlbumForm|data-open-album|data-rename-album|private-album-dialog|private-legacy-albums/);
});

function makeVaultFlowHarness({ stage = 'create', credential = null, unlocked = false } = {}) {
  const start = source.indexOf('  async function selectPrivateVaultDigit(');
  const end = source.indexOf('  function buildChestSelector', start);
  assert.ok(start >= 0 && end > start);
  const statuses = { textContent: '', dataset: {}, removeAttribute(name) { delete this.dataset[name]; } };
  const classNames = new Set();
  const classList = { add: name => classNames.add(name), remove: name => classNames.delete(name), toggle: (name, value) => value ? classNames.add(name) : classNames.delete(name) };
  const digitButton = { classList: { add() {}, remove() {} } };
  const dial = { querySelector: () => digitButton };
  const document = { querySelector: selector => selector === '[data-private-vault-dial]' ? dial : selector === '[data-private-vault-status]' ? statuses : selector === '[data-private-vault-indicators]' ? { children: [], querySelectorAll: () => [], setAttribute() {} } : { classList } };
  const timers = [];
  const harnessSource = `
    let privateVaultActive=true,privateVaultUnlocked=${JSON.stringify(unlocked)},privateVaultStage=${JSON.stringify(stage)},privateVaultDigits=[],privateVaultDraftPin='',privateVaultBusy=false,privateVaultResetTimer=null;
    let storedCredential=${JSON.stringify(credential)},lastError='';
    const privateVaultCredential=()=>storedCredential;
    const scopeApi=()=>({getContext:()=>({userId:'account-a'}),isCurrent:()=>true});
    const savePrivateVaultCode=async pin=>{storedCredential=pin};
    const verifyPrivateVaultCode=async(pin,value)=>pin===value;
    const rotatePrivateVaultDial=async()=>true,finishPrivateVaultDial=async()=>true;
    const updatePrivateVaultScreen=()=>{};
    const showPrivateVaultError=message=>{privateVaultDigits=[];privateVaultBusy=false;lastError=message};
    const read=()=>({}),render=()=>{},showError=error=>{throw error};
    ${source.slice(start, end)}
    ({select:selectPrivateVaultDigit,state:()=>({stage:privateVaultStage,credential:storedCredential,unlocked:privateVaultUnlocked,digits:[...privateVaultDigits],draft:privateVaultDraftPin,busy:privateVaultBusy,error:lastError})})`;
  const api = vm.runInNewContext(harnessSource, {
    document, crypto: webcrypto, Uint8Array, ArrayBuffer, TextEncoder,
    setTimeout: (callback, delay) => { timers.push({ callback, delay }); return timers.length; }, clearTimeout() {}
  });
  return { ...api, timers };
}

async function enterDigits(harness, code) { for (const digit of code) await harness.select(digit); }

test('setup confirmation, mismatch reset, automatic unlock, and PIN change follow the four-digit flow', async () => {
  const mismatch = makeVaultFlowHarness();
  await enterDigits(mismatch, '0000');
  assert.equal(mismatch.state().stage, 'confirm');
  await enterDigits(mismatch, '1234');
  assert.equal(mismatch.state().stage, 'create');
  assert.equal(mismatch.state().credential, null);
  assert.match(mismatch.state().error, /ne correspondent pas/);

  const firstUse = makeVaultFlowHarness();
  await enterDigits(firstUse, '0000');
  await enterDigits(firstUse, '0000');
  assert.equal(firstUse.state().credential, '0000');
  assert.equal(firstUse.state().unlocked, false);
  firstUse.timers.find(timer => timer.delay === 520).callback();
  assert.equal(firstUse.state().unlocked, true);

  const change = makeVaultFlowHarness({ stage: 'change', credential: '1234', unlocked: false });
  await enterDigits(change, '0000');
  assert.equal(change.state().stage, 'changeConfirm');
  await enterDigits(change, '0001');
  assert.equal(change.state().credential, '1234', 'a mismatched confirmation retains the old PIN');
  assert.equal(change.state().stage, 'change');
  await enterDigits(change, '0000');
  await enterDigits(change, '0000');
  assert.equal(change.state().credential, '0000');
});

test('incorrect unlock is rejected and user-scoped storage keys remain isolated', async () => {
  const unlock = makeVaultFlowHarness({ stage: 'unlock', credential: '1234' });
  await enterDigits(unlock, '9876');
  assert.equal(unlock.state().unlocked, false);
  assert.match(unlock.state().error, /Code incorrect/);
  assert.equal(unlock.state().digits.length, 0);
  const localScope = fs.readFileSync(path.join(root, 'js', 'local-data-scope.js'), 'utf8');
  assert.match(localScope, /return `\$\{PREFIX\}:\$\{encodeURIComponent\(userId\)\}:\$\{name\}`/);
  assert.match(css, /private-vault-dial\{position:relative[\s\S]*aspect-ratio:1/);
  assert.match(css, /@media\(max-width:480px\)\{\.private-vault-screen/);
});
