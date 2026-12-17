(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const scopeApi = () => window.LocalDataScope;
  const uid = () => scopeApi()?.getContext?.()?.userId;
  const read = () => scopeApi()?.read('mediaFeatures', {}) || {};
  const write = data => { if (!scopeApi()?.write('mediaFeatures', data)) throw new Error('Impossible d’enregistrer les données de cet espace.'); };
  const id = () => crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const esc = value => String(value || '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const ENVELOPE_MODELS = [
    {id:'rose',name:'Rose romantique',symbol:'♥'},
    {id:'champagne',name:'Champagne doré',symbol:'✦'},
    {id:'passion',name:'Rouge passion',symbol:'♥'},
    {id:'violet',name:'Violet élégant',symbol:'✧'},
    {id:'floral',name:'Floral délicat',symbol:'❀'},
    {id:'midnight',name:'Bleu nuit',symbol:'✦'}
  ];
  const envelopeArt = (modelId, compact=false) => { const model=ENVELOPE_MODELS.find(item=>item.id===modelId)||ENVELOPE_MODELS[0]; return `<div class="envelope-art envelope-model--${model.id}${compact?' is-compact':''}" aria-hidden="true"><span class="envelope-art-flap"></span><span class="envelope-art-pattern">${model.symbol}</span><span class="envelope-art-seal">${model.symbol}</span><span class="envelope-art-sheen"></span></div>`; };
  let dbPromise, dbUser, privateVaultMediaKey = null, privateVaultMediaKeyBytes = null, privateMediaUrls = [], stagedPrivateFiles = [], privateMediaRendered = false;
  function db() {
    const user = uid(); if (!user) return Promise.reject(new Error('Connectez-vous pour accéder à vos espaces personnels.'));
    if (dbUser !== user) { dbPromise = null; dbUser = user; }
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(`carnet-private-media-v1-${encodeURIComponent(user)}`, 5);
      request.onupgradeneeded = () => { if(!request.result.objectStoreNames.contains('photos')) request.result.createObjectStore('photos', { keyPath: 'id' }); if(!request.result.objectStoreNames.contains('chestPhotos')) request.result.createObjectStore('chestPhotos', {keyPath:'id'}); if(!request.result.objectStoreNames.contains('chestAudio')) request.result.createObjectStore('chestAudio', {keyPath:'id'}); if(!request.result.objectStoreNames.contains('slideshowPhotos')) request.result.createObjectStore('slideshowPhotos',{keyPath:'id'}); if(!request.result.objectStoreNames.contains('slideshowAudio')) request.result.createObjectStore('slideshowAudio',{keyPath:'id'}); if(!request.result.objectStoreNames.contains('privateVaultMedia')) request.result.createObjectStore('privateVaultMedia',{keyPath:'id'}); };
      request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
    });
    return dbPromise;
  }
  async function derive(password, salt, iterations=250000) { return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']); }
  async function importVaultMediaKey(raw) { return crypto.subtle.importKey('raw',raw,{name:'AES-GCM'},false,['encrypt','decrypt']); }
  async function createVaultMediaKey() { return crypto.getRandomValues(new Uint8Array(32)); }
  async function wrapVaultMediaKey(pinKey, mediaKeyBytes) { return seal(pinKey,mediaKeyBytes); }
  const seal = async (key, bytes) => { const iv=crypto.getRandomValues(new Uint8Array(12)); return {iv:[...iv],cipher:new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes))}; };
  function asBytes(value) { if(value instanceof Uint8Array)return value;if(ArrayBuffer.isView(value))return new Uint8Array(value.buffer,value.byteOffset,value.byteLength);if(value instanceof ArrayBuffer)return new Uint8Array(value);if(Array.isArray(value))return new Uint8Array(value);if(value&&typeof value==='object'){const indices=Object.keys(value).filter(key=>/^\d+$/.test(key)).sort((a,b)=>Number(a)-Number(b));if(indices.length)return new Uint8Array(indices.map(key=>value[key]));}throw new TypeError('Données chiffrées invalides.'); }
  const open = (key, entry) => crypto.subtle.decrypt({name:'AES-GCM',iv:asBytes(entry.iv)},key,asBytes(entry.cipher));
  async function saveChestPhoto(entry) { const database=await db(); return new Promise((resolve,reject)=>{const tx=database.transaction('chestPhotos','readwrite');tx.objectStore('chestPhotos').put(entry);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);}); }
  async function loadChestPhoto(photoId) { const database=await db(); return new Promise((resolve,reject)=>{const request=database.transaction('chestPhotos').objectStore('chestPhotos').get(String(photoId));request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);}); }
  async function saveChestAudio(entry) { const database=await db(); return new Promise((resolve,reject)=>{const tx=database.transaction('chestAudio','readwrite');tx.objectStore('chestAudio').put(entry);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Enregistrement audio interrompu.'));}); }
  async function loadChestAudio(audioId) { const database=await db(); return new Promise((resolve,reject)=>{const request=database.transaction('chestAudio').objectStore('chestAudio').get(String(audioId));request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);}); }
  async function saveSlideshowMedia(slideshowId, files, audioFile) {
    // Materialize picker-backed File objects before IndexedDB structured cloning.
    // Some Android Chrome file providers expose Blob handles that IndexedDB rejects as InvalidBlob.
    const toStableBlob = async file => {
      if (!file || typeof file.arrayBuffer !== 'function') throw new TypeError('Un média sélectionné ne peut pas être lu. Sélectionnez-le à nouveau.');
      const bytes = await file.arrayBuffer();
      return new Blob([bytes], { type: file.type || 'application/octet-stream' });
    };
    const photoBlobs = await Promise.all(files.map(toStableBlob));
    const audioBlob = audioFile ? await toStableBlob(audioFile) : null;
    const database = await db();
    return new Promise((resolve, reject) => {
      const stores = audioBlob ? ['slideshowPhotos', 'slideshowAudio'] : ['slideshowPhotos'];
      const tx = database.transaction(stores, 'readwrite');
      const photoStore = tx.objectStore('slideshowPhotos');
      photoBlobs.forEach((blob, order) => photoStore.put({ id: `${slideshowId}:${order}`, slideshowId, order, blob, type: blob.type }));
      if (audioBlob) tx.objectStore('slideshowAudio').put({ id: `${slideshowId}:audio`, slideshowId, blob: audioBlob, type: audioBlob.type });
      tx.oncomplete = () => resolve({ audioId: audioBlob ? `${slideshowId}:audio` : null, photoCount: photoBlobs.length });
      tx.onerror = () => reject(tx.error || new Error('Impossible d’enregistrer les médias du diaporama.'));
      tx.onabort = () => reject(tx.error || new Error('Enregistrement du diaporama interrompu.'));
    });
  }
  async function loadSlideshowPhotos(slideshowId) { const database=await db(); return new Promise((resolve,reject)=>{const request=database.transaction('slideshowPhotos').objectStore('slideshowPhotos').getAll();request.onsuccess=()=>resolve(request.result.filter(entry=>entry.slideshowId===slideshowId).sort((a,b)=>a.order-b.order));request.onerror=()=>reject(request.error);}); }
  async function loadSlideshowAudio(audioId) { if(!audioId)return null;const database=await db();return new Promise((resolve,reject)=>{const request=database.transaction('slideshowAudio').objectStore('slideshowAudio').get(String(audioId));request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);}); }
  async function optimizeChestPhoto(file) { if(!file?.type?.startsWith('image/')) throw new Error('Choisissez un fichier image.'); if(file.size>20*1024*1024) throw new Error('La photo dépasse la limite de 20 Mo.'); const bitmap=await createImageBitmap(file); const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height)); const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const context=canvas.getContext('2d',{alpha:false});context.filter='brightness(1.025) contrast(1.045) saturate(1.025)';context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();const optimized=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));if(!optimized||optimized.size>8*1024*1024)throw new Error('La version optimisée dépasse 8 Mo. Choisissez une photo plus légère.');return {original:file,optimized}; }
  function showError(error) { window.alert(error?.message || 'Une erreur est survenue. Réessayez.'); }
  const chestIsLocked = chest => { if (chest?.mode !== 'timed') return false; const opensAt = new Date(chest.openAt).getTime(); return !Number.isFinite(opensAt) || Date.now() < opensAt; };
  const memoryKey = memory => memory?.kind === 'photo'
    ? `photo:${memory.photoId ?? memory.id ?? ''}`
    : `${memory?.kind || ''}:${memory?.id ?? ''}`;
  let chestSelector = null;
  let chestPhotoPicker = null;
  let chestReader = null;
  let activeChestAudio = null;
  let chestCreationActive = false;
  let privateVaultActive = false, privateVaultUnlocked = false, privateVaultStage = 'unlock', privateVaultDigits = [], privateVaultDraftPin = '', privateVaultBusy = false, privateVaultResetTimer = null, privateVaultRotation = null, privateVaultDialAngle = 0;

  const privateVaultCredential = () => read().privateVaultCredential || null;
  function updatePrivateVaultScreen() {
    const screen=document.querySelector('[data-private-vault-screen]'),content=document.querySelector('[data-private-vault-content]'),title=document.querySelector('[data-private-vault-title]'),prompt=document.querySelector('[data-private-vault-prompt]'),status=document.querySelector('[data-private-vault-status]'),indicators=document.querySelector('[data-private-vault-indicators]');
    if(!screen||!content)return;
    screen.hidden=!privateVaultActive||privateVaultUnlocked;content.hidden=!privateVaultUnlocked;
    const messages={create:['Créez votre code secret','Touchez successivement quatre chiffres.'],confirm:['Confirmez votre code secret','Recomposez les quatre mêmes chiffres.'],unlock:['Albums privés verrouillés','Composez votre code secret sur le cadran.'],change:['Nouveau code secret','Choisissez quatre chiffres pour votre nouveau code.'],changeConfirm:['Confirmez le nouveau code','Recomposez votre nouvelle combinaison.']};
    const current=messages[privateVaultStage]||messages.unlock;if(title)title.textContent=current[0];if(prompt)prompt.textContent=current[1];
    if(status&&!privateVaultBusy&&!status.dataset.persistent)status.textContent=privateVaultStage==='create'?'Première utilisation : créez un code secret.':privateVaultStage==='unlock'?'Touchez les chiffres dans l’ordre souhaité.':current[1];
    if(indicators){[...indicators.children].forEach((dot,index)=>dot.classList.toggle('is-filled',index<privateVaultDigits.length));indicators.setAttribute('aria-label',`${privateVaultDigits.length} chiffre${privateVaultDigits.length===1?'':'s'} sur 4 sélectionné${privateVaultDigits.length===1?'':'s'}`);}
    screen.classList.toggle('is-busy',privateVaultBusy);screen.classList.remove('is-error');
  }
  async function savePrivateVaultCode(pin, context) {
    const salt=crypto.getRandomValues(new Uint8Array(16)),challenge=crypto.getRandomValues(new Uint8Array(32)),key=await derive(pin,salt),marker=await seal(key,challenge);privateVaultMediaKeyBytes=privateVaultMediaKeyBytes||await createVaultMediaKey();privateVaultMediaKey=await importVaultMediaKey(privateVaultMediaKeyBytes);const wrappedMediaKey=await wrapVaultMediaKey(key,privateVaultMediaKeyBytes);
    if(!scopeApi()?.isCurrent?.(context))throw new Error('Le compte a changé. Réessayez.');
    write({...read(),privateVaultCredential:{version:1,kdf:'PBKDF2-SHA-256',iterations:250000,salt:[...salt],challenge:[...challenge],marker:{iv:[...marker.iv],cipher:[...marker.cipher]},wrappedMediaKey:{iv:[...wrappedMediaKey.iv],cipher:[...wrappedMediaKey.cipher]}}});
  }
  async function verifyPrivateVaultCode(pin, credential) {
    if(!credential||credential.version!==1||credential.kdf!=='PBKDF2-SHA-256'||!Array.isArray(credential.salt)||!credential.marker)return false;
    try{const rounds=Math.min(500000,Math.max(250000,Number(credential.iterations)||250000)),key=await derive(pin,new Uint8Array(credential.salt),rounds),verified=new Uint8Array(await open(key,credential.marker)),valid=Array.isArray(credential.challenge)&&verified.length===credential.challenge.length&&verified.every((value,index)=>value===credential.challenge[index]);if(!valid)return false;if(credential.wrappedMediaKey)privateVaultMediaKeyBytes=new Uint8Array(await open(key,credential.wrappedMediaKey));else{privateVaultMediaKeyBytes=await createVaultMediaKey();const wrappedMediaKey=await wrapVaultMediaKey(key,privateVaultMediaKeyBytes);write({...read(),privateVaultCredential:{...credential,wrappedMediaKey:{iv:[...wrappedMediaKey.iv],cipher:[...wrappedMediaKey.cipher]}}});}privateVaultMediaKey=await importVaultMediaKey(privateVaultMediaKeyBytes);return true;}catch{return false;}
  }
  function normalizedDialAngle(value) { return ((value % 360) + 360) % 360; }
  async function rotatePrivateVaultDial(digit, selectionIndex) {
    const ring=document.querySelector('[data-private-vault-number-ring]');if(!ring)return privateVaultActive;
    const from=normalizedDialAngle(privateVaultDialAngle),targetDelta=normalizedDialAngle(-Number(digit)*36-from),clockwise=(selectionIndex+Number(digit))%2===0;let delta=clockwise?(targetDelta<180?targetDelta+360:targetDelta):(targetDelta>180?targetDelta-360:targetDelta);if(Math.abs(delta)<180)delta+=clockwise?360:-360;const target=from+delta,reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    ring.classList.add('is-spinning');
    if(reduced||typeof ring.animate!=='function'){
      ring.style.transform=`rotate(${normalizedDialAngle(target)}deg)`;privateVaultDialAngle=normalizedDialAngle(target);ring.classList.remove('is-spinning');await new Promise(resolve=>setTimeout(resolve,reduced?80:720));return privateVaultActive;
    }
    ring.style.transform=`rotate(${from}deg)`;
    const animation=ring.animate([{transform:`rotate(${from}deg)`},{transform:`rotate(${target}deg)`}],{duration:selectionIndex===3?980:850,easing:'cubic-bezier(.22,.72,.18,1)',fill:'both'});privateVaultRotation=animation;
    try{await animation.finished;}catch{}
    if(privateVaultRotation!==animation||!privateVaultActive)return false;
    ring.style.transform=`rotate(${normalizedDialAngle(target)}deg)`;privateVaultDialAngle=normalizedDialAngle(target);animation.cancel();privateVaultRotation=null;ring.classList.remove('is-spinning');await new Promise(resolve=>setTimeout(resolve,150));return privateVaultActive;
  }
  async function finishPrivateVaultDial() {
    const ring=document.querySelector('[data-private-vault-number-ring]');if(!ring||!privateVaultActive)return privateVaultActive;
    const from=normalizedDialAngle(privateVaultDialAngle),target=from+28,reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if(reduced||typeof ring.animate!=='function'){ring.style.transform=`rotate(${normalizedDialAngle(target)}deg)`;privateVaultDialAngle=normalizedDialAngle(target);return privateVaultActive;}
    ring.classList.add('is-docking');const animation=ring.animate([{transform:`rotate(${from}deg)`},{transform:`rotate(${target}deg)`}],{duration:360,easing:'cubic-bezier(.2,.75,.25,1)',fill:'both'});privateVaultRotation=animation;
    try{await animation.finished;}catch{}
    if(privateVaultRotation!==animation||!privateVaultActive)return false;
    ring.style.transform=`rotate(${normalizedDialAngle(target)}deg)`;privateVaultDialAngle=normalizedDialAngle(target);animation.cancel();privateVaultRotation=null;ring.classList.remove('is-spinning','is-docking');await new Promise(resolve=>setTimeout(resolve,90));return privateVaultActive;
  }
  function cancelPrivateVaultRotation() { if(privateVaultRotation){privateVaultRotation.cancel();privateVaultRotation=null;}const ring=document.querySelector('[data-private-vault-number-ring]');ring?.classList.remove('is-spinning','is-docking'); }
  function showPrivateVaultError(message) {
    const screen=document.querySelector('[data-private-vault-screen]'),status=document.querySelector('[data-private-vault-status]');if(!screen||!status)return;
    privateVaultDigits=[];privateVaultBusy=true;const indicators=document.querySelector('[data-private-vault-indicators]');indicators?.querySelectorAll('i').forEach(dot=>dot.classList.remove('is-filled'));indicators?.setAttribute('aria-label','0 chiffre sur 4 sélectionné');
    status.textContent=message;status.dataset.persistent='true';screen.classList.remove('is-error');void screen.offsetWidth;screen.classList.add('is-error');
    clearTimeout(privateVaultResetTimer);privateVaultResetTimer=setTimeout(()=>{privateVaultDigits=[];privateVaultBusy=false;screen.classList.remove('is-error');status.removeAttribute('data-persistent');status.textContent=privateVaultStage==='unlock'?'Code incorrect. Réessayez.':'Les codes ne correspondent pas. Recommencez.';status.dataset.persistent='true';updatePrivateVaultScreen();},720);
  }
  function openPrivateVault() {
    cancelPrivateVaultRotation();privateVaultDialAngle=0;const ring=document.querySelector('[data-private-vault-number-ring]');if(ring)ring.style.transform='rotate(0deg)';privateVaultActive=true;privateVaultUnlocked=false;privateVaultDigits=[];privateVaultDraftPin='';privateVaultBusy=false;privateVaultStage=privateVaultCredential()?'unlock':'create';clearTimeout(privateVaultResetTimer);document.querySelector('[data-private-vault-status]')?.removeAttribute('data-persistent');document.querySelector('[data-private-vault-lock]')?.classList.remove('is-opening','is-unlocked');document.querySelector('[data-private-vault-screen]')?.classList.remove('is-opening','is-error');updatePrivateVaultScreen();render();
  }
  function closePrivateVault() {
    stopPrivateMedia();privateVaultMediaKey=null;privateVaultMediaKeyBytes?.fill(0);privateVaultMediaKeyBytes=null;const importView=document.querySelector('[data-private-media-import]');if(importView)importView.hidden=true;$('privateMediaViewer')?.close();cancelPrivateVaultRotation();privateVaultDialAngle=0;const ring=document.querySelector('[data-private-vault-number-ring]');if(ring)ring.style.transform='rotate(0deg)';privateVaultActive=false;privateVaultUnlocked=false;privateVaultDigits=[];privateVaultDraftPin='';privateVaultBusy=false;clearTimeout(privateVaultResetTimer);document.querySelector('[data-private-vault-status]')?.removeAttribute('data-persistent');document.querySelector('[data-private-vault-lock]')?.classList.remove('is-opening','is-unlocked');document.querySelector('[data-private-vault-screen]')?.classList.remove('is-opening','is-error');updatePrivateVaultScreen();render();
  }
  function stopPrivateMedia() { document.querySelectorAll('[data-private-media-player]').forEach(player=>{try{player.pause();player.removeAttribute('src');player.load?.();}catch{}});privateMediaUrls.forEach(url=>URL.revokeObjectURL(url));privateMediaUrls=[];privateMediaRendered=false;$('privateMediaCollection')?.replaceChildren();const viewerImage=$('privateMediaViewerImage');if(viewerImage)viewerImage.removeAttribute('src');stagedPrivateFiles.forEach(item=>{if(item.preview)URL.revokeObjectURL(item.preview);});stagedPrivateFiles=[];const preview=$('privateMediaImportPreview'),input=$('privateMediaFilePicker');if(preview)preview.replaceChildren();if(input)input.value=''; }
  async function privateMediaRecords() { if(!privateVaultUnlocked||!privateVaultMediaKey)return [];const database=await db();return new Promise((resolve,reject)=>{const request=database.transaction('privateVaultMedia').objectStore('privateVaultMedia').getAll();request.onsuccess=()=>resolve(request.result||[]);request.onerror=()=>reject(request.error);}); }
  async function savePrivateMediaFiles(files, source='phone') { if(!privateVaultUnlocked||!privateVaultMediaKey)throw new Error('Déverrouillez les Albums privés avant de continuer.');const scope=scopeApi()?.getContext?.();if(!scope)throw new Error('Espace personnel indisponible.');const records=[];for(const file of files){if(!file?.type?.startsWith('image/')&&!file?.type?.startsWith('video/'))continue;const encrypted=await seal(privateVaultMediaKey,await file.arrayBuffer());records.push({id:id(),kind:file.type.startsWith('video/')?'video':'photo',name:String(file.name||'Média privé'),type:file.type||'application/octet-stream',size:file.size,createdAt:Date.now(),source,iv:encrypted.iv,cipher:encrypted.cipher});}if(!scopeApi()?.isCurrent?.(scope))throw new Error('Le compte a changé. Réessayez.');if(!records.length)return;const database=await db();await new Promise((resolve,reject)=>{const tx=database.transaction('privateVaultMedia','readwrite'),store=tx.objectStore('privateVaultMedia');records.forEach(record=>store.put(record));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Importation interrompue.'));}); }
  function renderPrivateMediaPreview() { const host=$('privateMediaImportPreview');if(!host)return;host.innerHTML=stagedPrivateFiles.map((item,index)=>`<figure class="private-media-preview-item"><div>${item.file.type.startsWith('video/')?`<video src="${item.preview}" muted playsinline></video>`:`<img src="${item.preview}" alt="Aperçu ${index+1}">`}<span>${item.file.type.startsWith('video/')?'▶ VIDÉO':'▧ PHOTO'}</span></div><figcaption>${esc(item.file.name||'Média sélectionné')}</figcaption></figure>`).join(''); }
  async function renderPrivateMediaCollection() { const host=$('privateMediaCollection');if(!host||privateMediaRendered)return;if(!privateVaultUnlocked||!privateVaultMediaKey){host.replaceChildren();return;}try{const scope=scopeApi()?.getContext?.(),records=await privateMediaRecords();if(!privateVaultUnlocked||!scopeApi()?.isCurrent?.(scope))return;host.replaceChildren();if(!records.length){host.innerHTML='<p class="private-vault-empty">Ton espace attend ses premiers souvenirs secrets.</p>';privateMediaRendered=true;return;}for(const record of records.sort((a,b)=>b.createdAt-a.createdAt)){const raw=await open(privateVaultMediaKey,record),blob=new Blob([raw],{type:record.type}),url=URL.createObjectURL(blob);privateMediaUrls.push(url);const card=document.createElement('article');card.className=`private-vault-media-card is-${record.kind}`;card.innerHTML=`<div class="private-vault-media-preview">${record.kind==='video'?`<video data-private-media-player controls playsinline preload="metadata" aria-label="Vidéo privée"></video>`:`<button type="button" data-private-media-open aria-label="Agrandir la photo privée"><img alt="Photo privée"></button>`}<span class="private-vault-media-badge">${record.kind==='video'?'▶ VIDÉO':'▧ PHOTO'}</span></div><button type="button" class="private-vault-media-delete" data-private-media-delete="${esc(record.id)}" aria-label="Supprimer de mes albums privés">⌫</button></article>`;const visual=card.querySelector('video, img');visual.src=url;if(record.kind==='photo')card.querySelector('[data-private-media-open]').dataset.privateMediaUrl=url;host.append(card);}privateMediaRendered=true;}catch(error){showError(error);} }
  async function openPrivateMediaPhoto(url) { const dialog=$('privateMediaViewer'),img=$('privateMediaViewerImage');if(!dialog||!img)return;img.src=url;dialog.showModal(); }
  async function selectPrivateVaultDigit(digit) {
    if(privateVaultBusy||!privateVaultActive||privateVaultUnlocked||privateVaultDigits.length>=4)return;
    const selectionIndex=privateVaultDigits.length;privateVaultDigits.push(String(digit));const dial=document.querySelector('[data-private-vault-dial]'),status=document.querySelector('[data-private-vault-status]');status?.removeAttribute('data-persistent');
    const keyButton=dial?.querySelector(`[data-private-vault-digit="${digit}"]`);keyButton?.classList.add('is-pressed');setTimeout(()=>keyButton?.classList.remove('is-pressed'),300);privateVaultBusy=true;updatePrivateVaultScreen();if(status){status.textContent='Le mécanisme tourne…';status.dataset.persistent='true';}
    try{
      const completed=await rotatePrivateVaultDial(digit,selectionIndex);if(!completed||!privateVaultActive)return;
      privateVaultBusy=false;status?.removeAttribute('data-persistent');updatePrivateVaultScreen();if(privateVaultDigits.length<4)return;
      const pin=privateVaultDigits.join(''),stage=privateVaultStage,context=scopeApi()?.getContext?.();privateVaultBusy=true;updatePrivateVaultScreen();if(status){status.textContent='Vérification…';status.dataset.persistent='true';}
      if(stage==='create'){privateVaultDraftPin=pin;privateVaultStage='confirm';privateVaultDigits=[];privateVaultBusy=false;status?.removeAttribute('data-persistent');updatePrivateVaultScreen();return;}
      if(stage==='confirm'||stage==='changeConfirm'){
        if(pin!==privateVaultDraftPin){privateVaultStage=stage==='confirm'?'create':'change';privateVaultDraftPin='';privateVaultDigits=[];privateVaultBusy=false;showPrivateVaultError('Les codes ne correspondent pas. Recommencez.');return;}
        await savePrivateVaultCode(pin,context);if(stage==='confirm'&&!await finishPrivateVaultDial())return;privateVaultDraftPin='';privateVaultDigits=[];privateVaultBusy=false;
        if(stage==='confirm'){document.querySelector('[data-private-vault-screen]')?.classList.add('is-opening');document.querySelector('[data-private-vault-lock]')?.classList.add('is-opening');if(status){status.textContent='Code enregistré. Ouverture du coffre…';status.dataset.persistent='true';}setTimeout(()=>{if(!privateVaultActive||!scopeApi()?.isCurrent?.(context))return;privateVaultUnlocked=true;document.querySelector('[data-private-vault-screen]')?.classList.remove('is-opening');document.querySelector('[data-private-vault-lock]')?.classList.remove('is-opening');document.querySelector('[data-private-vault-lock]')?.classList.add('is-unlocked');updatePrivateVaultScreen();render();},520);}
        else{privateVaultUnlocked=true;privateVaultStage='unlock';if(status){status.textContent='Votre code secret a été modifié.';status.dataset.persistent='true';}updatePrivateVaultScreen();render();}
        return;
      }
      if(stage==='change'){privateVaultDraftPin=pin;privateVaultStage='changeConfirm';privateVaultDigits=[];privateVaultBusy=false;status?.removeAttribute('data-persistent');updatePrivateVaultScreen();return;}
      const credential=privateVaultCredential(),valid=await verifyPrivateVaultCode(pin,credential);
      if(!valid){privateVaultBusy=false;privateVaultDigits=[];showPrivateVaultError('Code incorrect. Réessayez.');return;}
      if(!scopeApi()?.isCurrent?.(context))throw new Error('Le compte a changé. Réessayez.');
      if(!await finishPrivateVaultDial()||!privateVaultActive)return;privateVaultDigits=[];document.querySelector('[data-private-vault-screen]')?.classList.add('is-opening');document.querySelector('[data-private-vault-lock]')?.classList.add('is-opening');if(status){status.textContent='Code accepté. Ouverture du coffre…';status.dataset.persistent='true';}
      setTimeout(()=>{if(!privateVaultActive||!scopeApi()?.isCurrent?.(context))return;privateVaultUnlocked=true;privateVaultBusy=false;document.querySelector('[data-private-vault-screen]')?.classList.remove('is-opening');document.querySelector('[data-private-vault-lock]')?.classList.remove('is-opening');document.querySelector('[data-private-vault-lock]')?.classList.add('is-unlocked');updatePrivateVaultScreen();render();},520);
    }catch(error){privateVaultBusy=false;privateVaultDigits=[];showError(error);updatePrivateVaultScreen();}
  }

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
    if (!memory || !['photo','letter','chestPhoto','chestLetter'].includes(memory.kind)) return;
    const hasPhoto=memory.kind==='photo'||memory.kind==='chestPhoto',letterText=String(memory.text||memory.letterText||''),hasLetter=Boolean(letterText.trim());
    const photo = memory.kind === 'photo' ? window.PersonalMediaGallery?.findPhoto?.(memory.photoId || memory.id) : null;
    let chestPhoto=null, chestPhotoUrl=null;
    if(memory.kind==='chestPhoto'){chestPhoto=await loadChestPhoto(memory.photoId);if(!chestPhoto)return showError(new Error('La photo de cette enveloppe est introuvable.'));chestPhotoUrl=URL.createObjectURL(chestPhoto.optimized);}
    if (memory.kind === 'photo' && !photo) return showError(new Error('La photo originale n’est plus disponible dans la Galerie.'));
    let audioRecord=null,audioUrl=null;
    if(memory.localAudioId){audioRecord=await loadChestAudio(memory.localAudioId);if(audioRecord)audioUrl=URL.createObjectURL(audioRecord.blob);}
    const dialog = document.createElement('dialog');
    chestReader = dialog;
    dialog.className = 'chest-memory-reader';
    const letterHtml=`<div class="chest-letter-reading-text">${esc(letterText).replace(/\n/g,'<br>')}</div>`;
    const isPhotoLetter=hasPhoto&&hasLetter;
    const content = hasPhoto
        ? `<img class="chest-reader-photo" src="${esc(chestPhotoUrl||photo.src)}" alt="${esc(memory.title || memory.name || 'Souvenir')}">`
        : `<article class="chest-reader-letter chest-reader-letter-only"><span class="chest-letter-corner" aria-hidden="true">✦  ♥  ✦</span>${letterHtml}<span class="chest-floating-heart" aria-hidden="true">♥</span><span class="chest-floating-petal" aria-hidden="true">✿</span></article>`;
    const soundtrack = audioUrl ? `<audio data-chest-audio preload="auto" src="${esc(audioUrl)}"></audio><button type="button" class="chest-audio-toggle" data-local-audio-toggle aria-label="Mettre la musique en pause">Ⅱ</button>` : memory.ambience?.trackId ? `<section class="chest-reader-soundtrack"><strong>♫ ${esc(memory.ambience.name || 'Musique d’ambiance')}</strong><div class="chest-reader-audio-controls"><button type="button" data-reader-audio-toggle>Pause</button><label>Volume <input type="range" min="0" max="1" step="0.01" data-reader-volume></label></div><p data-reader-audio-status role="status" aria-live="polite">Lecture de la musique d’ambiance…</p></section>` : '';
    const readerHeader=`<header class="${isPhotoLetter?'chest-composite-header':''}"><div><p class="personal-media-page-eyebrow">${isPhotoLetter?'PHOTO & LETTRE':hasPhoto?'SOUVENIR PHOTO':'LETTRE'}</p><h2>${esc(memory.title || memory.name || 'Souvenir')}</h2>${memory.description?`<p>${esc(memory.description)}</p>`:''}</div><button type="button" data-reader-close aria-label="Fermer le souvenir">×</button></header>`;
    const readerFooter=`<footer class="${isPhotoLetter?'chest-composite-footer':''}"><button type="button" class="btn-secondary" data-reader-close>Fermer le souvenir</button></footer>`;
    const retryButton=audioUrl?'<button type="button" class="chest-audio-retry" data-local-audio-retry hidden>Écouter la musique</button>':'';
    dialog.innerHTML = isPhotoLetter
      ? `<div class="chest-reader-composite chest-reader-shell"><img class="chest-reader-photo chest-reader-photo--background" src="${esc(chestPhotoUrl||photo.src)}" alt="${esc(memory.title || memory.name || 'Souvenir')}"><div class="chest-reader-photo-scrim" aria-hidden="true"></div>${readerHeader}<article class="chest-letter-overlay"><span class="chest-letter-corner" aria-hidden="true">✦  ♥  ✦</span>${letterHtml}<span class="chest-floating-heart" aria-hidden="true">♥</span><span class="chest-floating-petal" aria-hidden="true">✿</span></article>${soundtrack}${retryButton}${readerFooter}</div>`
      : `<article class="chest-reader-shell">${readerHeader}${content}${soundtrack}${retryButton}${readerFooter}</article>`;
    document.body.append(dialog);
    dialog.className=`chest-memory-reader is-opening${isPhotoLetter?' chest-memory-reader--composite':''}`;dialog.showModal();
    let closed = false;
    const trackId = memory.ambience?.trackId ? String(memory.ambience.trackId) : null;
    const close = () => { if (dialog.open) dialog.close(); };
    dialog.querySelectorAll('[data-reader-close]').forEach(button => button.addEventListener('click', close));
    dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
    dialog.addEventListener('close', () => {
      closed = true;
      if (trackId) void window.PersonalMediaLibrary?.pauseAudioTrack?.();
      if(activeChestAudio?.dialog===dialog){activeChestAudio.audio.pause();activeChestAudio.audio.currentTime=0;URL.revokeObjectURL(activeChestAudio.url);activeChestAudio=null;}
      if(chestPhotoUrl)URL.revokeObjectURL(chestPhotoUrl);dialog.remove();
      if (chestReader === dialog) chestReader = null;
    }, { once:true });
    if(audioUrl){const audio=dialog.querySelector('[data-chest-audio]'),toggle=dialog.querySelector('[data-local-audio-toggle]'),retry=dialog.querySelector('[data-local-audio-retry]');activeChestAudio={audio,url:audioUrl,dialog};let needsGesture=false;const sync=()=>{toggle.textContent=audio.paused?'▶':'Ⅱ';toggle.setAttribute('aria-label',audio.paused?'Reprendre la musique':'Mettre la musique en pause');toggle.hidden=needsGesture;retry.hidden=!needsGesture;};toggle.addEventListener('click',async()=>{if(audio.paused){try{await audio.play();}catch{}}else audio.pause();sync();});retry.addEventListener('click',async()=>{try{await audio.play();needsGesture=false;}catch{needsGesture=true;}sync();});audio.addEventListener('play',sync);audio.addEventListener('pause',sync);audio.addEventListener('ended',sync);audio.volume=0.8;sync();audio.play().then(sync).catch(()=>{needsGesture=true;sync();});}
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
      const preview = !locked && memory.kind!=='chestPhoto' && photo?.src
        ? `<img class="chest-memory-thumb" src="${esc(photo.src)}" alt="${esc(title)}" loading="lazy">`
        : `<span class="chest-memory-kind" aria-hidden="true">${icon}</span>`;
      return `<article class="chest-memory-item">${preview}<div class="chest-memory-copy"><strong>${icon} ${esc(title)}</strong>${memory.description ? `<small>${esc(memory.description)}</small>` : ''}${memory.ambience?.name ? `<small class="chest-ambience-label">♫ Musique d’ambiance · ${esc(memory.ambience.name)}</small>` : ''}</div>${!legacyAudio ? `<button type="button" class="chest-open-memory" data-open-chest-memory="${esc(chest.id)}" data-memory-id="${esc(memory.id)}" aria-label="Ouvrir le souvenir ${esc(title)}">Ouvrir le souvenir</button>` : ''}<button type="button" class="chest-remove-memory" data-remove-chest-memory="${esc(chest.id)}" data-memory-key="${esc(memoryKey(memory))}" aria-label="Retirer ${esc(title)} du coffre">Retirer</button></article>`;
    }).join('');
    const contents = locked
      ? chest.envelope ? `<div class="chest-envelope-art"><button type="button" class="chest-envelope-open chest-locked-envelope" data-locked-envelope="${esc(chest.id)}" aria-label="Souvenir verrouillé, ${esc(accessLabel)}">${envelopeArt(chest.envelopeModel||'rose')}<strong>${esc(chest.name)}</strong><span>🔒 Voir la date d’ouverture</span></button><p class="chest-lock-notice" data-envelope-lock-result>Ce souvenir s’ouvrira le ${esc(openingDate)}.</p></div>` : `<div class="chest-lock-notice" role="status"><strong>🔒 Ce coffre est encore verrouillé</strong><p>${esc(accessLabel)}. Les souvenirs resteront inaccessibles jusqu’à cette date.</p></div>`
      : chest.envelope ? `<div class="chest-envelope-art"><button type="button" class="chest-envelope-open" data-open-chest-memory="${esc(chest.id)}" data-memory-id="${esc(memories[0]?.id||'')}" aria-label="Ouvrir l’enveloppe ${esc(chest.name)}">${envelopeArt(chest.envelopeModel||'rose')}<strong>${esc(chest.name)}</strong><span>Ouvrir l’enveloppe</span></button>${!locked?`<button type="button" class="chest-music-link" data-envelope-music="${esc(chest.id)}">♫ ${memories[0]?.localAudioId?'Remplacer la musique':'Associer une musique'}</button>`:''}</div>` : `<p class="chest-access-status">${esc(accessLabel)}</p>${chest.note ? `<p class="chest-note">${esc(chest.note)}</p>` : ''}<div class="chest-memories">${memoryCards || '<p class="personal-media-note">Aucun souvenir pour le moment.</p>'}</div><button type="button" class="btn-secondary btn-sm chest-add-memory" data-add-chest-memory="${esc(chest.id)}">＋ Ajouter un souvenir</button>`;
    return `<section class="personal-media-item chest-item"><div class="chest-item-main"><header class="chest-item-heading"><div><strong>${esc(chest.name)}</strong><small class="chest-access-label">${esc(accessLabel)}</small></div><button type="button" class="chest-delete-button" data-delete-chest="${esc(chest.id)}" aria-label="Supprimer le coffre">×</button></header>${contents}</div></section>`;
  }

  function chestPresentation(hasSavedMemories, creating) {
    const isCreating=hasSavedMemories?creating:true;
    return {isCreating,showForm:isCreating,showCollection:hasSavedMemories&&!isCreating,showAddButton:hasSavedMemories&&!isCreating,showCancelButton:hasSavedMemories&&isCreating};
  }
  function render() {
    const context=scopeApi()?.getContext?.(); if(!context) return;
    const data=read(); const chests=Array.isArray(data.chests)?data.chests:[];const visibleChests=chests.filter(chest=>chest.envelope||(Array.isArray(chest.memories)&&chest.memories.length>0));const hasMemories=visibleChests.length>0,presentation=chestPresentation(hasMemories,chestCreationActive);chestCreationActive=presentation.isCreating;
    const memoryForm=$('memoryChestForm'),addButton=document.querySelector('[data-start-memory-creation]'),cancelButton=document.querySelector('[data-cancel-memory-creation]');if(memoryForm)memoryForm.hidden=!presentation.showForm;if(addButton)addButton.hidden=!presentation.showAddButton;if(cancelButton)cancelButton.hidden=!presentation.showCancelButton;
    const photoById = new Map((window.PersonalMediaGallery?.list?.() || []).map(photo => [String(photo.id), photo]));
    $('memoryChests').hidden=!presentation.showCollection;$('memoryChests').innerHTML = hasMemories ? visibleChests.map(chest => renderChestCard(chest, photoById)).join('') : '';
    const vaultContent=document.querySelector('[data-private-vault-content]'),vaultScreen=document.querySelector('[data-private-vault-screen]');if(vaultContent)vaultContent.hidden=!privateVaultUnlocked;if(vaultScreen)vaultScreen.hidden=!privateVaultActive||privateVaultUnlocked;
    if(privateVaultUnlocked)void renderPrivateMediaCollection();
    void renderSlideshowCollection();
  }
  let slideshowPreviewUrls=[];let slideshowRenderToken=0;
  async function renderSlideshowCollection() {
    const host=$('savedSlideshowCollection'),library=document.querySelector('[data-slideshow-library]'),empty=document.querySelector('[data-slideshow-empty]');
    if(!host||!library||!empty)return;
    const scope=scopeApi()?.getContext?.();
    if(!scope)return;
    const slides=Array.isArray(read().slideshows)?read().slideshows:[],token=++slideshowRenderToken;
    slideshowPreviewUrls.forEach(url=>URL.revokeObjectURL(url));slideshowPreviewUrls=[];
    empty.hidden=slides.length>0;library.hidden=slides.length===0;
    host.innerHTML=slides.map(slide=>`<article class="saved-slideshow-card"><button type="button" class="saved-slideshow-play" data-open-saved-slideshow="${esc(slide.id)}"><span class="saved-slideshow-cover" data-slideshow-cover="${esc(slide.id)}"><span aria-hidden="true">🎞️</span></span><span class="saved-slideshow-copy"><strong>Diaporama ${esc(slide.number||1)}</strong><small>${Number(slide.photoCount||slide.photoIds?.length||0)} photos · ${Number(slide.duration)||5} s par photo</small>${slide.audioId?'<small class="saved-slideshow-music">♫ Musique associée</small>':''}</span><span class="saved-slideshow-open" aria-hidden="true">Ouvrir →</span></button><button type="button" class="saved-slideshow-delete" data-delete-saved-slideshow="${esc(slide.id)}" aria-label="Supprimer le diaporama ${esc(slide.number||1)}">Supprimer</button></article>`).join('');
    for(const slide of slides){
      try{
        const firstId=slide.photoIds?.[0]||`${slide.id}:0`,record=await loadSlideshowPhoto(firstId);
        if(token!==slideshowRenderToken||!scopeApi()?.isCurrent?.(scope))return;
        if(!record?.blob)continue;
        const cover=[...host.querySelectorAll('[data-slideshow-cover]')].find(item=>item.dataset.slideshowCover===String(slide.id));
        if(!cover)continue;
        const url=URL.createObjectURL(record.blob);slideshowPreviewUrls.push(url);
        const image=document.createElement('img');image.src=url;image.alt='';cover.replaceChildren(image);
      }catch(error){/* Keep the numbered card available if a preview cannot be loaded. */}
    }
  }
  async function readSlideshowStore(database,storeName) {
    return new Promise((resolve,reject)=>{
      const request=database.transaction(storeName).objectStore(storeName).getAll();
      request.onsuccess=()=>resolve(request.result||[]);
      request.onerror=()=>reject(request.error||new Error('Impossible de lire les médias du diaporama.'));
    });
  }
  async function changeSlideshowRecords(database,photos,audio,restore=false) {
    return new Promise((resolve,reject)=>{
      const tx=database.transaction(['slideshowPhotos','slideshowAudio'],'readwrite');
      const photoStore=tx.objectStore('slideshowPhotos'),audioStore=tx.objectStore('slideshowAudio');
      for(const entry of photos)photoStore[restore?'put':'delete'](restore?entry:entry.id);
      for(const entry of audio)audioStore[restore?'put':'delete'](restore?entry:entry.id);
      tx.oncomplete=resolve;
      tx.onerror=()=>reject(tx.error||new Error('Impossible de mettre à jour les médias du diaporama.'));
      tx.onabort=()=>reject(tx.error||new Error('La mise à jour des médias du diaporama a été interrompue.'));
    });
  }
  async function deleteSavedSlideshow(slideshowId,context) {
    if(!scopeApi()?.isCurrent?.(context))throw new Error('Le compte a changé. La suppression a été annulée.');
    const current=read(),slides=Array.isArray(current.slideshows)?current.slideshows:[],slide=slides.find(item=>String(item.id)===String(slideshowId));
    if(!slide)throw new Error('Ce diaporama n’est plus disponible.');
    const database=await db();
    if(!scopeApi()?.isCurrent?.(context))throw new Error('Le compte a changé. La suppression a été annulée.');
    const [allPhotos,allAudio]=await Promise.all([readSlideshowStore(database,'slideshowPhotos'),readSlideshowStore(database,'slideshowAudio')]);
    if(!scopeApi()?.isCurrent?.(context))throw new Error('Le compte a changé. La suppression a été annulée.');
    const latestBeforeDelete=read(),latestSlides=Array.isArray(latestBeforeDelete.slideshows)?latestBeforeDelete.slideshows:[];
    if(!latestSlides.some(item=>String(item.id)===String(slideshowId)))throw new Error('Ce diaporama n’est plus disponible.');
    const remaining=latestSlides.filter(item=>String(item.id)!==String(slideshowId));
    const isReferenced=(entry,field)=>remaining.some(item=>item[field]===entry.id||(Array.isArray(item.photoIds)&&item.photoIds.includes(entry.id)));
    const photos=allPhotos.filter(entry=>String(entry.slideshowId)===String(slideshowId)&&!isReferenced(entry,'photoId'));
    const audio=allAudio.filter(entry=>String(entry.slideshowId)===String(slideshowId)&&!isReferenced(entry,'audioId'));
    await changeSlideshowRecords(database,photos,audio);
    try {
      if(!scopeApi()?.isCurrent?.(context))throw new Error('Le compte a changé. La suppression a été annulée.');
      const latest=read(),latestSlides=Array.isArray(latest.slideshows)?latest.slideshows:[];
      if(!latestSlides.some(item=>String(item.id)===String(slideshowId)))throw new Error('Ce diaporama n’est plus disponible.');
      if(!scopeApi()?.write('mediaFeatures',{...latest,slideshows:latestSlides.filter(item=>String(item.id)!==String(slideshowId))})) {
        if(!scopeApi()?.write('mediaFeatures',latest))throw new Error('Impossible d’enregistrer la suppression ou de restaurer la liste des diaporamas.');
        throw new Error('Impossible d’enregistrer la suppression du diaporama.');
      }
    } catch(error) {
      try {
        await changeSlideshowRecords(database,photos,audio,true);
      } catch(restoreError) {
        throw new Error(`${error.message} Les médias n’ont pas pu être restaurés automatiquement : ${restoreError.message}`);
      }
      throw error;
    }
  }
  async function loadSlideshowPhoto(photoId) { const database=await db();return new Promise((resolve,reject)=>{const request=database.transaction('slideshowPhotos').objectStore('slideshowPhotos').get(String(photoId));request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);}); }
  function addSlides() {
    const host=$('savedSlideshowCollection'),photoPicker=document.querySelector('[data-slideshow-photo-picker]'),audioPicker=document.querySelector('[data-slideshow-audio-picker]'),config=document.querySelector('[data-slideshow-config]'),emptyCreate=$('startSlideshow');if(!host||!photoPicker||!audioPicker||!config||!emptyCreate)return;
    let chosenFiles=[],chosenAudio=null;
    const configCountNode=document.querySelector('[data-slideshow-photo-count]'),selectedList=document.querySelector('[data-slideshow-selected-photos]'),audioName=document.querySelector('[data-slideshow-audio-name]'),audioRemove=document.querySelector('[data-slideshow-audio-remove]'),createButton=document.querySelector('[data-slideshow-config-create]');
    const updateConfig=()=>{configCountNode.textContent=`${chosenFiles.length} photo${chosenFiles.length===1?'':'s'} sélectionnée${chosenFiles.length===1?'':'s'}`;selectedList.innerHTML=chosenFiles.slice(0,30).map((file,index)=>`<li><span>${index+1}.</span> ${esc(file.name||`Photo ${index+1}`)}</li>`).join('')+(chosenFiles.length>30?`<li class="slideshow-more-photos">… et ${chosenFiles.length-30} autres photos, dans leur ordre de sélection</li>`:'');audioName.textContent=chosenAudio?`Musique choisie : ${chosenAudio.name||'fichier audio'}`:'Aucune musique choisie';audioRemove.hidden=!chosenAudio;};
    const resetDraft=()=>{chosenFiles=[];chosenAudio=null;photoPicker.value='';audioPicker.value='';updateConfig();};
    const closeConfig=()=>{if(config.open)config.close();resetDraft();};
    const dismissConfig=()=>{if(config.open)config.close();};
    const slideshowCard=document.querySelector('[data-personal-feature-card="slideshow"]');
    const status=document.createElement('p');status.className='saved-slideshow-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true;slideshowCard.insertBefore(status,document.querySelector('[data-slideshow-empty]'));
    let statusTimer=null;
    const showStatus=message=>{
      clearTimeout(statusTimer);
      status.textContent=message;
      status.hidden=false;
      status.classList.remove('is-visible');
      void status.offsetWidth;
      status.classList.add('is-visible');
      statusTimer=setTimeout(()=>{
        status.classList.remove('is-visible');
        statusTimer=setTimeout(()=>{status.hidden=true;statusTimer=null;},250);
      },3000);
    };
    const deleteDialog=document.createElement('dialog');deleteDialog.className='saved-slideshow-delete-dialog';deleteDialog.setAttribute('aria-labelledby','savedSlideshowDeleteTitle');deleteDialog.innerHTML='<section class="saved-slideshow-delete-shell"><span class="saved-slideshow-delete-icon" aria-hidden="true">⌫</span><h2 id="savedSlideshowDeleteTitle">Supprimer ce diaporama ?</h2><p data-slideshow-delete-description>Cette action supprimera uniquement ce diaporama et ses copies de médias.</p><footer><button type="button" class="btn-secondary" data-slideshow-delete-cancel>Annuler</button><button type="button" class="btn-danger" data-slideshow-delete-confirm>Supprimer</button></footer></section>';document.body.append(deleteDialog);
    let pendingDeleteId=null,lastDeleteTrigger=null;
    deleteDialog.querySelector('[data-slideshow-delete-cancel]').addEventListener('click',()=>deleteDialog.close());
    deleteDialog.addEventListener('cancel',()=>{pendingDeleteId=null;});
    deleteDialog.addEventListener('close',()=>{pendingDeleteId=null;lastDeleteTrigger?.focus();lastDeleteTrigger=null;});
    deleteDialog.addEventListener('click',event=>{if(event.target===deleteDialog)deleteDialog.close();});
    const closeDeleteDialog=()=>{pendingDeleteId=null;if(deleteDialog.open)deleteDialog.close();};
    window.addEventListener('carnet:local-data-scope',closeDeleteDialog);
    window.addEventListener('carnet:local-data-locked',closeDeleteDialog);
    deleteDialog.querySelector('[data-slideshow-delete-confirm]').addEventListener('click',async event=>{
      if(!pendingDeleteId)return;
      const button=event.currentTarget,slideshowId=pendingDeleteId,scope=scopeApi()?.getContext?.();
      if(!scope){showError(new Error('Connectez-vous pour supprimer ce diaporama.'));return;}
      button.disabled=true;
      try{
        await deleteSavedSlideshow(slideshowId,scope);
        deleteDialog.close();
        await renderSlideshowCollection();
        showStatus('Diaporama supprimé avec succès.');
        const focusTarget=document.querySelector('[data-slideshow-library]')?.hidden?emptyCreate:document.querySelector('[data-add-saved-slideshow]');
        focusTarget?.focus();
      }catch(error){showError(error);}
      finally{button.disabled=false;}
    });
    const openPicker=()=>{if(chosenFiles.length){config.showModal();return;}photoPicker.click();};emptyCreate.addEventListener('click',openPicker);document.querySelector('[data-add-saved-slideshow]').addEventListener('click',openPicker);
    photoPicker.addEventListener('change',()=>{chosenFiles=[...(photoPicker.files||[])];photoPicker.value='';if(!chosenFiles.length)return;chosenAudio=null;updateConfig();config.showModal();});
    document.querySelector('[data-slideshow-audio-choose]').addEventListener('click',()=>audioPicker.click());
    audioPicker.addEventListener('change',()=>{chosenAudio=audioPicker.files?.[0]||null;audioPicker.value='';updateConfig();});
    audioRemove.addEventListener('click',()=>{chosenAudio=null;updateConfig();});
    config.querySelectorAll('[data-slideshow-config-close],[data-slideshow-config-cancel]').forEach(button=>button.addEventListener('click',closeConfig));config.addEventListener('cancel',event=>{event.preventDefault();dismissConfig();});config.addEventListener('click',event=>{if(event.target===config)dismissConfig();});
    createButton.addEventListener('click',async()=>{if(!chosenFiles.length)return showError(new Error('Sélectionnez au moins une photo pour créer le diaporama.'));const scope=scopeApi()?.getContext?.();if(!scope)return showError(new Error('Connectez-vous pour enregistrer ce diaporama.'));const selected=[...chosenFiles],audio=chosenAudio,duration=Number(document.querySelector('[data-slideshow-duration]').value)||5,transition=document.querySelector('[data-slideshow-transition]').value||'fade',data=read(),existing=Array.isArray(data.slideshows)?data.slideshows:[],number=existing.reduce((max,item)=>Math.max(max,Number(item.number)||0),0)+1,slideshowId=id();createButton.disabled=true;try{const saved=await saveSlideshowMedia(slideshowId,selected,audio);if(!scopeApi()?.isCurrent?.(scope))throw new Error('Le compte a changé. Le diaporama n’a pas été associé.');const latest=read();latest.slideshows=[...(Array.isArray(latest.slideshows)?latest.slideshows:[]),{id:slideshowId,number,photoCount:saved.photoCount,duration,transition,audioId:saved.audioId,createdAt:Date.now()}];write(latest);closeConfig();render();}catch(error){showError(error);}finally{createButton.disabled=false;}});

    const overlay=document.createElement('div');overlay.className='slideshow-overlay';overlay.hidden=true;overlay.innerHTML='<img alt="Photographie du diaporama"/><div class="slideshow-status"><span data-slide-count></span><button type="button" data-slide-audio-toggle hidden>♫ Pause musique</button><button type="button" data-slide-listen hidden>Écouter la musique</button></div><div class="slideshow-controls" aria-label="Commandes du diaporama"><button type="button" data-slide="prev" aria-label="Photo précédente"><span aria-hidden="true">‹</span><small>Précédente</small></button><button type="button" data-slide="toggle" aria-label="Mettre en pause"><span aria-hidden="true">Ⅱ</span><small>Pause</small></button><button type="button" data-slide="next" aria-label="Photo suivante"><span aria-hidden="true">›</span><small>Suivante</small></button><button type="button" data-slide="fullscreen" aria-label="Plein écran"><span aria-hidden="true">⛶</span><small>Plein écran</small></button><button type="button" data-slide="close" class="slideshow-quit" aria-label="Quitter le diaporama"><span aria-hidden="true">×</span><small>Quitter</small></button></div><audio data-slide-audio hidden></audio>';
    document.body.append(overlay);let photos=[],index=0,duration=5,timer=null,controlsTimer=null,paused=false,imageUrl=null,audioUrl=null,activeAudio=null,lastEffect=-1,openingToken=0;const image=overlay.querySelector('img'),countNode=overlay.querySelector('[data-slide-count]'),playButton=overlay.querySelector('[data-slide="toggle"]'),audioToggle=overlay.querySelector('[data-slide-audio-toggle]'),listenButton=overlay.querySelector('[data-slide-listen]'),audioElement=overlay.querySelector('[data-slide-audio]');
    const effects=['sun','thunder','sparks','petals','magic','wave','galaxy','romance','cinematic','light'];
    const showControls=()=>{clearTimeout(controlsTimer);overlay.classList.add('controls-visible');controlsTimer=setTimeout(()=>overlay.classList.remove('controls-visible'),1000);};
    const show=()=>{if(!photos.length)return;if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=URL.createObjectURL(photos[index].blob);image.src=imageUrl;countNode.textContent=`${index+1} / ${photos.length}`;const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;let effect='fade';if(!reduced){let choice=Math.floor(Math.random()*effects.length);if(effects.length>1&&choice===lastEffect)choice=(choice+1+Math.floor(Math.random()*(effects.length-1)))%effects.length;lastEffect=choice;effect=effects[choice];}overlay.dataset.effect=effect;overlay.style.setProperty('--slide-transition-duration',`${Math.max(.55,Math.min(1.35,duration*.14))}s`);const previous=overlay.querySelector('.slideshow-transition-layer');previous?.remove();if(!reduced){const layer=document.createElement('div');layer.className=`slideshow-transition-layer effect-${effect}`;layer.setAttribute('aria-hidden','true');const symbols={sun:'✦',thunder:'✧',sparks:'✦',petals:'❀',magic:'✧',wave:'◌',galaxy:'✦',romance:'♡',cinematic:'·',light:'✧'};for(let particle=0;particle<8;particle++){const spark=document.createElement('i');spark.textContent=symbols[effect];spark.style.setProperty('--particle-x',`${8+Math.random()*84}%`);spark.style.setProperty('--particle-y',`${8+Math.random()*84}%`);spark.style.setProperty('--particle-delay',`${Math.random()*.32}s`);layer.append(spark);}overlay.append(layer);layer.addEventListener('animationend',()=>layer.remove(),{once:true});}image.style.animation='none';void image.offsetWidth;image.style.animation='';};
    const startTimer=()=>{clearInterval(timer);timer=setInterval(()=>{index=(index+1)%photos.length;show();},duration*1000);};
    const stop=()=>{clearInterval(timer);clearTimeout(controlsTimer);timer=null;controlsTimer=null;paused=true;openingToken++;overlay.hidden=true;overlay.classList.remove('controls-visible');overlay.querySelector('.slideshow-transition-layer')?.remove();if(imageUrl)URL.revokeObjectURL(imageUrl);imageUrl=null;image.removeAttribute('src');if(activeAudio){activeAudio.pause();activeAudio.currentTime=0;activeAudio.removeAttribute('src');activeAudio.load();activeAudio=null;}if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=null;audioToggle.hidden=true;listenButton.hidden=true;if(document.fullscreenElement)document.exitFullscreen?.();};
    const openSaved=async slideshowId=>{const token=++openingToken,scope=scopeApi()?.getContext?.(),slide=(read().slideshows||[]).find(item=>item.id===slideshowId);if(!scope||!slide)return;try{photos=await loadSlideshowPhotos(slide.id);if(token!==openingToken||!scopeApi()?.isCurrent?.(scope))return;if(!photos.length)throw new Error('Les photos de ce diaporama ne sont plus disponibles.');index=0;duration=Math.max(1,Number(slide.duration)||5);paused=false;overlay.dataset.transition=slide.transition||'fade';overlay.hidden=false;overlay.classList.add('controls-visible');showControls();show();playButton.innerHTML='<span aria-hidden="true">Ⅱ</span><small>Pause</small>';playButton.setAttribute('aria-label','Mettre en pause');if(slide.audioId){const audioRecord=await loadSlideshowAudio(slide.audioId);if(token!==openingToken||!scopeApi()?.isCurrent?.(scope)||overlay.hidden)return;if(audioRecord?.blob){audioUrl=URL.createObjectURL(audioRecord.blob);audioElement.src=audioUrl;activeAudio=audioElement;audioToggle.hidden=false;audioToggle.textContent='♫ Pause musique';listenButton.hidden=true;audioElement.volume=.8;audioElement.play().then(()=>{audioToggle.hidden=false;listenButton.hidden=true;}).catch(()=>{audioToggle.hidden=true;listenButton.hidden=false;showControls();});}}startTimer();}catch(error){if(token===openingToken){stop();showError(error);}}};
    host.addEventListener('click',event=>{const deleteButton=event.target.closest('[data-delete-saved-slideshow]');if(deleteButton){event.preventDefault();pendingDeleteId=deleteButton.dataset.deleteSavedSlideshow;lastDeleteTrigger=deleteButton;const slide=(read().slideshows||[]).find(item=>String(item.id)===String(pendingDeleteId));if(!slide)return;deleteDialog.querySelector('[data-slideshow-delete-description]').textContent=`Voulez-vous vraiment supprimer le diaporama ${slide.number||1} ? Seules ses copies de médias seront supprimées.`;deleteDialog.showModal();return;}const card=event.target.closest('[data-open-saved-slideshow]');if(card)void openSaved(card.dataset.openSavedSlideshow);});
    overlay.addEventListener('pointerdown',()=>showControls());
    overlay.addEventListener('mousemove',()=>{if(!overlay.hidden)showControls();},{passive:true});
    overlay.addEventListener('click',async event=>{showControls();const action=event.target.closest('[data-slide]')?.dataset.slide;if(action==='close')return stop();if(action==='next'||action==='prev'){index=(index+(action==='next'?1:photos.length-1))%photos.length;show();return;}if(action==='toggle'){paused=!paused;playButton.innerHTML=paused?'<span aria-hidden="true">▶</span><small>Lecture</small>':'<span aria-hidden="true">Ⅱ</span><small>Pause</small>';playButton.setAttribute('aria-label',paused?'Reprendre le diaporama':'Mettre en pause');if(paused){clearInterval(timer);timer=null;activeAudio?.pause();if(activeAudio)audioToggle.textContent='♫ Reprendre la musique';}else{startTimer();if(activeAudio)try{await activeAudio.play();audioToggle.textContent='♫ Pause musique';}catch{listenButton.hidden=false;audioToggle.hidden=true;}}return;}if(action==='fullscreen'){if(!document.fullscreenElement)await overlay.requestFullscreen?.();else await document.exitFullscreen?.();return;}if(event.target.closest('[data-slide-audio-toggle]')){if(!activeAudio)return;if(activeAudio.paused){try{await activeAudio.play();audioToggle.textContent='♫ Pause musique';}catch{audioToggle.hidden=true;listenButton.hidden=false;}}else{activeAudio.pause();audioToggle.textContent='♫ Reprendre la musique';}return;}if(event.target.closest('[data-slide-listen]')){if(!activeAudio)return;try{await activeAudio.play();listenButton.hidden=true;audioToggle.hidden=false;audioToggle.textContent='♫ Pause musique';}catch{listenButton.hidden=false;}}});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!overlay.hidden)stop();});window.addEventListener('carnet:local-data-scope',stop);window.addEventListener('carnet:local-data-locked',stop);
  }
  function initialize() {
    if(!$('memoryChestForm'))return;
    const privateVaultDial=document.querySelector('[data-private-vault-dial]'),privateVaultNumberRing=document.querySelector('[data-private-vault-number-ring]'),privateVaultScreen=document.querySelector('[data-private-vault-screen]');
    if(privateVaultDial&&privateVaultNumberRing){for(let digit=0;digit<=9;digit++){const angle=(-90+digit*36)*Math.PI/180,button=document.createElement('button');button.type='button';button.className='private-vault-digit';button.dataset.privateVaultDigit=String(digit);button.setAttribute('aria-label',`Chiffre ${digit}`);button.textContent=String(digit);button.style.left=`${50+Math.cos(angle)*40}%`;button.style.top=`${50+Math.sin(angle)*40}%`;privateVaultNumberRing.append(button);}privateVaultDial.addEventListener('click',event=>{const button=event.target.closest('[data-private-vault-digit]');if(button)void selectPrivateVaultDigit(button.dataset.privateVaultDigit);});}
    document.querySelector('[data-private-vault-change]')?.addEventListener('click',()=>{if(!privateVaultUnlocked)return;privateVaultUnlocked=false;privateVaultStage='change';stopPrivateMedia();privateVaultDigits=[];privateVaultDraftPin='';privateVaultBusy=false;privateVaultActive=true;document.querySelector('[data-private-vault-status]')?.removeAttribute('data-persistent');updatePrivateVaultScreen();});
    window.addEventListener('carnet:private-vault-open',openPrivateVault);window.addEventListener('carnet:private-vault-close',closePrivateVault);
    privateVaultScreen?.addEventListener('animationend',event=>{if(event.animationName==='private-vault-error')privateVaultScreen.classList.remove('is-error');});
    const memoryForm=$('memoryChestForm'),startCreation=document.querySelector('[data-start-memory-creation]'),formPreview=document.querySelector('[data-form-envelope-preview]');let selectedEnvelopeModel='rose',draftEnvelopeModel='rose',returnToFormAfterChooser=false;formPreview.innerHTML=`${envelopeArt(selectedEnvelopeModel)}<strong>Rose romantique</strong>`;
    const envelopeChooser=document.createElement('dialog');envelopeChooser.className='chest-envelope-chooser';envelopeChooser.innerHTML=`<section class="chest-envelope-chooser-shell"><header><div><p class="personal-media-page-eyebrow">UN ÉCRIN POUR VOTRE INSTANT</p><h2>Quelle enveloppe choisiras-tu pour ton souvenir ? 💌</h2></div><button type="button" class="chest-selector-close" data-envelope-chooser-close aria-label="Fermer">×</button></header><div class="envelope-choice-preview" data-envelope-choice-preview></div><div class="envelope-choice-grid" role="listbox" aria-label="Modèles d’enveloppes">${ENVELOPE_MODELS.map(model=>`<button type="button" class="envelope-choice" data-envelope-model="${model.id}" aria-pressed="false"><span class="envelope-choice-art">${envelopeArt(model.id)}</span><strong>${model.name}</strong><span class="envelope-choice-hint">Toucher pour prévisualiser</span></button>`).join('')}</div><footer><button type="button" class="btn-secondary" data-envelope-chooser-back>Retour</button><button type="button" class="btn-primary" data-envelope-chooser-confirm>Choisir cette enveloppe</button></footer></section>`;document.body.append(envelopeChooser);
    const previewEnvelopeModel=()=>{const model=ENVELOPE_MODELS.find(item=>item.id===draftEnvelopeModel)||ENVELOPE_MODELS[0];envelopeChooser.querySelectorAll('[data-envelope-model]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.envelopeModel===model.id)));envelopeChooser.querySelector('[data-envelope-choice-preview]').innerHTML=`${envelopeArt(model.id)}<strong>${model.name}</strong>`;};
    const openEnvelopeChooser=(returnToForm=false)=>{returnToFormAfterChooser=returnToForm;draftEnvelopeModel=selectedEnvelopeModel;previewEnvelopeModel();if(!envelopeChooser.open)envelopeChooser.showModal();};
    startCreation?.addEventListener('click',()=>{chestCreationActive=true;render();openEnvelopeChooser(false);});
    document.querySelector('[data-change-envelope]')?.addEventListener('click',()=>openEnvelopeChooser(true));
    document.querySelector('[data-cancel-memory-creation]')?.addEventListener('click',()=>{const data=read(),hasMemories=(data.chests||[]).some(chest=>chest.envelope||(chest.memories||[]).length);if(hasMemories){chestCreationActive=false;memoryForm.reset();setMemoryContentType('photo');document.querySelector('[data-chest-date]').hidden=true;if(photoPreviewUrl)URL.revokeObjectURL(photoPreviewUrl);photoPreviewUrl=null;photoPreview.hidden=true;photoPreview.removeAttribute('src');render();}});
    envelopeChooser.querySelector('.envelope-choice-grid').addEventListener('click',event=>{const choice=event.target.closest('[data-envelope-model]');if(!choice)return;draftEnvelopeModel=choice.dataset.envelopeModel;previewEnvelopeModel();});
    envelopeChooser.querySelector('[data-envelope-chooser-confirm]').addEventListener('click',()=>{selectedEnvelopeModel=draftEnvelopeModel;formPreview.innerHTML=`${envelopeArt(selectedEnvelopeModel)}<strong>${ENVELOPE_MODELS.find(item=>item.id===selectedEnvelopeModel)?.name||'Enveloppe choisie'}</strong>`;memoryForm.hidden=false;if(startCreation)startCreation.hidden=true;envelopeChooser.close();memoryForm.elements.name.focus();});
    const closeEnvelopeChooser=()=>{envelopeChooser.close();if(returnToFormAfterChooser){chestCreationActive=true;memoryForm.hidden=false;if(startCreation)startCreation.hidden=true;}else{const data=read(),hasMemories=(data.chests||[]).some(chest=>chest.envelope||(chest.memories||[]).length);chestCreationActive=!hasMemories;if(hasMemories)render();else if(startCreation)startCreation.hidden=true;}};
    envelopeChooser.querySelectorAll('[data-envelope-chooser-close],[data-envelope-chooser-back]').forEach(button=>button.addEventListener('click',closeEnvelopeChooser));
    envelopeChooser.addEventListener('click',event=>{if(event.target===envelopeChooser)closeEnvelopeChooser();});
    envelopeChooser.addEventListener('cancel',event=>{event.preventDefault();closeEnvelopeChooser();});
    window.addEventListener('carnet:local-data-scope',()=>{chestCreationActive=false;if(envelopeChooser.open)envelopeChooser.close();resetMemoryDraft();});
    window.addEventListener('carnet:local-data-locked',()=>{chestCreationActive=false;if(envelopeChooser.open)envelopeChooser.close();resetMemoryDraft();memoryForm.hidden=true;$('memoryChests').hidden=true;});
    const audioPicker=document.createElement('input');audioPicker.type='file';audioPicker.accept='audio/*';audioPicker.hidden=true;audioPicker.setAttribute('aria-label','Choisir une musique depuis le téléphone');document.body.append(audioPicker);let pendingAudioChestId=null,pendingAudioScope=null;
    audioPicker.addEventListener('change',async()=>{const file=audioPicker.files?.[0],chestId=pendingAudioChestId,scope=pendingAudioScope;audioPicker.value='';pendingAudioChestId=null;pendingAudioScope=null;if(!file||!chestId)return;try{if(!file.type.startsWith('audio/'))throw new Error('Choisissez un fichier audio.');if(file.size>50*1024*1024)throw new Error('Ce fichier audio dépasse la limite de 50 Mo.');if(!scopeApi()?.isCurrent?.(scope))throw new Error('Le compte a changé. Choisissez de nouveau la musique.');const data=read(),chest=(data.chests||[]).find(item=>item.id===chestId),memory=chest?.memories?.[0];if(!memory||chestIsLocked(chest))throw new Error('Cette enveloppe est verrouillée ou indisponible.');const audioId=id();await saveChestAudio({id:audioId,blob:file,type:file.type});if(!scopeApi()?.isCurrent?.(scope))throw new Error('Le compte a changé. La musique n’a pas été associée.');const latest=read(),target=latest.chests?.find(item=>item.id===chestId),targetMemory=target?.memories?.[0];if(!targetMemory||chestIsLocked(target))throw new Error('Cette enveloppe est maintenant indisponible.');targetMemory.localAudioId=audioId;delete targetMemory.ambience;write(latest);render();}catch(error){showError(error);}});
    $('memoryChestForm').elements.mode.addEventListener('change',e=>{const field=document.querySelector('[data-chest-date]');field.hidden=e.target.value!=='timed';$('memoryChestForm').elements.openAt.required=e.target.value==='timed';});
    const photoInput=$('memoryChestForm').elements.photo,photoPreview=document.querySelector('[data-chest-photo-preview]'),photoField=document.querySelector('[data-content-field="photo"]'),letterField=document.querySelector('[data-content-field="letter"]'),letterInput=$('memoryChestForm').elements.letterText,letterPreview=document.querySelector('[data-letter-preview]'),contentButtons=[...document.querySelectorAll('[data-memory-content]')];let photoPreviewUrl=null;
    const updateLetterPreview=()=>{const text=letterInput.value.trim();letterPreview.textContent=text||'Ton message apparaîtra ici…';letterPreview.classList.toggle('has-content',Boolean(text));};
    const setMemoryContentType=type=>{const selected=['photo','letter','both'].includes(type)?type:'photo';memoryForm.dataset.memoryContentType=selected;contentButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.memoryContent===selected)));const hasPhoto=selected!=='letter',hasLetter=selected!=='photo';photoField.hidden=!hasPhoto;letterField.hidden=!hasLetter;photoInput.required=hasPhoto;letterInput.required=hasLetter;updateLetterPreview();};
    const resetMemoryDraft=()=>{memoryForm.reset();setMemoryContentType('photo');if(photoPreviewUrl)URL.revokeObjectURL(photoPreviewUrl);photoPreviewUrl=null;photoPreview.hidden=true;photoPreview.removeAttribute('src');document.querySelector('[data-chest-date]').hidden=true;selectedEnvelopeModel='rose';formPreview.innerHTML=`${envelopeArt(selectedEnvelopeModel)}<strong>Rose romantique</strong>`;};
    contentButtons.forEach(button=>button.addEventListener('click',()=>setMemoryContentType(button.dataset.memoryContent)));setMemoryContentType('photo');letterInput.addEventListener('input',updateLetterPreview);
    photoInput.addEventListener('change',()=>{const file=photoInput.files?.[0];if(photoPreviewUrl)URL.revokeObjectURL(photoPreviewUrl);photoPreviewUrl=null;if(!file){photoPreview.hidden=true;photoPreview.removeAttribute('src');return;}photoPreviewUrl=URL.createObjectURL(file);photoPreview.src=photoPreviewUrl;photoPreview.hidden=false;});
    $('memoryChestForm').addEventListener('submit',async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector('button[type="submit"]')||form.querySelector('button'),f=new FormData(form),scope=scopeApi()?.getContext?.(),contentType=form.dataset.memoryContentType||'photo',hasPhoto=contentType!=='letter',hasLetter=contentType!=='photo',photo=f.get('photo'),text=String(f.get('letterText')||'').trim();button.disabled=true;try{if(!scope)throw new Error('Connectez-vous pour créer une enveloppe.');if(hasPhoto&&!photo?.size)throw new Error('Choisissez une photo pour ce type de souvenir.');if(hasLetter&&!text)throw new Error('Écrivez le texte de votre lettre.');if(f.get('mode')==='timed'&&(!f.get('openAt')||new Date(f.get('openAt')).getTime()<=Date.now()))throw new Error('Choisissez une date future pour l’ouverture.');const variants=hasPhoto?await optimizeChestPhoto(photo):null;if(!scopeApi()?.isCurrent?.(scope))throw new Error('Le compte a changé. Recommencez la création.');const chestId=id(),memoryId=id(),imageId=hasPhoto?`chest:${memoryId}`:null;if(variants)await saveChestPhoto({id:imageId,original:variants.original,optimized:variants.optimized,type:variants.optimized.type,name:photo.name});const memory={id:memoryId,kind:hasPhoto?'chestPhoto':'chestLetter',contentType:hasPhoto?(hasLetter?'both':'photo'):'letter',photoId:imageId||undefined,title:String(f.get('name')).trim(),description:String(f.get('note')||'').trim(),text:hasLetter?text:''};const data=read();data.chests=[...(data.chests||[]),{id:chestId,name:String(f.get('name')).trim(),mode:f.get('mode'),openAt:f.get('mode')==='timed'?new Date(f.get('openAt')).toISOString():null,note:String(f.get('note')||'').trim(),createdAt:Date.now(),envelope:true,envelopeModel:selectedEnvelopeModel,memories:[memory]}];write(data);chestCreationActive=false;form.reset();setMemoryContentType('photo');form.hidden=true;if(startCreation)startCreation.hidden=false;if(photoPreviewUrl)URL.revokeObjectURL(photoPreviewUrl);photoPreviewUrl=null;photoPreview.hidden=true;photoPreview.removeAttribute('src');document.querySelector('[data-chest-date]').hidden=true;render();}catch(error){showError(error);}finally{button.disabled=false;}});
    $('memoryChests').addEventListener('click',async e=>{const addButton=e.target.closest('[data-add-chest-memory]');if(addButton){await openChestSelector(addButton.dataset.addChestMemory);return;}const openButton=e.target.closest('[data-open-chest-memory]');if(openButton){await openChestMemory(openButton.dataset.openChestMemory,openButton.dataset.memoryId);return;}const removeButton=e.target.closest('[data-remove-chest-memory]');if(removeButton){const data=read(),chest=(data.chests||[]).find(item=>item.id===removeButton.dataset.removeChestMemory);if(!chest||chestIsLocked(chest))return showError(new Error('Le contenu de ce coffre est verrouillé.'));if(!confirm('Retirer ce souvenir du coffre ? L’original restera dans sa bibliothèque.'))return;chest.memories=(chest.memories||[]).filter(memory=>memoryKey(memory)!==removeButton.dataset.memoryKey);try{write(data);render();}catch(error){showError(error);}return;}const deleteButton=e.target.closest('[data-delete-chest]');if(!deleteButton||!confirm('Supprimer ce coffre et son souvenir ?'))return;try{const data=read();data.chests=(data.chests||[]).filter(x=>x.id!==deleteButton.dataset.deleteChest);write(data);render();}catch(error){showError(error);}});
    $('memoryChests').addEventListener('click',e=>{const button=e.target.closest('[data-envelope-music]');if(!button)return;const chest=(read().chests||[]).find(item=>item.id===button.dataset.envelopeMusic);if(!chest||chestIsLocked(chest))return showError(new Error('Cette enveloppe est verrouillée ou indisponible.'));pendingAudioChestId=chest.id;pendingAudioScope=scopeApi()?.getContext?.();audioPicker.click();});
    $('memoryChests').addEventListener('click',e=>{const button=e.target.closest('[data-locked-envelope]');if(!button)return;const chest=(read().chests||[]).find(item=>item.id===button.dataset.lockedEnvelope);if(!chest||!chestIsLocked(chest))return;const date=new Date(chest.openAt).toLocaleString(),message=button.closest('.chest-envelope-art')?.querySelector('[data-envelope-lock-result]');if(message)message.textContent=`Patience… cette enveloppe s’ouvrira le ${date}.`;});
    const privateFilePicker=$('privateMediaFilePicker'),privateImport=document.querySelector('[data-private-media-import]');
    document.querySelector('[data-private-media-pick]')?.addEventListener('click',()=>{if(privateVaultUnlocked)privateFilePicker?.click();});
    privateFilePicker?.addEventListener('change',()=>{stagedPrivateFiles.forEach(item=>URL.revokeObjectURL(item.preview));stagedPrivateFiles=Array.from(privateFilePicker.files||[]).filter(file=>file.type.startsWith('image/')||file.type.startsWith('video/')).map(file=>({file,preview:URL.createObjectURL(file)}));renderPrivateMediaPreview();privateImport.hidden=stagedPrivateFiles.length===0;});
    document.querySelectorAll('[data-private-media-cancel]').forEach(button=>button.addEventListener('click',()=>{privateImport.hidden=true;stopPrivateMedia();}));
    document.querySelector('[data-private-media-confirm]')?.addEventListener('click',async event=>{const button=event.currentTarget;button.disabled=true;try{await savePrivateMediaFiles(stagedPrivateFiles.map(item=>item.file),'phone');privateImport.hidden=true;stopPrivateMedia();await renderPrivateMediaCollection();}catch(error){showError(error);}finally{button.disabled=false;}});
    document.querySelector('[data-private-vault-lock-now]')?.addEventListener('click',()=>{window.dispatchEvent(new Event('carnet:private-vault-close'));window.dispatchEvent(new Event('carnet:private-vault-open'));});
    document.querySelector('[data-private-gallery-open]')?.addEventListener('click',()=>{if(privateVaultUnlocked)window.dispatchEvent(new Event('carnet:private-gallery-source-open'));});
    window.addEventListener('carnet:private-gallery-selection-confirm',async()=>{if(!privateVaultUnlocked)return;try{const photos=window.PersonalMediaGallery?.getPrivateVaultSelection?.()||[];if(!photos.length)return;const files=photos.map(photo=>new File([photo.blob],photo.name,{type:photo.blob.type}));await savePrivateMediaFiles(files,'carnet-gallery');window.dispatchEvent(new Event('carnet:private-gallery-source-return'));}catch(error){showError(error);}});
    window.addEventListener('carnet:private-gallery-source-returned',()=>{if(privateVaultUnlocked){privateMediaRendered=false;void renderPrivateMediaCollection();}});
    $('privateMediaCollection')?.addEventListener('click',async event=>{if(!privateVaultUnlocked)return;const openButton=event.target.closest('[data-private-media-open]');if(openButton){await openPrivateMediaPhoto(openButton.dataset.privateMediaUrl);return;}const remove=event.target.closest('[data-private-media-delete]');if(!remove||!confirm('Supprimer cet élément de la collection privée ? Le fichier original ne sera pas supprimé.'))return;try{const database=await db();await new Promise((resolve,reject)=>{const tx=database.transaction('privateVaultMedia','readwrite');tx.objectStore('privateVaultMedia').delete(remove.dataset.privateMediaDelete);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});privateMediaRendered=false;await renderPrivateMediaCollection();}catch(error){showError(error);}});
    document.querySelector('[data-private-viewer-close]')?.addEventListener('click',()=> $('privateMediaViewer')?.close());
    $('privateMediaViewer')?.addEventListener('click',event=>{if(event.target.id==='privateMediaViewer')event.currentTarget.close();});
    render();addSlides();window.addEventListener('carnet:local-data-scope',()=>{dbPromise=null;closePrivateVault();if(chestPhotoPicker?.open)chestPhotoPicker.close();if(chestSelector?.open)chestSelector.close();if(chestReader?.open)chestReader.close();render();});window.addEventListener('carnet:local-data-locked',()=>{dbPromise=null;closePrivateVault();if(chestPhotoPicker?.open)chestPhotoPicker.close();if(chestSelector?.open)chestSelector.close();if(chestReader?.open)chestReader.close();$('memoryChests').replaceChildren();});setInterval(render,60000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initialize,{once:true});else initialize();
})();
