(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const scopeApi = () => window.LocalDataScope;
  const uid = () => scopeApi()?.getContext?.()?.userId;
  const read = () => scopeApi()?.read('mediaFeatures', {}) || {};
  const write = data => { if (!scopeApi()?.write('mediaFeatures', data)) throw new Error('Impossible d’enregistrer les données de cet espace.'); };
  const id = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const esc = value => String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  let dbPromise;
  function db() {
    const user = uid(); if (!user) return Promise.reject(new Error('Connectez-vous pour accéder à vos espaces personnels.'));
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(`carnet-private-media-v1-${encodeURIComponent(user)}`, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('photos', { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }
  const transact = async (mode, action) => { const database = await db(); return new Promise((resolve,reject)=>{ const tx=database.transaction('photos',mode), store=tx.objectStore('photos'); let result; try { result=action(store); } catch(e){reject(e);return;} tx.oncomplete=()=>resolve(result); tx.onerror=()=>reject(tx.error); tx.onabort=()=>reject(tx.error||new Error('Opération interrompue.')); }); };
  const getEncrypted = async albumId => { const database=await db(); return new Promise((resolve,reject)=>{const request=database.transaction('photos').objectStore('photos').getAll();request.onsuccess=()=>resolve(request.result.filter(x=>x.albumId===albumId));request.onerror=()=>reject(request.error);}); };
  async function derive(password, salt) { return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']); }
  const seal = async (key, bytes) => { const iv=crypto.getRandomValues(new Uint8Array(12)); return {iv:[...iv],cipher:new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes))}; };
  const open = (key, entry) => crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(entry.iv)},key,entry.cipher);
  function showError(error) { window.alert(error?.message || 'Une erreur est survenue. Réessayez.'); }
  const chestIsLocked = chest => { if (chest?.mode !== 'timed') return false; const opensAt = new Date(chest.openAt).getTime(); return !Number.isFinite(opensAt) || Date.now() < opensAt; };
  const memoryKey = memory => memory?.kind === 'photo'
    ? `photo:${memory.photoId ?? memory.id ?? ''}`
    : `${memory?.kind || ''}:${memory?.id ?? ''}`;
  let chestSelector = null;
  let chestPhotoPicker = null;
  let chestReader = null;

  function buildChestSelector() {
    if (chestSelector) return chestSelector;
    chestSelector = document.createElement('dialog');
    chestSelector.className = 'chest-memory-selector';
    chestSelector.innerHTML = `<form class="chest-memory-selector-shell" novalidate><header><div><p class="personal-media-page-eyebrow">VOTRE COFFRE</p><h2 data-selector-title>Créer un souvenir</h2></div><button type="button" class="chest-selector-close" data-selector-cancel aria-label="Annuler">×</button></header><div class="chest-selector-tabs" role="tablist" aria-label="Type de souvenir"><button type="button" role="tab" aria-selected="true" data-selector-tab="photos">📸 Photo(s)</button><button type="button" role="tab" aria-selected="false" data-selector-tab="letter">💌 Lettre</button></div><label class="chest-composer-field">Titre<input type="text" maxlength="100" data-memory-title required placeholder="Un instant précieux"></label><label class="chest-composer-field">Description<textarea maxlength="600" data-memory-description required placeholder="Quelques mots sur ce souvenir…"></textarea></label><section class="chest-selector-items chest-photo-composer" data-selector-panel="photos" role="tabpanel"><div class="chest-photo-selection-summary"><span data-composer-photo-count>0 photo sélectionnée</span><button type="button" class="btn-secondary" data-open-photo-picker>Choisir des photos</button></div></section><section class="chest-selector-items chest-letter-panel" data-selector-panel="letter" role="tabpanel" hidden><label class="chest-composer-field">Votre lettre<textarea maxlength="10000" data-letter-body placeholder="Écrivez votre lettre ici…"></textarea></label></section><section class="chest-ambience"><label><input type="checkbox" data-ambience-enabled> <span>🎵 Ajouter une musique d’ambiance <small>(facultatif)</small></span></label><select data-ambience-track aria-label="Musique d’ambiance" hidden></select></section><div class="chest-selector-status" role="status" aria-live="polite"></div><section class="chest-selector-selected"><h3>Aperçu du souvenir</h3><div data-selection-preview><p class="personal-media-note">Choisissez des photos, ou passez à l’onglet Lettre.</p></div></section><footer><button type="button" class="btn-secondary" data-selector-cancel>Annuler</button><button type="button" class="btn-primary" data-selector-confirm>Enregistrer le souvenir</button></footer></form>`;
    document.body.append(chestSelector);
    const tabButtons = [...chestSelector.querySelectorAll('[data-selector-tab]')];
    tabButtons.forEach(button => button.addEventListener('click', () => {
      tabButtons.forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
      chestSelector.querySelectorAll('[data-selector-panel]').forEach(panel => { panel.hidden = panel.dataset.selectorPanel !== button.dataset.selectorTab; });
      chestSelector.querySelector('[data-letter-body]').required = button.dataset.selectorTab === 'letter';
    }));
    chestSelector.addEventListener('click', event => { if (event.target === chestSelector) chestSelector.close(); });
    chestSelector.querySelector('[data-selector-cancel]').addEventListener('click', () => chestSelector.close());
    return chestSelector;
  }

  function buildChestPhotoPicker() {
    if (chestPhotoPicker) return chestPhotoPicker;
    chestPhotoPicker = document.createElement('dialog');
    chestPhotoPicker.className = 'chest-photo-picker-dialog';
    chestPhotoPicker.innerHTML = `<section class="chest-photo-picker-shell" aria-labelledby="chestPhotoPickerTitle"><header><div><p class="personal-media-page-eyebrow">VOTRE GALERIE</p><h2 id="chestPhotoPickerTitle">Choisir des photos</h2></div><button type="button" class="chest-selector-close" data-photo-picker-close aria-label="Fermer la sélection">×</button></header><p class="chest-photo-picker-count" aria-live="polite"><strong data-selected-photo-count>0</strong> <span data-selected-photo-label>photo sélectionnée</span></p><button type="button" class="btn-secondary chest-phone-gallery-button" data-open-native-gallery>📱 Galerie du téléphone</button><input type="file" accept="image/*" multiple data-native-photo-picker hidden><p class="chest-photo-picker-status" data-photo-picker-status role="status" aria-live="polite"></p><div class="chest-photo-grid" data-gallery-photo-choices aria-label="Photos de la Galerie"></div><footer><button type="button" class="btn-secondary" data-photo-picker-cancel>Annuler</button><button type="button" class="btn-primary" data-photo-picker-confirm>Confirmer la sélection</button></footer></section>`;
    document.body.append(chestPhotoPicker);
    return chestPhotoPicker;
  }

  async function openChestSelector(chestId) {
    const scope = scopeApi()?.getContext?.();
    if (!scope) return showError(new Error('Connectez-vous pour ajouter des souvenirs à votre coffre.'));
    const chest = (read().chests || []).find(item => item.id === chestId);
    if (!chest) return showError(new Error('Ce coffre est introuvable.'));
    if (chestIsLocked(chest)) return showError(new Error('Ce coffre temporel est verrouillé jusqu’à sa date d’ouverture.'));
    const dialog = buildChestSelector();
    const photoPicker = buildChestPhotoPicker();
    dialog.querySelector('[data-selector-title]').textContent = `Créer un souvenir · ${chest.name}`;
    const status = dialog.querySelector('.chest-selector-status');
    const photoChoices = photoPicker.querySelector('[data-gallery-photo-choices]');
    const nativePhotoPicker = photoPicker.querySelector('[data-native-photo-picker]');
    const composerPhotoCount = dialog.querySelector('[data-composer-photo-count]');
    const pickerPhotoCount = photoPicker.querySelector('[data-selected-photo-count]');
    const pickerPhotoLabel = photoPicker.querySelector('[data-selected-photo-label]');
    const pickerStatus = photoPicker.querySelector('[data-photo-picker-status]');
    const titleInput = dialog.querySelector('[data-memory-title]');
    const descriptionInput = dialog.querySelector('[data-memory-description]');
    const letterInput = dialog.querySelector('[data-letter-body]');
    const ambienceEnabled = dialog.querySelector('[data-ambience-enabled]');
    const ambienceSelect = dialog.querySelector('[data-ambience-track]');
    const selectionPreview = dialog.querySelector('[data-selection-preview]');
    const pickerConfirm = photoPicker.querySelector('[data-photo-picker-confirm]');
    const selectedPhotos = new Map();
    let selectionBeforePicker = new Map();
    let audioTracks = [];
    status.textContent = 'Chargement de vos photos et de votre bibliothèque musicale…';
    photoChoices.replaceChildren();
    dialog.querySelectorAll('[data-selector-tab]').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.selectorTab === 'photos')));
    dialog.querySelectorAll('[data-selector-panel]').forEach(panel => { panel.hidden = panel.dataset.selectorPanel !== 'photos'; });
    letterInput.required = false; ambienceEnabled.checked = false; ambienceSelect.hidden = true; ambienceSelect.replaceChildren();
    titleInput.value = ''; descriptionInput.value = ''; letterInput.value = '';
    dialog.showModal();

    function renderPhotoCount() {
      const count = selectedPhotos.size;
      const label = `${count} photo${count === 1 ? '' : 's'} sélectionnée${count === 1 ? '' : 's'}`;
      composerPhotoCount.textContent = label;
      pickerPhotoCount.textContent = String(count);
      pickerPhotoLabel.textContent = count === 1 ? 'photo sélectionnée' : 'photos sélectionnées';
      pickerConfirm.dataset.selectedCount = String(count);
    }

    function renderPhotoChoices(photos) {
      if (!photos.length) {
        photoChoices.innerHTML = '<p class="chest-photo-empty">Votre Galerie est vide. Vous pouvez importer des photos depuis votre téléphone.</p>';
        renderPhotoCount();
        return;
      }
      photoChoices.innerHTML = photos.map(photo => {
        const ref = {kind:'photo', id:String(photo.id), name:photo.name || 'Photo'};
        const exists = (read().chests || []).find(value => value.id === chestId)?.memories?.some(memory => memoryKey(memory) === memoryKey(ref));
        const image = window.PersonalMediaGallery?.findPhoto?.(ref.id)?.src;
        return `<label class="chest-source-choice${exists?' is-already-added':''}${selectedPhotos.has(ref.id)?' is-selected':''}"><input type="checkbox" data-photo-id="${esc(ref.id)}" data-photo-name="${esc(ref.name)}" ${selectedPhotos.has(ref.id)?'checked':''} ${exists?'disabled':''}><span class="chest-source-check" aria-hidden="true">✓</span>${image?`<img class="chest-source-thumbnail" src="${esc(image)}" alt="" loading="lazy">`:'<span class="chest-source-thumbnail chest-source-thumbnail-empty" aria-hidden="true">📷</span>'}<span class="chest-source-copy"><strong>${esc(ref.name)}</strong><small>${photo.favorite?'Souvenirs spéciaux':'Galerie'}${exists?' · Déjà dans ce coffre':''}</small></span></label>`;
      }).join('');
      renderPhotoCount();
    }

    function renderPreview() {
      const mode = dialog.querySelector('[data-selector-tab][aria-selected="true"]')?.dataset.selectorTab;
      renderPhotoCount();
      const selected = mode === 'letter'
        ? `<div class="chest-selection-chip"><span>💌 ${esc(titleInput.value || 'Lettre')} · ${esc(descriptionInput.value || 'Lettre à écrire')}</span></div>`
        : [...selectedPhotos.values()].map(photo => {
          const image = window.PersonalMediaGallery?.findPhoto?.(photo.id)?.src;
          return `<div class="chest-selection-chip">${image?`<img src="${esc(image)}" alt="" loading="lazy">`:''}<span>📸 ${esc(photo.name)}</span><button type="button" data-remove-selected-photo="${esc(photo.id)}" aria-label="Retirer ${esc(photo.name)} de la sélection">×</button></div>`;
        }).join('');
      const track = ambienceEnabled.checked ? audioTracks.find(item => String(item.id) === ambienceSelect.value) : null;
      const ambience = track ? `<div class="chest-selection-chip"><span>🎵 Musique d’ambiance · ${esc(track.name)}</span></div>` : '';
      selectionPreview.innerHTML = selected || ambience ? `${selected}${ambience}` : '<p class="personal-media-note">Choisissez des photos, ou passez à l’onglet Lettre.</p>';
    }

    photoChoices.onchange = event => {
      const input = event.target.closest('[data-photo-id]'); if (!input) return;
      const ref = {id:input.dataset.photoId,name:input.dataset.photoName};
      if (input.checked) selectedPhotos.set(ref.id, ref); else selectedPhotos.delete(ref.id);
      input.closest('.chest-source-choice')?.classList.toggle('is-selected', input.checked);
      renderPreview();
    };
    const reloadPhotoChoices = () => renderPhotoChoices(window.PersonalMediaLibrary?.listPhotos?.() || []);
    dialog.querySelector('[data-open-photo-picker]').onclick = () => {
      selectionBeforePicker = new Map(selectedPhotos);
      pickerStatus.textContent = '';
      reloadPhotoChoices();
      photoPicker.showModal();
    };
    const cancelPhotoPicker = () => {
      selectedPhotos.clear();
      selectionBeforePicker.forEach((photo, photoId) => selectedPhotos.set(photoId, photo));
      reloadPhotoChoices();
      renderPreview();
      if (photoPicker.open) photoPicker.close();
    };
    photoPicker.querySelector('[data-photo-picker-cancel]').onclick = cancelPhotoPicker;
    photoPicker.querySelector('[data-photo-picker-close]').onclick = cancelPhotoPicker;
    photoPicker.querySelector('[data-photo-picker-confirm]').onclick = () => {
      status.textContent = `${selectedPhotos.size} photo${selectedPhotos.size === 1 ? '' : 's'} confirmée${selectedPhotos.size === 1 ? '' : 's'} pour ce souvenir.`;
      renderPreview();
      photoPicker.close();
    };
    photoPicker.oncancel = event => { event.preventDefault(); cancelPhotoPicker(); };
    photoPicker.onclick = event => { if (event.target === photoPicker) cancelPhotoPicker(); };
    photoPicker.querySelector('[data-open-native-gallery]').onclick = () => nativePhotoPicker.click();
    selectionPreview.onclick = event => {
      const removeButton = event.target.closest('[data-remove-selected-photo]');
      if (!removeButton) return;
      selectedPhotos.delete(removeButton.dataset.removeSelectedPhoto);
      reloadPhotoChoices();
      renderPreview();
    };
    nativePhotoPicker.onchange = async () => {
      const files = [...(nativePhotoPicker.files || [])];
      if (!files.length) return;
      status.textContent = 'Ajout des photos à votre Galerie…';
      pickerStatus.textContent = 'Ajout des photos à votre Galerie…';
      nativePhotoPicker.disabled = true;
      try {
        const imported = await window.PersonalMediaGallery?.importFiles?.(files, nativePhotoPicker) || [];
        imported.forEach(photo => selectedPhotos.set(String(photo.id), {id:String(photo.id),name:photo.name || 'Photo'}));
        reloadPhotoChoices(); renderPreview();
        status.textContent = imported.length ? `${imported.length} photo(s) ajoutée(s) ou retrouvée(s) dans votre Galerie, puis sélectionnée(s).` : 'Aucune nouvelle photo importée. Vérifiez les erreurs dans la Galerie.';
        pickerStatus.textContent = imported.length ? `${imported.length} photo(s) ajoutée(s) à la sélection.` : 'Aucune photo n’a été ajoutée.';
      } catch (error) { status.textContent = error?.message || 'Impossible d’importer les photos sélectionnées.'; pickerStatus.textContent = status.textContent; }
      finally { nativePhotoPicker.disabled = false; nativePhotoPicker.value = ''; }
    };
    ambienceEnabled.onchange = async () => {
      ambienceSelect.hidden = !ambienceEnabled.checked;
      if (ambienceEnabled.checked && !audioTracks.length) {
        try { audioTracks = await window.PersonalMediaLibrary?.listAudioTracks?.() || []; }
        catch (error) { status.textContent = error?.message || 'Impossible de charger la bibliothèque musicale.'; ambienceEnabled.checked = false; ambienceSelect.hidden = true; return; }
        ambienceSelect.innerHTML = `<option value="">Choisir une musique…</option>${audioTracks.map(track=>`<option value="${esc(track.id)}">${esc(track.name)} · ${esc(track.type)}</option>`).join('')}`;
        if (!audioTracks.length) { status.textContent = 'Aucune musique disponible dans votre bibliothèque.'; ambienceEnabled.checked = false; ambienceSelect.hidden = true; }
      }
      renderPreview();
    };
    ambienceSelect.onchange = renderPreview;
    titleInput.oninput = renderPreview; descriptionInput.oninput = renderPreview; letterInput.oninput = renderPreview;

    dialog.querySelector('[data-selector-confirm]').onclick = () => {
      if (!scopeApi()?.isCurrent?.(scope)) return showError(new Error('Le compte a changé. Ouvrez de nouveau le coffre pour ajouter des contenus.'));
      const current = (read().chests || []).find(item => item.id === chestId);
      if (!current) return showError(new Error('Ce coffre est introuvable.'));
      if (chestIsLocked(current)) return showError(new Error('La date d’ouverture n’est pas encore arrivée. Le contenu n’a pas été ajouté.'));
      const mode = dialog.querySelector('[data-selector-tab][aria-selected="true"]')?.dataset.selectorTab;
      const title = titleInput.value.trim(); const description = descriptionInput.value.trim();
      if (!title || !description) { status.textContent = 'Ajoutez un titre et une description.'; return; }
      if (mode === 'letter' && !letterInput.value.trim()) { status.textContent = 'Écrivez le contenu de votre lettre.'; return; }
      if (mode === 'photos' && !selectedPhotos.size) { status.textContent = 'Choisissez au moins une photo.'; return; }
      const track = ambienceEnabled.checked ? audioTracks.find(item => String(item.id) === ambienceSelect.value) : null;
      if (ambienceEnabled.checked && !track) { status.textContent = 'Choisissez une musique ou désactivez la musique d’ambiance.'; return; }
      const ambience = track ? {trackId:String(track.id),name:track.name} : null;
      const creations = mode === 'letter'
        ? [{kind:'letter',id:id(),title,description,text:letterInput.value.trim(),ambience}]
        : [...selectedPhotos.values()].map(photo=>({kind:'photo',id:id(),photoId:photo.id,name:photo.name,title,description,ambience}));
      const data = read();
      const chestToUpdate = (data.chests || []).find(item => item.id === chestId);
      if (!chestToUpdate || chestIsLocked(chestToUpdate)) return showError(new Error('Ce coffre est maintenant verrouillé. Le contenu n’a pas été ajouté.'));
      const existing = new Set((chestToUpdate.memories || []).map(memoryKey));
      const latestAdditions = creations.filter(item => !existing.has(memoryKey(item)));
      if (!latestAdditions.length) { status.textContent = 'Ces souvenirs sont déjà présents dans le coffre.'; return; }
      chestToUpdate.memories = [...(chestToUpdate.memories || []), ...latestAdditions];
      try {
        write(data);
        dialog.close();
        if (photoPicker.open) photoPicker.close();
        render();
        showChestSavedConfirmation(current.name, latestAdditions.length);
      }
      catch (error) { showError(error); }
    };

    try {
      const photos = window.PersonalMediaLibrary?.listPhotos?.() || [];
      audioTracks = await window.PersonalMediaLibrary?.listAudioTracks?.() || [];
      if (!scopeApi()?.isCurrent?.(scope)) throw new Error('Le compte a changé pendant le chargement des contenus.');
      renderPhotoChoices(photos);
      ambienceSelect.innerHTML = `<option value="">Choisir une musique…</option>${audioTracks.map(track=>`<option value="${esc(track.id)}">${esc(track.name)} · ${esc(track.type)}</option>`).join('')}`;
      status.textContent = 'Choisissez des photos de la Galerie du Carnet ou du téléphone. Les fichiers audio seront liés comme musique d’ambiance.';
    } catch (error) {
      status.textContent = error?.message || 'Impossible de charger vos contenus.';
    }
    renderPhotoCount();
    renderPreview();
  }

  function showChestSavedConfirmation(chestName, count) {
    const notice = document.createElement('div');
    notice.className = 'chest-save-confirmation';
    notice.setAttribute('role', 'status');
    notice.setAttribute('aria-live', 'polite');
    notice.innerHTML = `<span aria-hidden="true">✓</span><div><strong>${count === 1 ? 'Souvenir enregistré' : `${count} souvenirs enregistrés`}</strong><small>Retrouvez ${count === 1 ? 'le' : 'les'} dans le coffre « ${esc(chestName)} ».</small></div>`;
    document.body.append(notice);
    window.setTimeout(() => notice.remove(), 5200);
  }

  async function openChestMemory(chestId, memoryId) {
    const scope = scopeApi()?.getContext?.();
    const chest = (read().chests || []).find(item => item.id === chestId);
    if (!scope || !chest || chestIsLocked(chest)) return showError(new Error('Ce coffre est verrouillé ou indisponible.'));
    const memory = (chest.memories || []).find(item => String(item.id) === String(memoryId));
    if (!memory || !['photo','letter'].includes(memory.kind)) return;
    const photo = memory.kind === 'photo' ? window.PersonalMediaGallery?.findPhoto?.(memory.photoId || memory.id) : null;
    if (memory.kind === 'photo' && !photo) return showError(new Error('La photo originale n’est plus disponible dans la Galerie.'));
    const dialog = document.createElement('dialog');
    chestReader = dialog;
    dialog.className = 'chest-memory-reader';
    const content = memory.kind === 'photo'
      ? `<img class="chest-reader-photo" src="${esc(photo.src)}" alt="${esc(memory.title || memory.name || 'Souvenir')}">`
      : `<div class="chest-reader-letter">${esc(memory.text || '').replace(/\n/g,'<br>')}</div>`;
    const soundtrack = memory.ambience?.trackId ? `<section class="chest-reader-soundtrack"><strong>♫ ${esc(memory.ambience.name || 'Musique d’ambiance')}</strong><div class="chest-reader-audio-controls"><button type="button" data-reader-audio-toggle>Pause</button><label>Volume <input type="range" min="0" max="1" step="0.01" data-reader-volume></label></div><p data-reader-audio-status role="status" aria-live="polite">Lecture de la musique d’ambiance…</p></section>` : '';
    dialog.innerHTML = `<article class="chest-reader-shell"><header><div><p class="personal-media-page-eyebrow">${memory.kind==='photo'?'SOUVENIR PHOTO':'LETTRE'}</p><h2>${esc(memory.title || memory.name || 'Souvenir')}</h2>${memory.description?`<p>${esc(memory.description)}</p>`:''}</div><button type="button" data-reader-close aria-label="Fermer le souvenir">×</button></header>${content}${soundtrack}<footer><button type="button" class="btn-secondary" data-reader-close>Fermer le souvenir</button></footer></article>`;
    document.body.append(dialog);
    dialog.showModal();
    let closed = false;
    const trackId = memory.ambience?.trackId ? String(memory.ambience.trackId) : null;
    const close = () => { if (dialog.open) dialog.close(); };
    dialog.querySelectorAll('[data-reader-close]').forEach(button => button.addEventListener('click', close));
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    dialog.addEventListener('close', () => {
      closed = true;
      if (trackId) void window.PersonalMediaLibrary?.pauseAudioTrack?.();
      dialog.remove();
      if (chestReader === dialog) chestReader = null;
    }, { once:true });
    if (trackId) {
      const toggle = dialog.querySelector('[data-reader-audio-toggle]');
      const status = dialog.querySelector('[data-reader-audio-status]');
      const volume = dialog.querySelector('[data-reader-volume]');
      volume.value = String(window.PersonalMediaLibrary?.getAudioVolume?.() ?? 1);
      toggle.addEventListener('click', async () => {
        try {
          if (window.PersonalMediaLibrary?.isAudioTrackPlaying?.(trackId)) {
            await window.PersonalMediaLibrary.pauseAudioTrack(trackId);
            toggle.textContent = 'Lire'; status.textContent = 'Musique en pause.';
          } else {
            await window.PersonalMediaLibrary?.playAudioTrack?.(trackId);
            toggle.textContent = 'Pause'; status.textContent = 'Lecture de la musique d’ambiance…';
          }
        } catch (error) { status.textContent = error?.message || 'Lecture impossible.'; }
      });
      volume.addEventListener('input', () => window.PersonalMediaLibrary?.setAudioVolume?.(Number(volume.value)));
      try {
        await window.PersonalMediaLibrary?.playAudioTrack?.(trackId);
        if (closed || !scopeApi()?.isCurrent?.(scope)) await window.PersonalMediaLibrary?.pauseAudioTrack?.(trackId);
      } catch (error) { if (status.isConnected) status.textContent = error?.message || 'Lecture impossible.'; }
    }
  }

  function renderChestCard(chest, photoById) {
    const locked = chestIsLocked(chest);
    const memories = Array.isArray(chest.memories) ? chest.memories : [];
    const parsedOpening = chest.openAt ? new Date(chest.openAt) : null;
    const openingDate = parsedOpening && Number.isFinite(parsedOpening.getTime()) ? parsedOpening.toLocaleString() : 'date d’ouverture à vérifier';
    const accessLabel = locked ? `Ouverture prévue le ${openingDate}` : chest.mode === 'free' ? 'Accessible librement' : `Ouvert depuis le ${openingDate}`;
    const memoryCards = memories.map(memory => {
      const photo = memory.kind === 'photo' ? photoById.get(String(memory.photoId || memory.id)) : null;
      const title = memory.title || memory.name || (memory.kind === 'letter' ? 'Lettre' : 'Souvenir');
      const legacyAudio = memory.kind === 'audio';
      const icon = legacyAudio ? '🎵' : memory.kind === 'letter' ? '💌' : '📸';
      const preview = photo?.src
        ? `<img class="chest-memory-thumb" src="${esc(photo.src)}" alt="${esc(title)}" loading="lazy">`
        : `<span class="chest-memory-kind" aria-hidden="true">${icon}</span>`;
      return `<article class="chest-memory-item">${preview}<div class="chest-memory-copy"><strong>${icon} ${esc(title)}</strong>${memory.description ? `<small>${esc(memory.description)}</small>` : ''}${memory.ambience?.name ? `<small class="chest-ambience-label">♫ Musique d’ambiance · ${esc(memory.ambience.name)}</small>` : ''}</div>${!legacyAudio ? `<button type="button" class="chest-open-memory" data-open-chest-memory="${esc(chest.id)}" data-memory-id="${esc(memory.id)}" aria-label="Ouvrir le souvenir ${esc(title)}">Ouvrir le souvenir</button>` : ''}<button type="button" class="chest-remove-memory" data-remove-chest-memory="${esc(chest.id)}" data-memory-key="${esc(memoryKey(memory))}" aria-label="Retirer ${esc(title)} du coffre">Retirer</button></article>`;
    }).join('');
    const contents = locked
      ? `<div class="chest-lock-notice" role="status"><strong>🔒 Ce coffre est encore verrouillé</strong><p>${esc(accessLabel)}. Les souvenirs resteront inaccessibles jusqu’à cette date.</p></div>`
      : `<p class="chest-access-status">${esc(accessLabel)}</p>${chest.note ? `<p class="chest-note">${esc(chest.note)}</p>` : ''}<div class="chest-memories">${memoryCards || '<p class="personal-media-note">Aucun souvenir pour le moment.</p>'}</div><button type="button" class="btn-secondary btn-sm chest-add-memory" data-add-chest-memory="${esc(chest.id)}">＋ Ajouter un souvenir</button>`;
    return `<section class="personal-media-item chest-item"><div class="chest-item-main"><header class="chest-item-heading"><div><strong>${esc(chest.name)}</strong><small class="chest-access-label">${esc(accessLabel)}</small></div><button type="button" class="chest-delete-button" data-delete-chest="${esc(chest.id)}" aria-label="Supprimer le coffre">×</button></header>${contents}</div></section>`;
  }

  function render() {
    const context=scopeApi()?.getContext?.(); if(!context) return;
    const data=read(); const chests=Array.isArray(data.chests)?data.chests:[];
    const photoById = new Map((window.PersonalMediaGallery?.list?.() || []).map(photo => [String(photo.id), photo]));
    $('memoryChests').innerHTML = chests.length ? chests.map(chest => renderChestCard(chest, photoById)).join('') : '<p class="personal-media-note">Aucun coffre pour l’instant.</p>';
    $('privateAlbums').innerHTML=(data.privateAlbums||[]).length?data.privateAlbums.map(a=>`<div class="personal-media-item"><span>🔒 ${esc(a.name)}</span><span><button type="button" data-rename-album="${esc(a.id)}">Renommer</button> <button type="button" data-open-album="${esc(a.id)}">Déverrouiller</button></span></div>`).join(''):'<p class="personal-media-note">Aucun album privé pour l’instant.</p>';
    const hidden=new Set(data.privatePhotoIds||[]); const photos=(window.PersonalMediaGallery?.list?.()||[]).filter(p=>p.blob&&!hidden.has(String(p.id)));
    $('privatePhotoChoices').innerHTML=photos.map(p=>`<option value="${esc(p.id)}">${esc(p.name||'Photo')}</option>`).join('');
    $('slidePhotoChoices').innerHTML=photos.map(p=>`<option value="${esc(p.id)}">${esc(p.name||'Photo')}</option>`).join('');
  }
  function addSlides() { const overlay=document.createElement('div');overlay.className='slideshow-overlay';overlay.hidden=true;overlay.innerHTML='<img alt="Souvenir"/><div class="slideshow-controls"><button type="button" data-slide="prev">← Précédente</button><button type="button" data-slide="toggle">Pause</button><button type="button" data-slide="next">Suivante →</button><button type="button" data-slide="fullscreen">Plein écran</button><button type="button" data-slide="close">Quitter</button></div>';document.body.append(overlay);let photos=[],index=0,timer=null,paused=false,url=null;const image=overlay.querySelector('img');function show(){if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(photos[index].blob);image.src=url;}function stop(){clearInterval(timer);timer=null;paused=true;overlay.hidden=true;if(url)URL.revokeObjectURL(url);url=null;if(document.fullscreenElement)document.exitFullscreen?.();}overlay.addEventListener('click',async e=>{const action=e.target.dataset.slide;if(!action)return;if(action==='close')return stop();if(action==='next'||action==='prev'){index=(index+(action==='next'?1:photos.length-1))%photos.length;show();return;}if(action==='toggle'){paused=!paused;e.target.textContent=paused?'Reprendre':'Pause';if(timer)clearInterval(timer);if(!paused)timer=setInterval(()=>{index=(index+1)%photos.length;show();},Number($('slideDuration').value)*1000);return;}if(action==='fullscreen'){if(!document.fullscreenElement)await overlay.requestFullscreen?.();else await document.exitFullscreen?.();}});$('startSlideshow').addEventListener('click',()=>{const all=(window.PersonalMediaGallery?.list?.()||[]).filter(p=>p.blob&&!(read().privatePhotoIds||[]).includes(String(p.id)));const selected=new Set([...$('slidePhotoChoices').selectedOptions].map(o=>o.value));photos=selected.size?all.filter(p=>selected.has(String(p.id))):all;if(!photos.length)return alert('Ajoutez des photos visibles à la galerie pour lancer un diaporama.');index=0;paused=false;overlay.dataset.transition=$('slideTransition').value;overlay.hidden=false;show();timer=setInterval(()=>{index=(index+1)%photos.length;show();},Number($('slideDuration').value)*1000);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!overlay.hidden)stop();});window.addEventListener('carnet:local-data-scope',stop);window.addEventListener('carnet:local-data-locked',stop); }
  function initialize() {
    if(!$('memoryChestForm'))return;
    $('memoryChestForm').elements.mode.addEventListener('change',e=>{const field=document.querySelector('[data-chest-date]');field.hidden=e.target.value!=='timed';$('memoryChestForm').elements.openAt.required=e.target.value==='timed';});
    $('memoryChestForm').addEventListener('submit',e=>{e.preventDefault();try{const form=e.currentTarget;const f=new FormData(form);if(f.get('mode')==='timed'&&(!f.get('openAt')||new Date(f.get('openAt')).getTime()<=Date.now()))throw new Error('Choisissez une date future pour le coffre temporel.');const data=read();data.chests=[...(data.chests||[]),{id:id(),name:f.get('name').trim(),mode:f.get('mode'),openAt:f.get('mode')==='timed'?new Date(f.get('openAt')).toISOString():null,note:f.get('note').trim(),createdAt:Date.now()}];write(data);form.reset();document.querySelector('[data-chest-date]').hidden=true;render();}catch(error){showError(error);}});
    $('memoryChests').addEventListener('click',async e=>{const addButton=e.target.closest('[data-add-chest-memory]');if(addButton){await openChestSelector(addButton.dataset.addChestMemory);return;}const openButton=e.target.closest('[data-open-chest-memory]');if(openButton){await openChestMemory(openButton.dataset.openChestMemory,openButton.dataset.memoryId);return;}const removeButton=e.target.closest('[data-remove-chest-memory]');if(removeButton){const data=read(),chest=(data.chests||[]).find(item=>item.id===removeButton.dataset.removeChestMemory);if(!chest||chestIsLocked(chest))return showError(new Error('Le contenu de ce coffre est verrouillé.'));if(!confirm('Retirer ce souvenir du coffre ? L’original restera dans sa bibliothèque.'))return;chest.memories=(chest.memories||[]).filter(memory=>memoryKey(memory)!==removeButton.dataset.memoryKey);try{write(data);render();}catch(error){showError(error);}return;}const deleteButton=e.target.closest('[data-delete-chest]');if(!deleteButton||!confirm('Supprimer ce coffre et son souvenir ?'))return;try{const data=read();data.chests=(data.chests||[]).filter(x=>x.id!==deleteButton.dataset.deleteChest);write(data);render();}catch(error){showError(error);}});
    $('privateAlbumForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget;const f=new FormData(form);const password=String(f.get('password'));if(password.length<8)return showError(new Error('Le mot de passe doit contenir au moins 8 caractères.'));const button=form.querySelector('button');button.disabled=true;try{const albumId=id(),salt=crypto.getRandomValues(new Uint8Array(16)),key=await derive(password,salt),marker=await seal(key,new TextEncoder().encode(`Notre Carnet:${albumId}`));const selected=[...form.elements.photoIds.selectedOptions].map(o=>o.value);const photos=(window.PersonalMediaGallery?.list?.()||[]).filter(p=>selected.includes(String(p.id)));const records=[];for(const photo of photos){const encrypted=await seal(key,await photo.blob.arrayBuffer());records.push({id:`${albumId}:${photo.id}`,albumId,photoId:String(photo.id),name:photo.name||'',type:photo.blob.type,iv:encrypted.iv,cipher:encrypted.cipher});}await transact('readwrite',store=>records.forEach(record=>store.put(record)));const data=read();data.privateAlbums=[...(data.privateAlbums||[]),{id:albumId,name:String(f.get('name')).trim(),salt:[...salt],marker,createdAt:Date.now(),count:photos.length}];data.privatePhotoIds=[...(data.privatePhotoIds||[]),...photos.map(p=>String(p.id))];write(data);for(const photo of photos)await window.PersonalMediaGallery.delete(photo.id);await window.PersonalMediaGallery.refresh();form.reset();render();}catch(error){showError(error);}finally{button.disabled=false;}});
    $('privateAlbums').addEventListener('click',async e=>{const rename=e.target.closest('[data-rename-album]');if(rename){const data=read(),album=data.privateAlbums.find(a=>a.id===rename.dataset.renameAlbum),name=prompt('Nouveau nom de l’album',album?.name||'');if(name?.trim())try{album.name=name.trim();write(data);render();}catch(error){showError(error);}return;}const button=e.target.closest('[data-open-album]');if(!button)return;const album=read().privateAlbums?.find(a=>a.id===button.dataset.openAlbum);if(!album)return;const password=prompt(`Mot de passe de « ${album.name} »`);if(password===null)return;try{const key=await derive(password,new Uint8Array(album.salt));const marker=await open(key,album.marker);if(new TextDecoder().decode(marker)!==`Notre Carnet:${album.id}`)throw new Error('Mot de passe incorrect.');const entries=await getEncrypted(album.id);if(!entries.length){alert('Cet album ne contient pas de photos.');return;}const modal=document.createElement('dialog');modal.className='private-album-dialog';modal.innerHTML=`<h2>${esc(album.name)}</h2><div class="private-album-photos"></div><button type="button" data-close-private>Verrouiller et fermer</button><button type="button" data-remove-protection>Déchiffrer et remettre dans la galerie</button>`;const host=modal.querySelector('div');for(const entry of entries){const bytes=await open(key,entry),blob=new Blob([bytes],{type:entry.type}),src=URL.createObjectURL(blob),img=document.createElement('img');img.src=src;img.alt=entry.name;img.onload=()=>URL.revokeObjectURL(src);host.append(img);}document.body.append(modal);modal.showModal();modal.querySelector('[data-close-private]').onclick=()=>modal.close();modal.querySelector('[data-remove-protection]').onclick=async()=>{if(!confirm('Retirer le chiffrement et replacer les photos dans la galerie ?'))return;try{for(const entry of entries){const bytes=await open(key,entry);await window.PersonalMediaGallery.restore({id:entry.photoId,name:entry.name,added:Date.now(),favorite:false},new Blob([bytes],{type:entry.type}));}await transact('readwrite',store=>entries.forEach(entry=>store.delete(entry.id)));const data=read();data.privateAlbums=(data.privateAlbums||[]).filter(a=>a.id!==album.id);data.privatePhotoIds=(data.privatePhotoIds||[]).filter(photoId=>!entries.some(entry=>entry.photoId===photoId));write(data);modal.close();render();}catch(error){showError(error);}};modal.onclose=()=>modal.remove();}catch(error){showError(error);}});
    render();addSlides();window.addEventListener('carnet:local-data-scope',()=>{dbPromise=null;if(chestPhotoPicker?.open)chestPhotoPicker.close();if(chestSelector?.open)chestSelector.close();if(chestReader?.open)chestReader.close();document.querySelectorAll('.private-album-dialog[open]').forEach(dialog=>dialog.close());render();});window.addEventListener('carnet:local-data-locked',()=>{dbPromise=null;if(chestPhotoPicker?.open)chestPhotoPicker.close();if(chestSelector?.open)chestSelector.close();if(chestReader?.open)chestReader.close();document.querySelectorAll('.private-album-dialog').forEach(dialog=>dialog.remove());$('memoryChests').replaceChildren();$('privateAlbums').replaceChildren();$('privatePhotoChoices').replaceChildren();});setInterval(render,60000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();
