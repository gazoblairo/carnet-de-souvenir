(function (window, document) {
  'use strict';

  const DB_NAME = 'carnet-incoming-shares';
  const STORE = 'pending';
  const MAX_FILES = 10;
  const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

  function openDatabase() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Stockage temporaire indisponible.'));
    });
  }

  async function getShare(id, remove = false) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, remove ? 'readwrite' : 'readonly');
      const store = transaction.objectStore(STORE);
      const request = store.get(id);
      let result = null;
      request.onsuccess = () => {
        result = request.result || null;
        if (remove && result) store.delete(id);
      };
      transaction.oncomplete = () => { database.close(); resolve(result); };
      transaction.onerror = () => { database.close(); reject(transaction.error || request.error); };
    });
  }

  async function markShareComplete(id, key) {
    const database = await openDatabase();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      const request = store.get(id);
      request.onsuccess = () => {
        if (!request.result) return;
        const record = request.result;
        record.completed = [...new Set([...(record.completed || []), key])];
        store.put(record);
      };
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => { database.close(); reject(transaction.error || request.error); };
    });
  }

  function starts(bytes, values) { return values.some(value => value.every((byte, index) => bytes[index] === byte)); }

  async function detectType(file) {
    if (!file?.blob || !file.size || file.size > MAX_TOTAL_BYTES) return null;
    const bytes = new Uint8Array(await file.blob.slice(0, 16).arrayBuffer());
    const ascii = (start, length) => String.fromCharCode(...bytes.slice(start, start + length));
    if (starts(bytes, [[0xff, 0xd8, 0xff]])) return { type: 'image', mime: 'image/jpeg', extension: 'jpg' };
    if (starts(bytes, [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]])) return { type: 'image', mime: 'image/png', extension: 'png' };
    if (['GIF87a', 'GIF89a'].includes(ascii(0, 6))) return { type: 'image', mime: 'image/gif', extension: 'gif' };
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return { type: 'image', mime: 'image/webp', extension: 'webp' };
    if (ascii(4, 8).startsWith('ftypavif')) return { type: 'image', mime: 'image/avif', extension: 'avif' };
    if (ascii(0, 4) === 'OggS') return { type: 'audio', mime: 'audio/ogg', extension: 'ogg' };
    if (ascii(0, 4) === 'fLaC') return { type: 'audio', mime: 'audio/flac', extension: 'flac' };
    if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') return { type: 'audio', mime: 'audio/wav', extension: 'wav' };
    if (ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return { type: 'audio', mime: 'audio/mpeg', extension: 'mp3' };
    if (ascii(4, 4) === 'ftyp' && /^(M4A |isom|mp42)/.test(ascii(8, 4))) return { type: 'audio', mime: 'audio/mp4', extension: 'm4a' };
    if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return { type: 'audio', mime: 'audio/aac', extension: 'aac' };
    if (ascii(0, 4) === '\u001aE\u00df\u00a3') return { type: 'video', mime: 'video/webm', extension: 'webm' };
    if (ascii(4, 4) === 'ftyp') return { type: 'video', mime: 'video/mp4', extension: 'mp4' };
    return null;
  }

  function readVideoDuration(blob) {
    return new Promise((resolve, reject) => {
      const video = document.createElement('video');
      const url = URL.createObjectURL(blob);
      const cleanup = () => { URL.revokeObjectURL(url); video.removeAttribute('src'); video.load(); };
      video.preload = 'metadata';
      video.onloadedmetadata = () => { const duration = video.duration; cleanup(); duration > 0 && duration <= 90 ? resolve(duration) : reject(new Error('La vidéo doit durer au maximum 90 secondes.')); };
      video.onerror = () => { cleanup(); reject(new Error('Cette vidéo ne peut pas être lue par le navigateur.')); };
      video.src = url;
    });
  }

  function makeButton(label, className, parent, onClick) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = label; button.className = className;
    button.addEventListener('click', onClick); parent.appendChild(button); return button;
  }

  async function showIncomingShare(id) {
    let share;
    try { share = await getShare(id); }
    catch (error) { console.error('Could not read incoming share.', error); window.showToast?.('Le partage ne peut pas être ouvert sur cet appareil.'); return; }
    if (!share) { window.showToast?.('Ce partage a expiré ou a déjà été traité.'); return; }
    if (Date.now() - Number(share.createdAt || 0) > 24 * 60 * 60 * 1000) {
      await getShare(id, true).catch(() => {});
      window.showToast?.('Ce partage a expiré. Partagez-le à nouveau depuis l’autre application.');
      return;
    }

    const dialog = document.createElement('dialog');
    dialog.className = 'modal share-target-dialog';
    dialog.setAttribute('aria-labelledby', 'shareTargetTitle');
    const card = document.createElement('div'); card.className = 'modal-content';
    const heading = document.createElement('h2'); heading.id = 'shareTargetTitle'; heading.textContent = 'Contenu reçu';
    const intro = document.createElement('p'); intro.textContent = 'Vérifiez le contenu et confirmez son envoi vers la conversation actuelle.';
    const recipient = document.createElement('p'); recipient.textContent = 'Destinataire : votre conversation de couple'; recipient.className = 'share-target-recipient';
    const preview = document.createElement('div'); preview.className = 'share-target-preview';
    const sourceText = [share.title, share.text, share.url].filter(Boolean).join('\n');
    if (sourceText) { const text = document.createElement('p'); text.textContent = sourceText; preview.appendChild(text); }
    const files = Array.isArray(share.files) ? share.files.slice(0, MAX_FILES) : [];
    const total = files.reduce((sum, file) => sum + (Number(file.size) || 0), 0);
    const validated = [];
    const previewUrls = [];
    let invalidFile = false;
    for (const [index, file] of files.entries()) {
      const kind = await detectType(file);
      if (!kind || file.size > (kind.type === 'video' ? 25 : 50) * 1024 * 1024) invalidFile = true;
      const row = document.createElement('p');
      const alreadyQueued = (share.completed || []).includes(`file:${index}`);
      row.textContent = `${alreadyQueued ? '✓ Déjà ajouté · ' : ''}${file.name || 'Fichier'} · ${Math.ceil(file.size / 1024)} Ko${kind ? ` · ${kind.mime}${file.size > (kind.type === 'video' ? 25 : 50) * 1024 * 1024 ? ' · taille maximale dépassée' : ''}` : ' · format non pris en charge'}`;
      preview.appendChild(row);
      if (kind) {
        validated.push({ file, kind, index });
        const mediaUrl = URL.createObjectURL(file.blob);
        previewUrls.push(mediaUrl);
        const media = document.createElement(kind.type === 'image' ? 'img' : kind.type === 'video' ? 'video' : 'audio');
        media.src = mediaUrl;
        media.controls = kind.type !== 'image';
        if (kind.type === 'image') media.alt = 'Aperçu du fichier partagé';
        if (kind.type === 'video') media.playsInline = true;
        media.style.maxWidth = '100%';
        media.style.maxHeight = '220px';
        preview.appendChild(media);
      }
    }
    if (files.length > MAX_FILES || total > MAX_TOTAL_BYTES) {
      const warning = document.createElement('p'); warning.textContent = 'Limite dépassée : 10 fichiers et 50 Mio au total.'; warning.setAttribute('role', 'alert'); preview.appendChild(warning);
    }
    const status = document.createElement('p'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const actions = document.createElement('div'); actions.className = 'modal-actions';
    let busy = false;
    const cancel = makeButton('Annuler', 'btn-secondary', actions, async () => {
      if (busy) return;
      try { await getShare(id, true); } catch (error) { console.warn('Could not discard the shared content.', error); }
      dialog.close(); dialog.remove(); history.replaceState(history.state, '', location.pathname + location.hash);
    });
    const confirm = makeButton('Confirmer l’envoi', 'btn-primary', actions, async () => {
      if (busy) return;
      const messageState = window.MessageModule?.getState?.();
      if (!messageState?.ready || !messageState.conversationId || messageState.offlineReadOnly) {
        status.textContent = 'La conversation n’est pas prête. Revenez en ligne et réessayez.'; return;
      }
      busy = true; confirm.disabled = cancel.disabled = true; status.textContent = 'Préparation de l’envoi…';
      try {
        const textToSend = [share.title, share.text, share.url].filter(Boolean).join('\n').trim();
        if (textToSend && !(share.completed || []).includes('text')) {
          await window.MessageModule.sendTextMessage(textToSend);
          await markShareComplete(id, 'text');
        }
        for (const item of validated) {
          const { file, kind, index } = item;
          if ((share.completed || []).includes(`file:${index}`)) continue;
          const messageType = kind.type === 'audio' ? 'music' : kind.type;
          const safeFile = new File([file.blob], `partage-${messageType}-${index}.${kind.extension}`, { type: kind.mime });
          const duration = kind.type === 'video' ? await readVideoDuration(file.blob) : null;
          const result = await window.MessageModule.sendMediaFiles([safeFile], messageType, null,
            kind.type === 'video' ? [duration] : []);
          if (!result?.saved || result.errors?.length) throw new Error(result?.errors?.[0]?.error || 'Un ou plusieurs fichiers n’ont pas pu être préparés.');
          await markShareComplete(id, `file:${index}`);
        }
        await getShare(id, true);
        status.textContent = 'Contenu ajouté à la file d’envoi de la conversation.';
        window.showToast?.('Partage ajouté à la messagerie.');
        window.setTimeout(() => { dialog.close(); dialog.remove(); history.replaceState(history.state, '', location.pathname + location.hash); }, 700);
      } catch (error) {
        console.error('Incoming share could not be queued.', error);
        status.textContent = `Envoi non confirmé : ${String(error?.message || error)}. Le partage reste disponible pour réessayer.`;
        busy = false; confirm.disabled = cancel.disabled = false;
      }
    });
    confirm.disabled = (!sourceText && !validated.length) || files.length > MAX_FILES || total > MAX_TOTAL_BYTES || invalidFile || validated.length !== files.length;
    card.append(heading, intro, recipient, preview, status, actions); dialog.appendChild(card); document.body.appendChild(dialog);
    dialog.addEventListener('close', () => previewUrls.forEach(url => URL.revokeObjectURL(url)), { once: true });
    dialog.addEventListener('cancel', event => {
      if (busy) { event.preventDefault(); return; }
      void getShare(id, true).catch(() => {});
      history.replaceState(history.state, '', location.pathname + location.hash);
    });
    dialog.showModal();
  }

  function initialize() {
    const id = new URLSearchParams(location.search).get('share');
    if (id && /^[a-z0-9-]{8,80}$/i.test(id)) void showIncomingShare(id);
    if ('serviceWorker' in navigator) navigator.serviceWorker.ready.then(registration => {
      registration.active?.postMessage({ type: 'carnet:share-cleanup' });
    }).catch(() => {});
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
})(window, document);
