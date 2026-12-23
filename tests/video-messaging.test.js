const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const messages = fs.readFileSync(path.join(root, 'js/messages.js'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js/script.js'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
const shareTarget = fs.readFileSync(path.join(root, 'js/share-target.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const i18n = fs.readFileSync(path.join(root, 'js/i18n.js'), 'utf8');
const videoMessagesStart = i18n.indexOf('  const VIDEO_MESSAGES = {');
const videoMessagesEnd = i18n.indexOf('Object.entries(VIDEO_MESSAGES)', videoMessagesStart);
const videoMessagesSource = i18n.slice(videoMessagesStart, i18n.lastIndexOf(';', videoMessagesEnd) + 1).replace('  const VIDEO_MESSAGES = ', 'const VIDEO_MESSAGES = ');
const videoMessages = vm.runInNewContext(`${videoMessagesSource}; VIDEO_MESSAGES`, {});

function makeModule(I18n = null) {
  const window = {
    navigator: { onLine: true },
    crypto: webcrypto,
    addEventListener() {},
    normalizeMessage: message => message,
    createMessagePayload: (text, type, metadata) => ({ text, type, metadata }),
    I18n
  };
  vm.runInNewContext(messages, { window, console, URL, Blob, Date, Math, Map, Set, Promise });
  return window.MessageModule;
}

function video(name, size, type = 'video/mp4') {
  return { name, size, type };
}

test('the video validator accepts matching MP4 and WebM MIME types and extensions', () => {
  const validate = makeModule().validateVideoBatch;
  assert.equal(validate([video('clip.mp4', 1024)]).valid, true);
  assert.equal(validate([video('clip.webm', 1024, 'video/webm')]).valid, true);
});

test('the video validator rejects extension-only, missing-MIME, and mismatched files', () => {
  const validate = makeModule().validateVideoBatch;
  assert.equal(validate([video('clip.mp4', 1024, '')]).valid, false);
  assert.equal(validate([video('clip.mov', 1024, 'video/mp4')]).valid, false);
  assert.equal(validate([video('clip.webm', 1024, 'video/mp4')]).valid, false);
});

test('the video validator enforces the per-file and total MiB limits', () => {
  const validate = makeModule().validateVideoBatch;
  assert.equal(validate([video('at-limit.mp4', 25 * 1024 * 1024)]).valid, true);
  assert.equal(validate([video('too-large.mp4', 25 * 1024 * 1024 + 1)]).valid, false);
  assert.equal(validate([video('one.mp4', 25 * 1024 * 1024), video('two.mp4', 25 * 1024 * 1024)]).valid, true);
  assert.equal(validate([video('one.mp4', 25 * 1024 * 1024), video('two.mp4', 25 * 1024 * 1024), video('three.mp4', 1)]).valid, false);
});

test('the video validator caps a batch at three items', () => {
  const validate = makeModule().validateVideoBatch;
  assert.equal(validate([video('1.mp4', 1), video('2.mp4', 1), video('3.mp4', 1)]).valid, true);
  assert.equal(validate([video('1.mp4', 1), video('2.mp4', 1), video('3.mp4', 1), video('4.mp4', 1)]).valid, false);
});

test('video translation catalog covers all supported languages without duplicate keys', () => {
  const supportedSource = i18n.slice(i18n.indexOf('  const SUPPORTED = {'), i18n.indexOf('  const SUPPLEMENTAL_MESSAGES ='));
  const supportedLanguages = [...supportedSource.matchAll(/^    ([a-z]{2}): \{$/gm)].map(match => match[1]);
  assert.deepEqual(Object.keys(videoMessages).sort(), supportedLanguages.sort());
  const required = [
    'videoUnsupported', 'videoTooLarge', 'videoTooLong', 'videoBatchCount', 'videoBatchSize',
    'videoMetadata', 'videoBrowser', 'videoSendFailed', 'videoTransferInterrupted', 'videoResumeFailed',
    'videoUploadUnavailable', 'videoSessionExpired', 'videoUploadUnconfirmed', 'videoPlaybackFailed',
    'videoUrlExpired', 'videoDownloadFailed', 'videoPending', 'videoFailed', 'videoRetry', 'videoQueueSaveFailed'
  ];
  for (const [language, messagesForLanguage] of Object.entries(videoMessages)) {
    for (const key of required) assert.ok(messagesForLanguage[`chat.${key}`], `${language}: missing chat.${key}`);
    const normalizedSource = videoMessagesSource.replace(/\r\n/g, '\n');
    const start = normalizedSource.indexOf(`${language}: {`);
    const next = normalizedSource.indexOf('\n    },\n    ', start);
    const section = normalizedSource.slice(start, next < 0 ? undefined : next);
    const keys = [...section.matchAll(/'chat\.[^']+':/g)].map(match => match[0]);
    assert.equal(new Set(keys).size, keys.length, `${language}: duplicate video translation key`);
  }
});

test('video translation placeholders retain their dynamic values in every language', () => {
  for (const [language, messagesForLanguage] of Object.entries(videoMessages)) {
    assert.match(messagesForLanguage['chat.videoSending'], /\{percent\}/, `${language}: percent placeholder`);
    assert.match(messagesForLanguage['chat.videoMetadata'], /\{name\}/, `${language}: name placeholder`);
    assert.match(messagesForLanguage['chat.videoBrowser'], /\{format\}/, `${language}: format placeholder`);
    assert.match(messagesForLanguage['chat.videoSendFailed'], /\{name\}/, `${language}: send name placeholder`);
  }
});

test('video validation returns the active language strings from the shared i18n catalog', () => {
  const translations = videoMessages.en;
  const module = makeModule({ t: key => translations[key] || key });
  const result = module.validateVideoBatch([
    video('bad.mov', 25 * 1024 * 1024 + 1, 'video/quicktime'),
    video('another.mp4', 25 * 1024 * 1024), video('third.mp4', 25 * 1024 * 1024), video('fourth.mp4', 1)
  ]);
  const errors = result.errors.map(item => item.error);
  assert.ok(errors.includes(translations['chat.videoUnsupported']));
  assert.ok(errors.includes(translations['chat.videoTooLarge']));
  assert.ok(errors.includes(translations['chat.videoBatchCount']));
  assert.ok(errors.includes(translations['chat.videoBatchSize']));
});

test('the picker supports multiple video selection and retains removable drafts', () => {
  assert.match(html, /id="messageVideosInput"[^>]*multiple/);
  assert.match(script, /mediaDrafts\.filter\(itemDraft => itemDraft\.id !== draft\.id\)/);
  assert.match(script, /addVideoDrafts\(videoInput\.files\)/);
});

test('video duration is read from browser metadata and limited to 90 seconds', () => {
  assert.match(script, /video\.canPlayType\(mimeType\)/);
  assert.match(script, /loadedmetadata/);
  assert.match(script, /duration > 90/);
  assert.match(messages, /Number\(duration\) > 90/);
});

test('video drafts use native controls, show duration and size, and can be cancelled', () => {
  assert.match(script, /video\.controls = true/);
  assert.match(script, /draft\.file\.size \/ \(1024 \* 1024\)/);
  assert.match(script, /draft\.duration/);
  assert.match(html, /id="cancelMessageMediaDrafts"/);
});

test('the attachment menu exposes videos and the conversation video filter is enabled', () => {
  assert.match(html, /id="chooseMessageVideos"/);
  assert.doesNotMatch(html, /data-media-filter="video" disabled/);
  assert.match(script, /button\.dataset\.mediaFilter === 'document'/);
});

test('video metadata uses the private bucket and stable couple/user/message UUID path', () => {
  assert.match(messages, /video: \{ bucket: 'couple-videos', maxBytes: 25 \* 1024 \* 1024 \}/);
  assert.match(messages, /state\.coupleId[\s\S]{0,100}context\.userId[\s\S]{0,120}message\.id/);
  assert.match(messages, /kind: message\.type/);
});

test('TUS uploads go directly to Supabase Storage, use bounded chunks, and do not request upsert', () => {
  assert.match(messages, /\/storage\/v1\/upload\/resumable/);
  assert.match(messages, /chunkSize: 6 \* 1024 \* 1024/);
  assert.match(messages, /uploadUrl: typeof entry\.videoUploadUrl/);
  assert.doesNotMatch(messages, /'x-upsert':\s*'true'/);
  assert.match(html, /vendor\/tus-js-client-4\.3\.1\.min\.js/);
});

test('upload progress and resumable URL checkpoints are stored with the outbox entry', () => {
  assert.match(messages, /onProgress: \(sent, total\)/);
  assert.match(messages, /deliveryProgress: percent/);
  assert.match(messages, /videoUploadUrl: entry\.videoUploadUrl/);
  assert.match(messages, /persistVideoUploadState\(context, entry\.clientMessageId/);
});

test('network restoration and initialization flush the same persistent outbox', () => {
  assert.match(messages, /window\.addEventListener\('online', handleNetworkRestored\)/);
  assert.match(messages, /void flushOutgoingQueue\(captureOperationContext\(\)\)/);
  assert.match(messages, /createObjectStore\('outbox'/);
});

test('lost upload responses are reconciled against the exact stored name, size, and MIME type', () => {
  assert.match(messages, /async function verifyStoredVideo/);
  assert.match(messages, /item\.name === fileName/);
  assert.match(messages, /storedSize === metadata\.size/);
  assert.match(messages, /storedType === metadata\.mimeType/);
  assert.match(messages, /onError: async error/);
});

test('video messages serialize storage metadata and survive Realtime row mapping', () => {
  assert.match(messages, /\['image', 'music', 'sticker', 'video'\]/);
  assert.match(messages, /message_type: toDatabaseMessageType\(message\.type\)/);
  assert.match(messages, /normalizeStorageMetadata\(row\.metadata\)/);
  assert.match(messages, /subscribeToConversation\(/);
  assert.match(messages, /metadata: mediaMetadata/);
});

test('received videos use a native player and signed URLs are renewed after playback errors', () => {
  assert.match(script, /<video class="message-video-player" controls playsinline preload="metadata"/);
  assert.match(script, /createSignedMediaUrl\?\.\(element\.dataset\.mediaBucket/);
  assert.match(script, /element\.addEventListener\('error', retrySignedUrl/);
  assert.match(script, /data-video-download/);
});

test('remote videos are not downloaded automatically into the IndexedDB media cache', () => {
  assert.match(messages, /if \(!metadata \|\| metadata\.kind === 'video'\) return null/);
  assert.match(script, /element\.tagName === 'VIDEO'/);
  assert.match(script, /if \(element\.tagName === 'IMG'\)/);
});

test('local deletion stays device-only while global video deletion uses durable verified Storage cleanup', () => {
  assert.match(messages, /persistLocalDeletion\(context, messageId\)/);
  assert.match(messages, /persistStorageCleanup\(context, messageId, metadata\)/);
  assert.match(messages, /validateStorageCleanupTarget\(context, messageId, metadata\)/);
  assert.match(messages, /stableJson\(normalizeStorageMetadata\(confirmation\.data\.metadata\)\) !== stableJson\(metadata\)/);
  assert.match(messages, /storage\.from\(valid\.bucket\)\.remove\(\[valid\.path\]\)/);
  assert.match(messages, /flushStorageCleanupQueue/);
});

test('IndexedDB write failures keep the queued item unsent and report failure to the caller', () => {
  assert.match(messages, /Could not persist the outgoing message locally/);
  assert.match(messages, /if \(!saved\) return \{ status: 'failed', saved: false, message: null \}/);
  assert.match(messages, /Impossible d’enregistrer ce fichier dans la file locale/);
});

test('existing photo, music, sticker, voice, and text handling remains present', () => {
  assert.match(messages, /image: \{ bucket: 'couple-photos'/);
  assert.match(messages, /music: \{ bucket: 'couple-music'/);
  assert.match(messages, /sticker: \{ bucket: 'couple-photos'/);
  assert.match(messages, /async function sendVoiceMessage/);
  assert.match(messages, /async function sendTextMessage/);
  assert.match(script, /message-voice-attachment/);
});

test('the Service Worker precaches the versioned TUS library and updated app assets', () => {
  assert.match(worker, /carnet-v188/);
  assert.match(worker, /\/css\/style\.css\?v=20261223b/);
  assert.match(worker, /\/js\/calls\.js\?v=20261211c/);
  assert.match(worker, /\/js\/script\.js\?v=20261223b/);
  assert.match(worker, /\/js\/local-data-scope\.js\?v=20261207b/);
  assert.match(worker, /\/vendor\/tus-js-client-4\.3\.1\.min\.js\?v=20261206a/);
  assert.match(worker, /\/js\/messages\.js\?v=20261206b/);
  assert.match(worker, /\/js\/share-target\.js\?v=20261213a/);
  assert.match(worker, /receiveSharedContent\(event\.request\)/);
});

test('incoming share reception is confirmed, bounded, and routed through the existing private message module', () => {
  assert.equal(manifest.share_target.action, '/share');
  assert.equal(manifest.share_target.method, 'POST');
  assert.match(worker, /requestUrl\.pathname === '\/share'/);
  assert.match(worker, /SHARE_MAX_FILES = 10/);
  assert.match(worker, /SHARE_MAX_BYTES = 50 \* 1024 \* 1024/);
  assert.match(shareTarget, /detectType\(file\)/);
  assert.match(shareTarget, /dialog\.showModal\(\)/);
  assert.match(shareTarget, /sendMediaFiles\(\[safeFile\], messageType/);
  assert.match(shareTarget, /sendTextMessage\(textToSend\)/);
  assert.match(shareTarget, /Destinataire : votre conversation de couple/);
  assert.match(shareTarget, /getShare\(id, true\)/);
});








