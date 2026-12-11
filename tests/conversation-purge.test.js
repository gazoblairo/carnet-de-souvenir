const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const proposal = fs.readFileSync(
  path.join(root, 'supabase', 'proposals', '20261211_conversation_deletion_final.sql'),
  'utf8'
);
const schedulerProposal = fs.readFileSync(
  path.join(root, 'supabase', 'proposals', '20261211_conversation_deletion_scheduler.sql'),
  'utf8'
);
const worker = fs.readFileSync(
  path.join(root, 'supabase', 'functions', 'conversation-deletion-purge', 'index.ts'),
  'utf8'
);
const messages = fs.readFileSync(path.join(root, 'js', 'messages.js'), 'utf8');
const script = fs.readFileSync(path.join(root, 'js', 'script.js'), 'utf8');
const notifications = fs.readFileSync(path.join(root, 'js', 'notifications.js'), 'utf8');

test('la purge est persistante, revendiquable et limitée au consentement accepté', () => {
  assert.match(proposal, /CREATE TABLE public\.conversation_deletion_purge_tasks/);
  assert.match(proposal, /CREATE TABLE public\.conversation_deletion_storage_items/);
  assert.match(proposal, /claim_conversation_deletion_purge/);
  assert.match(proposal, /v_request\.status NOT IN \('accepted', 'purging', 'failed'\)/);
  assert.match(proposal, /status = 'purging'/);
  assert.match(proposal, /FOR UPDATE OF request/);
  assert.match(proposal, /Purge task is already leased/);
  assert.match(proposal, /v_task\.worker_token = p_worker_token[\s\S]*?attempt_count/);
  assert.match(proposal, /Purge retry limit reached/);
  assert.match(proposal, /purge_attempt_count BETWEEN 0 AND 5/);
});

test('la proposition conserve l’historique et ne supprime que la conversation ciblée', () => {
  assert.match(proposal, /conversation_id uuid NOT NULL/);
  assert.doesNotMatch(proposal, /conversation_deletion_requests_conversation_fkey/);
  assert.match(proposal, /DELETE FROM public\.conversations AS conversation[\s\S]*?conversation\.id = v_request\.conversation_id[\s\S]*?conversation\.couple_id = v_request\.couple_id/);
  assert.doesNotMatch(proposal, /DELETE FROM public\.(couples|couple_members|auth\.users|messages|message_receipts)/i);
});

test('la Edge Function inventorie uniquement les métadonnées validées', () => {
  assert.match(worker, /ALLOWED_BUCKETS = new Set\(\['couple-photos', 'couple-music', 'couple-videos'\]\)/);
  assert.match(worker, /validateStorageMetadata/);
  assert.match(worker, /parts\[0\] !== coupleId/);
  assert.match(worker, /parts\[1\] !== senderId/);
  assert.match(worker, /filenameId\.toLowerCase\(\) !== messageId\.toLowerCase\(\)/);
  assert.match(worker, /if \(!metadata \|\| typeof metadata !== 'object'\) continue/);
  assert.doesNotMatch(worker, /SUPABASE_SERVICE_ROLE_KEY[\s\S]{0,200}(document|window|localStorage)/i);
});

test('les références externes actives empêchent la suppression Storage', () => {
  assert.match(worker, /\.neq\('conversation_id', conversationId\)/);
  assert.match(worker, /\.is\('deleted_at', null\)/);
  assert.match(worker, /status: 'shared'/);
  assert.match(worker, /removeObjectWithRetry\(admin\.storage\.from\(bucket\), objectPath\)/);
  assert.match(worker, /storage\.remove\(\[objectPath\]\)/);
  assert.match(proposal, /messages_conversation_deletion_storage_guard/);
  assert.match(proposal, /item\.status IN \('pending', 'removing', 'removed'\)/);
  assert.match(worker, /ignoreDuplicates: true/);
});

test('la reprise automatique utilise un RPC serveur limité à service_role', () => {
  assert.match(proposal, /claim_conversation_deletion_purge_recovery/);
  assert.match(proposal, /FOR UPDATE OF request[\s\S]*?SKIP LOCKED/);
  assert.match(proposal, /GRANT EXECUTE ON FUNCTION public\.claim_conversation_deletion_purge_recovery\(uuid\)[\s\S]*?TO service_role/);
  assert.match(worker, /x-conversation-deletion-scheduler/);
  assert.match(worker, /claim_conversation_deletion_purge_recovery/);
  assert.match(schedulerProposal, /conversation-deletion-purge-recovery/);
  assert.match(schedulerProposal, /'\*\/5 \* \* \* \*'/);
  assert.match(schedulerProposal, /x-conversation-deletion-scheduler/);
  assert.match(schedulerProposal, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(schedulerProposal, /FROM vault\.decrypted_secrets/);
  assert.doesNotMatch(schedulerProposal, /Bearer ' \|\| %L|Bearer ' \|\| v_service_role_key/);
});

test('la reprise, l’idempotence et la vérification finale sont explicites', () => {
  assert.match(worker, /MAX_ATTEMPTS = 3/);
  assert.match(worker, /removeObjectWithRetry/);
  assert.match(worker, /isObjectPresent/);
  assert.match(worker, /record_conversation_deletion_purge_progress/);
  assert.match(worker, /complete_conversation_deletion_purge/);
  assert.match(proposal, /Storage purge is incomplete/);
  assert.match(proposal, /Conversation data remains after cascade/);
  assert.doesNotMatch(proposal, /Conversation data remains before deletion/);
  assert.match(proposal, /item\.status = 'failed'[\s\S]*?attempt_count = 0/);
  assert.match(proposal, /status = 'completed'/);
});

test('le frontend ne nettoie les données locales qu’après completed', () => {
  assert.match(messages, /row\.status === 'completed'[\s\S]*?clearLocalConversationContent/);
  assert.match(messages, /if \(latestCompleted[\s\S]*?clearLocalConversationContent/);
  assert.doesNotMatch(messages, /row\.status === 'accepted'[\s\S]{0,160}clearLocalConversationContent/);
  assert.match(script, /latest\.status === 'purging'/);
  assert.match(script, /latest\.status === 'completed'/);
  assert.match(script, /latest\.status === 'failed'/);
});

test('une application fermée retrouve l’historique terminé par couple après suppression de la conversation', () => {
  assert.match(messages, /loadConversationDeletionRequests\(deletedConversationContext, \{ byCouple: true \}\)/);
  assert.match(messages, /\.eq\('couple_id', context\.coupleId\)/);
  assert.match(messages, /if \(!byCouple\) query = query\.eq\('conversation_id', context\.conversationId\)/);
  assert.match(messages, /showConversationDeletionCompleted\?\.\(latestCompleted\)/);
  assert.match(messages, /conversationId: context\.conversationId \|\| latestCompleted\.conversation_id/);
});

test('le frontend respecte la limite de reprises', () => {
  assert.match(messages, /active\.purge_attempt_count < 5/);
  assert.match(messages, /row\.purge_attempt_count < 5/);
});

test('la notification finale est envoyée uniquement après nettoyage local completed', () => {
  assert.match(notifications, /showConversationDeletionCompleted/);
  assert.match(notifications, /chat\.deleteConversationCompleted/);
  assert.match(messages, /if \(!await clearLocalConversationContent\(context, row\.id\)\) return;[\s\S]*?showConversationDeletionCompleted/);
});
