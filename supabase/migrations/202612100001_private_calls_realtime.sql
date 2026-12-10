BEGIN;

-- Authorize private call-listener channels only. This policy intentionally
-- covers Postgres Changes and leaves all existing Broadcast policies intact.
DROP POLICY IF EXISTS calls_private_select_own_user
  ON realtime.messages;

CREATE POLICY calls_private_select_own_user
  ON realtime.messages
  FOR SELECT
  TO authenticated
  USING (
    realtime.messages.extension = 'postgres_changes'
    AND realtime.messages.topic = 'calls:' || (SELECT auth.uid())::text
  );

COMMIT;
