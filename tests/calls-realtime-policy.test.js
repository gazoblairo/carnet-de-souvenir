const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const migration = fs.readFileSync(
  path.join(root, 'supabase', 'migrations', '202612100001_private_calls_realtime.sql'),
  'utf8'
);
const calls = fs.readFileSync(path.join(root, 'js', 'calls.js'), 'utf8');

test('la migration autorise uniquement le canal privé calls de l’utilisateur courant', () => {
  assert.match(migration, /BEGIN;/);
  assert.match(migration, /COMMIT;/);
  assert.match(
    migration,
    /CREATE POLICY calls_private_select_own_user\s+ON realtime\.messages\s+FOR SELECT\s+TO authenticated\s+USING\s*\([\s\S]*?realtime\.messages\.topic\s*=\s*'calls:'\s*\|\|\s*\(SELECT auth\.uid\(\)\)::text[\s\S]*?\)/s
  );
  assert.match(migration, /realtime\.messages\.extension\s*=\s*'postgres_changes'/);
});

test('la politique refuse tout sujet calls appartenant à un autre utilisateur', () => {
  assert.match(
    migration,
    /realtime\.messages\.topic\s*=\s*'calls:'\s*\|\|\s*\(SELECT auth\.uid\(\)\)::text/
  );
  assert.doesNotMatch(migration, /calls:' \|\| .*(partner|user_id|callee_id|caller_id)/i);
  const policy = migration.match(
    /CREATE POLICY calls_private_select_own_user[\s\S]*?\);/
  )?.[0] || '';
  assert.doesNotMatch(policy, /\bOR\b/i);
  assert.doesNotMatch(policy, /auth\.uid\(\)\)\s*=\s*realtime\.messages\.topic/i);
});

test('la migration conserve les politiques Broadcast et les changements existants hors Realtime', () => {
  assert.doesNotMatch(migration, /DROP POLICY[^;]*broadcast[^;]*;/i);
  assert.doesNotMatch(migration, /DROP POLICY[^;]*ON\s+(public\.)?calls[^;]*;/i);
  assert.doesNotMatch(migration, /ALTER TABLE public\.calls\b/i);
  assert.doesNotMatch(migration, /CREATE TABLE public\.calls\b/i);
  assert.doesNotMatch(migration, /DROP TABLE public\.calls\b/i);
  assert.doesNotMatch(migration, /ALTER TABLE public\.(messages|conversations|couple_members)\b/i);
  assert.doesNotMatch(migration, /CREATE POLICY[\s\S]*?ON public\.(messages|conversations|couple_members)\b/i);
  assert.match(migration, /DROP POLICY IF EXISTS calls_private_select_own_user\s+ON realtime\.messages/);
});

test('le client conserve le canal privé personnel et son abonnement Postgres Changes', () => {
  assert.match(calls, /client\.channel\(`calls:\$\{userId\}`,\s*\{\s*config:\s*\{\s*private:\s*true\s*\}\s*\}\)/);
  assert.match(calls, /on\('postgres_changes',\s*\{[\s\S]*?event:\s*'\*',[\s\S]*?schema:\s*'public',[\s\S]*?table:\s*'calls'/);
});
