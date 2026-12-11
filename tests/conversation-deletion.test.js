const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');
const messages = fs.readFileSync(path.join(root, 'js', 'messages.js'), 'utf8');
const realtime = fs.readFileSync(path.join(root, 'js', 'realtime.js'), 'utf8');
const translations = fs.readFileSync(path.join(root, 'js', 'i18n.js'), 'utf8');
const proposal = fs.readFileSync(path.join(root, 'supabase', 'proposals', '20261211_conversation_deletion_final.sql'), 'utf8');
const css = fs.readFileSync(path.join(root, 'css', 'style.css'), 'utf8');

function getFunctionSource(name) {
  const start = script.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `${name} doit exister`);
  const brace = script.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let index = brace; index < script.length; index += 1) {
    const char = script[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '{') depth += 1;
    if (char === '}') {
      depth -= 1;
      if (depth === 0) return script.slice(start, index + 1);
    }
  }
  throw new Error(`Impossible d’extraire ${name}`);
}

test('la limite globale de 24 heures est strictement appliquée côté interface', () => {
  const context = vm.createContext({
    Date: class extends Date {
      static now() { return Date.parse('2026-12-10T12:00:00.000Z'); }
    }
  });
  vm.runInContext(getFunctionSource('canDeleteMessageForEveryone'), context);
  const base = {
    sender: 'me',
    deliveryState: 'sent',
    deletedForMe: false,
    deletedForEveryone: false,
    type: 'text'
  };
  assert.equal(context.canDeleteMessageForEveryone({
    ...base,
    createdAt: Date.parse('2026-12-09T12:00:00.001Z')
  }), true);
  assert.equal(context.canDeleteMessageForEveryone({
    ...base,
    createdAt: Date.parse('2026-12-09T12:00:00.000Z')
  }), false);
  assert.equal(context.canDeleteMessageForEveryone({
    ...base,
    createdAt: Date.parse('2026-12-08T12:00:00.000Z')
  }), false);
  assert.match(script, /messageDeleteEveryoneChoice\.hidden = !canDeleteEveryone/);
});

test('l’acceptation ne déclenche aucune suppression immédiate', () => {
  assert.match(proposal, /status = CASE WHEN p_accept THEN 'accepted' ELSE 'rejected' END/);
  assert.doesNotMatch(proposal, /DELETE FROM public\.(messages|message_receipts|storage\.objects)/i);
  assert.doesNotMatch(proposal, /storage\.from/i);
  assert.match(messages, /if \(request\.status === 'accepted'\) void startConversationDeletionPurge/);
  assert.doesNotMatch(messages, /request\.status === 'accepted'[\s\S]{0,120}clearLocalConversationContent/);
});

test('la purge totale exige le consentement du partenaire et garde les données hors conversation', () => {
  assert.match(html, /id="requestConversationDeletion"/);
  assert.match(html, /id="incomingConversationDeletionDialog"/);
  assert.match(html, /id="acceptConversationDeletion"[\s\S]*?data-i18n="chat\.deleteConversationAccept"/);
  assert.match(html, /id="rejectConversationDeletion"[\s\S]*?data-i18n="chat\.deleteConversationReject"/);
  assert.match(script, /requestConversationDeletion/);
  assert.match(script, /respondToConversationDeletion/);
  assert.match(script, /request\.recipient_id === state\?\.userId/);
  assert.match(script, /NotificationCenter\?\.showConversationDeletionRequest\?\.\(pending\)/);
  assert.match(messages, /clearLocalConversationContent/);
  assert.match(messages, /state\.messages = \[\]/);
  assert.match(messages, /state\.conversationPurging/);
});

test('la page de confirmation présente une carte premium des contenus sans modifier les actions', () => {
  assert.match(html, /id="conversationDeletionConfirmDialog"[^>]*conversation-deletion-dialog--confirm/);
  assert.match(html, /<h2 id="conversationDeletionConfirmTitle"[^>]*>Supprimer toute notre discussion \?<\/h2>/);
  assert.match(html, /class="conversation-deletion-icon"/);
  assert.match(html, /class="conversation-deletion-content-list">[\s\S]*?data-i18n="chat\.deleteConversationMessages"[\s\S]*?data-i18n="chat\.photos"[\s\S]*?data-i18n="chat\.videos"[\s\S]*?data-i18n="chat\.deleteConversationVoices"[\s\S]*?data-i18n="chat\.stickers"[\s\S]*?data-i18n="chat\.files"/);
  assert.match(html, /id="cancelConversationDeletion"[\s\S]*?id="confirmConversationDeletion"/);
  assert.match(css, /\.conversation-deletion-dialog\[open\][\s\S]*?animation:/);
  assert.match(css, /\.conversation-deletion-content-list\s*\{[^}]*grid-template-columns:\s*repeat\(3/);
  assert.match(css, /@media \(max-width: 480px\)[\s\S]*?\.conversation-deletion-content-list[\s\S]*?grid-template-columns:\s*repeat\(2/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(script, /document\.getElementById\('confirmConversationDeletion'\)\?\.addEventListener\('click'/);
});

test('les demandes de purge sont synchronisées par Realtime sans remplacer les canaux existants', () => {
  assert.match(realtime, /table:\s*'messages'/);
  assert.match(realtime, /table:\s*'conversation_deletion_requests'/);
  assert.match(realtime, /table:\s*'message_receipts'/);
  assert.match(messages, /payload\?\.table === 'conversation_deletion_requests'/);
});

test('la proposition SQL impose une demande active unique et des RPC authentifiées', () => {
  assert.match(proposal, /conversation_deletion_requests_one_active_idx/);
  assert.match(proposal, /WHERE status IN \('pending', 'accepted', 'purging'\)/);
  assert.match(proposal, /request_conversation_deletion/);
  assert.match(proposal, /respond_to_conversation_deletion/);
  assert.match(proposal, /claim_conversation_deletion_purge/);
  assert.match(proposal, /complete_conversation_deletion_purge/);
  assert.match(proposal, /v_now := pg_catalog\.clock_timestamp\(\)/);
  assert.match(proposal, /v_member_ids\[1\] = v_member_ids\[2\]/);
  assert.match(proposal, /request_conversation_deletion\(\s*p_conversation_id uuid\s*\)/);
  assert.match(proposal, /conversation_deletion_requests_select_participants[\s\S]*?viewer\.user_id = \(SELECT auth\.uid\(\)\)/);
  assert.match(proposal, /conversation_id uuid NOT NULL/);
  assert.match(proposal, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.conversation_deletion_requests/);
  assert.match(proposal, /GRANT EXECUTE ON FUNCTION public\.claim_conversation_deletion_purge\(uuid, uuid\)[\s\S]*?TO authenticated/);
  assert.match(proposal, /GRANT EXECUTE ON FUNCTION public\.complete_conversation_deletion_purge\(uuid, uuid\)[\s\S]*?TO service_role/);
  assert.doesNotMatch(proposal, /DROP TABLE public\.(couples|couple_members|messages|message_receipts)/);
});

test('les nouveaux textes de suppression existent dans les huit langues', () => {
  const keys = [
    'chat.deleteConversationTitle',
    'chat.deleteConversationDescription',
    'chat.deleteConversationConfirmTitle',
    'chat.deleteConversationEyebrow',
    'chat.deleteConversationContentsTitle',
    'chat.deleteConversationContentsHelp',
    'chat.deleteConversationMessages',
    'chat.deleteConversationVoices',
    'chat.deleteConversationAccept',
    'chat.deleteConversationReject',
    'chat.deleteConversationPending',
    'chat.deleteConversationAccepted',
    'chat.deleteConversationPurging',
    'chat.deleteConversationCompleted',
    'chat.deleteConversationRejected',
    'chat.deleteConversationExpired',
    'chat.deleteConversationUnavailable',
    'chat.deleteConversationFailed'
  ];
  for (const key of keys) {
    assert.equal(
      Array.from(translations.matchAll(new RegExp(`'${key.replace('.', '\\.')}'\\s*:`, 'g'))).length,
      8,
      `${key} doit exister dans les huit langues`
    );
  }
});
