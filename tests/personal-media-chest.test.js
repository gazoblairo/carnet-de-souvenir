const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const moduleSource = fs.readFileSync(path.join(root, 'js', 'personal-media.js'), 'utf8');
const appSource = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

test('le coffre propose les photos natives, les lettres, et une musique d’ambiance facultative', () => {
  assert.match(moduleSource, /data-selector-tab="photos"/);
  assert.match(moduleSource, /data-selector-tab="letter"/);
  assert.match(moduleSource, /data-native-photo-picker/);
  assert.match(moduleSource, /data-memory-title/);
  assert.match(moduleSource, /data-memory-description/);
  assert.match(moduleSource, /data-letter-body/);
  assert.match(moduleSource, /data-ambience-enabled/);
  assert.match(moduleSource, /data-ambience-track/);
  assert.match(moduleSource, /data-selector-confirm/);
  assert.match(moduleSource, /data-photo-picker-confirm/);
  assert.match(moduleSource, /data-photo-picker-cancel/);
  assert.match(moduleSource, /data-open-native-gallery/);
  assert.match(moduleSource, /data-selected-photo-count/);
  assert.match(moduleSource, /chest-source-thumbnail/);
  assert.match(moduleSource, /data-selector-cancel/);
  assert.match(moduleSource, /data-selection-preview/);
  assert.match(moduleSource, /role="tablist"/);
  assert.match(appSource, /listAudioTracks:[\s\S]*getStoredAudios\(\)/);
  assert.match(appSource, /listPhotos:[\s\S]*getGallery\(\)/);
  assert.match(appSource, /importFiles:[\s\S]*importGalleryFiles\(/);
});

test('la sélection interne permet les multi-sélections, annule sans supprimer les originaux et confirme avant l’enregistrement', async () => {
  const functionStart = moduleSource.indexOf('  async function openChestSelector(');
  const functionEnd = moduleSource.indexOf('\n  function showChestSavedConfirmation', functionStart);
  const toastStart = functionEnd + 1;
  const toastEnd = moduleSource.indexOf('\n  async function openChestMemory', toastStart);
  const selectorSource = moduleSource.slice(functionStart, functionEnd);
  const toastSource = moduleSource.slice(toastStart, toastEnd);
  assert.ok(functionStart >= 0 && functionEnd > functionStart && toastEnd > toastStart);

  const createElement = () => {
    const element = {
      open: false, hidden: false, value: '', checked: false, required: false, disabled: false,
      textContent: '', innerHTML: '', dataset: {}, attributes: {}, handlers: {}, className: '',
      addEventListener(type, handler) { this.handlers[type] = handler; },
      setAttribute(name, value) { this.attributes[name] = value; this[name] = value; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      replaceChildren() { this.innerHTML = ''; },
      showModal() { this.open = true; },
      close() { this.open = false; }
    };
    element.classList = { toggle() {} };
    return element;
  };
  const photoTab = createElement(); photoTab.dataset.selectorTab = 'photos';
  const letterTab = createElement(); letterTab.dataset.selectorTab = 'letter';
  const photoPanel = createElement(); photoPanel.dataset.selectorPanel = 'photos';
  const letterPanel = createElement(); letterPanel.dataset.selectorPanel = 'letter';
  const status = createElement();
  const titleInput = createElement();
  const descriptionInput = createElement();
  const letterInput = createElement();
  const ambienceEnabled = createElement();
  const ambienceSelect = createElement();
  const selectionPreview = createElement();
  const composerPhotoCount = createElement();
  const openPickerButton = createElement();
  const saveButton = createElement();
  const dialog = createElement();
  dialog.querySelectorAll = selector => selector === '[data-selector-tab]' ? [photoTab, letterTab] : selector === '[data-selector-panel]' ? [photoPanel, letterPanel] : [];
  dialog.querySelector = selector => ({
    '[data-selector-title]': createElement(),
    '.chest-selector-status': status,
    '[data-memory-title]': titleInput,
    '[data-memory-description]': descriptionInput,
    '[data-letter-body]': letterInput,
    '[data-ambience-enabled]': ambienceEnabled,
    '[data-ambience-track]': ambienceSelect,
    '[data-selection-preview]': selectionPreview,
    '[data-composer-photo-count]': composerPhotoCount,
    '[data-open-photo-picker]': openPickerButton,
    '[data-selector-confirm]': saveButton,
    '[data-selector-tab][aria-selected="true"]': photoTab.attributes['aria-selected'] === 'true' ? photoTab : letterTab
  })[selector] || null;
  const photoChoices = createElement();
  const nativePhotoPicker = createElement();
  const pickerCount = createElement();
  const pickerLabel = createElement();
  const pickerStatus = createElement();
  const pickerConfirm = createElement();
  const pickerCancel = createElement();
  const pickerClose = createElement();
  const nativeGalleryButton = createElement();
  const photoPicker = createElement();
  photoPicker.querySelector = selector => ({
    '[data-gallery-photo-choices]': photoChoices,
    '[data-native-photo-picker]': nativePhotoPicker,
    '[data-selected-photo-count]': pickerCount,
    '[data-selected-photo-label]': pickerLabel,
    '[data-photo-picker-status]': pickerStatus,
    '[data-photo-picker-confirm]': pickerConfirm,
    '[data-photo-picker-cancel]': pickerCancel,
    '[data-photo-picker-close]': pickerClose,
    '[data-open-native-gallery]': nativeGalleryButton
  })[selector] || null;
  const data = { chests: [{ id: 'chest-1', name: 'Nos instants', mode: 'free', memories: [] }] };
  const photos = [{ id: 'photo-1', name: 'Lever du soleil' }, { id: 'photo-2', name: 'Notre balade' }];
  const photoRecords = new Map(photos.map(photo => [photo.id, { ...photo, src: `data:image/jpeg;base64,${photo.id}` }]));
  const context = { userId: 'user-1' };
  let renderCount = 0;
  const appended = [];
  const scope = { getContext: () => context, isCurrent: () => true };
  const window = {
    PersonalMediaLibrary: { listPhotos: () => photos, listAudioTracks: async () => [] },
    PersonalMediaGallery: { list: () => [...photoRecords.values()], findPhoto: photoId => photoRecords.get(String(photoId)) },
    setTimeout() {}
  };
  const document = { body: { append: element => appended.push(element) }, createElement };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const memoryKey = memory => memory?.kind === 'photo' ? `photo:${memory.photoId ?? memory.id ?? ''}` : `${memory?.kind || ''}:${memory?.id ?? ''}`;
  const chestIsLocked = chest => chest?.mode === 'timed' && Date.now() < new Date(chest.openAt).getTime();
  const contextForVm = {
    window, document, Date, Map, Set, String, Number, Array, JSON, Math, esc, memoryKey, chestIsLocked,
    scopeApi: () => scope,
    read: () => data,
    write: value => { Object.assign(data, value); },
    id: (() => { let nextId = 0; return () => `memory-${++nextId}`; })(),
    showError: error => { throw error; },
    buildChestSelector: () => dialog,
    buildChestPhotoPicker: () => photoPicker,
    render: () => { renderCount++; }
  };
  const openChestSelector = vm.runInNewContext(`${selectorSource}\n${toastSource}\nopenChestSelector`, contextForVm);
  await openChestSelector('chest-1');
  openPickerButton.onclick();
  const makeCheckbox = photo => {
    const wrapper = createElement();
    const checkbox = createElement();
    checkbox.dataset.photoId = photo.id;
    checkbox.dataset.photoName = photo.name;
    checkbox.checked = true;
    checkbox.closest = selector => selector === '[data-photo-id]' ? checkbox : wrapper;
    return { checkbox, wrapper };
  };
  const first = makeCheckbox(photos[0]);
  const second = makeCheckbox(photos[1]);
  photoChoices.onchange({ target: first.checkbox });
  photoChoices.onchange({ target: second.checkbox });
  assert.equal(pickerCount.textContent, '2');
  assert.equal(photoPicker.open, true);
  pickerConfirm.onclick();
  assert.equal(photoPicker.open, false);
  assert.match(selectionPreview.innerHTML, /Lever du soleil/);
  assert.match(selectionPreview.innerHTML, /Notre balade/);

  const remove = createElement(); remove.dataset.removeSelectedPhoto = 'photo-2';
  remove.closest = selector => selector === '[data-remove-selected-photo]' ? remove : null;
  selectionPreview.onclick({ target: remove });
  assert.equal(composerPhotoCount.textContent, '1 photo sélectionnée');
  openPickerButton.onclick();
  photoChoices.onchange({ target: second.checkbox });
  pickerCancel.onclick();
  assert.equal(composerPhotoCount.textContent, '1 photo sélectionnée', 'Annuler restaure le choix avant ouverture de la grille');
  openPickerButton.onclick();
  photoChoices.onchange({ target: second.checkbox });
  pickerConfirm.onclick();
  assert.equal(composerPhotoCount.textContent, '2 photos sélectionnées');

  titleInput.value = 'Notre promenade';
  descriptionInput.value = 'Un après-midi ensemble';
  saveButton.onclick();
  assert.equal(data.chests[0].memories.length, 2);
  assert.equal(data.chests[0].memories[0].title, 'Notre promenade');
  assert.equal(renderCount, 1);
  assert.equal(appended.length, 1, 'une confirmation est affichée après la sauvegarde');
  assert.match(appended[0].innerHTML, /2 souvenirs enregistrés/);
  assert.match(appended[0].innerHTML, /Retrouvez les dans le coffre/);

  const openerStart = moduleSource.indexOf('  async function openChestMemory(');
  const openerEnd = moduleSource.indexOf('\n  function renderChestCard(', openerStart);
  const readers = [];
  const readerDocument = { body: { append() {} }, createElement: () => { const reader = createElement(); readers.push(reader); return reader; } };
  const openChestMemory = vm.runInNewContext(moduleSource.slice(openerStart, openerEnd) + '\nopenChestMemory', {
    window, document: readerDocument, scopeApi: () => scope, read: () => data, chestIsLocked, esc
  });
  await openChestMemory('chest-1', data.chests[0].memories[0].id);
  assert.match(readers[0].innerHTML, /<img class="chest-reader-photo"/);
  assert.match(readers[0].innerHTML, /Notre promenade/);
  data.chests[0].memories.push({ id: 'letter-1', kind: 'letter', title: 'Ma lettre', text: 'Je t’aime encore' });
  await openChestMemory('chest-1', 'letter-1');
  assert.match(readers[1].innerHTML, /class="chest-reader-letter chest-reader-letter-only"/);
  assert.match(readers[1].innerHTML, /Je t’aime encore/);
});

test('la liste donne une action d’ouverture claire et explique la date sans dévoiler un coffre verrouillé', () => {
  const rendererStart = moduleSource.indexOf('  function renderChestCard(');
  const rendererEnd = moduleSource.indexOf('  function render() {', rendererStart);
  assert.ok(rendererStart >= 0 && rendererEnd > rendererStart);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const memoryKey = memory => memory?.kind === 'photo' ? `photo:${memory.photoId ?? memory.id ?? ''}` : `${memory?.kind || ''}:${memory?.id ?? ''}`;
  const chestIsLocked = chest => chest?.mode === 'timed' && Date.now() < new Date(chest.openAt).getTime();
  const renderChestCard = vm.runInNewContext(`${moduleSource.slice(rendererStart, rendererEnd)}\nrenderChestCard`, { esc, memoryKey, chestIsLocked });
  const photoId = 'photo-1';
  const unlocked = renderChestCard({
    id: 'free-1', name: 'Nos instants', mode: 'free', memories: [
      { id: 'memory-photo', kind: 'photo', photoId, title: 'Lever du soleil', description: 'Au bord de la mer', ambience: { name: 'Notre chanson', trackId: 'track-1' } },
      { id: 'memory-letter', kind: 'letter', title: 'Pour toi', description: 'Quelques mots', text: 'Je t’aime' }
    ]
  }, new Map([[photoId, { src: 'data:image/jpeg;base64,preview' }]]));
  assert.equal((unlocked.match(/class="chest-open-memory"/g) || []).length, 2);
  assert.match(unlocked, /Lever du soleil/);
  assert.match(unlocked, /Notre chanson/);
  assert.match(unlocked, /class="chest-open-memory"/);

  const future = new Date(Date.now() + 86400000);
  const locked = renderChestCard({ id: 'timed-1', name: 'À ouvrir bientôt', mode: 'timed', openAt: future.toISOString(), memories: [{ id: 'hidden-1', kind: 'letter', title: 'Caché' }] }, new Map());
  assert.match(locked, /Ouverture prévue le/);
  assert.match(locked, /Les souvenirs resteront inaccessibles jusqu’à cette date/);
  assert.doesNotMatch(locked, /Caché|data-open-chest-memory|Ajouter un souvenir/);
});

test('les coffres verrouillés ne révèlent pas leurs souvenirs et refusent l’ajout avant écriture', () => {
  assert.match(moduleSource, /if \(chestIsLocked\(chest\)\) return showError/);
  assert.match(moduleSource, /if \(chestIsLocked\(current\)\) return showError/);
  assert.match(moduleSource, /if \(!chestToUpdate \|\| chestIsLocked\(chestToUpdate\)\) return showError/);
  assert.match(moduleSource, /class="chest-lock-notice" role="status"/);
  assert.match(moduleSource, /Les souvenirs resteront inaccessibles jusqu’à cette date/);
  assert.match(moduleSource, /if \(!scope \|\| !chest \|\| chestIsLocked\(chest\)\)/);
});

test('la musique est liée au souvenir, le retrait préserve les originaux et la lecture s’arrête à la fermeture', () => {
  assert.match(moduleSource, /\{kind:'photo',id:id\(\),photoId:photo\.id,name:photo\.name,title,description,ambience\}/);
  assert.match(moduleSource, /\{kind:'letter',id:id\(\),title,description,text:letterInput\.value\.trim\(\),ambience\}/);
  assert.doesNotMatch(moduleSource, /\{kind:'audio',id:/);
  assert.doesNotMatch(moduleSource, /data-play-chest-audio/);
  assert.match(moduleSource, /const ambience = track \? \{trackId:String\(track\.id\),name:track\.name\} : null/);
  assert.match(moduleSource, /memory\.ambience\?\.trackId \? `<section class="chest-reader-soundtrack"/);
  assert.match(moduleSource, /trackId:String\(track\.id\),name:track\.name/);
  assert.match(moduleSource, /pauseAudioTrack\?\.\(trackId\)/);
  assert.match(moduleSource, /data-reader-audio-toggle/);
  assert.match(moduleSource, /data-reader-volume/);
  assert.match(moduleSource, /dialog\.showModal\(\)/);
  assert.match(moduleSource, /dialog\.addEventListener\('close',[\s\S]*pauseAudioTrack/);
  assert.match(moduleSource, /openChestMemory\(chestId, memoryId\)/);
  assert.match(moduleSource, /new Set\(\(chestToUpdate\.memories \|\| \[\]\)\.map\(memoryKey\)\)/);
  assert.match(moduleSource, /filter\(memory=>memoryKey\(memory\)!==removeButton\.dataset\.memoryKey\)/);
  assert.match(moduleSource, /L’original restera dans sa bibliothèque/);
  assert.match(appSource, /playAudioTrack:[\s\S]*await playTrack\(index\)/);
  assert.match(appSource, /pauseAudioTrack:[\s\S]*currentAudio\.pause\(\)/);
  assert.match(appSource, /await importGalleryFiles\(uniqueFiles, input, null\);[\s\S]*if \(input\) input\.value = ''/);
  assert.match(appSource, /pendingHashes\.has\(hash\)/);
  assert.match(moduleSource, /data-add-chest-memory=/);
});

test('la musique personnelle du téléphone est persistée par enveloppe et l’interface de lecture reste discrète', () => {
  assert.match(moduleSource, /audioPicker\.accept='audio\/\*'/);
  assert.match(moduleSource, /audioPicker\.click\(\)/);
  assert.doesNotMatch(moduleSource.slice(moduleSource.indexOf("addEventListener('click',e=>{const button=e.target.closest('[data-envelope-music]')"), moduleSource.indexOf("$('privateMediaCollection').addEventListener")), /listAudioTracks|prompt\(/);
  assert.match(moduleSource, /createObjectStore\('chestAudio'/);
  assert.match(moduleSource, /saveChestAudio\(\{id:audioId,blob:file,type:file\.type\}\)/);
  assert.match(moduleSource, /targetMemory\.localAudioId=audioId/);
  assert.match(moduleSource, /loadChestAudio\(memory\.localAudioId\)/);
  assert.match(moduleSource, /audio\.play\(\)\.then\(sync\)\.catch\(\(\)=>\{needsGesture=true;sync\(\);\}\)/);
  assert.match(moduleSource, /activeChestAudio\.audio\.pause\(\);activeChestAudio\.audio\.currentTime=0/);
  assert.match(moduleSource, /data-local-audio-retry/);
  assert.match(moduleSource, /memories\[0\]\?\.localAudioId\?'Remplacer la musique':'Associer une musique'/);
});

test('la galerie affiche six modèles et conserve le modèle sélectionné sur l’enveloppe', () => {
  for (const model of ['rose', 'champagne', 'passion', 'violet', 'floral', 'midnight']) {
    assert.match(moduleSource, new RegExp(`id:'${model}'`));
    assert.match(css, new RegExp(`envelope-model--${model}`));
  }
  assert.match(moduleSource, /Quelle enveloppe choisiras-tu pour ton souvenir \? 💌/);
  assert.match(moduleSource, /data-envelope-chooser-confirm/);
  assert.match(moduleSource, /envelopeModel:selectedEnvelopeModel/);
  assert.match(moduleSource, /envelopeArt\(chest\.envelopeModel\|\|'rose'\)/);

  const rendererStart = moduleSource.indexOf('  function renderChestCard(');
  const rendererEnd = moduleSource.indexOf('  function render() {', rendererStart);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const renderChestCard = vm.runInNewContext(`${moduleSource.slice(rendererStart, rendererEnd)}\nrenderChestCard`, {
    esc,
    memoryKey: memory => `${memory?.kind || ''}:${memory?.id ?? ''}`,
    chestIsLocked: () => false,
    envelopeArt: model => `<div class="envelope-art envelope-model--${model}"></div>`
  });
  const persisted = JSON.parse(JSON.stringify({ id: 'chest-a', name: 'Notre jour', mode: 'free', envelope: true, envelopeModel: 'midnight', memories: [{ id: 'memory-a', kind: 'chestPhoto' }] }));
  const rendered = renderChestCard(persisted, new Map());
  assert.match(rendered, /envelope-model--midnight/);
  assert.doesNotMatch(rendered, /envelope-model--rose/);
});

test('le coffre alterne entre formulaire et collection selon les souvenirs enregistrés', () => {
  const helperStart = moduleSource.indexOf('  function chestPresentation(');
  const helperEnd = moduleSource.indexOf('  function render() {', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const chestPresentation = vm.runInNewContext(`${moduleSource.slice(helperStart, helperEnd)}\nchestPresentation`);
  assert.deepEqual(JSON.parse(JSON.stringify(chestPresentation(false, false))), {
    isCreating: true, showForm: true, showCollection: false, showAddButton: false, showCancelButton: false
  });
  assert.deepEqual(JSON.parse(JSON.stringify(chestPresentation(true, false))), {
    isCreating: false, showForm: false, showCollection: true, showAddButton: true, showCancelButton: false
  });
  assert.deepEqual(JSON.parse(JSON.stringify(chestPresentation(true, true))), {
    isCreating: true, showForm: true, showCollection: false, showAddButton: false, showCancelButton: true
  });
  assert.match(moduleSource, /data\.chests=\[\.\.\.\(data\.chests\|\|\[\]\),\{id:chestId/);
});

test('les enveloppes temporisées restent cliquables sans exposer leur ouverture avant la date', () => {
  const rendererStart = moduleSource.indexOf('  function renderChestCard(');
  const rendererEnd = moduleSource.indexOf('  function chestPresentation(', rendererStart);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const renderChestCard = vm.runInNewContext(`${moduleSource.slice(rendererStart, rendererEnd)}\nrenderChestCard`, {
    esc,
    memoryKey: memory => `${memory?.kind || ''}:${memory?.id ?? ''}`,
    chestIsLocked: chest => chest?.mode === 'timed' && Date.now() < new Date(chest.openAt).getTime(),
    envelopeArt: model => `<div class="envelope-model--${model}"></div>`
  });
  const future = new Date(Date.now() + 60_000).toISOString();
  const locked = renderChestCard({ id: 'scheduled', name: 'Notre rendez-vous', mode: 'timed', openAt: future, envelope: true, envelopeModel: 'midnight', memories: [{ id: 'photo-scheduled', kind: 'chestPhoto', contentType: 'both', text: 'LOCKED_LETTER_BODY' }] }, new Map());
  assert.match(locked, /data-locked-envelope="scheduled"/);
  assert.match(locked, /envelope-model--midnight/);
  assert.match(locked, /Ce souvenir s’ouvrira le/);
  assert.doesNotMatch(locked, /LOCKED_LETTER_BODY/);
  assert.doesNotMatch(locked, /data-open-chest-memory/);
  const open = renderChestCard({ id: 'free', name: 'Notre promenade', mode: 'free', envelope: true, envelopeModel: 'rose', memories: [{ id: 'photo-free', kind: 'chestPhoto' }] }, new Map());
  assert.match(open, /data-open-chest-memory="free" data-memory-id="photo-free"/);
});

test('les nouveaux souvenirs prennent en charge photo, lettre ou les deux et conservent le texte', async () => {
  for (const type of ['photo', 'letter', 'both']) assert.match(html, new RegExp(`data-memory-content="${type}"`));
  assert.match(moduleSource, /photoInput\.required=hasPhoto;letterInput\.required=hasLetter/);
  assert.match(moduleSource, /contentType:hasPhoto\?\(hasLetter\?'both':'photo'\):'letter'/);
  assert.match(moduleSource, /text:hasLetter\?text:''/);
  assert.match(moduleSource, /if\(variants\)await saveChestPhoto/);
  assert.match(moduleSource, /chest-reader-composite/);
  assert.match(moduleSource, /chest-letter-overlay/);

  const openerStart = moduleSource.indexOf('  async function openChestMemory(');
  const openerEnd = moduleSource.indexOf('\n  function renderChestCard(', openerStart);
  const context = { userId: 'user-a' };
  const saved = JSON.parse(JSON.stringify({ chests: [{ id: 'combo', mode: 'free', memories: [{ id: 'combo-memory', kind: 'chestPhoto', contentType: 'both', photoId: 'photo-ref', title: 'Notre journée', text: 'Je garde ce moment.\n\nIl compte pour moi.' }] }, { id: 'letter', mode: 'free', memories: [{ id: 'letter-memory', kind: 'chestLetter', contentType: 'letter', title: 'Pour toi', text: 'Je t’aime.' }] }] }));
  const readers = [];
  const dialog = () => ({ className: '', innerHTML: '', open: false, addEventListener() {}, querySelectorAll() { return []; }, showModal() { this.open = true; }, remove() {} });
  const openChestMemory = vm.runInNewContext(`${moduleSource.slice(openerStart, openerEnd)}\nopenChestMemory`, {
    window: {}, document: { body: { append() {} }, createElement() { const item = dialog(); readers.push(item); return item; } },
    scopeApi: () => ({ getContext: () => context }), read: () => saved,
    chestIsLocked: chest => chest?.mode === 'timed' && Date.now() < new Date(chest.openAt).getTime(), esc: value => String(value || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])),
    loadChestPhoto: async () => ({ optimized: { photo: true } }), URL: { createObjectURL: blob => blob.photo ? 'blob:photo' : 'blob:other', revokeObjectURL() {} }
  });
  await openChestMemory('combo', 'combo-memory');
  assert.match(readers[0].innerHTML, /class="chest-reader-composite chest-reader-shell"/);
  assert.match(moduleSource, /chest-memory-reader--composite/);
  assert.match(readers[0].innerHTML, /src="blob:photo"/);
  assert.match(readers[0].innerHTML, /chest-letter-overlay/);
  assert.match(readers[0].innerHTML, /Je garde ce moment\.<br><br>Il compte pour moi\./);
  await openChestMemory('letter', 'letter-memory');
  assert.match(readers[1].innerHTML, /chest-reader-letter-only/);
  assert.match(readers[1].innerHTML, /Je t’aime\./);
  assert.doesNotMatch(readers[1].innerHTML, /<img class="chest-reader-photo"/);
  assert.match(css, /\.chest-memory-reader--composite\[open\][\s\S]*height:100dvh/);
  assert.match(css, /chest-reader-photo--background[\s\S]*object-fit:cover/);
  assert.match(css, /chest-memory-reader--composite \.chest-letter-overlay[\s\S]*background-color:rgba\(255,248,229,\.84\)/);
  assert.match(css, /chest-memory-reader--composite \.chest-letter-overlay[\s\S]*overflow-y:auto/);
});
