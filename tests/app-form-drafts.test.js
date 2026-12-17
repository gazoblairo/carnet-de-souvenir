const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'script.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const draftDeclarations = script.slice(
  script.indexOf('const memoryModalDrafts = new Map();'),
  script.indexOf('\nfunction getMemories()')
);
const memoryDraftSource = script.slice(
  script.indexOf('function openMemoryModal(id = null) {'),
  script.indexOf('\nfunction deleteMemory(')
);
const dateDraftSource = script.slice(
  script.indexOf('function initDateModal() {'),
  script.indexOf('\n/* ===== Couple Photo ===== */')
);
const profileDraftSource = script.slice(
  script.indexOf('function initSettingsForm() {'),
  script.indexOf('\n/* ===== Memories CRUD ===== */')
);

function createMemoryDraftHarness() {
  const defaults = {
    memoryId: '',
    memoryTitle: '',
    memoryDate: '',
    memoryText: '',
    memoryMood: '💕'
  };
  const fields = Object.fromEntries(Object.entries(defaults).map(([id, value]) => [id, { value }]));
  const form = {
    reset() {
      Object.entries(defaults).forEach(([id, value]) => { fields[id].value = value; });
    }
  };
  const modal = { hidden: true };
  const title = { dataset: {}, textContent: '' };
  const savedMemory = {
    id: 'memory-1',
    title: 'Souvenir enregistré',
    date: '2025-01-02',
    text: 'Contenu enregistré',
    mood: '😊'
  };
  const context = {
    document: {
      getElementById(id) {
        return id === 'memoryModal' ? modal
          : id === 'memoryForm' ? form
            : id === 'memoryModalTitle' ? title
              : fields[id];
      }
    },
    window: { CarnetSelectMenus: { refresh() {} } },
    getMemories: () => [savedMemory],
    Date
  };
  vm.runInNewContext(`${draftDeclarations}\n${memoryDraftSource}
globalThis.memoryDraftHelpers = { openMemoryModal, closeMemoryModal };
globalThis.memoryDrafts = memoryModalDrafts;`, context);
  return { context, fields, modal, savedMemory };
}

function makeElement(initial = {}) {
  const listeners = new Map();
  return {
    ...initial,
    addEventListener(type, callback) { listeners.set(type, callback); },
    dispatch(type, event = {}) { listeners.get(type)?.({ preventDefault() {}, ...event }); }
  };
}

test('la fermeture puis la réouverture conserve le brouillon de création d’un souvenir', () => {
  const { context, fields, modal, savedMemory } = createMemoryDraftHarness();
  context.memoryDraftHelpers.openMemoryModal();
  fields.memoryTitle.value = 'Notre voyage';
  fields.memoryText.value = 'Brouillon non enregistré';
  context.memoryDraftHelpers.closeMemoryModal();

  assert.equal(modal.hidden, true);
  context.memoryDraftHelpers.openMemoryModal();
  assert.equal(fields.memoryTitle.value, 'Notre voyage');
  assert.equal(fields.memoryText.value, 'Brouillon non enregistré');
  assert.equal(savedMemory.title, 'Souvenir enregistré');
  assert.equal(context.memoryDrafts.size, 1);
});

test('la fermeture puis la réouverture conserve les modifications non enregistrées', () => {
  const { context, fields, savedMemory } = createMemoryDraftHarness();
  context.memoryDraftHelpers.openMemoryModal('memory-1');
  fields.memoryTitle.value = 'Titre modifié mais non enregistré';
  context.memoryDraftHelpers.closeMemoryModal();
  context.memoryDraftHelpers.openMemoryModal('memory-1');

  assert.equal(fields.memoryTitle.value, 'Titre modifié mais non enregistré');
  assert.equal(savedMemory.title, 'Souvenir enregistré');
});

test('la date et le profil conservent leurs brouillons après fermeture et réouverture', () => {
  const dateElements = Object.fromEntries([
    'dateModal', 'dateForm', 'editDateBtn', 'startDate', 'closeDateModal', 'cancelDateBtn'
  ].map(id => [id, makeElement({ hidden: true, value: '' })]));
  const dateContext = {
    dateFormDraft: null,
    document: { getElementById: id => dateElements[id] },
    window: {},
    getSettings: () => ({ startDate: '2024-01-02' }),
    bindEnterToFormSubmit() {},
    saveSettings() {},
    renderCoupleInfo() {}
  };
  vm.runInNewContext(`let dateFormDraft = null;\n${dateDraftSource}
globalThis.dateDraftHelpers = { initDateModal };`, dateContext);
  dateContext.dateDraftHelpers.initDateModal();
  dateElements.editDateBtn.dispatch('click');
  dateElements.startDate.value = '2025-03-04';
  dateElements.closeDateModal.dispatch('click');
  dateElements.editDateBtn.dispatch('click');
  assert.equal(dateElements.startDate.value, '2025-03-04');

  const profileFields = ['firstName1', 'firstName2', 'nickname1', 'nickname2']
    .map(id => [id, makeElement({ value: '' })]);
  const profileElements = Object.fromEntries([
    ...profileFields,
    ['profileForm', makeElement()],
    ['profileModal', makeElement({ hidden: true })],
    ['showNicknames', makeElement({ checked: false })],
    ['editCoupleProfileBtn', makeElement()],
    ['closeProfileModal', makeElement()],
    ['cancelProfileBtn', makeElement()]
  ]);
  const profileContext = {
    document: { getElementById: id => profileElements[id] },
    window: {},
    getSettings: () => ({ firstName1: 'Camille', firstName2: 'Alex' }),
    populateSettingsForm(settings) {
      profileElements.firstName1.value = settings.firstName1;
      profileElements.firstName2.value = settings.firstName2;
      profileElements.nickname1.value = settings.nickname1 || '';
      profileElements.nickname2.value = settings.nickname2 || '';
    },
    saveSettings() {},
    renderCoupleInfo() {}
  };
  vm.runInNewContext(`let profileFormDraft = null;\n${profileDraftSource}
globalThis.profileDraftHelpers = { initSettingsForm };`, profileContext);
  profileContext.profileDraftHelpers.initSettingsForm();
  profileElements.editCoupleProfileBtn.dispatch('click');
  profileElements.firstName1.value = 'Nouveau prénom';
  profileElements.closeProfileModal.dispatch('click');
  profileElements.editCoupleProfileBtn.dispatch('click');
  assert.equal(profileElements.firstName1.value, 'Nouveau prénom');
});

test('les boutons de fermeture des formulaires ne soumettent pas leurs données', () => {
  assert.match(html, /id="closeMemoryModal" type="button"/);
  assert.match(html, /id="closeDateModal" type="button"/);
  assert.match(html, /type="button"[^>]*id="cancelMemoryBtn"/);
  assert.match(html, /type="button"[^>]*id="cancelDateBtn"/);
  assert.match(html, /type="button"[^>]*id="cancelProfileBtn"/);
});
