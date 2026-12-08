const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(
  path.join(root, 'supabase', 'migrations', '202612080002_message_read_receipts.sql'),
  'utf8'
);
const messages = fs.readFileSync(path.join(root, 'js', 'messages.js'), 'utf8');
const realtime = fs.readFileSync(path.join(root, 'js', 'realtime.js'), 'utf8');

test('la migration fournit exactement le contrat de reçus utilisé par le client', () => {
  for (const column of ['message_id', 'conversation_id', 'reader_id', 'opened_at', 'seen_at']) {
    assert.match(migration, new RegExp(`\\b${column}\\b`));
  }
  assert.match(migration, /FUNCTION public\.record_message_receipts\(\s*p_conversation_id text,\s*p_message_ids text\[\],\s*p_level text/s);
  assert.match(messages, /rpc\('record_message_receipts',\s*\{\s*p_conversation_id:\s*context\.conversationId,\s*p_message_ids:\s*messageIds,\s*p_level:\s*level/s);
  assert.match(messages, /\.from\('message_receipts'\)\s*\.select\('message_id, conversation_id, reader_id, opened_at, seen_at'\)/s);
  assert.match(realtime, /table:\s*'message_receipts'/);
  assert.match(migration, /ALTER PUBLICATION supabase_realtime ADD TABLE public\.message_receipts/);
});

test('la migration étend la table legacy sans la supprimer, la recréer ni remplacer sa clé primaire', () => {
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /COMMIT;/);
  assert.match(migration, /LOCK TABLE public\.message_receipts IN ACCESS EXCLUSIVE MODE/);
  assert.match(migration, /message_receipts is not empty; refusing to infer receipt history/);
  assert.doesNotMatch(migration, /CREATE TABLE public\.message_receipts\b/i);
  assert.doesNotMatch(migration, /DROP TABLE public\.message_receipts\b/i);
  assert.doesNotMatch(migration, /message_receipts_pkey/);
  assert.match(migration, /ADD COLUMN conversation_id %s/);
  assert.match(migration, /ADD COLUMN reader_id %s/);
  assert.match(migration, /ALTER COLUMN read_at DROP DEFAULT/);
  assert.match(migration, /ALTER COLUMN read_at DROP NOT NULL/);
  assert.match(migration, /DROP POLICY "Members can view receipts" ON public\.message_receipts/);
  assert.match(migration, /DROP POLICY "Users can create own receipts" ON public\.message_receipts/);
});

test('les précontrôles valident la FK legacy user_id et son défaut read_at', () => {
  const legacyForeignKeyChecks = migration.match(
    /IF NOT EXISTS \([\s\S]*?c\.confrelid = 'auth\.users'::regclass[\s\S]*?c\.confdeltype = 'c'[\s\S]*?c\.confupdtype = 'a'[\s\S]*?Expected message_receipts\.user_id/
  )?.[0] || '';
  assert.match(legacyForeignKeyChecks, /c\.conkey\[1\]/);
  assert.match(legacyForeignKeyChecks, /a\.attname = 'user_id'/);
  assert.match(legacyForeignKeyChecks, /a\.attname = 'id'/);
  assert.match(migration, /pg_catalog\.pg_get_expr\(d\.adbin, d\.adrelid\)[\s\S]*?IN \('now\(\)', 'pg_catalog\.now\(\)'\)/);
});

test('la migration limite les écritures à la RPC authentifiée et conserve les états monotones', () => {
  assert.match(migration, /relrowsecurity/);
  assert.match(migration, /GRANT SELECT ON TABLE public\.message_receipts TO authenticated/);
  assert.match(migration, /REVOKE ALL ON FUNCTION public\.record_message_receipts\(text, text\[\], text\)\s+FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.record_message_receipts\(text, text\[\], text\)\s+TO authenticated/);
  assert.match(migration, /ON CONFLICT \(message_id, user_id\) DO UPDATE[\s\S]*?COALESCE\(message_receipts\.opened_at, EXCLUDED\.opened_at\)[\s\S]*?COALESCE\(message_receipts\.seen_at, EXCLUDED\.seen_at\)[\s\S]*?COALESCE\(message_receipts\.read_at, EXCLUDED\.read_at\)/);
  assert.match(migration, /CHECK \(reader_id = user_id\)/);
  assert.match(migration, /CHECK \(read_at IS NOT DISTINCT FROM seen_at\)/);
  assert.match(migration, /user_id,\s*reader_id,\s*read_at,\s*opened_at,\s*seen_at/s);
  assert.match(migration, /seen_at IS NULL OR opened_at IS NOT NULL/);
  assert.match(migration, /v_eligible_count <> v_requested_count/);
  assert.match(migration, /ALTER FUNCTION public\.record_message_receipts\(text, text\[\], text\) OWNER TO postgres/);
  assert.match(migration, /FROM PUBLIC, anon, authenticated/);
  assert.match(migration, /FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(migration, /SET search_path = pg_catalog/);
});

test('la politique de lecture lie le reçu à son message, à sa conversation et à la membership courante', () => {
  const policy = migration.match(/CREATE POLICY message_receipts_select_participants[\s\S]*?\n  \);/)?.[0] || '';
  assert.match(policy, /m\.id::text = message_receipts\.message_id::text/);
  assert.match(policy, /m\.conversation_id::text = message_receipts\.conversation_id::text/);
  assert.match(policy, /c\.id::text = message_receipts\.conversation_id::text/);
  assert.match(policy, /viewer_membership\.user_id::text = \(SELECT auth\.uid\(\)::text\)/);
  assert.match(policy, /reader_membership\.user_id::text = message_receipts\.reader_id::text/);
  assert.match(policy, /sender_membership\.user_id::text = m\.sender_id::text/);
  assert.match(policy, /message_receipts\.reader_id::text = \(SELECT auth\.uid\(\)::text\)[\s\S]*?m\.sender_id::text = \(SELECT auth\.uid\(\)::text\)/);
});

test('la politique autorise seulement les deux membres actuels et refuse les autres scénarios', async t => {
  const policy = migration.match(/CREATE POLICY message_receipts_select_participants[\s\S]*?\n  \);/)?.[0] || '';
  const membershipCheck = (alias, userIdExpression) => new RegExp(
    `EXISTS\\s*\\(\\s*SELECT 1\\s*FROM public\\.couple_members AS ${alias}\\s*` +
    `WHERE ${alias}\\.couple_id::text = c\\.couple_id::text\\s*` +
    `AND ${alias}\\.user_id::text = ${userIdExpression}\\s*\\)`
  );
  const participantCheck = /message_receipts\.reader_id::text = \(SELECT auth\.uid\(\)::text\)\s*OR m\.sender_id::text = \(SELECT auth\.uid\(\)::text\)/;

  await t.test('les deux partenaires présents peuvent consulter le reçu', () => {
    assert.match(policy, membershipCheck('viewer_membership', String.raw`\(SELECT auth\.uid\(\)::text\)`));
    assert.match(policy, membershipCheck('reader_membership', 'message_receipts\\.reader_id::text'));
    assert.match(policy, membershipCheck('sender_membership', 'm\\.sender_id::text'));
    assert.match(policy, participantCheck);
    assert.match(policy, /m\.conversation_id::text = message_receipts\.conversation_id::text/);
  });

  await t.test('le reçu est refusé si le lecteur a quitté le couple', () => {
    assert.match(policy, membershipCheck('reader_membership', 'message_receipts\\.reader_id::text'));
  });

  await t.test('le reçu est refusé si l’expéditeur a quitté le couple', () => {
    assert.match(policy, membershipCheck('sender_membership', 'm\\.sender_id::text'));
  });

  await t.test('un utilisateur extérieur ne correspond à aucun des deux participants', () => {
    assert.match(policy, participantCheck);
    assert.match(policy, membershipCheck('viewer_membership', String.raw`\(SELECT auth\.uid\(\)::text\)`));
  });
});

test('la fonction refuse un couple sans exactement deux membres distincts', () => {
  assert.equal((migration.match(/count\(DISTINCT couple_membership\.user_id::text\)[\s\S]*?= 2/g) || []).length, 2);
  assert.match(migration, /sender_membership\.user_id::text = m\.sender_id::text/);
  assert.match(migration, /FOR UPDATE OF couple/);
  assert.match(migration, /FOR SHARE OF m, c, reader_membership, sender_membership/);
});

test('la RPC identifie le couple, le verrouille, puis verrouille et revalide les lignes avant insertion', () => {
  const body = migration.slice(migration.indexOf('AS $function$'), migration.indexOf('$function$;'));
  const identifyCouple = body.indexOf('SELECT c.couple_id::text');
  const lockCouple = body.indexOf('FOR UPDATE OF couple');
  const lockTargetRows = body.indexOf('FOR SHARE OF m, c, reader_membership, sender_membership');
  const revalidateMembership = body.indexOf('count(DISTINCT couple_membership.user_id::text)', lockTargetRows);
  const insertReceipts = body.indexOf('INSERT INTO public.message_receipts');
  assert.ok(identifyCouple >= 0);
  assert.ok(identifyCouple < lockCouple);
  assert.ok(lockCouple < lockTargetRows);
  assert.ok(lockTargetRows < revalidateMembership);
  assert.ok(revalidateMembership < insertReceipts);
});

test('la migration ne modifie pas les tables ni les politiques RLS existantes', () => {
  assert.doesNotMatch(migration, /ALTER TABLE public\.(messages|conversations|couple_members)\b/i);
  assert.doesNotMatch(migration, /CREATE POLICY[\s\S]*?ON public\.(messages|conversations|couple_members)\b/i);
  assert.match(migration, /CREATE POLICY message_receipts_select_participants[\s\S]*?ON public\.message_receipts/);
});
