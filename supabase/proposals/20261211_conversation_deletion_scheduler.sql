-- PROPOSITION NON APPLIQUÉE — reprise périodique de la purge de conversation.
--
-- Prérequis à vérifier avant application :
--   - pg_cron est installé et activé.
--   - pg_net est installé et autorise les appels HTTP sortants.
--   - les secrets suivants sont stockés dans Supabase Vault sous ces noms :
--       SUPABASE_URL
--       SUPABASE_SERVICE_ROLE_KEY
--   - la fonction conversation-deletion-purge est déployée avec verify_jwt=true.
--
-- Cette proposition ne crée aucun secret et n'active aucun job.

DO $$
DECLARE
  v_url text;
  v_service_role_key text;
BEGIN
  SELECT decrypted_secret
    INTO v_url
  FROM vault.decrypted_secrets
  WHERE name = 'SUPABASE_URL';

  SELECT decrypted_secret
    INTO v_service_role_key
  FROM vault.decrypted_secrets
  WHERE name = 'SUPABASE_SERVICE_ROLE_KEY';

  IF v_url IS NULL OR btrim(v_url) = ''
    OR v_service_role_key IS NULL OR btrim(v_service_role_key) = '' THEN
    RAISE EXCEPTION 'Required Vault secrets are missing';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM cron.job
    WHERE jobname = 'conversation-deletion-purge-recovery'
  ) THEN
    RAISE EXCEPTION 'Conversation deletion recovery job already exists';
  END IF;

  PERFORM cron.schedule(
    'conversation-deletion-purge-recovery',
    '*/5 * * * *',
    $job$
      SELECT net.http_post(
        url := (
          SELECT rtrim(decrypted_secret, '/') || '/functions/v1/conversation-deletion-purge'
          FROM vault.decrypted_secrets
          WHERE name = 'SUPABASE_URL'
        ),
        headers := jsonb_build_object(
          'Authorization', 'Bearer ' || (
            SELECT decrypted_secret
            FROM vault.decrypted_secrets
            WHERE name = 'SUPABASE_SERVICE_ROLE_KEY'
          ),
          'x-conversation-deletion-scheduler', '1',
          'Content-Type', 'application/json'
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 30000
      );
    $job$
  );

  UPDATE cron.job
    SET active = false
  WHERE jobname = 'conversation-deletion-purge-recovery';
END
$$;
