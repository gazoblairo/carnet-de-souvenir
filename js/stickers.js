(function(window) {
  'use strict';

  const DB_NAME = 'carnet-sticker-library-db';
  const DB_VERSION = 1;
  const MAX_EDGE = 768;
  const HISTORY_LIMIT = 12;
  const CATEGORIES = Object.freeze({
    romantique: { label: 'Romantique', color: '#f5c7d8', entries: [['love-heart', '❤️', 'Je t’aime'], ['rose', '🌹', 'Pour toi'], ['kiss', '😘', 'Un bisou'] ] },
    mignon: { label: 'Mignon', color: '#ffe6a7', entries: [['cuddle', '🥰', 'Tout doux'], ['bunny', '🐰', 'Petit lapin'], ['bear', '🧸', 'Mon doudou'] ] },
    drole: { label: 'Drôle', color: '#d7e8bb', entries: [['laugh', '😂', 'Éclat de rire'], ['silly', '🤪', 'Un peu fou'], ['oops', '🙈', 'Oups'] ] },
    expressions: { label: 'Expressions du quotidien', color: '#d8d2f4', entries: [['hello', '👋', 'Coucou'], ['thanks', '🙏', 'Merci'], ['sleep', '😴', 'Bonne nuit'] ] }
  });
  const state = { initialized: false, category: 'all', tab: 'catalogue', selected: null, selectedPanelId: 'catalogStickerSelection', personal: [], preferences: new Map(), objectUrls: new Map(), selectedObjectUrl: null, dbPromise: null, source: null, mask: null, canvas: null, history: [], historyIndex: -1, brush: 'keep', panMode: false, zoom: 1, panX: 0, panY: 0, drawing: false, lastExport: null, exportUrl: null };
  const catalog = Object.entries(CATEGORIES).flatMap(([category, group]) => group.entries.map(([id, emoji, title]) => ({
    id, category, emoji, title, color: group.color, builtIn: true
  })));

  function getElement(id) { return window.document?.getElementById(id) || null; }
  function getUserId() { return window.MessageModule?.getState?.().userId || null; }
  function setStatus(text) { const node = getElement('stickerLibraryStatus'); if (node) node.textContent = text || ''; }
  function openDatabase() {
    if (state.dbPromise) return state.dbPromise;
    if (!window.indexedDB) return Promise.reject(new Error('IndexedDB n’est pas disponible sur cet appareil.'));
    state.dbPromise = new Promise((resolve, reject) => {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('items')) {
          const items = db.createObjectStore('items', { keyPath: ['userId', 'id'] });
          items.createIndex('by_user', 'userId', { unique: false });
        }
        if (!db.objectStoreNames.contains('preferences')) db.createObjectStore('preferences', { keyPath: ['userId', 'id'] });
      };
      request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };
      request.onerror = () => reject(request.error || new Error('La collection locale n’a pas pu être ouverte.'));
      request.onblocked = () => reject(new Error('Fermez puis rouvrez les autres onglets de Notre Carnet pour accéder à la collection.'));
    }).catch(error => { state.dbPromise = null; throw error; });
    return state.dbPromise;
  }
  function transactionDone(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error || new Error('Écriture de la collection impossible.'));
      transaction.onabort = () => reject(transaction.error || new Error('Écriture de la collection annulée.'));
    });
  }
  async function putItem(record) {
    const userId = getUserId();
    if (!userId) throw new Error('Connectez-vous pour utiliser votre collection personnelle.');
    const db = await openDatabase();
    const transaction = db.transaction('items', 'readwrite');
    transaction.objectStore('items').put({ ...record, userId, updatedAt: Date.now() });
    await transactionDone(transaction);
    return record;
  }
  async function getItems() {
    const userId = getUserId();
    if (!userId) return [];
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction('items', 'readonly').objectStore('items').index('by_user').getAll(userId);
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error || new Error('Lecture de la collection impossible.'));
    });
  }
  async function getPreference(id) {
    const userId = getUserId();
    if (!userId) return null;
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const request = db.transaction('preferences', 'readonly').objectStore('preferences').get([userId, id]);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Lecture des préférences impossible.'));
    });
  }
  async function setPreference(id, patch) {
    const userId = getUserId();
    if (!userId) throw new Error('Connectez-vous pour enregistrer vos préférences.');
    const db = await openDatabase();
    const transaction = db.transaction('preferences', 'readwrite');
    const store = transaction.objectStore('preferences');
    const request = store.get([userId, id]);
    await new Promise((resolve, reject) => {
      request.onsuccess = () => { store.put({ ...(request.result || {}), ...patch, userId, id }); resolve(true); };
      request.onerror = () => reject(request.error || new Error('Écriture des préférences impossible.'));
    });
    await transactionDone(transaction);
  }
  async function hydrate() {
    state.personal = await getItems();
    const db = await openDatabase();
    const userId = getUserId();
    state.preferences.clear();
    if (!userId) return;
    await new Promise((resolve, reject) => {
      const request = db.transaction('preferences', 'readonly').objectStore('preferences').getAll();
      request.onsuccess = () => { (request.result || []).filter(item => item.userId === userId).forEach(item => state.preferences.set(item.id, item)); resolve(true); };
      request.onerror = () => reject(request.error || new Error('Lecture des préférences impossible.'));
    });
  }

  function svgPreview(entry) {
    const color = entry.color || '#e8d6ee';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="200" viewBox="0 0 240 200"><ellipse cx="120" cy="105" rx="91" ry="78" fill="${color}"/><path d="M35 155c40 18 121 20 171-2" fill="none" stroke="#fff" stroke-opacity=".78" stroke-width="8" stroke-linecap="round"/><text x="120" y="112" text-anchor="middle" dominant-baseline="middle" font-size="88">${entry.emoji || '💌'}</text><text x="120" y="174" text-anchor="middle" font-family="sans-serif" font-size="19" font-weight="700" fill="#5b3454">${entry.title.replace(/[<>&]/g, '')}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  function createImage(src) {
    return new Promise((resolve, reject) => {
      const image = new window.Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Le sticker ne peut pas être prévisualisé.'));
      image.src = src;
    });
  }
  async function catalogToPng(entry) {
    const image = await createImage(svgPreview(entry));
    const canvas = window.document.createElement('canvas');
    canvas.width = 480; canvas.height = 400;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvasToPng(canvas);
  }
  function canvasToPng(canvas) {
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Export PNG impossible.')), 'image/png'));
  }
  function renderMaskedPreview(source, mask) {
    const canvas = makeCanvas(source.width, source.height); const context = canvas.getContext('2d');
    context.drawImage(source, 0, 0); context.globalCompositeOperation = 'destination-in';
    context.drawImage(mask, 0, 0); context.globalCompositeOperation = 'source-over';
    return canvas;
  }
  function applyBrushToMask(mask, point, radius, mode) {
    const context = mask.getContext('2d');
    context.globalCompositeOperation = mode === 'erase' ? 'destination-out' : 'source-over';
    context.fillStyle = '#fff'; context.beginPath(); context.arc(point.x, point.y, radius, 0, Math.PI * 2); context.fill();
    context.globalCompositeOperation = 'source-over';
  }
  function asStickerFile(blob, entry) {
    const name = `${(entry.title || 'sticker').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'sticker'}.png`;
    let file;
    if (typeof window.File === 'function') file = new window.File([blob], name, { type: 'image/png' });
    else { file = blob; Object.defineProperty(file, 'name', { value: name, configurable: true }); }
    for (const [key, value] of Object.entries({ stickerId: entry.id, category: entry.category || 'personal', title: entry.title || 'Sticker' })) {
      try { Object.defineProperty(file, key, { value, configurable: true }); } catch { /* Metadata can still travel in the visible title. */ }
    }
    return file;
  }
  async function sendSticker(entry, blob = null) {
    try {
      const stateNow = window.MessageModule?.getState?.();
      if (!stateNow?.userId || !stateNow?.conversationId) throw new Error('La conversation n’est pas prête. Réessayez après son chargement.');
      const png = blob || (entry.blob instanceof Blob ? entry.blob : await catalogToPng(entry));
      const file = asStickerFile(png, entry);
      const replyId = window.MessageReplyBridge?.getId?.() || null;
      const result = await window.MessageModule.sendMediaFiles([file], 'sticker', replyId);
      if (!result?.messages?.length) throw new Error(result?.errors?.[0]?.error || 'Le sticker n’a pas pu être ajouté à la file d’envoi.');
      window.MessageReplyBridge?.clear?.();
      try {
        await setPreference(entry.id, { favorite: !!state.preferences.get(entry.id)?.favorite, recentAt: Date.now() });
        await hydrate(); renderLibrary();
      } catch (error) {
        setStatus('Sticker ajouté à la conversation ; la mise à jour des récents sur cet appareil a échoué.');
        return result;
      }
      setStatus(window.navigator?.onLine === false ? 'Sticker enregistré, en attente de connexion.' : 'Sticker envoyé.');
      return result;
    } catch (error) {
      setStatus(error.message || 'Le sticker n’a pas pu être envoyé.');
      return { messages: [], errors: [{ error: error.message || String(error) }] };
    }
  }
  async function saveSticker(record) {
    const id = record.id || `custom-${window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
    const safeRecord = {
      id, title: String(record.title || 'Mon sticker').slice(0, 48), category: record.category || 'personal',
      blob: record.blob, createdAt: record.createdAt || Date.now(), favorite: !!record.favorite, recentAt: record.recentAt || 0
    };
    if (!(safeRecord.blob instanceof Blob) || safeRecord.blob.type !== 'image/png') throw new Error('Seul le sticker PNG final peut être enregistré.');
    await putItem(safeRecord);
    await hydrate();
    renderLibrary();
    return safeRecord;
  }
  async function saveReceivedSticker(messageId) {
    try {
      const message = window.MessageModule?.getMessage?.(messageId);
      if (!message || message.type !== 'sticker') throw new Error('Ce sticker n’est plus disponible.');
      const blob = message.metadata?.localBlob || await window.MessageModule.cacheRemoteMedia(messageId);
      if (!blob) throw new Error('Le sticker n’a pas pu être téléchargé pour la collection locale.');
      const id = `received-${String(messageId)}`;
      await saveSticker({ id, title: message.metadata?.title || message.metadata?.name || 'Sticker reçu', category: 'received', blob });
      setStatus('Sticker enregistré dans Mes stickers.');
      return true;
    } catch (error) {
      setStatus(error.message || 'Enregistrement du sticker impossible.');
      return false;
    }
  }
  async function toggleFavorite(entry) {
    const current = state.preferences.get(entry.id);
    await setPreference(entry.id, { favorite: !current?.favorite, recentAt: current?.recentAt || 0 });
    await hydrate(); renderLibrary();
  }

  function svgCard(entry, personal = false) {
    const button = window.document.createElement('button');
    button.type = 'button'; button.className = 'sticker-card'; button.dataset.stickerSelect = entry.id;
    const preview = window.document.createElement('img');
    preview.alt = entry.title; preview.loading = 'lazy';
    if (personal && entry.blob instanceof Blob) {
      let url = state.objectUrls.get(entry.id);
      if (!url) { url = URL.createObjectURL(entry.blob); state.objectUrls.set(entry.id, url); }
      preview.src = url;
    } else preview.src = svgPreview(entry);
    const title = window.document.createElement('span'); title.textContent = entry.title;
    button.append(preview, title);
    const favorite = window.document.createElement('button');
    favorite.type = 'button'; favorite.className = 'sticker-favorite'; favorite.dataset.stickerFavorite = entry.id;
    favorite.setAttribute('aria-label', state.preferences.get(entry.id)?.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris');
    favorite.textContent = state.preferences.get(entry.id)?.favorite ? '♥' : '♡';
    const card = window.document.createElement('article'); card.className = 'sticker-card-wrap'; card.append(button, favorite);
    return card;
  }
  function selectSticker(entry, panelId = state.selectedPanelId) {
    state.selected = entry;
    state.selectedPanelId = panelId;
    const panel = getElement(panelId);
    if (!panel) return;
    panel.replaceChildren();
    const image = window.document.createElement('img');
    if (state.selectedObjectUrl) URL.revokeObjectURL(state.selectedObjectUrl);
    state.selectedObjectUrl = entry.blob instanceof Blob ? URL.createObjectURL(entry.blob) : null;
    image.src = state.selectedObjectUrl || svgPreview(entry); image.alt = entry.title;
    const send = window.document.createElement('button'); send.type = 'button'; send.dataset.sendSticker = entry.id; send.textContent = 'Envoyer ce sticker';
    panel.append(image, send);
    if (!state.personal.some(item => item.id === entry.id)) {
      const save = window.document.createElement('button'); save.type = 'button'; save.dataset.saveCatalogSticker = entry.id; save.textContent = 'Ajouter à Mes stickers'; panel.appendChild(save);
    }
    panel.hidden = false;
  }
  function renderGrid(id, entries, personal = false) {
    const grid = getElement(id); if (!grid) return;
    grid.replaceChildren(...entries.map(entry => svgCard(entry, personal)));
  }
  function renderLibrary() {
    state.objectUrls.forEach(url => URL.revokeObjectURL(url)); state.objectUrls.clear();
    const catalogItems = state.category === 'all' ? catalog : catalog.filter(item => item.category === state.category);
    const recentItems = [...catalog, ...state.personal].filter(item => state.preferences.get(item.id)?.recentAt).sort((a, b) => state.preferences.get(b.id).recentAt - state.preferences.get(a.id).recentAt).slice(0, 8);
    const favorites = [...catalog, ...state.personal].filter(item => state.preferences.get(item.id)?.favorite);
    renderGrid('catalogStickerGrid', catalogItems);
    renderGrid('recentStickersGrid', recentItems, true);
    renderGrid('favoriteStickerGrid', favorites, true);
    renderGrid('personalStickerGrid', state.personal, true);
    const recentShelf = getElement('recentStickersShelf'); if (recentShelf) recentShelf.hidden = !recentItems.length;
    const label = getElement('activeStickerCategoryLabel'); if (label) label.textContent = state.category === 'all' ? 'Tous' : CATEGORIES[state.category]?.label || 'Tous';
    if (state.selected) selectSticker(state.selected, state.selectedPanelId);
  }
  function setTab(tab) {
    state.tab = tab;
    window.document.querySelectorAll('[data-sticker-tab]').forEach(button => {
      const active = button.dataset.stickerTab === tab;
      button.classList.toggle('is-active', active); button.setAttribute('aria-selected', String(active));
    });
    window.document.querySelectorAll('[data-sticker-pane]').forEach(pane => {
      const active = pane.dataset.stickerPane === tab; pane.hidden = !active; pane.classList.toggle('is-active', active);
    });
  }
  function openLibrary() {
    const dialog = getElement('stickerLibraryDialog');
    if (!dialog) return;
    void hydrate().then(renderLibrary).catch(error => setStatus(error.message));
    if (!dialog.open) dialog.showModal();
    setTab('catalogue'); setStatus('');
  }

  function makeCanvas(width, height) {
    const canvas = window.document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas;
  }
  function fitSource(image) {
    const ratio = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * ratio)); const height = Math.max(1, Math.round(image.height * ratio));
    state.source = makeCanvas(width, height); state.source.getContext('2d', { alpha: true }).drawImage(image, 0, 0, width, height);
    state.mask = makeCanvas(width, height);
    const maskContext = state.mask.getContext('2d', { willReadFrequently: true }); maskContext.fillStyle = '#fff'; maskContext.fillRect(0, 0, width, height);
    state.zoom = 1; state.panX = state.panY = 0; state.history = []; state.historyIndex = -1; pushHistory(); drawEditor();
    getElement('stickerEditor').hidden = false;
    getElement('saveCreatedSticker').disabled = false;
  }
  function currentAlpha() {
    const data = state.mask.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, state.mask.width, state.mask.height).data;
    const alpha = new Uint8Array(state.mask.width * state.mask.height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    return alpha;
  }
  function pushHistory() {
    if (!state.mask) return;
    state.history.splice(state.historyIndex + 1);
    state.history.push(currentAlpha());
    if (state.history.length > HISTORY_LIMIT) state.history.shift();
    state.historyIndex = state.history.length - 1; updateHistoryControls();
  }
  function updateHistoryControls() {
    const undo = getElement('stickerUndo'), redo = getElement('stickerRedo');
    if (undo) undo.disabled = state.historyIndex <= 0;
    if (redo) redo.disabled = state.historyIndex < 0 || state.historyIndex >= state.history.length - 1;
  }
  function restoreHistory(index) {
    const alpha = state.history[index]; if (!alpha || !state.mask) return;
    const context = state.mask.getContext('2d'); const image = context.createImageData(state.mask.width, state.mask.height);
    for (let i = 0; i < alpha.length; i++) { const p = i * 4; image.data[p] = image.data[p + 1] = image.data[p + 2] = 255; image.data[p + 3] = alpha[i]; }
    context.putImageData(image, 0, 0); state.historyIndex = index; updateHistoryControls(); drawEditor();
  }
  function composeMaskedCanvas() {
    return renderMaskedPreview(state.source, state.mask);
  }
  function drawEditor() {
    const canvas = state.canvas || getElement('stickerEditorCanvas');
    if (!canvas || !state.source) return;
    state.canvas = canvas;
    const context = canvas.getContext('2d'); context.clearRect(0, 0, canvas.width, canvas.height);
    const preview = composeMaskedCanvas();
    const fit = Math.min(canvas.width / state.source.width, canvas.height / state.source.height);
    const scale = fit * state.zoom;
    const x = (canvas.width - state.source.width * scale) / 2 + state.panX;
    const y = (canvas.height - state.source.height * scale) / 2 + state.panY;
    context.drawImage(preview, x, y, state.source.width * scale, state.source.height * scale);
  }
  function pointForEvent(event) {
    const rect = state.canvas.getBoundingClientRect();
    const fit = Math.min(state.canvas.width / state.source.width, state.canvas.height / state.source.height) * state.zoom;
    const x = (event.clientX - rect.left) * state.canvas.width / rect.width;
    const y = (event.clientY - rect.top) * state.canvas.height / rect.height;
    return { x: (x - ((state.canvas.width - state.source.width * fit) / 2 + state.panX)) / fit,
      y: (y - ((state.canvas.height - state.source.height * fit) / 2 + state.panY)) / fit };
  }
  function paintAt(point) {
    if (!state.mask) return;
    applyBrushToMask(state.mask, point, Number(getElement('stickerBrushSize')?.value || 48) / 2, state.brush);
    state.lastExport = null; drawEditor();
  }
  async function exportSticker() {
    if (!state.source || !state.mask) throw new Error('Choisissez une photo avant de créer un sticker.');
    const canvas = composeMaskedCanvas(); const context = canvas.getContext('2d');
    if (getElement('stickerOutline')?.checked) {
      const cutout = makeCanvas(canvas.width, canvas.height); cutout.getContext('2d').drawImage(canvas, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      const radius = Math.max(2, Math.round(Math.max(canvas.width, canvas.height) * 0.008));
      for (let angle = 0; angle < 2 * Math.PI; angle += Math.PI / 4) context.drawImage(state.mask, Math.cos(angle) * radius, Math.sin(angle) * radius);
      context.drawImage(cutout, 0, 0);
    }
    const decoration = getElement('stickerDecoration')?.value;
    if (decoration && decoration !== 'none') {
      context.font = `${Math.max(22, Math.round(Math.max(canvas.width, canvas.height) * 0.09))}px system-ui, sans-serif`;
      context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(decoration === 'heart' ? '♡' : '✦', canvas.width * 0.86, canvas.height * 0.16);
      if (decoration === 'heart') context.fillText('♡', canvas.width * 0.15, canvas.height * 0.82);
    }
    return canvasToPng(canvas);
  }
  async function showExportPreview() {
    try {
      if (state.exportUrl) URL.revokeObjectURL(state.exportUrl);
      state.lastExport = await exportSticker(); state.exportUrl = URL.createObjectURL(state.lastExport);
      const panel = getElement('stickerExportPreview'); panel.replaceChildren();
      const image = window.document.createElement('img'); image.src = state.exportUrl; image.alt = 'Aperçu du sticker transparent'; panel.appendChild(image); panel.hidden = false;
      getElement('saveCreatedSticker').disabled = false; setStatus('Aperçu PNG transparent prêt à enregistrer.');
    } catch (error) { setStatus(error.message); }
  }
  async function loadPhoto(file) {
    if (!file || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setStatus('Choisissez une photo JPEG, PNG ou WebP.'); return; }
    if (file.size > 20 * 1024 * 1024) { setStatus('La photo est trop grande pour être éditée sur cet appareil (maximum 20 Mio).'); return; }
    try {
      let image;
      if (typeof window.createImageBitmap === 'function') image = await window.createImageBitmap(file, { imageOrientation: 'from-image' });
      else {
        const url = URL.createObjectURL(file);
        try { image = await createImage(url); } finally { URL.revokeObjectURL(url); }
      }
      fitSource(image); state.lastExport = null;
      if (typeof image.close === 'function') image.close();
      getElement('stickerExportPreview').hidden = true;
      getElement('stickerName').value = file.name.replace(/\.[^.]+$/, '').slice(0, 48);
      setStatus('Peignez la photo : choisissez Conserver ou Effacer.');
    } catch (error) { setStatus(error.message || 'Cette photo ne peut pas être ouverte.'); }
  }
  function bindEditor() {
    const canvas = getElement('stickerEditorCanvas'); if (!canvas) return;
    state.canvas = canvas;
    window.document.querySelectorAll('[data-sticker-brush]').forEach(button => button.addEventListener('click', () => {
      state.brush = button.dataset.stickerBrush;
      window.document.querySelectorAll('[data-sticker-brush]').forEach(item => { const active = item === button; item.classList.toggle('is-active', active); item.setAttribute('aria-pressed', String(active)); });
    }));
    getElement('stickerPanToggle')?.addEventListener('click', event => { state.panMode = !state.panMode; event.currentTarget.setAttribute('aria-pressed', String(state.panMode)); event.currentTarget.classList.toggle('is-active', state.panMode); });
    getElement('stickerBrushSize')?.addEventListener('input', event => { getElement('stickerBrushSizeValue').textContent = `${event.target.value} px`; });
    getElement('stickerZoom')?.addEventListener('input', event => { state.zoom = Number(event.target.value); getElement('stickerZoomValue').textContent = `${Math.round(state.zoom * 100)}%`; drawEditor(); });
    getElement('stickerUndo')?.addEventListener('click', () => restoreHistory(Math.max(0, state.historyIndex - 1)));
    getElement('stickerRedo')?.addEventListener('click', () => restoreHistory(Math.min(state.history.length - 1, state.historyIndex + 1)));
    canvas.addEventListener('pointerdown', event => {
      if (!state.source) return;
      event.preventDefault(); canvas.setPointerCapture?.(event.pointerId); state.drawing = true;
      state.pointerStart = { x: event.clientX, y: event.clientY, panX: state.panX, panY: state.panY };
      if (!state.panMode) paintAt(pointForEvent(event));
    });
    canvas.addEventListener('pointermove', event => {
      if (!state.drawing || !state.source) return;
      if (state.panMode) { const rect = canvas.getBoundingClientRect(); state.panX = state.pointerStart.panX + (event.clientX - state.pointerStart.x) * canvas.width / rect.width; state.panY = state.pointerStart.panY + (event.clientY - state.pointerStart.y) * canvas.height / rect.height; drawEditor(); }
      else paintAt(pointForEvent(event));
    });
    const stop = () => { if (!state.drawing) return; state.drawing = false; if (!state.panMode) pushHistory(); };
    canvas.addEventListener('pointerup', stop); canvas.addEventListener('pointercancel', stop); canvas.addEventListener('lostpointercapture', stop);
    getElement('stickerPreviewButton')?.addEventListener('click', () => { void showExportPreview(); });
    getElement('stickerOutline')?.addEventListener('change', () => { state.lastExport = null; });
    getElement('stickerDecoration')?.addEventListener('change', () => { state.lastExport = null; });
    getElement('saveCreatedSticker')?.addEventListener('click', async () => {
      try {
        const blob = state.lastExport || await exportSticker();
        const title = getElement('stickerName').value.trim() || 'Mon sticker';
        await saveSticker({ title, category: 'personal', blob });
        setStatus('Sticker enregistré dans votre collection personnelle.'); setTab('personal');
      } catch (error) { setStatus(error.message || 'Enregistrement impossible.'); }
    });
    getElement('stickerPhotoInput')?.addEventListener('change', event => { void loadPhoto(event.target.files?.[0]); event.target.value = ''; });
  }
  function initialize() {
    if (state.initialized) return;
    state.initialized = true;
    getElement('chooseMessageStickers')?.addEventListener('click', () => { getElement('messageAttachmentMenu')?.close(); openLibrary(); });
    getElement('closeStickerLibrary')?.addEventListener('click', () => getElement('stickerLibraryDialog')?.close());
    getElement('stickerLibraryDialog')?.addEventListener('close', () => {
      state.objectUrls.forEach(url => URL.revokeObjectURL(url)); state.objectUrls.clear();
      if (state.selectedObjectUrl) URL.revokeObjectURL(state.selectedObjectUrl);
      state.selectedObjectUrl = null;
      if (state.exportUrl) URL.revokeObjectURL(state.exportUrl);
      state.exportUrl = null;
    });
    window.document.querySelectorAll('[data-sticker-tab]').forEach(button => button.addEventListener('click', () => setTab(button.dataset.stickerTab)));
    window.document.querySelectorAll('[data-sticker-category]').forEach(button => button.addEventListener('click', () => {
      state.category = button.dataset.stickerCategory;
      window.document.querySelectorAll('[data-sticker-category]').forEach(item => item.classList.toggle('is-active', item === button)); renderLibrary();
    }));
    getElement('stickerLibraryDialog')?.addEventListener('click', async event => {
      const favoriteButton = event.target.closest?.('[data-sticker-favorite]');
      if (favoriteButton) { event.preventDefault(); event.stopPropagation(); const entry = [...catalog, ...state.personal].find(item => item.id === favoriteButton.dataset.stickerFavorite); if (entry) { try { await toggleFavorite(entry); } catch (error) { setStatus(error.message); } } return; }
      const selectButton = event.target.closest?.('[data-sticker-select]');
      if (selectButton) { const entry = [...catalog, ...state.personal].find(item => item.id === selectButton.dataset.stickerSelect); if (entry) selectSticker(entry, selectButton.closest?.('[data-sticker-pane]')?.dataset.stickerPane === 'personal' ? 'personalStickerSelection' : 'catalogStickerSelection'); return; }
      const sendButton = event.target.closest?.('[data-send-sticker]');
      if (sendButton && state.selected) { const entry = state.selected; void sendSticker(entry, entry.blob || null); return; }
      const saveButton = event.target.closest?.('[data-save-catalog-sticker]');
      if (saveButton && state.selected) {
        try { const blob = state.selected.blob || await catalogToPng(state.selected); await saveSticker({ id: state.selected.id, title: state.selected.title, category: state.selected.category, blob }); setStatus('Sticker ajouté à Mes stickers.'); }
        catch (error) { setStatus(error.message); }
      }
    });
    window.document.addEventListener('click', event => {
      const button = event.target.closest?.('[data-save-sticker-id]');
      if (button) { event.preventDefault(); event.stopPropagation(); void saveReceivedSticker(button.dataset.saveStickerId); }
    });
    bindEditor();
  }

  window.StickerModule = {
    initialize, getStickers: getItems, loadLibrary: hydrate,
    getLibraryState: async () => { await hydrate(); return { items: state.personal.slice(), favorites: [...state.preferences.values()].filter(item => item.favorite), recent: [...state.preferences.values()].filter(item => item.recentAt).sort((a, b) => b.recentAt - a.recentAt) }; },
    saveSticker, toggleFavorite, sendSticker, saveReceivedSticker, createCatalogPng: catalogToPng,
    createMaskedPreview: renderMaskedPreview, applyBrushToMask, canvasToPng, exportSticker,
    getCatalog: () => catalog.map(item => ({ ...item }))
  };
})(window);
